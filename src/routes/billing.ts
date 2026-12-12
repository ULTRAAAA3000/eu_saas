import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { audit } from '../lib/security';
import { hmacHex, safeEqual } from '../lib/util';

/**
 * Paddle Billing (merchant of record: handles EU VAT, invoices, payouts to a Czech s.r.o.).
 * Checkout runs in the browser with Paddle.js and passes custom_data.org_id.
 * Webhook signature: Paddle-Signature: ts=...;h1=HMAC_SHA256(secret, `${ts}:${rawBody}`)
 */
const billing = new Hono<AppEnv>();

billing.post('/paddle-webhook', async (c) => {
  const secret = c.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) return c.json({ error: 'Billing not configured.' }, 503);
  const raw = await c.req.text();
  if (raw.length > 512_000) return c.json({ error: 'Too large.' }, 413);
  const sig = c.req.header('Paddle-Signature') || '';
  const parts = Object.fromEntries(sig.split(';').map((p) => p.split('=') as [string, string]));
  const ts = Number(parts.ts);
  if (!parts.ts || !parts.h1 || !Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return c.json({ error: 'Bad signature.' }, 401);
  if (!safeEqual(await hmacHex(secret, `${parts.ts}:${raw}`), parts.h1)) return c.json({ error: 'Bad signature.' }, 401);

  const evt = JSON.parse(raw) as { event_type: string; data: any };
  if (!evt.event_type?.startsWith('subscription.')) return c.json({ ok: true });
  const d = evt.data;
  const orgId = d?.custom_data?.org_id;
  if (typeof orgId !== 'string') return c.json({ ok: true });
  const priceIds: string[] = (d.items || []).map((i: any) => i?.price?.id).filter(Boolean);
  const env = c.env;
  const plan = priceIds.includes(env.PADDLE_PRICE_PARTNER) ? 'partner' : priceIds.includes(env.PADDLE_PRICE_GROWTH) ? 'growth'
    : priceIds.includes(env.PADDLE_PRICE_STARTER) ? 'starter' : null;
  const status = d.status === 'active' || d.status === 'trialing' ? 'active' : d.status === 'past_due' ? 'past_due' : 'canceled';
  const newPlan = status === 'canceled' ? 'free' : plan;
  if (!newPlan) return c.json({ ok: true });
  await env.DB.prepare('UPDATE orgs SET plan = ?, plan_status = ?, paddle_customer_id = ?, paddle_subscription_id = ? WHERE id = ?')
    .bind(newPlan, status, d.customer_id ?? null, d.id ?? null, orgId).run();
  await audit(env, orgId, null, `billing.${evt.event_type}`, newPlan);
  return c.json({ ok: true });
});

export default billing;
