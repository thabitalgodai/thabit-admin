/* Firebase layer: auth + realtime database helpers. SDK is the same local bundle the site uses. */
import { firebaseConfig, APP_CHECK_SITE_KEY } from './config.js?v=20261130i';

export const DEMO = new URLSearchParams(location.search).has('demo');
const MOCK = {
  'meta/seeded': true,
  'app_categories': { android: { ar: 'تطبيقات Android', en: 'Android apps' }, tools: { ar: 'أدوات برمجية', en: 'Developer tools' } },
  'apps': {
    'hasabati': { screenshots: ['data:image/svg+xml;utf8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22180%22 height=%22320%22%3E%3Crect width=%22180%22 height=%22320%22 rx=%2214%22 fill=%22%233b7bff%22/%3E%3C/svg%3E','data:image/svg+xml;utf8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22180%22 height=%22320%22%3E%3Crect width=%22180%22 height=%22320%22 rx=%2214%22 fill=%22%238b5cf6%22/%3E%3C/svg%3E','data:image/svg+xml;utf8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22180%22 height=%22320%22%3E%3Crect width=%22180%22 height=%22320%22 rx=%2214%22 fill=%22%23c026d3%22/%3E%3C/svg%3E','data:image/svg+xml;utf8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22180%22 height=%22320%22%3E%3Crect width=%22180%22 height=%22320%22 rx=%2214%22 fill=%22%230ea5a4%22/%3E%3C/svg%3E'], sizeMB: 12.4, name: { ar: 'حساباتي', en: 'Hasabati' }, version: '1.2.0', status: 'published', order: 1, updatedAt: '2026-11-20', categoryId: 'android', stage: 'in-progress', developer: { ar: 'ثابت الذعمري', en: 'Thabit' }, short: { ar: 'وصف قصير', en: 'Short' }, description: { ar: 'وصف', en: 'Desc' }, features: { ar: [], en: [] }, tech: ['Java'], createdAt: '2026-01-01' },
    'xml-preview-pro': { sizeMB: 6.1, name: { ar: 'معاينة XML', en: 'XML Preview' }, version: '0.9.0', status: 'published', order: 2, updatedAt: '2026-11-10', categoryId: 'tools', stage: 'experimental', developer: { ar: 'ثابت', en: 'Thabit' }, short: { ar: 'وصف', en: 'Short' }, description: { ar: 'وصف', en: 'Desc' }, features: { ar: [], en: [] }, tech: [], createdAt: '2026-02-01' },
  },
  'drafts/apps': { 'password-manager': { name: { ar: 'مدير كلمات المرور', en: 'Password Manager' }, version: '0.1.0', order: 5, updatedAt: '2026-10-01' } },
  'reviews': { 'hasabati': { 'uid-demo': { rating: 5, name: 'مستخدم تجريبي', text: 'تطبيق ممتاز وعملي.', createdAt: 1795900000000, updatedAt: 1795900000000 } } },
  'admins': { 'demo-uid': true, 'uid-khaled': true },
  'users/users_admin': {
    'demo-uid': { uid: 'demo-uid', displayName: 'ثابت الزومري', email: 'thabit@example.com', photoURL: '', createdAt: 1795000000000, lastLoginAt: 1796000000000 },
    'uid-khaled': { uid: 'uid-khaled', displayName: 'خالد عمر', email: 'khaled@example.com', photoURL: '', createdAt: 1795100000000, lastLoginAt: 1795900000000 } },
  'users/users_portfolio': {
    'uid-demo': { uid: 'uid-demo', displayName: 'مستخدم تجريبي', email: 'demo@example.com', photoURL: '', createdAt: 1795200000000, lastLoginAt: 1795950000000 },
    'uid-sara': { uid: 'uid-sara', displayName: 'سارة محمد', email: 'sara@example.com', photoURL: '', createdAt: 1795300000000, lastLoginAt: 1795960000000 },
    'uid-ahmed': { uid: 'uid-ahmed', displayName: 'أحمد علي', email: 'ahmed@example.com', photoURL: '', createdAt: 1795400000000, lastLoginAt: 1795970000000 } },
  'site_settings': { name: { ar: 'ثابت الذعمري', en: 'THABIT' } },
};
let fbp;
export function fb() {
  if (!fbp) fbp = import(new URL('../vendor/firebase.js', import.meta.url).href).then(async (m) => {
    const app = m.initializeApp(firebaseConfig);
    if (APP_CHECK_SITE_KEY) { try { m.initializeAppCheck(app, { provider: new m.ReCaptchaV3Provider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true }); } catch (e) {} }
    const db = m.getDatabase(app);
    const auth = m.getAuth(app);
    try { if (m.setPersistence && m.browserLocalPersistence) await m.setPersistence(auth, m.browserLocalPersistence); } catch (e) {}
    return { m, app, db, auth };
  });
  return fbp;
}
export function denorm(v) {
  if (Array.isArray(v)) return v.map(denorm);
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (keys.length && keys.every((k) => /^\d+$/.test(k))) return keys.sort((a, b) => a - b).map((k) => denorm(v[k]));
    const o = {}; for (const k of keys) o[k] = denorm(v[k]); return o;
  }
  return v;
}
export async function dbGet(path) {
  if (DEMO) {
    if (MOCK[path] !== undefined) return JSON.parse(JSON.stringify(MOCK[path]));
    const parts = path.split('/');
    while (parts.length > 1) {
      parts.pop();
      const v = MOCK[parts.join('/')];
      if (v !== undefined) {
        let cur = v;
        for (let i = parts.length; i < path.split('/').length; i++) { cur = cur ? cur[path.split('/')[i]] : undefined; }
        return cur !== undefined ? JSON.parse(JSON.stringify(cur)) : null;
      }
    }
    return null;
  }
  const { m, db } = await fb();
  const snap = await m.get(m.ref(db, path));
  return snap.exists() ? denorm(snap.val()) : null;
}
export async function dbSet(path, val) {
  if (DEMO) { console.info('[demo] set', path); return; }
  const { m, db } = await fb();
  await m.set(m.ref(db, path), val);
}
export async function dbUpdate(path, val) {
  if (DEMO) { console.info('[demo] update', path); return; }
  const { m, db } = await fb();
  await m.update(m.ref(db, path), val);
}
export async function dbRemove(path) {
  if (DEMO) { console.info('[demo] remove', path); return; }
  const { m, db } = await fb();
  await m.remove(m.ref(db, path));
}
export async function signInGoogle() {
  const { m, auth } = await fb();
  const p = new m.GoogleAuthProvider();
  try { await m.signInWithPopup(auth, p); }
  catch (e) {
    if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) {
      if (e.code === 'auth/popup-blocked') await m.signInWithRedirect(auth, p);
      else throw e;
    } else throw e;
  }
}
export async function signOut() { const { m, auth } = await fb(); await m.signOut(auth); }
export async function isAdmin(uid) { return (await adminCheck(uid)).ok; }
export async function adminCheck(uid) {
  try { const v = await dbGet('admins/' + uid); return { ok: v === true, value: v, code: v === null ? 'missing' : (v === true ? 'ok' : 'notbool') }; }
  catch (e) { return { ok: false, value: null, code: /permission/i.test(String(e && (e.code || e.message))) ? 'rules' : 'error', msg: String(e && (e.code || e.message) || e) }; }
}

/* ---- users + ratings helpers ---- */
export async function saveAdminUser(u) {
  if (DEMO) return false;
  const { m, db } = await fb();
  const path = 'users/users_admin/' + u.uid;
  const prev = await dbGet(path).catch(() => null);
  const now = Date.now();
  await m.update(m.ref(db, path), {
    uid: u.uid, displayName: u.displayName || '', email: u.email || '', photoURL: u.photoURL || '',
    provider: 'google.com', createdAt: prev && prev.createdAt ? prev.createdAt : now, lastLoginAt: now });
  return !prev;
}
export async function listUsers(kind) {
  const v = await dbGet('users/' + (kind === 'admin' ? 'users_admin' : 'users_portfolio')).catch(() => null);
  return v || {};
}
export async function adminUids() {
  const v = await dbGet('admins').catch(() => null);
  return Object.keys(v || {}).filter((k) => v[k] === true);
}
export async function setAdmin(uid, on) {
  if (on) await dbSet('admins/' + uid, true); else await dbRemove('admins/' + uid);
}
export async function allRatings() {
  const r = (await dbGet('reviews').catch(() => null)) || {};
  const out = {};
  for (const [id, byUid] of Object.entries(r)) {
    const v = Object.values(byUid || {}).map((x) => +x.rating || 0).filter(Boolean);
    out[id] = { count: v.length, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 };
  }
  return out;
}
