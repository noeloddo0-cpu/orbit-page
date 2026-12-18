import test from 'node:test';
import assert from 'node:assert/strict';
import '../desktop-trophies.js';

const tools = globalThis.orbitDesktopTrophies;
const steam = { ok: true, synced: true, appId: 42, unlocked: 2, total: 5 };
const ps = {
  name: 'Jeu',
  platform: 'PS4',
  source: 'PSN',
  unlocked: 3,
  total: 15,
  orbitTrophies: { earned: { bronze: 1, silver: 2, gold: 0, platinum: 0 } }
};

test('La liste ayant le plus de déblocages gagne, même si son pourcentage est inférieur', () => {
  const v = tools.combined(steam, [ps, { ...ps }]);
  assert.deepEqual([v.unlocked, v.total, v.percent, v.source], [3, 15, 20, 'PSN']);
  assert.equal(steam.unlocked, 2);
  assert.equal(v.earned.silver, 2);
  assert.equal(v.achievements, undefined);
  const win = tools.combined({ ...steam, unlocked: 4 }, [ps]);
  assert.deepEqual([win.unlocked, win.total, win.percent, win.source], [4, 5, 80, 'Steam']);
  assert.deepEqual(win.earned, {});
});
test('À égalité, meilleur taux puis Steam si les deux taux sont identiques', () => {
  const tie = { ...ps, unlocked: 2 };
  assert.equal(tools.combined(steam, [tie]).source, 'Steam');
  assert.equal(tools.combined(steam, [{ ...tie, total: 4 }]).source, 'PSN');
  assert.equal(tools.combined(steam, [{ ...tie, total: 5 }]).source, 'Steam');
});
test('Une seule progression même avec plusieurs éditions console ou un catalogue partagé', () => {
  const ps5 = { ...ps, platform: 'PS5', unlocked: 6 };
  assert.equal(tools.combined(null, [ps, ps5]).total, 15);
  assert.equal(tools.combined(null, [ps, ps5]).unlocked, 6);
  assert.equal(
    tools.combined(
      null,
      [ps, ps5].map((s) => ({ ...s, npCommunicationId: 'X' }))
    ).unlocked,
    6
  );
});
test('Données absentes, invalides ou non synchronisées exclues, zéro conservé', () => {
  assert.equal(tools.combined(null, []), null);
  const v = tools.combined({ ...steam, synced: false }, [ps, { ...ps, unlocked: 42, platform: 'PS5' }]);
  assert.deepEqual([v.unlocked, v.total], [3, 15]);
  assert.equal(tools.combined({ ...steam, unlocked: 0 }, []).total, 5);
  assert.equal(tools.combined({ ...steam, unlocked: 999, total: 1000 }, []).percent, 99);
  assert.equal(tools.sum([{ ...ps, unlocked: 2 }]).earned.silver, undefined);
});
test('Bibliothèque avec alias, doublons Steam et jeu PSN sans équivalent PC', () => {
  const other = { ...ps, name: 'Autre' };
  const api = { trophyFor: () => steam, psnScores: () => [ps, other, ps], psnForAll: () => [ps] };
  const rows = tools.library(api, [{ n: 'Jeu' }, { n: 'Autre alias' }]);
  assert.equal(rows.length, 2);
  assert.notEqual(rows[1].group, rows[0].group);
  assert.equal(tools.sum(rows.map((r) => r.score)).unlocked, 6);
  assert.equal(rows[0].steam, steam);
  assert.equal(rows[0].score, ps);
});
test('Un catalogue Steam rattaché à un jeu local ne crée pas de deuxième ligne', () => {
  const api = { trophyFor: () => null, psnScores: () => [ps], psnForAll: () => [ps] };
  const game = { id: 1, n: 'Jeu' };
  const rows = tools.library(api, [game], new Map([[1, steam]]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].score, ps);
  assert.equal(rows[0].game, game);
});
test('Le profil et la fiche choisissent la même liste avec un seul décompte par jeu', () => {
  const a = { ...ps, platform: 'PS5', unlocked: 7 };
  const api = { trophyFor: () => steam, psnScores: () => [ps, a, a], psnForAll: () => [ps, a] };
  const rows = tools.library(api, [{ n: 'Jeu' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].score, tools.forGame(api, 'Jeu').score);
  assert.equal(rows[0].score.unlocked, 7);
});
test('Alias ambigu non fusionné sur le profil et absence de PSN sur un autre profil', () => {
  const api = { trophyFor: (n) => ({ ...steam, appId: n }), psnScores: () => [ps], psnForAll: () => [ps] };
  const games = [{ n: '1' }, { n: '2' }];
  assert.equal(tools.library(api, games)[2].group, 'console:Jeu');
  api.psnScores = api.psnForAll = () => [];
  assert.equal(tools.library(api, games).length, 2);
  assert.equal(tools.forGame(api, '1').unlocked, 2);
});
