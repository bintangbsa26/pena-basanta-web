export const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_phase text NOT NULL DEFAULT 'SALES',
  theme_mode text NOT NULL DEFAULT 'USER_TOGGLE',
  theme_tokens jsonb NOT NULL,
  payment_config jsonb NOT NULL,
  event_meta jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS page_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  is_visible boolean NOT NULL DEFAULT true,
  content_draft jsonb NOT NULL,
  content_published jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  class_name text NOT NULL,
  title text NOT NULL,
  tagline text NOT NULL,
  synopsis_short text NOT NULL,
  synopsis_full text NOT NULL,
  poster_url text NOT NULL,
  trailer_url text NOT NULL DEFAULT '',
  schedule_label text NOT NULL DEFAULT '[REAL DATA - Jadwal tampil diatur di Admin]',
  duration_label text NOT NULL DEFAULT '[REAL DATA - Estimasi durasi]',
  age_guidance text NOT NULL DEFAULT 'Semua Umur',
  cast_and_crew jsonb NOT NULL DEFAULT '[]'::jsonb,
  region_theme_key text NOT NULL DEFAULT 'soga',
  publish_state text NOT NULL DEFAULT 'PUBLISHED',
  sort_order integer NOT NULL DEFAULT 0,
  archive_media jsonb NOT NULL DEFAULT '{"photos":[],"recording_url":""}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS show_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id uuid REFERENCES shows(id) ON DELETE SET NULL,
  session_name text NOT NULL,
  start_at timestamptz,
  physical_capacity integer NOT NULL CHECK (physical_capacity >= 0),
  booked_count integer NOT NULL DEFAULT 0 CHECK (booked_count >= 0 AND booked_count <= physical_capacity),
  onsite_reserved_count integer NOT NULL DEFAULT 0 CHECK (onsite_reserved_count >= 0)
);

CREATE TABLE IF NOT EXISTS ticket_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sku_type text NOT NULL DEFAULT 'ALL_ACCESS',
  price_idr integer NOT NULL CHECK (price_idr >= 0),
  max_per_order integer NOT NULL DEFAULT 5 CHECK (max_per_order >= 1 AND max_per_order <= 10),
  product_quota integer CHECK (product_quota IS NULL OR product_quota >= 0),
  sold_count integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sales_start_at timestamptz,
  sales_end_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ticket_product_sessions (
  ticket_product_id uuid NOT NULL REFERENCES ticket_products(id) ON DELETE CASCADE,
  show_session_id uuid NOT NULL REFERENCES show_sessions(id) ON DELETE CASCADE,
  PRIMARY KEY (ticket_product_id, show_session_id)
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('SUPER_ADMIN', 'LOKET_STAFF')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS booking_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code text NOT NULL UNIQUE,
  access_token text NOT NULL UNIQUE,
  ticket_product_id uuid NOT NULL REFERENCES ticket_products(id),
  supported_show_id uuid REFERENCES shows(id) ON DELETE SET NULL,
  entitlement_snapshot jsonb NOT NULL,
  buyer_name text NOT NULL,
  buyer_phone text NOT NULL,
  buyer_email text NOT NULL,
  buyer_category text NOT NULL CHECK (buyer_category IN ('SISWA', 'GURU', 'ORTU', 'ALUMNI', 'UMUM')),
  quantity integer NOT NULL CHECK (quantity >= 1 AND quantity <= 5),
  subtotal_idr integer NOT NULL CHECK (subtotal_idr >= 0),
  fee_idr integer NOT NULL DEFAULT 0 CHECK (fee_idr >= 0),
  unique_code_idr integer NOT NULL DEFAULT 0 CHECK (unique_code_idr >= 0),
  total_idr integer NOT NULL CHECK (total_idr >= 0),
  payment_method text NOT NULL CHECK (payment_method IN ('PG_AUTO', 'MANUAL_TRANSFER', 'PAY_AT_SCHOOL')),
  status text NOT NULL CHECK (status IN (
    'PENDING_PG',
    'PENDING_MANUAL',
    'RESERVED_ONSITE',
    'PAID',
    'REDEEMED',
    'CANCELLED',
    'LATE_PAYMENT_NEEDS_REVIEW'
  )),
  pg_reference text UNIQUE,
  pg_payment_url text,
  pg_expires_at timestamptz,
  cancellation_reason text,
  email_delivery_status text NOT NULL DEFAULT 'PENDING',
  paid_at timestamptz,
  redeemed_at timestamptz,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  canceled_by uuid REFERENCES users(id) ON DELETE SET NULL,
  redeemed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_order_id uuid NOT NULL REFERENCES booking_orders(id) ON DELETE CASCADE,
  private_object_path text NOT NULL,
  mime_type text NOT NULL,
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0),
  file_sha256 text NOT NULL,
  review_status text NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  review_note text,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_label text NOT NULL DEFAULT 'SYSTEM',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  metadata_before jsonb,
  metadata_after jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teaser_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_order_id uuid REFERENCES booking_orders(id) ON DELETE SET NULL,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  provider text NOT NULL,
  status text NOT NULL,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_orders_status ON booking_orders(status);
CREATE INDEX IF NOT EXISTS idx_booking_orders_phone_status ON booking_orders(buyer_phone, status);
CREATE INDEX IF NOT EXISTS idx_booking_orders_created_at ON booking_orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_proofs_sha256 ON payment_proofs(file_sha256);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions(expires_at);
`;
