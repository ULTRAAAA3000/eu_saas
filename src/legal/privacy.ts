import { html } from 'hono/html';
import { mail, v } from './render';

export function privacyBody(app: string) {
  return html`
<p class="muted">Effective date: ${v('effectiveDate')}</p>

<h2>1. Who we are</h2>
<p>${app} is operated by ${v('companyName')}, company ID ${v('companyId')}, VAT ID ${v('vatId')}, with its registered office at ${v('address')}, registered in the ${v('register')} ("we", "us").</p>
<p>Contact for privacy matters: ${mail('privacyEmail')}. Data Protection Officer: ${v('dpo')}.</p>

<h2>2. Two roles: controller and processor</h2>
<p>We handle personal data in two different roles, and this notice explains both.</p>
<ul>
  <li><strong>As a controller</strong>, for data about our customers and their users (company accounts, handlers, billing) and about visitors to our website.</li>
  <li><strong>As a processor</strong>, for reports submitted through a customer's reporting page. The customer (the employer that runs the channel) is the controller for that data and decides how reports are handled. We process it only on the customer's instructions under our Data Processing Agreement (${v('dpaUrl')}). If you made a report and want to exercise your rights, contact the company you reported to, or write to us and we will forward your request.</li>
</ul>

<h2>3. People who make a report</h2>
<p>${app} is built so that we learn as little as possible about reporters.</p>
<ul>
  <li><strong>We do not collect</strong> names, accounts, IP addresses, device identifiers or location data from reporters. The reporting page sets no cookies and uses no analytics.</li>
  <li><strong>Report contents are end-to-end encrypted.</strong> The text, any contact details the reporter chooses to give, files and messages are encrypted in the reporter's browser before they are sent. We store only the encrypted form and cannot read it. Only the handlers appointed by the customer hold the key.</li>
  <li><strong>What we can see</strong> is workflow metadata the service needs to work: the date a report was received, its category, the language of the reporting page, its status and deadlines, and the size of attached files.</li>
  <li><strong>Abuse protection.</strong> To stop spam and attacks we use Cloudflare Turnstile and rate limiting. Rate limiting uses a one-way hash of the IP address combined with a secret that changes every day. The hash is kept only in short-lived memory counters and is never written to our database or logs.</li>
</ul>

<h2>4. Customers and handlers</h2>
<table class="legal-table">
  <thead><tr><th>Data</th><th>Purpose</th><th>Legal basis (GDPR)</th><th>Kept for</th></tr></thead>
  <tbody>
    <tr><td>Name, work email, role, company name and country</td><td>Create and run your account</td><td>Contract, Art. 6(1)(b)</td><td>While the account exists, then 30 days</td></tr>
    <tr><td>Sign-in records, audit log of case actions (who, what, when; never report contents)</td><td>Security and accountability that your compliance duties require</td><td>Legitimate interest, Art. 6(1)(f); your legal obligation as controller</td><td>Up to 3 years</td></tr>
    <tr><td>Password-derived keys (hashed) and your encrypted copy of the company key</td><td>Sign-in and decryption in your browser</td><td>Contract, Art. 6(1)(b)</td><td>While the account exists</td></tr>
    <tr><td>Plan, subscription status, Paddle customer and subscription IDs</td><td>Billing</td><td>Contract, Art. 6(1)(b); legal obligation, Art. 6(1)(c)</td><td>As tax law requires, typically 10 years</td></tr>
    <tr><td>Deadline reminder emails</td><td>Tell handlers about due cases</td><td>Contract, Art. 6(1)(b)</td><td>Not stored after sending</td></tr>
  </tbody>
</table>
<p>Your password never reaches us. Your browser derives keys from it, and we store only a salted, peppered hash of the sign-in key.</p>

<h2>5. Website visitors</h2>
<p>We do not use advertising or analytics cookies, and we do not load third-party fonts or trackers. Our hosting provider processes technical request data (such as IP address and browser type) to deliver and protect the website, on the basis of our legitimate interest in running a secure service (Art. 6(1)(f)).</p>

<h2>6. Cookies and local storage</h2>
<ul>
  <li><strong>Session cookie</strong> (staff only): keeps a handler signed in for up to 12 hours. Strictly necessary.</li>
  <li><strong>Unlock marker cookie and browser storage</strong> (staff only): keeps the decryption key available in your browser until you close it or sign out. Strictly necessary.</li>
  <li><strong>Reporting pages</strong> set no cookies at all.</li>
</ul>

<h2>7. Who we share data with</h2>
<p>We use these sub-processors. Each is bound by a data processing agreement.</p>
<table class="legal-table">
  <thead><tr><th>Provider</th><th>Service</th><th>Data</th></tr></thead>
  <tbody>
    <tr><td>Cloudflare, Inc.</td><td>Hosting, database, file storage, bot protection</td><td>All service data; report contents only in encrypted form</td></tr>
    <tr><td>Paddle.com Market Ltd</td><td>Payments and invoicing as merchant of record</td><td>Billing contact and payment data (Paddle is an independent controller for payment data)</td></tr>
    <tr><td>${v('emailProvider')}</td><td>Transactional email</td><td>Handler email addresses and reminder text (never report contents)</td></tr>
  </tbody>
</table>
<p>We never sell personal data and never share it for advertising.</p>

<h2>8. Transfers outside the EEA</h2>
<p>Some providers may process data outside the European Economic Area, for example in the United States. Where they do, transfers rely on the EU-US Data Privacy Framework where the provider is certified, or on the European Commission's Standard Contractual Clauses. Report contents stay end-to-end encrypted wherever they are stored.</p>

<h2>9. Security</h2>
<p>End-to-end encryption of reports (ECDH P-256 and AES-256-GCM), encryption in transit (TLS), hashed passwords and session tokens, strict content security policy, rate limiting, account lockout and an audit log. See our <a href="/security">security page</a> for details. Report security issues to ${mail('securityEmail')}.</p>

<h2>10. How long we keep data</h2>
<p>Customers decide how long to keep reports and can delete closed cases at any time; deletion is immediate and permanent. When a customer account is closed we delete its reports, files and account data within 30 days, except billing records we must keep by law.</p>

<h2>11. Your rights</h2>
<p>You have the right to access, correct and delete your data, to restrict or object to processing, to data portability, and to withdraw consent where we rely on it. Write to ${mail('privacyEmail')}. We answer within one month.</p>
<p>You can also complain to a supervisory authority. Ours is the Czech Office for Personal Data Protection (Úřad pro ochranu osobních údajů, Pplk. Sochora 27, 170 00 Praha 7, <a href="https://uoou.gov.cz" rel="noopener noreferrer">uoou.gov.cz</a>), but you may contact the authority in your own country.</p>
<p>Because report contents are end-to-end encrypted, we cannot search, read or export them ourselves. Requests about a report go to the company that runs the channel.</p>

<h2>12. Changes</h2>
<p>We will post changes on this page and update the effective date. We tell customers about material changes by email at least 30 days in advance.</p>
`;
}
