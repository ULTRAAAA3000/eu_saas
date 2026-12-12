// Language switcher submits on change (no inline handlers: strict CSP).
for (const sel of document.querySelectorAll('select[data-autosubmit]')) sel.addEventListener('change', () => sel.form.submit());
// Never keep reporter pages in the back/forward cache with decrypted content.
window.addEventListener('pagehide', () => { for (const el of document.querySelectorAll('[data-sensitive]')) el.textContent = ''; });
