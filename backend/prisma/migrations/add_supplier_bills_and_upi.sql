-- Migration: Add supplier UPI/bank details and purchase bill payment tracking
ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS upi_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(34),
  ADD COLUMN IF NOT EXISTS bank_ifsc_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120);

ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS paid_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'CREDIT',
  ADD COLUMN IF NOT EXISTS notes TEXT;
