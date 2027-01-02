-- HOMEN — Cloudflare D1 schema (replaces Supabase)
-- Apply: wrangler d1 execute homen-db --remote --file=migrations/0001_init.sql

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ar TEXT,
  color TEXT,
  color_ar TEXT,
  price INTEGER NOT NULL DEFAULT 0,
  compare_at INTEGER NOT NULL DEFAULT 0,
  category TEXT,
  drop_name TEXT,
  badge TEXT,
  variant TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  sizes TEXT NOT NULL DEFAULT '{}',
  description TEXT,
  description_ar TEXT,
  video_src TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  last_write_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  src TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'flat' CHECK (role IN ('flat','model','flip','video')),
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_images_product ON product_images(product_id, position);

-- Public settings + page copy (storefront reads without login)
CREATE TABLE IF NOT EXISTS shop_public (
  id TEXT PRIMARY KEY DEFAULT 'default',
  data TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Private shop row: orders, customers, private settings (admin only)
CREATE TABLE IF NOT EXISTS shop_state (
  id TEXT PRIMARY KEY DEFAULT 'default',
  data TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Owner-only admin auth. No public signup. Password = PBKDF2-SHA256.
CREATE TABLE IF NOT EXISTS admin_users (
  email TEXT PRIMARY KEY,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT PRIMARY KEY,
  fails INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0
);
