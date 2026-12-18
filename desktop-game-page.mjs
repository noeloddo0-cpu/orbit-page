const key = (game, kind) => '/api/desktop-art?' + new URLSearchParams({ gameId: game.id, name: game.n, kind });
async function artRecord(url, value) {
  const options =
    value === undefined
      ? {}
      : { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value }) };
  const r = await fetch(url, options);
  if (!r.ok) throw Error('Visuel indisponible');
  return (await r.json()).url;
}
const localVisual = (id, name) => '/api/game-visual/' + id + '/' + name + '?desktop=1';
const artwork = new Map();
const knownMedia = new Map();
const artworkKey = game => JSON.stringify([game.id, game.n]);
let overrides, pendingIndex, revision = 0;
// In v1 libraries numeric IDs exist only in the renderer and change on reload.
const overrideKey = game => typeof game.id === 'string' && game.id ? 'id:' + game.id : 'name:' + (game.n || game.name);
export function customBackground(game) {
  return overrides?.get(overrideKey(game))?.background;
}
export function refreshArtworkIndex() {
  if (pendingIndex) return pendingIndex;
  const started = revision;
  pendingIndex = get('/api/desktop-art-index').then(rows => {
    if (started !== revision) return false;
    const updated = new Map(rows.map(row => [overrideKey(row), row]));
    const changed = updated.size !== (overrides?.size || 0) || rows.some(row => {
      const old = overrides?.get(overrideKey(row));
      return row.background !== old?.background || row.logo !== old?.logo;
    });
    overrides = updated;
    return changed;
  }).catch(() => false).finally(() => { pendingIndex = null; });
  return pendingIndex;
}
function discardArtwork(k) {
  clearTimeout(artwork.get(k)?.expiry);
  artwork.delete(k);
}

async function decodeFirst(urls) {
  for (const url of urls) {
    if (!url) continue;
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = 'high';
    image.src = url;
    try {
      await image.decode();
      return { image, url };
    } catch { /* Missing or corrupt artwork falls back to the next source. */ }
  }
  return null;
}
async function prepareImage(game, kind, id) {
  if (!overrides && pendingIndex) await pendingIndex;
  const custom = overrides ? overrides.get(overrideKey(game))?.[kind] : await artRecord(key(game, kind)).catch(() => null);
  const local = id && localVisual(id, kind === 'logo' ? 'logo.png' : 'library_hero.jpg');
  const result = await decodeFirst([custom, local]);
  return result && { ...result, custom: result.url === custom };
}
// Decode collection files independently of both the store and custom artwork lookup.
// The home screen, hover/focus and detail page share the same two bounded entries.
export function warmArtwork(game, api, sourceId) {
  const k = artworkKey(game);
  const details = api.detailsFor(game.n) || {};
  const candidate = details.installedId || game.steamAppId || details.steamAppId || sourceId || knownMedia.get(k)?.id;
  const id = /^\d{1,10}$/.test(candidate) ? String(candidate) : '';
  const urls = [...new Set([api.coverFor(game.n), api.portraitFor(game.n)].filter(url => url?.startsWith('/covers/')))];
  const signature = JSON.stringify([urls, overrides?.get(overrideKey(game))]);
  const current = artwork.get(k);
  if (current?.id === id && current.signature === signature) return current;
  if (current) discardArtwork(k);
  const pair = { id, signature, collection: decodeFirst(urls),
    background: prepareImage(game, 'background', id), logo: prepareImage(game, 'logo', id) };
  pair.expiry = setTimeout(() => discardArtwork(k), 20000);
  artwork.set(k, pair);
  if (artwork.size > 2) discardArtwork(artwork.keys().next().value);
  return pair;
}
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const button = (text, run) => {
  const b = el('button', text);
  b.type = 'button';
  b.onclick = run;
  return b;
};
const glyphPaths = {
  back: 'M15 5l-7 7 7 7', home: 'M3 11l9-8 9 8v10h-6v-7H9v7H3z',
  library: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  screen: 'M2 4h20v13H2z M8 21h8 M12 17v4', search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
  timer: 'M9 2h6 M12 2v3 M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 9v5',
  disk: 'M5 5h14l3 10v4H2v-4z M2 15h20 M17 17h2',
  star: 'M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3',
  cup: 'M7 3h10v5a5 5 0 0 1-10 0z M7 5H3v2a4 4 0 0 0 5 4 M17 5h4v2a4 4 0 0 1-5 4 M12 13v6 M8 21h8',
  options: 'M3 6h18 M3 12h18 M3 18h18 M8 3v6 M16 9v6 M9 15v6'
};
function glyph(name) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('gp-glyph');
  path.setAttribute('d',glyphPaths[name]);
  svg.append(path);
  return svg;
}
const section = (root, title) => {
  const s = el('section');
  s.append(el('h2', title));
  root.append(s);
  return s;
};
const get = async (url, signal) => {
  const r = await fetch(url, { signal });
  if (!r.ok) throw Error();
  return r.json();
};
const date = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
async function localImage(src, kind) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const scale = Math.min(1, (kind === 'logo' ? 1200 : 2560) / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.93);
}
export function gamePage(page, game, api, actions) {
  const pair = warmArtwork(game, api, actions.sourceId);
  const mediaKey = artworkKey(game);
  const previousMedia = knownMedia.get(mediaKey);
  const controller = new AbortController(),
    signal = controller.signal;
  const hero = el('header', null, 'gp-hero'),
    backdrop = el('div', null, 'gp-backdrop'),
    copy = el('div', null, 'gp-copy'),
    h1 = el('h1', game.n);
  let logo = el('img', null, 'gp-logo');
  logo.alt = game.n;
  logo.hidden = true;
  const meta = el('p', null, 'gp-meta'),
    controls = el('div', null, 'gp-actions');
  const play = button('Jouer', () => actions.play(play));
  play.disabled = !actions.playable;
  if (play.disabled) play.title = 'Aucune installation lançable détectée';
  const fav = button('', () => {
    api.favorite(game.id);
    syncFav();
  });
  function syncFav() {
    const on = actions.favorite();
    fav.textContent = on ? 'Retirer des favoris' : 'Ajouter aux favoris';
    fav.prepend(glyph('star'));
    if (fav.isConnected) fav.firstChild.classList.add('gp-star-change');
    fav.setAttribute('aria-pressed', String(on));
  }
  syncFav();
  const options = button('', actions.options);
  options.title = 'Options du jeu';
  options.setAttribute('aria-label', options.title);
  options.append(glyph('options'));
  controls.append(play, fav, options);
  const identity = el('div', null, 'gp-identity');
  identity.append(logo, h1);
  copy.append(identity, meta, controls);
  const initialBackground = api.coverFor(game.n) || api.portraitFor(game.n);
  const managed = kind => actions.visuals?.url(game,kind);
  const firstFrame = managed('hero') || customBackground(game) || actions.previewArt || initialBackground;
  if (firstFrame) {
    const placeholder = el('img', null, 'gp-placeholder');
    placeholder.alt = '';
    placeholder.src = firstFrame;
    backdrop.append(placeholder);
  }
  hero.append(backdrop, copy);
  const nav = el('nav', null, 'gp-nav');
  nav.setAttribute('aria-label', 'Navigation du jeu');
  for (const [label, icon, run] of [
    ['Retour', 'back', actions.back], ['Accueil', 'home', () => actions.tab('home')],
    ['Bibliothèque', 'library', () => actions.tab('library')], ['Big Screen', 'screen', actions.console]
  ]) {
    const item = button('', run);
    item.setAttribute('aria-label', label);
    item.title = label;
    item.append(glyph(icon), el('span', label));
    nav.append(item);
  }
  const top = el('div', null, 'gp-top'), dock = el('div', null, 'gp-dock');
  const search = button('Rechercher…', actions.search);
  search.prepend(glyph('search'));
  top.append(search, dock);
  const recent = [...api.getData().games].filter(g => g.id !== game.id && g.n)
    .sort((a,b) => (b.m || 0) - (a.m || 0)).slice(0,6);
  for (const g of recent) {
    const item = button('', () => actions.select(g.n));
    actions.prime?.(item, g);
    item.title = g.n;
    item.setAttribute('aria-label', g.n);
    item.append(glyph('library'));
    const src = actions.visuals?.url(g,'icon') || actions.visuals?.url(g,'grid') || api.portraitFor(g.n) || api.coverFor(g.n) || customBackground(g);
    if (src) {
      const img = el('img');
      img.alt = '';
      img.onerror = () => img.remove();
      img.src = src;
      item.append(img);
    }
    dock.append(item);
  }
  const allGames = button('', () => actions.tab('library'));
  allGames.className = 'gp-all-games';
  allGames.title = 'Toute la bibliothèque';
  allGames.setAttribute('aria-label', allGames.title);
  allGames.append(glyph('library'));
  dock.append(allGames);
  const chrome = el('div', null, 'gp-chrome');
  chrome.append(nav, top);
  const body = el('article', null, 'gp-body');
  page.append(chrome, hero, body);
  const sessions = api
    .getData()
    .sessions.filter((s) => s.game === game.n && s.dated !== false && Number(s.start) > 0)
    .sort((a, b) => b.start - a.start);
  function metric(kind, text) {
    const part = el('span', text);
    part.prepend(glyph(kind));
    meta.append(part);
  }
  metric('timer', api.formatTime(game.m || 0) + ' de jeu');
  if (sessions.length) metric('clock', 'Dernière session · ' + date(sessions[0].start));
  // Disk enumeration can block the local bridge. Let the artwork requests finish first.
  Promise.all([pair.background, pair.logo]).then(() => get('/api/desktop-storage', signal))
    .then((rows) => {
      const hit = rows.find((x) => x.name.toLowerCase() === game.n.toLowerCase());
      if (hit) metric('disk', (hit.sizeBytes / 1e9).toLocaleString('fr', { maximumFractionDigits: 1 }) + ' Go installés');
    })
    .catch(() => {});
  const about = section(body, 'À propos'),
    facts = el('dl');
  about.className = 'gp-about';
  const narrative = el('div', null, 'gp-narrative'),
    heading = el('div', null, 'gp-heading');
  heading.append(el('h2', game.n));
  narrative.append(about.firstElementChild);
  about.append(heading, narrative, facts);
  const stats = section(body, 'Mes sessions');
  for (const s of sessions.slice(0, 12)) {
    const row = el('p', date(s.start),'story-session-row');
    if(actions.stories && s.dated!==false && s.start>0)row.append(button('Bilan',()=>actions.stories.recap(s)));
    const ms = s.durationMs || s.minutes * 60000 || s.end - s.start;
    if (ms > 0) row.append(el('strong', ms<60000?'< 1 min':api.formatTime(Math.round(ms / 60000))));
    stats.append(row);
  }
  if (!sessions.length) stats.append(el('p', 'Aucune session datée.'));
  const progress = section(body, 'Ma progression');
  progress.append(el('p', actions.status || 'Non renseignée'), button('Modifier ma fiche', actions.edit));
  const personal = api.detailsFor(game.n);
  if (personal.rating) progress.append(el('p', 'Ma note · ' + personal.rating + ' / 5'));
  if (personal.note) progress.append(el('p', personal.note));
  const trophy = section(body, 'Trophées');
  trophy.className = 'gp-trophy-section';
  trophy.append(el('p', 'Lecture des catalogues…'));
  const gallery = section(body, 'Captures d’écran'),
    movies = section(body, 'Bandes-annonces'),
    appearance = section(body, 'Personnaliser le fond d’écran');
  appearance.className = 'gp-appearance';
  gallery.className = 'gp-screenshots';
  const extra = section(body, 'Informations complémentaires');
  body.append(about, trophy, appearance, stats, progress, gallery, movies, extra);
  gallery.hidden = movies.hidden = true;
  const preview = el('img', null, 'gp-preview');
  preview.alt = 'Aperçu du fond';
  preview.hidden = true;
  const choices = el('div', null, 'gp-gallery'),
    tools = el('div', null, 'gp-actions'),
    notice = el('output');
  const appearanceHead = el('div', null, 'gp-appearance-head');
  appearanceHead.append(appearance.firstElementChild);
  appearance.append(appearanceHead, choices, tools, notice, preview);
  actions.visuals?.attach(game,appearance,signal,()=>{slide=0;draw();scheduleSlide();actions.changed();});
  actions.stories?.attach(game,appearance,stats,signal);
  const selected = {},
    defaults = { background: previousMedia?.background || initialBackground, logo: '', id: pair.id };
  let localBackground = '', localLogo = '', preparedBackground, preparedLogo;
  let bgGeneration = 0,
    displayed = '',
    logoSrc = '';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let slides = [], slide = 0, slideTimer, heroVisible = true, artReady = false;
  function scheduleSlide() {
    clearTimeout(slideTimer);
    if (signal.aborted || !artReady || !heroVisible || document.hidden || managed('hero') || selected.background || motion.matches || slides.length < 2) return;
    slideTimer = setTimeout(() => {
      slide = (slide + 1) % slides.length;
      draw();
      scheduleSlide();
    }, 8000);
  }
  const visibility = new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    scheduleSlide();
  });
  visibility.observe(hero);
  document.addEventListener('visibilitychange', scheduleSlide, {signal});
  motion.addEventListener('change', scheduleSlide, {signal});
  signal.addEventListener('abort', () => { clearTimeout(slideTimer); visibility.disconnect(); }, {once:true});
  function draw() {
    if (signal.aborted || !page.isConnected) return;
    const src = managed('hero') || selected.background || (slide === 0 && localBackground) || slides[slide] || defaults.background;
    if (!src && displayed && preparedBackground !== undefined) {
      ++bgGeneration;displayed='';backdrop.replaceChildren();
    }
    if (preparedBackground !== undefined && src && src !== displayed) {
      displayed = src;
      const generation = ++bgGeneration,
        img = preparedBackground?.url === src && !preparedBackground.image.isConnected
          ? preparedBackground.image : new Image();
      img.alt = '';
      img.fetchPriority = 'high';
      const revealArt = () => {
        if (signal.aborted || !page.isConnected || generation !== bgGeneration) return;
        const previous = backdrop.lastElementChild;
        img.classList.toggle('gp-first-art', !previous || previous.classList.contains('gp-placeholder'));
        backdrop.replaceChildren(...(previous ? [previous] : []), img);
        if (previous) {
          if (motion.matches || previous.currentSrc === img.currentSrc) previous.remove();
          else {
            const retire = () => previous.remove();
            img.addEventListener('animationend', retire, {once:true});
            img.addEventListener('animationcancel', retire, {once:true});
          }
        }
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        try {
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          hero.style.setProperty('--shade', (0.45 + (0.28 * (0.21 * r + 0.72 * g + 0.07 * b)) / 255).toFixed(2));
        } catch {}
      };
      if (img.naturalWidth) revealArt();
      else {
        img.decoding = 'async';
        if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous';
        img.onload = async () => {
          try { await img.decode(); } catch {}
          revealArt();
        };
        img.onerror = () => {
          if (signal.aborted || generation !== bgGeneration) return;
          if (img.hasAttribute('crossorigin')) {
            img.removeAttribute('crossorigin');
            img.src = src;
            return;
          }
          displayed = '';
        };
        img.src = src;
      }
    }
    const next = managed('logo') || selected.logo || localLogo || defaults.logo;
    if (preparedLogo !== undefined && next !== logoSrc) {
      logoSrc = next;
      if (next) {
        const incoming = preparedLogo?.url === next && !preparedLogo.image.isConnected
          ? preparedLogo.image : new Image();
        incoming.className = 'gp-logo';
        incoming.alt = game.n;
        incoming.fetchPriority = 'high';
        const showLogo = () => {
          if (signal.aborted || logoSrc !== next) return;
          logo.replaceWith(incoming);
          logo = incoming;
          h1.hidden = true;
        };
        if (incoming.naturalWidth) { showLogo(); return; }
        let triedRemote = next.startsWith('https:');
        incoming.onload = showLogo;
        incoming.onerror = () => {
          if (signal.aborted || logoSrc !== next) return;
          if (!triedRemote && !selected.logo && defaults.id) {
            triedRemote = true;
            incoming.src = 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + defaults.id + '/logo.png';
            return;
          }
          logo.hidden = true;
          h1.hidden = false;
        };
        incoming.src = next;
      } else {
        logo.hidden = true;
        h1.hidden = false;
      }
    }
  }
  pair.collection.then(cover => {
    if (!cover || signal.aborted || preparedBackground || displayed || customBackground(game)) return;
    preparedBackground = cover;
    defaults.background = cover.url;
    draw();
  });
  const ready = Promise.all(
    ['logo', 'background'].map(async (k) => {
      const prepared = await pair[k];
      if (signal.aborted) return;
      if (prepared?.custom) selected[k] = prepared.url;
      if (k === 'background') {
        preparedBackground = prepared || preparedBackground || null;
        if (prepared && !prepared.custom) localBackground = prepared.url;
      } else {
        preparedLogo = prepared;
        if (prepared && !prepared.custom) localLogo = prepared.url;
        if (pair.id && !defaults.logo) defaults.logo = 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + pair.id + '/logo.png';
      }
      draw();
    })
  ).then(() => {
    artReady = true;
    draw();
    scheduleSlide();
  });
  ready.then(async()=>{
    if(signal.aborted||!actions.art)return;
    for(const kind of ['background','logo']){
      if(signal.aborted || managed(kind==='logo'?'logo':'hero') || selected[kind] || (kind==='logo'?localLogo:localBackground))continue;
      const image=await actions.art(game,kind==='logo'?'logo':'hero');
      if(!image||signal.aborted||selected[kind])continue;
      if(kind==='logo')localLogo=image.src;
      else {localBackground=image.src;choice(image.src)}
      draw();
    }
  });
  let saving = false;
  async function save(kind, source) {
    if (saving) return;
    saving = true;
    notice.textContent = 'Enregistrement…';
    try {
      await ready;
      const value = source ? await localImage(source, kind) : null;
      const saved = await artRecord(key(game, kind), value);
      revision++;
      if (overrides) {
        const k = overrideKey(game);
        const row = { ...overrides.get(k), id: game.id, name: game.n, [kind]: saved };
        if (row.background || row.logo) overrides.set(k, row);
        else overrides.delete(k);
      }
      discardArtwork(mediaKey);
      selected[kind] = saved;
      await actions.visuals?.clear(game,kind==='logo'?'logo':'hero');
      if (!saved && pair.id) {
        if (kind === 'background' && !localBackground) {
          preparedBackground = await prepareImage(game, kind, pair.id);
          localBackground = preparedBackground?.url || '';
        }
        if (kind === 'logo' && !localLogo) defaults.logo = localVisual(pair.id, 'logo.png');
      }
      if (kind === 'background') {
        slide = 0;
        if (!saved && !localBackground && !defaults.background && !slides[0]) {
          ++bgGeneration;
          displayed = '';
          backdrop.replaceChildren();
        }
        scheduleSlide();
        preview.hidden = !(saved || defaults.background);
        if (!preview.hidden) preview.src = saved || defaults.background;
      }
      draw();
      notice.textContent = 'Préférence enregistrée.';
      actions.changed();
    } catch {
      notice.textContent = 'Image non enregistrée. Essaie une image locale PNG, JPEG ou WebP.';
    } finally {
      saving = false;
    }
  }
  for (const [kind, label] of [
    ['background', 'fond'],
    ['logo', 'logo']
  ]) {
    const input = el('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp';
    input.hidden = true;
    input.onchange = async () => {
      if (!input.files[0]) return;
      const url = URL.createObjectURL(input.files[0]);
      try {
        await save(kind, url);
      } finally {
        URL.revokeObjectURL(url);
        input.value = '';
      }
    };
    if (kind === 'background') appearanceHead.append(button('Image locale', () => input.click()));
    tools.append(
      input,
      ...(kind === 'logo' ? [button('Importer un logo', () => input.click())] : []),
      button('Rétablir le ' + label, () => save(kind, null))
    );
  }
  const sources = new Set();
  function choice(src, thumb = src) {
    if (!src || sources.has(src)) return;
    sources.add(src);
    const b = button('', () => save('background', src)),
      img = new Image();
    img.loading = 'lazy';
    img.fetchPriority = 'low';
    img.src = thumb;
    img.alt = 'Choisir le fond ' + sources.size;
    b.onpointerenter = b.onfocus = () => {
      preview.src = src;
      preview.hidden = false;
    };
    b.append(img);
    choices.append(b);
  }
  get('/api/desktop-dossier?' + new URLSearchParams({ gameId: game.id, name: game.n }), signal)
    .then(({ info, similar }) => {
      if (!page.isConnected || signal.aborted) return;
      if (info.id || info.background) {
        knownMedia.set(mediaKey, { id: info.id, background: info.background });
        if (knownMedia.size > 100) knownMedia.delete(knownMedia.keys().next().value);
      }
      defaults.background = info.background || defaults.background;
      slides = [...new Set([defaults.background, ...(info.screenshots || []).map(s => s.full)].filter(Boolean))].slice(0,9);
      scheduleSlide();
      if (info.id && String(info.id) !== pair.id) {
        defaults.id = info.id;
        defaults.logo = localVisual(info.id, 'logo.png');
      }
      draw();

      narrative.append(el('p', info.synopsis || info.description || 'Description indisponible.'));
      if (info.press) heading.append(el('span', 'Metacritic ' + info.press));
      if (info.genres?.length) {
        const tags = el('div', null, 'gp-genres');
        for (const genre of info.genres) tags.append(el('span', genre));
        heading.append(tags);
      }
      if (info.synopsis && info.description && info.description !== info.synopsis) {
        const more = el('details');
        more.append(el('summary', 'Description complète'), el('p', info.description));
        extra.append(more);
      }
      for (const [k, v] of [
        ['Développement', info.developers?.join(', ')],
        ['Édition', info.publishers?.join(', ')],
        ['Temps de jeu total', api.formatTime(game.m || 0)],
        ['Dernière session', sessions.length ? date(sessions[0].start) : null],
        ['Sortie', info.release],
        ['Plateformes', info.platforms?.join(', ')],
        ['Franchise', info.franchises?.join(', ')],
        ['Avis Steam', info.reviews && info.reviews.percent + ' % positifs']
      ])
        if (v) {
          const field = el('div');
          field.append(el('dt', k), el('dd', v));
          if (['Plateformes','Franchise','Avis Steam'].includes(k)) {
            const additional = extra.querySelector('dl') || extra.appendChild(el('dl'));
            additional.append(field);
          } else facts.append(field);
        }
      if (info.minimum || info.recommended) {
        const req = el('details');
        req.append(
          el('summary', 'Configuration PC'),
          el('p', [info.minimum, info.recommended].filter(Boolean).join('\n'))
        );
        extra.append(req);
      }
      if (info.supplement?.normally)
        extra.append(el('p', 'Durée estimée · IGDB · ' + api.formatTime(Math.round(info.supplement.normally / 60))));
      const rail = el('div', null, 'gp-gallery'),
        large = el('img');
      large.alt = 'Capture agrandie';
      large.hidden = true;
      gallery.append(rail, large);
      for (const shot of info.screenshots || []) {
        gallery.hidden = false;
        choice(shot.full, shot.thumb);
        const b = button('', () => {
            large.src = shot.full;
            large.hidden = false;
          }),
          img = new Image();
        img.loading = 'lazy';
        img.fetchPriority = 'low';
        img.src = shot.thumb;
        img.alt = 'Agrandir la capture ' + (rail.childElementCount + 1);
        b.append(img);
        rail.append(b);
      }
      choice(info.background);
      choice(initialBackground);
      for (const t of info.trailers || []) {
        const video = el('video');
        video.controls = true;
        video.preload = 'none';
        video.src = t.url;
        movies.hidden = false;
        movies.append(el('h3', t.name), video);
      }
      if (info.clip && !info.trailers?.length) {
        movies.hidden = false;
        const v = el('video');
        v.controls = true;
        v.preload = 'none';
        v.src = info.clip;
        v.poster = info.screenshots?.[0]?.thumb || '';
        movies.append(v);
      }
      if (info.sourceUrl?.startsWith('https://store.steampowered.com/app/')) {
        const link = el('a', info.hasTrailer ? 'Bandes-annonces sur Steam' : 'Fiche Steam');
        link.href = info.sourceUrl;
        link.target = '_blank';
        link.rel = 'noopener';
        (info.hasTrailer ? movies : extra).append(link);
        if (info.hasTrailer) movies.hidden = false;
      }
      if (similar?.length) {
        const related = section(body, 'Jeux similaires de ma bibliothèque');
        for (const g of similar) related.append(button(g.n, () => actions.select(g.n)));
      }
    })
    .catch(() => {
      if (!signal.aborted) { choice(initialBackground); narrative.append(el('p', 'Informations publiques indisponibles.')); }
    });
  // Reveal each section once, including galleries populated after the first paint.
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (!motion.matches && !entry.target.contains(document.activeElement)) {
        const section = entry.target;
        section.classList.add('gp-reveal');
        const clear = event => {
          if (event.target !== section) return;
          section.classList.remove('gp-reveal');
          section.removeEventListener('animationend', clear);
          section.removeEventListener('animationcancel', clear);
        };
        section.addEventListener('animationend', clear);
        section.addEventListener('animationcancel', clear);
      }
    }
  }, {threshold:0});
  for (const section of body.children) reveal.observe(section);
  signal.addEventListener('abort', () => reveal.disconnect(), {once:true});
  loadTrophies(trophy, game, api, signal);
  nav.firstChild.focus({ preventScroll: true });
  return () => {
    controller.abort();
    // Keep decoded pixels for a quick return, not the entire detached page.
    preparedBackground?.image.remove();
    preparedLogo?.image.remove();
  };
}
async function loadTrophies(root, game, api, signal) {
  const results = await Promise.allSettled([
    api.bigScreenTrophies(game),
    window.orbitPersonalTrophies?.score(game, api.consoleProfile().active),
    Promise.resolve(api.psnForAll(game.n))
  ]);
  if (signal.aborted) return;
  const personal = results[1].value;
  if (personal?.source === 'Steam' && personal.appId && !results[0].value?.total && !api.trophyAppId(game)) {
    try {
      const local = await api.bigScreenTrophies({ ...game, trophySteamId: personal.appId });
      if (local?.total) results[0] = { value: local };
    } catch {}
  }
  if (signal.aborted) return;
  const catalogs = new Map();
  const tools = window.orbitDesktopTrophies;
  for (const result of results.slice(0, 2)) {
    const s = result.value;
    if (!s?.total || s.ok === false) continue;
    const name = s.source || 'Steam';
    if (!catalogs.has(name) || (!tools.valid(catalogs.get(name)) && tools.valid(s))) catalogs.set(name, s);
  }
  const steam = catalogs.get('Steam');
  const summary = api.trophyFor(game.n);
  const fallback = summary?.appId && String(summary.appId) === String(steam?.appId || api.trophyAppId(game))
    ? summary : null;
  const combined = tools.combined(tools.valid(steam) ? steam : fallback, results[2].value || []);
  root.replaceChildren(el('h2','Trophées'));
  root.classList.remove('gp-has-catalogue');
  if (combined && !steam) catalogs.set('Steam', combined.score);
  if (!catalogs.size) {
    root.append(el('p', 'Aucun catalogue de trophées disponible.'));
    return;
  }
  for (const [name, s] of catalogs) {
    const official = name === 'Steam';
    const display = official ? combined : tools.combined(s);
    const group = el('div', null, 'gp-catalogue'), head = el('div', null, 'gp-trophy-head');
    const label = official || !catalogs.has('Steam') ? 'Trophées' : 'Défis personnels';
    head.append(glyph('cup'), el('h3',label));
    group.append(head);
    root.append(group);
    root.classList.add('gp-has-catalogue');
    const known = tools.valid(s);
    if (display) {
      const bar = el('progress');
      bar.max = display.total;
      bar.value = display.unlocked;
      bar.setAttribute('aria-label', label);
      head.append(el('span', tools.counts(display) + ' · ' + display.percent + ' %'));
      group.append(bar);
    } else if (official) head.append(el('span', 'Détail non synchronisé'));
    let details = group;
    if (official && display?.source === 'PSN') {
      group.classList.add('gp-combined');
      const split = tools.rankText(display);
      if (split) group.append(el('strong', split));
      group.append(el('small', 'Progression du dernier import PSN. Les déblocages individuels ne sont pas fournis.'));
      if (!steam?.achievements?.length) continue;
      details = el('details', null, 'gp-event-details');
      details.append(el('summary', 'Consulter les succès enregistrés sur Steam'));
      group.append(details);
    }
    if (!s.achievements?.length) {
      group.append(el('p', 'Cette source fournit uniquement le total des trophées.'));
      continue;
    }
    const nav = el('div', null, 'gp-actions'),
      list = el('div', null, 'gp-trophies');
    if (details === group) head.append(nav);
    else {
      const controls = el('div', null, 'gp-trophy-head');
      controls.append(nav);
      details.append(controls);
    }
    details.append(list);
    let filter = 'Tous',
      all = false;
    const rows = [...(s.achievements || [])].sort((a, b) =>
      Number(Boolean(b.unlocked)) - Number(Boolean(a.unlocked)) ||
      (b.unlockTime || 0) - (a.unlockTime || 0) ||
      Number(Boolean(a.hidden)) - Number(Boolean(b.hidden))
    );
    const expand = button('Voir toute la collection', () => {
      all = !all;
      render();
    });
    details.append(expand);
    function render() {
      list.replaceChildren();
      const visible = rows.filter((t) => filter === 'Tous' || (filter === 'Débloqués' ? t.unlocked : !t.unlocked));
      for (const t of visible.slice(0, all ? Infinity : 8)) {
        const secret = t.hidden && (!known || !t.unlocked),
          row = el('div'),
          icon = secret ? '' : (t.unlocked ? t.icon : t.iconGray) || t.icon;
        if (known && !t.unlocked) row.classList.add('gp-locked');
        const fallback = () => window.orbitCups?.icon && ['bronze','silver','gold','platinum'].includes(t.tier)
          ? window.orbitCups.icon(t.tier) : glyph(known && !t.unlocked ? 'lock' : 'cup');
        if (icon) {
          const img = new Image();
          img.loading = 'lazy';
          img.alt = '';
          const legacy = 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/';
          const current = icon.startsWith(legacy) ? icon.replace(legacy,'https://shared.akamai.steamstatic.com/community_assets/images/apps/') : icon;
          img.onerror = () => {
            if (current !== icon && img.src === current) img.src = icon;
            else img.replaceWith(fallback());
          };
          img.src = current;
          row.append(img);
        } else row.append(fallback());
        row.append(
          el('b', secret ? 'Trophée masqué' : t.title || t.name),
          el('p', secret ? 'Continue à jouer pour le découvrir.' : t.description)
        );
        if (s.source === 'Orbit' && t.id && !t.automatic) {
          const toggle = button(t.unlocked ? 'Marquer verrouillé' : 'Marquer débloqué', async () => {
            toggle.disabled = true;
            try {
              await window.orbitPersonalTrophies.toggle(game, api.consoleProfile().active, t.id);
              if (!signal.aborted) await loadTrophies(root, game, api, signal);
            } catch {
              toggle.disabled = false;
              api.notify('Modification indisponible.');
            }
          });
          row.append(toggle);
        }
        list.append(row);
      }
      if (!visible.length) list.append(el('p', 'Aucun trophée à afficher.'));
      for (const b of nav.children) b.setAttribute('aria-pressed', String(b.textContent === filter));
      expand.hidden = visible.length <= 8;
      expand.textContent = all ? 'Réduire' : 'Voir toute la collection (' + visible.length + ')';
    }
    for (const f of ['Tous', 'Débloqués', 'Verrouillés']) {
      const b = button(f, () => {
        filter = f;
        all = false;
        render();
      });
      b.disabled = !known && f !== 'Tous';
      nav.append(b);
    }
    render();
  }
}
