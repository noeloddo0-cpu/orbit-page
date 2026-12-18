import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { globalUnlockRates, orbitTrophyRanks, getSteamAchievements } from './steam-achievements.mjs';

const pending = new Map();
const steamAliases = new Map([['portal 1','Portal'],['skyrim','The Elder Scrolls V: Skyrim'],['god of war (2018)','God of War'],['resident evil 9','Resident Evil Requiem']]);
const normalize = text => text.normalize('NFKD').replace(/\p{M}|[®™©]/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function request(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error('Steam indisponible');
  return response;
}

export function parseCatalogue(html, id) {
  const script = html.match(/<script\b[^>]*\bid="valve-ssr-data"[^>]*>([\s\S]*?)<\/script>/i);
  if (!script) throw Error('Format du catalogue inconnu');
  const page = JSON.parse(script[1]);
  const queries = JSON.parse(page.renderContext.queryData).queries;
  const data = queries.map(q => q.state?.data).find(d => String(d?.appid) === String(id) && Array.isArray(d.groups));
  if (!data) return [];
  const items = new Map();
  for (const group of data.groups) {
    if (group.archived || group.developeronly || group.ispublic === false) continue;
    for (const item of group.achievements || []) {
      if (item.archived || !item.api_name || !item.name) continue;
      items.set(item.api_name, { name: item.api_name, title: item.name, description: item.description || '', hidden: !!item.hidden });
    }
  }
  return [...items.values()];
}

export function trophyCatalogue(dataDir, title, knownId) {
  const key = createHash('sha256').update(JSON.stringify([title, String(knownId || '')])).digest('hex');
  if (pending.has(key)) return pending.get(key);
  async function load() {
    const dir = path.join(dataDir, 'trophy-catalogues');
    const file = path.join(dir, key + '.json');
    let cached;
    try { cached = JSON.parse(await readFile(file, 'utf8')); } catch {}
    let id = String(knownId || cached?.appId || '');
    if (id && !/^\d{1,10}$/.test(id)) throw Error('Identifiant invalide');
    if (id) {
      const local = getSteamAchievements(id);
      if (local.ok && local.total) return { appId:id, synced:local.synced, achievements:local.achievements };
    }
    if (cached?.saved > Date.now() - 7 * 86400000) return cached;
    try {
      if (!id) {
        const search = new URL('https://store.steampowered.com/api/storesearch/');
        const searchTitle = steamAliases.get(title.toLowerCase()) || title;
        search.search = new URLSearchParams({ term: searchTitle, l: 'french', cc: 'FR' });
        const { items } = await (await request(search)).json();
        const matches = items.filter(item => normalize(item.name) === normalize(searchTitle));
        if (matches.length !== 1 || !/^\d{1,10}$/.test(String(matches[0].id))) return { achievements: [] };
        id = String(matches[0].id);
      }
      const achievements = parseCatalogue(await (await request('https://steamcommunity.com/achievements/' + id + '?l=french')).text(), id);
      if (!achievements.length) return cached || { achievements: [] };
      const ranked = orbitTrophyRanks({ achievements }, await globalUnlockRates(id));
      const result = { appId: id, achievements: ranked.achievements, saved: Date.now() };
      await mkdir(dir, { recursive: true });
      const tmp = file + '.' + randomUUID() + '.tmp';
      await writeFile(tmp, JSON.stringify(result));
      await rename(tmp, file);
      return result;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  }
  const task = load().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
