import { api, $ } from '../lib.js';
import { clearKeys } from '../crypto.js';

$('#logout')?.addEventListener('click', async () => {
  await clearKeys();
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
  location.href = '/login';
});
