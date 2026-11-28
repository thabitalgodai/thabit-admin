/* APK inspector: reads package, version, minSdk, app label and launcher icon
   directly from the .apk file in the browser. No server involved.
   Works with a minimal ZIP reader + Android binary XML (AXML) + resources.arsc. */

/* ---------- minimal ZIP reader ---------- */
async function openZip(buf) {
  const b = new Uint8Array(buf);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not-a-zip');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const entries = new Map();
  const dec = new TextDecoder();
  for (let i = 0; i < count && off + 46 <= b.length; i++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const csize = dv.getUint32(off + 20, true);
    const nlen = dv.getUint16(off + 28, true);
    const elen = dv.getUint16(off + 30, true);
    const clen = dv.getUint16(off + 32, true);
    const lho = dv.getUint32(off + 42, true);
    const name = dec.decode(b.subarray(off + 46, off + 46 + nlen));
    entries.set(name, { method, csize, lho });
    off += 46 + nlen + elen + clen;
  }
  async function inflate(raw, method) {
    if (method === 0) return raw;
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([raw]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function get(name) {
    const e = entries.get(name);
    if (!e) return null;
    const nl = dv.getUint16(e.lho + 26, true), el = dv.getUint16(e.lho + 28, true);
    const start = e.lho + 30 + nl + el;
    const raw = b.subarray(start, start + e.csize);
    return inflate(raw, e.method);
  }
  function list(re) {
    const out = [];
    for (const n of entries.keys()) if (re.test(n)) out.push(n);
    return out;
  }
  return { get, list };
}

/* ---------- string pool (shared by AXML and ARSC) ---------- */
function readStringPool(u, off) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const headerSize = dv.getUint16(off + 2, true);
  const chunkSize = dv.getUint32(off + 4, true);
  const stringCount = dv.getUint32(off + 8, true);
  const flags = dv.getUint32(off + 16, true);
  const stringsStart = dv.getUint32(off + 20, true);
  const isUtf8 = (flags & 0x100) !== 0;
  const base = off + headerSize;
  const sbase = off + stringsStart;
  const offsets = [];
  for (let i = 0; i < stringCount; i++) offsets.push(dv.getUint32(base + i * 4, true));
  const dec = new TextDecoder('utf-8');
  const strings = [];
  for (let i = 0; i < stringCount; i++) {
    const p = sbase + offsets[i];
    try {
      if (isUtf8) {
        let q = p;
        if (u[q] & 0x80) q += 2; else q += 1; /* utf-16 length, skipped */
        let blen, bstart;
        if (u[q] & 0x80) { blen = ((u[q] & 0x7f) << 8) | u[q + 1]; bstart = q + 2; }
        else { blen = u[q]; bstart = q + 1; }
        strings.push(dec.decode(u.subarray(bstart, bstart + blen)));
      } else {
        let q = p;
        let len = dv.getUint16(q, true); q += 2;
        if (len & 0x8000) { len = ((len & 0x7fff) << 16) | dv.getUint16(q, true); q += 2; }
        let s = '';
        for (let k = 0; k < len; k++) s += String.fromCharCode(dv.getUint16(q + k * 2, true));
        strings.push(s);
      }
    } catch (e) { strings.push(''); }
  }
  return { strings, end: off + chunkSize };
}

/* ---------- binary XML (manifest and adaptive-icon xml) ---------- */
function parseAXMLEvents(u, onTag) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let off = 8;
  let pool = null;
  while (off + 8 <= u.length) {
    const type = dv.getUint16(off, true);
    const headerSize = dv.getUint16(off + 2, true);
    const size = dv.getUint32(off + 4, true);
    if (size <= 0) break;
    if (type === 0x0001) { pool = readStringPool(u, off).strings; }
    else if (type === 0x0102 && pool) { /* START_TAG */
      const tag = pool[dv.getUint32(off + 20, true)];
      const attrStart = dv.getUint16(off + 24, true);
      const attrSize = dv.getUint16(off + 26, true);
      const attrCount = dv.getUint16(off + 28, true);
      const attrs = {};
      for (let i = 0; i < attrCount; i++) {
        const a = off + headerSize + attrStart + i * attrSize;
        const aName = pool[dv.getUint32(a + 4, true)];
        const rawIdx = dv.getUint32(a + 8, true);
        const dataType = u[a + 15];
        const data = dv.getUint32(a + 16, true);
        let val;
        if (dataType === 0x01) val = { res: data };
        else if (rawIdx !== 0xffffffff && pool[rawIdx] !== undefined && pool[rawIdx] !== '') val = pool[rawIdx];
        else if (dataType === 0x03) val = pool[data];
        else if (dataType === 0x10 || dataType === 0x11) val = data;
        else if (dataType === 0x12) val = data !== 0;
        else val = data;
        attrs[aName] = val;
      }
      onTag(tag, attrs);
    }
    off += size;
  }
}
function parseManifest(u) {
  const out = { manifest: {}, usesSdk: {}, application: {} };
  parseAXMLEvents(u, (tag, attrs) => {
    if (tag === 'manifest') out.manifest = attrs;
    else if (tag === 'uses-sdk' && !Object.keys(out.usesSdk).length) out.usesSdk = attrs;
    else if (tag === 'application') out.application = attrs;
  });
  return out;
}
function findAdaptiveDrawable(u) {
  let fg = null, any = null;
  parseAXMLEvents(u, (tag, attrs) => {
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v && typeof v === 'object' && v.res) {
        if (tag === 'foreground' && !fg) fg = v.res;
        if (!any) any = v.res;
      }
    }
  });
  return fg || any;
}

/* ---------- resources.arsc ---------- */
function parseARSC(u) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let off = 12; /* table header (8) + package count (4) */
  const global = readStringPool(u, off);
  const gstrings = global.strings;
  off = global.end;
  const packages = [];
  while (off + 8 <= u.length) {
    const type = dv.getUint16(off, true);
    const size = dv.getUint32(off + 4, true);
    if (size <= 0) break;
    if (type === 0x0200) packages.push(parsePackage(u, off, size, gstrings));
    off += size;
  }
  return packages;
}
function parsePackage(u, off, size, gstrings) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const id = dv.getUint32(off + 8, true);
  const typeStringsOff = dv.getUint32(off + 12 + 256, true);
  const keyStringsOff = dv.getUint32(off + 12 + 256 + 8, true);
  let typePool = [];
  if (dv.getUint16(off + typeStringsOff, true) === 0x0001) typePool = readStringPool(u, off + typeStringsOff).strings;
  const keyRes = readStringPool(u, off + keyStringsOff);
  const keyPool = keyRes.strings;
  const entries = new Map();
  let scan = keyRes.end;
  while (scan + 8 <= off + size) {
    const ctype = dv.getUint16(scan, true);
    const csize = dv.getUint32(scan + 4, true);
    if (csize <= 0) break;
    if (ctype === 0x0201) { /* TABLE_TYPE */
      const typeId = u[scan + 8];
      const entryCount = dv.getUint32(scan + 12, true);
      const entriesStart = dv.getUint32(scan + 16, true);
      const configSize = dv.getUint32(scan + 20, true);
      const offsetsStart = scan + 20 + configSize;
      for (let e = 0; e < entryCount; e++) {
        const eoff = dv.getUint32(offsetsStart + e * 4, true);
        if (eoff === 0xffffffff) continue;
        const ep = scan + entriesStart + eoff;
        const eflags = dv.getUint16(ep + 2, true);
        const keyIdx = dv.getUint32(ep + 4, true);
        const resId = ((id & 0xff) << 24) | ((typeId & 0xff) << 16) | e;
        let val;
        if (eflags & 0x0001) val = { complex: true };
        else val = { dataType: u[ep + 11], data: dv.getUint32(ep + 12, true) };
        if (!entries.has(resId)) entries.set(resId, []);
        entries.get(resId).push({ typeId, key: keyPool[keyIdx], typeName: typePool[typeId - 1], val });
      }
    }
    scan += csize;
  }
  return { id, entries, gstrings };
}
function resolveAll(packages, resId) {
  const pkgId = (resId >>> 24) & 0xff;
  const out = [];
  for (const p of packages) {
    if ((p.id & 0xff) !== pkgId) continue;
    const list = p.entries.get(resId);
    if (!list) continue;
    for (const e of list) {
      if (e.val && !e.val.complex && e.val.dataType === 0x03) out.push({ typeName: e.typeName, key: e.key, str: p.gstrings[e.val.data] });
      else if (e.val && !e.val.complex && e.val.dataType === 0x01) out.push({ typeName: e.typeName, key: e.key, ref: e.val.data });
    }
  }
  return out;
}
function resolveStr(packages, resId, depth) {
  if (depth > 3) return null;
  for (const c of resolveAll(packages, resId)) {
    if (c.str) return c.str;
    if (c.ref) { const r = resolveStr(packages, c.ref, depth + 1); if (r) return r; }
  }
  return null;
}
const DENSITY = ['xxxhdpi','xxhdpi','xhdpi','hdpi','mdpi','ldpi'];
function bestIcon(cands) {
  let best = null, bestScore = -1;
  for (const c of cands) {
    if (!c.str || !/\.(png|webp|jpe?g)$/i.test(c.str)) continue;
    let score = 0;
    for (let i = 0; i < DENSITY.length; i++) if (c.str.includes(DENSITY[i])) { score = DENSITY.length - i; break; }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}
function resolveRes(packages, resId) {
  const pkgId = (resId >>> 24) & 0xff;
  for (const p of packages) {
    if ((p.id & 0xff) !== pkgId) continue;
    const list = p.entries.get(resId);
    if (!list || !list.length) return null;
    for (const e of list) {
      if (e.val && !e.val.complex && e.val.dataType === 0x03) {
        return { typeName: e.typeName, key: e.key, str: p.gstrings[e.val.data] };
      }
    }
    return { typeName: list[0].typeName, key: list[0].key, str: null };
  }
  return null;
}

export { parseARSC as _parseARSC, resolveAll as _resolveAll, openZip as _openZip };
/* ---------- public API ---------- */
export async function inspectApk(file) {
  const buf = await file.arrayBuffer();
  const zip = await openZip(buf);
  const manU = await zip.get('AndroidManifest.xml');
  if (!manU) throw new Error('no-manifest');
  const axml = parseManifest(manU);
  const info = {
    packageName: axml.manifest.package || null,
    versionCode: toNum(axml.manifest.versionCode),
    versionName: toStr(axml.manifest.versionName),
    minSdk: toNum(axml.usesSdk.minSdkVersion),
    label: null, labelRes: null, iconRes: null,
    sizeMB: +(file.size / (1024 * 1024)).toFixed(2),
  };
  const appA = axml.application || {};
  if (typeof appA.label === 'string') info.label = appA.label;
  else if (appA.label && appA.label.res) info.labelRes = appA.label.res;
  if (appA.icon && appA.icon.res) info.iconRes = appA.icon.res;
  else if (typeof appA.icon === 'number') info.iconRes = appA.icon;

  const arscU = await zip.get('resources.arsc');
  let packages = null;
  if (arscU) { try { packages = parseARSC(arscU); } catch (e) { /* keep going */ } }

  if (packages && info.labelRes) {
    const s2 = resolveStr(packages, info.labelRes, 0);
    if (s2) info.label = s2;
  }
  info.iconBlob = null; info.iconMime = null; info.iconNote = null;
  async function pullIcon(path) {
    const data = await zip.get(path);
    if (!data) return false;
    info.iconMime = /\.webp$/i.test(path) ? 'image/webp' : (/\.jpe?g$/i.test(path) ? 'image/jpeg' : 'image/png');
    info.iconBlob = new Blob([data], { type: info.iconMime });
    return true;
  }
  if (packages && info.iconRes) {
    let cands = resolveAll(packages, info.iconRes);
    /* follow one reference hop if needed */
    if (!cands.some((c) => c.str)) {
      for (const c of cands) if (c.ref) { const more = resolveAll(packages, c.ref); if (more.length) { cands = more; break; } }
    }
    const imgCands = cands.filter((c) => c.str && /\.(png|webp|jpe?g)$/i.test(c.str));
    const withDensity = imgCands.filter((c) => DENSITY.some((d) => c.str.includes(d)));
    let r = withDensity.length ? bestIcon(cands) : null;
    if (r && r.str) {
      await pullIcon(r.str);
    } else if (imgCands.length) {
      /* no density hints: fetch every image candidate and keep the largest */
      let bestData = null, bestPath = null;
      for (const c of imgCands) {
        const d = await zip.get(c.str);
        if (d && (!bestData || d.length > bestData.length)) { bestData = d; bestPath = c.str; }
      }
      if (bestData) await pullIcon(bestPath);
    }
    if (!info.iconBlob && cands.some((c) => c.str && c.str.endsWith('.xml'))) {
      const xc = cands.find((c) => c.str && c.str.endsWith('.xml'));
      const xmlU = await zip.get(xc.str);
      let done = false;
      if (xmlU) {
        const dr = findAdaptiveDrawable(xmlU);
        if (dr) {
          const rr = bestIcon(resolveAll(packages, dr)) || resolveRes(packages, dr);
          if (rr && rr.str && /\.(png|webp|jpe?g)$/i.test(rr.str)) {
            done = await pullIcon(rr.str);
            if (done) info.iconNote = 'adaptive';
          }
        }
      }
      if (!done) info.iconNote = 'adaptive-unresolved';
    } else if (!info.iconBlob) {
      info.iconNote = 'icon-complex';
    }
  } else if (info.iconRes) {
    info.iconNote = 'icon-unresolved';
  }
  return info;
}
function toNum(v) {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && v.res) return v.res;
  const n = parseInt(v, 10);
  return isNaN(n) ? null : n;
}
function toStr(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  return null;
}
