import fs from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';

const base = 'https://www.steamgriddb.com/api/v2/';
const endpoints = { hero: 'heroes', logo: 'logos', grid: 'grids', icon: 'icons' };
const normal = (name) =>
  String(name)
    .replace(/[™®©]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const digest = (value) => createHash('sha256').update(value).digest('hex');
const validId = (n) => Number.isSafeInteger(n) && n > 0;
const cdn = (url) => typeof url === 'string' && /^https:\/\/cdn\d*\.steamgriddb\.com\/[^\s\\]+$/i.test(url);
const safe = (row) => !row.nsfw && !row.humor && !row.epilepsy && cdn(row.url);
const size = 12;
async function request(route, key) {
  const res = await fetch(base + route, {
    headers: { Authorization: 'Bearer ' + key },
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw Object.assign(Error('SteamGridDB ' + res.status), { status: res.status });
  return res.json();
}
export async function verifyKey(key) {
  return Array.isArray((await request('search/autocomplete/Portal', key)).data);
}
export function imageType(bytes) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (bytes.length > 21 && bytes.readUInt32LE(0) === 65536 && bytes.readUInt16LE(4) > 0)
    return 'image/vnd.microsoft.icon';
  return null;
}
async function download(url) {
  if (!cdn(url)) throw Error('CDN');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(18000) });
  const max = 24 * 1024 * 1024;
  if (!response.ok || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel();
    throw Error('Image');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > max) throw Error('Size');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (!imageType(bytes)) throw Error('Format');
  return bytes;
}
async function save(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID();
  try {
    await fs.writeFile(tmp, value);
    await fs.rename(tmp, file);
  } catch (e) {
    await fs.unlink(tmp).catch(() => {});
    throw e;
  }
}
function platform({ platform, platformId }) {
  if (!['steam', 'egs', 'origin', 'bnet', 'uplay', 'flashpoint', 'eshop'].includes(platform)) return '';
  if (!/^[\w-][\w.:-]{0,149}$/.test(platformId || '')) return '';
  if (platform === 'steam' && !/^[1-9]\d{0,9}$/.test(platformId)) return '';
  return platform + '/' + encodeURIComponent(platformId);
}
function limiter(max) {
  const queue = [];
  let active = 0;
  return async (task) => {
    if (active >= max) await new Promise((resolve) => queue.push(resolve));
    else active++;
    try {
      return await task();
    } finally {
      if (queue.length) queue.shift()();
      else active--;
    }
  };
}
export function createGridArt(dir) {
  const tasks = new Map(),
    assets = new Map(),
    matches = new Map(),
    misses = new Map();
  const automatic = limiter(2),
    media = limiter(4);
  const indexFile = path.join(dir, 'selections.json');
  let pause = 0,
    serial = Promise.resolve(),
    reading;
  const index = () =>
    (reading ??= fs
      .readFile(indexFile, 'utf8')
      .then((json) => new Map(Object.entries(JSON.parse(json))))
      .catch((e) => {
        reading = null;
        if (e.code === 'ENOENT') return (reading = Promise.resolve(new Map()));
        throw e;
      }));
  const selectedFile = (hash) => path.join(dir, 'selected-' + hash);
  function once(id, task) {
    if (!tasks.has(id))
      tasks.set(
        id,
        task().finally(() => tasks.delete(id))
      );
    return tasks.get(id);
  }
  function query(route, key) {
    if (!key) throw Object.assign(Error('Key'), { status: 401 });
    return once('api:' + digest(key) + route, async () => {
      if (Date.now() < pause) throw Object.assign(Error('Pause'), { status: 429 });
      try {
        return await request(route, key);
      } catch (e) {
        if (e.status === 404) return { data: [] };
        if (e.status === 429) pause = Date.now() + 60000;
        throw e;
      }
    });
  }
  // Briefly retain the last previews so Apply writes the bytes the user actually saw.
  const previews = new Map();
  let totalBytes = 0;
  function forget(url) {
    const previous = previews.get(url);
    if (!previous) return;
    clearTimeout(previous.expiry);
    totalBytes -= previous.bytes.length;
    previews.delete(url);
  }
  const getBytes = (url) => previews.get(url)?.bytes || once('cdn:' + url, () => media(() => download(url)));
  async function preview(url) {
    const bytes = await getBytes(url);
    forget(url);
    totalBytes += bytes.length;
    const expiry = setTimeout(() => forget(url), 60000);
    expiry.unref?.();
    previews.set(url, { bytes, expiry });
    while (totalBytes > 24 * 1024 * 1024 || previews.size > 6) forget(previews.keys().next().value);
    return bytes;
  }
  const titles = new Map();
  function remember(row) {
    if (validId(row?.id) && row.name) {
      titles.set(row.id, String(row.name).slice(0, 200));
      if (titles.size > 512) titles.delete(titles.keys().next().value);
    }
    return row;
  }
  async function search(term, key) {
    const name = String(term || '')
      .trim()
      .slice(0, 160);
    if (!normal(name)) return [];
    const { data } = await query('search/autocomplete/' + encodeURIComponent(name), key);
    return data
      .filter((r) => validId(r.id) && r.name)
      .slice(0, 16)
      .map((r) => remember({ id: r.id, name: r.name }));
  }
  async function identify(name, key, opts) {
    if (validId(opts.id)) return { id: opts.id, via: 'manual', name: titles.get(opts.id) };
    const source = platform(opts),
      tag = source || name;
    if (matches.get(tag)?.until > Date.now()) return matches.get(tag).match;
    const match = await once('lookup:' + tag, async () => {
      if (source) {
        const { data } = await query('games/' + source, key);
        if (validId(data?.id)) return remember({ id: data.id, name: data.name, via: opts.platform });
      }
      const exact = (await search(name, key)).filter((r) => normal(r.name) === normal(name));
      return exact.length === 1 ? { ...exact[0], via: 'title' } : null;
    });
    matches.set(tag, { match, until: Date.now() + (match ? 3600000 : 60000) });
    return match;
  }
  async function list(id, kind, type, page, key, auto = false) {
    const params = new URLSearchParams({
      types: type,
      nsfw: 'false',
      humor: 'false',
      epilepsy: 'false',
      limit: String(size),
      page: String(page)
    });
    if (kind === 'grid') params.set('dimensions', auto ? '600x900' : '600x900,660x930,342x482');
    return query(endpoints[kind] + '/game/' + id + '?' + params, key);
  }
  // Only short-lived references reach the renderer. URLs originate in API responses.
  async function gallery(owner, name, kind, key, opts = {}) {
    if (!Object.hasOwn(endpoints, kind)) throw Error('Kind');
    const page = Number(opts.page || 0),
      type = opts.type === 'animated' ? 'animated' : 'static';
    if (!Number.isSafeInteger(page) || page < 0 || page > 9999) throw Error('Page');
    const match = await identify(name, key, opts);
    if (!match) return { items: [], match: null };
    const { data, total } = await list(match.id, kind, type, page, key);
    const items = data.filter(safe).map((row) => {
      const ref = digest(JSON.stringify([owner, kind, match.id, row.url]));
      const item = {
        ref,
        by: String(row.author?.name || '').slice(0, 80),
        dimensions: validId(row.width) && validId(row.height) ? row.width + ' × ' + row.height : '',
        animated: type === 'animated',
        title: match.name,
        id: match.id
      };
      assets.delete(ref);
      assets.set(ref, { item, owner, kind, url: row.url, thumb: cdn(row.thumb) ? row.thumb : row.url });
      if (assets.size > 512) assets.delete(assets.keys().next().value);
      return item;
    });
    return { match, items, more: Number.isFinite(total) ? total > (page + 1) * size : data.length === size };
  }
  async function asset(ref, thumb) {
    const entry = assets.get(ref);
    if (!entry) return null;
    if (thumb && entry.thumb !== entry.url)
      try {
        return await getBytes(entry.thumb);
      } catch {
        /* missing thumbnail */
      }
    return thumb ? getBytes(entry.url) : preview(entry.url);
  }
  async function selected(hash) {
    if (!/^[0-9a-f]{64}$/.test(hash)) return null;
    return fs.readFile(selectedFile(hash)).catch(() => null);
  }
  async function choose(owner, kind, ref) {
    const entry = assets.get(ref);
    if (!Object.hasOwn(endpoints, kind) || (ref !== null && (!entry || entry.owner !== owner || entry.kind !== kind)))
      throw Error('Selection');
    const bytes = entry && (await getBytes(entry.url));
    const update = serial.then(async () => {
      const rows = await index(),
        row = { ...rows.get(owner) },
        old = row[kind]?.hash;
      if (entry) {
        const hash = digest(bytes);
        await save(selectedFile(hash), bytes);
        row[kind] = { ...entry.item, hash };
        row.match = entry.item.id;
      } else {
        const previous = row[kind];
        delete row[kind];
        if (previous?.id === row.match && !Object.values(row).some((v) => v.id === row.match))
          row.match = Object.values(row).find((v) => v.id)?.id;
      }
      const next = new Map(rows);
      if (Object.keys(endpoints).some((k) => row[k])) next.set(owner, row);
      else next.delete(owner);
      await save(indexFile, JSON.stringify(Object.fromEntries(next)));
      reading = Promise.resolve(next);
      if (/^[0-9a-f]{64}$/.test(old) && ![...next.values()].some((r) => Object.values(r).some((v) => v.hash === old)))
        await fs.unlink(selectedFile(old)).catch(() => {});
      return next.get(owner) || {};
    });
    serial = update.catch(() => {});
    return update;
  }
  function image(name, kind, key, opts = {}) {
    if (!key || !Object.hasOwn(endpoints, kind) || !normal(name)) return null;
    const source = validId(opts.id) ? 'id/' + opts.id : platform(opts);
    const file = path.join(dir, digest(source ? JSON.stringify([name, source]) : name) + '-' + kind);
    const legacy = () => (source ? fs.readFile(path.join(dir, digest(name) + '-' + kind)).catch(() => null) : null);
    if (misses.get(file) > Date.now()) return legacy();
    return once(file, async () => {
      const previous = await fs.readFile(file).catch(() => null);
      if (previous?.length) return previous;
      return automatic(async () => {
        try {
          const match = await identify(name, key, opts);
          const item = match && (await list(match.id, kind, 'static', 0, key, true)).data.find(safe);
          if (item) {
            const bytes = await getBytes(item.url);
            await save(file, bytes);
            return bytes;
          }
          misses.set(file, Date.now() + 3600000);
        } catch {
          misses.set(file, Date.now() + 60000);
        }
        return legacy();
      });
    });
  }
  return Object.assign(image, { search, gallery, asset, selected, index, choose });
}
