-- V8: vehicle segments + powertrain.
--
-- Until now "VehicleCategory" mixed two different things: what a vehicle IS (motorcycle, scooter) and what DRIVES it
-- (ELECTRIC), plus one catch-all COMMERCIAL for everything from an auto-rickshaw to a 16-tonne truck. This splits it
-- into two independent axes:
--
--   "VehicleCategory" (segment)  MOTORCYCLE, SCOOTER, THREE_WHEELER_PASSENGER, THREE_WHEELER_CARGO,
--                                SMALL_COMMERCIAL, LIGHT_TRUCK, HEAVY_TRUCK, BUS
--   "Powertrain"                 PETROL, DIESEL, CNG, LPG, ELECTRIC
--
-- Electric becomes a filter across every segment (an e-rickshaw is THREE_WHEELER_PASSENGER + ELECTRIC).
-- The vendor-side "VehicleSegment" list is aligned to the same segments (plus PASSENGER_CAR and OTHER, which
-- suppliers may serve but the catalogue does not list), so a supplier's segments map 1:1 onto catalogue pages.
--
-- Data mapping (production had only MOTORCYCLE/SCOOTER vehicles when this was written; the rest is defensive):
--   Vehicle  ELECTRIC           -> SCOOTER + powertrain ELECTRIC   (review: an electric motorcycle needs a manual fix)
--   Vehicle  COMMERCIAL         -> THREE_WHEELER_CARGO             (the old card's tagline was "Load carriers & three-wheelers")
--   VehicleType ELECTRIC row    -> deleted (there is no "Electric" segment card any more)
--   VehicleType COMMERCIAL row  -> THREE_WHEELER_CARGO
--   Vendor   THREE_WHEELER      -> THREE_WHEELER_PASSENGER + THREE_WHEELER_CARGO
--   Vendor   COMMERCIAL_VEHICLE -> SMALL_COMMERCIAL + LIGHT_TRUCK + HEAVY_TRUCK + BUS
--
-- Runs in one transaction (Flyway default), so a failure leaves the database exactly as it was. Guarded so it is a
-- no-op if the new enum values are already present. Mirrored by hand in prisma/schema.prisma.

-- ---------------------------------------------------------------------------------------------------------
-- 1. Powertrain, captured before the ELECTRIC category value disappears.
-- ---------------------------------------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE "Powertrain" AS ENUM ('PETROL', 'DIESEL', 'CNG', 'LPG', 'ELECTRIC');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public."Vehicle" ADD COLUMN IF NOT EXISTS "powertrain" "Powertrain" NOT NULL DEFAULT 'PETROL';

UPDATE public."Vehicle" SET "powertrain" = 'ELECTRIC' WHERE "category"::text = 'ELECTRIC';

CREATE INDEX IF NOT EXISTS "Vehicle_powertrain_isActive_idx" ON public."Vehicle" ("powertrain", "isActive");

-- ---------------------------------------------------------------------------------------------------------
-- 2. "VehicleCategory": swap the enum for the segment list. Postgres cannot drop enum values, and new values
--    added with ALTER TYPE ... ADD VALUE are unusable inside the same transaction, so build a new type, convert
--    the two columns that use it, then take over the old name.
-- ---------------------------------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
                WHERE t.typname = 'VehicleCategory' AND e.enumlabel = 'BUS') THEN
        RETURN;
    END IF;

    CREATE TYPE "VehicleCategory_v8" AS ENUM (
        'MOTORCYCLE', 'SCOOTER',
        'THREE_WHEELER_PASSENGER', 'THREE_WHEELER_CARGO',
        'SMALL_COMMERCIAL', 'LIGHT_TRUCK', 'HEAVY_TRUCK', 'BUS');

    -- One card image per segment (unique): the old "Electric" card has no segment to become.
    DELETE FROM public."VehicleType" WHERE "category"::text = 'ELECTRIC';

    ALTER TABLE public."VehicleType" ALTER COLUMN "category" TYPE "VehicleCategory_v8"
        USING (CASE "category"::text WHEN 'COMMERCIAL' THEN 'THREE_WHEELER_CARGO' ELSE "category"::text END)::"VehicleCategory_v8";

    ALTER TABLE public."Vehicle" ALTER COLUMN "category" TYPE "VehicleCategory_v8"
        USING (CASE "category"::text
                   WHEN 'ELECTRIC'   THEN 'SCOOTER'
                   WHEN 'COMMERCIAL' THEN 'THREE_WHEELER_CARGO'
                   ELSE "category"::text END)::"VehicleCategory_v8";

    DROP TYPE "VehicleCategory";
    ALTER TYPE "VehicleCategory_v8" RENAME TO "VehicleCategory";
END $$;

-- ---------------------------------------------------------------------------------------------------------
-- 3. "VehicleSegment" (Vendor."vehicleSegments", an array): same swap. ALTER ... USING cannot hold a subquery,
--    so the array expansion lives in a throwaway function.
-- ---------------------------------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
                WHERE t.typname = 'VehicleSegment' AND e.enumlabel = 'BUS') THEN
        RETURN;
    END IF;

    CREATE TYPE "VehicleSegment_v8" AS ENUM (
        'MOTORCYCLE', 'SCOOTER',
        'THREE_WHEELER_PASSENGER', 'THREE_WHEELER_CARGO',
        'SMALL_COMMERCIAL', 'LIGHT_TRUCK', 'HEAVY_TRUCK', 'BUS',
        'PASSENGER_CAR', 'OTHER');

    CREATE FUNCTION public.mx_v8_vehicle_segments(old text[]) RETURNS "VehicleSegment_v8"[]
        LANGUAGE sql IMMUTABLE AS $fn$
        SELECT coalesce(array_agg(DISTINCT s::"VehicleSegment_v8" ORDER BY s::"VehicleSegment_v8"), '{}')
          FROM unnest(old) AS o(v),
               LATERAL unnest(CASE o.v
                   WHEN 'THREE_WHEELER'      THEN ARRAY['THREE_WHEELER_PASSENGER', 'THREE_WHEELER_CARGO']
                   WHEN 'COMMERCIAL_VEHICLE' THEN ARRAY['SMALL_COMMERCIAL', 'LIGHT_TRUCK', 'HEAVY_TRUCK', 'BUS']
                   ELSE ARRAY[o.v] END) AS s
    $fn$;

    ALTER TABLE public."Vendor" ALTER COLUMN "vehicleSegments" DROP DEFAULT;
    ALTER TABLE public."Vendor" ALTER COLUMN "vehicleSegments" TYPE "VehicleSegment_v8"[]
        USING public.mx_v8_vehicle_segments("vehicleSegments"::text[]);

    DROP FUNCTION public.mx_v8_vehicle_segments(text[]);
    DROP TYPE "VehicleSegment";
    ALTER TYPE "VehicleSegment_v8" RENAME TO "VehicleSegment";

    ALTER TABLE public."Vendor" ALTER COLUMN "vehicleSegments" SET DEFAULT ARRAY[]::"VehicleSegment"[];
END $$;
