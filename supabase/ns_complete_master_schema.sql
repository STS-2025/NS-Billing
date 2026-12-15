-- ============================================================================
-- NS ASAFOETIDA (N.S. MUTHIAH & SONS) - COMPLETE MASTER DATABASE SCHEMA
-- Multi-Branch Retail Billing, POS Counter, Sales Analyzer & Inventory System
-- ============================================================================
-- INSTRUCTIONS FOR NEW SUPABASE PROJECT:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard
-- 2. Select your project -> Click "SQL Editor" on the left navigation bar
-- 3. Click "+ New Query"
-- 4. Copy and paste this ENTIRE file into the editor
-- 5. Click "RUN" (or press Ctrl + Enter)
-- 6. That's all! All tables, stored procedures, RLS policies, and seed data
--    are ready. Update VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY in your .env
-- ============================================================================

-- Extensions for UUID & cryptographic hashing
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. NS COMPANY PROFILE (Head Office)
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_company (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'N.S. Muthiah & Sons - NS Asafoetida',
  brand_name text NOT NULL DEFAULT 'NS Asafoetida',
  heritage_text text NOT NULL DEFAULT '72 ஆண்டு பாரம்பரியம் (72 Years of Tradition)',
  address text DEFAULT '43-43A, Chitrakara Street, Madurai-625001, Tamil Nadu',
  phone text DEFAULT '+91 (452) 2323966',
  email text DEFAULT 'info@nsasafoetida.com',
  gst_number text DEFAULT '33AABCN1234F1Z5',
  logo_url text DEFAULT '',
  invoice_prefix text NOT NULL DEFAULT 'NS',
  invoice_counter integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. NS BRANCHES (Multi-Branch Network)
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  address text,
  phone text,
  is_head_office boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. NS USERS (Admin, Branch Managers & Salespersons)
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid, -- Nullable so branch staff don't require Supabase auth email confirmation
  branch_id uuid REFERENCES ns_branches(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('company_admin', 'branch_admin', 'billing_operator')),
  full_name text NOT NULL DEFAULT '',
  phone text DEFAULT '',
  login_id text,
  password text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Safety check & alteration for existing databases
ALTER TABLE ns_users DROP CONSTRAINT IF EXISTS ns_users_role_check;
ALTER TABLE ns_users ADD CONSTRAINT ns_users_role_check 
  CHECK (role IN ('company_admin', 'branch_admin', 'billing_operator'));
ALTER TABLE ns_users ADD COLUMN IF NOT EXISTS login_id text;
ALTER TABLE ns_users ADD COLUMN IF NOT EXISTS password text;
ALTER TABLE ns_users ALTER COLUMN user_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ns_users_login_id ON ns_users(login_id);
CREATE INDEX IF NOT EXISTS idx_ns_users_branch_id ON ns_users(branch_id);
CREATE INDEX IF NOT EXISTS idx_ns_users_role ON ns_users(role);

-- ============================================================================
-- 4. NS PRODUCT CATEGORIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. NS PRODUCTS (With HSN Code for GST & Tally)
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text,
  barcode text,
  hsn_code text NOT NULL DEFAULT '0910',
  price numeric(12,2) NOT NULL DEFAULT 0.00,
  unit text NOT NULL DEFAULT 'pcs',
  gst_percentage numeric(5,2) NOT NULL DEFAULT 5.00,
  category_id uuid REFERENCES ns_categories(id) ON DELETE SET NULL,
  image_url text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ns_products ADD COLUMN IF NOT EXISTS image_url text DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_ns_products_barcode ON ns_products(barcode);
CREATE INDEX IF NOT EXISTS idx_ns_products_category ON ns_products(category_id);

-- ============================================================================
-- 6. NS CUSTOMERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid REFERENCES ns_branches(id) ON DELETE SET NULL,
  name text NOT NULL,
  phone text,
  email text,
  address text,
  gst_number text,
  state text DEFAULT 'Tamil Nadu',
  state_code text DEFAULT '33',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ns_customers ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES ns_branches(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_ns_customers_phone ON ns_customers(phone);
CREATE INDEX IF NOT EXISTS idx_ns_customers_branch ON ns_customers(branch_id);

-- ============================================================================
-- 7. NS INVOICES (Sales Bills & Tally Integration)
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid REFERENCES ns_branches(id) ON DELETE SET NULL,
  branch_name text NOT NULL DEFAULT 'Main Branch',
  invoice_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES ns_customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone text,
  customer_address text,
  customer_gstin text,
  salesperson_id uuid, -- No restrictive foreign key so all staff can bill
  salesperson_name text NOT NULL DEFAULT '',
  
  -- Financials
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  taxable_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  gst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  igst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  round_off numeric(6,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(12,2) NOT NULL DEFAULT 0.00,
  
  status text NOT NULL DEFAULT 'finalized' CHECK (status IN ('finalized', 'cancelled')),
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card', 'upi', 'credit')),
  payment_status text NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'pending', 'failed')),
  notes text,
  
  -- Tally Integration Status
  tally_status text NOT NULL DEFAULT 'pending' CHECK (tally_status IN ('pending', 'entered', 'exported')),
  tally_voucher_no text,
  tally_entered_at timestamptz,
  tally_entered_by text,
  
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Drop old restrictive foreign key if it existed
ALTER TABLE ns_invoices DROP CONSTRAINT IF EXISTS ns_invoices_salesperson_id_fkey;

CREATE INDEX IF NOT EXISTS idx_ns_invoices_branch ON ns_invoices(branch_id);
CREATE INDEX IF NOT EXISTS idx_ns_invoices_created ON ns_invoices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ns_invoices_tally ON ns_invoices(tally_status);
CREATE INDEX IF NOT EXISTS idx_ns_invoices_salesperson ON ns_invoices(salesperson_name);

-- ============================================================================
-- 8. NS INVOICE LINE ITEMS
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES ns_invoices(id) ON DELETE CASCADE,
  product_id uuid REFERENCES ns_products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  sku text,
  hsn_code text DEFAULT '0910',
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric(12,2) NOT NULL DEFAULT 0.00,
  gst_percentage numeric(5,2) NOT NULL DEFAULT 5.00,
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  gst_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  total numeric(12,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ns_invoice_items_invoice ON ns_invoice_items(invoice_id);

-- ============================================================================
-- 9. NS PAYMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES ns_invoices(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL DEFAULT 0.00,
  payment_method text NOT NULL DEFAULT 'cash',
  payment_status text NOT NULL DEFAULT 'completed',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ns_payments_invoice ON ns_payments(invoice_id);

-- ============================================================================
-- 10. NS AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid, -- No restrictive foreign key constraint to avoid billing lockups
  user_name text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ns_audit_logs DROP CONSTRAINT IF EXISTS ns_audit_logs_user_id_fkey;
CREATE INDEX IF NOT EXISTS idx_ns_audit_logs_created ON ns_audit_logs(created_at DESC);

-- ============================================================================
-- 11. INVENTORY & STOCK MANAGEMENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS ns_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES ns_branches(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES ns_products(id) ON DELETE CASCADE,
  quantity numeric(12,2) NOT NULL DEFAULT 0.00,
  min_stock_alert numeric(12,2) NOT NULL DEFAULT 10.00,
  last_updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  UNIQUE (branch_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_ns_inventory_branch ON ns_inventory(branch_id);
CREATE INDEX IF NOT EXISTS idx_ns_inventory_product ON ns_inventory(product_id);

CREATE TABLE IF NOT EXISTS ns_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES ns_branches(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES ns_products(id) ON DELETE CASCADE,
  movement_type text NOT NULL, -- 'inward', 'damage', 'sale', 'set'
  quantity numeric(12,2) NOT NULL,
  previous_stock numeric(12,2) NOT NULL DEFAULT 0.00,
  new_stock numeric(12,2) NOT NULL,
  reason text,
  user_name text DEFAULT 'Staff',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ns_movements_branch ON ns_stock_movements(branch_id);
CREATE INDEX IF NOT EXISTS idx_ns_movements_product ON ns_stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_ns_movements_created ON ns_stock_movements(created_at DESC);

-- ============================================================================
-- 12. ATOMIC INVOICE FINALIZATION STORED PROCEDURE
-- ============================================================================
CREATE OR REPLACE FUNCTION ns_create_finalized_invoice(
  p_branch_id uuid,
  p_branch_name text,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_address text,
  p_customer_gstin text,
  p_salesperson_id uuid,
  p_salesperson_name text,
  p_subtotal numeric,
  p_discount_amount numeric,
  p_taxable_amount numeric,
  p_gst_amount numeric,
  p_grand_total numeric,
  p_payment_method text,
  p_payment_status text,
  p_notes text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_company_id uuid;
  v_invoice_id uuid;
  v_invoice_number text;
  v_prefix text := 'NS';
  v_branch_code text := '';
  v_next_val integer;
  v_item jsonb;
  v_cgst numeric;
  v_sgst numeric;
  v_igst numeric := 0.00;
  v_round_off numeric := 0.00;
BEGIN
  -- 1. Fetch branch code
  IF p_branch_id IS NOT NULL THEN
    SELECT code INTO v_branch_code FROM ns_branches WHERE id = p_branch_id;
  END IF;

  -- 2. Fetch invoice prefix and increment counter safely (with WHERE clause for pg_safeupdate)
  SELECT id, invoice_prefix INTO v_company_id, v_prefix FROM ns_company ORDER BY created_at ASC LIMIT 1;
  IF v_prefix IS NULL THEN
    v_prefix := 'NS';
  END IF;

  IF v_company_id IS NOT NULL THEN
    UPDATE ns_company 
    SET invoice_counter = invoice_counter + 1,
        updated_at = now()
    WHERE id = v_company_id
    RETURNING invoice_counter INTO v_next_val;
  END IF;

  IF v_next_val IS NULL THEN
    v_next_val := 1;
  END IF;

  -- Format invoice number: e.g. NS-CBE-000001
  IF v_branch_code IS NOT NULL AND v_branch_code <> '' THEN
    v_invoice_number := v_prefix || '-' || v_branch_code || '-' || LPAD(v_next_val::text, 6, '0');
  ELSE
    v_invoice_number := v_prefix || '-' || LPAD(v_next_val::text, 6, '0');
  END IF;

  -- 3. Calculate CGST / SGST split (Intra-state Tamil Nadu = 50% each)
  v_cgst := ROUND((p_gst_amount / 2.0), 2);
  v_sgst := p_gst_amount - v_cgst;

  -- 4. Insert finalized invoice
  v_invoice_id := gen_random_uuid();
  INSERT INTO ns_invoices (
    id, invoice_number, branch_id, branch_name, customer_id, customer_name,
    customer_phone, customer_address, customer_gstin, salesperson_id, salesperson_name,
    subtotal, discount_amount, taxable_amount, gst_amount, cgst_amount, sgst_amount,
    igst_amount, round_off, grand_total, payment_method, payment_status, notes, status
  ) VALUES (
    v_invoice_id, v_invoice_number, p_branch_id, COALESCE(p_branch_name, 'Main Branch'),
    p_customer_id, COALESCE(p_customer_name, 'Walk-in Customer'),
    p_customer_phone, p_customer_address, p_customer_gstin,
    p_salesperson_id, COALESCE(p_salesperson_name, 'Staff'),
    p_subtotal, p_discount_amount, p_taxable_amount, p_gst_amount, v_cgst, v_sgst,
    v_igst, v_round_off, p_grand_total, COALESCE(p_payment_method, 'cash'),
    COALESCE(p_payment_status, 'paid'), p_notes, 'finalized'
  );

  -- 5. Insert line items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO ns_invoice_items (
      invoice_id, product_id, product_name, sku, hsn_code, quantity,
      unit_price, gst_percentage, subtotal, cgst_amount, sgst_amount, gst_amount, total
    ) VALUES (
      v_invoice_id,
      CASE 
        WHEN (v_item->>'product_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' 
        THEN (v_item->>'product_id')::uuid 
        ELSE NULL 
      END,
      COALESCE(v_item->>'product_name', 'Item'),
      COALESCE(v_item->>'sku', ''),
      COALESCE(v_item->>'hsn_code', '0910'),
      COALESCE((v_item->>'quantity')::integer, 1),
      COALESCE((v_item->>'unit_price')::numeric, 0.00),
      COALESCE((v_item->>'gst_percentage')::numeric, 5.00),
      COALESCE((v_item->>'subtotal')::numeric, 0.00),
      ROUND(COALESCE((v_item->>'gst_amount')::numeric, 0.00) / 2.0, 2),
      COALESCE((v_item->>'gst_amount')::numeric, 0.00) - ROUND(COALESCE((v_item->>'gst_amount')::numeric, 0.00) / 2.0, 2),
      COALESCE((v_item->>'gst_amount')::numeric, 0.00),
      COALESCE((v_item->>'total')::numeric, 0.00)
    );

    -- Auto-deduct stock if inventory record exists for branch & product
    IF p_branch_id IS NOT NULL AND (v_item->>'product_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      BEGIN
        UPDATE ns_inventory
        SET quantity = GREATEST(0, quantity - COALESCE((v_item->>'quantity')::numeric, 1)),
            last_updated_at = now()
        WHERE branch_id = p_branch_id AND product_id = (v_item->>'product_id')::uuid;

        INSERT INTO ns_stock_movements (
          branch_id, product_id, movement_type, quantity, previous_stock, new_stock, reason, user_name
        )
        SELECT 
          p_branch_id,
          (v_item->>'product_id')::uuid,
          'sale',
          -(COALESCE((v_item->>'quantity')::numeric, 1)),
          inv.quantity + COALESCE((v_item->>'quantity')::numeric, 1),
          inv.quantity,
          'Bill Sale: ' || v_invoice_number,
          COALESCE(p_salesperson_name, 'Staff')
        FROM ns_inventory inv
        WHERE inv.branch_id = p_branch_id AND inv.product_id = (v_item->>'product_id')::uuid;
      EXCEPTION WHEN undefined_table THEN
        NULL;
      END;
    END IF;
  END LOOP;

  -- 6. Insert payment record
  INSERT INTO ns_payments (
    invoice_id, amount, payment_method, payment_status
  ) VALUES (
    v_invoice_id, p_grand_total, COALESCE(p_payment_method, 'cash'), COALESCE(p_payment_status, 'paid')
  );

  -- 7. Audit log (user_id is safe as constraint is dropped)
  INSERT INTO ns_audit_logs (
    user_id, user_name, action, entity_type, entity_id, details
  ) VALUES (
    p_salesperson_id, p_salesperson_name, 'create_bill', 'invoice', v_invoice_id,
    jsonb_build_object('invoice_number', v_invoice_number, 'branch', p_branch_name, 'grand_total', p_grand_total)
  );

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'branch_name', p_branch_name,
    'created_at', now()
  );
END;
$$;

-- ============================================================================
-- 12. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE ns_company ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE ns_stock_movements ENABLE ROW LEVEL SECURITY;

-- Clean existing policies
DROP POLICY IF EXISTS "allow_all_company" ON ns_company;
DROP POLICY IF EXISTS "allow_all_ns_branches" ON ns_branches;
DROP POLICY IF EXISTS "allow_all_ns_users" ON ns_users;
DROP POLICY IF EXISTS "allow_all_categories" ON ns_categories;
DROP POLICY IF EXISTS "allow_all_products" ON ns_products;
DROP POLICY IF EXISTS "allow_all_customers" ON ns_customers;
DROP POLICY IF EXISTS "allow_all_invoices" ON ns_invoices;
DROP POLICY IF EXISTS "allow_all_invoice_items" ON ns_invoice_items;
DROP POLICY IF EXISTS "allow_all_payments" ON ns_payments;
DROP POLICY IF EXISTS "allow_all_audit_logs" ON ns_audit_logs;
DROP POLICY IF EXISTS "allow_all_inventory" ON ns_inventory;
DROP POLICY IF EXISTS "allow_all_stock_movements" ON ns_stock_movements;

-- Apply unified public access policies
CREATE POLICY "allow_all_company" ON ns_company FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_ns_branches" ON ns_branches FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_ns_users" ON ns_users FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_categories" ON ns_categories FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_products" ON ns_products FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_customers" ON ns_customers FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_invoices" ON ns_invoices FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_invoice_items" ON ns_invoice_items FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_payments" ON ns_payments FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_audit_logs" ON ns_audit_logs FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_inventory" ON ns_inventory FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_stock_movements" ON ns_stock_movements FOR ALL TO public USING (true) WITH CHECK (true);

-- RLS policies do not grant table privileges to Supabase API roles.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON TABLE
  public.ns_company,
  public.ns_categories,
  public.ns_products,
  public.ns_customers
TO anon, authenticated;
GRANT UPDATE ON TABLE public.ns_products TO anon, authenticated;

DROP POLICY IF EXISTS app_update_products ON public.ns_products;
CREATE POLICY app_update_products ON public.ns_products
  FOR UPDATE TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS app_read_customers ON public.ns_customers;
CREATE POLICY app_read_customers ON public.ns_customers
  FOR SELECT TO anon, authenticated
  USING (true);

-- ============================================================================
-- 13. SEED INITIAL DATA (Company, Branches, Managers & Products)
-- ============================================================================

-- A. Head Office Profile
INSERT INTO ns_company (id, name, brand_name, address, phone, email, invoice_prefix)
SELECT 
  '85765a1e-b0ba-4a3c-b939-4d400166d176',
  'N.S. Muthiah & Sons - NS Asafoetida',
  'NS Asafoetida',
  '43-43A, Chitrakara Street, Madurai-625001, Tamil Nadu',
  '+91 (452) 2323966',
  'info@nsasafoetida.com',
  'NS'
WHERE NOT EXISTS (SELECT 1 FROM ns_company);

-- B. Default Branches
INSERT INTO ns_branches (id, name, code, address, phone, is_head_office)
VALUES 
  ('f493404a-b6e8-4fe2-94d2-2967ac7c85cf', 'Coimbatore', 'CBE', '124, Raja Street, Coimbatore-641001', '+91 94431 00000', false),
  ('c9568dd2-9810-4b09-9917-438f6413d315', 'Madurai', 'MDU', '43-43A, Chitrakara Street, Madurai-625001', '8667521354', true)
ON CONFLICT (code) DO NOTHING;

-- C. Default Built-in Accounts (Admin & Branch Managers)
INSERT INTO ns_users (id, branch_id, role, full_name, phone, login_id, password, is_active)
VALUES
  ('7210e7f8-a3e2-4d5d-b00e-a30e403e6186', null, 'company_admin', 'NS Admin', '+91 452 2323966', 'admin', 'admin123', true),
  ('41e4309a-00af-4324-a8a5-cad2dfe72b43', 'f493404a-b6e8-4fe2-94d2-2967ac7c85cf', 'branch_admin', 'Coimbatore Manager', '+91 94431 00000', 'cbe_branch', 'ns@123', true),
  ('ac9440ae-96e5-4148-baa2-6a691d390a97', 'c9568dd2-9810-4b09-9917-438f6413d315', 'branch_admin', 'Madurai Manager', '8667521354', 'mdu_branch', 'ns@123', true)
ON CONFLICT (id) DO UPDATE SET
  login_id = EXCLUDED.login_id,
  password = EXCLUDED.password,
  is_active = true;

-- D. Default Categories
INSERT INTO ns_categories (id, name)
VALUES 
  ('11111111-1111-1111-1111-111111111111', 'Compounded Asafoetida Powder (பெருங்காயத்தூள்)'),
  ('22222222-2222-2222-2222-222222222222', 'Asafoetida Cake / Solid (கட்டிப் பெருங்காயம்)'),
  ('33333333-3333-3333-3333-333333333333', 'Spices & Masala (மசாலா வகைகள்)')
ON CONFLICT (name) DO NOTHING;

-- E. Default Initial Products (Official NS Muthiah & Sons Price List)
INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 50g x 40 pkts Bags', 'NS-BAG-50G-40P', '890123450001', '0910', 2310.48, 'Per Bag', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 50g x 40 pkts Bags');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 20g x 50 pkts Bags', 'NS-BAG-20G-50P', '890123450002', '0910', 1158.10, 'Per Bag', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 20g x 50 pkts Bags');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 15g x 100 pkts Bags', 'NS-BAG-15G-100P', '890123450003', '0910', 1748.58, 'Per Bag', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 15g x 100 pkts Bags');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 15g x 60 Pkts Bags', 'NS-BAG-15G-60P', '890123450004', '0910', 1054.29, 'Per Bag', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 15g x 60 Pkts Bags');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 5g x 100 Pieces C/Box', 'NS-BOX-5G-100PC', '890123450005', '0910', 584.77, 'Per Box', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 5g x 100 Pieces C/Box');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 100g x 10 Pkts Bundle', 'NS-BUN-100G-10P', '890123450006', '0910', 1153.34, 'Per Bundle', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 100g x 10 Pkts Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 200g x 10 Pkts Bundle', 'NS-BUN-200G-10P', '890123450007', '0910', 2300.96, 'Per Bundle', 5.00, '8b03b1d4-3ae0-406d-afc1-7ccc3e33d36a', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 200g x 10 Pkts Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 100g x 5 Powder Bundle', 'NS-POW-100G-5BUN', '890123450008', '0910', 595.24, 'Per Bundle', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 100g x 5 Powder Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 50g x 10 Powder Bundle', 'NS-POW-50G-10BUN', '890123450009', '0910', 599.05, 'Per Bundle', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 50g x 10 Powder Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 20g x 10 Powder Bundle', 'NS-POW-20G-10BUN', '890123450010', '0910', 251.43, 'Per Bundle', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 20g x 10 Powder Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 10g x 25 Powder Bundle', 'NS-POW-10G-25BUN', '890123450011', '0910', 317.15, 'Per Bundle', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 10g x 25 Powder Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam 10g x 10 Powder Bundle', 'NS-POW-10G-10BUN', '890123450012', '0910', 127.62, 'Per Bundle', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam 10g x 10 Powder Bundle');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam Powder 500gm Jar', 'NS-POW-500G-JAR', '890123450013', '0910', 585.72, 'Per Jar', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam Powder 500gm Jar');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam Powder 50gm Pkts kg', 'NS-POW-50G-KG', '890123450014', '0910', 1140.96, 'kg', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam Powder 50gm Pkts kg');

INSERT INTO ns_products (name, sku, barcode, hsn_code, price, unit, gst_percentage, category_id, is_active)
SELECT 'N.S.Misky Kayam Powder 100gm Pkts kg', 'NS-POW-100G-KG', '890123450015', '0910', 1140.96, 'kg', 5.00, 'e593db4b-6556-4b71-821d-7cd92ad0c8df', true
WHERE NOT EXISTS (SELECT 1 FROM ns_products WHERE name = 'N.S.Misky Kayam Powder 100gm Pkts kg');

-- E. Initial Branch Stock Inventory (50 units each for active products)
INSERT INTO ns_inventory (branch_id, product_id, quantity, min_stock_alert)
SELECT b.id, p.id, 50.00, 10.00
FROM ns_branches b
CROSS JOIN ns_products p
ON CONFLICT (branch_id, product_id) DO NOTHING;

-- ============================================================================
-- MASTER SCHEMA SETUP COMPLETED SUCCESSFULLY!
-- ============================================================================
