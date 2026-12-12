export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ASSETS: Fetcher;
  RL_STRICT?: RateLimit;
  RL_API?: RateLimit;
  APP_NAME: string;
  APP_URL: string;
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET?: string;
  PEPPER: string;
  SUPERADMIN_EMAILS: string;
  PADDLE_ENV: string;
  PADDLE_CLIENT_TOKEN: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_PRICE_STARTER: string;
  PADDLE_PRICE_GROWTH: string;
  PADDLE_PRICE_PARTNER: string;
}

export interface SessionUser {
  id: string;
  org_id: string;
  email: string;
  name: string;
  role: 'owner' | 'admin' | 'handler';
}

export type AppEnv = { Bindings: Env; Variables: { user: SessionUser | null; nonce: string } };
