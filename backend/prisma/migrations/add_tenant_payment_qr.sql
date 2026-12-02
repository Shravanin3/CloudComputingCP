-- Migration: Add tenant payment QR and banking/UPI fields
-- Allows each shop (Tenant) to either generate a UPI QR from UPI/bank details
-- or upload a custom QR image.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentQrMode') THEN
    CREATE TYPE "PaymentQrMode" AS ENUM ('GENERATED', 'UPLOADED');
  END IF;
END
$$;

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS payment_qr_mode "PaymentQrMode" NOT NULL DEFAULT 'GENERATED',
  ADD COLUMN IF NOT EXISTS upi_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS upi_payee_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(34),
  ADD COLUMN IF NOT EXISTS bank_ifsc_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS qr_image_url TEXT;
