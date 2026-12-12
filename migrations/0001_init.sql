-- Ombudly schema. Report contents are end-to-end encrypted in the browser;
-- the server only stores ciphertext (columns named *_ct) plus workflow metadata.

CREATE TABLE orgs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  employee_band TEXT NOT NULL DEFAULT '50-249',
  plan TEXT NOT NULL DEFAULT 'trial',             -- trial | free | starter | growth | partner
  plan_status TEXT NOT NULL DEFAULT 'active',     -- active | past_due | canceled
  trial_ends_at INTEGER,
  paddle_customer_id TEXT,
  paddle_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',          -- active | suspended
  public_key TEXT NOT NULL,                       -- org ECDH P-256 public key (JWK JSON)
  recovery_wrapped_key TEXT NOT NULL,             -- org private key wrapped with recovery-code key
  recovery_salt TEXT NOT NULL,
  recovery_auth_hash TEXT NOT NULL,               -- PBKDF2(server) of client-derived recovery auth key
  recovery_auth_salt TEXT NOT NULL,
  intro_text TEXT NOT NULL DEFAULT '',
  locales TEXT NOT NULL DEFAULT '["en"]',
  case_seq INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'handler',           -- owner | admin | handler
  kdf_salt TEXT NOT NULL,                         -- salt for client-side PBKDF2 of the password
  auth_hash TEXT NOT NULL,                        -- server PBKDF2 of the client auth key
  auth_salt TEXT NOT NULL,
  wrapped_key TEXT NOT NULL,                      -- org private key wrapped with the user's password key
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  disabled INTEGER NOT NULL DEFAULT 0,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX users_org ON users(org_id);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,                       -- SHA-256 of the cookie token
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,                -- SHA-256 of the invite id token (the key half stays in the URL fragment)
  wrapped_key TEXT NOT NULL,                      -- org private key wrapped with a key from the URL fragment
  invited_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX invites_org ON invites(org_id);

CREATE TABLE cases (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  ref TEXT NOT NULL,                              -- human reference, e.g. C-0007
  lookup_hash TEXT NOT NULL UNIQUE,               -- SHA-256 of the client lookup token derived from the case code
  status TEXT NOT NULL DEFAULT 'new',             -- new | acknowledged | investigating | closed
  category TEXT NOT NULL DEFAULT 'other',
  locale TEXT NOT NULL DEFAULT 'en',
  reporter_public_key TEXT NOT NULL,              -- reporter ECDH public key (JWK JSON)
  reporter_wrapped_key TEXT NOT NULL,             -- reporter private key wrapped with case-code key
  payload_ct TEXT NOT NULL,                       -- encrypted report (sealed to org + reporter)
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  ack_due_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  feedback_due_at INTEGER NOT NULL,
  feedback_at INTEGER,
  closed_at INTEGER,
  updated_at INTEGER NOT NULL,
  reporter_unread INTEGER NOT NULL DEFAULT 0,
  staff_unread INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX cases_org ON cases(org_id, created_at);
CREATE INDEX cases_due ON cases(status, ack_due_at, feedback_due_at);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,                           -- reporter | staff
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  internal INTEGER NOT NULL DEFAULT 0,            -- internal notes: sealed to org only, never shown to reporter
  body_ct TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX messages_case ON messages(case_id, created_at);

CREATE TABLE attachments (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  message_id TEXT,
  r2_key TEXT NOT NULL,
  size INTEGER NOT NULL,
  meta_ct TEXT NOT NULL,                          -- encrypted {name, type}
  uploaded_by TEXT NOT NULL,                      -- reporter | staff
  created_at INTEGER NOT NULL
);
CREATE INDEX attachments_case ON attachments(case_id);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id TEXT,
  user_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX audit_org ON audit_log(org_id, created_at);
