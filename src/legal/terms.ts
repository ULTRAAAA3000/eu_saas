import { html } from 'hono/html';
import { mail, v } from './render';

export function termsBody(app: string) {
  return html`
<p class="muted">Effective date: ${v('effectiveDate')}</p>

<h2>1. Who we are and what these terms cover</h2>
<p>These terms govern the use of ${app} (the "Service"), provided by ${v('companyName')}, company ID ${v('companyId')}, VAT ID ${v('vatId')}, registered office ${v('address')}, registered in the ${v('register')} ("we", "us"). They form a contract between us and the company or organisation that creates an account (the "Customer"). The person who accepts them confirms they are authorised to bind the Customer.</p>
<p>The Service is for businesses and public bodies only. It is not offered to consumers.</p>

<h2>2. The Service</h2>
<p>${app} provides an internal reporting channel: a reporting page where people can report concerns, anonymously if they wish, and a dashboard where the Customer's appointed handlers receive, acknowledge and follow up on reports. Report contents are encrypted end to end in the browser, and we cannot read them.</p>

<h2>3. Your responsibilities</h2>
<ul>
  <li><strong>Legal compliance stays with you.</strong> The Service helps you meet obligations under Directive (EU) 2019/1937 and national laws, but you remain responsible for complying with them: appointing impartial and competent handlers, acknowledging reports within 7 days, following up diligently, giving feedback within 3 months, protecting reporters from retaliation and keeping records as required.</li>
  <li><strong>Handlers.</strong> You decide who gets access, keep their number within your plan, and remove people who should no longer have access.</li>
  <li><strong>Passwords and recovery code.</strong> Keep them safe. Because reports are end-to-end encrypted, <strong>we cannot recover reports if all handler passwords and the recovery code are lost.</strong> This is a deliberate security feature, not a defect.</li>
  <li><strong>Information to staff.</strong> You inform your staff and other reporters about the channel, how it works and where else they can report, including external authorities.</li>
</ul>

<h2>4. Acceptable use</h2>
<p>You must not use the Service to identify or retaliate against reporters, to send spam, to store content unrelated to reporting, to probe or overload the Service, or to break any law. We may suspend accounts that do, after notice where the situation allows it.</p>

<h2>5. Plans, trial and fees</h2>
<ul>
  <li>New accounts get a free 30-day trial. Afterwards the account moves to the Free plan unless you choose a paid plan. The reporting page keeps working on every plan.</li>
  <li>Prices are listed on our website and exclude VAT. Paid plans are billed monthly or yearly in advance.</li>
  <li>Payments are processed by Paddle.com Market Ltd, which acts as our merchant of record and reseller. Paddle's own terms apply to the payment, invoicing and taxes.</li>
  <li>We may change prices with at least 30 days' notice. Changes apply from your next billing period.</li>
  <li>Fees already paid are not refunded, except where the law requires it or we end the Service without cause.</li>
</ul>

<h2>6. Data protection</h2>
<p>For report data and handler data within the reporting channel, you are the controller and we are your processor. Our Data Processing Agreement (${v('dpaUrl')}) forms part of these terms and applies automatically. For your account and billing data we act as controller, as described in our <a href="/legal/privacy">privacy policy</a>.</p>

<h2>7. Availability and support</h2>
<p>We aim for high availability but do not guarantee uninterrupted service. Planned maintenance is announced in advance where possible. Support is available at ${mail('contactEmail')}.</p>

<h2>8. Confidentiality</h2>
<p>Each party keeps the other's non-public information confidential and uses it only to perform this contract. This does not apply to information that is public, already known, independently developed, or must be disclosed by law.</p>

<h2>9. Intellectual property</h2>
<p>We own the Service and its software. You get a non-exclusive, non-transferable right to use it during your subscription. You own your data, including all reports, and you can export or delete it at any time.</p>

<h2>10. Warranties</h2>
<p>We provide the Service with professional care. Apart from that and from what the law does not allow us to exclude, the Service is provided "as is", and we give no other warranties, including that it will meet every requirement of a particular national law.</p>

<h2>11. Liability</h2>
<ul>
  <li>Neither party is liable for indirect or consequential damage, lost profit or lost data that the other party could have prevented, including through loss of passwords and the recovery code.</li>
  <li>Each party's total liability under this contract is limited to the fees paid by the Customer in the 12 months before the event that caused the damage.</li>
  <li>These limits do not apply to damage caused intentionally or by gross negligence, to personal injury, or where the law does not allow a limit.</li>
</ul>

<h2>12. Term and termination</h2>
<ul>
  <li>The contract runs until it is terminated. You can close your account at any time; a paid plan stays active until the end of the period already paid.</li>
  <li>We can terminate with 30 days' notice, or immediately for a serious breach that is not fixed within 14 days of notice.</li>
  <li>After termination you have 30 days to export your data. We then delete reports, files and account data, except records we must keep by law.</li>
</ul>

<h2>13. Changes to these terms</h2>
<p>We may update these terms. We tell you about material changes by email at least 30 days before they take effect. If you do not agree, you can close your account before then.</p>

<h2>14. Governing law and disputes</h2>
<p>These terms are governed by the laws of the Czech Republic, excluding its conflict-of-law rules and the UN Convention on Contracts for the International Sale of Goods. The courts of ${v('courtCity')}, Czech Republic, have jurisdiction, unless mandatory law provides otherwise.</p>

<h2>15. Contact</h2>
<p>${v('companyName')}, ${v('address')}. Email: ${mail('contactEmail')}.</p>
`;
}
