window.createDesktopStories = ({ api, active, openGame, profileScores }) => {
  const q = (s) => document.querySelector(s),
    motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canPlay = () => !!window.tracker?.play?.classicMedia;
  const call = async (action, input) => window.tracker?.play?.classicMedia?.(action, input);
  const key = (g) => ({ gameId: g.id, name: g.n });
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(label, run, cls = 'story-action') {
    const node = el('button', cls, label);
    node.type = 'button';
    node.onclick = run;
    return node;
  }
  function photo(src) {
    const img = new Image();
    img.alt = '';
    img.onerror = () => img.remove();
    img.src = src;
    return img;
  }
  const cover = (n) => api().coverFor(n) || api().portraitFor(n);
  const time = (ms) => {
    if (!ms) return '0 min';
    if (ms < 60000) return '< 1 min';
    const minutes = Math.floor(ms / 60000);
    return minutes >= 60
      ? Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + String(minutes % 60).padStart(2, '0') : '')
      : minutes + ' min';
  };
  const namesMatch = (a, b) => a?.trim().toLowerCase() === b?.trim().toLowerCase();
  let prefs = {},
    lastProfile,
    write = Promise.resolve();
  async function preferences() {
    const profile = api()?.consoleProfile().active;
    if (profile !== lastProfile) {
      lastProfile = profile;
      const saved = await call('prefs').catch(() => null);
      if (profile === lastProfile) prefs = saved || {};
    }
    return prefs;
  }
  function set(key, value) {
    prefs[key] = value;
    write = write.then(() => call('set', { key, value })).catch(() => api().notify('Option non enregistrée.'));
  }
  async function settings(host) {
    if (!canPlay()) return;
    await preferences();
    for (const [k, text] of [
      ['capture', 'Enregistrer les captures de trophées de la fenêtre du jeu suivi'],
      ['recap', 'Afficher le bilan en fin de partie']
    ]) {
      const label = el('label', 'story-setting', text),
        check = el('input');
      check.type = 'checkbox';
      check.checked = prefs[k] !== false;
      check.onchange = () => set(k, check.checked);
      label.prepend(check);
      host.append(label);
    }
  }

  // At most one playing track and one fading out, even after rapid page changes.
  let current, outgoing, owner;
  function release(track) {
    if (!track) return;
    cancelAnimationFrame(track.frame);
    track.player.pause();
    track.player.removeAttribute('src');
    URL.revokeObjectURL(track.url);
    if (outgoing === track) outgoing = null;
  }
  function fade(track, to, ms, done) {
    cancelAnimationFrame(track.frame);
    const from = track.player.volume,
      start = performance.now();
    function step(now) {
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      track.player.volume = from + (to - from) * (0.5 - 0.5 * Math.cos(t * Math.PI));
      if (t < 1) track.frame = requestAnimationFrame(step);
      else done?.();
    }
    step(start);
  }
  function silence(immediate = false) {
    release(outgoing);
    const track = current;
    if (!track) return;
    current = null;
    if (immediate || document.hidden) release(track);
    else {
      outgoing = track;
      fade(track, 0, 500, () => release(track));
    }
    track.reset();
  }
  function allowed() {
    return !document.hidden && active() && !api().getData().session && !q('#orbit-story[open]') && !!q('#op-game-page');
  }
  window.addEventListener('orbit:launcher-data', () => {
    if (current && !allowed()) silence(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silence(true);
  });
  window.addEventListener('blur', () => {
    if (current) silence(true);
  });
  new MutationObserver(() => {
    if (current && !allowed()) silence(true);
  }).observe(q('#launcher-screen'), { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => {
    if (q('#op-big')?.open) silence(true);
  }).observe(q('#op-big'), { attributes: true, attributeFilter: ['open'] });
  async function attach(game, appearance, stats, signal) {
    if (!canPlay()) return;
    const metadata = key(game);
    const host = el('div', 'story-sound'),
      status = el('small', '', 'Aucun fichier sélectionné');
    const panel = el('div', 'story-line'),
      range = el('input'),
      out = el('output');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.setAttribute('aria-label', 'Volume des ambiances');
    const sessionOwner = (owner = {});
    let rev = 0,
      hasFile = false;
    const play = button('Écouter', () => {
      if (current) silence();
      else load(true);
    });
    const choose = button('Choisir un fichier', async () => {
      try {
        if (!(await call('choose', metadata)) || signal.aborted) return;
        await load(true);
      } catch {
        status.textContent = 'Choisis un fichier audio valide de 24 Mo maximum.';
      }
    });
    const remove = button('Retirer', async () => {
      try {
        ++rev;
        silence();
        await call('remove', metadata);
        hasFile = false;
        update();
        status.textContent = 'Aucun fichier sélectionné';
      } catch {
        status.textContent = 'Le fichier n’a pas pu être retiré.';
      }
    });
    function update() {
      play.hidden = remove.hidden = !hasFile;
      play.textContent = current ? 'Arrêter' : 'Écouter';
      out.textContent = range.value + ' %';
    }
    range.oninput = () => {
      update();
      if (current) fade(current, Number(range.value) / 100, 75);
    };
    range.onchange = () => set('volume', Number(range.value) / 100);
    const heading = el('div');
    heading.append(el('h3', '', 'Ambiance sonore'), status);
    panel.append(play, choose, remove, range, out);
    host.append(heading, panel);
    appearance.append(host);
    signal.addEventListener(
      'abort',
      () => {
        if (sessionOwner === owner) silence();
      },
      { once: true }
    );
    const captures = el('section', 'story-captures');
    captures.hidden = true;
    stats.before(captures);
    async function pictures() {
      const list = await call('list', metadata).catch(() => null);
      if (!list?.length || signal.aborted) return;
      const header = el('div', 'story-line');
      header.append(
        el('h2', '', 'Mes captures de trophées'),
        button('Ouvrir le dossier', () => call('folder', metadata))
      );
      const strip = el('div', 'story-strip');
      for (const row of list) {
        const shot = button('', () => call('open', { ...metadata, id: row.id }));
        shot.append(photo(row.src), el('span', '', row.title));
        strip.append(shot);
      }
      captures.replaceChildren(header, strip);
      captures.hidden = false;
    }
    pictures();
    window.addEventListener('focus', pictures, { signal });
    await preferences();
    if (signal.aborted) return;
    range.value = String(Math.round((prefs.volume ?? 0.25) * 100));
    update();
    async function load(start) {
      const token = ++rev;
      try {
        const bytes = await call('audio', metadata);
        if (signal.aborted || rev !== token || sessionOwner !== owner) return;
        hasFile = !!bytes?.length;
        update();
        if (!hasFile) return;
        status.textContent = 'Piste personnelle · lecture en boucle';
        if (!start || !allowed()) return;
        if (current) silence();
        const url = URL.createObjectURL(new Blob([bytes]));
        const player = new Audio(url);
        player.volume = 0;
        player.loop = true;
        const track = (current = { player, url, reset: update });
        update();
        await player.play();
        if (current === track) fade(track, Number(range.value) / 100, 750);
      } catch {
        if (!signal.aborted && token === rev) {
          if (current?.reset === update) silence(true);
          status.textContent = 'Lecture indisponible. Essaie un autre fichier.';
        }
      }
    }
    load(true);
  }

  function animate(node, frames, duration, delay = 0) {
    if (!motion.matches)
      return node.animate(frames, { duration, delay, fill: 'backwards', easing: 'cubic-bezier(.18,.8,.24,1)' });
  }
  let controls = null;
  function stage(title, kind) {
    if (q('#orbit-story[open]')) return;
    silence();
    const dialog = el('dialog', kind);
    dialog.id = 'orbit-story';
    dialog.setAttribute('aria-label', title);
    const frame = el('div', 'story-frame'),
      nav = el('header'),
      exit = button('Fermer', () => dialog.close());
    nav.append(el('b', 'story-brand', 'Orbit Play'), el('span', '', title), exit);
    const main = el('div', 'story-main'),
      footer = el('footer');
    frame.append(nav, main, footer);
    dialog.append(frame);
    const controller = new AbortController();
    document.body.append(dialog);
    dialog.showModal();
    dialog.onclose = () => {
      controller.abort();
      if (controls?.dialog === dialog) controls = null;
      dialog.remove();
      drain();
    };
    dialog.onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key) && controls?.go) {
        e.preventDefault();
        controls.go(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    controls = { dialog };
    animate(
      dialog,
      [
        { opacity: 0, transform: 'translateY(12px) scale(.98)' },
        { opacity: 1, transform: 'none' }
      ],
      340
    );
    return { dialog, main, frame, nav, footer, signal: controller.signal };
  }
  function pad(key) {
    if (!controls?.dialog.open) return false;
    const { dialog, go } = controls,
      buttons = [...dialog.querySelectorAll('button:not(:disabled)')].filter((n) => n.getClientRects().length);
    if (key === 'back') dialog.close();
    else if (key === 'accept') document.activeElement?.closest('#orbit-story button')?.click();
    else if (go && ['left', 'right'].includes(key)) go(key === 'right' ? 1 : -1);
    else if (['left', 'right', 'up', 'down'].includes(key)) {
      const step = ['left', 'up'].includes(key) ? -1 : 1;
      buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length]?.focus();
    }
    return true;
  }
  function backdrop(view, name, direction = 1) {
    const src = name && cover(name);
    const previous = view.frame.querySelector('.story-bg');
    if (!src) {
      previous?.remove();
      return;
    }
    const bg = photo(src);
    bg.className = 'story-bg';
    const generation = (view.bg = (view.bg || 0) + 1);
    bg.decode()
      .then(() => {
        if (view.signal.aborted || view.bg !== generation) return;
        view.frame.prepend(bg);
        animate(
          bg,
          [
            { opacity: 0.1, transform: 'scale(1.055) translateX(' + direction * 1 + '%)' },
            { opacity: 1, transform: 'none' }
          ],
          820
        );
        previous?.remove();
      })
      .catch(() => {});
  }
  function enter(container, direction = 1) {
    [...container.children].forEach((n, i) =>
      animate(
        n,
        [
          { opacity: 0, transform: 'translate3d(' + direction * 15 + 'px,12px,0)' },
          { opacity: 1, transform: 'none' }
        ],
        430,
        Math.min(i, 5) * 48
      )
    );
  }
  function metric(label, value) {
    const item = el('div', 'story-metric');
    item.append(el('strong', '', value), el('span', '', label));
    return item;
  }
  function artTile(name, ms, i) {
    const item = el('div', 'story-game');
    const src = api().portraitFor(name) || cover(name);
    if (src) item.append(photo(src));
    const label = el('div');
    label.append(el('b', '', name), el('span', '', time(ms)));
    item.append(el('em', '', String(i + 1).padStart(2, '0')), label);
    return item;
  }
  const pending = [],
    seen = new Set();
  function drain() {
    if (!pending.length || document.hidden || !active() || q('dialog[open]') || api().getData().session) return;
    recap(pending.shift());
  }
  window.addEventListener('orbit:session-saved', async (e) => {
    const s = e.detail;
    if (!active() || !s?.start || !s?.end || s.dated === false || s.end < s.start) return;
    if (
      !api()
        .getData()
        .games.some((g) => namesMatch(g.n, s.game))
    )
      return;
    const id = s.id || s.game + s.start;
    if (seen.has(id)) return;
    seen.add(id);
    if (seen.size > 100) seen.delete(seen.values().next().value);
    e.preventDefault();
    if ((await preferences()).recap === false) {
      api().notify('Session enregistrée · ' + s.game);
      return;
    }
    pending.push(s);
    setTimeout(drain, 550);
  });
  document.addEventListener('visibilitychange', drain);
  document.addEventListener('close', () => setTimeout(drain, 100), true);
  window.addEventListener('focus', drain);
  window.addEventListener('orbit:launcher-data', () => {
    if (pending.length) setTimeout(drain, 250);
  });
  async function recap(session) {
    const { games } = api().getData(),
      game = games.find((g) => namesMatch(g.n, session.game));
    if (!game) return;
    const view = stage('Bilan de partie', 'session-story');
    if (!view) return;
    const { main, footer, signal, dialog } = view;
    const duration = session.durationMs || session.minutes * 60000 || session.end - session.start;
    const end = session.end || session.start + duration;
    const when = new Date(session.start).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit'
    });
    backdrop(view, game.n);
    const metrics = el('div', 'story-metrics'),
      awards = el('div', 'story-awards'),
      shots = el('div', 'story-strip');
    metrics.append(metric('Temps de jeu', time(duration)));
    main.append(el('p', 'story-kicker', when), el('h2', '', game.n), metrics, awards, shots);
    footer.append(
      button('Fiche du jeu', () => {
        dialog.close();
        openGame(game);
      }),
      button('Terminer', () => dialog.close(), 'story-action primary')
    );
    enter(main);
    call('list', { ...key(game), start: session.start, end: end + 1000 })
      .then((rows) => {
        if (!rows?.length || signal.aborted) return;
        for (const row of rows) {
          const item = button('', () => call('open', { ...key(game), id: row.id }));
          item.append(photo(row.src), el('span', '', row.title));
          shots.append(item);
        }
        enter(shots);
      })
      .catch(() => {});
    const profile = api().consoleProfile().active;
    const results = await Promise.allSettled([
      api().bigScreenTrophies(game),
      window.orbitPersonalTrophies?.score(game, profile)
    ]);
    if (signal.aborted) return;
    const known = new Map();
    for (const { value } of results) {
      if (value?.synced === false || !value?.total || !Array.isArray(value.achievements)) continue;
      known.set(value.source || 'Steam', value);
    }
    const steam = known.get('Steam');
    if (steam?.appId) {
      const live = await fetch('/api/desktop-earned?ids=' + encodeURIComponent(steam.appId), { signal })
        .then((r) => r.json())
        .catch(() => null);
      if (signal.aborted) return;
      if (Array.isArray(live?.[steam.appId]))
        known.set('Steam', { ...steam, achievements: live[steam.appId].map((t) => ({ ...t, unlocked: true })) });
    }
    const unlocks = [];
    let before = 0,
      after = 0,
      total = 0,
      undated = false;
    for (const list of known.values()) {
      total += list.total;
      for (const t of list.achievements) {
        if (!t.unlocked) continue;
        if (!t.unlockTime) {
          undated = true;
          continue;
        }
        const at = t.unlockTime * 1000;
        if (at > end) continue;
        after++;
        if (at < Math.floor(session.start / 1000) * 1000) before++;
        else unlocks.push(t);
      }
    }
    if (!known.size) {
      awards.textContent = 'Aucun détail de trophée disponible pour ce jeu.';
      return;
    }
    metrics.append(metric(unlocks.length === 1 ? 'Trophée obtenu' : 'Trophées obtenus', String(unlocks.length)));
    if (!undated) {
      const progress = metric('Progression des trophées', before + ' → ' + after + ' / ' + total);
      const bar = el('div', 'story-bar'),
        fill = el('i');
      fill.style.width = (after / total) * 100 + '%';
      bar.append(fill);
      progress.append(bar);
      metrics.append(progress);
      if (after) animate(fill, [{ transform: 'scaleX(' + before / after + ')' }, { transform: 'scaleX(1)' }], 850, 100);
    }
    for (const t of unlocks.sort((a, b) => b.unlockTime - a.unlockTime)) {
      const item = el('div');
      if (t.icon) item.append(photo(t.icon));
      item.append(el('b', '', t.title || t.name));
      awards.append(item);
    }
    if (undated) awards.append(el('small', '', 'Les trophées sans date ne sont pas attribués à une partie.'));
    enter(awards);
  }
  function links(host, select, sessions, scores) {
    host.append(
      button('Orbit Wrapped', () => wrapped(Number(select.value), sessions, scores), 'story-action wrapped-open')
    );
    const last = [...sessions].filter((s) => s.end || s.durationMs || s.minutes).sort((a, b) => b.start - a.start)[0];
    if (last) host.append(button('Dernière partie', () => recap(last)));
  }
  async function wrapped(year, sessions, scores) {
    const view = stage('Wrapped  /  ' + year, 'year-story');
    if (!view) return;
    const { main, nav, footer, signal, dialog } = view;
    const now = Date.now();
    const { journal } = await import('/desktop-journal.mjs');
    if (signal.aborted) return;
    const data = journal(sessions, 'year', now, new Date(now).getFullYear() - year);
    const top = [...data.games].sort((a, b) => b[1] - a[1]);
    const days = [...data.calendar].filter(([, n]) => n > 0);
    const months = Array(12).fill(0);
    for (const [date, ms] of days) months[new Date(date).getMonth()] += ms;
    const label = (m) => new Date(year, m, 1).toLocaleDateString('fr-FR', { month: 'long' });
    const best = months.indexOf(Math.max(...months));
    let index = 0,
      automatic = !motion.matches,
      timer,
      unlocks,
      revision = 0;
    const slideCount = top.length ? 5 : 1;
    const dots = el('div', 'story-dots');
    for (let i = 0; i < slideCount; i++) {
      const dot = button('', () => show(i));
      dot.setAttribute('aria-label', 'Chapitre ' + (i + 1));
      dots.append(dot);
    }
    const back = button('Précédent', () => go(-1)),
      next = button('Suivant', () => go(1));
    const pause = button('', () => {
      automatic = !automatic;
      schedule();
    });
    const position = el('span', 'story-position');
    nav.insertBefore(position, nav.lastElementChild);
    footer.append(dots, back, pause, next);
    back.hidden = pause.hidden = dots.hidden = slideCount === 1;
    controls.go = go;
    function schedule() {
      clearTimeout(timer);
      pause.textContent = automatic ? 'Pause' : 'Lecture';
      if (automatic && index < slideCount - 1 && !document.hidden) timer = setTimeout(() => show(index + 1), 6500);
    }
    document.addEventListener('visibilitychange', schedule, { signal });
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    function go(step) {
      if (index + step >= slideCount) {
        dialog.close();
        return;
      }
      if (index + step >= 0) show(index + step);
    }
    function show(i) {
      const token = ++revision,
        direction = i >= index ? 1 : -1;
      index = i;
      const slide = el('div', 'story-slide');
      const heading = (line, title) => slide.append(el('p', 'story-kicker', line), el('h2', '', title));
      position.textContent = index + 1 + ' / ' + slideCount;
      back.disabled = !i;
      next.textContent = i === slideCount - 1 ? 'Fermer' : 'Suivant';
      if (i === slideCount - 1) automatic = false;
      pause.hidden = i === slideCount - 1;
      [...dots.children].forEach((d, j) => d.setAttribute('aria-pressed', String(j === index)));
      view.frame.dataset.chapter = index;
      backdrop(view, top[index === 2 ? 1 : 0]?.[0] || top[0]?.[0], direction);
      if (!top.length) {
        heading('Orbit Wrapped · ' + year, 'Aucune partie datée');
        slide.append(
          el('p', 'story-copy', 'Les heures importées sans date ne sont pas incluses dans le bilan annuel.')
        );
      } else if (!i) {
        heading('Ton année de jeu  /  ' + year, time(data.total));
        slide.append(
          el(
            'p',
            'story-copy',
            data.events.length +
              ' session' +
              (data.events.length > 1 ? 's' : '') +
              ' enregistrée' +
              (data.events.length > 1 ? 's' : '') +
              ' sur ' +
              days.length +
              ' jour' +
              (days.length > 1 ? 's' : '') +
              '.'
          )
        );
      } else if (i === 1) {
        heading('Les jeux de ton année', top[0][0]);
        const rank = el('div', 'story-ranking');
        top.slice(0, 3).forEach(([name, ms], j) => rank.append(artTile(name, ms, j)));
        slide.append(rank);
      } else if (i === 2) {
        heading('Ton mois le plus actif', label(best) + ' · ' + time(months[best]));
        const chart = el('div', 'story-chart');
        months.forEach((value, m) => {
          const column = el('div'),
            bar = el('i');
          column.tabIndex = 0;
          column.title = label(m) + ' · ' + time(value);
          column.setAttribute('aria-label', column.title);
          bar.style.height = (value / months[best]) * 100 + '%';
          if (m === best) bar.classList.add('best');
          column.append(
            bar,
            el('small', '', ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc'][m])
          );
          chart.append(column);
          animate(bar, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 590, 100 + m * 35);
        });
        slide.append(
          chart,
          el(
            'p',
            'story-copy',
            'Meilleure série · ' + data.record + ' jour' + (data.record > 1 ? 's' : '') + ' de suite'
          )
        );
      } else if (i === 3) {
        heading('Tes trophées datés', 'Lecture en cours…');
        const items = el('div', 'story-awards');
        slide.append(items);
        scores
          .then((lists) => {
            if (signal.aborted || revision !== token) return;
            unlocks = lists
              .flatMap((s) => s.rows.map((t) => ({ ...t, game: s.game.n })))
              .filter((t) => t.unlockTime * 1000 >= data.start && t.unlockTime * 1000 < Math.min(data.end, now + 1))
              .sort((a, b) => b.unlockTime - a.unlockTime);
            slide.querySelector('h2').textContent = unlocks.length
              ? unlocks.length + ' trophée' + (unlocks.length > 1 ? 's' : '')
              : 'Aucun trophée daté';
            for (const row of unlocks.slice(0, 4)) {
              const item = el('div');
              if (row.icon) item.append(photo(row.icon));
              const label = el('div');
              label.append(el('b', '', row.title || row.name), el('small', '', row.game));
              item.append(label);
              items.append(item);
            }
            enter(items);
          })
          .catch(() => {
            slide.querySelector('h2').textContent = 'Historique indisponible';
          });
      } else {
        heading('Orbit Wrapped  /  ' + year, top.length === 1 ? 'Un jeu à l’honneur' : top.length + ' jeux explorés');
        const row = el('div', 'story-metrics');
        row.append(
          metric('En jeu', time(data.total)),
          metric('Jours actifs', days.length),
          metric('Session moyenne', time(data.average))
        );
        slide.append(
          row,
          el(
            'p',
            'story-copy',
            'Ton jeu le plus joué · ' + top[0][0] + ' (' + Math.round((top[0][1] / data.total) * 100) + ' %)'
          )
        );
        slide.append(
          button('Revoir mon année', () => {
            automatic = !motion.matches;
            show(0);
          })
        );
      }
      main.replaceChildren(slide);
      enter(slide, direction);
      schedule();
    }
    show(0);
  }
  return { links, recap, attach, pad, settings, silence };
};
