import { html } from 'hono/html';
import { LEGAL, type LegalKey } from './config';

const LABELS: Record<LegalKey, string> = {
  companyName: 'COMPANY LEGAL NAME', companyId: 'COMPANY ID (IČO)', vatId: 'VAT ID (DIČ)', address: 'REGISTERED ADDRESS',
  register: 'COMMERCIAL REGISTER ENTRY', contactEmail: 'CONTACT EMAIL', privacyEmail: 'PRIVACY EMAIL', securityEmail: 'SECURITY EMAIL',
  dpo: 'DATA PROTECTION OFFICER', emailProvider: 'EMAIL PROVIDER', dpaUrl: 'DPA LINK', effectiveDate: 'EFFECTIVE DATE', courtCity: 'COURT CITY',
};

/** Value from LEGAL, or a visible placeholder. */
export function v(key: LegalKey) {
  const val = LEGAL[key];
  return val ? html`${val}` : html`<mark class="ph-legal">[${LABELS[key]}]</mark>`;
}

export function mail(key: 'contactEmail' | 'privacyEmail' | 'securityEmail') {
  const val = LEGAL[key];
  return val ? html`<a href="mailto:${val}">${val}</a>` : v(key);
}
