import path from 'node:path';
import { access, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { installedSteamGames } from './steam-local.mjs';

export const shortcuts = ['', 'Ctrl+Alt+Space', 'Ctrl+Shift+F12', 'Alt+Shift+P'];

const runFile = promisify(execFile);
let gogEntries, gogExpires = 0;
function cachedGogRegistry() {
  if (!gogEntries || Date.now() >= gogExpires) {
    gogExpires = Date.now() + 60000;
    gogEntries = gogRegistry();
  }
  return gogEntries;
}
async function gogRegistry() {
  if (process.platform !== 'win32') return [];
  const command = `[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    $games=Get-ChildItem -LiteralPath 'HKLM:\\SOFTWARE\\GOG.com\\Games','HKLM:\\SOFTWARE\\WOW6432Node\\GOG.com\\Games' -ErrorAction SilentlyContinue |
      Get-ItemProperty | Select-Object PSChildName,gameName,path,exe
    ConvertTo-Json -Compress -InputObject @($games | Where-Object { $_ })`;
  try {
    const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const { stdout } = await runFile(powershell,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:4000});
    return JSON.parse(stdout);
  } catch { return []; }
}

export async function installedSources(manifests = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'), steam = installedSteamGames, gog = cachedGogRegistry) {
  const sources = steam().map(game => ({ store: 'Steam', id: String(game.appId), name: game.name }));
  let files = [];
  try { files = await readdir(manifests); } catch { /* Epic is optional. */ }
  for (const file of files.filter(name => name.endsWith('.item'))) {
    try {
      const item = JSON.parse((await readFile(path.join(manifests, file), 'utf8')).replace(/^\uFEFF/, ''));
      if (item.bIsIncompleteInstall || !item.DisplayName || !item.InstallLocation || !item.LaunchExecutable || !/^[\w.-]{1,150}$/.test(item.AppName) || (item.MainGameAppName && item.MainGameAppName !== item.AppName)) continue;
      await access(path.join(item.InstallLocation, item.LaunchExecutable));
      sources.push({ store: 'Epic', id: item.AppName, name: item.DisplayName });
    } catch { /* Un manifeste incomplet peut être en cours de mise à jour. */ }
  }
  const seen=new Set();
  for(const entry of await gog()){
    const id=entry.PSChildName;
    if(!/^\d+$/.test(id)||seen.has(id)||!entry.gameName||!entry.path||!entry.exe)continue;
    const executable=path.resolve(entry.path,entry.exe);
    const relative=path.relative(entry.path,executable);
    if(!path.isAbsolute(entry.path)||path.isAbsolute(relative)||relative.startsWith('..')||path.extname(executable).toLowerCase()!=='.exe')continue;
    try { if(!(await stat(executable)).isFile())continue; } catch { continue; }
    sources.push({store:'GOG',id,name:entry.gameName,executable});
    seen.add(id);
  }
  return sources;
}

export function bindPlayDesktop({app, ipcMain, globalShortcut, shell, dataDir, fromLibrary, showLibrary, getWindow, here, inventory=installedSources}) {
  const prefsPath = path.join(dataDir, 'play-navigation.json');
  let prefs = {}, saved = Promise.resolve(), currentShortcut = '', rendererReady = false;
  const gameArgument = /^--orbit-game=(Steam|Epic|GOG):[\w.-]+$/;
  let pending = process.argv.find(a => gameArgument.test(a))?.slice(13);
  function command(value) {
    if (!value) return;
    pending = value;
    showLibrary();
    if (rendererReady && getWindow()) {
      getWindow().webContents.send('play:command', pending);
      pending = undefined;
    }
  }
  function register(value) {
    if (currentShortcut === value) return true;
    if (value && !globalShortcut.register(value, () => command('palette'))) return false;
    if (currentShortcut) globalShortcut.unregister(currentShortcut);
    currentShortcut = value;
    return true;
  }
  const initialized = readFile(prefsPath, 'utf8').then(raw => { prefs = JSON.parse(raw) || {}; }).catch(() => {}).then(() => {
    register(shortcuts.includes(prefs.shortcut) ? prefs.shortcut : shortcuts[1]);
  });
  function handle(channel, fn) {
    ipcMain.handle('play:'+channel, async (event,...args) => {
      if (!fromLibrary(event)) return {ok:false};
      await initialized;
      return fn(...args);
    });
  }
  handle('init', async () => ({prefs:{...prefs,shortcut:currentShortcut}, sources:await inventory()}));
  handle('ready', () => { rendererReady = true; const value = pending; pending = undefined; return value || ''; });
  handle('sources', () => inventory());
  handle('prefs', (key,value) => {
    const allowed = ['shortcut','startup','aliases','preferred','views'];
    if (!allowed.includes(key) || JSON.stringify(value ?? null).length > 80000) return {ok:false};
    const work = saved.then(async () => {
      const oldShortcut = currentShortcut;
      if (key === 'shortcut' && (!shortcuts.includes(value) || !register(value))) return {ok:false};
      const next = {...prefs,[key]:value};
      try { await writeFile(prefsPath+'.tmp',JSON.stringify(next),'utf8'); await rename(prefsPath+'.tmp',prefsPath); prefs=next; return {ok:true}; }
      catch { if (key === 'shortcut') register(oldShortcut); return {ok:false}; }
    });
    saved = work.catch(() => {});
    return work;
  });
  handle('launch-source', async (store,id) => {
    const game = (await inventory()).find(g => g.store === store && g.id === id);
    if (!game) return {ok:false,missing:true};
    try {
      if(store==='GOG')return {ok:!(await shell.openPath(game.executable))};
      await shell.openExternal(store === 'Steam' ? 'steam://run/'+game.id : 'com.epicgames.launcher://apps/'+encodeURIComponent(game.id)+'?action=launch&silent=true');
      return {ok:true};
    } catch { return {ok:false}; }
  });
  handle('recent-tasks', async rows => {
    if (process.platform !== 'win32' || !Array.isArray(rows)) return false;
    const tasks = rows.slice(0,5).filter(g => ['Steam','Epic','GOG'].includes(g.store) && /^[\w.-]{1,150}$/.test(g.id) && typeof g.name==='string').map(g => ({
      program:process.execPath, arguments:(app.isPackaged ? '' : '"'+here+'" ')+'--orbit-game='+g.store+':'+g.id,
      title:g.name.slice(0,100), description:'Lancer avec '+g.store, iconPath:process.execPath, iconIndex:0
    }));
    return app.setUserTasks(tasks);
  });
  app.on('second-instance', (_event, argv) => command(argv.find(a => gameArgument.test(a))?.slice(13)));
  app.on('will-quit', () => { if (currentShortcut) globalShortcut.unregister(currentShortcut); });
}
