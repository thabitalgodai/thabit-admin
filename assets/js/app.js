/* App entry: auth gate, shell, hash router. */
import { h, icon, clear } from './core.js?v=20261130j';
import { t, setLang, setTheme, curTheme, lang } from './i18n.js?v=20261130j';
import { fb, signInGoogle, signOut, adminCheck, saveAdminUser, DEMO } from './db.js?v=20261130j';
import { SITE_URL } from './config.js?v=20261130j';
import { viewApps } from './view-apps.js?v=20261130j';
import { viewAppForm } from './view-appform.js?v=20261130j';
import { viewDash, viewReviews, viewContent } from './views-main.js?v=20261130j';
import { viewAdmins, viewSettings } from './views-sys.js?v=20261130j';
import { viewUsers, viewUserDetail, avatar } from './view-users.js?v=20261130j';

const app = document.getElementById('app');
let currentUser = null;

function go(hash) { location.hash = hash; }

/* ---------- login / denied screens ---------- */
function renderLogin() {
  clear(app).append(
    h('div', { class: 'auth-wrap' },
      h('div', { class: 'card auth-card' },
        h('div', { class: 'auth-logo' }, icon('i-shield-check')),
        h('h1', { text: 'THABIT · ' + t('appName') }),
        h('p', { text: t('loginHint') }),
        h('button', { class: 'btn btn-primary', style: 'width:100%', onclick: async (e) => {
          e.target.disabled = true;
          try { await signInGoogle(); } catch (err) { e.target.disabled = false; }
        } }, icon('i-user'), t('loginGoogle')),
        h('div', { style: 'margin-top:1rem;display:flex;justify-content:center;gap:.5rem' }, langBtn(), themeBtn()))));
}
function renderDenied(user, chk) {
  const why = { missing: ['لا يوجد admins/UID بهذا المعرّف في قاعدة البيانات', 'No admins/<UID> entry exists for this UID'], notbool: ['القيمة موجودة لكن ليست true (boolean)، تأكد أنها true بدون علامات اقتباس', 'The entry exists but is not boolean true (no quotes)'], rules: ['قواعد Firebase تمنع القراءة: انشر ملف القواعد الجديد (Publish)', 'Firebase rules block the read: publish the new rules file'], error: ['خطأ في الاتصال بقاعدة البيانات', 'Database connection error'] }[(chk && chk.code) || 'missing'];
  clear(app).append(
    h('div', { class: 'auth-wrap' },
      h('div', { class: 'card auth-card' },
        h('div', { class: 'auth-logo', style: 'background:var(--err-bg);color:var(--err)' }, icon('i-x')),
        h('h1', { text: t('deniedTitle') }),
        h('p', { text: t('deniedHint') }),
        h('p', { class: 'muted', style: 'font-size:.85rem', text: (lang() === 'ar' ? 'السبب: ' : 'Reason: ') + (lang() === 'ar' ? why[0] : why[1]) }),
        h('p', { class: 'muted', style: 'font-size:.85rem', text: (lang() === 'ar' ? 'الحساب: ' : 'Account: ') + (user.email || '') }),
        h('p', { class: 'muted mono', style: 'font-size:.78rem;direction:ltr', text: 'admins/' + user.uid + ' = true' }),
        h('div', { class: 'row-actions', style: 'justify-content:center' },
          h('code', { class: 'mono', text: user.uid }),
          h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { navigator.clipboard.writeText(user.uid); e.target.textContent = t('copied'); } }, icon('i-copy'), t('copy'))),
        h('div', { style: 'margin-top:1.2rem' },
          h('button', { class: 'btn btn-primary', style: 'margin-inline-end:.5rem', onclick: () => location.reload() }, lang() === 'ar' ? 'إعادة المحاولة' : 'Retry'),
          h('button', { class: 'btn btn-ghost', onclick: () => signOut() }, t('signOut'))))));
}
function langBtn() {
  return h('button', { class: 'pill-btn', onclick: () => { setLang(lang() === 'ar' ? 'en' : 'ar'); rerender(); } }, icon('i-languages'), t('langBtn'));
}
function themeBtn() {
  return h('button', { class: 'icon-btn', title: curTheme(), onclick: () => { setTheme(curTheme() === 'dark' ? 'light' : 'dark'); rerender(); } }, icon(curTheme() === 'dark' ? 'i-sun' : 'i-moon'));
}

/* PWA install prompt */
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); installEvt = e;
  const b = document.getElementById('installBtn'); if (b) b.style.display = '';
});
window.addEventListener('appinstalled', () => {
  installEvt = null; const b = document.getElementById('installBtn'); if (b) b.style.display = 'none';
});

/* ---------- shell ---------- */
const NAV = [
  ['grpMain'], ['#/', 'i-layers', 'navDash'], ['#/apps', 'i-smartphone', 'navApps'], ['#/reviews', 'i-star', 'navReviews'], ['#/users', 'i-user', 'navUsers'],
  ['grpContent'], ['#/content/site_settings', 'i-file-text', 'navContent'],
  ['grpSystem'], ['#/admins', 'i-shield-check', 'navAdmins'], ['#/settings', 'i-wrench', 'navSettings'],
];
function renderShell(user) {
  const view = h('div', { class: 'main' });
  const sideBg = h('div', { class: 'side-bg', style: 'display:none' });
  const side = h('nav', { class: 'side' });
  function closeSide() { side.classList.remove('open'); sideBg.style.display = 'none'; }
  sideBg.addEventListener('click', closeSide);
  side.append(h('div', { class: 'card prof' },
    h('div', { class: 'prof-row' }, avatar(user),
      h('div', { style: 'min-width:0' }, h('div', { class: 'prof-name', text: user.displayName || t('adminRole') }), h('div', { class: 'prof-mail', text: user.email || '' }))),
    h('button', { class: 'prof-out', onclick: () => { if (confirm(t('signOutLong') + '؟')) signOut(); } }, icon('i-arrow-left'), t('signOutLong'))));
  for (const item of NAV) {
    if (item.length === 1) { side.append(h('div', { class: 'grp', text: t(item[0]) })); continue; }
    const [hash, ic, key] = item;
    side.append(h('a', { href: hash, 'data-hash': hash, onclick: closeSide }, icon(ic), t(key)));
  }
  side.append(h('div', { style: 'flex:1' }));
  const iBtn = h('button', {
    class: 'btn btn-ghost btn-sm', id: 'installBtn', style: 'display:none;margin:.8rem;justify-content:center',
    onclick: async () => {
      if (!installEvt) return;
      installEvt.prompt();
      try { await installEvt.userChoice; } catch (e) {}
      installEvt = null; iBtn.style.display = 'none';
    },
  }, icon('i-download'), t('installApp'));
  if (installEvt) iBtn.style.display = '';
  side.append(iBtn);
  const header = h('header', { class: 'top' }, h('div', { class: 'top-in' },
    h('button', { class: 'icon-btn menu-btn', onclick: () => { side.classList.add('open'); sideBg.style.display = 'block'; } }, icon('i-menu')),
    h('a', { class: 'brand', href: '#/' },
      h('img', { class: 'brand-mark', src: 'assets/icons/favicon.svg', alt: '' }),
      h('span', { class: 'brand-name', text: 'THABIT' }),
      h('span', { class: 'brand-tag', text: t('appName') })),
    h('div', { class: 'top-actions' },
      h('a', { class: 'icon-btn', href: SITE_URL, target: '_blank', rel: 'noopener', title: t('viewSite') }, icon('i-external-link')),
      langBtn(), themeBtn(),
      h('span', { class: 'user-chip' }, user.photoURL ? h('img', { src: user.photoURL, alt: '' }) : null))));
  clear(app).append(header, DEMO ? h('div', { class: 'note warn', style: 'border-radius:0;text-align:center', text: lang() === 'ar' ? 'وضع المعاينة — بيانات تجريبية ولا يتم حفظ أي تعديل' : 'Preview mode — sample data, nothing is saved' }) : null, h('div', { class: 'layout' }, sideBg, side, view));

  function route() {
    const hash = location.hash || '#/';
    for (const a of side.querySelectorAll('a[data-hash]')) {
      const dh = a.getAttribute('data-hash');
      a.classList.toggle('on', dh === '#/' ? (hash === '#/' || hash === '') : hash.startsWith(dh));
    }
    const parts = hash.replace(/^#\//, '').split('/');
    if (parts[0] === 'apps' && parts[1] === 'new') viewAppForm(view, go, null);
    else if (parts[0] === 'apps' && parts[1]) viewAppForm(view, go, parts[1]);
    else if (parts[0] === 'apps') viewApps(view, go);
    else if (parts[0] === 'users' && parts[1] && parts[2]) viewUserDetail(view, go, parts[1], decodeURIComponent(parts[2]), user);
    else if (parts[0] === 'users') viewUsers(view, go);
    else if (parts[0] === 'reviews') viewReviews(view, go);
    else if (parts[0] === 'content') viewContent(view, go, parts[1]);
    else if (parts[0] === 'admins') viewAdmins(view, go, user);
    else if (parts[0] === 'settings') viewSettings(view, go);
    else viewDash(view, go, user);
  }
  window.onhashchange = route;
  route();
}
function rerender() {
  if (!currentUser) renderLogin();
  else renderShell(currentUser);
}

/* ---------- boot ---------- */
(async () => {
  if (DEMO) { currentUser = { uid: 'demo-uid', photoURL: null, displayName: 'ثابت الزومري', email: 'thabit@example.com' }; renderShell(currentUser); return; }
  const { m, auth } = await fb();
  try { await m.getRedirectResult(auth); } catch (e) {}
  m.onAuthStateChanged(auth, async (user) => {
    if (!user) { currentUser = null; renderLogin(); return; }
    const chk = await adminCheck(user.uid); const ok = chk.ok;
    if (ok) { currentUser = user; renderShell(user); saveAdminUser(user).catch((e) => {
      const code = String((e && (e.code || e.message)) || e);
      console.error('[admin] could not save users/users_admin/' + user.uid, e);
      const ar = lang() === 'ar';
      const msg = /permission/i.test(code)
        ? (ar ? 'تعذّر حفظ حسابك في users/users_admin: قواعد Firebase المنشورة قديمة. الصق database.rules.json في Rules ثم اضغط Publish وحدّث الصفحة.' : 'Could not save your profile to users/users_admin: the published Firebase rules are outdated. Paste database.rules.json in Rules, press Publish, then reload.')
        : (ar ? 'تعذّر حفظ حسابك في users/users_admin: ' : 'Could not save your profile to users/users_admin: ') + code;
      const b = h('div', { class: 'note warn', style: 'position:fixed;inset-inline:.75rem;bottom:.75rem;z-index:300;box-shadow:var(--shadow-2)', onclick: () => b.remove() }, msg);
      document.body.append(b);
    }); }
    else renderDenied(user, chk);
  });
})();
