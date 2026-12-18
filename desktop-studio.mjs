import { journal, hourBands } from './desktop-journal.mjs';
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
const time = (ms) => {
  const m = Math.round(ms / 60000);
  return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min';
};
const day = (stamp) => new Date(stamp).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const section = (body, title) => {
  const s = el('section');
  s.append(el('h3', title));
  body.append(s);
  return s;
};
const pair = (body, name, value) => {
  if (!value && value !== 0) return;
  const row = el('div', null, 'studio-pair');
  row.append(el('span', name), el('strong', value));
  body.append(row);
};
function dialog(title) {
  const previous = document.querySelector('#op-studio');
  previous?.close();
  previous?.remove();
  const d = el('dialog');
  d.id = 'op-studio';
  d.setAttribute('aria-label', title);
  const head = el('header');
  head.append(
    el('h2', title),
    button('Fermer', () => d.close())
  );
  const body = el('article');
  d.append(head, body);
  document.body.append(d);
  d.addEventListener('close', async () => {
    const exit = d.getAnimations().filter(animation => animation.transitionProperty === 'opacity');
    await Promise.allSettled(exit.map(animation => animation.finished));
    d.remove();
  }, { once: true });
  d.showModal();
  return { d, body };
}
function ranking(root, title, map) {
  if (!map.size) return;
  const s = section(root, title);
  const top = [...map].sort((a, b) => b[1] - a[1]).slice(0, 8);
  for (const [name, value] of top) {
    pair(s, name, time(value));
    s.lastChild.classList.add('studio-scale');
    s.lastChild.style.setProperty('--part', 100 * value / (top[0][1] || 1) + '%');
  }
}
function history(body, events) {
  const s = section(body, 'Dernières sessions de la période');
  if (!events.length) s.append(el('p', 'Aucune session datée pour cette période.'));
  for (const e of events.slice(0, 12)) pair(s, e.game, day(e.start) + ' · ' + time(e.ms));
}
async function request(path, signal) {
  const r = await fetch(path, {signal});
  if (!r.ok) throw Error();
  return r.json();
}
export async function activity(api, notifications = []) {
  const { body, d } = dialog('Journal de jeu'),
    data = api.getData();
  const records = data.session
    ? [...data.sessions, { game: data.session.name, start: data.session.start, end: Date.now() }]
    : data.sessions;
  d.classList.add('journal-stats');
  const tabs = el('nav'),
    content = el('div'),
    legacy = button('Toutes les statistiques Orbit', () => {
      d.close();
      api.openStatistics();
    });
  tabs.setAttribute('aria-label', 'Durée de la période');
  body.append(tabs, content, legacy);
  let period = 'month',
    index = {};
  let updateRankings;
  function addRankings(groups, games) {
    for (const [field, title] of [
      ['genres', 'Genres les plus joués'],
      ['franchises', 'Franchises les plus jouées']
    ]) {
      const group = new Map();
      for (const [name, ms] of games) {
        const labels = index[name]?.[field] || [];
        for (const label of new Set(labels)) group.set(label, (group.get(label) || 0) + ms);
      }
      ranking(groups, title, group);
    }
  }
  function render() {
    const a = journal(records, period),
      b = journal(records, period, Date.now(), 1),
      days = a.calendar.size;
    content.replaceChildren();
    for (const t of tabs.children) t.setAttribute('aria-pressed', String(t.value === period));
    const facts = section(content, day(a.start) + ' – ' + day(Math.min(Date.now(), a.end - 1)));
    pair(facts, 'Temps enregistré', time(a.total));
    pair(facts, 'Période précédente complète', time(b.total));
    pair(facts, 'Sessions', a.events.length);
    if (a.events.length) {
      pair(facts, 'Durée moyenne', time(a.average));
      pair(facts, 'Meilleure série', a.record + ' j');
      pair(facts, 'Journée record', day(a.bestDay[0]) + ' · ' + time(a.bestDay[1]));
    }
    const cal = section(content, 'Calendrier d’activité'),
      grid = el('div', null, 'studio-calendar'),
      note = el('output', 'Sélectionne un jour pour voir son temps de jeu.');
    const values = [...a.calendar.values()],
      peak = Math.max(1, ...values);
    const annual = period === 'year',
      first = (new Date(a.start).getDay() + 6) % 7;
    grid.dataset.mode = annual ? 'year' : 'month';
    let calendarIndex = first;
    if (!annual)
      for (const weekday of ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']) grid.append(el('small', weekday));
    for (const [t, ms] of a.calendar) {
      const date = new Date(t),
        week = Math.floor(calendarIndex / 7) + 1,
        weekday = calendarIndex % 7;
      const label = day(t) + ' · ' + time(ms);
      const cell = button(annual ? '' : String(date.getDate()), () => {
        note.textContent = label;
      });
      cell.style.gridColumn = annual ? week : weekday + 1;
      cell.style.gridRow = annual ? weekday + 2 : week + 1;
      if (annual && date.getDate() === 1) {
        const month = el('small', date.toLocaleDateString('fr-FR', { month: 'short' }));
        month.style.gridRow = 1;
        month.style.gridColumn = week;
        grid.append(month);
      }
      calendarIndex++;
      if (t > Date.now()) cell.disabled = true;
      cell.title = label;
      cell.setAttribute('aria-label', label);
      cell.style.setProperty('--strength', ms ? 30 + (70 * ms) / peak + '%' : '0%');
      cell.onfocus = () => {
        note.textContent = label;
      };
      if (ms && ms / peak >= .28) cell.style.setProperty('--label', '#0a0a0c');
      cell.onpointerenter = cell.onfocus;
      grid.append(cell);
    }
    cal.append(grid, note);
    if (days > 1) {
      const trend = section(content, 'Évolution du temps de jeu'),
        bars = el('div', null, 'studio-trend'),
        readout = el('output');
      const buckets = [],
        entries = [...a.calendar],
        span = days > 30 ? Math.ceil(days / 24) : 1;
      for (let i = 0; i < entries.length; i += span) {
        const slice = entries.slice(i, i + span);
        buckets.push({ start: slice[0][0], end: slice.at(-1)[0], ms: slice.reduce((n, x) => n + x[1], 0) });
      }
      const max = Math.max(1, ...buckets.map((v) => v.ms));
      for (const v of buckets) {
        const label = day(v.start) + (span > 1 ? ' – ' + day(v.end) : '') + ' · ' + time(v.ms),
          pick = button('', () => {
            readout.textContent = label;
          });
        pick.setAttribute('aria-label', label);
        pick.title = label;
        pick.onfocus = () => {
          readout.textContent = label;
        };
        pick.style.setProperty('--level', (100 * v.ms) / max + '%');
        pick.onpointerenter = pick.onfocus;
        bars.append(pick);
      }
      readout.textContent = 'Du ' + day(a.start) + ' au ' + day(a.end - 1);
      trend.append(bars, readout);
    }

    if (a.events.length) {
      const most = [...a.games].sort((x, y) => y[1] - x[1])[0];
      const activeDays = [...a.calendar.values()].filter(Boolean).length;
      const recap = section(content, 'Ton récapitulatif');
      recap.append(
        el(
          'p',
          most[0] +
            ' arrive en tête avec ' +
            time(most[1]) +
            '. Tu as joué ' +
            activeDays +
            ' jour' +
            (activeDays > 1 ? 's' : '') +
            ' sur la période.'
        )
      );
    }
    const groups = el('div', null, 'studio-columns');
    content.append(groups);
    ranking(groups, 'Jeux les plus joués', a.games);
    ranking(groups, 'Temps par plateforme', a.sources);
    updateRankings = () => addRankings(groups, a.games);
    updateRankings();
    const progress = section(content, 'Ma bibliothèque');
    pair(progress, 'Jeux terminés', data.games.filter((g) => Number(g.s) === 3).length + ' / ' + data.games.length);
    const tools = window.orbitDesktopTrophies;
    const lists = tools.library(api, data.games);
    if (lists.length) {
      const combined = tools.sum(lists.map(s => s.score));
      pair(progress, 'Trophées', tools.counts(combined));
    }
    history(content, a.events);
    const log = notifications.filter((n) => n.at >= a.start && n.at < a.end);
    if (log.length) {
      const latest = section(content, 'Notifications de lancement');
      for (const row of log) pair(latest, row.text, new Date(row.at).toLocaleString('fr-FR'));
    }
  }
  for (const [n, title] of [
    ['day', 'Jour'],
    ['week', 'Semaine'],
    ['month', 'Mois'],
    ['year', 'Année']
  ]) {
    const b = button(title, () => {
      period = n;
      render();
    });
    b.value = n;
    tabs.append(b);
  }
  render();
  try {
    index = await request('/api/desktop-index');
    if (d.open) updateRankings();
  } catch {}
}
export async function discovery(api, select, isFavorite) {
  const { body, d } = dialog('Découvrir dans ma bibliothèque'),
    data = api.getData();
  const status = el('p', 'Recherche dans ta bibliothèque…');
  body.append(status);
  let index = {};
  try {
    index = await request('/api/desktop-index');
  } catch {}
  if (!d.open) return;
  const weights = new Map(),
    interests = (g) => [...(index[g.n]?.genres || []), ...(api.detailsFor(g.n).collections || [])];
  for (const g of data.games) {
    const rating = Number(api.detailsFor(g.n).rating) || 0,
      minutes = Number(g.m) || 0;
    const weight =
      (isFavorite(g) ? 4 : 0) + Math.max(0, rating - 3) + (minutes > 0 ? Math.min(3, Math.log10(1 + minutes)) : 0);
    if (weight) for (const genre of new Set(interests(g))) weights.set(genre, (weights.get(genre) || 0) + weight);
  }
  const matches = data.games
    .filter((g) => !(g.m > 0) && Number(g.s) !== 3)
    .map((g) => {
      const tags = [...new Set(interests(g))]
        .filter((t) => weights.has(t))
        .sort((a, b) => weights.get(b) - weights.get(a));
      return { g, tags, score: tags.reduce((n, t) => n + weights.get(t), 0) };
    })
    .filter((v) => v.score)
    .sort((a, b) => b.score - a.score || a.g.n.localeCompare(b.g.n, 'fr'));
  status.textContent = matches.length
    ? 'À essayer selon tes favoris, tes notes et ton temps de jeu.'
    : 'Aucun jeu à découvrir ne partage encore de genre ou de collection avec tes jeux préférés.';
  for (const { g, tags } of matches.slice(0, 20)) {
    const row = el('div', null, 'studio-pair');
    row.append(
      button(g.n, () => {
        d.close();
        select(g);
      }),
      el('span', tags.join(' · '))
    );
    body.append(row);
  }
}
export function installations(api, sources, refresh, select) {
  const { d, body } = dialog('Installations sur ce PC');
  const reload = button('Actualiser la détection', async () => {
      reload.disabled = true;
      try {
        const ok = await refresh();
        msg.textContent = ok ? 'Détection actualisée.' : 'Détection indisponible.';
        render();
      } finally {
        reload.disabled = false;
      }
    }),
    msg = el('output'),
    list = el('div');
  body.append(reload, msg, list);
  render();
  function render() {
    list.replaceChildren();
    const groups = new Map();
    for (const g of api.getData().games) {
      for (const source of sources(g)) {
        if (!groups.has(source.store)) groups.set(source.store, new Map());
        groups.get(source.store).set(source.id, g);
      }
    }
    if (!groups.size) list.append(el('p', 'Aucune installation associée à un jeu de ta bibliothèque.'));
    for (const [name, games] of groups) {
      const s = section(list, name + ' · ' + games.size);
      for (const g of [...games.values()].sort((a, b) => a.n.localeCompare(b.n, 'fr')))
        s.append(
          button(g.n, () => {
            d.close();
            select(g);
          })
        );
    }
  }
}

export function compareGames(games, api, sourcesFor, openDossier) {
  const { d, body } = dialog('Comparer deux jeux');
  const layout = el('div', null, 'studio-comparison');
  const state = api.getData();
  for (const game of games) {
    const column = section(layout, game.n);
    const art = new Image();
    art.alt = '';
    api.loadGameArt(art, game.n, true, null, () => (art.hidden = true));
    column.prepend(art);
    const sessions = state.sessions.filter((s) => s.game === game.n);
    const period = journal(sessions, 'month');
    const details = api.detailsFor(game.n);
    const trophy = window.orbitDesktopTrophies.forGame(api, game.n);
    pair(column, 'Temps personnel', time((game.m || 0) * 60000));
    pair(column, 'Ce mois-ci', time(period.total));
    pair(column, 'Sessions ce mois-ci', period.events.length);
    pair(column, 'Ma note', details.rating > 0 ? details.rating + ' / 5' : 'Non noté');
    pair(column, 'Installation', [...new Set(sourcesFor(game).map((s) => s.store))].join(', ') || 'Non détectée');
    pair(column, 'Trophées', trophy?.synced ? trophy.unlocked + ' / ' + trophy.total : 'Non synchronisés');
    column.append(
      button('Dossier du jeu', () => {
        d.close();
        openDossier(game);
      })
    );
  }
  body.append(layout);
}
// Shared by the rolling activity dashboard and by calendar periods in Memories.
function activityWidgets(api, options, games) {
  const sum = (values) => [...values].reduce((a, b) => a + b, 0);
  const active = (r) => [...r.calendar.values()].filter(Boolean).length;
  const activeDays = r => active(r) + (active(r) > 1 ? ' jours actifs' : ' jour actif');
  const sorted = (m) => [...m].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const slots = ['00h – 08h', '08h – 12h', '12h – 18h', '18h – 00h'];
  const fr = (t, opts) => new Date(t).toLocaleDateString('fr-FR', opts);
  const fmt = (ms) => {
    const m = Math.round(ms / 60000);
    if (!m && ms > 0) return '< 1 min';
    return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') + 'm' : '');
  };
  const decimal = (ms) =>
    ms < 3600000
      ? fmt(ms)
      : (ms / 3600000).toLocaleString('fr', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' h';
  const percent = (n, total) => Math.round((n * 100) / (total || 1)) + ' %';
  const box = (cls, ...nodes) => {
    const n = el('div', null, cls);
    n.append(...nodes);
    return n;
  };
  const text = (s, cls) => el('span', s, cls);
  const svg = (tag, attrs = {}) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const glyph = (path) => {
    const n = svg('svg', {
      viewBox: '0 0 24 24',
      width: 16,
      height: 16,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.65,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': true
    });
    n.append(svg('path', { d: path }));
    return n;
  };
  const icon = (name) => {
    const game = games.get(name),
      img = el('img'),
      wrap = text(
        name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => Array.from(w)[0])
          .join('')
          .toUpperCase(),
        'ax-icon'
      );
    wrap.setAttribute('aria-hidden', 'true');
    const urls = [
      ...new Set(
        [
          game && options.visual?.(game, 'icon'),
          game && options.visual?.(game, 'grid'),
          api.portraitFor?.(name),
          api.coverFor?.(name)
        ].filter(Boolean)
      )
    ];
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    const fallback = () => {
      if (urls.length) img.src = urls.shift();
      else img.remove();
    };
    img.onload = () => wrap.classList.add('loaded');
    img.onerror = fallback;
    wrap.append(img);
    fallback();
    return wrap;
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const jump = (n) => n.scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' });
  function swap(n) {
    if (reduced.matches) return;
    n.getAnimations()
      .filter((a) => a.id === 'activity-swap')
      .forEach((a) => a.cancel());
    n.animate(
      [
        { opacity: 0.42, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'none' }
      ],
      { id: 'activity-swap', duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' }
    );
  }
  function hover(b, fn) {
    b.onpointerenter = (e) => {
      if (e.pointerType !== 'touch') fn();
    };
    b.onfocus = fn;
  }
  function change(n, prev, caption) {
    if (!prev) return text(caption || '');
    const diff = Math.round(((n - prev) * 100) / prev);
    const chip = text((diff > 0 ? '↑ ' : diff < 0 ? '↓ ' : '') + Math.abs(diff) + '%', 'ax-change');
    chip.dataset.sign = Math.sign(diff);
    return chip;
  }
  function line(n, max, i = 0) {
    const fill = el('i');
    fill.style.width = (100 * n) / max + '%';
    fill.style.setProperty('--tone', ['#fafafa', '#cfcfd3', '#aaaab1', '#87878f', '#707079'][i % 5]);
    return box('ax-track', fill);
  }
  function segmented(labels, run) {
    const nav = el('nav', null, 'ax-switch');
    labels.forEach((s, i) => nav.append(button(s, () => select(i))));
    function select(i) {
      if (nav.children[i].getAttribute('aria-pressed') === 'true') return;
      [...nav.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      nav.style.setProperty('--index', i);
      run(i);
    }
    nav.style.setProperty('--count', labels.length);
    return { nav, select };
  }
  // One tab stop per heat map. Arrow navigation follows the visible grid.
  function roving(group, vertical, horizontal) {
    const cells = () => [...group.querySelectorAll('button')];
    const tabStops = () =>
      cells().forEach((b, i) => {
        b.tabIndex = i ? -1 : 0;
      });
    tabStops();
    group.addEventListener('focusin', (e) => {
      group.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
      e.target.tabIndex = 0;
    });
    group.onkeydown = (e) => {
      const buttons = cells(),
        i = buttons.indexOf(e.target);
      const delta = {
        ArrowDown: vertical,
        ArrowUp: -vertical,
        ArrowRight: horizontal,
        ArrowLeft: -horizontal,
        Home: -i,
        End: buttons.length - 1 - i
      }[e.key];
      if (!delta) return;
      e.preventDefault();
      e.stopPropagation();
      buttons[i + delta]?.focus();
    };
    return tabStops;
  }
  const trophy = 'M6 4h12v5a6 6 0 0 1-12 0V4ZM6 6H2q0 7 5 7m11-7h4q0 7-5 7m-5 2v5m-4 0h8';
  const clock = 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2';
  function renderPlot(plot, map) {
    const entries = sorted(map), total = sum(map.values());
    plot.replaceChildren();
    if (!entries.length) {
      plot.append(el('p', 'Aucun temps enregistré sur cette période.'));
      return;
    }
    const focus = el('output', null, 'ax-focus'),
      columns = box('analytics-bars'),
      list = box('ax-list');
    const picks = [],
      rows = [];
    let selected = 0,
      displayed = -1;
    function select(i) {
      if (i === displayed) return;
      const [name, ms] = entries[i];
      for (const buttons of [picks, rows]) {
        buttons[displayed]?.setAttribute('aria-pressed', 'false');
        buttons[i]?.setAttribute('aria-pressed', 'true');
      }
      displayed = i;
      focus.replaceChildren(icon(name), el('b', name), text(decimal(ms)), el('small', '·  ' + percent(ms, total)));
      focus.title = name + ' · ' + fmt(ms);
      swap(focus);
    }
    function wire(b, i) {
      const [name, ms] = entries[i];
      b.setAttribute('aria-label', name + ' · ' + fmt(ms));
      b.setAttribute('aria-pressed', 'false');
      b.onclick = () => {
        selected = i;
        select(i);
      };
      hover(b, () => select(i));
    }
    function addRow(i) {
      const [name, ms] = entries[i],
        b = button('');
      b.className = 'analytics-row';
      wire(b, i);
      b.append(icon(name), el('b', name), text(decimal(ms)), line(ms, entries[0][1], i));
      list.append(b);
      rows.push(b);
    }
    entries.slice(0, 8).forEach(([name, ms], i) => {
      const b = button(''),
        bar = el('i');
      bar.style.height = (100 * ms) / entries[0][1] + '%';
      b.append(el('small', decimal(ms)), box('ax-column', bar), icon(name));
      wire(b, i);
      picks.push(b);
      columns.append(b);
    });
    for (let i = 0; i < Math.min(50, entries.length); i++) addRow(i);
    if (entries.length > 50) {
      const more = button('Afficher la suite', () => {
        more.remove();
        const next = rows.length,
          end = Math.min(entries.length, next + 50);
        for (let i = rows.length; i < end; i++) addRow(i);
        if (rows.length < entries.length) list.append(more);
        resetStops();
        rows[next]?.focus();
      });
      list.append(more);
    }
    const resetStops = roving(list, 1, 0);
    roving(columns, 0, 1);
    plot.onpointerleave = () => select(selected);
    plot.onfocusout = (e) => {
      if (!plot.contains(e.relatedTarget)) select(selected);
    };
    plot.append(focus, columns, list);
    select(0);
    swap(plot);
  }
  function renderRecap(rec, title, r, previous, annual = false) {
    const podium = sorted(r.games).slice(0, 3), scope = annual ? 'de l’année' : 'du mois';
    const name = fr(r.start, annual ? {year:'numeric'} : {month:'long',year:'numeric'});
    title.replaceChildren(
      glyph('M9 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM18 2v5m-2.5-2.5h5M18 15v6m-3-3h6'),
      (annual ? 'Récap annuel · ' : 'Récap mensuel · ') + name[0].toUpperCase() + name.slice(1)
    );
    rec.replaceChildren();
    swap(rec);
    if (!podium.length) {
      rec.append(el('p', 'Aucune session datée pour cette période.'));
      return;
    }
    const [leader, ms] = podium[0],
      left = box('ax-leader'),
      right = box('ax-podium', el('small', 'Podium ' + scope));
    const delta = change(r.total, previous.total, '');
    delta.title = annual ? 'Par rapport à l’année précédente' : 'Par rapport au mois précédent complet';
    const times = hourBands(r.events).flat(),
      best = times.indexOf(Math.max(...times));
    const label = days[best % 7] + ' · ' + ['Nuit', 'Matin', 'Après-midi', 'Soir'][Math.floor(best / 7)];
    const award = text('Jeu #1 ' + scope, 'ax-gold');
    award.prepend(glyph(trophy));
    const fact = (l, v) => box('', el('small', l), el('b', v));
    left.append(
      el('small', 'Temps de jeu ' + scope),
      box('ax-head', el('strong', fmt(r.total)), delta),
      box(
        'ax-winner',
        icon(leader),
        box('', award, el('b', leader), el('small', fmt(ms) + ' · ' + percent(ms, r.total) + ' ' + scope))
      ),
      line(ms, r.total),
      box(
        'ax-facts',
        fact('Jours actifs', active(r) + ' j'),
        fact('Série max', r.record + ' j'),
        fact('Créneau favori', label)
      )
    );
    podium.forEach(([n, value], i) =>
      right.append(
        box('ax-place', el('small', '#' + (i + 1)), icon(n), el('b', n), text(fmt(value)), line(value, ms, i))
      )
    );
    const longest = r.events.reduce((a, b) => (a.ms > b.ms ? a : b));
    right.append(
      box('ax-longest', glyph(clock), text('Plus longue session'), el('b', fmt(longest.ms) + ' · ' + longest.game))
    );
    rec.append(left, right);
  }
  const tones = ['#252527', '#3c3c3f', '#67676b', '#a8a8ac', '#ededee'];
  function legend(a, b) {
    return box(
      'ax-legend',
      text(a),
      ...tones.map((t) => {
        const dot = el('i');
        dot.style.background = t;
        return dot;
      }),
      text(b)
    );
  }
  function heat(ms, max, out, label) {
    const btn = button('', () => {
      out.textContent = label;
    });
    btn.style.setProperty('--tone', tones[ms ? Math.ceil((4 * ms) / max) : 0]);
    btn.setAttribute('aria-label', label);
    hover(btn, btn.onclick);
    return btn;
  }
  function renderCalendar(body, year) {
    const cal = section(body, 'Calendrier d’activité · ' + fmt(year.total)),
      grid = box('analytics-calendar'),
      note = el('output');
    let streak = 0;
    for (const [t, ms] of [...year.calendar].reverse()) {
      if (t > Date.now()) continue;
      if (!ms) break;
      streak++;
    }
    cal.append(
      box(
        'ax-head',
        el('small', activeDays(year) + ' · Série de ' + streak + ' j · Record : ' + year.record + ' j'),
        legend('Moins', 'Plus')
      ),
      grid,
      note
    );
    const peak = Math.max(1, ...year.calendar.values());
    let dayIndex = (new Date(year.start).getDay() + 6) % 7,
      previous = -5;
    for (const i of [0, 2, 4]) {
      const n = el('small', days[i].slice(0, 3));
      n.style.gridArea = i + 2 + ' / 1';
      grid.append(n);
    }
    for (const [t, ms] of year.calendar) {
      const col = 2 + Math.floor(dayIndex / 7),
        row = 2 + (dayIndex % 7);
      const label = fmt(ms) + ' · ' + fr(t, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      const cell = heat(ms, peak, note, label);
      if (t > Date.now()) { cell.disabled = true; cell.setAttribute('aria-label', fr(t, {dateStyle:'long'}) + ' · à venir'); }
      cell.style.gridArea = row + ' / ' + col;
      if ((t === year.start || new Date(t).getDate() === 1) && col - previous >= 3) {
        const marker = el('small', fr(t, { month: 'short' }));
        marker.style.gridArea = '1 / ' + col;
        grid.append(marker);
        previous = col;
      }
      grid.append(cell);
      dayIndex++;
    }
    roving(grid, 1, 7);
    return cal;
  }
  function renderHabits(duo, year, caption = 'Sessions sur 365 jours · heure locale') {
    const habits = section(duo, 'Habitudes de jeu par heure'),
      matrix = box('analytics-matrix'),
      bands = hourBands(year.events),
      max = Math.max(...bands.flat()),
      detail = el('output');
    habits.append(
      box('ax-head', el('small', caption), legend('0', fmt(max))),
      matrix,
      detail
    );
    matrix.append(text(''), ...days.map((s) => el('small', s.slice(0, 3))));
    bands.forEach((row, i) => {
      matrix.append(el('small', slots[i]));
      row.forEach((ms, j) => matrix.append(heat(ms, max, detail, days[j] + ' · ' + slots[i] + ' · ' + fmt(ms))));
    });
    roving(matrix, 7, 1);
    return habits;
  }
  return { sum, active, activeDays, sorted, fr, fmt, percent, box, text, svg, glyph, icon, jump,
    hover, change, line, segmented, trophy, clock, renderPlot, renderRecap, renderCalendar, renderHabits };
}

export function periodActivity(api, options, report, previous, annual) {
  const {box, fmt, renderPlot, renderRecap, renderCalendar, renderHabits} =
    activityWidgets(api, options, new Map(options.games.map(g => [g.n, g])));
  const body = box('orbit-analytics oh-report');
  const play = section(body, 'Temps de jeu par jeu'), plot = box('ax-plot');
  play.append(el('small', 'Total cumulé · ' + fmt(report.total)), plot);
  renderPlot(plot, report.games);
  if (!report.total) return body;
  const recap = section(body, ''), rec = box('ax-month');
  recap.append(rec);
  renderRecap(rec, recap.firstChild, report, {total:previous.time}, annual);
  const records = annual ? body : box('oh-records');
  if (!annual) body.append(records);
  const calendar = renderCalendar(records, report);
  const day = report.bestDay;
  if (day) {
    const out = calendar.querySelector('output');
    const best = 'Meilleure journée · ' + new Date(day[0]).toLocaleDateString('fr-FR',{day:'numeric', month:'long'}) + ' · ' + fmt(day[1]);
    const reset = () => { out.textContent = best; };
    calendar.onpointerleave = reset;
    calendar.onfocusout = e => { if (!calendar.contains(e.relatedTarget)) reset(); };
    reset();
  }
  renderHabits(records, report, 'Sessions de la période · heure locale');
  return body;
}

export async function dashboard(api, options = {}) {
  // The main statistics window and the launcher share the same activity renderer.
  const host = options.host;
  const { body, d } = host || dialog('Statistiques · Activité');
  d.classList.add('orbit-analytics');
  const data = api.getData(),
    now = Date.now();
  const records = data.session
    ? [...data.sessions, { game: data.session.name, start: data.session.start, end: now }]
    : data.sessions;
  const report = (period, offset = 0) => journal(records, period, now, offset);
  const today = report(1),
    week = report(7),
    prior = report(7, 1),
    month = report(30),
    year = report(365);
  const lifetime = new Map(data.games.map((g) => [g.n, Math.max(0, Number(g.m) || 0) * 60000]));
  const games = new Map(data.games.map((g) => [g.n, g]));
  const { sum, active, activeDays, sorted, fr, fmt, percent, box, text, svg, glyph, icon, jump,
    hover, change, line, segmented, trophy, clock, renderPlot, renderRecap, renderCalendar, renderHabits } = activityWidgets(api, options, games);
  const top = sorted(lifetime);
  const cards = box('analytics-cards');
  body.append(cards);
  function card(label, hint, ms, ...foot) {
    const heading = el('h3', label),
      meta = el('small', hint),
      value = el('strong', fmt(ms)),
      caption = box('ax-caption', ...foot);
    const n = el('section');
    cards.append(n);
    n.append(box('ax-head', heading, meta), value, caption);
    if (fmt(ms).length > 9) value.classList.add('ax-long-value');
    n.onpointerleave = () => restore();
    n.onfocusout = (e) => {
      if (!n.contains(e.relatedTarget)) restore();
    };
    function restore() {
      heading.textContent = label;
      value.textContent = fmt(ms);
      caption.replaceChildren(...foot);
      n.querySelectorAll('.peek').forEach((e) => e.classList.remove('peek'));
    }
    function peek(btn, title, duration, sub) {
      restore();
      btn.classList.add('peek');
      heading.textContent = title;
      value.textContent = fmt(duration);
      caption.textContent = sub;
    }
    return { n, meta, peek, restore };
  }
  const daily = [...week.calendar],
    baseline = week.total / 7;
  const first = card(
    'Aujourd’hui',
    '3 jours',
    today.total,
    change(today.total, baseline, ''),
    text(baseline ? 'vs moy. 7 j' : 'Aucune partie')
  );
  const second = card(
    '7 derniers jours',
    week.events.length + ' sess.',
    week.total,
    change(week.total, prior.total, ''),
    text(prior.total ? 'vs 7 j préc.' : activeDays(week))
  );
  const third = card(
    '30 derniers jours',
    active(month) + '/30 j',
    month.total,
    text(month.events.length ? 'Moy. ' + fmt(month.average) + ' / session' : 'Aucune partie')
  );
  const stores = new Map();
  for (const g of data.games) {
    const label = options.store?.(g);
    if (label) stores.set(label, (stores.get(label) || 0) + 1);
  }
  const counts = [...stores].map(([name, n]) => n + ' ' + name).join(' · ');
  const totalCard = card('Temps de jeu total', '', sum(lifetime.values()), text(counts || data.games.length + ' jeux'));
  totalCard.n.title = counts || 'Cumul de la bibliothèque, heures importées comprises';
  function miniBars(c, entries, labels) {
    const mini = box('analytics-mini-bars'),
      max = Math.max(1, ...entries.map((e) => e[1]));
    if (entries.length <= 3) mini.classList.add('few');
    entries.forEach(([name, ms], i) => {
      const title = labels?.[i] || name;
      const b = button('', () => c.peek(b, title, ms, labels ? day(name) : 'N° ' + (i + 1) + ' du classement'));
      b.setAttribute('aria-label', title + ' · ' + fmt(ms));
      hover(b, b.onclick);
      const bar = el('i');
      bar.style.height = (100 * ms) / max + '%';
      b.append(bar);
      mini.append(b);
    });
    c.n.append(mini);
  }
  miniBars(first, daily.slice(-3), ['Avant-hier', 'Hier', 'Aujourd’hui']);
  miniBars(totalCard, top.slice(0, 8));
  const spark = box('analytics-spark'),
    svgLine = svg('svg', { viewBox: '0 0 84 42', 'aria-hidden': true });
  const maxDay = Math.max(1, ...daily.map((e) => e[1])),
    pts = daily.map(([, v], i) => [6 + i * 12, 38 - (34 * v) / maxDay]);
  const dot = svg('circle', { r: 3, cy: pts[6][1], cx: 78 });
  svgLine.append(svg('polyline', { points: pts.join(' ') }), dot);
  spark.append(svgLine);
  daily.forEach(([t, ms], i) => {
    const label = fr(t, { weekday: 'short', day: 'numeric', month: 'short' });
    const b = button('', () => {
      second.peek(b, label, ms, 'Sur les 7 derniers jours');
      dot.setAttribute('cx', pts[i][0]);
      dot.setAttribute('cy', pts[i][1]);
    });
    hover(b, b.onclick);
    b.setAttribute('aria-label', label + ' · ' + fmt(ms));
    spark.append(b);
  });
  const endSpark = () => {
    dot.setAttribute('cx', 78);
    dot.setAttribute('cy', pts[6][1]);
  };
  second.n.addEventListener('pointerleave', endSpark);
  second.n.addEventListener('focusout', endSpark);
  second.n.append(spark);
  const circle = button(percent(active(month), 30), () => {
    forced = 3;
    showNav(3);
    jump(cal);
  });
  circle.className = 'analytics-frequency';
  circle.style.setProperty('--ratio', (active(month) / 30) * 360 + 'deg');
  circle.setAttribute('aria-label', activeDays(month) + ' sur 30. Voir le calendrier');
  hover(circle, () => third.peek(circle, '30 derniers jours', month.total, activeDays(month) + ' sur 30'));
  third.n.append(circle);
  const play = section(body, 'Temps de jeu par jeu'),
    subtitle = el('small'),
    plot = box('ax-plot');
  const periods = segmented(['Jour', 'Semaine', 'Mois', 'Total'], chart);
  play.replaceChildren(box('ax-head', box('', play.firstChild, subtitle), periods.nav), plot);
  function chart(index) {
    const map = [today.games, week.games, month.games, lifetime][index],
      total = sum(map.values());
    subtitle.replaceChildren('Total cumulé · ', el('b', fmt(total)));
    subtitle.title = [
      'Aujourd’hui',
      '7 derniers jours',
      '30 derniers jours',
      'Bibliothèque, heures importées comprises'
    ][index];
    renderPlot(plot, map);
  }
  periods.select(3);
  const recap = section(body, ''),
    title = recap.firstChild,
    rec = box('ax-month');
  const months = segmented(['Ce mois', 'Mois dernier'], monthly);
  recap.replaceChildren(
    box('ax-head', box('', title, el('small', 'Vos temps forts et records personnels du mois')), months.nav),
    rec
  );
  function monthly(offset) {
    renderRecap(rec, title, report('month', offset), report('month', offset + 1));
  }
  months.select(0);
  const cal = renderCalendar(body, year);
  const gauge = section(body, 'Indice d’activité hebdomadaire');
  function score(r) {
    const regularity = Math.round((active(r) * 50) / 7),
      volume = Math.min(50, Math.round((r.total * 50) / 50400000));
    return [regularity + volume, regularity, volume];
  }
  const points = score(week),
    before = score(prior);
  const dial = button(''),
    arc = svg('svg', { viewBox: '0 0 240 136', 'aria-hidden': true }),
    read = el('strong'),
    unit = el('small');
  dial.className = 'analytics-gauge';
  dial.append(arc, read, unit);
  const xy = (r, n) => [120 - r * Math.cos((n * Math.PI) / 100), 120 - r * Math.sin((n * Math.PI) / 100)];
  const ticks = [];
  for (let i = 0; i <= 30; i++) {
    const [x1, y1] = xy(i % 5 ? 109 : 104, (i * 100) / 30),
      [x2, y2] = xy(117, (i * 100) / 30);
    const tick = svg('line', { x1, y1, x2, y2 });
    arc.append(tick);
    ticks.push(tick);
  }
  const path = {
    d: 'M 34 120 A 86 86 0 0 1 206 120',
    fill: 'none',
    'stroke-width': 18,
    'stroke-linecap': 'round',
    pathLength: 100
  };
  const meter = svg('path', { ...path, stroke: '#b2b2b9', 'stroke-dasharray': '100 100' }),
    knob = svg('circle', { r: 9, fill: '#19191b', stroke: 'white', 'stroke-width': 3 });
  arc.append(svg('path', { ...path, stroke: '#303033' }), meter, knob);
  const filters = box('ax-chips'),
    details = box('ax-score-detail'),
    delta = el('small');
  const topWeek = sorted(week.games)[0];
  const description = topWeek
    ? topWeek[0] +
      ' représente ' +
      percent(topWeek[1], week.total) +
      ' de votre temps sur 7 jours (' +
      fmt(week.total) +
      ' sur ' +
      activeDays(week) +
      ').'
    : 'Aucune session au cours des 7 derniers jours.';
  const verdict = !topWeek
    ? 'Semaine sans activité'
    : points[0] >= 80
      ? 'Semaine très active'
      : points[0] >= 50
        ? 'Bonne régularité'
        : 'Semaine modérée';
  details.append(el('strong', verdict), el('p', description), filters, delta);
  let mode = 0;
  function showScore(i) {
    mode = i;
    const limit = i ? 50 : 100,
      n = (points[i] * 100) / limit,
      diff = points[i] - before[i];
    read.textContent = points[i];
    unit.textContent = 'sur ' + limit + ' points';
    dial.setAttribute('aria-label', 'Indice ' + points[i] + ' sur ' + limit + '. Revenir à l’indice global');
    meter.style.strokeDashoffset = 100 - n;
    meter.style.opacity = n ? 1 : 0;
    knob.style.transform = 'rotate(' + n * 1.8 + 'deg)';
    ticks.forEach((t, j) => t.classList.toggle('lit', (j * 100) / 30 <= n));
    [...filters.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j + 1 === i)));
    delta.textContent =
      (diff > 0 ? '+' : '') +
      diff +
      (Math.abs(diff) === 1 ? ' pt' : ' pts') +
      ' sur 7 j · 50 pts pour 7 jours actifs · 50 pts pour 14 h de jeu';
  }
  knob.setAttribute('cx', 34);
  knob.setAttribute('cy', 120);
  dial.onclick = () => showScore(0);
  dial.onpointermove = (e) => {
    if (e.pointerType === 'touch') return;
    const rect = arc.getBoundingClientRect(),
      x = ((e.clientX - rect.left) * 240) / rect.width - 120,
      y = 120 - ((e.clientY - rect.top) * 136) / rect.height;
    if (y < 0 || Math.hypot(x, y) < 66) {
      showScore(mode);
      return;
    }
    const value = Math.round((Math.atan2(y, -x) * 10) / Math.PI) * 10;
    read.textContent = value;
    unit.textContent = 'Palier · ' + value + ' %';
    ticks.forEach((t, i) => t.classList.toggle('lit', Math.abs(value - (i * 100) / 30) < 5));
  };
  dial.onpointerleave = () => showScore(mode);
  for (const [i, label] of ['Régularité', 'Volume'].entries()) {
    const pick = button(label + ' · ' + points[i + 1] + '/50', () => showScore(mode === i + 1 ? 0 : i + 1));
    filters.append(pick);
  }
  const breakdown = button('Voir le détail par jeu →', () => {
    forced = 1;
    showNav(1);
    periods.select(1);
    jump(play);
    periods.nav.children[1].focus({ preventScroll: true });
  });
  breakdown.className = 'ax-link';
  filters.append(breakdown);
  showScore(0);
  gauge.append(box('analytics-score', dial, details));
  const duo = box('analytics-duo');
  body.append(duo);
  renderHabits(duo, year);
  const disk = section(duo, 'Répartition du stockage'),
    status = el('small', 'Lecture des installations Steam…');
  disk.append(status);
  const recent = section(body, 'Dernières sessions enregistrées'),
    journalRows = box('analytics-session-list');
  recent.append(el('small', 'Journal des sessions datées · 365 derniers jours'), journalRows);
  for (const event of year.events.slice(0, 8)) {
    const stamp = new Date(event.start),
      date =
        fr(event.start, { day: '2-digit', month: '2-digit', year: 'numeric' }) +
        ' · ' +
        stamp.toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' });
    const name = event.game || 'Jeu inconnu';
    const row = box('ax-session', icon(name), box('', el('b', name), el('small', date)), text(fmt(event.ms)));
    row.querySelector('small').prepend(glyph(clock));
    row.title = name + ' · ' + date;
    journalRows.append(row);
  }
  if (!year.events.length) recent.append(el('p', 'Aucune session datée sur les 365 derniers jours.'));
  const actions = box(
    'ax-end',
    button('Journal complet', () => {
      d.close();
      options.journal ? options.journal() : activity(api);
    }),
    button('Toutes les statistiques Orbit', () => {
      d.close();
      api.openStatistics();
    })
  );
  if (host) {
    actions.lastChild.remove();
    body.append(host.collection);
  }
  body.append(actions);
  const header = host?.header || d.querySelector('header'),
    close = header.lastChild,
    nav = el('nav', null, 'ax-nav');
  if (host) header.append(nav);
  else {
    close.setAttribute('aria-label', 'Fermer');
    close.replaceChildren(glyph('M5 5l14 14M19 5 5 19'));
    header.replaceChildren(nav, close);
  }
  const links = [
    ['Activité', cards, 'M2 12h5l3-9 4 18 3-9h5'],
    ['Par jeu', play, 'M5 20V10m7 10V4m7 16v-7'],
    ['Récap', recap, trophy],
    ['Calendrier', cal, 'M3 5h18v16H3zM7 3v5m10-5v5M3 11h18'],
    ['Indice', gauge, 'M2 17a10 10 0 0 1 20 0M12 17l5-7'],
    ['Habitudes', duo, 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
    ['Sessions', recent, clock]
  ];
  if (host) links.push(['Collection', host.collection, 'M3 4h4v16H3zM10 4h4v16h-4zM17 5l3-1 3 15-3 1z']);
  let forced = -1,
    current = -1;
  function showNav(index) {
    if (current === index) return;
    current = index;
    [...nav.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === index)));
    const b = nav.children[index];
    if (b.offsetLeft < nav.scrollLeft || b.offsetLeft + b.offsetWidth > nav.scrollLeft + nav.clientWidth)
      nav.scrollLeft = b.offsetLeft;
  }
  links.forEach(([label, target, path], i) => {
    const pick = button(label, () => {
      forced = i;
      showNav(i);
      jump(target);
    });
    pick.prepend(glyph(path));
    nav.append(pick);
  });
  showNav(0);
  if (!host) nav.firstChild.focus({ preventScroll: true });
  for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
    d.addEventListener(
      event,
      () => {
        forced = -1;
      },
      { passive: true, signal: host?.signal }
    );
  d.addEventListener(
    'scroll',
    () => {
      if (forced >= 0) return;
      const edge = header.getBoundingClientRect().bottom + 36;
      const bottom = d.scrollTop + d.clientHeight >= d.scrollHeight - 2;
      showNav(
        bottom
          ? links.length - 1
          : Math.max(
              0,
              links.findLastIndex(([, n]) => n.getBoundingClientRect().top <= edge)
            )
      );
    },
    { passive: true, signal: host?.signal }
  );
  try {
    const items = (await request('/api/desktop-storage', host?.signal)).filter(
      (g) => Number.isFinite(g.sizeBytes) && g.sizeBytes > 0
    );
    if (!d.open || host?.signal.aborted) return;
    const total = sum(items.map((g) => g.sizeBytes));
    if (!total) {
      status.textContent = 'Aucune taille d’installation Steam disponible.';
      return;
    }
    const gb = (n) => (n < 1e8 ? '< 0,1 Go' : (n / 1e9).toLocaleString('fr', { maximumFractionDigits: 1 }) + ' Go');
    status.textContent = gb(total) + ' occupés · installations Steam';
    totalCard.meta.textContent = gb(total);
    totalCard.meta.title = 'Installations Steam';
    const rows = items.sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 4);
    const rest = total - sum(rows.map((g) => g.sizeBytes));
    if (rest) rows.push({ name: 'Autres jeux', sizeBytes: rest, other: true });
    const legend = box('ax-storage-list'),
      ring = box('analytics-ring'),
      center = el('b'),
      label = el('small');
    const chart = svg('svg', { viewBox: '0 0 120 120', 'aria-hidden': true });
    ring.append(chart, center, label);
    disk.append(box('analytics-storage', legend, ring));
    let offset = 0;
    rows.forEach((g, i) => {
      const part = (g.sizeBytes * 100) / total,
        color = ['#efeff2', '#bebec5', '#93939c', '#66666e', '#424248'][i];
      const gap = rows.length === 1 ? 0 : Math.min(0.95, part * 0.15);
      const slice = svg('circle', {
        cx: 60,
        cy: 60,
        r: 50,
        fill: 'none',
        stroke: color,
        'stroke-width': 14,
        pathLength: 100,
        'stroke-dasharray': part - gap + ' ' + (100 - part + gap),
        'stroke-dashoffset': -offset,
        transform: 'rotate(-90 60 60)'
      });
      offset += part;
      chart.append(slice);
      const pick = button('', () => {
        center.textContent = percent(g.sizeBytes, total);
        label.textContent = g.name;
        ring.title = g.name + ' · ' + gb(g.sizeBytes);
        [...legend.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
        [...chart.children].forEach((s, j) => s.classList.toggle('picked', i === j));
      });
      pick.append(g.other ? text('', 'ax-icon') : icon(g.name), text(g.name), el('b', gb(g.sizeBytes)));
      pick.title = g.name;
      pick.style.setProperty('--tone', color);
      hover(pick, pick.onclick);
      slice.onpointerenter = slice.onclick = pick.onclick;
      legend.append(pick);
    });
    legend.firstChild.click();
  } catch {
    status.textContent = 'Tailles Steam indisponibles.';
  }
}
