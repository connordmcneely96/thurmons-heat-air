-- Admin "New Invoice" screen: store the office's QuickBooks invoice number on each invoice.
-- Run once in Cloudflare: Workers & Pages -> D1 -> thurmons-heat-air-db -> Console.
ALTER TABLE invoices ADD COLUMN reference_number TEXT;
CREATE INDEX IF NOT EXISTS idx_invoices_reference_number ON invoices(reference_number);
