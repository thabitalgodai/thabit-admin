/* Users section: two tabs (site users / admin users), user detail, add/remove admin. */
import { h, icon, clear } from './core.js?v=20261130h';
import { t } from './i18n.js?v=20261130h';
import { field, input, notice } from './vlib.js?v=20261130h';
import { listUsers, adminUids, setAdmin, dbGet, dbUpdate } from './db.js?v=20261130h';

let tab = 'site';
const dt = (ts) => ts ? new Date(+ts).toISOString().slice(0, 10) : '—';
export function avatar(u, cls) {
  const name = (u && (u.displayName || u.email)) || '?';
  return h('span', { class: 'avatar ' + (cls || '') }, u && u.photoURL ? h('img', { src: u.photoURL, alt: '', referrerpolicy: 'no-referrer' }) : name.trim().charAt(0).toUpperCase());
}

export async function viewUsers(view, go) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('usersTitle') }), h('p', { class: 'view-sub', text: t('usersSub') }));
  const tabs = h('div', { class: 'tabs2' });
  const list = h('div', null);
  const bSite = h('button', { type: 'button', onclick: () => { tab = 'site'; load(); } }, icon('i-user'), t('tabSite'));
  const bAdm = h('button', { type: 'button', onclick: () => { tab = 'admin'; load(); } }, icon('i-shield-check'), t('tabAdmin'));
  tabs.append(bSite, bAdm);
  view.append(tabs, list);
  load();
  async function load() {
    bSite.classList.toggle('on', tab === 'site'); bAdm.classList.toggle('on', tab === 'admin');
    clear(list).append(h('div', { class: 'card' }, h('span', { class: 'spin' })));
    let users = {}, admins = [];
    try { [users, admins] = await Promise.all([listUsers(tab), adminUids()]); }
    catch (e) { clear(list).append(notice('warn', t('usersNeedRules'))); return; }
    const rows = Object.entries(users).map(([uid, u]) => ({ uid, u: { ...u, uid } }));
    if (tab === 'admin') for (const uid of admins) if (!users[uid]) rows.push({ uid, u: { uid, displayName: uid, email: '' } });
    rows.sort((a, b) => (b.u.lastLoginAt || 0) - (a.u.lastLoginAt || 0));
    clear(list);
    if (!rows.length) { list.append(notice('info', t('noUsers'))); return; }
    for (const { uid, u } of rows) {
      const isAd = admins.includes(uid);
      list.append(h('a', { class: 'card ucard', href: '#/users/' + tab + '/' + encodeURIComponent(uid) },
        avatar(u),
        h('div', { class: 'u-mid' },
          h('div', { class: 'u-name' }, h('span', { text: u.displayName || '—' }), isAd ? h('span', { class: 'badge admin', text: t('isAdminBadge') }) : null),
          h('div', { class: 'u-mail', text: u.email || uid })),
        h('span', { class: 'muted', style: 'display:flex' }, icon(document.dir === 'rtl' ? 'i-arrow-left' : 'i-arrow-right'))));
    }
  }
}

export async function viewUserDetail(view, go, kind, uid, me) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('userDetail') }));
  const box = h('div', null, h('div', { class: 'card' }, h('span', { class: 'spin' })));
  view.append(box);
  const path = 'users/' + (kind === 'admin' ? 'users_admin/' : 'users_portfolio/') + uid;
  let u = null, admins = [];
  try { [u, admins] = await Promise.all([dbGet(path), adminUids()]); } catch (e) { clear(box).append(notice('warn', t('usersNeedRules'))); return; }
  const isAd = admins.includes(uid);
  if (!u && !(kind === 'admin' && isAd)) { clear(box).append(notice('err', t('userNotFound'))); return; }
  u = { uid, displayName: uid, email: '', ...(u || {}) };
  const msg = h('div', null);
  const nameIn = input({ value: u.displayName || '' });
  const adminBtn = h('button', { class: 'btn ' + (isAd ? 'btn-danger' : 'btn-primary'), onclick: async (e) => {
    clear(msg);
    if (isAd && uid === me.uid) { msg.append(notice('warn', t('cantSelf'))); return; }
    if (isAd && !confirm(t('removeAdminConfirm'))) return;
    e.currentTarget.disabled = true;
    try { await setAdmin(uid, !isAd); msg.append(notice('ok', isAd ? t('adminRemoved') : t('adminAdded'))); setTimeout(() => viewUserDetail(view, go, kind, uid, me), 700); }
    catch (err) { msg.append(notice('err', err.message || String(err))); e.currentTarget.disabled = false; }
  } }, icon(isAd ? 'i-x' : 'i-shield-check'), isAd ? t('unmakeAdmin') : t('makeAdmin'));
  clear(box).append(
    h('div', { class: 'card' },
      h('div', { class: 'prof-row', style: 'margin-bottom:1rem' }, avatar(u),
        h('div', null, h('div', { class: 'u-name' }, h('span', { text: u.displayName || '—' }), isAd ? h('span', { class: 'badge admin', text: t('isAdminBadge') }) : null),
          h('div', { class: 'prof-mail', text: u.email || '' }))),
      field(t('uName'), nameIn),
      field(t('uEmail'), input({ value: u.email || '', dir: 'ltr', disabled: true })),
      field(t('uUid'), h('div', { class: 'row-actions' }, h('code', { class: 'mono', text: uid }),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { navigator.clipboard.writeText(uid); e.currentTarget.textContent = t('copied'); } }, icon('i-copy'), t('copy')))),
      h('div', { class: 'form-row c2' },
        field(t('uCreated'), input({ value: dt(u.createdAt), dir: 'ltr', disabled: true })),
        field(t('uLast'), input({ value: dt(u.lastLoginAt), dir: 'ltr', disabled: true }))),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn btn-ghost', onclick: async (e) => {
          clear(msg); e.currentTarget.disabled = true;
          try { await dbUpdate(path, { displayName: nameIn.value.trim() || u.displayName }); msg.append(notice('ok', t('userSaved'))); }
          catch (err) { msg.append(notice('err', err.message || String(err))); }
          e.currentTarget.disabled = false;
        } }, icon('i-check'), t('saveUser')),
        adminBtn,
        h('button', { class: 'btn btn-ghost', onclick: () => go('#/users') }, t('back')))),
    msg);
}
