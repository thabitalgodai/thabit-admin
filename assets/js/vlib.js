/* Small shared view helpers. */
import { h, icon, clear, today } from './core.js?v=20261130h';
import { t, lang } from './i18n.js?v=20261130h';

export function field(label, input, hint) {
  return h('div', { class: 'field' }, h('label', { text: label }), input, hint ? h('div', { class: 'hint', text: hint }) : null);
}
export function input(props) { return h('input', { class: 'input', ...props }); }
export function textarea(props) { return h('textarea', { class: 'input', ...props }); }
export function select(props, opts) {
  return h('select', { class: 'input', ...props }, opts.map((o) => h('option', { value: o.v, text: o.l, selected: o.sel })));
}
export function biPair(labelAr, labelEn, valAr, valEn, area) {
  const mk = area ? textarea : input;
  return h('div', { class: 'form-row c2' },
    field(labelAr, mk({ value: valAr || '', id: undefined, ...(area ? { rows: 4 } : {}), name: labelAr })),
    field(labelEn, mk({ value: valEn || '', dir: 'ltr', ...(area ? { rows: 4 } : {}), name: labelEn })));
}
export function notice(kind, msg) { return h('div', { class: 'note ' + kind, text: msg }); }
export function stepList() {
  const box = h('div', { class: 'steps' });
  const items = [];
  return {
    el: box,
    add(label) {
      const ic = h('span', { class: 'st-ic' });
      const row = h('div', { class: 'step' }, ic, h('span', { text: label }));
      box.append(row);
      const it = { row, ic };
      items.push(it);
      return it;
    },
    run(it) { it.row.classList.add('run'); it.ic.textContent = ''; it.ic.append(h('span', { class: 'spin' })); },
    done(it) { it.row.classList.remove('run'); it.row.classList.add('done'); clear(it.ic); it.ic.append(icon('i-check')); },
    fail(it) { it.row.classList.remove('run'); it.row.classList.add('fail'); clear(it.ic); it.ic.append(icon('i-x')); },
  };
}
export function stars(n) {
  return h('span', { class: 'stars', text: '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n) });
}
export function biName(v) { return v ? (v[lang()] || v.ar || v.en || '') : ''; }
export { h, icon, clear, today, t };
