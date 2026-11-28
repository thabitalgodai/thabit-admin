/* Shared public Firebase config — identical to the main site (same project + DB). */
export const firebaseConfig = {
  apiKey: 'AIzaSyDmIiRZ4jBmohYlKYH5TWFb3sai64gf2BQ',
  authDomain: 'thabit-portfolio.firebaseapp.com',
  databaseURL: 'https://thabit-portfolio-default-rtdb.firebaseio.com',
  projectId: 'thabit-portfolio',
  storageBucket: 'thabit-portfolio.firebasestorage.app',
  messagingSenderId: '261089984732',
  appId: '1:261089984732:web:77b257386fdd0cb901f419',
};
export const APP_CHECK_SITE_KEY = '';
export const SITE_URL = 'https://thabitalgodai.github.io/thabit-portfolio/';
export const SEED_URL = SITE_URL + 'database/seed.json';
/* Panel keys live only in this browser (localStorage), never in the repo. */
const LS_KEYS = 'ta-admin-keys';
export function getKeys() {
  try { return JSON.parse(localStorage.getItem(LS_KEYS)) || {}; } catch (e) { return {}; }
}
export function setKeys(k) { localStorage.setItem(LS_KEYS, JSON.stringify(k || {})); }
