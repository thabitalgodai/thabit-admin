/* Add / edit app form: APK parsing, ImgBB images, GitHub Releases APK, then DB save. */
import { h, icon, clear, today, slug } from './core.js?v=20261130e';
import { t } from './i18n.js?v=20261130e';
import { field, input, textarea, select, notice, stepList, biName } from './vlib.js?v=20261130e';
import { dbGet, dbSet, dbRemove } from './db.js?v=20261130e';
import { getKeys } from './config.js?v=20261130e';
import { inspectApk } from './apk.js?v=20261130e';
import { imgbbUpload, githubUploadApk } from './uploads.js?v=20261130e';

export async function viewAppForm(view, go, appId) {
  clear(view);
  view.append(h('h1', { class: 'view-title', text: appId ? t('editApp') : t('newApp') }));
  let existing = null, isDraft = false;
  if (appId) {
    existing = await dbGet('apps/' + appId);
    if (existing) isDraft = false; else { existing = await dbGet('drafts/apps/' + appId); isDraft = !!existing; }
    if (!existing) { view.append(notice('err', t('errLoad'))); return; }
  }
  const A = existing || {};
  const keys = getKeys();
  const state = { apkFile: null, iconBlob: null, iconFile: null, shots: [], apkInfo: null, removeShots: [], mode: 'gh' };

  /* ---- APK picker ---- */
  const apkChips = h('div', { class: 'chips' });
  const apkNote = h('div', null);
  const apkInput = input({ type: 'file', accept: '.apk,application/vnd.android.package-archive', style: 'display:none' });
  const apkDrop = h('div', { class: 'file-drop', onclick: () => apkInput.click() }, icon('i-download'), ' ', t('fApkPick'));
  apkInput.addEventListener('change', async () => {
    const f = apkInput.files[0]; if (!f) return;
    state.apkFile = f; state.apkInfo = null; state.iconBlob = null; setMode('gh');
    clear(apkChips); clear(apkNote).append(notice('info', t('fApkParsing')));
    try {
      const info = await inspectApk(f);
      state.apkInfo = info;
      if (info.versionName && !verInput.value) verInput.value = info.versionName;
      if (info.minSdk && !sdkInput.value) sdkInput.value = info.minSdk;
      sizeInput.value = info.sizeMB;
      if (info.label && !nameEn.value) nameEn.value = info.label;
      if (info.label && !nameAr.value) nameAr.value = info.label;
      if (info.iconBlob) { state.iconBlob = info.iconBlob; renderIconPreview(); }
      clear(apkChips).append(
        h('span', { class: 'chip' }, h('span', { class: 'mono', text: info.packageName || '?' })),
        h('span', { class: 'chip', text: 'v' + (info.versionName || '?') + ' (' + (info.versionCode || '?') + ')' }),
        h('span', { class: 'chip', text: info.sizeMB + ' MB' }),
        h('span', { class: 'chip', text: 'API ' + (info.minSdk || '?') + '+' }));
      clear(apkNote).append(notice('ok', t('fApkDone')));
    } catch (e) { clear(apkNote).append(notice('err', t('fApkFail'))); }
  });

  /* ---- APK direct link (skip upload when pasted) ---- */
  const apkLinkIn = input({ dir: 'ltr', class: 'input mono', value: A.apkUrl || '', placeholder: 'https://…/app.apk' });
  const apkUrlLbl = h('span', { text: t('fApkUrl') });

  /* ---- icon picker ---- */
  const iconPrev = h('div', { class: 'thumb-row' });
  const iconInput = input({ type: 'file', accept: 'image/*', style: 'display:none' });
  iconInput.addEventListener('change', () => {
    const f = iconInput.files[0]; if (!f) return;
    state.iconFile = f; state.iconBlob = null; renderIconPreview();
  });
  function renderIconPreview() {
    clear(iconPrev);
    const b = state.iconFile || state.iconBlob;
    if (b) iconPrev.append(h('img', { class: 'thumb', src: URL.createObjectURL(b) }));
    else if (A.iconUrl) iconPrev.append(h('img', { class: 'thumb', src: A.iconUrl }));
  }
  renderIconPreview();

  /* ---- screenshots picker ---- */
  const shotsPrev = h('div', { class: 'thumb-row' });
  const shotsInput = input({ type: 'file', accept: 'image/*', multiple: true, style: 'display:none' });
  shotsInput.addEventListener('change', () => { state.shots = state.shots.concat([...shotsInput.files]); renderShots(); });
  function renderShots() {
    clear(shotsPrev);
    (A.screenshots || []).filter((u) => !state.removeShots.includes(u)).forEach((u) =>
      shotsPrev.append(h('div', null, h('img', { class: 'thumb', src: u }),
        h('button', { class: 'btn btn-danger btn-sm', style: 'display:block;margin-top:.3rem', onclick: (e) => { e.preventDefault(); state.removeShots.push(u); renderShots(); }, text: t('deleteShot') }))));
    state.shots.forEach((f, i) =>
      shotsPrev.append(h('div', null, h('img', { class: 'thumb', src: URL.createObjectURL(f) }),
        h('button', { class: 'btn btn-ghost btn-sm', style: 'display:block;margin-top:.3rem', onclick: (e) => { e.preventDefault(); state.shots.splice(i, 1); renderShots(); }, text: t('deleteShot') }))));
  }
  renderShots();

  /* ---- text fields ---- */
  const nameAr = input({ value: biName0(A.name, 'ar') }), nameEn = input({ value: biName0(A.name, 'en'), dir: 'ltr' });
  const idIn = input({ value: appId || '', dir: 'ltr', class: 'input mono' });
  nameEn.addEventListener('blur', () => { if (!idIn.value) idIn.value = slug(nameEn.value); });
  const devAr = input({ value: biName0(A.developer, 'ar') || 'ثابت الذعمري' });
  const devEn = input({ value: biName0(A.developer, 'en') || 'Thabit Alzamari', dir: 'ltr' });
  const cats = (await dbGet('app_categories')) || {};
  const catIn = input({ list: 'cat-datalist', value: (A.categoryId && cats[A.categoryId]) ? (biName(cats[A.categoryId]) || A.categoryId) : (A.categoryId || ''), placeholder: t('fCatPh') });
  const catDl = h('datalist', { id: 'cat-datalist' }, Object.keys(cats).map((k) => h('option', { value: biName(cats[k]) || k })));
  function resolveCategory(typed) {
    const hit = Object.keys(cats).find((k) => k === typed || biName(cats[k]) === typed || (cats[k] && (cats[k].ar === typed || cats[k].en === typed)));
    if (hit) return { id: hit, make: null };
    const sid = slug(typed) || ('cat-' + Date.now().toString(36));
    return { id: sid, make: { ar: typed, en: typed } };
  }
  const stageSel = select({}, [
    { v: 'completed', l: t('stCompleted'), sel: A.stage === 'completed' },
    { v: 'in-progress', l: t('stProgress'), sel: !A.stage || A.stage === 'in-progress' },
    { v: 'experimental', l: t('stExperimental'), sel: A.stage === 'experimental' }]);
  const orderIn = input({ type: 'number', value: A.order != null ? A.order : 99, dir: 'ltr' });
  const featChk = h('input', { type: 'checkbox', ...(A.featured ? { checked: true } : {}) });
  const shortAr = textarea({ rows: 2 }); shortAr.value = biName0(A.short, 'ar');
  const shortEn = textarea({ rows: 2, dir: 'ltr' }); shortEn.value = biName0(A.short, 'en');
  const descAr = textarea({ rows: 6 }); descAr.value = biName0(A.description, 'ar');
  const descEn = textarea({ rows: 6, dir: 'ltr' }); descEn.value = biName0(A.description, 'en');
  const featAr = textarea({ rows: 4 }); featAr.value = ((A.features || {}).ar || []).join('\n');
  const featEn = textarea({ rows: 4, dir: 'ltr' }); featEn.value = ((A.features || {}).en || []).join('\n');
  const newAr = textarea({ rows: 2 }); newAr.value = biName0(A.whatsNew, 'ar');
  const newEn = textarea({ rows: 2, dir: 'ltr' }); newEn.value = biName0(A.whatsNew, 'en');
  const techIn = input({ value: (A.tech || []).join(', '), dir: 'ltr' });
  const verInput = input({ value: A.version || '', dir: 'ltr' });
  const sizeInput = input({ type: 'number', step: '0.01', value: A.sizeMB || '', dir: 'ltr' });
  const sdkInput = input({ type: 'number', value: A.minAndroid || '', dir: 'ltr' });
  function dateIn(v) {
    const el = input({ dir: 'ltr', inputmode: 'numeric', placeholder: '2026/11/29', value: String(v || today()).replaceAll('-', '/') });
    el.addEventListener('input', () => {
      const d = el.value.replace(/\D/g, '').slice(0, 8);
      el.value = [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join('/');
    });
    return el;
  }
  const createdIn = dateIn(A.createdAt);
  const updatedIn = dateIn(A.updatedAt);
  const statusSel = select({}, [
    { v: 'published', l: t('published'), sel: !isDraft },
    { v: 'draft', l: t('draft'), sel: isDraft }]);

  const msg = h('div', null);
  const steps = stepList();

  const segGh = h('button', { type: 'button', class: 'seg-b', onclick: () => setMode('gh') }, icon('i-git-branch'), t('modeGh'));
  const segDirect = h('button', { type: 'button', class: 'seg-b', onclick: () => setMode('direct') }, icon('i-download'), t('modeDirect'));
  function setMode(m) {
    state.mode = m;
    segGh.classList.toggle('on', m === 'gh');
    segDirect.classList.toggle('on', m === 'direct');
    apkUrlLbl.textContent = m === 'direct' ? t('fApkUrlReq') : t('fApkUrl');
  }
  const seg = h('div', { class: 'seg' }, segGh, segDirect);
  setMode('gh');

  const saveBtn = h('button', { class: 'btn btn-primary' }, icon('i-check'), t('save'));
  saveBtn.addEventListener('click', async () => {
    clear(msg);
    const id = slug(idIn.value);
    const catTyped = catIn.value.trim();
    for (const el of [nameAr, nameEn, idIn, catIn, apkLinkIn, apkDrop]) el.classList.remove('err');
    const missing = [];
    if (!id) { missing.push(t('fId')); idIn.classList.add('err'); }
    if (!nameAr.value.trim()) { missing.push(t('fNameAr')); nameAr.classList.add('err'); }
    if (!nameEn.value.trim()) { missing.push(t('fNameEn')); nameEn.classList.add('err'); }
    if (!catTyped) { missing.push(t('fCat')); catIn.classList.add('err'); }
    const willUpload = !!state.apkFile && state.mode === 'gh';
    if (!willUpload && !apkLinkIn.value.trim() && !A.apkUrl) {
      if (state.mode === 'gh') { missing.push(t('fApkPickReq')); apkDrop.classList.add('err'); }
      else { missing.push(t('fApkUrlReq')); apkLinkIn.classList.add('err'); }
    }
    if (missing.length) {
      msg.append(notice('err', t('reqMissing') + ' ' + missing.join(' / '))); return;
    }
    const needImg = state.iconFile || state.iconBlob || state.shots.length;
    const needGh = willUpload;
    if ((needImg && !keys.imgbbKey) || (needGh && !(keys.ghToken && keys.ghOwner && keys.ghRepo))) {
      msg.append(notice('warn', t('needKeys'))); return;
    }
    saveBtn.disabled = true; clear(steps.el);
    try {
      let iconUrl = A.iconUrl || '';
      if (state.iconFile || state.iconBlob) {
        const s = steps.add(t('upIcon')); steps.run(s);
        const blob = state.iconFile || state.iconBlob;
        iconUrl = await imgbbUpload(keys.imgbbKey, blob, id + '-icon.png');
        steps.done(s);
      }
      let shotsUrls = (A.screenshots || []).filter((u) => !state.removeShots.includes(u));
      if (state.shots.length) {
        const s = steps.add(t('upShots')); steps.run(s);
        for (const f of state.shots) shotsUrls.push(await imgbbUpload(keys.imgbbKey, f, f.name));
        steps.done(s);
      }
      let apkUrl = apkLinkIn.value.trim() || A.apkUrl || '';
      let releases = A.releases || [];
      if (willUpload) {
        const s = steps.add(t('upApk')); steps.run(s);
        const up = await githubUploadApk(keys, id, verInput.value.trim(), state.apkFile, nameEn.value.trim());
        apkUrl = up.url;
        apkLinkIn.value = up.url;
        releases = releases.concat([{ version: verInput.value.trim(), date: updatedIn.value, notes: { ar: newAr.value.trim(), en: newEn.value.trim() }, apkUrl }]);
        steps.done(s);
      }
      const sDb = steps.add(t('upDb')); steps.run(sDb);
      const obj = {
        name: { ar: nameAr.value.trim(), en: nameEn.value.trim() },
        short: { ar: shortAr.value.trim(), en: shortEn.value.trim() },
        description: { ar: descAr.value.trim(), en: descEn.value.trim() },
        categoryId: resolveCategory(catTyped).id, stage: stageSel.value,
        status: 'published', featured: featChk.checked, order: +orderIn.value || 99,
        developer: { ar: devAr.value.trim(), en: devEn.value.trim() },
        features: { ar: lines(featAr.value), en: lines(featEn.value) },
        whatsNew: { ar: newAr.value.trim(), en: newEn.value.trim() },
        tech: techIn.value.split(',').map((x) => x.trim()).filter(Boolean),
        version: verInput.value.trim(), sizeMB: +sizeInput.value || null,
        minAndroid: +sdkInput.value || null,
        packageName: state.apkInfo ? state.apkInfo.packageName : (A.packageName || null),
        createdAt: createdIn.value, updatedAt: updatedIn.value,
        links: A.links || [], releases,
      };
      if (iconUrl) obj.iconUrl = iconUrl; else if (A.iconKey) obj.iconKey = A.iconKey;
      if (shotsUrls.length) obj.screenshots = shotsUrls;
      if (apkUrl) obj.apkUrl = apkUrl;
      const catRes = resolveCategory(catTyped);
      if (catRes.make) await dbSet('app_categories/' + catRes.id, catRes.make);
      if (statusSel.value === 'published') {
        await dbSet('apps/' + id, obj);
        if (appId) await dbRemove('drafts/apps/' + id);
      } else {
        const d = { ...obj }; delete d.status;
        await dbSet('drafts/apps/' + id, d);
        if (appId) await dbRemove('apps/' + id);
      }
      steps.done(sDb);
      msg.append(notice('ok', t('savedOk')));
      setTimeout(() => go('#/apps'), 900);
    } catch (e) {
      const runStep = steps.el.querySelector('.step.run');
      if (runStep) { runStep.classList.remove('run'); runStep.classList.add('fail'); }
      if (e && e.status === 401) msg.append(notice('err', t('ghTokenExpired')));
      else msg.append(notice('err', t('failAt') + (e.message || e)));
      saveBtn.disabled = false;
    }
  });

  view.append(
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-download'), t('fApk')),
      field(t('fApk'), h('div', null, apkDrop, apkInput), t('fApkHint')),
      apkChips, apkNote,
      h('div', { class: 'field' }, h('label', null, apkUrlLbl), apkLinkIn, h('div', { class: 'hint', text: t('fApkUrlHint') }))),
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-file-text'), t('fBasics')),
      field(t('fId'), idIn, t('fIdHint')),
      h('div', { class: 'form-row c2' }, field(t('fNameAr'), nameAr), field(t('fNameEn'), nameEn)),
      h('div', { class: 'form-row c2' }, field(t('fDevAr'), devAr), field(t('fDevEn'), devEn)),
      h('div', { class: 'form-row c2' }, field(t('fCat'), h('div', null, catIn, catDl), t('fCatHint')), field(t('fStage'), stageSel)),
      h('div', { class: 'form-row c2' }, field(t('fOrder'), orderIn), field(t('fStatus'), statusSel)),
      h('label', { class: 'check' }, featChk, t('fFeatured')),
      h('div', { class: 'divider' }),
      h('div', { class: 'form-row c2 area' }, field(t('fShortAr'), shortAr), field(t('fShortEn'), shortEn)),
      h('div', { class: 'form-row c2 area' }, field(t('fDescAr'), descAr), field(t('fDescEn'), descEn)),
      h('div', { class: 'form-row c2 area' }, field(t('fFeatAr'), featAr), field(t('fFeatEn'), featEn)),
      h('div', { class: 'form-row c2 area' }, field(t('fNewAr'), newAr), field(t('fNewEn'), newEn)),
      field(t('fTech'), techIn)),
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-palette'), t('fMedia')),
      field(t('fIcon'), h('div', null, h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { e.preventDefault(); iconInput.click(); } }, icon('i-palette'), t('fIconPick')), iconInput), A.iconUrl ? '' : t('fIconFail')),
      iconPrev,
      h('div', { class: 'divider' }),
      field(t('fShots'), h('div', null, h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => { e.preventDefault(); shotsInput.click(); } }, icon('i-layers'), t('fShotsPick')), shotsInput), appId ? t('fShotsKeep') : ''),
      shotsPrev),
    h('div', { class: 'card' },
      h('div', { class: 'legend' }, icon('i-rocket'), t('fMeta')),
      h('div', { class: 'form-row c2' }, field(t('fVersion'), verInput), field(t('fSize'), sizeInput)),
      h('div', { class: 'form-row c2' }, field(t('fMinSdk'), sdkInput), h('div', null)),
      h('div', { class: 'form-row c2' }, field(t('fCreated'), createdIn), field(t('fUpdated'), updatedIn))),
    steps.el, msg,
    h('div', { class: 'seg-wrap' }, h('div', { class: 'seg-lb', text: t('modeLb') }), seg),
    h('div', { style: 'display:flex;gap:.7rem;margin-top:1rem;flex-wrap:wrap' },
      saveBtn, h('button', { class: 'btn btn-ghost', onclick: () => go('#/apps') }, t('cancel'))));
}
function biName0(v, l) { return v ? (v[l] || '') : ''; }
function lines(s) { return s.split('\n').map((x) => x.trim()).filter(Boolean); }
