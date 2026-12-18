import path from 'node:path';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { steamAccount, getSteamAchievements, rankedSteamAchievements } from './steam-achievements.mjs';
import { steamRoots, installedSteamGames } from './steam-local.mjs';

export function steamTrophyMonitor({ dataDir, notify, onEarned, report = console.warn, roots = steamRoots(), rank = rankedSteamAchievements }) {
  const file = path.join(dataDir, 'steam-trophy-history.json');
  let history, inventory, refreshAt = 0, busy = false;
  const syncedGames = new Set();
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      if (!history) {
        try {
          const saved = JSON.parse(await readFile(file, 'utf8'));
          if (saved.version !== 1 || !saved.games || typeof saved.games !== 'object') throw Error('Historique de trophées illisible');
          history = saved.games;
        } catch (error) { if (error.code !== 'ENOENT') throw error; history = {}; }
      }
      if (Date.now() >= refreshAt) {
        inventory = installedSteamGames(roots);
        refreshAt = Date.now() + 60000;
      }
      const account = steamAccount(roots);
      syncedGames.clear();
      if (!account) return;
      const next = { ...history };
      const arrivals = [];
      let changed = false;
      for (const game of inventory) {
        const options = { roots, account };
        const result = getSteamAchievements(game.appId, options);
        if (!result.ok || !result.synced || !result.total) continue;
        syncedGames.add(String(game.appId));
        const key = account.accountId + '/' + game.appId;
        const previous = history[key];
        const seen = new Set(previous?.ids || []);
        const fresh = result.achievements.filter(item => item.unlocked && !seen.has(item.id));
        const complete = result.unlocked === result.total;
        if (previous && !fresh.length && (!complete || previous.platinum)) continue;
        for (const item of fresh) seen.add(item.id);
        next[key] = { ids: [...seen], platinum: !!(previous?.platinum || complete) };
        changed = true;
        if (previous) arrivals.push({ game, options, fresh, platinum: complete && !previous.platinum });
      }
      if (!changed) return;
      await writeFile(file + '.tmp', JSON.stringify({ version: 1, games: next }));
      await rename(file + '.tmp', file);
      history = next;
      for (const { game, fresh, platinum } of arrivals) {
        for(const item of fresh)onEarned?.({game:game.name,title:item.title,unlockedAt:Number(item.unlockTime)*1000||0,tier:'steam'});
        if(platinum && fresh.length)onEarned?.({game:game.name,title:'Tous les succès Steam obtenus',tier:'platinum',unlockedAt:Math.max(...fresh.map(t=>t.unlockTime||0))*1000});
      }
      for (const { game, options, fresh, platinum } of arrivals) {
        const ranked = fresh.length ? await rank(game.appId, options).catch(() => null) : null;
        const tiers = new Map(ranked?.achievements?.map(item => [item.id, item.tier]));
        for (const item of fresh.reverse()) notify({ game: game.name, title: item.title, icon: item.icon || item.iconGray, tier: tiers.get(item.id) || 'steam' });
        if (platinum) notify({ game: game.name, title: 'Tous les succès Steam obtenus', tier: 'platinum' });
      }
    } catch (error) { report(error); }
    finally { busy = false; }
  }
  poll.tracks = appId => syncedGames.has(String(appId));
  return poll;
}
