/* Dashboard (merged stat+section cards), reviews, content views. */
import { h, icon, clear } from './core.js?v=20261130i';
import { t, lang } from './i18n.js?v=20261130i';
import { field, input, textarea, select, notice, stars, biName } from './vlib.js?v=20261130i';
import { dbGet, dbSet, dbUpdate, dbRemove } from './db.js?v=20261130i';
import { avatar } from './view-users.js?v=20261130i';

export async function viewDash(view, go, user) {
  clear(view);
  const hr = new Date().getHours();
  const nm = ((user && (user.displayName || '')) || '').split(' ')[0];
  const date = new Date().toLocaleDateString(lang() === 'ar' ? 'ar' : 'en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  view.append(h('div', { class: 'hero' },
    h('div', { class: 'hero-date', text: date }),
    h('div', { class: 'hero-hi', text: (hr < 12 ? t('hiMorning') : t('hiEvening')) + (nm ? '، ' + nm : '') }),
    h('div', { class: 'hero-sub', text: t('heroSub') })));
  const grid = h('div', { class: 'mstats' });
  view.append(grid);
  const cards = [
    ['#/apps', 'i-smartphone', 'mApps', 'sApps', 'apps'], ['#/reviews', 'i-star', 'mReviews', 'sReviews', 'reviews'],
    ['#/users', 'i-user', 'mUsers', 'sUsers', 'users'], ['#/admins', 'i-shield-check', 'mAdmins', 'sAdmins', 'admins'],
    ['#/content/site_settings', 'i-file-text', 'mContent', 'sContent', null], ['#/settings', 'i-wrench', 'mSettings', 'sSettings', null],
  ];
  const nums = {};
  const mk = ([hash, ic, lb, sub, key]) => {
    const num = h('div', { class: 'm-num', text: key ? '…' : '' });
    nums[key] = num;
    return h('a', { class: 'card mstat', href: hash },
      h('span', { class: 'm-ic' }, icon(ic)),
      h('span', { class: 'm-ar' }, icon(document.dir === 'rtl' ? 'i-arrow-left' : 'i-arrow-right')),
      key ? num : null,
      h('div', { class: 'm-lb', text: t(lb) }), h('div', { class: 'm-sub', text: t(sub) }));
  };
  for (const c of cards) grid.append(mk(c));
  const [apps, reviews, users, admins] = await Promise.all([
    dbGet('apps').catch(() => null), dbGet('reviews').catch(() => null),
    dbGet('users/users_portfolio').catch(() => null), dbGet('admins').catch(() => null)]);
  const count = (o) => o ? Object.values(o).reduce((n, r) => n + Object.keys(r || {}).length, 0) : 0;
  nums.apps.textContent = Object.keys(apps || {}).length;
  nums.reviews.textContent = count(reviews);
  nums.users.textContent = users ? Object.keys(users).length : '—';
  nums.admins.textContent = admins ? Object.keys(admins).filter((k) => admins[k] === true).length : '—';
}

export async function viewReviews(view, go) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('revTitle') }), h('p', { class: 'view-sub', text: t('revSub') }));
  const apps = (await dbGet('apps').catch(() => null)) || {};
  const ids = Object.keys(apps);
  if (!ids.length) { view.append(notice('info', t('noApps'))); return; }
  const sel = select({}, ids.map((id) => ({ v: id, l: biName(apps[id].name) || id })));
  const box = h('div', null);
  view.append(h('div', { class: 'card' }, field(t('allApps'), sel)), box);
  sel.addEventListener('change', () => load(sel.value));
  load(ids[0]);
  async function load(appId) {
    clear(box).append(h('div', { class: 'card' }, h('span', { class: 'spin' })));
    const [revs, replies] = await Promise.all([dbGet('reviews/' + appId).catch(() => null), dbGet('admin_replies/' + appId).catch(() => null)]);
    clear(box);
    if (!revs) { box.append(notice('info', t('noReviews'))); return; }
    const all = Object.values(revs).map((r) => +r.rating || 0).filter(Boolean);
    const avg = all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0;
    box.append(h('div', { class: 'card', style: 'display:flex;align-items:center;gap:1rem' },
      h('div', { style: 'font-size:2rem;font-weight:800;line-height:1', text: avg.toFixed(1) }),
      h('div', null, stars(Math.round(avg)), h('div', { class: 'muted', text: t('ratingAvg') + ' · ' + all.length + ' ' + t('ofReviews') }))));
    for (const [uid, r] of Object.entries(revs).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0))) {
      const rep = replies && replies[uid];
      const ta = textarea({ rows: 2, placeholder: t('replyPh') });
      if (rep) ta.value = rep.text || '';
      const card = h('div', { class: 'card rev' },
        h('div', { class: 'rev-top' },
          avatar({ displayName: r.name, photoURL: r.photo }),
          h('div', { class: 'rev-who' }, h('b', { text: r.name || '?' }),
            h('div', { class: 'muted' }, stars(r.rating || 0), ' ', r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : '')),
          h('button', { class: 'a-btn danger', title: t('revDel'), onclick: async () => { if (!confirm(t('revDelConfirm'))) return; await dbRemove(`reviews/${appId}/${uid}`); load(appId); } }, icon('i-x'))),
        r.text ? h('p', { style: 'margin:0', text: r.text }) : null,
        h('div', { class: 'reply-box' },
          h('div', { class: 'rb-lb' }, icon('i-mail'), t('replyBy'), rep && rep.status === 'hidden' ? h('span', { class: 'badge warn', text: t('hiddenB') }) : null),
          ta,
          h('div', { class: 'row-actions', style: 'margin-top:.5rem' },
            h('button', { class: 'btn btn-primary btn-sm', onclick: async (e) => {
              e.currentTarget.disabled = true;
              try {
                const now = Date.now();
                await dbSet(`admin_replies/${appId}/${uid}`, { text: ta.value.trim(), createdAt: rep ? rep.createdAt : now, updatedAt: now, status: (rep && rep.status) || 'published' });
                load(appId);
              } catch (err) { alert(err.message); e.currentTarget.disabled = false; }
            } }, icon('i-check'), t('replySave')),
            rep ? h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
              await dbUpdate(`admin_replies/${appId}/${uid}`, { status: rep.status === 'hidden' ? 'published' : 'hidden', updatedAt: Date.now() }); load(appId);
            } }, rep.status === 'hidden' ? t('replyShow') : t('replyHide')) : null,
            rep ? h('button', { class: 'btn btn-danger btn-sm', onclick: async () => { await dbRemove(`admin_replies/${appId}/${uid}`); load(appId); } }, t('replyDel')) : null)));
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
