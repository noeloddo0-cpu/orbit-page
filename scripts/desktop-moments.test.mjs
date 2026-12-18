import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createMoments, gameWindow } from '../desktop-moments.mjs';

const thumb = {
  isEmpty: () => false,
  toJPEG: () => Buffer.from('test'),
  resize() {
    return this;
  },
  toDataURL: () => 'thumb'
};
const source = { name: 'Animal Well™', id: 'window:123:0', thumbnail: thumb };
const event = { game: 'Animal Well', title: 'Premier pas', tier: 'bronze' };
const scope = { gameId: 'id', name: event.game };
async function prepare(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'orbit-stories-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const context = { profile: 'one', classic: true, session: { name: event.game, start: Date.now() - 4000 } };
  const calls = [];
  const file = path.join(dir, 'source.wav');
  await writeFile(file, 'test');
  const service = createMoments({
    dataDir: dir,
    context: () => context,
    desktopCapturer: {
      getSources: async (options) => {
        calls.push(options);
        return [source];
      }
    },
    nativeImage: { createFromBuffer: () => thumb },
    chooseAudio: async () => file
  });
  return { ...service, calls, context };
}
test('Only a unique, matching game window can be saved', () => {
  assert.equal(gameWindow([source], event.game), thumb);
  assert.equal(gameWindow([{ ...source, id: 'screen:0' }], event.game), null);
  assert.equal(gameWindow([source, source], event.game), null);
  assert.equal(gameWindow([{ ...source, name: 'Animal Well - Guide' }], event.game), null);
  assert.equal(gameWindow([{ ...source, thumbnail: { isEmpty: () => true } }], event.game), null);
});
test('Inactive game, console, preview, historical unlock and opt-out do not request frames', async (t) => {
  const { request, capture, calls, context } = await prepare(t);
  await capture({ ...event, game: 'Another Game' });
  await capture({ ...event, unlockedAt: Date.now() - 15000 });
  await capture({ ...event, title: 'Aperçu du trophée' });
  context.classic = false;
  await capture(event);
  context.classic = true;
  await request('set', { key: 'capture', value: false });
  await capture(event);
  context.session = null;
  await capture(event);
  assert.equal(calls.length, 0);
});
test('Deduplicate notifications across sources and isolate game media by profile and date', async (t) => {
  const { request, capture, calls, context } = await prepare(t);
  assert.ok(await capture(event));
  assert.equal(await capture({ ...event, tier: 'steam' }), false);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].types, ['window']);
  assert.equal((await request('list', scope))[0].title, event.title);
  assert.deepEqual(await request('list', { ...scope, start: 1, end: 15000 }), []);
  await request('choose', scope);
  await request('set', { key: 'volume', value: 0.32 });
  context.profile = 'two';
  assert.equal(await request('audio', scope), null);
  assert.deepEqual(await request('list', scope), []);
  assert.deepEqual(await request('prefs'), {});
  context.profile = 'one';
  assert.equal((await request('prefs')).volume, 0.32);
  assert.equal((await request('audio', scope)).length, 4);
  await request('remove', scope);
  assert.equal(await request('audio', scope), null);
  await assert.rejects(request('set', { key: 'volume', value: 1.2 }));
});
