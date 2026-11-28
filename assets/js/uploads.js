/* Uploaders: ImgBB for images, GitHub for APK files. Keys come from localStorage settings. */

async function net(url, opts) {
  try { return await fetch(url, opts); }
  catch (e) { throw new Error('network: ' + (e && e.message ? e.message : e) + ' (check internet, CORS or the URL)'); }
}

export async function imgbbUpload(key, blob, name) {
  const fd = new FormData();
  fd.append('key', key);
  fd.append('image', blob, name || 'image.png');
  const r = await net('https://api.imgbb.com/1/upload', { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) throw new Error('imgbb ' + r.status + ': ' + (j && j.error && j.error.message ? j.error.message : 'upload failed'));
  return j.data.url; /* direct i.ibb.co URL */
}

function ghHeaders(token) {
  return { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}
async function gh(token, method, url, body) {
  const r = await net(url, {
    method,
    headers: { ...ghHeaders(token), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const hint = { 401: 'token invalid or expired', 403: 'token lacks permission or rate limited', 404: 'repo or path not found', 413: 'file too large', 422: (j.message || 'rejected') }[r.status] || j.message || '';
    const e = new Error('github ' + r.status + ': ' + hint); e.status = r.status; throw e;
  }
  return j;
}

export async function ghTest(token) {
  const j = await gh(token, 'GET', 'https://api.github.com/user');
  return j.login;
}

async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/* Upload an APK into the repo and return its raw download URL.
   Uses api.github.com only: uploads.github.com (release assets) blocks browsers with CORS,
   which is what produced "Failed to fetch" before. Files up to 25MB go through the Contents
   API; larger ones through the Git Data API (blob -> tree -> commit). GitHub hard limit: 100MB. */
export async function githubUploadApk(keys, appId, version, file, appName) {
  const { ghToken, ghOwner, ghRepo } = keys;
  if (!ghToken || !ghOwner || !ghRepo) throw new Error('github keys missing: open Settings and save the token, owner and repo');
  if (file.size > 100 * 1024 * 1024) throw new Error('APK is over the GitHub 100MB file limit; upload it to a release manually');
  const base = `https://api.github.com/repos/${ghOwner}/${ghRepo}`;
  const assetName = `${appId}-${version || 'latest'}.apk`;
  const path = 'apks/' + assetName;
  const rawUrl = `https://raw.githubusercontent.com/${ghOwner}/${ghRepo}/main/${path}`;
  const pageUrl = `https://github.com/${ghOwner}/${ghRepo}/blob/main/${path}`;
  const b64 = await blobToBase64(file);

  if (file.size <= 25 * 1024 * 1024) {
    let sha;
    try { const cur = await gh(ghToken, 'GET', `${base}/contents/${path}`); sha = cur && cur.sha; }
    catch (e) { if (e.status !== 404) throw e; }
    const j = await gh(ghToken, 'PUT', `${base}/contents/${path}`, {
      message: 'APK: ' + assetName, content: b64, ...(sha ? { sha } : {}),
    });
    return { url: (j.content && j.content.download_url) || rawUrl, assetName, releaseUrl: pageUrl };
  }

  const blob = await gh(ghToken, 'POST', `${base}/git/blobs`, { content: b64, encoding: 'base64' });
  const ref = await gh(ghToken, 'GET', `${base}/git/ref/heads/main`);
  const baseCommit = await gh(ghToken, 'GET', `${base}/git/commits/${ref.object.sha}`);
  const tree = await gh(ghToken, 'POST', `${base}/git/trees`, {
    base_tree: baseCommit.tree.sha,
    tree: [{ path, mode: '100644', type: 'blob', sha: blob.sha }],
  });
  const commit = await gh(ghToken, 'POST', `${base}/git/commits`, {
    message: 'APK: ' + assetName, tree: tree.sha, parents: [ref.object.sha],
  });
  await gh(ghToken, 'PATCH', `${base}/git/refs/heads/main`, { sha: commit.sha });
  return { url: rawUrl, assetName, releaseUrl: pageUrl };
}
