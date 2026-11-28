/* Uploaders: ImgBB for images, GitHub Releases for APK files. Keys come from localStorage settings. */

export async function imgbbUpload(key, blob, name) {
  const fd = new FormData();
  fd.append('key', key);
  fd.append('image', blob, name || 'image.png');
  const r = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) throw new Error('imgbb: ' + (j && j.error && j.error.message ? j.error.message : r.status));
  return j.data.url; /* direct i.ibb.co URL */
}

function ghHeaders(token) {
  return { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}
async function gh(token, method, url, body) {
  const r = await fetch(url, {
    method,
    headers: { ...ghHeaders(token), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('github ' + r.status + ': ' + (j.message || '')); e.status = r.status; throw e; }
  return j;
}

export async function ghTest(token) {
  const j = await gh(token, 'GET', 'https://api.github.com/user');
  return j.login;
}

/* Upload an APK to a per-app release and return the direct download URL. */
export async function githubUploadApk(keys, appId, version, file, appName) {
  const { ghToken, ghOwner, ghRepo } = keys;
  if (!ghToken || !ghOwner || !ghRepo) throw new Error('github keys missing');
  const base = `https://api.github.com/repos/${ghOwner}/${ghRepo}`;
  const tag = 'app-' + appId;
  let rel;
  try { rel = await gh(ghToken, 'GET', `${base}/releases/tags/${tag}`); }
  catch (e) {
    if (e.status !== 404) throw e;
    rel = await gh(ghToken, 'POST', `${base}/releases`, {
      tag_name: tag, name: (appName || appId), body: 'APK releases for ' + (appName || appId), draft: false, prerelease: false,
    });
  }
  const assetName = `${appId}-${version || 'latest'}.apk`;
  const existing = (rel.assets || []).find((a) => a.name === assetName);
  if (existing) await gh(ghToken, 'DELETE', `${base}/releases/assets/${existing.id}`);
  const up = await fetch(`https://uploads.github.com/repos/${ghOwner}/${ghRepo}/releases/${rel.id}/assets?name=${encodeURIComponent(assetName)}&label=${encodeURIComponent(assetName)}`, {
    method: 'POST',
    headers: { ...ghHeaders(ghToken), 'Content-Type': 'application/vnd.android.package-archive' },
    body: file,
  });
  const j = await up.json().catch(() => ({}));
  if (!up.ok) throw new Error('github upload ' + up.status + ': ' + (j.message || ''));
  return { url: j.browser_download_url, assetName, releaseUrl: rel.html_url };
}
