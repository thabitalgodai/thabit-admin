/* Apps list: Play-style cards (same data as the public site). */
import { h, icon, clear } from './core.js?v=20261130g';
import { t, lang } from './i18n.js?v=20261130g';
import { biName } from './vlib.js?v=20261130g';
import { dbGet, dbRemove, allRatings } from './db.js?v=20261130g';

export function ratingText(r) {
  return r && r.count ? '★ ' + r.avg.toFixed(1) + ' (' + r.count + ')' : t('noRating');
}
export async function viewApps(view, go) {
  clear(view);
  view.append(
    h('div', { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem' },
      h('div', null, h('h1', { class: 'view-title', text: t('appsTitle') }), h('p', { class: 'view-sub', text: t('appsSub') })),
      h('button', { class: 'btn btn-primary', onclick: () => go('#/apps/new') }, icon('i-sparkles'), t('newApp'))));
  const q = h('input', { class: 'input', placeholder: t('searchApps'), style: 'margin-bottom:.9rem' });
  const box = h('div', null, h('div', { class: 'card' }, h('span', { class: 'spin' })));
  view.append(q, box);
  let apps = {}, drafts = {}, cats = {}, rates = {};
  try { [apps, drafts, cats, rates] = await Promise.all([dbGet('apps'), dbGet('drafts/apps'), dbGet('app_categories'), allRatings()]); apps = apps || {}; drafts = drafts || {}; cats = cats || {}; }
  catch (e) { clear(box).append(h('div', { class: 'note err', text: t('errLoad') })); return; }
  const rows = [];
  for (const [id, a] of Object.entries(apps)) rows.push({ id, a, pub: true });
  for (const [id, a] of Object.entries(drafts)) rows.push({ id, a, pub: false });
  rows.sort((x, y) => (x.a.order || 99) - (y.a.order || 99));
  function render() {
    const f = q.value.trim().toLowerCase();
    clear(box);
    const shown = rows.filter(({ id, a }) => !f || (biName(a.name) + ' ' + id + ' ' + ((a.name || {}).en || '')).toLowerCase().includes(f));
    if (!shown.length) { box.append(h('p', { class: 'muted', text: t('noApps') })); return; }
    for (const { id, a, pub } of shown) {
      const cat = a.categoryId ? (biName(cats[a.categoryId]) || a.categoryId) : '';
      box.append(h('div', { class: 'card appcard' },
        h('span', { class: 'a-ic' }, a.iconUrl ? h('img', { src: a.iconUrl, alt: '' }) : (biName(a.name) || '?').charAt(0)),
        h('div', { class: 'a-mid' },
          h('div', { class: 'a-name' }, biName(a.name), !pub ? h('span', { class: 'badge mut', text: t('draftB'), style: 'margin-inline-start:.4rem' }) : null),
          h('div', { class: 'a-cats', text: [cat, a.stage ? { completed: t('stCompleted'), 'in-progress': t('stProgress'), experimental: t('stExperimental') }[a.stage] : ''].filter(Boolean).join(' · ') }),
          h('div', { class: 'a-meta' },
            h('span', { class: 'a-rate', text: ratingText(rates[id]) }),
            h('span', { text: a.sizeMB ? a.sizeMB + ' ' + t('mb') : t('sizeNA') }),
            h('span', { class: 'mono', text: a.version ? 'v' + a.version : '' }))),
        h('div', { class: 'a-acts' },
          h('button', { class: 'a-btn', title: t('edit'), onclick: () => go('#/apps/' + id + '/edit') }, icon('i-wrench')),
          h('button', { class: 'a-btn danger', title: t('del'), onclick: async (ev) => {
            if (!confirm(t('delAppConfirm'))) return;
            ev.currentTarget.disabled = true;
            try { await dbRemove((pub ? 'apps/' : 'drafts/apps/') + id); viewApps(view, go); }
            catch (e) { alert(e.message); }
          } }, icon('i-x')))));
    }
  }
  q.addEventListener('input', render);
  render();
}
