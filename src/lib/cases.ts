import { DAY } from './util';

export const CATEGORIES = [
  'fraud', 'corruption', 'safety', 'environment', 'privacy', 'harassment', 'discrimination', 'competition', 'money_laundering', 'other',
] as const;
export const STATUSES = ['new', 'acknowledged', 'investigating', 'closed'] as const;

export const ACK_DAYS = 7;
export const FEEDBACK_DAYS = 90; // Directive 2019/1937 art. 9(1)(f): max. 3 months from acknowledgement (or 3 months + 7 days from receipt)

export const MAX_FILE = 10 * 1024 * 1024;
export const MAX_FILES_PER_CASE = 10;

export function deadlines(createdAt: number) {
  return { ack_due_at: createdAt + ACK_DAYS * DAY, feedback_due_at: createdAt + (ACK_DAYS + FEEDBACK_DAYS) * DAY };
}

export const CATEGORY_LABELS: Record<string, string> = {
  fraud: 'Fraud or financial misconduct', corruption: 'Bribery or corruption', safety: 'Health and safety', environment: 'Environment',
  privacy: 'Data protection and privacy', harassment: 'Harassment or bullying', discrimination: 'Discrimination',
  competition: 'Competition or procurement', money_laundering: 'Money laundering or tax', other: 'Something else',
};
