// Live encryption demo on the landing page. Uses a throwaway AES-256-GCM key: nothing is sent anywhere.
import { b64 } from '../crypto.js';

const input = document.getElementById('demo-input');
const out = document.getElementById('demo-output');
if (input && out) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let key;
  let timer;
  const render = async () => {
    key ??= await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(input.value || ' '));
    const text = `{"v":1,"iv":"${b64(iv)}",\n "ct":"${b64(ct)}"}`;
    if (reduce) { out.textContent = text; return; }
    // Short scramble so the change is visible.
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let frame = 0;
    clearInterval(timer);
    out.classList.add('flash');
    timer = setInterval(() => {
      frame++;
      out.textContent = [...text].map((ch, i) => (i < (frame / 6) * text.length || ch === '"' || ch === '\n' ? ch : glyphs[(Math.random() * 64) | 0])).join('');
      if (frame >= 6) { clearInterval(timer); out.textContent = text; out.classList.remove('flash'); }
    }, 40);
  };
  let debounce;
  input.addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(render, 120); });
  render();
}
