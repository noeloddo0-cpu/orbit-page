// Optional desktop enhancements. The first frame always comes from Orbit's local artwork.
window.createDesktopGallery = ({ api, details, sources, refresh, openGame, active }) => {
  const q = (s) => document.querySelector(s),
    motion = matchMedia('(prefers-reduced-motion: reduce)');
  const stories=window.createDesktopStories({api,active,openGame,profileScores});
  const home = q('#op-home-view'),
    library = q('#op-library-view'),
    grid = q('#op-grid');
  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text, run, cls = 'op-button') {
    const b = el('button', text, cls);
    b.type = 'button';
    b.onclick = run;
    return b;
  }
  // Electron chooses a new localhost port at each boot. Keep preferences outside origin storage.
  const prefs = Object.create(null);
  let writes = Promise.resolve();
  const read = (k) => prefs[k];
  function save(key, value) {
    prefs[key] = value;
    writes = writes
      .then(async () => {
        const res = await fetch('/api/desktop-preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value })
        });
        if (!res.ok) throw Error();
      })
      .catch(() => api()?.notify?.('Enregistrement des préférences impossible.'));
    return true;
  }
  function animate(n, frames, ms = 300) {
    if (motion.matches) return;
    return n.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.75,.22,1)' });
  }
  const url = (v) => 'url(' + JSON.stringify(v) + ')';
  let config;
  function settings() {
    return (config ??= fetch('/api/desktop-grid')
      .then((r) => r.json())
      .catch(() => ({ enabled: false })));
  }
  const visuals=window.createDesktopVisuals({sources,details,settings,connect:()=>openProfile(true),active,refresh,el,button});
  async function art(game, kind) {
    if (!(await settings()).enabled || !active()) return null;
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.src = '/api/desktop-grid/image?' + visuals.params(game,kind);
    try {
      await img.decode();
      return img;
    } catch {
      return null;
    }
  }
  function palette(container, img) {
    try {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0, 6, 6);
      const data = ctx.getImageData(0, 0, 6, 6).data;
      let best = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = data.subarray(i, i + 3);
        const delta = Math.max(r, g, b) - Math.min(r, g, b);
        if (delta > best) {
          best = delta;
          container.style.setProperty('--scene-rgb', [r, g, b].join(' '));
        }
      }
    } catch {} // Cross-origin Steam assets can still be displayed.
  }
  let movie, lastFeature;
  function stop() {
    movie?.abort();
    movie = null;
  }
  function resume() {
    if (
      !movie &&
      lastFeature?.section?.isConnected &&
      !home.classList.contains('op-hidden') &&
      active() &&
      !q('#op-game-page')
    )
      preview(lastFeature.section, lastFeature.game);
  }
  function preview(section, game) {
    stop();
    if (read('preview') !== 'yes' || motion.matches) return;
    movie = new AbortController();
    const { signal } = movie;
    const film = el('video', null, 'scene-film');
    film.muted = true;
    film.playsInline = true;
    let timer, revision = 0,
      finished = false;
    const pause = () => {
      clearTimeout(timer);
      film.pause();
      film.classList.remove('show');
    };
    const visible = () =>
      !finished &&
      !signal.aborted &&
      !motion.matches &&
      !document.hidden &&
      active() &&
      !home.classList.contains('op-hidden') &&
      !q('#op-game-page,dialog[open]') &&
      section.getBoundingClientRect().bottom > innerHeight * 0.6;
    async function play() {
      if (!visible()) return;
      const attempt = revision;
      try {
        if (!film.src) {
          const res = await fetch('/api/desktop-dossier?' + new URLSearchParams({ gameId: game.id, name: game.n }), {
            signal
          });
          const { info } = await res.json();
          if (!info?.clip?.startsWith('https://video.akamai.steamstatic.com/') || attempt !== revision || !visible()) return;
          film.src = info.clip;
          section.querySelector('.op-hero-art').append(film);
        }
        await film.play();
        if (attempt === revision && visible()) film.classList.add('show');
        else pause();
      } catch {
        pause();
      }
    }
    function restart() {
      revision++;
      pause();
      if (!finished) timer = setTimeout(play, 8500);
    }
    film.onended = () => {
      finished = true;
      pause();
    };
    for (const event of ['pointermove', 'keydown', 'pointerdown', 'visibilitychange', 'scroll'])
      document.addEventListener(event, restart, { signal, passive: true, capture: true });
    motion.addEventListener('change', restart, { signal });
    signal.onabort = () => {
      pause();
      film.removeAttribute('src');
      film.load();
      film.remove();
    };
    restart();
  }
  function feature(section, game, pair, show) {
    const target = section.querySelector('h2 button');
    target.setAttribute('aria-label', game.n);
    async function logo() {
      const custom=visuals.url(game,'logo');
      const local = custom?{url:custom}:await pair.logo;
      if (!section.isConnected) return;
      let img;
      if (local) {
        img = new Image();
        img.src = local.url;
        try {
          await img.decode();
        } catch {
          img = null;
        }
      }
      if (!img) img = await art(game, 'logo');
      if (!img && pair.id && section.isConnected) {
        img = new Image();
        img.src = 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + pair.id + '/logo.png';
        try {
          await img.decode();
        } catch {
          return;
        }
      }
      if (!section.isConnected || !img) return;
      img.alt = game.n;
      img.className = 'scene-logo';
      target.replaceChildren(img);
      animate(img, [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' }
      ]);
    }
    logo().catch(() => {});
    pair.background.then(async (local) => {
      if (!local && !visuals.url(game,'hero') && section.isConnected) {
        const hd = await art(game, 'hero');
        if (hd) show(hd.src, 2.5);
      }
    });
    // A data refresh can replace the hero while the idle countdown is running.
    if (section !== lastFeature?.section) stop();
    lastFeature = { section, game };
    resume();
  }
  function jacket(parent, game) {
    if (visuals.url(game,'grid') || api().portraitFor(game.n)) return;
    // Observe one card at a time, disconnect even when a search removes it.
    const observer = new IntersectionObserver(([entry]) => {
      if (!parent.isConnected) {
        observer.disconnect();
        return;
      }
      if (!entry.isIntersecting) return;
      observer.disconnect();
      art(game, 'grid').then((img) => {
        if (!img || !parent.isConnected || visuals.url(game,'grid') || api().portraitFor(game.n)) return;
        const old = parent.querySelector('img');
        if (old) {
          old.onload = old.onerror = null;
          old.remove();
        }
        parent.querySelector('.op-card-fallback')?.remove();
        if (parent.classList.contains('op-recent-art')) parent.replaceChildren();
        parent.classList.remove('op-banner-card');
        parent.prepend(img);
        animate(img, [{ opacity: 0.4 }, { opacity: 1 }]);
      });
    });
    settings().then((c) => {
      if (c.enabled && parent.isConnected) observer.observe(parent);
    });
  }
  function carousel(rail, items, game, select) {
    const list = rail.querySelector('.op-recent-games'),
      label = rail.querySelector('h2');
    label.textContent = 'Sélection rapide';
    let index = Math.max(0,items.findIndex(i=>i.game===game));
    let timer;
    function switchTo(i){
      clearTimeout(timer);
      if(!rail.isConnected||!active()||!home.getClientRects().length)return;
      index=i;select(items[i].game);
    }
    [...list.children].forEach((pick,i)=>{
      const intent=()=>{clearTimeout(timer);timer=setTimeout(()=>switchTo(i),165)};
      pick.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')intent()});
      pick.addEventListener('pointerleave',()=>clearTimeout(timer));
      pick.addEventListener('focus',()=>{if(pick.matches(':focus-visible'))intent()});
      pick.addEventListener('blur',()=>clearTimeout(timer));
    });
    const controls = el('div', null, 'scene-arrows');
    for (const step of [-1, 1]) {
      const next = button('', () => {
        switchTo((index+step+items.length)%items.length);
        const active = home.querySelector('.op-recent-pick[aria-pressed=true]');
        active?.scrollIntoView({
          block: 'nearest',
          inline: 'nearest',
          behavior: motion.matches ? 'instant' : 'smooth'
        });
        home.querySelectorAll('.scene-arrows button')[step < 0 ? 0 : 1]?.focus({ preventScroll: true });
      });
      next.setAttribute('aria-label', step < 0 ? 'Jeu précédent' : 'Jeu suivant');
      controls.append(next);
    }
    label.append(controls);
    list.addEventListener(
      'wheel',
      (e) => {
        if (!e.deltaY || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        const left = list.scrollLeft;
        if ((left > 0 && e.deltaY < 0) || (left + list.clientWidth < list.scrollWidth - 1 && e.deltaY > 0)) {
          e.preventDefault();
          list.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );
  }
  let flying;
  function travel(img, box, reverse = false) {
    flying?.remove();
    if (!img?.naturalWidth || !box?.width || box.bottom < 0 || box.top > innerHeight || motion.matches) return;
    const clone = (flying = el('img', null, 'scene-trip'));
    clone.src = img.currentSrc || img.src;
    clone.alt = '';
    Object.assign(clone.style, {
      width: box.width + 'px',
      height: box.height + 'px',
      top: box.top + 'px',
      left: box.left + 'px'
    });
    document.body.append(clone);
    const frames = [
      { transform: 'none', opacity: 1 },
      {
        transform:
          'translate(' +
          (innerWidth / 2 - box.x - box.width / 2) * 0.55 +
          'px,' +
          (innerHeight / 2 - box.y - box.height / 2) * 0.55 +
          'px) scale(2.6)',
        opacity: 0
      }
    ];
    const a = animate(clone, reverse ? frames.reverse() : frames, reverse ? 260 : 360);
    a.finished.finally(() => clone.remove());
  }
  function launched(game) {
    if (!active() || motion.matches) return;
    const layer = el('div', null, 'scene-launch');
    const logo =
      q('#op-game-page .gp-logo:not([hidden])') || (q('#op-hero').dataset.feature === game.n && q('.scene-logo'));
    layer.append(logo?.naturalWidth ? logo.cloneNode() : el('strong', game.n), el('span', 'Lancement en cours'));
    document.body.append(layer);
    animate(
      layer,
      [
        { opacity: 0, transform: 'scale(.96)' },
        { opacity: 1, transform: 'none', offset: 0.27 },
        { opacity: 1, offset: 0.7 },
        { opacity: 0, transform: 'scale(1.02)' }
      ],
      1150
    ).finished.finally(() => layer.remove());
  }
  // Collections use the same tags as the existing editor.
  const tools = library.querySelector('.op-library-tools');
  const group = el('select');
  group.id = 'scene-collection';
  group.setAttribute('aria-label', 'Collection');
  const banner = el('div', null, 'scene-banner');
  grid.before(banner);
  group.onchange = refresh;
  const scale = el('input');
  scale.type = 'range';
  scale.min = 110;
  scale.max = 250;
  scale.step = 10;
  scale.value = read('size') || 170;
  scale.setAttribute('aria-label', 'Taille des jaquettes');
  const resize = () => {
    grid.style.setProperty('--scene-cover', scale.value + 'px');
    scale.title = scale.value + ' px';
  };
  scale.oninput = resize;
  scale.onchange = () => save('size', scale.value);
  resize();
  const hide = button('Immersion', () => {
    save('immersive', grid.classList.contains('scene-immersive') ? 'no' : 'yes');
    immersive();
  });
  function immersive() {
    grid.classList.toggle('scene-immersive', read('immersive') === 'yes');
    hide.setAttribute('aria-pressed', String(grid.classList.contains('scene-immersive')));
  }
  immersive();
  const sizes = el('label', 'Format', 'scene-size');
  sizes.append(scale);
  tools.append(group, sizes, hide);
  function collection(games) {
    const tags = (g) => details(g).collections || [];
    const values = [...new Set(games.flatMap(tags))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (group.dataset.list !== JSON.stringify(values)) {
      const selected = group.value;
      group.replaceChildren(new Option('Toutes les collections', ''), ...values.map((v) => new Option(v, v)));
      group.value = values.includes(selected) ? selected : '';
      group.dataset.list = JSON.stringify(values);
      group.hidden = !values.length;
    }
    banner.hidden = !group.value;
    if (!group.value) return games;
    const filtered = games.filter((g) => tags(g).includes(group.value));
    const cover = filtered.map((g) => api().coverFor(g.n) || api().portraitFor(g.n)).find(Boolean);
    banner.style.setProperty('--scene-banner', cover ? url(cover) : 'none');
    banner.replaceChildren(
      el('strong', group.value),
      el('span', filtered.length + ' jeu' + (filtered.length > 1 ? 'x' : '')),
      button('Tout afficher', () => {
        group.value = '';
        refresh();
      })
    );
    return filtered;
  }
  grid.addEventListener('pointerover', (e) => {
    const card = e.target.closest('.op-card-button');
    if (
      !card ||
      card.contains(e.relatedTarget) ||
      motion.matches ||
      e.pointerType !== 'mouse' ||
      grid.classList.contains('op-compact-list')
    )
      return;
    const box = card.getBoundingClientRect();
    let frame;
    card.onpointermove = (event) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const x = (event.clientX - box.x) / box.width,
          y = (event.clientY - box.y) / box.height;
        card.style.setProperty('--rx', (0.5 - y) * 10 + 'deg');
        card.style.setProperty('--ry', (x - 0.5) * 12 + 'deg');
      });
    };
    card.onpointerleave = () => {
      cancelAnimationFrame(frame);
      card.onpointermove = null;
    };
  });
  library.querySelector('.op-library-management').prepend(button('Mon profil', openProfile));
  const profileButton = button('Mon profil', openProfile, 'scene-profile-open');
  home.querySelector('.op-hub-head').prepend(profileButton);
  function avatar() {
    const src = read(api().consoleProfile().active + '-avatar');
    if (src) profileButton.style.setProperty('--portrait', url(src));
    else profileButton.style.removeProperty('--portrait');
  }
  async function profileScores(games, profile, signal) {
    const store = new Map();
    const [catalogues] = await Promise.all([
      fetch('/api/personal-catalogues', { signal })
        .then((r) => r.json())
        .catch(() => ({})),
      Promise.resolve(api().loadTrophies()).catch(() => {})
    ]);
    const tools = window.orbitDesktopTrophies;
    if (signal.aborted || api().consoleProfile().active !== profile) return [];
    function add(id, game, summary, source, group) {
      if (!tools.valid(summary) || store.has(id)) return;
      store.set(id, {
        game,
        source,
        id,
        score: summary,
        group,
        won: summary.unlocked,
        total: summary.total,
        rows: summary.achievements?.filter((t) => t.unlocked) || []
      });
    }
    const extraSteam = new Map();
    for (const g of games) {
      if (signal.aborted) return [];
      if (catalogues?.[g.id]?.count) {
        const personal = await window.orbitPersonalTrophies?.score(g, profile).catch(() => null);
        if (personal?.source === 'Steam') extraSteam.set(g.id, personal);
        else add('orbit:' + g.id, g, personal, 'Orbit');
      }
    }
    if (signal.aborted || api().consoleProfile().active !== profile) return [];
    const history = new Map();
    for (const entry of tools.library(api(), games, extraSteam)) {
      add(entry.id, entry.game, entry.score, entry.source, entry.group);
      const record = store.get(entry.id);
      record.aliases = entry.aliases;
      if (!entry.steam?.unlocked) continue;
      // Preserve the actual Steam dates and pinned event IDs independently of the displayed score.
      record.historyId = 'steam:' + entry.steam.appId;
      record.rows = entry.steam.achievements?.filter(t => t.unlocked) || [];
      if (!record.rows.length) history.set(record.historyId, record);
    }
    const ids = [...history.keys()].map(id => id.slice(6));
    while (ids.length && !signal.aborted) {
      const response = await fetch('/api/desktop-earned?ids=' + ids.splice(0, 12).join(','), { signal })
        .then((r) => r.json())
        .catch(() => ({}));
      for (const [id, rows] of Object.entries(response)) {
        const score = history.get('steam:' + id);
        if (score && Array.isArray(rows)) score.rows = rows;
      }
    }
    return [...store.values()];
  }
  function trophyLibrary(container, scores) {
    const tools = window.orbitDesktopTrophies;
    const records = scores.filter(s => s.source === 'Steam' || s.source === 'PSN');
    if (!records.length) return;
    const panel = el('section', null, 'scene-collection-scores');
    const title = el('h3', 'Trophées');
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Rechercher un jeu';
    search.setAttribute('aria-label', 'Rechercher dans les trophées');
    title.append(search);
    const total = tools.sum(records.map(r => r.score));
    const summary = el('div', null, 'scene-best-score');
    summary.append(el('strong', tools.counts(total)), el('small', total.percent + ' %  ·  ' +
      records.length + (records.length === 1 ? ' jeu' : ' jeux')));
    const bar = el('progress');
    bar.setAttribute('aria-label', 'Trophées de la collection');
    bar.max = total.total;
    bar.value = total.unlocked;
    summary.append(bar);
    const hint = el('small', 'Un score par jeu, selon le nombre de trophées débloqués.');
    const result = el('div', null, 'scene-score-results');
    result.setAttribute('aria-label', 'Trophées par jeu');
    result.tabIndex = 0;
    const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    records.sort((a,b) => b.won - a.won || a.game.n.localeCompare(b.game.n,'fr'));
    function render() {
      const query = normalize(search.value);
      const fragment = document.createDocumentFragment();
      for (const record of records) {
        if (query && ![record.game.n, ...record.aliases].some(n => normalize(n).includes(query))) continue;
        const row = el('div', null, 'scene-score-row');
        const text = el('div');
        text.append(el('b', record.game.n));
        const score = tools.sum([record.score]);
        const split = tools.rankText(score);
        if (split) text.append(el('small', split));
        const value = el('strong', tools.counts(score) + '  ·  ' + score.percent + ' %');
        const meter = el('progress');
        meter.max = score.total;
        meter.value = score.unlocked;
        meter.setAttribute('aria-label', record.game.n);
        value.append(meter);
        row.append(text, value);
        fragment.append(row);
      }
      if (!fragment.childElementCount) fragment.append(el('p', 'Aucun jeu trouvé.'));
      result.replaceChildren(fragment);
      result.scrollTop = 0;
    }
    search.oninput = render;
    panel.append(title, summary, hint, result);
    container.after(panel);
    render();
  }
  async function preferences(container) {
    const check = el('input');
    check.type = 'checkbox';
    check.checked = read('preview') === 'yes';
    check.onchange = () => {
      save('preview', check.checked ? 'yes' : 'no');
      stop();
      refresh();
    };
    const label = el('label', 'Aperçus vidéo muets après 8 s d’inactivité, si disponibles');
    label.prepend(check);
    const block = el('section');
    container.append(label, block);
    async function draw() {
      const state = await settings();
      block.replaceChildren(el('h3', 'SteamGridDB · ' + (state.enabled ? 'Connecté' : 'Déconnecté')));
      if (!state.editable) {
        block.append(
          el(
            'p',
            state.enabled
              ? 'Connexion configurée sur ce PC.'
              : 'Connexion disponible dans l’application avec stockage chiffré.'
          )
        );
        return;
      }
      const key = el('input');
      key.type = 'password';
      key.placeholder = 'Clé API SteamGridDB';
      key.autocomplete = 'off';
      key.setAttribute('aria-label', key.placeholder);
      const note = el(
        'p',
        state.enabled
          ? 'Les illustrations choisies manuellement restent prioritaires.'
          : 'En te connectant, tu autorises Orbit à envoyer le titre des jeux affichés à SteamGridDB. La clé reste chiffrée sur ce PC.'
      );
      const submit = button(state.enabled ? 'Déconnecter' : 'Connecter', async () => {
        submit.disabled = true;
        try {
          const r = await fetch(
            '/api/desktop-grid',
            state.enabled
              ? { method: 'DELETE' }
              : {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ key: key.value.trim() })
                }
          );
          key.value = '';
          if (!r.ok) throw Error();
          config = Promise.resolve(await r.json());
          window.dispatchEvent(new Event('orbit:grid-config'));
          draw();
          refresh();
        } catch {
          note.textContent = 'Connexion impossible. Vérifie la clé et ta connexion Internet.';
        } finally {
          submit.disabled = false;
        }
      });
      block.append(note);
      if (!state.enabled) block.append(key);
      block.append(submit);
    }
    draw();
  }
  async function openProfile(configure=false) {
    await restored;
    if (q('#scene-profile[open]')) return;
    q('#scene-profile')?.remove();
    const { name, active: id } = api().consoleProfile(),
      { games, sessions } = api().getData();
    const controller = new AbortController(),
      { signal } = controller;
    const dialog = el('dialog');
    dialog.id = 'scene-profile';
    dialog.setAttribute('aria-label', 'Profil de joueur');
    const header = el('header'),
      portrait = el('div', null, 'scene-avatar'),
      identity = el('div'),
      level = el('p', 'Lecture des trophées…');
    const edit = el('details'),
      inputs = el('div', null, 'scene-import');
    edit.append(el('summary', 'Personnaliser le profil et les visuels'), inputs);
    const played = sessions.filter((s) => s.dated !== false && s.start > 0 && (!s.profileId || s.profileId === id));
    const top = [...played].sort((a, b) => b.start - a.start)[0]?.game;
    const defaultBanner = top && api().coverFor(top);
    function pictures() {
      const face = read(id + '-avatar'),
        landscape = read(id + '-banner') || defaultBanner;
      portrait.textContent = face ? '' : Array.from(name)[0].toLocaleUpperCase('fr');
      portrait.style.backgroundImage = face ? url(face) : '';
      header.style.setProperty('--banner', landscape ? url(landscape) : 'none');
      avatar();
    }
    pictures();
    for (const [kind, text, size] of [
      ['avatar', 'Avatar', 320],
      ['banner', 'Bannière', 1600]
    ]) {
      const file = el('input');
      file.type = 'file';
      file.accept = 'image/png,image/jpeg,image/webp';
      file.hidden = true;
      file.onchange = async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try {
          if (f.size > 25e6) throw Error();
          const source = await createImageBitmap(f);
          const ratio = kind === 'avatar' ? 1 : 3.5;
          const width = Math.min(source.width, source.height * ratio),
            height = width / ratio;
          const canvas = el('canvas');
          canvas.width = Math.min(width, size);
          canvas.height = canvas.width / ratio;
          canvas
            .getContext('2d')
            .drawImage(
              source,
              (source.width - width) / 2,
              (source.height - height) / 2,
              width,
              height,
              0,
              0,
              canvas.width,
              canvas.height
            );
          source.close();
          save(id + '-' + kind, canvas.toDataURL('image/webp', 0.86));
          pictures();
        } catch {
          api().notify('Image illisible ou trop volumineuse (25 Mo maximum).');
        }
      };
      inputs.append(
        file,
        button(text, () => file.click())
      );
    }
    inputs.append(
      button('Rétablir les images', () => {
        save(id + '-avatar', null);
        save(id + '-banner', null);
        pictures();
      })
    );
    preferences(edit);
    stories.settings(edit);
    identity.append(el('h2', name), level);
    header.append(
      portrait,
      identity,
      button('Fermer', () => dialog.close())
    );
    const recap = el('section'),
      showcase = el('section'),
      completed = el('section'),
      timeline = el('section');
    dialog.append(header, edit, recap, showcase, completed, timeline);
    document.body.append(dialog);
    dialog.onclose = () => {
      controller.abort();
      dialog.remove();
    };
    dialog.showModal();
    if(configure===true){edit.open=true;requestAnimationFrame(()=>edit.querySelector('input[type=password]')?.focus());}
    animate(dialog, [
      { opacity: 0.3, transform: 'translateY(14px)' },
      { opacity: 1, transform: 'none' }
    ]);
    const scores = profileScores(games, id, signal);
    try {
      const { journal } = await import('/desktop-journal.mjs');
      const now = Date.now(),
        year = new Date(now).getFullYear();
      const yrs = new Set([year]);
      for (const s of played)
        for (const d of [s.start, s.end]) if (d > 0 && d <= now) yrs.add(new Date(d).getFullYear());
      const select = el('select');
      select.setAttribute('aria-label', 'Année du bilan');
      for (const y of [...yrs].sort((a, b) => b - a)) select.add(new Option(y, y));
      const title = el('h3', 'Mon année');
      title.append(select);
      stories.links(title,select,played,scores);
      const stats = el('div', null, 'scene-year');
      recap.append(title, stats);
      select.onchange = () => {
        const result = journal(played, 'year', now, year - Number(select.value));
        const first = [...result.games].sort((a, b) => b[1] - a[1])[0];
        stats.replaceChildren();
        const time = (ms) => api().formatTime(Math.round(ms / 60000));
        for (const [label, value] of [
          ['Temps enregistré', time(result.total)],
          ['Jours actifs', [...result.calendar.values()].filter(Boolean).length],
          ['Meilleure série', result.record + ' j'],
          ['Le plus joué', first ? first[0] + ' · ' + time(first[1]) : '—']
        ]) {
          const row = el('div');
          row.append(el('small', label), el('strong', value));
          stats.append(row);
        }
      };
      select.onchange();
      const lists = await scores;
      if (signal.aborted) return;
      if (api().consoleProfile().active !== id) { dialog.close(); return; }
      trophyLibrary(recap, lists);
      const won = lists.reduce((a, s) => a + s.won, 0);
      const meter = el('progress');
      meter.max = 25;
      meter.value = won % 25;
      meter.title = 25 - (won % 25) + ' trophées avant le prochain niveau';
      level.textContent =
        'Niveau ' + (1 + Math.floor(won / 25)) + '  ·  ' + won + (won === 1 ? ' trophée obtenu' : ' trophées obtenus');
      identity.append(meter);
      const rows = lists
        .flatMap((s) =>
          s.rows.map((t) => ({ ...t, key: (s.historyId || s.id) + ':' + (t.id ?? t.title), game: s.game.n, source: s.historyId ? 'Steam' : s.source }))
        )
        .sort((a, b) => (b.unlockTime || 0) - (a.unlockTime || 0));
      let pins = [];
      try {
        pins = JSON.parse(read(id + '-pins') || '[]').filter((k) => rows.some((t) => t.key === k));
      } catch {}
      const pinned = el('div', null, 'scene-awards'),
        events = el('div', null, 'scene-awards');
      showcase.append(el('h3', 'Ma vitrine'), pinned);
      const full = lists.filter((s) => s.won === s.total);
      const perfect = el('div', null, 'scene-perfect');
      completed.append(el('h3', 'Jeux à 100 % · ' + full.length), perfect);
      for (const s of full) {
        const item = s.game.id
          ? button(s.game.n, () => {
              dialog.close();
              openGame(s.game);
            })
          : el('div', s.game.n);
        item.append(el('small', s.source + ' · ' + s.total + ' / ' + s.total));
        perfect.append(item);
      }
      if (!full.length) completed.append(el('p', 'Les collections terminées apparaîtront ici.'));
      const more = button('Afficher la suite', () => {
        limit += 18;
        draw();
      });
      let limit = 12;
      timeline.append(
        el('h3', 'Derniers trophées'),
        events,
        more,
        el(
          'small',
          'Un niveau tous les 25 trophées. Les sources sans détail individuel comptent uniquement dans les totaux.'
        )
      );
      function trophy(t) {
        const selected = pins.includes(t.key);
        const row = button(
          '',
          () => {
            if (selected) pins = pins.filter((k) => k !== t.key);
            else if (pins.length < 3) pins.push(t.key);
            if (save(id + '-pins', JSON.stringify(pins))) draw();
          },
          'scene-award'
        );
        row.dataset.key = t.key;
        row.setAttribute('aria-pressed', String(selected));
        row.disabled = !selected && pins.length >= 3;
        const thumbnail = el('span', null, 'scene-award-icon');
        thumbnail.textContent = Array.from(t.title || t.name || t.game)[0];
        if (t.icon) {
          const image = new Image();
          image.alt = '';
          image.loading = 'lazy';
          image.src = t.icon;
          image.onerror = () => image.remove();
          thumbnail.append(image);
        }
        const text = el('span'),
          when = t.unlockTime > 0 ? new Date(t.unlockTime * 1000).toLocaleDateString('fr-FR') : 'Date inconnue';
        text.append(
          el('strong', t.title || t.name),
          el('small', t.game + ' · ' + when),
          el('small', selected ? 'Retirer de la vitrine' : row.disabled ? 'Vitrine complète' : 'Épingler')
        );
        row.append(thumbnail, text);
        return row;
      }
      function draw() {
        const focus = document.activeElement,
          key = focus.dataset.key;
        const target = pinned.contains(focus) ? pinned : events;
        pinned.replaceChildren(...pins.map((k) => trophy(rows.find((t) => t.key === k))));
        if (!pins.length) pinned.append(el('p', 'Épingle jusqu’à trois trophées depuis ton historique.'));
        events.replaceChildren(...rows.slice(0, limit).map(trophy));
        if (!rows.length) events.append(el('p', 'Aucun déblocage individuel disponible.'));
        more.hidden = limit >= rows.length;
        if (key)
          (
            [...target.children].find((n) => n.dataset.key === key) ||
            events.querySelector('button:not(:disabled)') ||
            edit.firstChild
          ).focus({ preventScroll: true });
      }
      draw();
    } catch {
      level.textContent = 'Historique indisponible pour le moment.';
    }
  }
  const restored = fetch('/api/desktop-preferences')
    .then((r) => r.json())
    .then((data) => {
      for (const [key, value] of Object.entries(data)) if (!Object.hasOwn(prefs, key)) prefs[key] = value;
      scale.value = read('size') || 170;
      resize();
      immersive();
      if (api()) avatar();
      if (read('preview') === 'yes' && active()) refresh();
    })
    .catch(() => {});
  window.orbitHubScores=profileScores;
  window.addEventListener('orbit:profile-art',({detail})=>{
    if(!detail)return;
    prefs[detail.key]=detail.value;
    avatar();
  });
  return { visuals,stories,feature, jacket, collection, launched, travel, carousel, palette, art, avatar, stop, resume };
};
