import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
export function trophyOverlay({ BrowserWindow, screen, dataDir, assetDir }) {
  const preference = path.join(dataDir, 'trophy-sound.json');
  let sound = true;
  try { sound = JSON.parse(readFileSync(preference)).enabled !== false; } catch {}
  let tail = Promise.resolve();
  async function show(detail) {
    const { x, y, width, height } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
    const scale = Math.min(width / 1280, height / 720);
    const cardWidth = Math.round(436 * scale);
    const rightMargin = Math.round(21 * scale);
    const notice = new BrowserWindow({
      x: x + width - cardWidth - rightMargin, y: y + Math.round(20 * scale),
      width: cardWidth + rightMargin, height: Math.ceil(75 * scale),
      frame: false, transparent: true, focusable: false, resizable: false,
      alwaysOnTop: true, skipTaskbar: true, show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false,
        backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' }
    });
    try {
      notice.setIgnoreMouseEvents(true);
      notice.setAlwaysOnTop(true, 'screen-saver');
      await notice.loadFile(path.join(assetDir, 'themes', 'orbit-play', 'trophy-notice.html'), {
        query: { game: detail.game.slice(0,150), title: detail.title.slice(0,150), tier: detail.tier, icon: typeof detail.icon === 'string' ? detail.icon : '', sound: String(sound) }
      });
      if (sound && detail.tier !== 'steam') {
        const name = detail.tier === 'platinum' ? 'platinum-trophy-ps5.mp3' : 'ps5-original-trophy.mp3';
        try {
          const bytes = await readFile(path.join(dataDir, 'trophy-sounds', name));
          if (bytes.length && bytes.length <= 1024 * 1024) {
            await notice.webContents.executeJavaScript('window.prepareTrophyMp3(' + JSON.stringify(bytes.toString('base64')) + ')');
          }
        } catch { /* Missing local audio uses the built-in Orbit chime. */ }
      }
      notice.showInactive();
      await notice.webContents.executeJavaScript('window.presentTrophy()');
      await new Promise(resolve => setTimeout(resolve, 5500));
      return true;
    } finally { if (!notice.isDestroyed()) notice.close(); }
  }
  return {
    sound(enabled) {
      if (typeof enabled === 'boolean') {
        writeFileSync(preference + '.tmp', JSON.stringify({ enabled }));
        renameSync(preference + '.tmp', preference);
        sound = enabled;
      }
      return sound;
    },
    enqueue(detail) {
      if (!detail || typeof detail.title !== 'string' || typeof detail.game !== 'string' ||
          !['bronze','silver','gold','platinum','steam'].includes(detail.tier)) return Promise.resolve(false);
      tail = tail.then(() => show(detail)).catch(error => { console.warn('Notification Orbit', error.message); return false; });
      return tail;
    }
  };
}
