// Main library only. Keep the existing theme view and the full game editor available.
window.mountOrbitLibrary = function mountOrbitLibrary(api) {
  'use strict';
  const screen = document.getElementById('library-screen'),
    app = document.getElementById('app');
  const host = document.createElement('div');
  host.id = 'orbit-mosaic';
  host.hidden = true;
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<link rel="stylesheet" href="/library-mosaic.css">
<header><div class="wrap top">
<button id="brand" title="Retour au menu principal"><i data-icon="prev"></i><img src="/icon.svg" alt="">Orbit</button>
<label class="search"><i data-icon="search"></i><input id="query" type="search" placeholder="Rechercher dans la bibliothèque" aria-label="Rechercher"><kbd>Ctrl K</kbd></label>
<div class="tools"><button id="recap" aria-label="Récapitulatif"><i data-icon="chart"></i>Récap</button><button class="white" id="add"><i data-icon="plus"></i>Ajouter</button></div>
</div></header>
<main class="wrap">
<div class="heading"><h1>Bibliothèque <span id="amount"></span></h1>
<div class="switch"><button id="games" aria-pressed="true"><i data-icon="game"></i>Jeux</button><button id="apps" aria-pressed="false"><i data-icon="apps"></i>Applications</button></div>
</div>
<section id="overview">
<div id="featured">
<div id="scenery"></div>
<div class="featureText">
<span class="small" id="featureTag"><i data-icon="layers"></i> Ma sélection</span>
<h2 id="name"></h2>
<div id="info"></div>
<div class="actions"><button id="open" class="white">Voir la fiche<i data-icon="arrow"></i></button><button id="heart" class="circle" aria-label="Favori"><i data-icon="star"></i></button></div>
</div>
<div class="slides"><div id="pages"></div><button id="prev" class="circle" aria-label="Précédent"><i data-icon="prev"></i></button><button id="next" class="circle" aria-label="Suivant"><i data-icon="next"></i></button></div>
</div>
<aside>
<div class="row"><span class="activity"><i data-icon="activity"></i>Activité</span><button id="see" class="icon" aria-label="Voir le récapitulatif"><i data-icon="up"></i></button></div>
<div id="total"></div><div class="muted" id="period">Cette semaine</div>
<div id="chart"></div>
<div class="row stats"><span>Aujourd’hui <b id="today"></b></span><span>Ce mois-ci <b id="month"></b></span></div>
</aside>
</section>
<nav><div id="tabs"></div><div class="options">
<button id="filters" aria-expanded="false"><i data-icon="filter"></i><span>Filtres</span></button>
<label class="sort"><i data-icon="sort"></i><span id="sortName"></span><select id="sort" aria-label="Trier par"><option>Sélection</option><option>Nom</option><option>Temps joué</option><option>Récents</option><option>Statut</option></select></label>
<div class="display"><button id="grid" class="icon" aria-label="Grille" aria-pressed="true"><i data-icon="grid"></i></button><button id="list" class="icon" aria-label="Liste" aria-pressed="false"><i data-icon="list"></i></button></div>
</div></nav>
<div id="extra" hidden><label>Statut <select id="status"></select></label><label>Complétion <select id="completion"><option value="">Toutes</option><option value="0">À définir</option><option value="1">Pas à 100 %</option><option value="2">100 % / Platine</option></select></label><label id="tagsLabel" hidden>Collection <select id="tags"></select></label><button id="reset">Réinitialiser</button><button id="classic">Présentation du thème</button><button id="advanced">Vues sauvegardées</button><button id="multiple">Sélectionner</button></div>
<div id="resultCount" role="status" hidden></div><section id="collection"></section><div id="empty" hidden>Aucun résultat. <button id="clear">Effacer les filtres</button></div>

</main>
<dialog id="recapDialog" aria-label="Récapitulatif de jeu"><button class="circle close" aria-label="Fermer"><i data-icon="close"></i></button><div id="detail"></div></dialog>
`;
  const $ = (s) => root.querySelector(s),
    $$ = (s) => [...root.querySelectorAll(s)];
  const shapes = {
    search: 'M20 20l-4.5-4.5 M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
    plus: 'M5 12h14M12 5v14',
    close: 'M6 6l12 12M6 18L18 6',
    chart: 'M4 4v16h16M9 15v-4m5 4V5m5 10V8',
    game: 'M8 5h8q4 0 5 6l1 5q0 5-4 2l-3-3H9l-3 3q-4 3-4-2l1-5q1-6 5-6ZM6 10h4M8 8v4m7-1h.1m2.8-2h.1',
    apps: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    activity: 'M2 12h5l3-9 4 18 3-9h5',
    arrow: 'M4 12h16M14 6l6 6-6 6',
    up: 'M5 19 19 5M6 5h13v13',
    star: 'M12 2.5 15 9l7 1-5 4.8 1.15 7-6.15-3.4-6.15 3.4L7 14.8 2 10l7-1z',
    prev: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    filter: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    sort: 'M7 4v16m-4-4 4 4 4-4M13 5h9m-9 5h6m-6 5h3',
    list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2'
  };
  const el = (tag, cls = '', text = '') => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };
  function icon(k) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [a, b] of Object.entries({
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: k === 'star' ? 'star' : 'glyph-' + k,
      'aria-hidden': true
    }))
      e.setAttribute(a, b);
    const p = document.createElementNS(e.namespaceURI, 'path');
    p.setAttribute('d', shapes[k]);
    e.append(p);
    return e;
  }
  $$('[data-icon]').forEach((i) => i.replaceWith(icon(i.dataset.icon)));
  const ST = ['En cours', 'En pause', 'À faire', 'Terminé', 'Abandonné', 'Neutre'],
    colors = ['#7dddbc', '#ffc072', '#adabff', '#78c4ff', '#e88181', '#9294a4'];
  const pressed = (e, active) => e.setAttribute('aria-pressed', String(active));
  const animate = (item, frames, ms = 220) => {
    if (host.dataset.motion !== 'still' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      item.animate(frames, { duration: host.dataset.motion === 'quick' ? Math.min(ms,140) : ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  const fmt = (m) =>
    m < 60
      ? Math.round(m) + ' min'
      : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(Math.round(m % 60)).padStart(2, '0') : '');
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const coll = $('#collection'),
    modal = $('#recapDialog');
  const button = (text, action, cls = '') => {
    const b = el('button', cls, text);
    b.onclick = action;
    return b;
  };
  let apps = false,
    tab = 'all',
    slide = 0,
    request = 0,
    rows = false;
  function status(g) {
    const a = el('span', 'time', ST[g.s] || 'Neutre');
    a.style.setProperty('--dot', colors[g.s]);
    return a;
  }

  const pref = 'orbit-main-library-1';
  function read(k, initial) {
    try {
      return localStorage.getItem(pref + k) ?? initial;
    } catch {
      return initial;
    }
  }
  function save(k, v) {
    try {
      localStorage.setItem(pref + k, v);
    } catch {}
  }
  rows = read('display', 'grid') === 'list';
  let enabled = typeof window.__ORBIT_PREFERENCES?.classicLibrary === 'boolean'
      ? !window.__ORBIT_PREFERENCES.classicLibrary
      : read('layout', 'mosaic') === 'mosaic',
    ready = false,
    games = [],
    picks = [],
    lastFeature = '',
    art = new Map(),
    paintJob = 0,
    previous = '',
    originScroll = null,
    origin;
  const visibleGroup = () => games.filter((g) => g.app === apps);
  const sortKeys = ['selection', 'nom', 'temps', 'recent', 'statut'];
  const matchesTab = (g, k) => k === 'all' || (k === 'fav' ? g.fav : g.s === k);
  const tools = window.orbitDesktopTrophies;
  const isActive = () => ready && enabled && screen.classList.contains('on');
  const activeControl = () => root.activeElement;
  const referenceDate = (s, now) =>
    s.live ? now : Number(s.end) || Number(s.start) + Number(s.durationMs || s.minutes * 60000 || 0);
  function activity() {
    const now = Date.now(),
      { day, week, month } = api.bounds(now),
      sessions = api.sessions();
    const minutes = (a, b) => {
      let ms = 0;
      for (const s of sessions) {
        const start = Number(s.start),
          end = referenceDate(s, now);
        if (s.dated === false || !start || !(end > start)) continue;
        ms += Math.max(0, Math.min(end, b, now) - Math.max(start, a));
      }
      return Math.floor(ms / 60000);
    };
    const days = Array.from({ length: 7 }, (_, i) => {
      const start = new Date(week);
      start.setDate(start.getDate() + i);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      return {
        label: start.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
        m: minutes(+start, +end),
        future: +start > now,
        today: +start === day
      };
    });
    return { days, today: minutes(day, now), week: minutes(week, now), month: minutes(month, now) };
  }
  let statsKey;
  function showStats() {
    const a = activity(),
      key = JSON.stringify(a);
    if (key === statsKey) return;
    statsKey = key;
    function reset() {
      $('#total').textContent = fmt(a.week);
      $('#period').textContent = 'Cette semaine';
    }
    reset();
    $('#today').textContent = fmt(a.today);
    $('#month').textContent = fmt(a.month);
    const max = Math.max(1, ...a.days.map((d) => d.m));
    $('#chart').replaceChildren(
      ...a.days.map((d, i) => {
        const b = button('', recap, d.m ? 'alive' : ''),
          bar = el('b');
        bar.style.height = Math.round((100 * d.m) / max) + '%';
        b.append(bar, el('span', '', ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][i]));
        b.disabled = d.future;
        b.classList.toggle('today', d.today);
        b.setAttribute('aria-label', d.label + ' · ' + fmt(d.m));
        b.onpointerenter = b.onfocus = () => {
          if (!b.disabled) {
            $('#total').textContent = fmt(d.m);
            $('#period').textContent = d.label;
          }
        };
        b.onpointerleave = b.onblur = reset;
        return b;
      })
    );
  }
  function recap() {
    const a = activity(),
      library = games.filter((g) => !g.app),
      live = api.live(),
      body = el('div', 'body');
    body.append(el('h2', '', 'Récapitulatif de jeu'));
    const top = [...library].sort((a, b) => b.m - a.m)[0],
      sessions = api.sessions().filter((s) => !s.live && s.dated !== false);
    const duration = (s) => Math.max(0, Number(s.durationMs) || Number(s.minutes) * 60000 || 0);
    const total = sessions.reduce((n, s) => n + duration(s), 0);
    for (const [text, value] of [
      ['Aujourd’hui', fmt(a.today)],
      ['Cette semaine', fmt(a.week)],
      ['Ce mois-ci', fmt(a.month)],
      [
        'Session en cours',
        live ? live.game + ' · ' + fmt(Math.max(0, Math.floor((Date.now() - live.start) / 60000))) : 'Aucune'
      ],
      ['Temps de jeu total', fmt(library.reduce((n, g) => n + g.m, 0))],
      ['Le plus joué', top?.m ? top.n + ' · ' + fmt(top.m) : '—'],
      ['Jeux terminés', library.filter((g) => g.s === 3).length + ' / ' + library.length],
      ['Sessions datées', sessions.length],
      ['Durée moyenne', sessions.length ? fmt(Math.round(total / sessions.length / 60000)) : '—'],
      [
        'Session la plus longue',
        sessions.length ? fmt(Math.floor(sessions.reduce((n, s) => Math.max(n, duration(s)), 0) / 60000)) : '—'
      ]
    ]) {
      const row = el('div', 'row');
      row.append(el('span', '', text), el('strong', '', value));
      body.append(row);
    }
    body.append(
      button('Toutes les statistiques', () => {
        modal.close();
        api.statistics();
      })
    );
    $('#detail').replaceChildren(body);
    modal.showModal();
    animate(modal, [
      { opacity: 0, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'none' }
    ]);
  }
  function openGame(g, source) {
    origin = source || activeControl() || coll.querySelector('.card');
    originScroll = app.scrollTop;
    api.open(g.id);
  }
  function feature() {
    const g = picks[slide];
    $('#featured').hidden = !g;
    $('#overview').classList.toggle('one', !g);
    if (!g) {
      lastFeature = '';
      request++;
      return;
    }
    const k = JSON.stringify([g.id, g.n, g.wide]);
    const token = ++request;
    const update = (img) => {
      if (token !== request) return;
      if (k !== lastFeature) {
        const box = $('#scenery'),
          old = box.lastChild;
        box.replaceChildren(...(old ? [old] : []), ...(img ? [img] : []));
        if (img)
          animate(
            img,
            [
              { opacity: 0, transform: 'scale(1.015)' },
              { opacity: 1, transform: 'none' }
            ],
            340
          );
        if (old) setTimeout(() => old.remove(), 350);
        animate($('.featureText'), [
          { opacity: 0.4, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'none' }
        ]);
        lastFeature = k;
      }
      $('#name').textContent = g.n;
      $('#featureTag').replaceChildren(icon('layers'), g.live ? 'Session en cours' : 'Ma sélection');
      const clock = el('span', 'sub');
      clock.style.margin = '0';
      clock.prepend(icon('clock'), fmt(g.m));
      $('#info').replaceChildren(clock, status(g));
      pressed($('#heart'), g.fav);
      $('#heart').setAttribute('aria-label', g.fav ? 'Retirer des favoris' : 'Ajouter aux favoris');
      $('.slides').hidden = picks.length < 2;
      const pages = $('#pages');
      if (pages.children.length !== picks.length)
        pages.replaceChildren(
          ...picks.map((_, i) =>
            button('', () => {
              slide = i;
              feature();
            })
          )
        );
      [...pages.children].forEach((b, i) => {
        b.setAttribute('aria-label', picks[i].n);
        pressed(b, i === slide);
      });
      $('#open').onclick = event => openGame(g, event.currentTarget);
      $('#heart').onclick = () => toggle(g);
    };
    if (k === lastFeature) {
      update();
      return;
    }
    const img = new Image();
    img.alt = '';
    img.src = g.wide;
    img.decode().then(
      () => update(img),
      () => {
        if (g.fallback && g.wide !== g.fallback) {
          img.src = g.fallback;
          img.decode().then(
            () => update(img),
            () => update()
          );
        } else update();
      }
    );
  }
  $('#prev').onclick = () => {
    slide = (slide + picks.length - 1) % picks.length;
    feature();
  };
  $('#next').onclick = () => {
    slide = (slide + 1) % picks.length;
    feature();
  };
  function toggle(g) {
    api.favorite(g.id);
    sync();
  }
  function tabs() {
    const all = visibleGroup();
    const keys = [
      ['all', apps ? 'Toutes' : 'Tous les jeux'],
      ['fav', 'Favoris'],
      [0, 'En cours'],
      [2, 'À faire'],
      [3, 'Terminés']
    ];
    const nav = $('#tabs');
    const shown = keys.filter(([k]) => !apps || typeof k === 'string');
    if (nav.children.length !== shown.length) {
      nav.replaceChildren(
        ...shown.map(([k, label]) => {
          const b = button(label, () => {
            tab = k;
            $('#status').value = '';
            tabs();
            render();
          });
          if (k === 'fav') b.prepend(icon('star'));
          b.append(el('em'));
          return b;
        })
      );
    }
    shown.forEach(([key], i) => {
      const b = nav.children[i];
      b.lastChild.textContent = all.filter((g) => matchesTab(g, key)).length;
      pressed(b, key === tab);
    });
    $('#amount').textContent = all.length;
  }
  const entries = new Map();
  function card(g) {
    const key = JSON.stringify([g.n, g.tall, g.fallback, g.m, g.fav, g.app, g.s, g.live, g.badge]);
    const old = entries.get(g.id);
    if (old?.key === key) return old.item;
    const item = el('article', 'entry');
    item.dataset.id = g.id;
    const b = button('', event => openGame(g, event.currentTarget), 'card'),
      cover = el('div', 'cover');
    cover.append(icon(g.app ? 'apps' : 'game'));
    const urls = [...new Set([g.tall, g.fallback, g.wide].filter(Boolean))];
    if (urls.length) {
      const img = new Image();
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = '';
      img.onerror = () => {
        if (urls.length) img.src = urls.shift();
        else img.remove();
      };
      img.src = urls.shift();
      cover.append(img);
    }
    if (g.live) cover.append(el('span', 'live', 'En cours'));
    if (g.badge) cover.append(el('span', 'award', g.badge));
    const cap = el('div', 'caption'),
      sub = el('div', 'sub');
    if (!g.app) sub.append(status(g));
    sub.append(el('span', '', fmt(g.m)));
    cap.append(el('strong', '', g.n), sub);
    b.append(cover, cap);
    b.title = g.n;
    const fav = button(
      '',
      () => {
        toggle(g);
        const next = entries.get(g.id)?.item;
        if (next?.isConnected) next.lastChild.focus({ preventScroll: true });
        else $('#tabs [aria-pressed=true]')?.focus();
      },
      'circle'
    );
    fav.append(icon('star'));
    fav.setAttribute('aria-label', (g.fav ? 'Retirer des favoris · ' : 'Ajouter aux favoris · ') + g.n);
    pressed(fav, g.fav);
    item.append(b, fav);
    entries.set(g.id, { item, key });
    return item;
  }
  function render() {
    const q = norm($('#query').value),
      s = $('#status').value,
      c = $('#completion').value,
      sort = $('#sort').selectedIndex;
    const tag = apps ? '' : $('#tags').value;
    const selection = visibleGroup().filter(
      (g) =>
        (!tag || g.tags.includes(tag)) &&
        matchesTab(g, tab) &&
        norm(g.n).includes(q) &&
        (s === '' || g.s === +s) &&
        (c === '' || g.c === +c)
    );
    const alpha = (a, b) => a.n.localeCompare(b.n, 'fr', { numeric: true });
    selection.sort(
      [
        (a, b) => b.priority - a.priority || alpha(a, b),
        alpha,
        (a, b) => b.m - a.m || alpha(a, b),
        (a, b) => b.last - a.last || alpha(a, b),
        (a, b) => a.s - b.s || alpha(a, b)
      ][sort]
    );
    const prev = new Map();
    for (const node of coll.children) {
      const r = node.getBoundingClientRect();
      if (r.top > innerHeight) break;
      if (r.bottom >= 0) prev.set(node.dataset.id, r);
    }
    $('#sortName').textContent = $('#sort').selectedOptions[0].textContent;
    $('#overview').hidden = !!q || apps;
    $('#filters span').textContent = 'Filtres' + (s || c || tag ? ' · ' + selection.length : '');
    $('#empty').hidden = selection.length > 0;
    $('#resultCount').hidden = !q;
    $('#resultCount').textContent = selection.length + ' résultat' + (selection.length > 1 ? 's' : '');
    coll.classList.toggle('rows', rows);
    pressed($('#grid'), !rows);
    pressed($('#list'), rows);
    const selected = selection.map(card);
    const focus = activeControl(),
      focusId = focus?.closest('.entry')?.dataset.id;
    if (coll.children.length !== selected.length || selected.some((e, i) => e !== coll.children[i])) {
      const scrollBefore = app.scrollTop;
      coll.replaceChildren(...selected);
      if (focusId) {
        const target = selected.find((e) => e.dataset.id === focusId);
        (target?.querySelector(focus.matches('.card') ? '.card' : '.circle') || $('#query')).focus({
          preventScroll: true
        });
      }
      if (app.scrollTop !== scrollBefore) app.scrollTop = scrollBefore;
    }
    for (const item of selected) {
      const now = item.getBoundingClientRect();
      if (now.top > innerHeight) break;
      if (now.bottom < 0) continue;
      const old = prev.get(item.dataset.id);
      if (!old)
        animate(item, [
          { opacity: 0.15, transform: 'translateY(6px) scale(.97)' },
          { opacity: 1, transform: 'none' }
        ]);
      else if (Math.abs(old.x - now.x) + Math.abs(old.y - now.y) > 1)
        animate(
          item,
          [{ transform: 'translate(' + (old.x - now.x) + 'px,' + (old.y - now.y) + 'px)' }, { transform: 'none' }],
          280
        );
    }
  }
  function init(app = false) {
    apps = app;
    tab = 'all';
    $('#query').value = '';
    $('#sort').selectedIndex = Math.max(0, sortKeys.indexOf(read('sort', 'selection')));
    $('#tags').value = $('#completion').value = $('#status').value = '';
    $('#extra').hidden = true;
    $('#filters').setAttribute('aria-expanded', 'false');
    pressed($('#games'), !apps);
    pressed($('#apps'), apps);
    $('#filters').hidden = apps;
    tabs();
    showStats();
    render();
    appTop();
  }
  function appTop() {
    app.scrollTo({ top: 0, behavior: 'instant' });
  }
  function display(list) {
    rows = list;
    save('display', rows ? 'list' : 'grid');
    render();
  }
  $('#grid').onclick = () => display(false);
  $('#list').onclick = () => display(true);
  $('#games').onclick = () => init();
  $('#apps').onclick = () => init(true);
  $('#brand').onclick = api.home;
  $('#filters').onclick = () => {
    $('#extra').hidden = !$('#extra').hidden;
    $('#filters').setAttribute('aria-expanded', !$('#extra').hidden);
  };
  $('#status').add(new Option('Tous', ''));
  ST.forEach((s, i) => $('#status').add(new Option(s, i)));
  $('#status').onchange = () => {
    tab = 'all';
    tabs();
    render();
  };
  $('#tags').onchange = $('#completion').onchange = render;
  $('#sort').onchange = () => {
    save('sort', sortKeys[$('#sort').selectedIndex]);
    render();
  };
  $('#query').oninput = () => {
    render();
    appTop();
  };
  $('#reset').onclick = $('#clear').onclick = () => init(apps);
  $('#recap').onclick = $('#see').onclick = recap;
  $('.close').onclick = () => modal.close();
  modal.onclick = (e) => {
    if (e.target === modal) modal.close();
  };
  $('#add').onclick = () => api.add();
  document.addEventListener(
    'keydown',
    (e) => {
      if (!isActive() || api.busy()) return;
      if (modal.open) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          modal.close();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopImmediatePropagation();
        $('#query').focus();
        $('#query').select();
      }
      if (e.key === 'Escape' && $('#query').value) {
        e.preventDefault();
        e.stopImmediatePropagation();
        $('#query').value = '';
        render();
        $('#query').focus();
      }
      if (activeControl()?.matches('input,select') && e.key.startsWith('Arrow')) e.stopImmediatePropagation();
    },
    true
  );
  function sync() {
    if (!isActive()) return;
    const model = api.model(),
      live = model.live;
    const recent = new Map(model.recent.map((n, i) => [n, i]));
    const ids = new Set();
    const next = model.games.map((g) => {
      const fallback = api.cover(g.n),
        wide = art.get(String(g.id)) || art.get('name:' + g.n) || fallback;
      const tall = api.portrait(g.n),
        m = Math.max(0, Number(g.m) || 0),
        fav = api.isFavorite(g),
        isLive = live === g.id;
      const active = g.s === 0 || g.s === 1;
      const last = Number(g.t || g.lastPlayedAt) || 0;
      const t = api.score(g.n),
        rating = Number(g.rating) || 0;
      const badge = [t?.ok ? tools.counts(t) + ' trophées' : '', rating ? rating.toLocaleString('fr-FR') + ' / 5' : '']
        .filter(Boolean)
        .join(' · ');
      const priority = (tall ? 1e7 : 0) + (fav ? 1e6 : 0) + (active ? 1e5 : 0) + Math.min(m, 99999);
      const rank =
        (isLive ? 1e9 : 0) +
        (active && wide !== fallback ? 1e8 : 0) +
        (recent.has(g.n) ? 1e7 - recent.get(g.n) * 100000 : 0) +
        (active ? 1e6 : 0) +
        (fav ? 1e5 : 0) +
        Math.min(m, 99999);
      ids.add(g.id);
      return {
        id: g.id,
        n: g.n,
        s: g.s,
        c: g.c,
        tags: g.tags,
        app: g.app,
        wide,
        tall,
        fallback,
        m,
        fav,
        live: isLive,
        last,
        priority,
        rank,
        badge
      };
    });
    const stamp = JSON.stringify(next),
      filter = api.filters();
    if (filter.key !== filterKey) {
      filterKey = filter.key;
      if (filter.q || filter.fav || filter.s != null || filter.c || started) {
        apps = false;
        $('#query').value = filter.q;
        tab = filter.fav ? 'fav' : (filter.s ?? 'all');
        $('#completion').value = filter.c;
        $('#status').value =
          filter.fav || (filter.s != null && !['0', '2', '3'].includes(String(filter.s))) ? (filter.s ?? '') : '';
        $('#sort').selectedIndex = Math.max(0, sortKeys.indexOf(filter.o));
        pressed($('#games'), true);
        pressed($('#apps'), false);
        $('#filters').hidden = false;
      }
      previous = '';
    }
    showStats();
    if (stamp === previous) return;
    previous = stamp;
    for (const id of entries.keys()) if (!ids.has(id)) entries.delete(id);
    games = next;
    const tag = filter.collection && filter.collection !== lastCollection ? filter.collection : $('#tags').value;
    lastCollection = filter.collection;
    const names = [...new Set(games.filter((g) => !g.app).flatMap((g) => g.tags))]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'fr'));
    $('#tags').replaceChildren(new Option('Toutes', ''), ...names.map((n) => new Option(n, n)));
    $('#tagsLabel').hidden = !names.length;
    if (names.includes(tag)) $('#tags').value = tag;
    const last = picks[slide]?.id;
    picks = games
      .filter((g) => !g.app && g.wide)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 6);
    slide =
      started && last != null
        ? Math.max(
            0,
            picks.findIndex((g) => g.id === last)
          )
        : 0;
    started = true;
    tabs();
    feature();
    render();
  }
  let filterKey,
    lastCollection,
    started = false;
  function schedule() {
    if (!isActive() || paintJob) return;
    paintJob = requestAnimationFrame(() => {
      paintJob = 0;
      sync();
    });
  }
  let artRequest = 0;
  async function refreshArtwork() {
    if (!isActive()) return;
    const seq = ++artRequest;
    try {
      const response = await fetch('/api/desktop-art-index', { cache: 'no-store' });
      if (!response.ok) return;
      const records = await response.json();
      if (seq !== artRequest || !isActive()) return;
      const next = new Map();
      for (const r of records)
        if (r.background) {
          next.set(String(r.id), r.background);
          next.set('name:' + r.name, r.background);
        }
      // No new images: skip rebuilding and rescoring the entire collection.
      if (next.size === art.size && [...next].every(([id, src]) => art.get(id) === src)) return;
      if (!art.size && next.size) {
        slide = -1;
        previous = '';
      }
      art = next;
      schedule();
    } catch {}
  }
  const legacyButton = button('Nouvelle bibliothèque', () => {
    api.exitSelection();
    chooseLayout(true);
    appTop();
  });
  legacyButton.type = 'button';
  legacyButton.className = 'btn';
  legacyButton.id = 'orbit-modern-view';
  legacyButton.hidden = true;
  document.querySelector('#app .header-actions').append(legacyButton);
  const classicLibrary = document.getElementById('theme-classic-library');
  classicLibrary.onchange = () => {
    if (!classicLibrary.checked) api.exitSelection();
    chooseLayout(!classicLibrary.checked, false);
  };
  function activate(on, focus = true) {
    classicLibrary.checked = !on;
    classicLibrary.disabled = false;
    enabled = on;
    save('layout', enabled ? 'mosaic' : 'theme');
    screen.toggleAttribute('data-mosaic', enabled);
    host.hidden = !enabled;
    legacyButton.hidden = enabled;
    if (enabled) {
      previous = '';
      sync();
      refreshArtwork();
    } else {
      api.restore();
      appTop();
      if (focus && screen.classList.contains("on")) legacyButton.focus({ preventScroll: true });
    }
  }
  // Electron changes the local port on restart. Only persist deliberate layout
  // choices, not a detour through advanced filters or multi-selection.
  let pendingLayout = Promise.resolve();
  function chooseLayout(modern, focus = true) {
    activate(modern, focus);
    pendingLayout = pendingLayout.then(async () => {
      const result = await fetch('/api/preferences', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classicLibrary: !modern })
      });
      if (!result.ok) throw new Error('library layout');
    }).catch(() => api.notify('Impossible de mémoriser la mise en page de la bibliothèque.'));
  }
  $('#classic').onclick = () => chooseLayout(false);
  function transfer() {
    const status = $('#status').value;
    api.transfer({
      q: $('#query').value,
      s: status !== '' ? Number(status) : typeof tab === 'number' ? tab : null,
      fav: tab === 'fav',
      collection: $('#tags').value,
      c: $('#completion').value,
      o: sortKeys[$('#sort').selectedIndex] === 'selection' ? 'nom' : sortKeys[$('#sort').selectedIndex]
    });
    activate(false);
  }
  $('#advanced').onclick = () => {
    transfer();
    api.advanced();
  };
  $('#multiple').onclick = () => {
    transfer();
    api.select(false);
  };
  function wake() {
    if (!isActive()) return;
    sync();
    refreshArtwork();
  }
  let wasOn = false;
  new MutationObserver(() => {
    const on = screen.classList.contains('on');
    if (on && !wasOn) wake();
    if (!on && modal.open) modal.close();
    wasOn = on;
  }).observe(screen, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('orbit:launcher-data', schedule);
  window.addEventListener('orbit:trophies', schedule);
  window.addEventListener('orbit:profiles-updated', schedule);
  setInterval(() => {
    if (isActive() && !document.hidden) showStats();
  }, 30000);
  $('#sort').selectedIndex = Math.max(0, sortKeys.indexOf(read('sort', 'selection')));
  const style = root.querySelector('link');
  style.onload = () => {
    ready = true;
    activate(enabled, false);
  };
  style.onerror = () => {
    host.remove();
    legacyButton.remove();
  };
  app.prepend(host);
  return {
    isActive,
    favorite: api.favorite,
    selectAll() {
      if (apps || api.busy() || modal.open || activeControl()?.matches('input,select,textarea')) return false;
      transfer();
      api.select(true);
      return true;
    },
    focusRoot: () => (modal.open ? modal : root),
    activeControl,
    pad(key) {
      if (!isActive() || api.busy()) return false;
      if (key === 'back' && modal.open) {
        modal.close();
        return true;
      }
      if (key === 'accept' && activeControl()) {
        if (activeControl().tagName === 'SELECT') {
          const control = activeControl();
          control.selectedIndex = (control.selectedIndex + 1) % control.options.length;
          control.dispatchEvent(new Event('change'));
          return true;
        }
        activeControl().click();
        return true;
      }
      return false;
    },
    originRect() {
      return origin?.isConnected ? origin.getBoundingClientRect() : null;
    },
    restoreFocus() {
      const id = origin?.closest('.entry')?.dataset.id;
      const replacement = id && coll.querySelector('.entry[data-id="' + CSS.escape(id) + '"] .card');
      const target = origin?.isConnected ? origin : replacement || $('#query');
      target.focus({ preventScroll: true });
      const top = originScroll;
      originScroll = null;
      if (top !== null && app.scrollTop !== top) app.scrollTop = top;
    }
  };
};
