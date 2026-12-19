BEGIN;

ALTER TABLE public."ContactTag" ADD COLUMN "nameNormalized" text;
UPDATE public."ContactTag" SET "nameNormalized" = lower("name");
ALTER TABLE public."ContactTag" ALTER COLUMN "nameNormalized" SET NOT NULL;
ALTER TABLE public."ContactTag" DROP CONSTRAINT "ContactTag_businessId_name_key";
ALTER TABLE public."ContactTag" ADD CONSTRAINT "ContactTag_businessId_nameNormalized_key" UNIQUE ("businessId", "nameNormalized");

COMMIT;
