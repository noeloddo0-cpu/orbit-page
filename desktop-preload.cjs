const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tracker', {
  play: {
    classicMedia: (action,input) => ipcRenderer.invoke('play:classic-media',action,input),
    init: () => ipcRenderer.invoke('play:init'),
    ready: () => ipcRenderer.invoke('play:ready'),
    sources: () => ipcRenderer.invoke('play:sources'),
    save: (key,value) => ipcRenderer.invoke('play:prefs',key,value),
    launch: (store,id) => ipcRenderer.invoke('play:launch-source',store,id),
    recent: rows => ipcRenderer.invoke('play:recent-tasks',rows),
    onBack: callback => ipcRenderer.on('play:back',()=>callback()),
    onCommand: callback => ipcRenderer.on('play:command',(_event,value)=>callback(value))
  },
  launchSteam: id => ipcRenderer.invoke('play:launch-steam', id),
  cyberpunkTrophies: () => ipcRenderer.invoke('play:cyberpunk-trophies'),
  minecraftTrophies: (key, action) => ipcRenderer.invoke('play:minecraft-trophies', key, action),
  trophySound: enabled => ipcRenderer.invoke('play:trophy-sound', enabled),
  trophyNotice: detail => ipcRenderer.invoke('play:trophy-notice', detail),
  trophyList: (key, rows) => ipcRenderer.invoke('play:trophy-list', key, rows),
  bigScreen: enable => ipcRenderer.invoke('play:big-screen', enable),
  controllerBatteries: () => ipcRenderer.invoke('play:controller-batteries'),
  consoleSounds: () => ipcRenderer.invoke('play:console-sounds'),
  gameAmbience: (id,action) => ipcRenderer.invoke('play:game-ambience',id,action),
  consoleAmbience: () => ipcRenderer.invoke('play:console-ambience'),
  onBigScreenExit: callback => ipcRenderer.on('play:big-screen-exited', () => callback()),
  checkUpdate: action => ipcRenderer.invoke('orbit:update',action),
  onUpdateState: callback => ipcRenderer.on('orbit:update-state',(_event,state)=>callback(state)),
  loadLibrary: () => ipcRenderer.invoke('data:load-library'),
  importConfig: () => ipcRenderer.invoke('config:import'),
  saveConfig: config => ipcRenderer.invoke('config:save', config),
  importEnv: () => ipcRenderer.invoke('config:import-env'),
  saveEnv: filePath => ipcRenderer.invoke('config:save-env', filePath),
  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),
  restoreBackup: name => ipcRenderer.invoke('data:restore',name),
  syncLibrary: (action,input) => ipcRenderer.invoke('data:sync',action,input),
  openBackupFolder: () => ipcRenderer.invoke('data:open-folder'),
  backupNow: () => ipcRenderer.invoke('data:backup-now'),
  verifyLatestBackup: () => ipcRenderer.invoke('data:verify-latest'),
  listBackups: () => ipcRenderer.invoke('data:list-backups'),
  miniMode: {
    get: () => ipcRenderer.invoke('orbit:mini-get'),
    set: on => ipcRenderer.invoke('orbit:mini-set', !!on),
    toggle: () => ipcRenderer.invoke('orbit:mini-toggle'),
    onChanged: cb => {
      const handler = (_event, on) => cb(!!on);
      ipcRenderer.on('orbit:mini-changed', handler);
      return () => ipcRenderer.removeListener('orbit:mini-changed', handler);
    }
  }
});
