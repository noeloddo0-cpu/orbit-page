(()=>{
"use strict";
const screen = document.getElementById("launcher-screen");
const homeView = document.getElementById("op-home-view");
const libraryView = document.getElementById("op-library-view");
const hero = document.getElementById("op-hero");
const shelves = document.getElementById("op-shelves");
const weekBox = document.getElementById("op-week");
const grid = document.getElementById("op-grid");
const status = document.getElementById("op-status");
const search = document.getElementById("op-search");
const filters = document.getElementById("op-filters");
const advancedBox = document.getElementById("op-advanced");
const scene=window.createDesktopGallery({
  api:bridge,details:g=>detailsFor(g),sources:g=>sourcesFor(g),openGame:openDossier,
  active:()=>screen.classList.contains('on')&&!bigScreen.active(),
  refresh:()=>{homeSignature='';render()}
});
let currentTab = "home", currentFilter = "all";
const statusNames = ["En cours", "En pause", "À faire", "Terminé", "Abandonné", "Neutre"];
const normalize = value => String(value || "").toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, "").replace(/[®™©]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
const isFavoriteGame = (game, state) => Boolean(game) && ((state?.favorites || []).some(value => String(value) === String(game.id)) || (state?.favorites || []).includes(normalize(game.n)));
const byId = id => document.getElementById(id);
function bridge() { return window.__orbitLauncherBridge; }
function data() { return bridge()?.getData?.() || { games: [], recent: [], favorites: [], sessions: [], films: [], recap: {}, session: null }; }
const detailsFor = game => bridge()?.detailsFor?.(game.n) || {};

// Classic launcher only. Read the current position before replacing a filtered grid.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motionOut = 'cubic-bezier(.23,1,.32,1)';
const runningMotion = new Map();
function enterClassic(element, from, duration = 300, delay = 0) {
  if (!element || reducedMotion.matches || !element.isConnected) return;
  runningMotion.get(element)?.cancel();
  const animation = element.animate([from, {transform:'none',opacity:1}], {
    duration, delay, easing:motionOut, fill:'backwards'
  });
  runningMotion.set(element, animation);
  const release = () => {
    if (runningMotion.get(element) === animation) runningMotion.delete(element);
  };
  animation.onfinish = animation.oncancel = release;
}
reducedMotion.addEventListener('change', () => {
  for (const animation of runningMotion.values()) animation.cancel();
});

function visibleCards() {
  const visible = new Map();
  if (reducedMotion.matches || !grid.getClientRects().length) return visible;
  for (const card of grid.children) {
    const rect = card.getBoundingClientRect();
    if (rect.top >= innerHeight) break;
    if (rect.bottom <= 0) continue;
    const id = card.querySelector('[data-game-id]')?.dataset.gameId;
    if (id) visible.set(id, {card, rect});
  }
  return visible;
}

function moveCards(previous) {
  let index = 0;
  for (const [id, {card, rect}] of visibleCards()) {
    const old = previous.get(id)?.rect;
    if (old) {
      const dx = old.left - rect.left, dy = old.top - rect.top;
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;
      // A long diagonal would cross other titles. Keep large reorders in their new cells.
      if (Math.abs(dx) > rect.width * .35 || Math.abs(dy) > rect.height * .35) {
        enterClassic(card, {transform:'translateY(' + Math.sign(dy) * 8 + 'px)', opacity:.35}, 200);
      } else {
        enterClassic(card, {transform:'translate(' + dx + 'px,' + dy + 'px)', opacity:.8});
      }
    } else {
      enterClassic(card, {transform:'translateY(14px)', opacity:0}, 300, Math.min(index++, 5) * 30);
    }
  }
}

// Native buttons activated by controller or keyboard receive a click without a pointer press.
const pressTimers = new WeakMap();
document.addEventListener('click', event => {
  if (event.detail || reducedMotion.matches || !screen.classList.contains('on')) return;
  const control = event.target.closest('button,summary');
  if (!control?.closest('#op-home-view,#op-library-view,#op-game-page,#op-palette,#op-nav-dialog,#op-year,#op-studio,#play-editor,.op-topbar')) return;
  if (control.closest('#op-big') || control.disabled) return;
  clearTimeout(pressTimers.get(control));
  control.classList.add('op-pressed');
  pressTimers.set(control, setTimeout(() => control.classList.remove('op-pressed'), 120));
}, true);

const homeMenu=homeView.querySelector('.op-home-menu');
homeMenu.addEventListener('click',event=>{if(event.target.closest('button'))homeMenu.open=false;});
document.addEventListener('pointerdown',event=>{if(homeMenu.open && !homeMenu.contains(event.target))homeMenu.open=false;});
homeMenu.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();homeMenu.open=false;homeMenu.querySelector('summary').focus();}
});
let activePage=null,pagePosition=null,disposePage=null;
const tabPositions=new Map();
function setTab(tab, focusSearch = false) {
  if(activePage)closeGamePage();
  const changed=currentTab!==tab;
  if(changed)tabPositions.set(currentTab,rememberPosition());
  if(tab!=="home")scene.stop();
  currentTab = tab === "library" ? "library" : "home";
  homeView.classList.toggle("op-hidden", currentTab !== "home");
  libraryView.classList.toggle("op-hidden", currentTab !== "library");
  document.querySelectorAll("[data-op-tab]").forEach(button => button.setAttribute("aria-current", button.dataset.opTab === currentTab ? "page" : "false"));
  render();
  if(currentTab==='home')scene.resume();
  if(changed){const previous=tabPositions.get(currentTab);if(previous)restorePosition(previous);else screen.scrollTop=0;}
  if (changed) {
    const view = currentTab === 'home' ? homeView : libraryView;
    enterClassic(view, {opacity:.45, transform:currentTab === 'home' ? 'translateX(-12px)' : 'translateX(12px)'});
  }
  if (focusSearch) search.focus({ preventScroll: true });
}

/* ---------- Fiche personnelle : note, mini-critique, jaquette ---------- */
const editor = byId('play-editor');
let editingName = '', searchVersion = 0;
function openPersonal(game) {
  editingName = game.n;
  const details = detailsFor(game);
  byId('play-editor-title').textContent = game.n;
  byId('play-kind').value = details.kind || 'game';
  byId('play-note').value = details.note || '';
  byId('play-platforms').value = (details.platforms || []).join(', ');
  byId('play-tags').value = (details.collections || []).join(', ');
  byId('play-rating').value = String(Number(details.rating) || 0);
  byId('play-review').value = details.review || '';
  byId('play-cover-query').value = game.n;
  byId('play-results').replaceChildren();
  byId('play-message').textContent = '';
  byId('play-image').value = '';
  editor.showModal();
}
window.addEventListener('orbit:personal-game', e => openPersonal(e.detail));
byId('play-close').onclick = () => editor.close();
editor.addEventListener('close', () => { editingName = ''; searchVersion++; });
editor.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); editor.close(); } });
const splitTags = text => [...new Set(text.split(',').map(s => s.trim()).filter(Boolean))];
async function savePlay(url, options, success) {
  const name = editingName;
  try {
    const response = await fetch(url, options), result = await response.json();
    if (!response.ok) throw Error(result.error || 'Enregistrement impossible.');
    if (name === editingName) byId('play-message').textContent = success;
  } catch (error) { if (name === editingName) byId('play-message').textContent = error.message; }
}
byId('play-form').onsubmit = async event => {
  event.preventDefault();
  const details = {
    kind: byId('play-kind').value,
    note: byId('play-note').value,
    collections: splitTags(byId('play-tags').value),
    platforms: splitTags(byId('play-platforms').value),
    rating: Math.max(0, Math.min(5, Number(byId('play-rating').value) || 0)),
    review: byId('play-review').value,
  };
  await savePlay('/api/play/details', {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({name:editingName,details})}, 'Fiche enregistrée.');
};
function savePortrait(bytes, steamId) {
  const params = new URLSearchParams({name: editingName});
  if (steamId) params.set('steam', steamId);
  byId('play-message').textContent = 'Enregistrement de la jaquette…';
  return savePlay('/api/play/portrait?' + params, {method:'PUT', body:bytes}, 'Jaquette enregistrée dans Orbit Play.');
}
byId('play-image').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 8*1024*1024) { byId('play-message').textContent = 'L’image doit faire moins de 8 Mo.'; return; }
  savePortrait(file);
};
byId('play-search-form').onsubmit = async e => {
  e.preventDefault();
  const version = ++searchVersion, results = byId('play-results'), msg = byId('play-message');
  results.replaceChildren(); msg.textContent = 'Recherche en cours…';
  try {
    const response = await fetch('/api/search-games?name='+encodeURIComponent(byId('play-cover-query').value));
    if (!response.ok) throw Error();
    const {results: choices} = await response.json();
    if (version !== searchVersion) return;
    for (const choice of choices.filter(c=>/^\d{1,10}$/.test(String(c.appId)))) {
      const b = document.createElement('button'), img = document.createElement('img'), title = document.createElement('span');
      b.type='button'; b.className='btn'; img.alt=''; img.src='https://cdn.cloudflare.steamstatic.com/steam/apps/'+choice.appId+'/library_600x900.jpg';
      img.onerror=()=>img.hidden=true; title.textContent=choice.name; b.append(img,title);
      b.onclick=()=>savePortrait(null,choice.appId); results.append(b);
    }
    msg.textContent=results.childElementCount?'Choisis la jaquette du bon jeu.':'Aucun résultat Steam. Tu peux importer une image.';
  } catch { if(version===searchVersion) msg.textContent='Recherche indisponible.'; }
};

/* ---------- Actions ---------- */
function action(label, onClick) {
  const b=document.createElement('button'); b.type='button'; b.className='op-action-link'; b.textContent=label; b.onclick=onClick; return b;
}
const nativePlay = window.tracker?.play;
const prefKey = 'orbit-play-navigation-v1';
let prefs = {startup:'gallery', aliases:{}, preferred:{}, views:[]};
let sourceIndex = new Map(), steamIndex = new Map(), inventoryReady = false;
const launches = new Map();
function indexSources(entries) {
  sourceIndex = new Map(); steamIndex = new Map();
  for (const entry of entries) {
    const key = normalize(entry.name);
    if (!sourceIndex.has(key)) sourceIndex.set(key, []);
    sourceIndex.get(key).push(entry);
    if (entry.store === 'Steam') steamIndex.set(entry.id,entry);
  }
  inventoryReady = true;
}
function sourcesFor(game) {
  const detail=detailsFor(game);
  if(detail.kind==='app') return [];
  const sources=[...(sourceIndex.get(normalize(game.n)) || [])];
  const id=String(detail.installedId || detail.steamAppId || '');
  const steam=steamIndex.get(id);
  if(steam && !sources.some(s=>s.store==='Steam' && s.id===id)) sources.unshift(steam);
  if(!inventoryReady && detail.installedId) sources.push({store:'Steam',id:String(detail.installedId),name:game.n});
  const preferred=prefs.preferred?.[normalize(game.n)];
  return sources.sort((a,b)=>Number(b.store===preferred)-Number(a.store===preferred));
}
function inCollection(game) { return sourcesFor(game).length>0; }
// Une même installation peut être rattachée à deux entrées importées.
function installedCollection(state) {
  const claimed=new Set();
  return (state.games||[]).filter(game=>{
    const ids=sourcesFor(game).map(s=>s.store+':'+s.id);
    if(!ids.length || ids.some(id=>claimed.has(id)))return false;
    ids.forEach(id=>claimed.add(id));return true;
  });
}
function canLaunch(game) { return inCollection(game) && !!(nativePlay || window.tracker?.launchSteam); }
async function savePref(key,value) {
  try {
    if(nativePlay && !(await nativePlay.save(key,value))?.ok) throw Error();
    const next={...prefs,[key]:value};
    if(!nativePlay) localStorage.setItem(prefKey,JSON.stringify(next));
    prefs=next;
    return true;
  } catch { bridge()?.notify?.(key==='shortcut'?'Ce raccourci est indisponible. Essaie une autre combinaison.':'Enregistrement impossible.'); return false; }
}
function nearWord(a,b) {
  if(a.length<4 || Math.abs(a.length-b.length)>1) return false;
  let i=0,j=0,changes=0;
  while(i<a.length && j<b.length) {
    if(a[i]===b[j]) {i++;j++;continue;}
    if(++changes>1)return false;
    if(a.length===b.length && a[i]===b[j+1] && a[i+1]===b[j]) {i+=2;j+=2;continue;}
    if(a.length>=b.length)i++;
    if(b.length>=a.length)j++;
  }
  return changes+(a.length-i)+(b.length-j)<=1;
}
const searchText=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function searchRank(game,query) {
  const key=searchText(game.n), q=searchText(query);
  if(!q)return 1;
  let rank=0;
  const aliases=prefs.aliases?.[normalize(game.n)];
  for(const title of [key,...(Array.isArray(aliases)?aliases:[]).map(searchText)]) {
    const words=title.split(' ');
    if(title===q) return 5;
    if(title.startsWith(q))rank=Math.max(rank,4);
    else if(title.includes(q)||words.map(w=>w[0]).join('').startsWith(q))rank=Math.max(rank,3);
    else if(q.split(' ').every(part=>words.some(word=>word.startsWith(part)||nearWord(part,word))))rank=Math.max(rank,2);
  }
  return rank;
}
function recentPlayable(state) {
  const games=installedCollection(state).filter(canLaunch), byName=new Map(games.map(g=>[normalize(g.n),g]));
  const history=[...(state.recent||[]),...(state.sessions||[]).map(s=>({name:s.game,at:s.end||s.start}))];
  if(state.session)history.push({name:state.session.name,at:state.session.start});
  return [...new Set(history.sort((a,b)=>b.at-a.at).map(r=>byName.get(normalize(r.name))).filter(Boolean))];
}
function notificationKey(){return 'orbit-desktop-launch-log-'+(bridge()?.consoleProfile?.().active||'main');}
function launchLog(){try{const rows=JSON.parse(localStorage.getItem(notificationKey())||'[]');return Array.isArray(rows)?rows:[];}catch{return [];}}
function reportLaunch(game,text,retry=false) {
  if(screen.classList.contains('on') && !bigScreen.active()){
    try{localStorage.setItem(notificationKey(),JSON.stringify([{at:Date.now(),text},...launchLog()].slice(0,40)));}catch{}
  }
  bigScreen.report(game,text,retry);
  const bar=byId('op-launch-result');
  bar.hidden=false;bar.replaceChildren(node('span','',text));
  if(retry)bar.append(action('Réessayer',()=>launchGame(game)));
  bar.append(action('Fermer',()=>{bar.hidden=true;}));
  if(!screen.classList.contains('on') || byId('op-game-layer').open)bridge()?.notify?.(text);
}
function checkLaunches() {
  const session=data().session;
  if(!session || session.source==='manual')return;
  const key=normalize(session.name),pending=launches.get(key);
  if(!pending)return;
  clearTimeout(pending.timer);launches.delete(key);
  reportLaunch(pending.game,'En jeu · '+pending.game.n);
}
async function launchGame(game,control,requested,recordOnDispatch=true) {
  const key=normalize(game.n);
  if(launches.has(key)){bridge()?.notify?.('Lancement déjà demandé pour '+game.n+'.');return;}
  if(!canLaunch(game))return;
  const pending={game,timer:0};launches.set(key,pending);
  if(control)control.disabled=true;
  try {
    let sources=sourcesFor(game);
    if(requested) sources=sources.sort((a,b)=>Number(b.store===requested)-Number(a.store===requested));
    for(const source of sources) {
      reportLaunch(game,'Ouverture de '+game.n+' avec '+source.store+'…');
      const result=nativePlay ? await nativePlay.launch(source.store,source.id) : await window.tracker.launchSteam(Number(source.id));
      if(!result?.ok){if(result?.missing)continue;break;}
      scene.stories.silence();scene.launched(game);
      if(recordOnDispatch)bridge().played(game.id);
      if(launches.get(key)!==pending){updateTasks();return;}
      reportLaunch(game,'Lancement transmis à '+source.store+' · En attente de détection');
      pending.timer=setTimeout(()=>{
        if(launches.get(key)!==pending)return;
        launches.delete(key);reportLaunch(game,'Lancement non confirmé pour '+game.n+'.',true);
      },20000);
      updateTasks();checkLaunches();return;
    }
    throw Error();
  } catch {
    launches.delete(key);reportLaunch(game,'Impossible de lancer '+game.n+'. Vérifie son installation.',true);
  } finally {if(control)control.disabled=false;}
}
function addPlayActions(item,game) {
  const actions=node('div','op-card-actions');
  if(canLaunch(game)){
    const play=action('Jouer',()=>launchGame(game,play));
    play.classList.add('op-row-play');
    play.setAttribute('aria-label','Jouer à '+game.n);
    actions.append(play);
  }
  const more=action('⋯',()=>gameOptions(game));
  more.setAttribute('aria-label','Options de '+game.n);actions.append(more);item.append(actions);
}

/* ---------- Navigation et fiche ---------- */
let warmTimer;
const desktopSteamId = game => sourcesFor(game).find(s => s.store === 'Steam')?.id;
let desktopMedia, lastWarm = -Infinity, firstArtwork;
function prepareFirstFrame(){
  if(!bridge()||!inventoryReady||bigScreen.active()||screen.classList.contains('on'))return;
  const state=data();
  const game=state.games.find(g=>pinnedGame&&String(g.id)===pinnedGame&&inCollection(g))||recentPlayable(state)[0];
  if(!game)return;
  const src=scene.visuals.url(game,'hero')||desktopMedia?.customBackground(game)||bridge().coverFor(game.n)||bridge().portraitFor(game.n);
  if(!src?.startsWith('/')||src===firstArtwork?.getAttribute('src'))return;
  const img=firstArtwork=new Image();
  img.alt='';img.fetchPriority='high';img.src=src;
  img.decode().catch(()=>{if(firstArtwork===img)firstArtwork=null});
  setTimeout(()=>{if(firstArtwork===img)firstArtwork=null},20000);
}
function prepareDesktop() {
  if (!bridge() || bigScreen.active() || performance.now() - lastWarm < 1800) return;
  lastWarm = performance.now();
  if(!firstArtwork)prepareFirstFrame();
  import('/desktop-game-page.mjs').then(async module => {
    desktopMedia = module;
    const updated = module.refreshArtworkIndex();
    const state = data();
    const game = state.games.find(g => pinnedGame && String(g.id) === pinnedGame && inCollection(g))
      || recentPlayable(state)[0];
    if (game) module.warmArtwork(game, bridge(), desktopSteamId(game));
    if (await updated && screen.classList.contains('on') && !bigScreen.active()) {
      homeSignature = '';
      render();
    }
  }).catch(() => { /* The individual image requests remain available. */ });
}
function primeGameArt(item, game) {
  let timer;
  const cancel = () => clearTimeout(timer);
  const intent = () => {
    clearTimeout(warmTimer);
    timer = warmTimer = setTimeout(async () => {
      if (!item.isConnected || document.hidden || !item.getClientRects().length || bigScreen.active()) return;
      try {
        const module = await import('/desktop-game-page.mjs');
        if (item.isConnected) module.warmArtwork(game, bridge(), desktopSteamId(game));
      } catch { /* Opening the page remains independent of speculative loading. */ }
    }, 110);
  };
  item.addEventListener('pointerenter', intent);
  item.addEventListener('pointerleave', cancel);
  item.addEventListener('focusin', intent);
  item.addEventListener('focusout', cancel);
}
function showGameDetail(game){openDossier(game);}
// A banner can be the only image available for a local, Epic or GOG game.
// Keep this fallback specific to desktop cards, not the shared console art loader.
const jacketUrls = game => [...new Set([scene.visuals.url(game,'grid'), bridge().portraitFor(game.n), bridge().coverFor(game.n),
  desktopMedia?.customBackground(game)].filter(Boolean))];
const spareCovers = new Map();
let coverBatch = 0, releaseCovers;
function warmFirstRows(games) {
  const generation = ++coverBatch;
  const queue = [...new Set(games.slice(0, 14).map(g => jacketUrls(g)[0]))]
    .filter(url => url?.startsWith('/covers/') && !spareCovers.has(url));
  if (!queue.length) return;
  requestIdleCallback(() => {
    async function worker() {
      while (queue.length && generation === coverBatch && !document.hidden &&
        currentTab === 'home' && !activePage && screen.classList.contains('on') && !bigScreen.active()) {
        const url = queue.shift();
        const img = new Image();
        img.fetchPriority = 'low';
        img.src = url;
        try { await img.decode(); } catch { continue; }
        if (generation !== coverBatch || img.naturalWidth * img.naturalHeight > 1200000) continue;
        spareCovers.set(url, img);
        if (spareCovers.size > 14) spareCovers.delete(spareCovers.keys().next().value);
        clearTimeout(releaseCovers);
        releaseCovers = setTimeout(() => spareCovers.clear(), 20000);
      }
    }
    void worker();
    void worker();
  });
}
function desktopCover(parent, game, missing, eager, previous) {
  scene.jacket(parent,game);
  const urls = jacketUrls(game);
  if (!urls.length) { missing(); return; }
  const signature = JSON.stringify(urls);
  const reuse = previous?.naturalWidth && previous.dataset.coverKey === signature;
  const img = (reuse && previous) || spareCovers.get(urls[0]) || new Image();
  if (spareCovers.get(urls[0]) === img) spareCovers.delete(urls[0]);
  img.dataset.coverKey = signature;
  img.alt = '';
  img.loading = eager ? 'eager' : 'lazy';
  img.fetchPriority = eager ? 'high' : 'auto';
  img.decoding = 'async';
  parent.prepend(img);
  const display = () => {
    img.onload = img.onerror = null;
    if (img.naturalWidth > img.naturalHeight && parent.classList.contains('op-card-button')) {
      parent.classList.add('op-banner-card');
      parent.style.setProperty('--op-banner', 'url(' + JSON.stringify(img.src) + ')');
    }
    img.style.visibility = '';
  };
  if (img.naturalWidth) { display(); return; }
  img.style.visibility = 'hidden';
  img.onload = display;
  img.onerror = () => {
    if (urls.length) { img.src = urls.shift(); return; }
    img.onload = img.onerror = null;
    img.remove();
    missing();
  };
  img.src = urls.shift();
}
function card(game, tools, eager = false, previous) {
  const item = document.createElement("article"); item.className = "op-card";
  primeGameArt(item,game);
  const button = document.createElement("button"); button.type = "button"; button.className = "op-card-button";
  button.dataset.gameId = String(game.id);
  button.setAttribute("aria-label", "Ouvrir la fiche de "+game.n);
  desktopCover(button, game, () => {
    const initial = document.createElement("span");
    initial.className = "op-card-fallback";
    const words=game.n.match(/[\p{L}\p{N}]+/gu)||[];
    const initials=words.slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase('fr');
    const ink=Array.from(game.n).reduce((sum,c)=>(sum*31+c.codePointAt(0))>>>0,0)%360;
    initial.style.setProperty('--cover-hue',String(ink));
    initial.append(node('b','',initials||'—'),node('small','',game.n));
    button.prepend(initial);
  }, eager, previous);
  const shade = document.createElement("span"); shade.className = "op-card-shade";
  const badge = document.createElement("span"); badge.className = "op-card-status"; badge.textContent = statusNames[game.s] ?? statusNames[5];
  const copy = document.createElement("span"); copy.className = "op-card-copy";
  const title = action(game.n,()=>openDossier(game)); title.className="op-card-title";
  const icon=scene.visuals.url(game,'icon');
  if(icon){const img=new Image();img.loading='lazy';img.className='op-game-icon';img.alt='';img.onerror=()=>img.remove();img.src=icon;title.prepend(img);}
  title.dataset.detailId=String(game.id);title.setAttribute("aria-label","Dossier de "+game.n);
  const time = document.createElement("span"); time.className = "op-card-hours"; time.textContent = bridge()?.formatTime?.(Number(game.m) || 0) || "0 h";
  copy.append(title, time); button.append(badge); item.append(copy);
  const trophy = window.orbitDesktopTrophies.forGame(bridge(), game.n), rating = Number(detailsFor(game).rating) || 0;
  if ((trophy?.ok && Number(trophy.total)) || rating) {
    const badges = document.createElement("span"); badges.className = "op-card-badges";
    if (trophy?.ok && Number(trophy.total)) {
      const t = document.createElement("span"); t.className = "op-card-trophies"; t.textContent = "🏆 " + (Number(trophy.unlocked)||0) + "/" + (Number(trophy.total)||0); t.title = 'Trophées · ' + trophy.percent + ' %'; badges.append(t);
    }
    if (rating) { const r = document.createElement("span"); r.className = "op-card-rating"; r.textContent = "★ " + rating.toLocaleString("fr-FR") + "/5"; r.title = "Ma note"; badges.append(r); }
    button.append(badges);
  }
  button.addEventListener("click", () => showGameDetail(game,button)); item.prepend(button);
  if (tools) { item.classList.add("op-library-card"); addPlayActions(item,game); }
  return item;
}
function showCollection(filter="all", sort="name", focusSearch=false) {
  currentFilter=filter;
  search.value="";
  byId("op-sort").value=sort;
  coopFilter?.reset();
  setTab("library",focusSearch);
  screen.scrollTop=0;
  if(!focusSearch)screen.querySelector('[data-op-tab="library"]').focus({preventScroll:true});
}
function makeShelf(title, games, fragment, browse) {
  if (!games.length) return;
  const section = document.createElement("section"); section.className = "op-shelf";
  const head = document.createElement("div"); head.className = "op-shelf-head";
  const heading = document.createElement("h2"); heading.textContent = title;
  const link=action("Tout voir",browse);link.className="op-shelf-link";link.setAttribute("aria-label","Tout voir · "+title);
  head.append(heading, link);
  const track = document.createElement("div"); track.className = "op-track";
  games.slice(0, 8).forEach(game => track.append(card(game,true)));
  section.append(head, track); fragment.append(section);
}
function node(tag,cls,text=""){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
}
function button(label,key,handler,cls="op-button"){
  const b=action(label,()=>handler(b));b.className=cls;b.dataset.homeAction=key;return b;
}
function lastPlayed(at){
  if(!at)return "";
  const date=new Date(at);
  if(!Number.isFinite(+date))return "";
  const today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);
  if(date.toDateString()===today.toDateString())return "Aujourd’hui";
  if(date.toDateString()===yesterday.toDateString())return "Hier";
  return date.toLocaleDateString("fr-FR",{day:"numeric",month:"short",...(date.getFullYear()!==today.getFullYear()?{year:"numeric"}:{})});
}
function recentChooser(recent,featured) {
  const rail=node("section","op-recent"),title=node("h2","","Dernières parties");
  const list=node("div","op-recent-games");
  for(const {game,at} of recent){
    const name=normalize(game.n);
    const pick=button("","recent-"+name,()=>{
      selectedName=name;openDossier(game);
    },"op-recent-pick");
    primeGameArt(pick,game);
    pick.setAttribute("aria-pressed",String(game.id===featured.id));
    const cover=node("span","op-recent-art");
    desktopCover(cover,game,()=>{cover.textContent=game.n.trim().slice(0,1);},list.childElementCount < 6);
    const copy=node("span","op-recent-copy");copy.append(node("strong","",game.n),node("small","",at?lastPlayed(at):installedLabel(game)));
    pick.append(cover,copy);list.append(pick);
  }
  rail.append(title,list);return rail;
}

/* ---------- Données de jeu et suggestions ---------- */
function sessionMs(session){
  return Math.max(0, Number(session?.durationMs) || Number(session?.minutes)*60000 || (session?.end ? Number(session.end)-Number(session.start) : 0));
}
function sessionOverlap(session,start,end){
  const from=Number(session.start)||0,to=session.live?Date.now():(Number(session.end)||from+sessionMs(session));
  return Math.max(0,Math.min(to,end)-Math.max(from,start));
}
function mondayStart(now=Date.now()){
  const date=new Date(now);date.setHours(0,0,0,0);date.setDate(date.getDate()-((date.getDay()+6)%7));return date.getTime();
}
function queueNames(state){return Array.isArray(state.recap?.queue)?state.recap.queue:[];}
function queueGames(state){
  const map=new Map((state.games||[]).map(game=>[normalize(game.n),game]));
  return queueNames(state).map(name=>map.get(normalize(name))).filter(Boolean);
}
function gameSessions(name,state){
  const key=normalize(name);
  return (state.sessions||[]).filter(session=>normalize(session.game)===key);
}
function playedThisWeek(name,state){
  const start=mondayStart(),end=Date.now(),key=normalize(name);
  if(state.session&&normalize(state.session.name)===key)return true;
  return (state.sessions||[]).some(session=>normalize(session.game)===key&&sessionOverlap(session,start,end)>0);
}
function smartCandidates(state,games,recent,live){
  const now=Date.now(),hour=new Date().getHours(),queue=queueNames(state).map(normalize);
  const lastSessions=new Map(),durations=new Map();
  for(const session of state.sessions||[]){
    const key=normalize(session.game);
    lastSessions.set(key,Math.max(lastSessions.get(key)||0,Number(session.end)||Number(session.start)||0));
    durations.set(key,(durations.get(key)||0)+sessionMs(session));
  }
  const allDurations=[...durations.values()].filter(Boolean);
  const globalAverage=allDurations.length?allDurations.reduce((a,b)=>a+b,0)/allDurations.length:45*60000;
  const dayOfYear=Math.floor((now-new Date(new Date(now).getFullYear(),0,0))/86400000);
  return games.map(game=>{
    const key=normalize(game.n),last=Math.max(Number(game.t)||0,lastSessions.get(key)||0);
    const queueIndex=queue.indexOf(key);
    let score=last?Math.max(0,140-Math.min(140,(now-last)/86400000*5)):0;
    if(game.s===0)score+=30; else if(game.s===1)score+=10;
    if(isFavoriteGame(game,state))score+=14;
    if(queueIndex>=0)score+=70-Math.min(45,queueIndex*8);
    if(!last&&!Number(game.m)){let seed=0;for(const ch of String(game.name||game.n||""))seed=(seed*31+ch.charCodeAt(0))%997;score+=6+(seed*37+dayOfYear)%17;}
    const average=durations.get(key)?durations.get(key)/Math.max(1,gameSessions(game.n,state).length):globalAverage;
    if(hour>=20||hour<3)score+=Math.min(20,average/60000/10);
    else score+=Math.max(0,14-average/60000/12);
    return {game,score,last,queueIndex,reason:queueIndex>=0?(queueIndex===0?"Prochain jeu de ta file":"Dans ta file d’attente"):last?["Dernière partie",lastPlayed(last)].filter(Boolean).join(" · "):game.s===2?"Suggestion du backlog":isFavoriteGame(game,state)?"Un de tes favoris":"À reprendre"};
  }).sort((a,b)=>b.score-a.score||a.game.n.localeCompare(b.game.n,"fr"));
}

/* ---------- Récap de la semaine ---------- */
function weekReport(state){
  const start=mondayStart(),end=Date.now(),now=new Date();
  const sessions=(state.sessions||[]).filter(session=>normalize(session.game)&&isGameName(state,session.game));
  const live=state.session?{game:state.session.name,start:state.session.start,live:true}:null;
  if(live)sessions.push(live);
  const byGame=new Map();let minutes=0,count=0;
  for(const session of sessions){
    const overlap=sessionOverlap(session,start,end);
    if(!overlap)continue;
    minutes+=overlap/60000;count++;
    const key=normalize(session.game);byGame.set(key,(byGame.get(key)||0)+overlap/60000);
  }
  let films=0;
  for(const item of state.films||[]){
    const dates=new Set([...(item.watchedDates||[]),item.watchedAt].filter(value=>/^\d{4}-\d{2}-\d{2}$/.test(value||"")));
    for(const day of dates)if(new Date(day+"T12:00:00")>=new Date(start))films++;
    for(const episode of item.episodeHistory||[])if(Number(episode.at)>=start)films++;
  }
  let trophies=0;
  for(const game of state.games||[]){const summary=bridge()?.trophyFor?.(game.n);if(summary?.ok)trophies+=Number(summary.unlockedThisWeek)||0;}
  const top=[...byGame].map(([key,value])=>({name:(state.games||[]).find(game=>normalize(game.n)===key)?.n||key,value})).sort((a,b)=>b.value-a.value).slice(0,6);
  return {start,end,sessions:count,minutes:Math.round(minutes),films,trophies,top,now};
}
function openReport(title,subtitle,stats,columns){
  let dialog=byId("op-year");
  if(!dialog){
    dialog=document.createElement("dialog");dialog.id="op-year";
    dialog.innerHTML='<div class="op-report"><header><div><h2></h2><p class="op-report-sub"></p></div><button class="op-report-close" type="button">Fermer</button></header><div class="op-report-grid"></div><div class="op-report-columns"></div></div>';
    document.body.append(dialog);
    dialog.querySelector(".op-report-close").onclick=()=>dialog.close();
    dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
  }
  dialog.querySelector("h2").textContent=title;
  dialog.querySelector(".op-report-sub").textContent=subtitle||"";
  const grid=dialog.querySelector(".op-report-grid");grid.replaceChildren();
  for(const [value,label] of stats){
    const box=document.createElement("div");box.className="op-report-stat";
    const b=document.createElement("b");b.textContent=value;const span=document.createElement("span");span.textContent=label;
    box.append(b,span);grid.append(box);
  }
  const cols=dialog.querySelector(".op-report-columns");cols.replaceChildren();
  for(const column of columns){
    const box=document.createElement("section");box.className="op-report-card";
    const h=document.createElement("h3");h.textContent=column.title;box.append(h);
    if(!column.rows.length){const empty=document.createElement("p");empty.textContent=column.empty||"Rien pour le moment.";empty.style.color="#a8b1b8";empty.style.fontSize="13px";box.append(empty);}
    for(const [label,value] of column.rows){
      const row=document.createElement("div");row.className="op-report-row";
      const span=document.createElement("span");span.textContent=label;const b=document.createElement("b");b.textContent=value;
      row.append(span,b);box.append(row);
    }
    cols.append(box);
  }
  if(!dialog.open)dialog.showModal();
}
function openWeekReport(state=data()){
  const report=weekReport(state);
  openReport("Ta semaine",
    "Du "+new Date(report.start).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})+" à aujourd’hui",
    [[bridge().formatTime(report.minutes),"Temps de jeu"],[String(report.sessions),"Sessions"],[String(report.trophies),"Trophées"],[String(report.films),"Films / épisodes"]],
    [{title:"Jeux de la semaine",rows:report.top.map(item=>[item.name,bridge().formatTime(Math.round(item.value))]),empty:"Aucune session cette semaine."},
     {title:"À retenir",rows:[["Sessions démarrées cette semaine",String(report.sessions)],["Trophées débloqués",String(report.trophies)],["Visionnages",String(report.films)]]}]);
}
function openYearReport(state=data()){
  const year=new Date().getFullYear(),start=new Date(year,0,1).getTime(),end=Date.now();
  const sessions=(state.sessions||[]).filter(session=>Number(session.start)>=start&&Number(session.start)<=end);
  if(state.session&&Number(state.session.start)>=start)sessions.push({...state.session,live:true});
  const byGame=new Map();let minutes=0,count=0;
  for(const session of sessions){
    const overlap=sessionOverlap(session,start,end);if(!overlap)continue;
    minutes+=overlap/60000;count++;
    const key=normalize(session.game);byGame.set(key,(byGame.get(key)||0)+overlap/60000);
  }
  let films=0,episodes=0,ratings=[];
  for(const item of state.films||[]){
    const dates=new Set([...(item.watchedDates||[]),item.watchedAt].filter(value=>/^\d{4}-\d{2}-\d{2}$/.test(value||"")));
    for(const day of dates)if(Number(day.slice(0,4))===year)films++;
    for(const episode of item.episodeHistory||[])if(new Date(episode.at).getFullYear()===year)episodes++;
    if(Number(item.rating)>0)ratings.push([item.title,Number(item.rating)]);
  }
  let trophies=0;
  for(const game of state.games||[]){const summary=bridge()?.trophyFor?.(game.n);if(summary?.ok)trophies+=Number(summary.unlockedThisYear)||0;}
  const top=[...byGame].map(([key,value])=>({name:(state.games||[]).find(game=>normalize(game.n)===key)?.n||key,value})).sort((a,b)=>b.value-a.value).slice(0,8);
  const best=ratings.sort((a,b)=>b[1]-a[1]).slice(0,6);
  openReport("Année Orbit "+year,"Ton année en jeux, trophées et images.",
    [[bridge().formatTime(Math.round(minutes)),"Temps de jeu"],[String(count),"Sessions"],[String(trophies),"Trophées"],[String(films+episodes),"Visionnages"]],
    [{title:"Jeux les plus joués",rows:top.map(item=>[item.name,bridge().formatTime(Math.round(item.value))]),empty:"Aucune session cette année."},
     {title:"Films et séries préférés",rows:best.map(([name,rating])=>[name,rating.toLocaleString("fr-FR")+" / 5"]),empty:"Aucune note cette année."}]);
}

/* ---------- File d’attente ---------- */
let queueExpanded=false;
function renderQueueShelf(state){
  const games=queueGames(state);
  if(!games.length)return null;
  const section=node("section","op-shelf op-queue-shelf");
  const head=node("div","op-shelf-head");
  const heading=node("h2","","À jouer ensuite");
  const tools=node("div","op-hub-links");
  const choose=action("Choisir pour moi",()=>chooseForMe(state));choose.className="op-shelf-link";
  const random=action("Mélanger",()=>shuffleQueue(state));random.className="op-shelf-link";
  tools.append(choose,random);head.append(heading,tools);
  const list=node("div","op-queue-list");
  const raw=queueNames(state);
  if(games.length>3){
    const toggle=button(queueExpanded?"Réduire":"Tout voir ("+games.length+")","queue-toggle",()=>{
      queueExpanded=!queueExpanded;homeSignature="";render();
    });
    tools.append(toggle);
  }
  (queueExpanded?games:games.slice(0,3)).forEach((game,displayIndex)=>{
    const rawIndex=raw.findIndex(name=>normalize(name)===normalize(game.n));
    if(rawIndex<0)return;
    const row=node("div","op-queue-row");row.draggable=true;row.dataset.queueIndex=String(rawIndex);
    const index=node("div","op-queue-index",String(rawIndex+1));
    const cover=action("",()=>showGameDetail(game,cover));
    cover.className="op-queue-cover";cover.setAttribute("aria-label","Fiche de "+game.n);
    primeGameArt(cover,game);
    desktopCover(cover,game,()=>{cover.textContent=game.n.slice(0,1);},displayIndex < 3);
    const copy=node("div","op-queue-copy");copy.append(node("b","",game.n),node("small","",[statusNames[game.s] ?? statusNames[5],bridge().formatTime(game.m||0),playedThisWeek(game.n,state)?"Joué cette semaine":""].filter(Boolean).join(" · ")));
    const open=document.createElement("button");open.type="button";open.textContent="Ouvrir";open.onclick=()=>showGameDetail(game,open);
    const remove=document.createElement("button");remove.type="button";remove.textContent="Retirer";remove.onclick=()=>bridge().queueRemove(game.id);
    row.append(index,cover,copy,open,remove);
    row.addEventListener("dragstart",event=>{row.classList.add("dragging");event.dataTransfer.setData("text/plain",String(rawIndex));event.dataTransfer.effectAllowed="move";});
    row.addEventListener("dragend",()=>row.classList.remove("dragging"));
    row.addEventListener("dragover",event=>{event.preventDefault();row.classList.add("drag-over");});
    row.addEventListener("dragleave",()=>row.classList.remove("drag-over"));
    row.addEventListener("drop",event=>{event.preventDefault();row.classList.remove("drag-over");const from=Number(event.dataTransfer.getData("text/plain"));bridge().queueMove(from,rawIndex);});
    list.append(row);
  });
  section.append(head,list);return section;
}
function chooseForMe(state){
  const queue=queueGames(state);
  const pool=(state.games||[]).filter(game=>detailsFor(game).kind!=="app"&&game.s===2);
  const pick=queue[0]||pool[Math.floor(Math.random()*pool.length)]||(state.games||[]).filter(game=>detailsFor(game).kind!=="app")[0];
  if(!pick)return;
  selectedName=normalize(pick.n);currentTab="home";bridge().notify("Orbit propose "+pick.n+".");setTab("home");screen.scrollTo({top:0,behavior:reducedMotion.matches?"instant":"smooth"});
}
function shuffleQueue(state){
  const games=queueGames(state);if(games.length<2)return;
  const shuffled=[...games].sort(()=>Math.random()-.5);
  for(let index=0;index<shuffled.length;index++){
    const from=queueNames(state).findIndex(name=>normalize(name)===normalize(shuffled[index].n));
    if(from>=0)bridge().queueMove(from,index);
  }
  bridge().notify("File mélangée.");
}

/* ---------- Accueil ---------- */
let selectedName="", homeSignature="", homeCandidates=[];
function isGameName(state,name){return (state.games||[]).some(game=>normalize(game.n)===normalize(name)&&detailsFor(game).kind!=="app");}
function trophyLine(game){
  const summary=bridge()?.trophyFor?.(game.n);
  if(!summary?.ok||!summary.next)return null;
  const line=node("p","op-trophy-next");
  line.append(document.createTextNode("Prochain trophée : "));
  const strong=node("b","",summary.next.title||"À découvrir");line.append(strong);
  if(summary.next.description)line.append(document.createTextNode(" — "+summary.next.description));
  return line;
}
const utilityName = /^(?:discord|lossless scaling|steamvr|wallpaper engine|ovr toolkit|crosshair x|recomplauncher)$/i;
const tonightLabels = {all:"Tous", solo:"Solo", local:"Coop locale", online:"Coop en ligne"};
let tonightMode = "all", tonightOffset = 0, modes = {}, modesMessage = "", modesRequest = 0;
let pinnedGame = localStorage.getItem("orbit-play-pinned") || "";

async function refreshModes(start) {
  const request = ++modesRequest;
  try {
    const response = await fetch("/api/steam/coop", {method:start ? "POST" : "GET", cache:"no-store"});
    if (!response.ok) throw Error();
    const result = await response.json();
    if (request !== modesRequest) return;
    modes = result.entries || {};
    modesMessage = result.problem || (result.running ? "Vérification des modes de jeu…" : "");
    if (result.running && tonightMode !== "all") setTimeout(() => {
      if (request === modesRequest) refreshModes(false);
    }, 2000);
  } catch {
    if (request !== modesRequest) return;
    modesMessage = "Les modes de jeu sont indisponibles.";
  }
  homeSignature = "";
  render();
}

function tonightShelf(games) {
  const section = node("section","op-shelf");
  const head = node("div","op-shelf-head");
  head.append(node("h2","","À quoi je joue ce soir ?"));
  const controls = node("div","op-hub-links");
  for (const [key,label] of Object.entries(tonightLabels)) {
    const control = button(label,"tonight-"+key,()=>{
      tonightMode=key; tonightOffset=0; homeSignature=""; render();
      if (key!=="all") refreshModes(true);
    });
    control.setAttribute("aria-pressed",String(key===tonightMode));
    controls.append(control);
  }
  const pool = games.filter(g=>tonightMode==="all" || modes[detailsFor(g).installedId]?.[tonightMode])
    .sort((a,b)=>Number(b.s===2)-Number(a.s===2) || Number(b.m===0)-Number(a.m===0) || a.n.localeCompare(b.n,"fr"));
  head.append(controls);section.append(head);
  const track=node("div","op-track");
  for(let i=0;i<Math.min(3,pool.length);i++){
    const game=pool[(tonightOffset+i)%pool.length], item=card(game,true);
    const reason=[game.s===2 ? "À faire" : "", Number(game.m)>0 ? "" : "Aucun temps enregistré", tonightMode==="all" ? "Installé" : tonightLabels[tonightMode]];
    item.querySelector(".op-card-hours").textContent=reason.filter(Boolean).join(" · ");
    track.append(item);
  }
  if(pool.length>3) controls.append(button("Autres idées","tonight-next",()=>{
    tonightOffset=(tonightOffset+3)%pool.length;homeSignature="";render();
  }));
  section.append(track);
  if (!pool.length || (tonightMode!=="all" && modesMessage)) section.append(node("p","op-shelf-empty", (tonightMode!=="all" && modesMessage) || "Aucun jeu installé pour cette sélection."));
  return section;
}

function loadHomeArt(section, art, featured, lastArt) {
  let rank = 0;
  const steamId = desktopSteamId(featured);
  if (lastArt && !reducedMotion.matches) {
    lastArt.className = 'op-previous-art';
    art.append(lastArt);
  }
  async function show(url, priority) {
    if (!url || priority <= rank || !art.isConnected) return;
    const ready=firstArtwork?.getAttribute('src')===url&&firstArtwork.naturalWidth;
    const image = ready ? firstArtwork : new Image();
    if(ready)firstArtwork=null;
    else {
      image.alt = '';
      image.fetchPriority = 'high';
      image.src = url;
      if(!image.complete||!image.naturalWidth||art.childElementCount){
        try { await image.decode(); } catch { return; }
      }
    }
    if (priority <= rank || !art.isConnected) return;
    scene.palette(section,image);
    rank = priority;
    const previous = art.lastElementChild;
    const portrait = image.naturalWidth <= image.naturalHeight;
    section.classList.toggle('op-no-wide', portrait);
    section.classList.remove('op-no-art');
    if (previous) runningMotion.get(previous)?.cancel();
    if (previous?.src === image.src) {
      previous.className = '';
      art.replaceChildren(previous);
      return;
    }
    if (previous && !portrait && !reducedMotion.matches) {
      previous.className = 'op-previous-art';
      art.replaceChildren(previous, image);
    } else art.replaceChildren(image);
    enterClassic(image, {opacity:previous ? 0 : .82,transform:'scale(1.015)'}, 280);
    const animation = runningMotion.get(image);
    if (animation) await animation.finished.catch(() => {});
    if (previous?.parentElement === art) previous.remove();
  }
  // Start the known local file immediately. A slow store must never block the scene.
  const managed = scene.visuals.url(featured,'hero');
  const custom = managed || desktopMedia?.customBackground(featured);
  const local = custom || bridge().coverFor(featured.n) || bridge().portraitFor(featured.n);
  const first = (custom || local?.startsWith('/covers/')) ? show(local, managed ? 4 : custom ? 3 : 1) : Promise.resolve();
  import('/desktop-game-page.mjs').then(async module => {
    if (!art.isConnected) return;
    const pair = module.warmArtwork(featured, bridge(), steamId);
    scene.feature(section,featured,pair,show);
    if(managed){await first;if(rank===4)return;}
    const preferred = await pair.background;
    if (!art.isConnected) return;
    if (preferred) return show(preferred.url, 3);
    await first;
    if (!rank) await show((await pair.collection)?.url || local, 1);
    if (/^\d{1,10}$/.test(String(steamId))) {
      await show('https://cdn.cloudflare.steamstatic.com/steam/apps/' + steamId + '/library_hero.jpg', 2);
    }
  }).catch(() => first).finally(() => {
    if (!rank && art.isConnected) {
      art.replaceChildren();
      section.classList.add('op-no-wide','op-no-art');
    }
  });
}
function renderHome(state,quick=false) {
  scene.avatar();
  const games=installedCollection(state).filter(g=>!utilityName.test(g.n.trim()));
  const byName=new Map(games.map(g=>[normalize(g.n),g]));
  const recent=[],seen=new Set();
  const history = [...(state.recent||[]), ...(state.sessions||[]).map(s=>({name:s.game,at:s.end||s.start}))];
  history.sort((a,b)=>Number(b.at)-Number(a.at));
  for(const entry of history){
    const name=normalize(entry.name),game=byName.get(name);
    if(game&&!seen.has(name)){seen.add(name);recent.push({game,at:entry.at});}
  }
  const live=byName.get(normalize(state.session?.name));
  if(live&&!seen.has(normalize(live.n)))recent.unshift({game:live,at:state.session.start});
  const favorites=games.filter(g=>isFavoriteGame(g,state));
  const later=games.filter(g=>g.s===2);
  const queue=queueGames(state);
  homeCandidates=smartCandidates(state,games,recent,live);
  const selected=games.find(game=>normalize(game.n)===selectedName);
  const pinned=games.find(g=>String(g.id)===pinnedGame);
  const featured=selected||pinned||live||recent[0]?.game||homeCandidates[0]?.game||games[0];
  const candidate=homeCandidates.find(item=>item.game===featured);
  const entry=recent.find(r=>r.game===featured);
  const trophy=featured?bridge()?.trophyFor?.(featured.n):null;
  const signature=JSON.stringify([featured?.id,state.session,state.favorites,queue,state.sessions?.length,state.films?.length,
    games.map(g=>[g.id,g.s,g.m]),
    recent.map(r=>[r.game.id,r.at,bridge().portraitFor(r.game.n)]),
    trophy?[trophy.unlocked,trophy.total,trophy.next?.title]:null,
    [featured,...games.slice(0,10),...favorites.slice(0,8),...later.slice(0,8)].filter(Boolean).map(g=>[g.id,g.n,g.m,g.s,detailsFor(g).installedId,detailsFor(g).rating,bridge().coverFor(g.n),bridge().portraitFor(g.n)])]);
  if(signature===homeSignature)return;
  homeSignature=signature;
  const focused=document.activeElement?.dataset.homeAction;
  const shelfPositions=new Map([...shelves.querySelectorAll(".op-shelf")].filter(s=>s.querySelector(".op-track")).map(s=>[s.querySelector("h2").textContent,s.querySelector(".op-track").scrollLeft]));
  const recentTop=hero.querySelector(".op-recent-games")?.scrollTop||0,recentLeft=hero.querySelector(".op-recent-games")?.scrollLeft||0;
  const previousFeature=hero.dataset.feature;hero.dataset.feature=featured?.n||"";
  const previousImages = hero.querySelectorAll('.op-hero:not(.op-no-wide) .op-hero-art img');
  const lastArt = [...previousImages].reverse().find(img => img.naturalWidth);
  const stableRail=quick&&hero.querySelector('.op-recent');
  if(stableRail)hero.querySelector('.op-hero')?.remove();
  else {hero.replaceChildren();hero.classList.toggle("op-with-recent",recent.length>1);}
  byId("op-home-title").textContent="Accueil";
  if(featured){
    const section=node("section","op-hero"),art=node("div","op-hero-art");
    if(previousFeature!==hero.dataset.feature)section.classList.add("op-feature-enter");
    const copy=node("div","op-hero-copy"),playing=live===featured;
    primeGameArt(copy,featured);
    const label=playing?"Session en cours":(entry?["Dernière partie",lastPlayed(entry.at)].filter(Boolean).join(" · "):candidate?.reason||installedLabel(featured));
    const title=node("h2","");title.append(action(featured.n,()=>openDossier(featured)));
    const details=detailsFor(featured);
    const metaParts=[statusNames[featured.s] ?? statusNames[5],bridge().formatTime(featured.m||0)+" de jeu"];
    if(Number(details.steamMinutes)>0)metaParts.push("Steam : "+bridge().formatTime(Number(details.steamMinutes)));
    const meta=node("p","op-hero-meta",metaParts.filter(Boolean).join(" · "));
    const actions=node("div","op-actions");
    const detail=button("Fiche du jeu","detail",b=>showGameDetail(featured,b));
    if(!playing && canLaunch(featured)){
      actions.append(button(entry?"Reprendre le jeu":"Lancer le jeu","launch",b=>launchGame(featured,b),"op-button primary"));
    }else if(playing && state.session.source==="manual"){
      actions.append(button("Terminer le suivi","end",()=>bridge().stopTracking(),"op-button primary"));
    }else if(!state.session){
      actions.append(button("Démarrer le suivi","track",()=>bridge().startTracking(featured.id),"op-button primary"));
    }else{
      detail.classList.add("primary");
    }
    const secondary=node("details","op-feature-options"),summary=node("summary","","Options du jeu");
    secondary.append(summary,detail);
    secondary.append(button(pinned===featured?"Désépingler":"Épingler à l’accueil","pin",()=>{
      pinnedGame=pinned===featured?"":String(featured.id);
      localStorage.setItem("orbit-play-pinned",pinnedGame);
      selectedName="";homeSignature="";render();
    }));
    if(homeCandidates.length>1){
      const change=button("Changer de jeu","change",()=>{
        const current=homeCandidates.findIndex(item=>item.game===featured);
        const next=homeCandidates[(current+1)%Math.min(homeCandidates.length,6)].game;
        selectedName=normalize(next.n);render();
      });change.classList.add("op-secondary-action");secondary.append(change);
    }
    const favorite=isFavoriteGame(featured,state);
    const fav=button(favorite?"Retirer des favoris":"Ajouter aux favoris","favorite",()=>bridge().favorite(featured.id),"op-favorite-action");
    actions.append(button("Dossier du jeu","dossier",()=>openDossier(featured)),secondary);
    copy.append(node("p","op-hero-label",label),title,meta,actions,fav);
    const trophies=trophyLine(featured);if(trophies)copy.append(trophies);
    section.append(art,copy);hero.prepend(section);
    loadHomeArt(section,art,featured,lastArt);
    if(stableRail){
      for(const pick of stableRail.querySelectorAll('.op-recent-pick')){
        pick.setAttribute('aria-pressed',String(pick.dataset.homeAction==='recent-'+normalize(featured.n)));
      }
      return;
    }
    const picks=[...recent,...games.filter(game=>!seen.has(normalize(game.n))&&game!==live).map(game=>({game}))];
    const items=picks.slice(0,16);
    if(!items.some(i=>i.game===featured))items.unshift({game:featured});
    if(items.length>1){
      hero.classList.add('op-with-recent');
      const rail=recentChooser(items,featured);
      scene.carousel(rail,items,featured,g=>{
        if(!rail.isConnected||activePage||currentTab!=='home'||bigScreen.active())return;
        selectedName=normalize(g.n);renderHome(data(),true);
      });
      hero.append(rail);
    }
  }else{
    const empty=node("div","op-shelf-empty");empty.append(node("p","","Aucun jeu installé détecté sur ce PC."),button("Voir mes jeux","browse",()=>showCollection()));hero.append(empty);
  }
  renderWeek(state);
  const fragment=document.createDocumentFragment();
  fragment.append(tonightShelf(games));
  const queueShelf=renderQueueShelf(state);if(queueShelf)fragment.append(queueShelf);
  makeShelf("Jeux installés",games,fragment,()=>{scope.value="installed";showCollection();});
  makeShelf("Favoris",favorites,fragment,()=>showCollection());
  makeShelf("À faire",later,fragment,()=>showCollection("2"));
  shelves.replaceChildren(fragment);
  const pool = scope.value === 'all' ? state.games : scope.value === 'missing' ? state.games.filter(g=>!inCollection(g)) : games;
  const sort = byId('op-sort').value;
  warmFirstRows([...pool].sort((a,b)=>(sort==='time'?b.m-a.m:sort==='recent'?b.t-a.t:0)||a.n.localeCompare(b.n,'fr')));
  for(const s of shelves.querySelectorAll(".op-shelf")){const track=s.querySelector(".op-track");if(track)track.scrollLeft=shelfPositions.get(s.querySelector("h2").textContent)||0;}
  const rail=hero.querySelector(".op-recent-games");if(rail){rail.scrollTop=recentTop;rail.scrollLeft=recentLeft;}
  if(focused)hero.querySelector('[data-home-action="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
}
function installedLabel(game){return inCollection(game)?"Installé sur ce PC":"Dans ta collection";}
function renderWeek(state){
  if(!weekBox)return;
  const report=weekReport(state);
  weekBox.replaceChildren();
  const card=node("div","op-week-card"),intro=node("div","op-week-intro");
  intro.append(node("b","","Ta semaine"),node("span","","Depuis lundi · "+bridge().formatTime(report.minutes)+" de jeu"));
  const link=action("Voir le bilan complet",()=>openWeekReport(state));link.className="op-week-link";
  const yearLink=action("Année Orbit",()=>openYearReport(state));yearLink.className="op-week-link";
  intro.append(link,yearLink);card.append(intro);
  for(const [value,label] of [[String(report.sessions),"sessions"],[String(report.trophies),"trophées"],[String(report.films),"films / épisodes"],[bridge().formatTime(report.minutes),"de jeu"]]){
    const metric=node("div","op-week-metric");metric.append(node("b","",value),node("span","",label));card.append(metric);
  }
  const hub=node('div','op-week-destinations');
  for(const [name,description,open] of [
    ['Journal de jeu','Calendrier, records et dernières sessions',openJournal],
    ['Découvrir','Jeux à essayer selon tes goûts',openDiscovery]
  ]){
    const b=action(name,open);b.id=open===openJournal?'op-journal':'op-discover';b.append(node('span','',description));hub.append(b);
  }
  weekBox.append(card,hub);
}

/* ---------- Bibliothèque et filtres avancés ---------- */
const advanced={trophies:"all",installed:false,unplayed:false,week:false,steam:false};
function trophyFilterMatch(game,value){const summary=window.orbitDesktopTrophies.forGame(bridge(), game.n);const total=Number(summary?.total)||0,unlocked=Number(summary?.unlocked)||0;if(value==="all")return true;if(value==="complete")return total>0&&unlocked>=total;if(value==="progress")return total>0&&unlocked>0&&unlocked<total;if(value==="none")return !total;return true;}
function matchesAdvanced(game,state){
  if(advanced.installed&&!inCollection(game))return false;
  if(advanced.unplayed&&(Number(game.m)>0||Number(game.t)>0))return false;
  if(advanced.week&&!playedThisWeek(game.n,state))return false;
  if(advanced.steam&&!detailsFor(game).steamAppId)return false;
  return trophyFilterMatch(game,advanced.trophies);
}
function buildAdvancedFilters(state){
  if(!advancedBox)return;
  if(advancedBox.dataset.ready)return;
  advancedBox.dataset.ready="1";
  const trophyGroup=document.createElement("div");trophyGroup.className="op-advanced";
  const trophyTitle=document.createElement("h3");trophyTitle.textContent="Trophées";trophyGroup.append(trophyTitle);
  const trophyDefs=[["Tous","all"],["100 %","complete"],["En cours","progress"],["Sans trophées","none"]];
  for(const [label,value] of trophyDefs){
    const b=document.createElement("button");b.type="button";b.dataset.advTrophy=value;
    const span=document.createElement("span");span.textContent=label;const small=document.createElement("small");small.dataset.count=value;b.append(span,small);
    b.onclick=()=>{advanced.trophies=value;renderLibrary(data());};trophyGroup.append(b);
  }
  const more=document.createElement("div");more.className="op-advanced";
  const moreTitle=document.createElement("h3");moreTitle.textContent="Affiner";more.append(moreTitle);
  const defs=[["Installés","installed"],["Jamais lancés","unplayed"],["Joués cette semaine","week"],["Steam uniquement","steam"]];
  for(const [label,key] of defs){
    const b=document.createElement("button");b.type="button";b.dataset.advFilter=key;
    const span=document.createElement("span");span.textContent=label;const small=document.createElement("small");small.dataset.count=key;b.append(span,small);
    b.onclick=()=>{advanced[key]=!advanced[key];renderLibrary(data());};more.append(b);
  }
  advancedBox.append(trophyGroup,more);
}
function updateAdvancedFilters(state,collection){
  if(!advancedBox)return;
  const set=(selector,count)=>{const el=advancedBox.querySelector(selector);if(el)el.textContent=String(count);};
  const trophyCounts={all:collection.length,complete:0,progress:0,none:0};
  for(const game of collection){
    const summary=window.orbitDesktopTrophies.forGame(bridge(), game.n);const total=Number(summary?.total)||0,unlocked=Number(summary?.unlocked)||0;
    if(!total)trophyCounts.none++;else if(unlocked>=total)trophyCounts.complete++;else if(unlocked>0)trophyCounts.progress++;
  }
  for(const [key,value] of Object.entries(trophyCounts))set('[data-count="'+key+'"]',value);
  set('[data-count="installed"]',collection.filter(inCollection).length);
  set('[data-count="unplayed"]',collection.filter(g=>!(Number(g.m)>0||Number(g.t)>0)).length);
  set('[data-count="week"]',collection.filter(g=>playedThisWeek(g.n,state)).length);
  set('[data-count="steam"]',collection.filter(g=>detailsFor(g).steamAppId).length);
  advancedBox.querySelectorAll("[data-adv-trophy]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.advTrophy===advanced.trophies)));
  advancedBox.querySelectorAll("[data-adv-filter]").forEach(b=>b.setAttribute("aria-pressed",String(!!advanced[b.dataset.advFilter])));
}
let coopFilter;
import("/themes/coop-filter.js").then(({mountCoopFilter})=>{
  coopFilter=mountCoopFilter({panel:filters.closest("aside")||filters.parentElement,render:()=>renderLibrary(data())});
});
let comparisonActive=false;
let libraryResultKey='', visibleGameCount=60, storeFilter='', storeSignature='';
byId('op-store').onchange=event=>{storeFilter=event.target.value;renderLibrary(data());};
const comparisonNames=new Set();
function updateComparison(){
  byId('op-compare').setAttribute('aria-pressed',String(comparisonActive));
  byId('op-compare').textContent=comparisonActive?'Annuler':'Comparer deux jeux';
  byId('op-compare-state').textContent=comparisonActive?(comparisonNames.size?[...comparisonNames][0]+' · Choisis le second jeu':'Choisis le premier jeu'):'';
}
byId('op-compare').onclick=()=>{
  comparisonActive=!comparisonActive;comparisonNames.clear();updateComparison();renderLibrary(data());
};
function libraryCard(game,index,previous){
  const item=card(game,true,index < 14,previous);
  if(!comparisonActive)return item;
  const pick=action(comparisonNames.has(game.n)?'Sélectionné':'Sélectionner',async()=>{
    if(comparisonNames.has(game.n))comparisonNames.delete(game.n);else comparisonNames.add(game.n);
    if(comparisonNames.size===2){
      const selected=data().games.filter(g=>comparisonNames.has(g.n));
      comparisonNames.clear();comparisonActive=false;
      updateComparison();renderLibrary(data());byId('op-compare').focus();
      const studio=await import('/desktop-studio.mjs');
      studio.compareGames(selected,bridge(),sourcesFor,openDossier);
    }else{
      updateComparison();pick.setAttribute('aria-pressed',String(comparisonNames.has(game.n)));
      pick.textContent=comparisonNames.has(game.n)?'Sélectionné':'Sélectionner';
    }
  });
  pick.className='op-game-pick';pick.setAttribute('aria-label','Sélectionner '+game.n);
  pick.setAttribute('aria-pressed',String(comparisonNames.has(game.n)));item.append(pick);return item;
}
function renderLibrary(state) {
  const selection=byId("op-scope").value;
  for(const tab of libraryView.querySelectorAll('[data-collection]'))tab.setAttribute('aria-pressed',String(tab.dataset.collection===selection));
  const pool=selection==="all"?state.games:selection==="missing"?state.games.filter(game=>!inCollection(game)):installedCollection(state);
  const stores=new Set(),gameStores=new Map();
  for(const game of pool){
    const labels=sourcesFor(game).map(source=>source.store);
    gameStores.set(game,labels);for(const label of labels)stores.add(label);
  }
  const storeList=[...stores].sort(),signature=JSON.stringify(storeList);
  if(signature!==storeSignature){
    storeSignature=signature;
    byId('op-store').replaceChildren(new Option('Tous',''),...storeList.map(name=>new Option(name,name)));
  }
  if(storeFilter && !stores.has(storeFilter))storeFilter='';
  byId('op-store').value=storeFilter;byId('op-store-field').hidden=!stores.size;
  const collection=pool.filter(g=>(!storeFilter||gameStores.get(g).includes(storeFilter))&&(!coopFilter||coopFilter.matches(detailsFor(g))));
  buildAdvancedFilters(state);
  updateAdvancedFilters(state,collection);
  const group=scene.collection(collection).filter(game=>matchesAdvanced(game,state));
  const activeFilter = document.activeElement?.dataset?.opFilter;
  const allFilters = [{ id: "all", label: "Tous les statuts" }, ...statusNames.map((label,i)=>({id:String(i),label}))];
  const filterFragment = document.createDocumentFragment();
  allFilters.forEach(filter => { const button = document.createElement("button"); button.type = "button"; button.className = "op-filter"; button.dataset.opFilter = filter.id; const count=filter.id==='all'?group.length:group.filter(g=>Number(g.s)===Number(filter.id)).length; button.textContent=filter.label;const counter=document.createElement('span');counter.textContent=String(count);button.append(counter); button.setAttribute("aria-pressed", String(filter.id === currentFilter)); button.addEventListener("click", () => { currentFilter = filter.id; renderLibrary(data()); }); filterFragment.append(button); });
  filters.replaceChildren(filterFragment);
  const query = search.value.trim().toLocaleLowerCase("fr");
  const sort=byId('op-sort').value;
  const ranks=new Map();
  const games=group.filter(game=>{
    if(currentFilter!=='all' && Number(game.s)!==Number(currentFilter))return false;
    if(!query)return true;
    const rank=searchRank(game,query);
    ranks.set(game,rank);
    return rank>0;
  }).sort((a,b)=>(query?ranks.get(b)-ranks.get(a):0)||
    (sort==='time'?Number(b.m||0)-Number(a.m||0):sort==='recent'?Number(b.t||0)-Number(a.t||0):0)||a.n.localeCompare(b.n,'fr'));
  const resultKey=JSON.stringify([selection,query,sort,currentFilter,games.map(g=>g.id??g.n)]);
  const changingGrid = resultKey !== libraryResultKey;
  const previousCards = changingGrid ? visibleCards() : null;
  if(changingGrid){visibleGameCount=60;libraryResultKey=resultKey;}
  const more=byId('op-more-games');
  const updateMore=()=>{more.hidden=visibleGameCount>=games.length;more.textContent='Afficher '+Math.min(60,Math.max(0,games.length-visibleGameCount))+' jeux de plus';};
  ++coverBatch;
  const jackets = new Map(Array.from(grid.querySelectorAll('.op-card-button img'),img=>[img.parentElement.dataset.gameId,img]));
  grid.replaceChildren(...games.slice(0,visibleGameCount).map((game,index)=>libraryCard(game,index,jackets.get(String(game.id)))));
  if (changingGrid) moveCards(previousCards);
  more.onclick=()=>{
    const batch=games.slice(visibleGameCount,visibleGameCount+60).map((game,index)=>libraryCard(game,index));
    visibleGameCount+=batch.length;grid.append(...batch);updateMore();
    batch[0]?.querySelector('.op-card-button')?.focus();
  };
  updateMore();
  status.textContent = games.length ? `${games.length} jeu${games.length > 1 ? "x" : ""}` : "Aucun jeu ne correspond à ces filtres.";
  if (activeFilter) filters.querySelector(`[data-op-filter="${CSS.escape(activeFilter)}"]`)?.focus({ preventScroll: true });
}

/* ---------- Palette Ctrl+K ---------- */
let quickPalette=false;
let paletteDialog,paletteInput,paletteList,paletteActions=[],paletteIndex=0;
function ensurePalette(){
  if(paletteDialog)return;
  paletteDialog=document.createElement("dialog");paletteDialog.id="op-palette";paletteDialog.setAttribute("aria-label","Palette de commandes");
  paletteDialog.innerHTML='<div class="op-palette-box"><input type="search" autocomplete="off" spellcheck="false" placeholder="Chercher un jeu, un film ou une action" aria-label="Palette de commandes"><div id="op-palette-list" role="listbox"></div><div class="op-palette-foot"><span>↑ ↓ pour choisir · Entrée pour ouvrir</span><span>Échap pour fermer</span></div></div>';
  document.body.append(paletteDialog);
  paletteInput=paletteDialog.querySelector("input");paletteList=paletteDialog.querySelector("#op-palette-list");
  paletteInput.addEventListener("input",()=>fillPalette(paletteInput.value));
  paletteInput.addEventListener("keydown",event=>{
    if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();movePalette(event.key==="ArrowDown"?1:-1);}
    else if(event.key==="Enter"){event.preventDefault();paletteActions[paletteIndex]?.run();}
  });
  paletteDialog.addEventListener("click",event=>{if(event.target===paletteDialog)paletteDialog.close();});
  paletteDialog.addEventListener("close",()=>{paletteActions=[];paletteList.replaceChildren();});
}
function paletteRows(query){
  const rows=[],q=normalize(query),state=data();
  const add=(label,meta,run)=>{if(q&&!normalize(label+" "+meta).includes(q))return;rows.push({label,meta,run});};
  if(quickPalette === "dossier") {
    const games = state.games.filter(g => detailsFor(g).kind !== "app" && (!q || searchRank(g,q) > 0));
    games.sort((a,b) => (q ? searchRank(b,q)-searchRank(a,q) : 0) || a.n.localeCompare(b.n,"fr"));
    return games.slice(0,80).map(g => ({label:g.n,meta:"Fiche de jeu",run:()=>{closePalette();openDossier(g);}}));
  }
  if(quickPalette) {
    const ranked=q?installedCollection(state).filter(g=>canLaunch(g)&&searchRank(g,q)>0).sort((a,b)=>searchRank(b,q)-searchRank(a,q)||a.n.localeCompare(b.n,'fr')):recentPlayable(state).slice(0,3);
    return ranked.slice(0,80).map(g=>({label:g.n,meta:'Lancer · '+sourcesFor(g)[0].store,run:()=>{closePalette();launchGame(g);}}));
  }
  add("Accueil","Navigation",()=>{closePalette();if(screen.classList.contains("on"))setTab("home");else bridge()?.openLauncher?.();});
  add("Jeux","Navigation",()=>{closePalette();bridge()?.openLauncher?.();setTimeout(()=>setTab("library"),40);});
  add("Films & séries","Navigation",()=>{closePalette();bridge()?.openFilms?.();});
  add("Réglages","Navigation",()=>{closePalette();bridge()?.openSettings?.();});
  add("Découvrir dans ma bibliothèque","Outils",()=>{closePalette();openDiscovery();});
  add("Installations","Outils",()=>{closePalette();openInstallations();});
  add("Journal de jeu","Outils",()=>{closePalette();openJournal();});
  add("Statistiques","Outils",()=>{closePalette();openDashboard();});
  add("Récap de la semaine","Outils",()=>{closePalette();openWeekReport(state);});
  add("Année Orbit","Outils",()=>{closePalette();openYearReport(state);});
  add("Mode TV / manette","Affichage",()=>{closePalette();const on=bridge()?.toggleTvMode?.();if(on!==false)openPaletteFlash(on?"Mode TV activé.":"Mode TV désactivé.");});
  add("Mini-mode","Affichage",()=>{closePalette();Promise.resolve(bridge()?.toggleMiniMode?.()).then(on=>openPaletteFlash(on?"Mini-mode activé.":"Mini-mode désactivé."));});
  add("Synchroniser Steam","Steam",()=>{closePalette();syncSteam(true);});
  add("Choisir un jeu pour moi","Jeux",()=>{closePalette();chooseForMe(state);});
  const games=(state.games||[]).filter(game=>detailsFor(game).kind!=="app").sort((a,b)=>a.n.localeCompare(b.n,"fr"));
  for(const game of games){
    add("Ouvrir "+game.n,"Jeu",()=>{closePalette();openDossier(game);});
    if(canLaunch(game))add("Lancer "+game.n,sourcesFor(game)[0].store,()=>{closePalette();launchGame(game);});
    if(!queueNames(state).some(name=>normalize(name)===normalize(game.n)))add("Ajouter "+game.n+" à la file","File",()=>{closePalette();bridge()?.queueGame?.(game.id);});
  }
  for(const film of (state.films||[]).slice(0,120))add("Ouvrir "+film.title,film.type==="series"?"Série":"Film",()=>{closePalette();bridge()?.openFilm?.(film.id);});
  return rows.slice(0,80);
}
function fillPalette(query){
  paletteActions=paletteRows(query);paletteIndex=0;paletteList.replaceChildren();
  if(!paletteActions.length){const empty=document.createElement("div");empty.id="op-palette-empty";empty.textContent=quickPalette && !query ? "Tape le nom d’un jeu installé pour commencer." : "Aucun résultat.";paletteList.append(empty);return;}
  paletteActions.forEach((item,index)=>{
    const b=document.createElement("button");b.type="button";b.setAttribute("role","option");b.dataset.paletteIndex=String(index);
    const label=document.createElement("span");label.textContent=item.label;const meta=document.createElement("small");meta.textContent=item.meta;
    b.append(label,meta);b.addEventListener("click",()=>item.run());b.addEventListener("pointermove",()=>{paletteIndex=index;updatePaletteSelection();});
    paletteList.append(b);
  });
  updatePaletteSelection();
}
function updatePaletteSelection(){
  [...paletteList.querySelectorAll("button")].forEach((b,index)=>b.setAttribute("aria-selected",String(index===paletteIndex)));
  paletteList.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest"});
}
function movePalette(direction){
  if(!paletteActions.length)return;
  paletteIndex=(paletteIndex+direction+paletteActions.length)%paletteActions.length;updatePaletteSelection();
}
function openPalette(quick=false){
  ensurePalette();quickPalette=quick;paletteInput.placeholder=quick==="dossier"?"Rechercher dans la bibliothèque":quick?"Lancer un jeu installé":"Chercher un jeu, un film ou une action";paletteInput.value="";fillPalette("");if(!paletteDialog.open)paletteDialog.showModal();paletteInput.focus({preventScroll:true});
}
function closePalette(){if(paletteDialog?.open)paletteDialog.close();}
function openPaletteFlash(message){bridge()?.notify?.(message);}

/* ---------- Synchronisation Steam ---------- */
let steamSyncing=false,steamAutoDone=false;
async function syncSteam(manual=false){
  if(steamSyncing)return;
  steamSyncing=true;
  try{
    const response=await fetch("/api/steam/sync",{method:"POST"});
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.message||"Synchronisation Steam impossible.");
    bridge()?.loadTrophies?.(manual);
    if(manual)bridge()?.notify?.("Steam synchronisé · "+result.linked+" jeux liés · "+result.playtime+" temps de jeu.");
  }catch(error){if(manual)bridge()?.notify?.(error.message||"Synchronisation Steam impossible.");}
  finally{steamSyncing=false;steamAutoDone=true;}
}

/* ---------- Rendu global ---------- */
function rememberPosition() {
  const el=document.activeElement, article=el?.closest('.op-card');
  const scope=el?.closest('.op-shelf');
  return {top:screen.scrollTop,el, shelf:scope?.querySelector('h2')?.textContent,
    id:article?.querySelector('[data-game-id]')?.dataset.gameId,
    role:el?.matches('.op-card-title')?'.op-card-title':el?.closest('.op-card-actions')?'.op-card-actions button':'.op-card-button',
    tracks:[...shelves.querySelectorAll('.op-track')].map(t=>[t.closest('.op-shelf').querySelector('h2').textContent,t.scrollLeft])};
}
function restorePosition(pos) {
  if(!pos)return;
  const sections=[...shelves.querySelectorAll('.op-shelf')];
  const section=name=>sections.find(s=>s.querySelector('h2')?.textContent===name);
  for(const [name,left] of pos.tracks){const track=section(name)?.querySelector('.op-track');if(track)track.scrollLeft=left;}
  screen.scrollTop=pos.top;
  if(pos.el?.isConnected && pos.el!==document.body && pos.el.getClientRects().length){pos.el.focus({preventScroll:true});return;}
  if(pos.id){
    const scope=pos.shelf?section(pos.shelf):grid;
    scope?.querySelector('[data-game-id="'+CSS.escape(pos.id)+'"]')?.closest('article')?.querySelector(pos.role)?.focus({preventScroll:true});
  }
}
function render() {
  if(!screen?.classList.contains('on'))return;
  if(bigScreen.active()){bigScreen.refresh();return;}
  if(activePage)return;
  const pos=rememberPosition();
  if(currentTab==='home')renderHome(data());else renderLibrary(data());
  if(screen.contains(pos.el)||pos.id)restorePosition(pos);
}
function activate() { if (!bridge()) return; setTab(currentTab); bridge()?.loadTrophies?.(); if(!steamAutoDone)setTimeout(()=>syncSteam(false),1800); }
const bigScreen = window.createOrbitBigScreen({
  catalogue:()=>data().games,
  installed:inCollection,
  games() {
    const state = data();
    return [...new Map([...recentPlayable(state), ...installedCollection(state)].map(g => [g.id, g])).values()];
  },
  info(game) {
    const trophies = bridge().psnFor(game.n) || bridge().trophyFor?.(game.n);
    const meta = [bridge().formatTime(game.m || 0) + ' de jeu'];
    if (trophies?.ok && trophies.total) meta.push(trophies.unlocked + ' / ' + trophies.total + ' succès');
    return {stores:sourcesFor(game).map(s => s.store).join(' · '), meta:meta.join('   ·   '), playable:canLaunch(game), trophies};
  },
  images: game => [bridge().portraitFor(game.n), bridge().coverFor(game.n)],
  // Only square game tiles opt into the local icon. Never use it as scenery or an avatar.
  tileIcon: game => scene.visuals.url(game,'icon'),
  tileArt(img,game,fallback){
    const original = fallback || (() => bridge().loadGameArt(img,game.n,true,null,() =>
      bridge().loadGameArt(img,game.n,false,null,()=>{img.hidden=true;})));
    scene.visuals.ready.then(()=>{
      const src=scene.visuals.url(game,'icon');
      if(!src){original();return;}
      img.style.objectFit='contain';
      img.style.objectPosition='center';
      img.style.backgroundColor='#171d27';
      img.onerror=()=>{
        img.onerror=null;
        img.style.removeProperty('object-fit');
        img.style.removeProperty('object-position');
        img.style.removeProperty('background-color');
        original();
      };
      img.src=src;
    });
  },
  heroId: game => detailsFor(game).steamAppId || sourcesFor(game).find(s=>s.store==='Steam')?.id,
  media: () => data().films,
  openMedia: id => bridge().openFilm(id),
  recent: () => recentPlayable(data()),
  platforms:game=>sourcesFor(game).map(source=>source.store),
  importWpsTitles:names=>bridge().importWpsTitles(names),
  profile:()=>bridge().consoleProfile(),selectProfile:id=>bridge().selectConsoleProfile(id),
  welcomeStats(){
    const state=data(), all=state.games, scores=[...bridge().psnScores(),...all.map(g=>bridge().trophyFor?.(g.n))].filter(t=>t?.ok&&t.synced&&t.total>0);
    return {games:all.length,installed:installedCollection(state).length,favorites:all.filter(g=>isFavoriteGame(g,state)).length,hours:bridge().formatTime(all.reduce((sum,g)=>sum+(Number(g.m)||0),0)),scores:scores.length,
      won:scores.reduce((n,t)=>n+Number(t.unlocked||0),0),total:scores.reduce((n,t)=>n+Number(t.total),0)};
  },
  async trophyCollection() {
    await bridge().loadTrophies();
    const catalogue = await fetch('/api/personal-catalogues').then(r=>r.ok?r.json():{}).catch(()=>({}));
    const entries=new Map();
    for(const game of data().games){
      const summary=bridge().trophyFor(game.n);
      const record=catalogue[game.id];
      if(record?.source==='Steam' && record.appId && record.steamTotal && !summary?.total){
        entries.set(record.appId,{game:{...game,trophySteamId:record.appId},summary:{ok:true,source:'Steam',total:record.steamTotal,synced:false}});continue;
      }
      if(record?.count && !(summary?.ok && summary.total)){
        const personal=await window.orbitPersonalTrophies?.score(game,bridge().consoleProfile().active).catch(()=>null);
        if(personal?.source==='Steam'){entries.set(personal.appId,{game:{...game,trophySteamId:personal.appId},summary:personal});continue;}
        if(personal){entries.set('orbit:'+game.id,{game:{...game,personalTrophyRow:true},summary:personal});continue;}
      }
      const id=String(summary?.appId || bridge().trophyAppId(game) || '');
      if(id && !entries.has(id) && !(summary?.ok && !summary.total))entries.set(id,{game,summary});
    }
    for(const score of bridge().psnScores()){
      entries.set(score.id,{game:{id:score.id,n:score.name,psnScore:score},summary:score});
    }
    return [...entries.values()].sort((a,b)=>a.game.n.localeCompare(b.game.n,'fr',{numeric:true}));
  },
  async trophies(game){
    if(game.psnScore)return game.psnScore;
    const personal=()=>window.orbitPersonalTrophies?.score(game,bridge().consoleProfile().active).catch(()=>null);
    const steam=await bridge().bigScreenTrophies(game);
    if(steam?.ok && steam.total)return steam;
    const fallback=await personal();
    if(fallback?.source==='Steam' && fallback.appId && !bridge().trophyAppId(game)){
      const local=await bridge().bigScreenTrophies({...game,trophySteamId:fallback.appId});
      if(local?.ok && local.total)return local;
    }
    return fallback || (!game.steamTrophyRow && bridge().psnFor(game.n)) || steam;
  },
  steamTrophies: game => bridge().bigScreenTrophies(game),
  togglePersonalTrophy: (game,id)=>window.orbitPersonalTrophies.toggle(game,bridge().consoleProfile().active,id),
  metadata: game => bridge().bigScreenMeta(game),
  activity(game) {
    const state=data(), key=normalize(game.n), detail=detailsFor(game);
    const rows=state.sessions.filter(s=>normalize(s.game)===key).sort((a,b)=>b.start-a.start);
    const last=Math.max(Number(game.t)||0,Number(detail.steamLastPlayed)||0,...rows.filter(s=>s.dated!==false).map(s=>s.end||s.start||0),...state.recent.filter(s=>normalize(s.name)===key).map(s=>s.at||0));
    return {hours:bridge().formatTime(game.m||0),last,rows,format:bridge().formatTime};
  },
  isFavorite: game => isFavoriteGame(game,data()),
  favorite: id => bridge().favorite(id),
  art: (...args) => bridge().loadGameArt(...args),
  launch: (game,control) => launchGame(game,control,null,false), returned: render
});
new MutationObserver(() => {
  if(!screen.classList.contains('on'))scene.stop();
  if (bigScreen.active() && !screen.classList.contains('on')) bigScreen.close();
}).observe(screen, {attributes:true, attributeFilter:['class']});
document.querySelectorAll("[data-op-tab]").forEach(button => button.addEventListener("click", () => setTab(button.dataset.opTab, button.dataset.opTab === "library")));
document.getElementById("op-return").addEventListener("click", () => bridge()?.goHome?.());
document.getElementById('op-portrait-import').addEventListener('click',async event=>{const b=event.currentTarget;b.disabled=true;b.textContent='Recherche des jaquettes…';try{const r=await fetch('/api/steam/portraits',{method:'POST'}),result=await r.json();if(!r.ok||!result.ok)throw Error(result.message||'Recherche impossible');status.textContent=result.added+' nouvelle(s) jaquette(s) · '+result.total+' disponibles · '+result.missing+' sans jaquette verticale';}catch(error){status.textContent=error.message;}finally{b.disabled=false;b.textContent='Jaquettes verticales';}});
document.getElementById('op-steam-import').addEventListener('click',()=>{if(window.orbitImport?.open)window.orbitImport.open('steam');else status.textContent='Ouvre la bibliothèque pour importer Steam avec aperçu.';});
search.addEventListener("input", () => renderLibrary(data()));
const scope=byId('op-scope');
for(const tab of libraryView.querySelectorAll('[data-collection]')){
  tab.onclick=()=>{scope.value=tab.dataset.collection;scope.dispatchEvent(new Event('change'));};
}
const filterToggle=byId('op-filter-toggle'), filterPanel=byId('op-library-filters');
filterToggle.onclick=()=>{
  filterPanel.hidden=!filterPanel.hidden;
  filterToggle.setAttribute('aria-expanded',String(!filterPanel.hidden));
  if(!filterPanel.hidden)filterPanel.querySelector('button').focus();
};
try{scope.value=localStorage.getItem('orbit-desktop-scope')||'installed';}catch{}
scope.onchange=()=>{try{localStorage.setItem('orbit-desktop-scope',scope.value)}catch{}renderLibrary(data());};
function openJournal(){return import('/desktop-studio.mjs').then(m=>m.activity(bridge(),launchLog()));}
function closeGamePage(){
  if(!activePage)return;
  disposePage?.();disposePage=null;activePage.remove();activePage=null;
  render();
  scene.resume();
  restorePosition(pagePosition);
  pagePosition=null;
  const destination = document.activeElement?.closest('.op-card, .op-recent-pick');
  const cover=destination?.querySelector('img');
  if(cover)scene.travel(cover,cover.getBoundingClientRect(),true);
  if (destination) enterClassic(destination, {opacity:.65,transform:'translateY(6px) scale(.985)'});
  else enterClassic(currentTab === 'home' ? homeView : libraryView, {opacity:.55,transform:'translateY(-8px)'}, 200);
}
async function openDossier(game){
  clearTimeout(warmTimer);
  scene.stop();
  if(!activePage)pagePosition=rememberPosition();
  else{disposePage?.();activePage.remove();}
  const page=node('section','');page.id='op-game-page';page.setAttribute('aria-label',game.n);
  const focusedCard = document.activeElement?.closest('.op-card')?.querySelector('.op-card-button');
  const sourceView = currentTab === 'home' ? homeView : libraryView;
  const origin = focusedCard?.dataset.gameId === String(game.id) ? focusedCard :
    sourceView.querySelector('.op-card-button[data-game-id="' + CSS.escape(String(game.id)) + '"]');
  const homeArt = currentTab === 'home' && hero.dataset.feature === game.n
    ? hero.querySelector('.op-hero-art img:not(.op-previous-art)') : null;
  const cover = homeArt?.naturalWidth ? homeArt : origin?.querySelector('img');
  const recentOrigin=document.activeElement?.closest('.op-recent-pick')?.querySelector('img');
  const box=(recentOrigin||origin)?.getBoundingClientRect();
  if(!homeArt||recentOrigin)scene.travel(recentOrigin||cover,box);
  activePage=page;screen.append(page);screen.scrollTop=0;
  const module=await import('/desktop-game-page.mjs');if(activePage!==page)return;
  disposePage=module.gamePage(page,game,bridge(),{
    visuals:scene.visuals,stories:scene.stories,art:scene.art,prime:primeGameArt,sourceId:desktopSteamId(game),previewArt:cover?.naturalWidth ? cover.currentSrc : null,
    search:()=>openPalette("dossier"),back:closeGamePage,tab:setTab,console:()=>byId('op-big-open').click(),playable:canLaunch(game),play:b=>launchGame(game,b),favorite:()=>isFavoriteGame(game,data()),
    edit:()=>bridge().openGame(game.id),options:()=>gameOptions(game),status:statusNames[game.s],
    changed:()=>{homeSignature='';},select:name=>{const target=data().games.find(g=>g.n===name);if(target)openDossier(target);}
  });
  const feature = page.querySelector('.gp-hero');
  if (box?.width && box.top < innerHeight && box.bottom > 0) {
    feature.style.transformOrigin = (box.left + box.width / 2) + 'px ' + (box.top + box.height / 2) + 'px';
  }
  enterClassic(feature, {opacity:.35, transform:'scale(.965)'}, 400);
  enterClassic(page.querySelector('.gp-chrome'), {opacity:0,transform:'translateY(-6px)'}, 220);
}
function openDiscovery(){const state=data();return import('/desktop-studio.mjs').then(m=>m.discovery(bridge(),openDossier,g=>isFavoriteGame(g,state)));}
function openInstallations(){return import('/desktop-studio.mjs').then(m=>m.installations(bridge(),sourcesFor,refreshSources,gameOptions));}
byId('op-installations').onclick=openInstallations;
const desktopSort=byId('op-sort'),layoutToggle=byId('op-compact');
function compactLayout(enabled){
  grid.classList.toggle('op-compact-list',enabled);
  layoutToggle.setAttribute('aria-pressed',String(enabled));
}
try{
  compactLayout(localStorage.getItem('orbit-desktop-layout')==='list');
  const savedSort=localStorage.getItem('orbit-desktop-sort');
  if(['name','recent','time'].includes(savedSort))desktopSort.value=savedSort;
}catch{}
layoutToggle.onclick=()=>{
  const enabled=!grid.classList.contains('op-compact-list');
  compactLayout(enabled);
  for (const {card} of visibleCards().values()) {
    enterClassic(card, {opacity:.4, transform:enabled ? 'translateX(-8px)' : 'translateY(8px)'}, 220);
  }
  try{localStorage.setItem('orbit-desktop-layout',enabled?'list':'grid');}catch{}
};
desktopSort.addEventListener('change',()=>{
  try{localStorage.setItem('orbit-desktop-sort',desktopSort.value);}catch{}
  renderLibrary(data());
});
document.getElementById('op-reset').addEventListener('click',()=>{byId('scene-collection').value='';currentFilter='all';storeFilter='';search.value='';for(const key of ['installed','unplayed','week','steam'])advanced[key]=false;advanced.trophies='all';coopFilter?.reset();renderLibrary(data());});
byId('op-tv-toggle').onclick=()=>{const on=bridge()?.toggleTvMode?.();if(on!==false)byId('op-tv-toggle').textContent=on?"Mode TV : activé":"Mode TV";};
function analyticsOptions(){return {
  visual:(game,kind)=>scene.visuals.url(game,kind),store:g=>sourcesFor(g)[0]?.store,journal:openJournal
};}
function openDashboard(){return import('/desktop-studio.mjs').then(m=>m.dashboard(bridge(),analyticsOptions()));}
byId('op-stats-link').onclick=openDashboard;

// Use the existing navigation transition to prepare the next scene. No gallery
// markup or console navigation needs to change.
for (const event of ['pointerover','focusin','click']) {
  document.addEventListener(event, e => {
    if (e.target.closest?.('[data-section-id="orbit-play"]')) prepareDesktop();
  }, true);
}
window.addEventListener("orbit:launcher-ready", activate);
window.addEventListener("orbit:launcher-show", () => {
  prepareDesktop();
  selectedName=resumeOnShow ? normalize(recentPlayable(data())[0]?.n) : "";resumeOnShow=false;setTab(openInstalled ? "library" : "home");openInstalled=false;screen.scrollTop=0;
});
byId("op-find-game").onclick=()=>showCollection("all","name",true);
screen.querySelectorAll("[data-op-shortcut]").forEach(b=>b.onclick=()=>showCollection());
window.addEventListener("orbit:launcher-data", () => {
  checkLaunches(); updateTasks(); flushCommand();
  homeSignature="";
  if (!byId("op-game-layer").open && screen?.classList.contains("on")) render();
});
window.addEventListener("orbit:trophies", () => { homeSignature=""; if(screen?.classList.contains("on")) render(); });
window.addEventListener("orbit:queue-changed", () => { homeSignature=""; if(screen?.classList.contains("on")) render(); });
window.addEventListener("keydown", event => {
  if (bigScreen.active()) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault(); event.stopImmediatePropagation(); openPalette(screen.classList.contains("on"));
  }
}, true);
if(window.tracker?.onUpdateState) {
  const section=byId('orbit-update-settings'),check=byId('orbit-update-check'),restart=byId('orbit-update-restart');
  const message=byId('orbit-update-status'),channel=byId('orbit-update-channel'),local=byId('orbit-update-local'),github=byId('orbit-update-github');
  let ready=false;
  function showUpdate(state){
    section.hidden=!state.supported;if(!state.supported)return;
    const busy=['checking','downloading','installing'].includes(state.phase);
    ready=state.phase==='ready';channel.hidden=false;restart.hidden=!ready;
    check.disabled=local.disabled=github.disabled=busy;github.hidden=state.source==='GitHub';
    check.textContent=ready?'Redémarrer pour mettre à jour':'Vérifier les mises à jour';
    message.textContent=state.message;
    byId('orbit-update-source').textContent='Orbit '+state.current+' · '+state.source;
  }
  async function request(action){
    try{showUpdate(await window.tracker.checkUpdate(action));}
    catch{message.textContent='Orbit ne peut pas vérifier la mise à jour pour le moment.';}
  }
  check.onclick=()=>request(ready?'apply':'check');restart.onclick=()=>request('apply');
  local.onclick=()=>request('local');github.onclick=()=>request('github');
  window.tracker.onUpdateState(showUpdate);request('state');
}else if(window.tracker?.checkUpdate) {
  byId('orbit-update-settings').hidden=false;
  const check=byId('orbit-update-check'), msg=byId('orbit-update-status');
  let version;
  check.onclick=async()=>{
    check.disabled=true;msg.textContent=version?'Préparation de l’installation…':'Vérification sur GitHub…';
    try {
      const result=await window.tracker.checkUpdate(version);
      version=result.version;msg.textContent=result.message;
      check.textContent=version?'Installer Orbit '+version:'Vérifier les mises à jour';
    } catch {msg.textContent='Vérification impossible pour le moment.';}
    finally {check.disabled=false;}
  };
}
let openInstalled=false, resumeOnShow=false, commandTimer=0, commandPending='', taskSignature='', navigationReady=false, introFinished=byId('intro-screen')?.hidden;
let typedFrom=null, lastBack=0;
const optionsDialog=node('dialog','op-nav-dialog');
optionsDialog.id='op-nav-dialog';document.body.append(optionsDialog);
function dialogContent(title) {
  optionsDialog.setAttribute('aria-label',title);
  const heading=node('h2','',title),body=node('div','op-nav-fields');
  const close=action('Fermer',()=>optionsDialog.close());
  optionsDialog.replaceChildren(heading,body,close);
  if(!optionsDialog.open)optionsDialog.showModal();
  return body;
}
function addField(body,label,control) {
  const row=node('label','op-nav-field');row.append(node('span','',label),control);body.append(row);
}
function selectField(body,label,choices,value,onChange) {
  const select=document.createElement('select');
  choices.forEach(([id,name])=>select.add(new Option(name,id)));
  select.value=value;addField(body,label,select);
  select.onchange=async()=>{const next=select.value;select.disabled=true;
    try {if(await onChange(next))value=next;else select.value=value;} finally {select.disabled=false;}
  };
}
function navigationOptions() {
  const body=dialogContent('Options du lanceur');
  selectField(body,'Écran au démarrage',[['gallery','Menu Orbit'],['resume','Orbit Play · Reprendre'],['installed','Orbit Play · Jeux installés']],prefs.startup,
    v=>savePref('startup',v));
  if(nativePlay) selectField(body,'Raccourci Windows',[['','Désactivé'],...['Ctrl+Alt+Space','Ctrl+Shift+F12','Alt+Shift+P'].map(v=>[v,v.replace('Space','Espace')])],prefs.shortcut||'',v=>savePref('shortcut',v));
  body.append(action('Lancement rapide',()=>{optionsDialog.close();openPalette(true);}));
}
function gameOptions(game) {
  const body=dialogContent(game.n),key=normalize(game.n),sources=sourcesFor(game);
  if(sources.length>1) selectField(body,'Ouvrir avec',sources.map(s=>[s.store,s.store]),sources[0].store,async v=>{
    const ok=await savePref('preferred',{...prefs.preferred,[key]:v});if(ok)updateTasks();return ok;
  });
  const aliases=document.createElement('input');aliases.value=(prefs.aliases?.[key]||[]).join(', ');
  aliases.placeholder='Ex. DS3, Souls 3';aliases.maxLength=250;addField(body,'Autres noms de recherche',aliases);
  const save=action('Enregistrer',async()=>{if(await savePref('aliases',{...prefs.aliases,[key]:splitTags(aliases.value)})){optionsDialog.close();render();}});
  body.prepend(action('Dossier du jeu',()=>{optionsDialog.close();openDossier(game);}));
  body.append(save,action('Modifier ma fiche',()=>{optionsDialog.close();openPersonal(game);}));
}
function renderViews() {
  const box=byId('op-views');box.replaceChildren(node('h3','','Mes vues'));
  for(const view of prefs.views||[]) {
    const row=node('div','op-view-row');
    row.append(action(view.name,()=>{
      scope.value=view.scope||'installed';storeFilter=view.store||'';currentFilter=view.status;search.value=view.query;byId('op-sort').value=view.sort;
      Object.assign(advanced,view.advanced);coopFilter?.set(view.coop);renderLibrary(data());
    }));
    const remove=action('×',async()=>{if(await savePref('views',prefs.views.filter(v=>v.name!==view.name)))renderViews();});
    remove.setAttribute('aria-label','Supprimer la vue '+view.name);row.append(remove);box.append(row);
  }
  box.append(action('Enregistrer cette vue',()=>{
    const body=dialogContent('Enregistrer cette vue'),form=node('form','op-nav-fields');
    const name=document.createElement('input');name.required=true;name.maxLength=40;addField(form,'Nom de la vue',name);
    const submit=node('button','','Enregistrer');submit.type='submit';form.append(submit);body.append(form);name.focus();
    form.onsubmit=async e=>{e.preventDefault();const title=name.value.trim();if(!title)return;
      if(prefs.views.some(v=>v.name===title)){name.setCustomValidity('Ce nom existe déjà.');name.reportValidity();name.oninput=()=>name.setCustomValidity('');return;}
      const view={name:title,scope:scope.value,store:storeFilter,status:currentFilter,query:search.value,sort:byId('op-sort').value,advanced:{...advanced},coop:coopFilter?.value||''};
      submit.disabled=true;
      if(await savePref('views',[...prefs.views,view])){optionsDialog.close();renderViews();}
      submit.disabled=false;
    };
  }));
}
function updateTasks() {
  if(!nativePlay||!navigationReady||!inventoryReady)return;
  const rows=recentPlayable(data()).slice(0,5).map(game=>({...sourcesFor(game)[0],name:game.n}));
  const signature=JSON.stringify(rows);
  if(signature===taskSignature)return;
  taskSignature=signature;
  nativePlay.recent(rows).catch(()=>{taskSignature='';});
}
function flushCommand() {
  if(!commandPending || !navigationReady || !bridge())return;
  if(commandPending==='palette'){commandPending='';openPalette(true);return;}
  const target=commandPending;
  const game=data().games.find(g=>sourcesFor(g).some(s=>s.store+':'+s.id===target));
  if(!game && !commandTimer)commandTimer=setTimeout(()=>{
    commandTimer=0;
    if(commandPending===target){commandPending='';bridge()?.notify?.('Ce jeu récent ne figure plus parmi les installations disponibles.');openPalette(true);}
    else flushCommand();
  },8000);
  if(game){const store=commandPending.split(':')[0];commandPending='';launchGame(game,null,store);}
}
function startup() {
  if(!introFinished || !navigationReady || !bridge() || !byId('home-screen').classList.contains('on'))return;
  if(prefs.startup==='installed' || prefs.startup==='resume'){
    openInstalled=prefs.startup==='installed';resumeOnShow=prefs.startup==='resume';bridge().openLauncher();
  }
}
let refreshingSources=false;
async function refreshSources(){
  if(!nativePlay || !navigationReady || refreshingSources)return;
  refreshingSources=true;
  try{indexSources(await nativePlay.sources());homeSignature='';render();updateTasks();return true;}
  catch{ /* La dernière détection reste utilisable. */ }
  finally{refreshingSources=false;}
}
window.addEventListener('focus',refreshSources);
async function initNavigation() {
  byId('op-navigation').onclick=navigationOptions;
  byId('op-settings-link').onclick=navigationOptions;
  byId('op-quick-launch').onclick=()=>openPalette(true);
  try {
    if(nativePlay){
      nativePlay.onBack(mouseBack);
      nativePlay.onCommand(value=>{commandPending=value;flushCommand();});
      const initial=await nativePlay.init();
      prefs={...prefs,...initial.prefs};indexSources(initial.sources);
      const command=await nativePlay.ready();if(command)commandPending=command;
    }else prefs={...prefs,...JSON.parse(localStorage.getItem(prefKey)||'{}')};
  }catch{bridge()?.notify?.('Les préférences du lanceur sont indisponibles.');}
  navigationReady=true;requestIdleCallback(prepareFirstFrame,{timeout:1500});renderViews();homeSignature='';render();updateTasks();flushCommand();startup();
}
window.addEventListener('orbit:intro-finished',()=>{introFinished=true;startup();});
window.addEventListener('orbit:launcher-ready',()=>{flushCommand();updateTasks();requestIdleCallback(prepareFirstFrame,{timeout:1500});});
function returnFromSearch() {
  search.value='';renderLibrary(data());
  const card=typedFrom&&grid.querySelector('[data-game-id="'+CSS.escape(typedFrom.id)+'"]');
  (card||grid.querySelector('.op-card-button')||byId('op-reset')).focus({preventScroll:true});
  if(typedFrom)screen.scrollTop=typedFrom.top;
  typedFrom=null;
}
function back() {
  if(byId('orbit-story')?.open){byId('orbit-story').close();return true;}
  if(byId('scene-profile')?.open){byId('scene-profile').close();return true;}
  if(homeMenu.open && !homeView.classList.contains("op-hidden") && !bigScreen.active()){homeMenu.open=false;homeMenu.querySelector("summary").focus();return true;}
  if(byId('op-studio')?.open){byId('op-studio').close();return true;}
  if(paletteDialog?.open){closePalette();return true;}
  if(optionsDialog.open){optionsDialog.close();return true;}
  if(!screen.classList.contains('on'))return false;
  if(editor.open){editor.close();return true;}
  if(byId('op-game-layer').open){bridge().closeGame();return true;}
  if(bigScreen.active())return bigScreen.move('back');
  if(document.querySelector('dialog:modal')||!byId('settings-drawer').hidden)return false;
  if(activePage){closeGamePage();return true;}
  if(currentTab==='library'&&(document.activeElement===search||search.value)){returnFromSearch();return true;}
  if(currentTab==='library'){setTab('home');screen.querySelector('[data-op-tab="home"]').focus();return true;}
  bridge().goHome();return true;
}
function mouseBack(){
  if(Date.now()-lastBack<350)return true;
  const handled=back();if(handled)lastBack=Date.now();return handled;
}
window.addEventListener('auxclick',e=>{if(e.button===3&&mouseBack()){e.preventDefault();e.stopImmediatePropagation();}},true);
window.addEventListener('keydown',e=>{
  if((e.key==='Escape'||(e.altKey && e.key==='ArrowLeft')) && back()){e.preventDefault();e.stopImmediatePropagation();return;}
  if(!screen.classList.contains('on')||currentTab!=='library'||document.querySelector('dialog:modal')||!byId('settings-drawer').hidden)return;
  if(!grid.contains(e.target)||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!(/^[\p{L}\p{N}]$/u.test(e.key)))return;
  const poster=e.target.closest('article')?.querySelector('[data-game-id]');
  typedFrom={id:poster?.dataset.gameId||'',top:screen.scrollTop};
  search.value=e.key;search.focus({preventScroll:true});renderLibrary(data());e.preventDefault();e.stopImmediatePropagation();
},true);
window.orbitPlayNav={
  launch:launchGame,canLaunch,mouseBack,analyticsOptions,
  steamIdFor:game=>sourcesFor(game).find(source=>source.store==="Steam")?.id,
  pad(key,repeating=false){
    if(bigScreen.move(key,repeating))return true;
    if(scene.stories.pad(key))return true;
    const studio=byId('scene-profile')||byId('op-studio');
    if(studio?.open){
      const profile=studio.id==='scene-profile';
      if(studio.classList.contains('orbit-analytics')&&document.activeElement?.closest('.analytics-calendar,.analytics-matrix,.ax-list,.analytics-bars')&&['up','down','right','left'].includes(key)){
        const origin=document.activeElement;
        origin.dispatchEvent(new KeyboardEvent('keydown',{key:'Arrow'+key[0].toUpperCase()+key.slice(1),bubbles:true,cancelable:true}));
        if(origin!==document.activeElement)return true;
      }
      const picks=[...studio.querySelectorAll(profile?'button:not(:disabled),summary,select,input[type=checkbox]':'button:not(:disabled):not([tabindex="-1"]),a,summary,video')].filter(n=>n.getClientRects().length);
      const at=picks.indexOf(document.activeElement);
      if(profile && picks[at]?.tagName==='SELECT' && ['left','right'].includes(key)){
        const year=picks[at];
        year.selectedIndex=Math.max(0,Math.min(year.options.length-1,year.selectedIndex+(key==='right'?1:-1)));
        year.dispatchEvent(new Event('change'));
      }
      else if(key==='back')studio.close();
      else if(key==='accept')picks[at]?.click();
      else if(['left','right','up','down'].includes(key)){
        let step=['up','left'].includes(key)?-1:1;
        const calendar=document.activeElement.closest('.studio-calendar');
        if(calendar && (calendar.dataset.mode==='year'?['left','right']:['up','down']).includes(key))step*=7;
        picks[Math.min(picks.length-1,Math.max(0,at+step))]?.focus();
      }
      return true;
    }
    if(paletteDialog?.open) {
      if(key==='accept')paletteActions[paletteIndex]?.run();
      else if(key==='up'||key==='down')movePalette(key==='up'?-1:1);
      else if(key==='back')closePalette();
      return true;
    }
    if(key==='back')return back();
    if(!screen.classList.contains('on')||document.querySelector('dialog:modal')||!byId('settings-drawer').hidden)return false;
    if(activePage){
      const picks=[...activePage.querySelectorAll('button:not(:disabled),a,summary,video')].filter(n=>n.getClientRects().length);
      const at=picks.indexOf(document.activeElement);
      if(key==='accept'){const item=picks[at];if(item?.tagName==='VIDEO'){if(item.paused)item.play().catch(()=>{});else item.pause();}else item?.click();return true;}
      if(['left','right','up','down'].includes(key)){
        const step=['left','up'].includes(key)?-1:1;
        picks[Math.max(0,Math.min(picks.length-1,at+step))]?.focus();return true;
      }
    }
    if(key==='search'){openPalette(true);return true;}
    if(key==='favorite'||key==='quickPlay'){
      const card=document.activeElement?.closest('.op-card')?.querySelector('[data-game-id]');
      if(card){
        if(key==='quickPlay'){
          const game=data().games.find(item=>String(item.id)===card.dataset.gameId);
          if(game && canLaunch(game))void launchGame(game);
          return true;
        }
        bridge().favorite(card.dataset.gameId);
        if(!card.isConnected)screen.querySelector('[data-game-id="'+CSS.escape(card.dataset.gameId)+'"]')?.focus({preventScroll:true});
      }
      return true;
    }
    if(key==='options'){
      const poster=document.activeElement?.closest('.op-card')?.querySelector('[data-game-id]');
      const game=data().games.find(g=>String(g.id)===poster?.dataset.gameId);
      if(game)gameOptions(game);else navigationOptions();return true;
    }
    if(key==='previousTab'||key==='nextTab'){setTab(currentTab==='home'?'library':'home');screen.querySelector('[aria-current="page"]').focus();return true;}
    return false;
  }
};
initNavigation();
if (bridge()) activate();

})();
