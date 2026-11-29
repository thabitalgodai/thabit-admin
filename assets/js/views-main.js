/* Dashboard, reviews, content, admins, settings views. */
import { h, icon, clear } from './core.js?v=20261130d';
import { t } from './i18n.js?v=20261130d';
import { field, input, textarea, select, notice, stars, biName } from './vlib.js?v=20261130d';
import { dbGet, dbSet, dbUpdate, dbRemove } from './db.js?v=20261130d';
import { getKeys, setKeys, SEED_URL, SITE_URL } from './config.js?v=20261130d';
import { ghTest } from './uploads.js?v=20261130d';

export async function viewDash(view, go) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('dashTitle') }), h('p', { class: 'view-sub', text: t('dashSub') }));
  const grid = h('div', { class: 'grid cols2m' }, h('span', { class: 'spin' }));
  view.append(grid);
  const [apps, drafts, reviews, replies, seeded] = await Promise.all([
    dbGet('apps').catch(() => null), dbGet('drafts/apps').catch(() => null),
    dbGet('reviews').catch(() => null), dbGet('admin_replies').catch(() => null), dbGet('meta/seeded').catch(() => null)]);
  const count = (o) => o ? Object.values(o).reduce((n, r) => n + Object.keys(r || {}).length, 0) : 0;
  clear(grid).append(
    stat(Object.keys(apps || {}).length, t('stApps'), 'i-smartphone'),
    stat(Object.keys(drafts || {}).length, t('stDrafts'), 'i-eye'),
    stat(count(reviews), t('stReviews'), 'i-star'),
    stat(count(replies), t('stReplies'), 'i-mail'));
  view.append(h('div', { style: 'margin-top:1rem' },
    notice(seeded === true ? 'ok' : 'warn', seeded === true ? t('seededYes') : t('seededNo') + ' — ' + t('goSeed'))));
  const cards = [
    ['#/apps', 'i-smartphone', 'navApps'],
    ['#/reviews', 'i-sparkles', 'navReviews'],
    ['#/content/site_settings', 'i-file-text', 'navContent'],
    ['#/admins', 'i-shield-check', 'navAdmins'],
    ['#/settings', 'i-wrench', 'navSettings'],
  ];
  view.append(h('h2', { class: 'dash-h', text: t('dashSections') }),
    h('div', { class: 'dashnav' }, cards.map(([hash, ic, key]) =>
      h('a', { class: 'dash-card', href: hash },
        h('span', { class: 'dash-ic' }, icon(ic)),
        h('span', { class: 'dash-lb', text: t(key) }),
        h('span', { class: 'dash-ar' }, icon(document.dir === 'rtl' ? 'i-arrow-left' : 'i-arrow-right'))))));
  function stat(v, l, ic) {
    return h('div', { class: 'card stat-hero' },
      h('span', { class: 'stat-ic' }, icon(ic)),
      h('div', null, h('b', { text: String(v) }), h('span', { class: 'stat-lb', text: l })));
  }
}

export async function viewReviews(view, go) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('revTitle') }), h('p', { class: 'view-sub', text: t('revSub') }));
  const apps = (await dbGet('apps').catch(() => null)) || {};
  const ids = Object.keys(apps);
  if (!ids.length) { view.append(notice('info', t('noApps'))); return; }
  const sel = select({}, ids.map((id) => ({ v: id, l: biName(apps[id].name) || id })));
  const box = h('div', null);
  view.append(h('div', { class: 'card' }, field(t('pickApp'), sel)), box);
  sel.addEventListener('change', () => load(sel.value));
  load(ids[0]);
  async function load(appId) {
    clear(box).append(h('div', { class: 'card' }, h('span', { class: 'spin' })));
    const [revs, replies] = await Promise.all([dbGet('reviews/' + appId).catch(() => null), dbGet('admin_replies/' + appId).catch(() => null)]);
    clear(box);
    if (!revs) { box.append(notice('info', t('noReviews'))); return; }
    for (const [uid, r] of Object.entries(revs).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0))) {
      const rep = replies && replies[uid];
      const card = h('div', { class: 'card' },
        h('div', { class: 'review-head' },
          r.photo ? h('img', { src: r.photo, alt: '' }) : null,
          h('b', { text: r.name || '?' }), stars(r.rating || 0),
          h('span', { class: 'muted mono', text: r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : '' }),
          h('span', { style: 'margin-inline-start:auto' },
            h('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (!confirm(t('revDelConfirm'))) return; await dbRemove(`reviews/${appId}/${uid}`); load(appId); } }, icon('i-trash-2'), t('revDel')))),
        r.text ? h('p', { text: r.text }) : null);
      const ta = textarea({ rows: 2, placeholder: t('replyPh') });
      if (rep) ta.value = rep.text || '';
      const status = rep && rep.status === 'hidden' ? h('span', { class: 'badge warn', text: t('hidden') }) : null;
      card.append(h('div', { class: 'divider' }),
        h('div', { class: 'review-head' }, h('b', { text: t('reply') }), status),
        ta,
        h('div', { class: 'row-actions', style: 'margin-top:.5rem' },
          h('button', { class: 'btn btn-primary btn-sm', onclick: async (e) => {
            e.target.disabled = true;
            try {
              const now = Date.now();
              await dbSet(`admin_replies/${appId}/${uid}`, { text: ta.value.trim(), createdAt: rep ? rep.createdAt : now, updatedAt: now, status: (rep && rep.status) || 'published' });
              load(appId);
            } catch (err) { alert(err.message); e.target.disabled = false; }
          } }, icon('i-check'), t('replySave')),
          rep ? h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
            await dbUpdate(`admin_replies/${appId}/${uid}`, { status: rep.status === 'hidden' ? 'published' : 'hidden', updatedAt: Date.now() }); load(appId);
          } }, rep.status === 'hidden' ? t('replyShow') : t('replyHide')) : null,
          rep ? h('button', { class: 'btn btn-danger btn-sm', onclick: async () => { await dbRemove(`admin_replies/${appId}/${uid}`); load(appId); } }, t('replyDel')) : null));
      box.append(card);
    }
  }
}

const NODES = [
  ['site_settings', 'i-wrench'], ['contact', 'i-mail'], ['profile', 'i-user'], ['homepage', 'i-layers'],
  ['app_categories', 'i-folder-code'], ['skills', 'i-cpu'], ['resume', 'i-file-text'], ['faq', 'i-circle-help'],
  ['resources', 'i-book-open'], ['changelog', 'i-history'], ['snippets', 'i-braces'],
  ['articles', 'i-book-open'], ['article_content', 'i-file-text'],
];
export async function viewContent(view, go, node) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('contentTitle') }), h('p', { class: 'view-sub', text: t('contentSub') }));
  const sel = select({}, NODES.map(([n2]) => ({ v: n2, l: n2, sel: n2 === node })));
  const ta = textarea({ class: 'input json-ed' });
  const msg = h('div', null);
  sel.addEventListener('change', () => go('#/content/' + sel.value));
  async function load() {
    clear(msg); ta.value = '';
    try { const v = await dbGet(sel.value); ta.value = v == null ? '' : JSON.stringify(v, null, 2); if (v == null) msg.append(notice('info', t('nodeEmpty'))); }
    catch (e) { msg.append(notice('err', t('errLoad'))); }
  }
  view.append(h('div', { class: 'card' },
    h('div', { class: 'form-row c2' }, field('Node', sel)),
    ta,
    h('div', { class: 'row-actions', style: 'margin-top:.7rem' },
      h('button', { class: 'btn btn-ghost btn-sm', onclick: load }, icon('i-refresh-cw'), t('loadNode')),
      h('button', { class: 'btn btn-primary btn-sm', onclick: async (e) => {
        clear(msg);
        let v; try { v = ta.value.trim() ? JSON.parse(ta.value) : null; } catch (err) { msg.append(notice('err', t('nodeBadJson'))); return; }
        e.target.disabled = true;
        try { await dbSet(sel.value, v); msg.append(notice('ok', t('nodeSaved'))); }
        catch (err) { msg.append(notice('err', err.message)); }
        e.target.disabled = false;
      } }, icon('i-check'), t('saveNode'))),
    msg));
  if (node) load();
}
