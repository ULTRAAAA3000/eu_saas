import { Hono } from 'hono';
import type { AppEnv, Env } from './env';
import { isSuperadmin, loadSession, rateLimit, requireUser, sameOrigin, securityHeaders } from './lib/security';
import { DAY, now } from './lib/util';
import { pickLocale, strings } from './i18n';
import authApi from './routes/auth';
import reporterApi from './routes/reporter';
import staffApi from './routes/staff';
import billingApi from './routes/billing';
import { landing, legalPage, notFound, securityPage } from './views/marketing';
import { invitePage, loginPage, recoverPage, signupPage, unlockPage } from './views/auth';
import { portalCheck, portalHome, portalNew, type PortalOrg } from './views/reporter';
import { accountPage, adminPage, billingPage, casePage, casesPage, settingsPage, teamPage } from './views/app';
import { runDailyReminders } from './lib/reminders';

const app = new Hono<AppEnv>();

app.use('*', securityHeaders);
app.use('*', sameOrigin);
// Refuse to run auth without the pepper: hashes would be weak and HMAC fails on an empty key.
app.use('/api/*', async (c, next) => {
  if (!c.env.PEPPER || c.env.PEPPER.length < 32)
    return c.json({ error: 'The server is not configured yet (PEPPER secret missing). Open /healthz for details.' }, 503);
  return next();
});

// Reporter API and pages never touch the session cookie.
app.route('/api/r', reporterApi);
app.route('/api/billing', billingApi);

/** Setup check: shows which configuration pieces are missing, never their values. */
app.get('/healthz', async (c) => {
  const env = c.env;
  let database = 'ok';
  try { await env.DB.prepare('SELECT 1 FROM orgs LIMIT 1').all(); }
  catch (e: any) { database = /no such table/i.test(String(e?.message)) ? 'migrations not applied' : 'not reachable'; }
  let files = 'ok';
  try { await env.FILES.head('healthz'); } catch { files = 'not reachable'; }
  const checks = {
    database,
    files,
    pepper_secret: env.PEPPER && env.PEPPER.length >= 32 ? 'ok' : 'missing or shorter than 32 characters',
    turnstile_secret: !env.TURNSTILE_SITE_KEY ? 'turnstile off' : env.TURNSTILE_SECRET ? 'ok' : 'missing',
    app_url_https: env.APP_URL.startsWith('https://') ? 'ok' : 'APP_URL is not https',
  };
  const ok = Object.values(checks).every((v) => v === 'ok' || v === 'turnstile off');
  return c.json({ ok, checks }, ok ? 200 : 503);
});



async function loadPortal(c: any): Promise<PortalOrg | null> {
  const o = await c.env.DB.prepare(`SELECT slug, name, intro_text, public_key, locales FROM orgs WHERE slug = ? AND status = 'active'`)
    .bind(c.req.param('slug')).first();
  return o ? { ...o, locales: JSON.parse(o.locales) } : null;
}

const portal = (view: typeof portalHome) => async (c: any) => {
  const org = await loadPortal(c);
  if (!org) return c.html(notFound(c.env), 404);
  const lang = pickLocale(c.req.query('lang'), c.req.header('Accept-Language'), org.locales);
  return c.html(view(c.env, org, strings(lang), lang));
};
app.get('/r/:slug', rateLimit('RL_API', 'portal'), portal(portalHome));
app.get('/r/:slug/new', rateLimit('RL_API', 'portal'), portal(portalNew));
app.get('/r/:slug/check', rateLimit('RL_API', 'portal'), portal(portalCheck));

// Everything below knows about staff sessions.
app.use('*', loadSession);
app.route('/api/auth', authApi);
app.route('/api', staffApi);

app.get('/', (c) => c.html(landing(c.env, c.get('user'))));
app.get('/security', (c) => c.html(securityPage(c.env, c.get('user'))));
app.get('/legal/privacy', (c) => c.html(legalPage(c.env, c.get('user'), 'privacy')));
app.get('/legal/terms', (c) => c.html(legalPage(c.env, c.get('user'), 'terms')));
app.get('/signup', (c) => (c.get('user') ? c.redirect('/app') : c.html(signupPage(c.env))));
app.get('/login', (c) => (c.get('user') ? c.redirect('/app') : c.html(loginPage(c.env))));
app.get('/recover', (c) => c.html(recoverPage(c.env)));
app.get('/invite/:token', (c) => c.html(invitePage(c.env)));

app.use('/app/*', requireUser);
app.use('/app', requireUser);
app.use('/admin', requireUser);
app.get('/app', (c) => c.html(casesPage(c.env, c.get('user')!)));
app.get('/app/unlock', (c) => c.html(unlockPage(c.env)));
app.get('/app/cases/:id', (c) => c.html(casePage(c.env, c.get('user')!, c.req.param('id').replace(/[^A-Za-z0-9_-]/g, ''))));
app.get('/app/team', (c) => c.html(teamPage(c.env, c.get('user')!)));
app.get('/app/settings', (c) => c.html(settingsPage(c.env, c.get('user')!)));
app.get('/app/account', (c) => c.html(accountPage(c.env, c.get('user')!)));
app.get('/app/billing', (c) => c.html(billingPage(c.env, c.get('user')!)));
app.get('/admin', (c) => (isSuperadmin(c.env, c.get('user')) ? c.html(adminPage(c.env, c.get('user')!)) : c.html(notFound(c.env), 404)));

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.html(notFound(c.env), 404)));
app.onError((err, c) => {
  console.error('unhandled', c.req.method, c.req.path, err?.message);
  if (/no such table/i.test(String(err?.message)))
    return c.json({ error: 'The database is not set up yet (migrations not applied). Open /healthz for details.' }, 503);
  return c.req.path.startsWith('/api/') ? c.json({ error: 'Something went wrong on our side. Try again.' }, 500) : c.text('Something went wrong.', 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_evt: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil((async () => {
      const t = now();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
        env.DB.prepare('DELETE FROM invites WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)').bind(t, t - 30 * DAY),
        env.DB.prepare('DELETE FROM audit_log WHERE created_at < ?').bind(t - 3 * 365 * DAY),
      ]);
      await runDailyReminders(env);
    })());
  },
} satisfies ExportedHandler<Env>;
