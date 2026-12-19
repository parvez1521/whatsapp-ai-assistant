DROP FUNCTION IF EXISTS public.ingest_meta_webhook(text, text, text[], integer, integer, text, text, text);

CREATE OR REPLACE FUNCTION public.ingest_meta_webhook(
  p_event_id text,
  p_fingerprint text,
  p_event_object text,
  p_phone_number_ids text[],
  p_message_count integer,
  p_status_count integer,
  p_payload_ciphertext text,
  p_payload_iv text,
  p_payload_auth_tag text
)
RETURNS TABLE(event_id text, duplicate boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  resolved_channel_id text := NULL;
  resolved_organization_id text := NULL;
  saved_id text;
  saved_duplicate boolean;
BEGIN
  IF p_fingerprint !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid webhook fingerprint' USING ERRCODE = '22023';
  END IF;
  IF p_event_object IS NULL OR length(p_event_object) > 160 OR
     p_message_count < 0 OR p_status_count < 0 OR
     p_message_count > 10000 OR p_status_count > 10000 THEN
    RAISE EXCEPTION 'invalid webhook event metadata' USING ERRCODE = '22023';
  END IF;

  IF cardinality(p_phone_number_ids) = 1 THEN
    SELECT channel.id, business."organizationId"
      INTO resolved_channel_id, resolved_organization_id
      FROM public."WhatsAppChannel" AS channel
      JOIN public."Business" AS business ON business.id = channel."businessId"
      WHERE channel."phoneNumberId" = p_phone_number_ids[1];
  END IF;

  INSERT INTO public."WebhookEvent" (
    "id", "fingerprint", "eventObject", "eventType", "channelId", "organizationId",
    "messageCount", "statusCount", "status", "payloadCiphertext", "payloadIv", "payloadAuthTag", "updatedAt"
  ) VALUES (
    p_event_id, p_fingerprint, p_event_object, 'META_WEBHOOK', resolved_channel_id, resolved_organization_id,
    p_message_count, p_status_count, 'PENDING', p_payload_ciphertext, p_payload_iv, p_payload_auth_tag, now()
  )
  ON CONFLICT ("fingerprint") DO UPDATE
    SET "duplicateCount" = public."WebhookEvent"."duplicateCount" + 1,
        "updatedAt" = now()
  RETURNING id, ("duplicateCount" > 0) INTO saved_id, saved_duplicate;

  RETURN QUERY SELECT saved_id, saved_duplicate;
END;
$function$;

REVOKE ALL ON FUNCTION public.ingest_meta_webhook(text, text, text, text[], integer, integer, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ingest_meta_webhook(text, text, text, text[], integer, integer, text, text, text) TO whatsapp_ai_ingress;
