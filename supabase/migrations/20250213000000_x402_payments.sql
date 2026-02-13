-- x402 Payment Columns Migration
-- Adds x402-related columns to payments table for tracking

ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS x402_payment_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS facilitator VARCHAR(255),
ADD COLUMN IF NOT EXISTS network VARCHAR(50);

COMMENT ON COLUMN payments.x402_payment_id IS 'x402 payment identifier from facilitator';
COMMENT ON COLUMN payments.facilitator IS 'Facilitator service used for payment verification';
COMMENT ON COLUMN payments.network IS 'Blockchain network used for payment (CAIP-2 format)';
