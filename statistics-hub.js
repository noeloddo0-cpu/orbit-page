import { cinemaStats, gameStats, duration, fmtNumber as number } from '/themes/statistics-data.js';
import { dashboard } from '/desktop-studio.mjs';

const modes = [
  ['film', 'Films'],
  ['series', 'Séries'],
  ['games', 'Jeux']
];
const paths = {
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4',
  series: 'M3 5h18v13H3zM8 21h8M12 18v3',
  games: 'M3 10Q4 5 8 6h8q4-1 5 4l1 7q-1 4-5-1l-1-1H8l-1 1q-4 5-5 1zM6 11h4m-2-2v4m7-3h.1m2.8 2h.1',
  star: 'm12 3 2.85 5.85 6.46.94-4.67 4.55 1.1 6.43L12 17.73l-5.74 3.04 1.1-6.43-4.67-4.55 6.46-.94Z',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  list: 'M4 5h16M4 11h10M4 17h6m4 0 2 2 5-6',
  close: 'M6 6l12 12M6 18 18 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  play: 'M7 4v16l13-8Z'
};
const el = (tag, cls = '', text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = text;
  return n;
};
function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', paths[kind]);
  svg.append(path);
  return svg;
}
function button(label, fn, cls, shape) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = fn;
  if (shape) b.prepend(icon(shape));
  return b;
}
function card(title, sub, cls = '') {
  const section = el('section', 'sh-card ' + cls);
  section.append(el('h3', '', title));
  if (sub) section.append(el('p', 'sh-note', sub));
  return section;
}
function facts(rows) {
  const dl = el('dl', 'sh-facts');
  for (const [name, value, shape, extra] of rows) {
    const pair = el('div'),
      label = el('dt', '', name);
    if (shape) label.prepend(icon(shape));
    pair.append(label, el('dd', '', value));
    if (extra) pair.append(el('small', '', extra));
    dl.append(pair);
  }
  return dl;
}
const share = (n, total) => (total ? number((100 * n) / total) + ' %' : '—');
const plural = (n, s, p = s + 's') => number(n) + ' ' + (n > 1 ? p : s);
function highlight(node, fn, reset) {
  node.addEventListener('pointerenter', fn);
  node.addEventListener('focus', fn);
  node.addEventListener('pointerleave', () => {
    if (!node.matches(':focus-visible')) reset();
  });
  node.addEventListener('blur', reset);
}
function ring(rows, choose) {
  const total = rows.reduce((n, r) => n + r[1], 0);
  const box = el('div', 'sh-split'),
    wheel = el('div', 'sh-wheel'),
    legend = el('div', 'sh-legend');
  const palette = ['#fafafa', '#bcbcc1', '#89898f', '#68686d', '#525258', '#45454b', '#39393e'];
  const center = el('strong'),
    caption = el('small');
  wheel.append(center, caption);
  const redraw = (selected) => {
    let angle = 0;
    const stops = [];
    rows.forEach(([label, n], i) => {
      const next = angle + (total ? (360 * n) / total : 0);
      if (n)
        stops.push(
          (selected === -1 || i === selected ? palette[i] : '#373640') + ' ' + angle + 'deg ' + next + 'deg'
        );
      angle = next;
    });
    wheel.style.background = stops.length ? 'conic-gradient(' + stops.join(',') + ')' : '#303036';
    center.textContent = selected === -1 ? number(total) : share(rows[selected][1], total);
    caption.textContent = selected === -1 ? 'Au total' : rows[selected][0];
  };
  rows.forEach(([label, n, key], i) => {
    const row = choose ? button('', () => choose(label, key), 'sh-legend-row') : el('div', 'sh-legend-row');
    row.style.setProperty('--swatch', palette[i]);
    if (choose) row.disabled = !n;
    row.append(el('span', '', label), el('b', '', number(n)), el('small', '', share(n, total)));
    if (n)
      highlight(
        row,
        () => redraw(i),
        () => redraw(-1)
      );
    legend.append(row);
  });
  redraw(-1);
  box.append(wheel, legend);
  return box;
}
function bars(rows, fmt, choose) {
  const chart = el('div', 'sh-bars');
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (!max) return el('p', 'sh-empty', 'Aucune activité datée sur ces douze mois.');
  const hint = el('output', 'sh-hint');
  const reset = () => {
    hint.textContent = '';
  };
  for (const { label, value, key, full } of rows) {
    const text = full + ' · ' + fmt(value);
    const item = choose ? button('', () => choose(full, key), 'sh-col') : el('div', 'sh-col');
    const track = el('span', 'sh-track'),
      fill = el('i');
    fill.style.height = (100 * value) / max + '%';
    track.append(fill);
    item.append(el('b', '', value ? number(value) : ''), track, el('span', '', label));
    item.setAttribute('aria-label', text);
    if (!value) item.classList.add('zero');
    if (value === max) item.classList.add('peak');
    if (choose) item.disabled = !value;
    if (value)
      highlight(
        item,
        () => {
          hint.textContent = text;
        },
        reset
      );
    chart.append(item);
  }
  const wrap = el('div', 'sh-plot');
  wrap.append(chart, hint);
  return wrap;
}
function ranking(rows, fmt, choose) {
  if (!rows.length) return el('p', 'sh-empty', 'Aucune donnée disponible pour le moment.');
  const list = el('div', 'sh-rank');
  for (const [label, n] of rows) {
    const row = choose ? button('', () => choose(label), 'sh-rank-row') : el('div', 'sh-rank-row');
    const line = el('i');
    line.style.setProperty('--share', (100 * n) / rows[0][1] + '%');
    row.append(el('span', '', label), el('b', '', fmt(n)), line);
    list.append(row);
  }
  return list;
}
const monthName = (m) => new Date(m.start).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
function collection(api) {
  const s = gameStats(api.gameData()),
    box = el('div', 'sh-collection'),
    grid = el('div', 'sh-grid');
  box.append(
    el('h3', '', 'Ta bibliothèque'),
    facts([
      ['Jeux', number(s.total), 'games'],
      ['Sessions terminées', number(s.countSessions), 'list', duration(s.loggedMinutes) + ' enregistrées'],
      ['Durée moyenne', s.countSessions ? duration(s.average) : '—', 'time'],
      ['Plus longue session', s.countSessions ? duration(s.longest) : '—', 'play']
    ])
  );
  const statuses = card('Statuts des jeux'),
    platforms = card(
      'Plateformes',
      plural(s.platforms.length, 'plateforme connue', 'plateformes connues') +
        ' · ' +
        plural(s.unknown, 'jeu sans plateforme', 'jeux sans plateforme') +
        '. Un jeu peut figurer sur plusieurs plateformes.'
    );
  statuses.append(ring(s.statuses));
  platforms.append(ranking(s.platforms, number));
  const launches = card('Jeux les plus lancés', 'Sessions terminées'),
    months = card('Temps de jeu par mois', 'Sessions terminées sur douze mois, en heures');
  launches.append(ranking(s.launches, number));
  months.append(
    bars(
      s.timeline.map((m) => ({ ...m, full: monthName(m), value: m.value / 60 })),
      (n) => duration(n * 60)
    )
  );
  grid.append(statuses, platforms, months, launches);
  box.append(grid);
  return box;
}
function titles(items, open) {
  const list = el('div', 'sh-titles');
  for (const item of items) {
    const row = button('', () => open(item), 'sh-title');
    const art = el('span', 'sh-poster', item.title.slice(0, 1));
    if (item.poster) {
      const img = el('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => img.remove();
      img.src = item.poster;
      art.append(img);
    }
    const copy = el('span', 'sh-copy');
    copy.append(
      el('b', '', item.title),
      el('small', '', [item.year, ...(item.genres || []).slice(0, 2)].filter(Boolean).join(' · '))
    );
    row.append(art, copy);
    if (item.rating > 0) row.append(el('span', 'sh-mark', '★ ' + number(item.rating)));
    list.append(row);
  }
  return list;
}
function cinema(api, mode, body, open) {
  const film = mode === 'film',
    items = api.items().filter((i) => i.type === mode),
    now = new Date();
  const s = cinemaStats(items, mode, api.history(), now);
  const eventName = film ? 'visionnage' : 'épisode';
  const grid = el('div', 'sh-grid'),
    content = el('div', 'sh-content'),
    selection = el('div', 'sh-selection');
  const summary = facts([
    [film ? 'Films' : 'Séries', number(s.total), mode, plural(s.statuses.watched, film ? 'vu' : 'terminée')],
    ['Titres notés', number(s.rated), 'list', s.total ? share(s.rated, s.total) + ' de la collection' : ''],
    [
      'Note moyenne',
      s.average === null ? '—' : number(s.average) + ' / 5',
      'star',
      s.rated ? 'Sur ' + plural(s.rated, 'titre') : ''
    ],
    [
      film ? 'Visionnages datés' : 'Épisodes consignés',
      number(s.events),
      'time',
      film ? plural(s.repeats, 'revisionnage') : 'Historique daté'
    ]
  ]);
  body.append(summary, content, selection);
  selection.hidden = true;
  if (!items.length) {
    content.append(
      card(
        film ? 'Aucun film dans ta collection' : 'Aucune série dans ta collection',
        'Les statistiques apparaîtront dès le premier ajout.'
      )
    );
    return;
  }
  function inspect(label, matches) {
    const origin = document.activeElement,
      scroll = body.closest('dialog').scrollTop;
    const back = button(
      'Retour aux statistiques',
      () => {
        selection.hidden = true;
        content.hidden = false;
        selection.replaceChildren();
        body.closest('dialog').scrollTop = scroll;
        origin?.focus({ preventScroll: true });
      },
      'sh-back',
      'back'
    );
    const head = el('div', 'sh-subhead');
    head.append(back, el('h3', '', label + ' · ' + plural(matches.length, 'titre')));
    selection.replaceChildren(head, titles(matches, open));
    content.hidden = true;
    selection.hidden = false;
    body.closest('dialog').scrollTop = 0;
    back.focus({ preventScroll: true });
  }
  const distribution = card('Ta collection', 'Répartition par statut');
  distribution.append(
    ring(
      [
        ['À voir', s.statuses.watchlist, 'watchlist'],
        ['En cours', s.statuses.watching, 'watching'],
        [film ? 'Vus' : 'Terminées', s.statuses.watched, 'watched']
      ],
      (label, key) =>
        inspect(
          label,
          items.filter((i) => i.status === key)
        )
    )
  );
  const total = s.timeline.reduce((n, m) => n + m.value, 0);
  const trend = card(
    film ? 'Visionnages par mois' : 'Épisodes par mois',
    plural(total, eventName) + ' sur les 12 derniers mois'
  );
  if (total) {
    trend.append(
      bars(
        s.timeline.map((m) => ({ ...m, full: monthName(m) })),
        (n) => plural(n, eventName),
        (label, key) => {
          const range = s.timeline.find((m) => m.key === key);
          const matches = items.filter((i) =>
            film
              ? [...(i.watchedDates || []), i.watchedAt, i.firstWatchedAt].some(
                  (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d.startsWith(key)
                )
              : (i.episodeHistory || []).some(
                  (e) =>
                    e.s > 0 &&
                    e.e > 0 &&
                    e.at &&
                    +new Date(e.at) >= range.start &&
                    +new Date(e.at) < range.end
                )
          );
          inspect(label, matches);
        }
      )
    );
  } else {
    const pending = items.filter((i) => i.status === 'watching');
    const next = pending.length ? pending : items.filter((i) => i.status === 'watchlist');
    if (next.length) {
      trend.firstChild.textContent = pending.length ? 'En cours' : 'À voir';
      trend.append(titles(next.slice(0, 4), open));
    } else
      trend.append(
        el(
          'p',
          'sh-empty',
          film ? 'Aucun visionnage daté sur cette période.' : 'Aucun épisode daté sur cette période.'
        )
      );
  }
  const rating = card(
    'Tes notes',
    plural(s.total - s.rated, 'titre sans note', 'titres sans note') +
      (s.offScale ? ' · ' + s.offScale + ' hors demi-étoiles' : '')
  );
  if (s.ratings.some(Boolean))
    rating.append(
      bars(
        s.ratings.map((value, i) => ({
          label: number((i + 1) / 2),
          key: (i + 1) / 2,
          full: number((i + 1) / 2) + ' sur 5',
          value
        })),
        (n) => plural(n, 'titre'),
        (label, key) =>
          inspect(
            label,
            items.filter((i) => Number(i.rating) === key)
          )
      )
    );
  else rating.append(el('p', 'sh-empty', 'Aucune note par demi-étoile à afficher.'));
  const genres = card(
    'Genres les plus présents',
    plural(s.documented, 'titre renseigné', 'titres renseignés') + ' sur ' + s.total
  );
  genres.append(
    ranking(s.genres, number, (label) =>
      inspect(
        label,
        items.filter((i) => i.genres?.includes(label))
      )
    )
  );
  grid.append(trend, distribution, rating, genres);
  content.append(grid);
  const best = items
    .filter((i) => i.rating > 0)
    .sort((a, b) => b.rating - a.rating || a.title.localeCompare(b.title, 'fr'));
  if (best.length) {
    const favorites = card(film ? 'Films les mieux notés' : 'Séries les mieux notées');
    favorites.append(titles(best.slice(0, 6), open));
    content.append(favorites);
  }
  const since = s.since
    ? new Date(s.since + 'T12:00:00').toLocaleDateString('fr-FR', { dateStyle: 'long' })
    : '';
  const history = card(
    'Évolution de la collection',
    since ? 'Depuis le ' + since : 'Le suivi commence au prochain enregistrement.'
  );
  history.append(
    facts([
      ['Ajouts', s.changes.added],
      ['Premières notes', s.changes.rated],
      ['Notes révisées', s.changes.rerated],
      ['Passages au statut vu', s.changes.finished]
    ])
  );
  content.append(history);
}

export function openStatistics(api, initial = 'film') {
  if (document.getElementById('orbit-stats')?.open) return;
  const d = el('dialog', 'orbit-analytics'),
    header = el('header', 'sh-header'),
    title = el('h2', '', 'Statistiques');
  d.id = 'orbit-stats';
  title.id = 'sh-heading';
  d.setAttribute('aria-labelledby', title.id);
  const nav = el('nav', 'sh-nav'),
    body = el('article', 'sh-body'),
    close = button('', () => d.close(), 'sh-close', 'close');
  close.setAttribute('aria-label', 'Fermer');
  nav.setAttribute('aria-label', 'Statistiques par catégorie');
  const tabs = modes.map(([key, label]) => {
    const b = button(label, () => render(key), '', key);
    b.dataset.mode = key;
    nav.append(b);
    return b;
  });
  const rail = el('div', 'sh-rail');
  header.append(title, nav, close, rail);
  d.append(header, body);
  document.body.append(d);
  let job, signature, frame;
  const open = (item) => {
    d.close();
    api.view(item);
  };
  function render(mode, refresh = false) {
    if (mode === d.dataset.mode && !refresh) return;
    const data = mode === 'games' ? api.bridge.getData() : null;
    const version = data
      ? JSON.stringify([
          data.games.map((g) => [g.id, g.n, g.s, g.m]),
          data.sessions.length,
          data.sessions.at(-1),
          data.session
        ])
      : null;
    if (refresh && data && signature === version) return;
    signature = version;
    job?.abort();
    job = new AbortController();
    const oldScroll = d.scrollTop;
    const index = modes.findIndex(([id]) => id === mode);
    if (!refresh) tabs[index].focus({ preventScroll: true });
    nav.style.setProperty('--index', index);
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    d.dataset.mode = mode;
    rail.replaceChildren();
    body.replaceChildren();
    if (data) {
      dashboard(api.bridge, {
        ...api.options,
        host: { d, body, header: rail, signal: job.signal, collection: collection(api) }
      }).catch((error) => {
        console.error(error);
        if (body.isConnected && d.dataset.mode === 'games')
          body.append(el('p', 'sh-empty', 'Certaines statistiques de jeu sont indisponibles.'));
      });
    } else cinema(api, mode, body, open);
    d.scrollTop = refresh ? oldScroll : 0;
    if (!refresh && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      body.animate(
        [
          { opacity: 0.32, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' }
        ],
        { duration: 225, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
  }
  const changed = (e) => {
    if ((d.dataset.mode === 'games') !== (e.type === 'orbit:launcher-data') || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (d.open) render(d.dataset.mode, true);
    });
  };
  window.addEventListener('orbit:cinema-changed', changed);
  window.addEventListener('orbit:launcher-data', changed);
  d.addEventListener(
    'close',
    () => {
      job?.abort();
      cancelAnimationFrame(frame);
      window.removeEventListener('orbit:cinema-changed', changed);
      window.removeEventListener('orbit:launcher-data', changed);
      d.remove();
    },
    { once: true }
  );
  d.onclick = (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  };
  d.showModal();
  try {
    render(initial);
  } catch (error) {
    d.close();
    throw error;
  }
}
