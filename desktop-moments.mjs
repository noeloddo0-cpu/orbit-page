import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, stat, copyFile, rm, readdir } from 'node:fs/promises';

const digest = (text) => createHash('sha256').update(String(text)).digest('hex');
const normalize = (text) =>
  String(text || '')
    .replace(/[™®©]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const equal = (a, b) => normalize(a) && normalize(a) === normalize(b);
const maxAudio = 24 * 1024 * 1024;

export function gameWindow(sources, game) {
  const matches = sources.filter((s) => s.id.startsWith('window:') && equal(s.name, game));
  if (matches.length !== 1 || matches[0].thumbnail.isEmpty()) return null;
  return matches[0].thumbnail;
}

// The classic launcher owns its own artwork, audio and preferences.
export function createMoments({ dataDir, context, desktopCapturer, nativeImage, shell, chooseAudio }) {
  const root = path.join(dataDir, 'desktop-moments');
  const folder = (profile) => path.join(root, digest(profile || 'main'));
  const directory = (profile, name) => path.join(folder(profile), 'captures', digest(normalize(name)));
  const shots = new Map();
  let activeShot;
  const preference = (profile) => path.join(folder(profile), 'preferences.json');
  async function prefs(profile) {
    try {
      return JSON.parse(await readFile(preference(profile), 'utf8'));
    } catch {
      return {};
    }
  }
  async function save(file, content) {
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = file + '.' + randomUUID() + '.tmp';
    await writeFile(tmp, content);
    await rename(tmp, file);
  }
  async function capture(detail) {
    const { profile, session, classic } = context();
    if (
      !classic ||
      !session?.name ||
      !equal(session.name, detail?.game) ||
      !detail.title ||
      detail.title === 'Aperçu du trophée'
    )
      return false;
    const time = Date.now();
    if (detail.unlockedAt && (detail.unlockedAt < session.start - 1000 || detail.unlockedAt < time - 60000))
      return false;
    const key = [profile, session.start, normalize(detail.game), detail.title].join('/');
    for (const [k, t] of shots) if (t < time - 30000) shots.delete(k);
    if (shots.has(key)) return false;
    shots.set(key, time);
    if ((await prefs(profile)).capture === false) return false;
    // One acquisition for simultaneous unlocks. Never request a screen source.
    if (!activeShot) {
      activeShot = desktopCapturer
        .getSources({ types: ['window'], thumbnailSize: { width: 1920, height: 1080 }, fetchWindowIcons: false })
        .finally(() => {
          activeShot = null;
        });
    }
    const image = gameWindow(await activeShot, session.name);
    const latest = context();
    if (!image || latest.profile !== profile || !latest.classic || latest.session?.start !== session.start)
      return false;
    const dir = directory(profile, session.name);
    const id = time + '-' + randomUUID();
    const jpeg = image.toJPEG(92);
    if (!jpeg.length) return false;
    await save(path.join(dir, id + '.jpg'), jpeg);
    await save(
      path.join(dir, id + '.json'),
      JSON.stringify({ title: detail.title, tier: detail.tier, at: time, game: session.name })
    );
    return true;
  }
  async function request(action, input = {}) {
    const { profile } = context();
    const { gameId, name, value } = input;
    const dir = folder(profile);
    if (action === 'prefs') return prefs(profile);
    if (action === 'set') {
      if (!['capture', 'volume', 'recap'].includes(input.key)) throw Error('Option inconnue');
      if (input.key === 'volume' ? !Number.isFinite(value) || value < 0 || value > 1 : typeof value !== 'boolean')
        throw Error('Valeur invalide');
      const next = { ...(await prefs(profile)), [input.key]: value };
      await save(preference(profile), JSON.stringify(next));
      return next;
    }
    if (typeof name !== 'string' || !name || name.length > 500) return null;
    const file = path.join(dir, 'audio', digest(gameId || name) + '.audio');
    if (action === 'choose') {
      const source = await chooseAudio();
      if (!source) return false;
      if (!/\.(mp3|wav|m4a|ogg|flac)$/i.test(source) || (await stat(source)).size > maxAudio)
        throw Error('Choisis un fichier audio de 24 Mo maximum.');
      await mkdir(path.dirname(file), { recursive: true });
      const tmp = file + '.' + randomUUID() + '.tmp';
      await copyFile(source, tmp);
      await rename(tmp, file);
      return true;
    }
    if (action === 'remove') {
      await rm(file, { force: true });
      return true;
    }
    if (action === 'audio') {
      try {
        if ((await stat(file)).size <= maxAudio) return new Uint8Array(await readFile(file));
      } catch {}
      return null;
    }
    const shotDir = directory(profile, name);
    if (action === 'folder') {
      await mkdir(shotDir, { recursive: true });
      return shell.openPath(shotDir);
    }
    if (action === 'list') {
      const entries = await readdir(shotDir).catch(() => []);
      const rows = [];
      for (const entry of entries
        .filter((n) => /^\d+-[\da-f-]+\.json$/.test(n))
        .sort()
        .reverse()) {
        try {
          const data = JSON.parse(await readFile(path.join(shotDir, entry), 'utf8'));
          if (input.start && (data.at < input.start || data.at > input.end)) continue;
          const id = entry.slice(0, -5);
          const thumb = nativeImage.createFromBuffer(await readFile(path.join(shotDir, id + '.jpg')));
          if (!thumb.isEmpty()) rows.push({ ...data, id, src: thumb.resize({ width: 420 }).toDataURL() });
          if (rows.length >= 12) break;
        } catch {}
      }
      return rows;
    }
    if (action === 'open' && /^\d+-[\da-f-]{36}$/.test(input.id))
      return shell.openPath(path.join(shotDir, input.id + '.jpg'));
    return null;
  }
  return { request, capture };
}
