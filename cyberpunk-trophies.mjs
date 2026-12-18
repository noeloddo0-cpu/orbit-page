import path from 'node:path';
import { readdir, readFile, stat, writeFile, rename } from 'node:fs/promises';

const goals = [
  { id: 'lovers', title: 'Les Amants', quest: 'q005', tier: 'bronze', objective: 'Terminer Le Casse.' },
  { id: 'fortune', title: 'La Roue de la Fortune', quest: 'q104', tier: 'bronze', objective: 'Terminer Life During Wartime.' },
  { id: 'hermit', title: 'L’Ermite', quest: 'q110', tier: 'bronze', objective: 'Terminer Transmission.' },
  { id: 'streetcred', title: 'Légende de l’Afterlife', tier: 'silver', objective: 'Atteindre 50 en réputation.' }
];

export function cyberpunkTrophies({ dataDir, saves, notify }) {
  const file = path.join(dataDir, 'cyberpunk-trophies.json');
  const cache = new Map();
  let history, pending, latestCred = null;
  async function scan() {
    if (!history) {
      try {
        const saved = JSON.parse(await readFile(file, 'utf8'));
        if (saved.version !== 1 || !Array.isArray(saved.ids)) throw Error('Historique Cyberpunk illisible');
        history = saved;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        history = { version: 1, baseline: false, ids: [] };
      }
    }
    let slots;
    try { slots = await readdir(saves, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    const seen = new Set(history.ids);
    let valid = false, incomplete = false, newest = -1;
    const present = new Set();
    for (const slot of slots.filter(entry => entry.isDirectory())) {
      const dir = path.join(saves, slot.name);
      try {
        const files = await readdir(dir);
        const name = files.filter(n => /^metadata\.\d+\.json$/i.test(n)).sort((a,b) => parseInt(b.split('.')[1])-parseInt(a.split('.')[1]))[0];
        if (!name) continue;
        const source = path.join(dir,name);
        present.add(source);
        const info = await stat(source);
        if (!info.isFile() || info.size > 2 * 1024 * 1024) continue;
        const sig = info.mtimeMs + ':' + info.size;
        let record = cache.get(source);
        if (!record || record.sig !== sig) {
          const raw = JSON.parse(await readFile(source,'utf8'));
          const m = raw.Data?.metadata;
          if (raw.RootType !== 'saveMetadataContainer' || typeof m?.finishedQuests !== 'string' || !Number.isFinite(m.streetCred)) continue;
          const quests = new Set(m.finishedQuests.split(/\s+/));
          record = { sig, cred: m.streetCred, ids: goals.filter(g => g.quest ? quests.has(g.quest) : m.streetCred >= 50).map(g => g.id) };
          cache.set(source,record);
        }
        valid = true;
        if (info.mtimeMs > newest) { newest = info.mtimeMs; latestCred = record.cred; }
        for (const id of record.ids) seen.add(id);
      } catch { incomplete = true; } // A save may still be writing. Retry next scan.
    }
    for (const key of cache.keys()) if (!present.has(key)) cache.delete(key);
    if (!valid || (!history.baseline && incomplete)) return;
    if (history.baseline && seen.size === history.ids.length) return;
    const fresh = history.baseline ? goals.filter(g => seen.has(g.id) && !history.ids.includes(g.id)) : [];
    const next = { version: 1, baseline: true, ids: [...seen] };
    await writeFile(file + '.tmp',JSON.stringify(next));
    await rename(file + '.tmp',file);
    history = next;
    for (const goal of fresh) notify({ game: 'Cyberpunk 2077', title: goal.title, tier: goal.tier });
  }
  function poll() {
    pending ??= scan().finally(() => { pending = undefined; });
    return pending;
  }
  return { poll, async status() {
    await poll();
    return { cred: latestCred, goals: goals.map(({ id,title,objective }) => ({ id, title, objective, earned: history.ids.includes(id) })) };
  } };
}
