import { api, $, $$, toast, setBusy, showFormError, copyText } from '../lib.js';

const form = $('#settings');
(async () => {
  const { org } = await api('/api/org');
  const link = `${location.origin}/r/${org.slug}`;
  $('#portal-link').textContent = link;
  $('#open-link').href = link;
  $('#copy-link').onclick = (e) => copyText(link, e.target);
  form.elements.name.value = org.name;
  form.elements.intro.value = org.intro_text;
  for (const cb of $$('input[name="locales"]', form)) cb.checked = org.locales.includes(cb.value);
})().catch((err) => { $('#form-error').textContent = err.message; });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  setBusy(btn, true, 'Saving…');
  try {
    const locales = $$('input[name="locales"]:checked', form).map((c) => c.value);
    await api('/api/org', { method: 'PATCH', body: { name: form.elements.name.value, introText: form.elements.intro.value, locales } });
    showFormError(form, null);
    toast('Changes saved');
  } catch (err) { showFormError(form, err); } finally { setBusy(btn, false); }
});
