BEGIN;

CREATE TYPE public."BookingAppointmentStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

ALTER TABLE public."BookingRequest"
  ADD COLUMN "requestedSlotStartAt" timestamptz(3),
  ADD COLUMN "requestedSlotEndAt" timestamptz(3);

CREATE TABLE public."BookingAppointment" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "bookingRequestId" text,
  "conversationId" text,
  "customerName" text,
  "customerPhone" text NOT NULL,
  "serviceRequested" text,
  "startAt" timestamptz(3) NOT NULL,
  "endAt" timestamptz(3) NOT NULL,
  "status" public."BookingAppointmentStatus" NOT NULL DEFAULT 'CONFIRMED',
  "notes" text,
  "cancelledAt" timestamptz(3),
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "BookingAppointment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BookingAppointment_bookingRequestId_key" UNIQUE ("bookingRequestId"),
  CONSTRAINT "BookingAppointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BookingAppointment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BookingAppointment_bookingRequestId_fkey" FOREIGN KEY ("bookingRequestId") REFERENCES public."BookingRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "BookingAppointment_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES public."Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "BookingAppointment_window_check" CHECK ("endAt" > "startAt")
);

CREATE INDEX "BookingAppointment_org_business_status_window_idx"
  ON public."BookingAppointment"("organizationId", "businessId", "status", "startAt", "endAt");
CREATE INDEX "BookingAppointment_businessId_customerPhone_idx"
  ON public."BookingAppointment"("businessId", "customerPhone");

GRANT SELECT, INSERT, UPDATE ON public."BookingAppointment" TO whatsapp_ai_runtime, whatsapp_ai_worker;
ALTER TABLE public."BookingAppointment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BookingAppointment" FORCE ROW LEVEL SECURITY;

CREATE POLICY booking_appointment_read_scope ON public."BookingAppointment"
  FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
  );

CREATE POLICY booking_appointment_insert_scope ON public."BookingAppointment"
  FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "BookingAppointment"."businessId"
        AND b."organizationId" = "BookingAppointment"."organizationId"
    )
    AND (
      "bookingRequestId" IS NULL OR EXISTS (
        SELECT 1 FROM public."BookingRequest" br
        WHERE br."id" = "BookingAppointment"."bookingRequestId"
          AND br."businessId" = "BookingAppointment"."businessId"
      )
    )
    AND (
      "conversationId" IS NULL OR EXISTS (
        SELECT 1 FROM public."Conversation" c
        WHERE c."id" = "BookingAppointment"."conversationId"
          AND c."businessId" = "BookingAppointment"."businessId"
      )
    )
  );

CREATE POLICY booking_appointment_update_scope ON public."BookingAppointment"
  FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
  )
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "BookingAppointment"."businessId"
        AND b."organizationId" = "BookingAppointment"."organizationId"
    )
    AND (
      "bookingRequestId" IS NULL OR EXISTS (
        SELECT 1 FROM public."BookingRequest" br
        WHERE br."id" = "BookingAppointment"."bookingRequestId"
          AND br."businessId" = "BookingAppointment"."businessId"
      )
    )
    AND (
      "conversationId" IS NULL OR EXISTS (
        SELECT 1 FROM public."Conversation" c
        WHERE c."id" = "BookingAppointment"."conversationId"
          AND c."businessId" = "BookingAppointment"."businessId"
      )
    )
  );

CREATE POLICY booking_appointment_migrator_all ON public."BookingAppointment"
  FOR ALL TO whatsapp_ai_migrator
  USING (true) WITH CHECK (true);

COMMIT;
