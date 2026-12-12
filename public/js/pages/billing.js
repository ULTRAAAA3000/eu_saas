import { api, $, $$, toast } from '../lib.js';

const root = $('#billing');
const PLAN_NAMES = { trial: 'Trial', free: 'Free', starter: 'Starter', growth: 'Growth', partner: 'Partner' };

(async () => {
  const { org } = await api('/api/org');
  const trial = org.plan === 'trial' ? ` Your trial ends on ${new Date(org.trial_ends_at).toLocaleDateString()}.` : '';
  const pastDue = org.plan_status === 'past_due' ? ' Your last payment failed; update your payment method in the email from Paddle.' : '';
  $('#current-plan').textContent = `Current plan: ${PLAN_NAMES[org.plan] || org.plan}.${trial}${pastDue}`;

  const token = root.dataset.paddleToken;
  if (!token) { $('#billing-off').hidden = false; for (const b of $$('button[data-price]')) b.disabled = true; return; }
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.onload = resolve; s.onerror = reject;
    document.head.append(s);
  });
  if (root.dataset.paddleEnv === 'sandbox') window.Paddle.Environment.set('sandbox');
  window.Paddle.Initialize({ token });
  for (const b of $$('button[data-price]')) {
    if (!b.dataset.price) { b.disabled = true; continue; }
    b.addEventListener('click', () => window.Paddle.Checkout.open({
      items: [{ priceId: b.dataset.price, quantity: 1 }],
      customer: { email: root.dataset.email },
      customData: { org_id: org.id },
      settings: { successUrl: `${location.origin}/app/billing?done=1` },
    }));
  }
  if (new URLSearchParams(location.search).get('done')) toast('Thank you. Your plan updates in a minute.');
})().catch((err) => toast(err.message || 'Billing is unavailable right now.'));
