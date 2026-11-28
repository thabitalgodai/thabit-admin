/* Apps list view. */
import { h, icon, clear } from './core.js?v=20261130a';
import { t } from './i18n.js?v=20261130a';
import { biName } from './vlib.js?v=20261130a';
import { dbGet, dbRemove } from './db.js?v=20261130a';

export async function viewApps(view, go) {
  clear(view);
  view.append(
    h('div', { style: 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem' },
      h('div', null, h('h1', { class: 'view-title', text: t('appsTitle') }), h('p', { class: 'view-sub', text: t('appsSub') })),
      h('button', { class: 'btn btn-primary', onclick: () => go('#/apps/new') }, icon('i-sparkles'), t('newApp'))));
  const card = h('div', { class: 'card' }, h('span', { class: 'spin' }));
  view.append(card);
  let apps = {}, drafts = {};
  try { apps = (await dbGet('apps')) || {}; drafts = (await dbGet('drafts/apps')) || {}; }
  catch (e) { clear(card).append(h('div', { class: 'note err', text: t('errLoad') })); return; }
  clear(card);
  const rows = [];
  for (const [id, a] of Object.entries(apps)) rows.push({ id, a, pub: true });
  for (const [id, a] of Object.entries(drafts)) rows.push({ id, a, pub: false });
  rows.sort((x, y) => (x.a.order || 99) - (y.a.order || 99));
  if (!rows.length) { card.append(h('p', { class: 'muted', text: t('noApps') })); return; }
  const tbl = h('table', { class: 'tbl' },
    h('thead', null, h('tr', null,
      h('th', { text: t('appNameF') }), h('th', { text: t('version') }),
      h('th', { text: t('status') }), h('th', { class: 'col-m', text: t('updatedAt') }), h('th', { text: t('actions') }))),
    h('tbody', null, rows.map(({ id, a, pub }) => h('tr', null,
      h('td', null, h('div', { class: 'app-cell' },
        a.iconUrl ? h('img', { src: a.iconUrl, alt: '' }) : h('span', { class: 'ic-ph' }, icon(a.iconKey || 'i-smartphone')),
        h('div', null, h('div', { text: biName(a.name) }), h('div', { class: 'muted mono', text: id })))),
      h('td', { class: 'mono', text: a.version || '—' }),
      h('td', null, h('span', { class: 'badge ' + (pub ? 'ok' : 'mut'), text: pub ? t('published') : t('draft') })),
      h('td', { class: 'mono col-m', text: a.updatedAt || '—' }),
      h('td', null, h('div', { class: 'row-actions' },
        h('button', { class: 'btn btn-ghost btn-sm', onclick: () => go('#/apps/' + id + '/edit') }, icon('i-wrench'), t('edit')),
        h('button', {
          class: 'btn btn-danger btn-sm', onclick: async (ev) => {
            if (!confirm(t('delAppConfirm'))) return;
            ev.target.disabled = true;
            try { await dbRemove((pub ? 'apps/' : 'drafts/apps/') + id); viewApps(view, go); }
            catch (e) { alert(e.message); ev.target.disabled = false; }
          },
        }, icon('i-trash-2'), t('del'))))))));
  card.append(h('div', { class: 'tbl-wrap' }, tbl));
}
