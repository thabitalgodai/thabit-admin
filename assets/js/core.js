/* Core helpers: safe DOM builder, icons, misc. No innerHTML anywhere. */
export const ROOT = document.body.dataset.root || './';
const SPRITE = ROOT + 'assets/icons/sprite.svg';
const SVGNS = 'http://www.w3.org/2000/svg';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
}
export function icon(id, cls = '') {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('class', ('icon ' + cls).trim()); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVGNS, 'use');
  u.setAttribute('href', `${SPRITE}#${id}`);
  s.append(u); return s;
}
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export const today = () => new Date().toISOString().slice(0, 10);
export function slug(s) {
  return String(s || '').toLowerCase().trim()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '') || '';
}
export function fmtDate(d) { return d || '—'; }
export function esc(s) { return String(s == null ? '' : s); }
