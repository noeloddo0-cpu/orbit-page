import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { journal, hourBands } from '../desktop-journal.mjs';
import { createCatalogue, desktopArtCandidates, desktopArtIndex, gameDuration } from '../desktop-catalogue.mjs';

test('L’index des visuels privés ne référence que les fichiers présents de la collection active', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'orbit-art-index-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const game = { id: 'local-1', n: 'Jeu & été' };
  const hash = createHash('sha256').update(game.id).digest('hex');
  assert.deepEqual(await desktopArtIndex(dir, [game]), []);
  await writeFile(join(dir, hash + '-logo.webp'), 'logo');
  await writeFile(join(dir, hash + '-background.webp.tmp'), 'incomplete');
  await writeFile(join(dir, 'a'.repeat(64) + '-background.webp'), 'orphan');
  const rows = await desktopArtIndex(dir, [game]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, game.id);
  assert.equal(rows[0].background, undefined);
  const src = new URL(rows[0].logo, 'http://localhost');
  assert.equal(src.searchParams.get('name'), game.n);
  assert.equal(src.searchParams.get('kind'), 'logo');
  assert.ok(Number(src.searchParams.get('v')) > 0);
  assert.deepEqual(await desktopArtIndex(dir, []), []);
  const legacy = [{ n: 'Ancien jeu' }, { n: 'Autre jeu' }];
  const second = createHash('sha256').update('local-2').digest('hex');
  await writeFile(join(dir, second + '-background.webp'), 'banner');
  const oldRows = await desktopArtIndex(dir, legacy, g => g.n === 'Ancien jeu' ? 'local-1' : 'local-2');
  assert.equal(oldRows.length, 2);
  assert.ok(oldRows.find(row => row.name === 'Ancien jeu').logo);
  assert.ok(oldRows.find(row => row.name === 'Autre jeu').background);
});

test('Le bureau trouve les deux formats de cache Steam sans parcourir les autres jeux', async t => {
  const cache = await mkdtemp(join(tmpdir(), 'orbit-steam-art-'));
  t.after(() => rm(cache, { recursive: true, force: true }));
  const folder = 'd'.repeat(40);
  await mkdir(join(cache, '620', folder), { recursive: true });
  await mkdir(join(cache, '620', 'other'));
  for (const name of ['logo.png', 'library_hero.jpg']) {
    assert.deepEqual(await desktopArtCandidates(cache, '620', name), [
      join(cache, '620', name), join(cache, '620_' + name), join(cache, '620', folder, name)
    ]);
    assert.equal((await desktopArtCandidates(cache, '730', name)).length, 2);
  }
  assert.deepEqual(await desktopArtCandidates(cache, '../620', 'logo.png'), []);
  assert.deepEqual(await desktopArtCandidates(cache, '620', 'other.png'), []);
});

test('La session chevauchant deux mois est répartie selon sa durée mesurée', () => {
  const start = +new Date(2024, 1, 29, 23),
    end = +new Date(2024, 2, 1, 1),
    now = +new Date(2024, 2, 1, 12);
  const sessions = [
    { game: 'A', start, end, durationMs: 3600000, platform: 'PC' },
    { game: 'A', start, end, dated: false }
  ];
  const a = journal(sessions, 'month', now),
    b = journal(sessions, 'month', now, 1);
  assert.equal(a.total, 1800000);
  assert.equal(b.total, 1800000);
  assert.equal(b.calendar.size, 29);
  assert.equal(a.sources.get('PC'), 1800000);
  assert.equal(a.events.length, 1);
  assert.equal(a.record, 1);
});
test('L’année et la semaine suivent le calendrier local et les jours consécutifs', () => {
  const now = +new Date(2024, 11, 31, 16);
  const entries = [29, 30, 31].map((d) => ({ game: 'A', start: +new Date(2024, 11, d, 14), durationMs: 1200000 }));
  const year = journal(entries, 'year', now),
    week = journal(entries, 'week', now);
  assert.equal(year.calendar.size, 366);
  assert.equal(year.record, 3);
  assert.equal(year.total, 3600000);
  assert.equal(week.record, 2);
  assert.equal(week.average, 1200000);
});
test('Le dossier réutilise la même requête et le cache disque après redémarrage', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'orbit-dossier-test-'));
  let calls = 0;
  try {
    const fetcher = async (url) => {
      calls++;
      return url.includes('appdetails')
        ? { 620: { success: true, data: { name: 'Portal 2' } } }
        : {
            response: {
              store_items: [
                {
                  reviews: { summary_filtered: { review_count: 10, percent_positive: 90 } },
                  basic_info: { franchises: [{ name: 'Portal' }] }
                }
              ]
            }
          };
    };
    const load = createCatalogue(fetcher, dir);
    const [one, two] = await Promise.all([load('Portal 2', 620), load('Portal 2', 620)]);
    assert.deepEqual(one, two);
    assert.equal(calls, 2);
    assert.equal(one.reviews.percent, 90);
    assert.deepEqual(one.franchises, ['Portal']);
    const offline = createCatalogue(async () => {
      throw Error('offline');
    }, dir);
    assert.deepEqual(await offline('Portal 2', 620), JSON.parse(JSON.stringify(one)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test('Une édition voisine est ignorée et une durée inconnue reste absente', async () => {
  assert.equal(await createCatalogue(async () => ({ items: [{ name: 'Portal 2', id: 620 }] }))('Portal'), null);
  assert.equal(await gameDuration('620', {}), null);
  const calls = [];
  const value = await gameDuration(
    '620',
    { IGDB_CLIENT_ID: 'test', IGDB_ACCESS_TOKEN: 'test' },
    async (url, params) => {
      calls.push(params.body);
      return {
        ok: true,
        json: async () => (url.endsWith('external_games') ? [{ game: 72 }] : [{ count: 6, hastily: 36000 }])
      };
    }
  );
  assert.equal(value.hastily, 36000);
  assert.match(calls[0], /uid = "620"/);
  assert.match(calls[1], /game_id = 72/);
});
test('Les habitudes répartissent une session à minuit et à 8 h avec les pauses au prorata', () => {
  const start = +new Date(2026, 11, 6, 23),
    end = +new Date(2026, 11, 7, 9);
  const a = hourBands([{ start, end, ms: (end - start) / 2 }]);
  assert.equal(a[3][6], 1800000);
  assert.equal(a[0][0], 14400000);
  assert.equal(a[1][0], 1800000);
  assert.equal(
    a.flat().reduce((x, y) => x + y, 0),
    (end - start) / 2
  );
});
test('Activité sur sept jours : aucune séance fictive, la partie en cours se termine à l’instant du relevé', () => {
  const now = +new Date(2026, 11, 13, 0, 15);
  const start = +new Date(2026, 11, 12, 23, 45);
  const records = [
    { game: 'Encore ouvert', start, end: now },
    { game: 'Sans date', start, durationMs: 1800000, dated: false },
    { game: 'La semaine passée', start: +new Date(2026, 11, 6, 18), minutes: 45 },
    { game: 'Futur', start: now + 1, minutes: 30 }
  ];
  const today = journal(records, 1, now);
  const week = journal(records, 7, now);
  assert.equal(today.total, 900000);
  assert.equal(week.total, 1800000);
  assert.equal(week.record, 2);
  assert.equal(week.games.size, 1);
  assert.equal(journal(records, 7, now, 1).total, 2700000);
  assert.equal(journal(records, 365, now).calendar.size, 365);
});

test('Le calendrier et les quatre créneaux conservent la durée réelle aux changements d’heure', () => {
  for (const [month, day] of [[2, 29], [9, 25]]) {
    const start = +new Date(2026, month, day, 0);
    const end = +new Date(2026, month, day + 1, 0);
    const r = journal([{game: 'A', start, end}], 1, end - 1);
    assert.equal(r.total, end - start - 1);
    assert.equal(r.calendar.get(start), r.total);
    assert.equal(hourBands(r.events).flat().reduce((a,b)=>a+b,0),r.total);
  }
});
