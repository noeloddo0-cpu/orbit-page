import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export function desktopArtUrl(game, kind, mtimeMs) {
  return '/api/desktop-art?' + new URLSearchParams({
    gameId: game.id || '', name: game.name || game.n, kind, image: '1', v: String(mtimeMs)
  });
}

// List only existing overrides. Never read or transmit the image bytes in the index.
export async function desktopArtIndex(dir, games, storageKey = game => game.id) {
  const files = await readdir(dir, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  if (!files.length) return [];
  const owners = new Map();
  for (const game of games) {
    const key = storageKey(game);
    if (key) owners.set(createHash('sha256').update(String(key)).digest('hex'), game);
  }
  const rows = new Map();
  for (const file of files) {
    const match = /^([a-f0-9]{64})-(background|logo)\.webp$/.exec(file.name);
    const game = match && owners.get(match[1]);
    if (!game || !file.isFile()) continue;
    const info = await stat(join(dir, file.name)).catch(() => null);
    if (!info) continue;
    const row = rows.get(match[1]) || { id: game.id, name: game.n || game.name };
    row[match[2]] = desktopArtUrl(game, match[2], info.mtimeMs);
    rows.set(match[1], row);
  }
  return [...rows.values()];
}

// Steam keeps each artwork type in its own content-addressed folder on recent clients.
// Only inspect the requested title, never walk the library during a hover.
export async function desktopArtCandidates(cache, id, name) {
  if (!/^\d{1,10}$/.test(id) || !['library_hero.jpg', 'logo.png'].includes(name)) return [];
  const dir = join(cache, id);
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const folders = entries.filter(e => e.isDirectory() && /^[a-f0-9]{40}$/i.test(e.name));
  return [join(dir, name), join(cache, id + '_' + name), ...folders.map(e => join(dir, e.name, name))];
}
const normalize = (text) =>
  String(text || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const clean = (value) =>
  String(value || '')
    .replace(/<br\s*\/?\s*>|<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
const cdn = (value) => {
  try {
    const u = new URL(value);
    if (u.protocol === 'https:' && /(?:^|\.)(steamstatic\.com|steamcontent\.com)$/.test(u.hostname)) return u.href;
  } catch {}
  return '';
};

export function createCatalogue(getJson, directory, supplement) {
  const cache = new Map(),
    pending = new Map();
  async function lookup(name, verifiedId) {
    let id = String(verifiedId || '');
    if (!/^\d{1,10}$/.test(id)) {
      const result = await getJson(
        'https://store.steampowered.com/api/storesearch/?' + new URLSearchParams({ term: name, l: 'french', cc: 'fr' })
      );
      id = String(result.items?.find((item) => normalize(item.name) === normalize(name))?.id || '');
    }
    if (!/^\d{1,10}$/.test(id)) return null;
    const query = {
      ids: [{ appid: Number(id) }],
      context: { language: 'french', country_code: 'FR' },
      data_request: { include_reviews: true, include_assets: true, include_basic_info: true, include_trailers: true }
    };
    const [page, store, extra] = await Promise.all([
      getJson(
        'https://store.steampowered.com/api/appdetails/?' + new URLSearchParams({ appids: id, l: 'french', cc: 'fr' })
      ),
      getJson(
        'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?' +
          new URLSearchParams({ input_json: JSON.stringify(query) })
      )
        .then((v) => v.response?.store_items?.[0])
        .catch(() => null),
      supplement ? supplement(id).catch(() => null) : null
    ]);
    const d = page[id]?.data;
    if (!page[id]?.success || !d || (!verifiedId && normalize(d.name) !== normalize(name))) return null;
    const votes = store?.reviews?.summary_filtered,
      assets = store?.assets;
    const art = (key) =>
      assets?.[key] && assets.asset_url_format
        ? cdn(
            'https://shared.akamai.steamstatic.com/store_item_assets/' +
              assets.asset_url_format.replace('${FILENAME}', assets[key])
          )
        : '';
    const trailers = (store?.trailers?.highlights || []).concat(store?.trailers?.other_trailers || []);
    const movie = trailers.find((t) => t.microtrailer?.length);
    const clip = movie?.microtrailer.find((m) => m.type === 'video/mp4') || movie?.microtrailer[0];
    return {
      id,
      sourceUrl: 'https://store.steampowered.com/app/' + id + '/',
      title: d.name,
      cover: art('library_capsule'),
      background: art('library_hero'),
      supplement: extra,
      clip: clip
        ? cdn(
            'https://video.akamai.steamstatic.com/store_trailers/' +
              movie.trailer_url_format.replace('${FILENAME}', clip.filename)
          )
        : '',
      synopsis: clean(d.short_description),
      description: clean(d.about_the_game).slice(0, 8000),
      developers: d.developers || [],
      publishers: d.publishers || [],
      release: d.release_date?.date,
      genres: (d.genres || []).map((g) => g.description),
      platforms: Object.keys(d.platforms || {}).filter((key) => d.platforms[key]),
      franchises: (store?.basic_info?.franchises || d.franchises || [])
        .map((f) => (typeof f === 'string' ? f : f.name))
        .filter(Boolean),
      press: d.metacritic?.score,
      reviews: votes?.review_count > 0 ? { count: votes.review_count, percent: votes.percent_positive } : null,
      minimum: clean(d.pc_requirements?.minimum),
      recommended: clean(d.pc_requirements?.recommended),
      screenshots: (d.screenshots || [])
        .slice(0, 12)
        .map((s) => ({ thumb: cdn(s.path_thumbnail), full: cdn(s.path_full) }))
        .filter((s) => s.thumb && s.full),
      trailers: (d.movies || [])
        .map((m) => ({ name: m.name || 'Bande-annonce', url: cdn(m.mp4?.max || m.webm?.max) }))
        .filter((m) => m.url),
      hasTrailer: Boolean(d.movies?.length)
    };
  }
  return async (name, id) => {
    const key = JSON.stringify([name, id]),
      old = cache.get(key);
    if (old && Date.now() < old.until) return old.value;
    if (pending.has(key)) return pending.get(key);
    const file = directory && join(directory, createHash('sha256').update(key).digest('hex') + '.json');
    const task = (async () => {
      let saved = old;
      if (file && !saved) {
        try {
          saved = JSON.parse(await readFile(file, 'utf8'));
        } catch {}
      }
      if (saved && Date.now() < saved.until) {
        cache.set(key, saved);
        return saved.value;
      }
      let value;
      try {
        value = await lookup(name, id);
      } catch (error) {
        if (saved?.value) return saved.value;
        throw error;
      }
      if (cache.size >= 400) cache.delete(cache.keys().next().value);
      cache.set(key, { value, until: Date.now() + (value ? 86400000 : 600000) });
      if (file && value) {
        try {
          await mkdir(directory, { recursive: true });
          const temp = file + '.' + randomUUID() + '.tmp';
          await writeFile(temp, JSON.stringify(cache.get(key)));
          await rename(temp, file);
        } catch {}
      }
      return value;
    })()
      .catch((error) => {
        if (old) return old.value;
        throw error;
      })
      .finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}

export async function gameDuration(id, env = process.env, transport = fetch) {
  if (!env.IGDB_CLIENT_ID || !env.IGDB_ACCESS_TOKEN || !/^\d+$/.test(id)) return null;
  const query = async (route, body) => {
    const r = await transport('https://api.igdb.com/v4/' + route, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(4500),
      headers: {
        'Client-ID': env.IGDB_CLIENT_ID,
        Authorization: 'Bearer ' + env.IGDB_ACCESS_TOKEN,
        Accept: 'application/json'
      }
    });
    if (!r.ok) throw Error('IGDB indisponible');
    return r.json();
  };
  const [match] = await query(
    'external_games',
    'fields game; where external_game_source = 1 & uid = "' + id + '"; limit 1;'
  );
  if (!Number.isSafeInteger(match?.game)) return null;
  const [entry] = await query(
    'game_time_to_beats',
    'fields hastily,normally,completely,count; where game_id = ' + match.game + '; limit 1;'
  );
  return entry?.count > 0 ? entry : null;
}
export function createGenreIndex(directory) {
  const values = new Map();
  const file = join(directory, 'genres.json');
  let load,
    writes = Promise.resolve();
  return {
    async read() {
      load ??= readFile(file, 'utf8')
        .then((json) => {
          for (const [name, value] of JSON.parse(json)) {
            if (typeof name === 'string' && Array.isArray(value?.genres) && Array.isArray(value?.franchises))
              values.set(name, value);
          }
        })
        .catch(() => {});
      await load;
      return values;
    },
    async update(name, info) {
      await this.read();
      const value = { genres: info.genres || [], franchises: info.franchises || [] };
      if (JSON.stringify(values.get(name)) === JSON.stringify(value)) return;
      values.set(name, value);
      writes = writes
        .then(async () => {
          await mkdir(directory, { recursive: true });
          const tmp = file + '.' + randomUUID() + '.tmp';
          await writeFile(tmp, JSON.stringify([...values]));
          await rename(tmp, file);
        })
        .catch(() => {});
      await writes;
    }
  };
}
