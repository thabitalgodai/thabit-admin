/* Firebase layer: auth + realtime database helpers. SDK is the same local bundle the site uses. */
import { firebaseConfig, APP_CHECK_SITE_KEY } from './config.js?v=20261129f';

export const DEMO = new URLSearchParams(location.search).has('demo');
const MOCK = {
  'meta/seeded': true,
  'app_categories': { android: { ar: 'تطبيقات Android', en: 'Android apps' }, tools: { ar: 'أدوات برمجية', en: 'Developer tools' } },
  'apps': {
    'hasabati': { name: { ar: 'حساباتي', en: 'Hasabati' }, version: '1.2.0', status: 'published', order: 1, updatedAt: '2026-11-20', categoryId: 'android', stage: 'in-progress', developer: { ar: 'ثابت الذعمري', en: 'Thabit' }, short: { ar: 'وصف قصير', en: 'Short' }, description: { ar: 'وصف', en: 'Desc' }, features: { ar: [], en: [] }, tech: ['Java'], createdAt: '2026-01-01' },
    'xml-preview-pro': { name: { ar: 'معاينة XML', en: 'XML Preview' }, version: '0.9.0', status: 'published', order: 2, updatedAt: '2026-11-10', categoryId: 'tools', stage: 'experimental', developer: { ar: 'ثابت', en: 'Thabit' }, short: { ar: 'وصف', en: 'Short' }, description: { ar: 'وصف', en: 'Desc' }, features: { ar: [], en: [] }, tech: [], createdAt: '2026-02-01' },
  },
  'drafts/apps': { 'password-manager': { name: { ar: 'مدير كلمات المرور', en: 'Password Manager' }, version: '0.1.0', order: 5, updatedAt: '2026-10-01' } },
  'reviews': { 'hasabati': { 'uid-demo': { rating: 5, name: 'مستخدم تجريبي', text: 'تطبيق ممتاز وعملي.', createdAt: 1795900000000, updatedAt: 1795900000000 } } },
  'admins': { 'demo-uid': true },
  'site_settings': { name: { ar: 'ثابت الذعمري', en: 'THABIT' } },
};
let fbp;
export function fb() {
  if (!fbp) fbp = import(new URL('../vendor/firebase.js', import.meta.url).href).then((m) => {
    const app = m.initializeApp(firebaseConfig);
    if (APP_CHECK_SITE_KEY) { try { m.initializeAppCheck(app, { provider: new m.ReCaptchaV3Provider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true }); } catch (e) {} }
    const db = m.getDatabase(app);
    return { m, app, db, auth: m.getAuth(app) };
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
export async function isAdmin(uid) {
  try { return (await dbGet('admins/' + uid)) === true; } catch (e) { return false; }
}
