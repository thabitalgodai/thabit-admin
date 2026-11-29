/* Admins + Settings views. */
import { h, icon, clear } from './core.js?v=20261130d';
import { t } from './i18n.js?v=20261130d';
import { field, input, notice } from './vlib.js?v=20261130d';
import { dbGet, dbSet, dbRemove } from './db.js?v=20261130d';
import { getKeys, setKeys, SEED_URL, SITE_URL } from './config.js?v=20261130d';
import { ghTest } from './uploads.js?v=20261130d';

export async function viewAdmins(view, go, user) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('adminsTitle') }), h('p', { class: 'view-sub', text: t('adminsSub') }));
  const uidIn = input({ dir: 'ltr', class: 'input mono', placeholder: t('addAdminPh') });
  const listCard = h('div', { class: 'card' }, h('span', { class: 'spin' }));
  view.append(
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-user'), t('yourUid')),
      h('div', { class: 'row-actions' },
        h('code', { class: 'mono', text: user.uid }),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { navigator.clipboard.writeText(user.uid); e.target.textContent = t('uidCopied'); } }, icon('i-copy'), t('copy')))),
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-shield-check'), t('addAdmin')),
      field(t('addAdmin'), uidIn, t('addAdminHint')),
      h('button', { class: 'btn btn-primary btn-sm', onclick: async (e) => {
        const uid = uidIn.value.trim(); if (!uid) return;
        e.target.disabled = true;
        try { await dbSet('admins/' + uid, true); uidIn.value = ''; load(); }
        catch (err) { alert(err.message); }
        e.target.disabled = false;
      } }, icon('i-check'), t('addAdmin'))),
    listCard);
  load();
  async function load() {
    clear(listCard).append(h('span', { class: 'spin' }));
    let admins = null;
    try { admins = await dbGet('admins'); } catch (e) {}
    clear(listCard);
    if (!admins) { listCard.append(notice('warn', t('adminsNeedRules'))); return; }
    const tbl = h('table', { class: 'tbl' }, h('tbody', null,
      Object.keys(admins).filter((k) => admins[k] === true).map((uid) => h('tr', null,
        h('td', null, h('code', { class: 'mono', text: uid }), uid === user.uid ? ' ' + t('adminYou') : ''),
        h('td', { style: 'width:1%' }, uid === user.uid ? null : h('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (!confirm(t('removeAdminConfirm'))) return; await dbRemove('admins/' + uid); load(); } }, t('removeAdmin')))))));
    listCard.append(h('div', { class: 'tbl-wrap' }, tbl));
  }
}

export async function viewSettings(view, go) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: t('setTitle') }), h('p', { class: 'view-sub', text: t('setSub') }));
  const keys = getKeys();
  const imgbb = input({ value: keys.imgbbKey || '', dir: 'ltr', class: 'input mono' });
  const gh = input({ value: keys.ghToken || '', dir: 'ltr', class: 'input mono', type: 'password' });
  const owner = input({ value: keys.ghOwner || 'thabitalgodai', dir: 'ltr', class: 'input mono' });
  const repo = input({ value: keys.ghRepo || 'thabit-apks', dir: 'ltr', class: 'input mono' });
  const msg = h('div', null);
  const seededLine = h('div', null, h('span', { class: 'spin' }));
  dbGet('meta/seeded').then((v) => clear(seededLine).append(notice(v === true ? 'ok' : 'warn', v === true ? t('seededYes') : t('seededNo')))).catch(() => clear(seededLine));
  view.append(
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-key-round'), t('setTitle')),
      field(t('kImgbb'), imgbb),
      field(t('kGh'), gh, t('kGhHint')),
      h('div', { class: 'form-row c2' }, field(t('kOwner'), owner), field(t('kRepo'), repo)),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn btn-primary btn-sm', onclick: () => {
          setKeys({ imgbbKey: imgbb.value.trim(), ghToken: gh.value.trim(), ghOwner: owner.value.trim(), ghRepo: repo.value.trim() });
          clear(msg).append(notice('ok', t('keysSaved')));
        } }, icon('i-check'), t('saveKeys')),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: async (e) => {
          e.target.disabled = true;
          try { const login = await ghTest(gh.value.trim()); clear(msg).append(notice('ok', t('ghOk') + login)); }
          catch (err) { clear(msg).append(notice('err', t('ghFail'))); }
          e.target.disabled = false;
        } }, icon('i-refresh-cw'), t('testGh'))),
      msg),
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-download') , t('seedTitle')),
      seededLine,
      h('button', { class: 'btn btn-ghost btn-sm', onclick: async (e) => {
        if (!confirm(t('seedConfirm'))) return;
        e.target.disabled = true; e.target.textContent = t('seedBusy');
        try {
          const cur = await dbGet('meta/seeded').catch(() => null);
          if (cur === true) { clear(seededLine).append(notice('warn', t('seedBlocked'))); e.target.disabled = false; e.target.textContent = t('seedNow'); return; }
          const r = await fetch(SEED_URL);
          const seed = await r.json();
          await dbSet('/', seed);
          clear(seededLine).append(notice('ok', t('seedDone')));
        } catch (err) { clear(seededLine).append(notice('err', err.message)); }
        e.target.disabled = false; e.target.textContent = t('seedNow');
      } }, icon('i-download'), t('seedNow'))),
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-shield-check'), t('rulesTitle')),
      h('p', { class: 'muted', text: t('rulesHint') })),
    h('div', { class: 'card' },
      h('a', { href: SITE_URL, target: '_blank', rel: 'noopener' }, icon('i-external-link'), ' ', t('viewSite'))));
}
