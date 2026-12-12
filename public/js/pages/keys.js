import { $ } from '../lib.js';
import { loadOrgKey } from '../crypto.js';

/** Returns the org private key or sends the user to the unlock page. */
export async function requireOrgKey() {
  const userId = $('#main').dataset.userId;
  const key = await loadOrgKey(userId);
  if (!key) {
    location.href = `/app/unlock?next=${encodeURIComponent(location.pathname)}`;
    throw new Error('locked');
  }
  return key;
}
