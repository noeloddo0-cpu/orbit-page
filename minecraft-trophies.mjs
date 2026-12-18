import path from 'node:path';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';

// A specific player in a specific Java world. Recipe and partial criteria do not count.
const goals = [
  ['minecraft:story/mine_stone', 'L’âge de pierre', 'bronze'],
  ['minecraft:story/enter_the_nether', 'Entrer dans le Nether', 'silver'],
  ['minecraft:end/kill_dragon', 'Vaincre le dragon de l’End', 'gold']
];
export function minecraftTrophies({ dataDir, choose, notify }) {
  const file = path.join(dataDir, 'minecraft-trophies.json');
  let links;
  let pending = Promise.resolve();
  function serial(fn) {
    const next = pending.then(fn);
    pending = next.catch(() => {});
    return next;
  }
  async function load() {
    if (links) return;
    try {
      const loaded = JSON.parse(await readFile(file, 'utf8'));
      if (loaded.version !== 1 || !Array.isArray(loaded.links)) throw Error('Suivi Minecraft illisible');
      links = loaded.links;
    } catch (error) { if (error.code !== 'ENOENT') throw error; links = []; }
  }
  async function store(next) {
    await writeFile(file + '.tmp', JSON.stringify({ version: 1, links: next }));
    await rename(file + '.tmp', file);
    links = next;
  }
  async function progress(source) {
    const info = await stat(source);
    if (!info.isFile() || info.size > 16 * 1024 * 1024) throw Error('Fichier de progrès invalide');
    const data = JSON.parse(await readFile(source, 'utf8'));
    if (!Number.isInteger(data.DataVersion)) throw Error('Sauvegarde Java non reconnue');
    return goals.filter(([id]) => data[id]?.done === true).map(([id]) => id);
  }
  function summary(key) {
    const link = links.find(item => item.key === key);
    return link ? { world: path.basename(path.dirname(path.dirname(link.source))),
      goals: goals.map(([id,title]) => ({ title, earned: link.ids.includes(id) })) } : null;
  }
  return {
    async configure(key, action) {
      if (typeof key !== 'string' || !key.startsWith('orbit:personal-trophies:') || key.length > 512) throw Error('Jeu inconnu');
      const source = action === 'choose' ? await choose() : '';
      return serial(async () => {
        await load();
        if (action === 'unlink') await store(links.filter(item => item.key !== key));
        if (source) {
          if (path.basename(path.dirname(source)) !== 'advancements' ||
              !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}\.json$/i.test(path.basename(source))) throw Error('Choisis le fichier de ton joueur dans advancements');
          const ids = await progress(source);
          await store([...links.filter(item => item.key !== key), { key, source, ids }]);
        }
        return summary(key);
      });
    },
    poll() {
      return serial(async () => {
        await load();
        const next = [], events = [];
        for (const link of links) {
          let current;
          try { current = await progress(link.source); } catch { next.push(link); continue; }
          const fresh = current.filter(id => !link.ids.includes(id));
          next.push(fresh.length ? { ...link, ids: [...link.ids, ...fresh] } : link);
          for (const id of fresh) {
            const [,title,tier] = goals.find(goal => goal[0] === id);
            events.push({ title, tier, game: 'Minecraft Java' });
          }
        }
        if (events.length) { await store(next); for (const event of events) notify(event); }
      });
    }
  };
}
