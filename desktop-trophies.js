// One best valid list per game for the classic app. Source data stays intact.
globalThis.orbitDesktopTrophies = (() => {
  const ranks = [
    ['bronze', 'Bronze'],
    ['silver', 'Argent'],
    ['gold', 'Or'],
    ['platinum', 'Platine']
  ];
  const valid = (s) =>
    s &&
    s.ok !== false &&
    s.synced !== false &&
    Number.isSafeInteger(s.total) &&
    s.total > 0 &&
    Number.isSafeInteger(s.unlocked) &&
    s.unlocked >= 0 &&
    s.unlocked <= s.total;

  function psnId(s) {
    return 'psn:' + (s.npCommunicationId || s.id || s.platform + ':' + s.name);
  }
  function uniquePSN(scores) {
    const seen = new Map();
    for (const s of scores) {
      if (valid(s) && better(s, seen.get(psnId(s)))) seen.set(psnId(s), s);
    }
    return [...seen.values()];
  }
  function sum(lists) {
    const earned = {};
    let unlocked = 0,
      total = 0;
    for (const s of lists) {
      if (!valid(s)) continue;
      unlocked += s.unlocked;
      total += s.total;
      const split = s.orbitTrophies?.earned;
      if (
        !split ||
        !ranks.every(([k]) => Number.isSafeInteger(split[k]) && split[k] >= 0) ||
        ranks.reduce((n, [k]) => n + split[k], 0) !== s.unlocked
      )
        continue;
      for (const [k] of ranks) earned[k] = (earned[k] || 0) + split[k];
    }
    const percent =
      total && unlocked === total ? 100 : Math.min(99, Math.round((100 * unlocked) / (total || 1)));
    return { ok: total > 0, synced: total > 0, unlocked, total, earned, percent };
  }
  function rankText(summary) {
    return ranks
      .filter(([k]) => k in summary.earned)
      .map(([k, label]) => label + ' ' + summary.earned[k])
      .join('  ·  ');
  }
  function counts(s) {
    return s.unlocked.toLocaleString('fr-FR') + ' / ' + s.total.toLocaleString('fr-FR');
  }
  function platform(s) {
    return s.platform || 'PSN';
  }
  // Compare whole catalogues, never transfer individual unlocks between services.
  function better(candidate, current) {
    if (!valid(candidate)) return false;
    if (!valid(current)) return true;
    if (candidate.unlocked !== current.unlocked) return candidate.unlocked > current.unlocked;
    return candidate.unlocked / candidate.total > current.unlocked / current.total;
  }
  function combined(steam, consoles = []) {
    let score = valid(steam) ? steam : null;
    for (const ps of consoles) if (better(ps, score)) score = ps;
    if (!score) return null;
    return { ...sum([score]), score, source: score === steam ? 'Steam' : 'PSN' };
  }
  function forGame(api, name) {
    return combined(api?.trophyFor?.(name), api?.psnForAll?.(name) || []);
  }
  // Match by Steam app or an explicit alias from the PSN import. An ambiguous
  // match stays independent. Keep the Steam event log even when PSN wins.
  function library(api, games, extraSteam = new Map()) {
    const groups = new Map(),
      matches = new Map();
    for (const game of games) {
      const cached = api.trophyFor(game.n);
      const steam = valid(cached) && cached.appId ? cached : extraSteam.get(game.id);
      const id = valid(steam) && steam.appId ? 'steam:' + steam.appId : 'game:' + (game.id ?? game.n);
      if (!groups.has(id)) groups.set(id, { game, steam: null, consoles: [] });
      const group = groups.get(id);
      if (better(steam, group.steam)) group.steam = steam;
      for (const ps of api.psnForAll(game.n)) {
        const key = psnId(ps);
        if (!matches.has(key)) matches.set(key, id);
        else if (matches.get(key) !== id) matches.set(key, null);
      }
    }
    for (const score of uniquePSN(api.psnScores())) {
      const id = matches.get(psnId(score)) || 'console:' + (score.keys?.[0] || score.name || psnId(score));
      if (!groups.has(id)) groups.set(id, { game: { n: score.name }, steam: null, consoles: [] });
      groups.get(id).consoles.push(score);
    }
    const lists = [];
    for (const [group, { game, steam, consoles }] of groups) {
      const winner = combined(steam, consoles);
      if (!winner) continue;
      const { score, source } = winner;
      const id = source === 'Steam' ? group : psnId(score);
      lists.push({ id, group, game, score, source, steam, aliases: consoles.map((s) => s.name) });
    }
    return lists;
  }
  return { valid, sum, rankText, counts, platform, combined, forGame, library };
})();
