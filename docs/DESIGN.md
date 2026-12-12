# Tellseal design system

## Where the design came from

We picked the `frontend-design` skill from
[anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design)
(Apache 2.0) as the working method. It was the only design skill we found that
works as a process (brief, token plan, a review against generic defaults, build,
critique) rather than a fixed look. Everything below is our own system, made by
following that process for this product.

## Brief

- **Subject:** a confidential reporting channel. An employee reports wrongdoing
  without giving their name; the company's handler must acknowledge it within
  7 days and give feedback within 3 months (EU Directive 2019/1937).
- **Two audiences:**
  - *Reporters*: often nervous, on a phone, possibly on a home network, reading
    in their own language. They need calm, plain words and proof that nobody can
    see who they are.
  - *Handlers* (HR, compliance, the owner of a 60-person firm): they need to see
    which case is due when, and reply without mistakes.
- **Primary job of the design:** make "this is sealed" visible and believable.

## Concept: the security envelope

Confidential letters (payslips, PINs, test results) come in envelopes with a
printed security tint on the inside, a dense pattern that stops anyone from
reading the content through the paper. Everyone in Europe has opened one.
It is our one bold element: the tint pattern appears where something is sealed:

1. the header band of the reporter portal;
2. the edge of the **case receipt slip**, the tear-off slip that shows the
   reporter's case code after they submit. The slip is the most memorable
   object in the product, and the landing page hero shows it.

Everything else stays quiet: one ink colour, paper, thin rules.

## Tokens

### Colour

| Name | Hex | Use |
|---|---|---|
| Paper | `#F6F7F9` | page background (cool, not cream) |
| Sheet | `#FFFFFF` | forms, tables, panels |
| Envelope ink | `#1B2A4A` | primary buttons, links, headings accent, header band |
| Security tint | `#C9D3E6` | the tint pattern, focus halo, selected rows |
| Graphite | `#23262D` | body text |
| Slate | `#5B6372` | secondary text |
| Rule | `#DADFE7` | borders, dividers |
| Stamp red | `#B42318` | overdue deadlines, destructive actions, errors |
| Receipt green | `#1F7A4D` | acknowledged, sent, success |
| Amber | `#8A5A00` | due within 2 days |

All text pairs pass WCAG AA on Paper and Sheet (Slate on Paper is 5.6:1).

### Type

- **Source Serif 4** (600): page titles and section headings. It reads like a
  letter or a statute, which suits a legal-duty product without looking antique.
- **Public Sans** (400/600): everything else. A civic typeface made for
  government services: neutral, very legible on small screens.
- **System monospace**: only for case codes and case references, because people
  copy them character by character. Never for decorative labels.
- Scale (major third, base 16px): 13, 16, 20, 25, 31, 39. Body line-height 1.55,
  headings 1.2. Reading column at most 38rem (about 70 characters).
- Sentence case everywhere. No all-caps labels, no eyebrow text above headings.

Fonts are self-hosted. The reporter portal must never call a third-party host,
because that would leak the reporter's IP address.

### Space, shape, depth

- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius follows hierarchy: inputs and buttons 6px, panels 10px, status chips
  fully round, the receipt slip 0 with a perforated edge.
- No drop shadows on panels. Elevation is shown with a 1px Rule border. Only
  menus and toasts get a shadow.

## Layout

```
Reporter portal (phone first)      Handler app (desktop first)
+-----------------------------+    +--------+--------------------------------+
|//// tint band: company //// |    | Tellseal| Cases                 [Filter] |
+-----------------------------+    |        +--------------------------------+
| Report a concern            |    | Cases  | Ref    Received  Ack due  ...  |
| Plain-language promises     |    | Team   | C-0012 3 Dec     in 2 days     |
| [Make a report]             |    | Setup  | C-0011 1 Dec     overdue (red) |
| [Check a report]            |    | Billing|                                |
+-----------------------------+    +--------+--------------------------------+
```

- Content is left-aligned everywhere. Nothing is centred except the receipt slip.
- Reporter pages are one column, max 38rem.
- The handler app uses a fixed side navigation and dense tables; deadlines sit in
  their own column so they can be scanned.

## Components

- **Button**: primary (ink fill), secondary (ink outline), quiet (text), danger
  (stamp red outline). Labels say what happens: "Send report", "Acknowledge
  receipt", never "Submit".
- **Field**: label above, help text under the label, error text under the input in
  Stamp red with an icon-free sentence that says how to fix it.
- **Deadline chip**: "Due in 5 days" (slate), "Due tomorrow" (amber),
  "3 days overdue" (stamp red, filled), "Done 2 Dec" (receipt green).
- **Receipt slip**: case code in monospace, large; perforated top edge drawn
  with a radial-gradient; tint pattern along the left edge; a "Copy code" button.
- **Message thread**: reporter messages aligned left, handler messages left too
  but with an ink rule on the left edge. No chat bubbles.
- **Notice**: a ruled box for important information. Used sparingly.

## Motion

One moment only: when a report is sent, the receipt slip slides up out of the
tint band (300ms). Everything else changes instantly. `prefers-reduced-motion`
turns it off.

## Writing

- Speak to the reporter as "you". Short sentences. Explain what happens next.
- Errors say what happened and what to do: "That case code doesn't match any
  report. Check for typos; codes have 20 letters and digits."
- Never promise more than the system does. We say "We can't see who you are"
  only because we really don't store IP addresses.

## Self-review against generic defaults

We checked the plan against the common templated looks and changed:

- Background: a first draft used a warm off-white. Changed to a cool Paper
  `#F6F7F9` so the product doesn't read as the cream-and-serif default.
- Hero: a first draft had a big number ("1,200 companies"). Replaced with the
  receipt slip, which is specific to this product.
- Marketing feature grid of identical rounded cards: replaced with a plain list of
  obligations, each answered in one sentence, because the content is a checklist
  of legal duties.
