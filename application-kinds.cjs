// Loaded by the desktop bridge and by the standalone library page.
const orbitApplications = (() => {
  const key = name => String(name || '').normalize('NFD').replace(/\p{M}/gu,'')
    .toLowerCase().replace(/[®™©]/g,'').replace(/\+/g,' plus ').replace(/[^a-z0-9]+/g,' ').trim();
  const names = new Set([
    'YouTube','YouTube Music','Netflix','Disney+','Twitch','Prime Video','Amazon Prime Video','Spotify',
    'Apple TV','Apple TV+','myCANAL','CANAL+','SONY PICTURES CORE','Crunchyroll','Paramount+',
    'HBO Max','Max','Plex','Plex Media Player','Jellyfin','Emby','Stremio','VLC','VLC media player','mpv',
    'Steam','SteamVR','Discord','Google','Wallpaper Engine','Lossless Scaling','OVR Toolkit','Crosshair X',
    'PlayStation VR2 App','Virtual Desktop Classic','Share Factory Studio',"PLAY'A VR Video Player",
    'HereSphere VR Video Player','SKYBOX VR Video Player','DeoVR Classic - VR Video Player','FlatVR','RecompLauncher'
  ].map(key));
  return { isApp(name, kind, legacyKind) {
    return kind === 'app' || legacyKind === 'app' || names.has(key(name));
  }};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = orbitApplications;

