import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createGridArt, imageType, verifyKey } from '../desktop-gridart.mjs';

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gridart-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createGridArt(dir);
}

test('Exact title, one download per image, private cached bytes, no authorization on CDN', async (t) => {
  const art = await fixture(t),
    calls = [];
  const image = Buffer.from('89504e470d0a1a0a', 'hex');
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    calls.push(u);
    if (u.startsWith('https://cdn2.steamgriddb.com/')) {
      assert.equal(o.headers, undefined);
      return new Response(image);
    }
    assert.equal(o.headers.Authorization, 'Bearer test-key');
    const data = u.includes('/search/')
      ? [
          { id: 1, name: 'Orbit 2' },
          { id: 2, name: 'Orbit' }
        ]
      : [{ url: 'https://cdn2.steamgriddb.com/grid/a.png' }];
    return Response.json({ data });
  });
  assert.equal(await verifyKey('test-key'), true);
  const a = () => art('Orbit', 'grid', 'test-key');
  assert.deepEqual(await Promise.all([a(), a()]), [image, image]);
  assert.deepEqual(await a(), image);
  assert.equal(calls.length, 4);
  assert.match(calls[2], /grids\/game\/2\?.*dimensions=600x900/);
  assert.equal(imageType(image), 'image/png');
});
test('No key, invalid kind, ambiguous results and untrusted CDN never download an image', async (t) => {
  const art = await fixture(t);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (u) => {
    calls.push(u);
    const data = u.includes('/search/')
      ? u.endsWith('Test')
        ? [
            { id: 1, name: 'Test' },
            { id: 2, name: 'Test' }
          ]
        : [{ id: 3, name: 'Orbit' }]
      : [{ url: 'https://cdn.steamgriddb.com.invalid/a.png' }];
    return Response.json({ data });
  });
  assert.equal(await art('Orbit', 'grid', ''), null);
  assert.equal(await art('Orbit', '../img', 'key'), null);
  assert.equal(await art('Test', 'hero', 'key'), null);
  assert.equal(await art('Orbit', 'logo', 'key'), null);
  assert.equal(calls.length, 3);
  assert.equal(imageType(Buffer.from('<html>')), null);
});
test('Steam and Epic IDs take precedence, unsupported platforms and 404 fall back to exact names', async (t) => {
  const art = await fixture(t),
    seen = [];
  t.mock.method(globalThis, 'fetch', async (u) => {
    seen.push(u);
    if (u.endsWith('/games/steam/620')) return Response.json({ data: { id: 42, name: 'Portal 2' } });
    if (u.endsWith('/games/egs/fixture')) return new Response(null, { status: 404 });
    if (u.includes('/search/')) return Response.json({ data: [{ id: 7, name: 'Other' }] });
    return Response.json({ data: [] });
  });
  const a = await art.gallery('1', 'Portal II', 'hero', 'key', { platform: 'steam', platformId: 620 });
  assert.equal(a.match.id, 42);
  assert.match(seen[1], /heroes\/game\/42/);
  const b = await art.gallery('2', 'Other', 'logo', 'key', { platform: 'egs', platformId: 'fixture' });
  assert.equal(b.match.id, 7);
  assert.match(seen[2], /games\/egs\/fixture$/);
  const c = await art.gallery('3', 'Other', 'icon', 'key', { platform: 'gog', platformId: '1234' });
  assert.equal(c.match.via, 'title');
  assert.match(seen.at(-1), /icons\/game\/7/);
  assert.equal(
    seen.some((u) => u.includes('gog')),
    false
  );
});
test('Animation bytes persist offline, selection references are scoped and shared bytes survive reset', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gridart-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const art = createGridArt(dir),
    url = 'https://cdn2.steamgriddb.com/grid/a.png',
    image = Buffer.from('89504e470d0a1a0a6163544c', 'hex');
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    if (u === url) {
      assert.equal(o.headers, undefined);
      return new Response(image);
    }
    assert.match(u, /types=animated.*page=1/);
    return Response.json({
      total: 28,
      data: [
        { url, author: { name: 'A' } },
        { url, epilepsy: true },
        { url, nsfw: true },
        { url: 'http://example.org/a.png' }
      ]
    });
  });
  const refs = [];
  for (const owner of ['first', 'second']) {
    const row = await art.gallery(owner, 'Title', 'grid', 'key', { type: 'animated', page: 1, id: 12 });
    assert.equal(row.items.length, 1);
    assert.equal(row.more, true);
    assert.equal(row.items[0].by, 'A');
    assert.equal(row.items[0].url, undefined);
    refs.push(row.items[0].ref);
  }
  await assert.rejects(art.choose('first', 'grid', refs[1]));
  await assert.rejects(art.choose('first', 'hero', refs[0]));
  assert.equal(await art.asset(url), null);
  assert.deepEqual(await art.asset(refs[0], false), image);
  const hits = globalThis.fetch.mock.callCount();
  const [a, b] = await Promise.all([art.choose('first', 'grid', refs[0]), art.choose('second', 'grid', refs[1])]);
  assert.equal(a.grid.hash, b.grid.hash);
  assert.equal(globalThis.fetch.mock.callCount(), hits);
  assert.ok(a.grid.animated);
  const offline = createGridArt(dir);
  await offline.choose('first', 'grid', null);
  assert.equal((await offline.index()).get('second').match, 12);
  assert.deepEqual(await offline.selected(b.grid.hash), image);
  await offline.choose('second', 'grid', null);
  assert.equal(await offline.selected(b.grid.hash), null);
});
test('Rate limit stops additional requests and never writes an invalid image', async (t) => {
  const art = await fixture(t);
  let count = 0;
  t.mock.method(globalThis, 'fetch', async (u) => {
    count++;
    if (u.includes('/search/')) return new Response(null, { status: 429 });
    if (u.includes('cdn2.')) return new Response('<html>');
    return Response.json({ data: [{ url: 'https://cdn2.steamgriddb.com/icons/fake.png' }] });
  });
  const { items } = await art.gallery('game', 'Name', 'icon', 'key', { id: 4 });
  await assert.rejects(art.choose('game', 'icon', items[0].ref));
  assert.equal((await art.index()).size, 0);
  await assert.rejects(art.search('A', 'key'), { status: 429 });
  await assert.rejects(art.search('B', 'key'), { status: 429 });
  assert.equal(count, 3);
});
