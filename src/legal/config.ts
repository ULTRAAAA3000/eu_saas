/**
 * Legal details shown in the Privacy Policy and Terms of Service.
 * Fill in each value; anything left as null renders as a highlighted [PLACEHOLDER] on the page.
 */
export const LEGAL = {
  companyName: null as string | null,        // e.g. "Example s.r.o."
  companyId: null as string | null,          // IČO
  vatId: null as string | null,              // DIČ, e.g. CZ12345678
  address: null as string | null,            // registered office
  register: null as string | null,           // e.g. "Commercial Register, Municipal Court in Prague, section C, file 123456"
  contactEmail: null as string | null,       // general / legal contact
  privacyEmail: null as string | null,       // privacy requests
  securityEmail: null as string | null,      // security reports
  dpo: null as string | null,                // Data Protection Officer, or "not appointed"
  emailProvider: null as string | null,      // transactional email sub-processor, e.g. "Example Mail Ltd (EU)"
  dpaUrl: null as string | null,             // link to the Data Processing Agreement
  effectiveDate: null as string | null,      // e.g. "1 February 2027"
  courtCity: null as string | null,          // e.g. "Prague"
};

export type LegalKey = keyof typeof LEGAL;
