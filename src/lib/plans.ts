export const PLANS = {
  free: { name: 'Free', price: '€0', users: 1, note: 'Companies under 50 people' },
  trial: { name: 'Trial', price: '€0 for 30 days', users: 5, note: 'Everything in Growth' },
  starter: { name: 'Starter', price: '€9 / month', users: 3, note: '50 to 249 employees' },
  growth: { name: 'Growth', price: '€19 / month', users: 10, note: '250 or more employees' },
  partner: { name: 'Partner', price: '€49 / month', users: 25, note: 'Accountants and law firms serving clients' },
} as const;

export type PlanId = keyof typeof PLANS;

export function planLimits(plan: string) {
  return PLANS[(plan in PLANS ? plan : 'free') as PlanId];
}
