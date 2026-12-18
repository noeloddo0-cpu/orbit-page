// Classic launcher only. Keep the existing manual artwork store independent.
window.createDesktopVisuals = ({ sources, details, settings, connect, active, refresh, el, button }) => {
  const root = '/api/desktop-grid/';
  const identity = (g) => (typeof g.id === 'string' && g.id ? 'id:' + g.id : 'name:' + (g.n || g.name));
  const kinds = { grid: 'Jaquettes', hero: 'Fonds', logo: 'Logos', icon: 'Icônes' };
  const choices = new Map();
  const current = (g) => choices.get(identity(g)) || {};
  const local = (item) => (item?.hash ? root + 'selected?ref=' + item.hash : '');
  const url = (g, k) => local(current(g)[k]);
  const ready = fetch(root + 'index')
    .then((r) => r.json())
    .then((rows) => {
      for (const g of rows) choices.set(identity(g), g.visuals);
      if (rows.length && active()) refresh();
    })
    .catch(() => {});
  function params(g, kind) {
    const p = new URLSearchParams({ gameId: g.id, name: g.n, kind });
    const source = sources(g).find((s) => s.store === 'Steam' || s.store === 'Epic');
    const id = source?.id || details(g).installedId || g.steamAppId || details(g).steamAppId;
    if (id) {
      p.set('platform', source?.store === 'Epic' ? 'egs' : 'steam');
      p.set('platformId', id);
    }
    if (current(g).match) p.set('id', current(g).match);
    return p;
  }
  async function json(route, options) {
    const res = await fetch(root + route, options);
    if (!res.ok)
      throw Error(
        res.status === 429
          ? 'SteamGridDB limite les demandes. Réessaie dans une minute.'
          : [401, 403].includes(res.status)
            ? 'Vérifie ta clé SteamGridDB dans Mon profil.'
            : 'SteamGridDB est indisponible. Réessaie dans un instant.'
      );
    return res.json();
  }
  async function choose(game, kind, ref) {
    const next = await json('selection?' + params(game, kind), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref })
    });
    choices.set(identity(game), next);
    if (active() && !document.querySelector('#op-game-page')) refresh();
    window.dispatchEvent(new CustomEvent('orbit:visuals', { detail: identity(game) }));
  }
  async function clear(game, kind) {
    if (url(game, kind)) await choose(game, kind, null);
  }
  function attach(game, appearance, signal, changed) {
    const box = el('div', null, 'sg-studio'),
      head = el('div', null, 'sg-line'),
      labels = el('div'),
      tools = el('div', null, 'sg-line'),
      tabs = el('div', null, 'sg-switch'),
      types = el('div', null, 'sg-switch'),
      body = el('div', null, 'sg-body'),
      info = el('div', null, 'sg-line'),
      note = el('span'),
      reset = button('Rétablir', () => commit(null)),
      content = el('div', null, 'sg-content'),
      preview = el('div', null, 'sg-preview'),
      frame = el('div', null, 'sg-frame'),
      caption = el('small'),
      apply = button('Appliquer', () => commit(picked), 'sg-apply'),
      browser = el('div'),
      tiles = el('div', null, 'sg-tiles'),
      pager = el('div', null, 'sg-pages'),
      form = el('form', null, 'sg-search'),
      field = el('input'),
      results = el('div', null, 'sg-results'),
      lookup = button('Identifier le jeu', () => {
        form.hidden = !form.hidden;
        results.hidden = form.hidden;
        if (!form.hidden) field.focus();
      });
    let kind = 'grid',
      type = 'static',
      page = 0,
      expanded = false,
      version = 0,
      searchVersion = 0,
      manual = null,
      picked,
      busy = false,
      controller;
    const toggle = button(
      'Parcourir',
      () => {
        expanded = !expanded;
        toggle.textContent = expanded ? 'Fermer la galerie' : 'Parcourir';
        toggle.setAttribute('aria-expanded', String(expanded));
        body.hidden = !expanded;
        if (expanded) {
          load();
          box.scrollIntoView({
            block: 'start',
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
          });
        } else {
          version++;
          controller?.abort();
          frame.replaceChildren();
          tiles.replaceChildren();
        }
      },
      'sg-toggle'
    );
    toggle.setAttribute('aria-expanded', 'false');
    labels.append(el('h3', 'Galerie SteamGridDB'), el('small', 'Jaquettes, fonds, logos et icônes'));
    head.append(labels, toggle);
    for (const [k, text] of Object.entries(kinds)) {
      const b = button(text, () => {
        if (kind !== k) {
          kind = k;
          page = 0;
          load();
        }
      });
      b.dataset.kind = k;
      tabs.append(b);
    }
    for (const [t, text] of [
      ['static', 'Fixes'],
      ['animated', 'Animés']
    ]) {
      const b = button(text, () => {
        if (type !== t) {
          type = t;
          page = 0;
          load();
        }
      });
      b.dataset.type = t;
      types.append(b);
    }
    tools.append(tabs, types);
    note.setAttribute('role', 'status');
    info.append(note, reset, lookup);
    field.type = 'search';
    field.placeholder = 'Titre du jeu';
    field.value = game.n;
    field.maxLength = 160;
    field.setAttribute('aria-label', 'Rechercher un jeu sur SteamGridDB');
    const submit = button('Rechercher', null);
    submit.type = 'submit';
    form.append(
      field,
      submit,
      button('Détection automatique', () => selectGame({ id: 0 }))
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!field.value.trim()) return;
      const at = ++searchVersion;
      results.textContent = 'Recherche…';
      try {
        const rows = await json('search?' + new URLSearchParams({ q: field.value }), { signal });
        if (signal.aborted || at !== searchVersion) return;
        results.replaceChildren(...rows.map((g) => button(g.name + ' · #' + g.id, () => selectGame(g))));
        if (!rows.length) results.textContent = 'Aucun résultat. Essaie un titre plus court.';
      } catch (err) {
        if (!signal.aborted) results.textContent = err.message;
      }
    };
    function selectGame(g) {
      manual = g;
      page = 0;
      form.hidden = results.hidden = true;
      load();
    }
    browser.append(tiles, pager);
    preview.append(frame, caption, apply);
    content.append(preview, browser);
    body.append(tools, info, form, results, content);
    box.append(head, body);
    appearance.append(box);
    body.hidden = form.hidden = results.hidden = true;
    function saved() {
      reset.hidden = !url(game, kind);
      reset.title = 'Revenir au visuel précédent pour cette catégorie';
      for (const b of tabs.children) b.classList.toggle('sg-set', !!url(game, b.dataset.kind));
      for (const b of tiles.children) b.classList.toggle('sg-saved', b.dataset.ref === current(game)[kind]?.ref);
      apply.disabled =
        busy || !picked || picked.ref === current(game)[kind]?.ref || !frame.querySelector('img')?.naturalWidth;
      apply.textContent = busy
        ? 'Enregistrement…'
        : picked && picked.ref === current(game)[kind]?.ref
          ? 'Appliqué'
          : 'Appliquer';
    }
    async function commit(item) {
      if (busy || item === undefined) return;
      const k = kind;
      busy = true;
      saved();
      reset.disabled = true;
      try {
        if (item) await choose(game, k, item.ref);
        else await clear(game, k);
        if (!signal.aborted && k === kind) {
          note.textContent = item ? 'Visuel enregistré sur ce PC.' : 'Visuel précédent rétabli.';
          if (!item && !tiles.childElementCount) load();
        }
      } catch {
        note.textContent = 'Enregistrement impossible. Recharge la galerie et réessaie.';
      } finally {
        busy = false;
        reset.disabled = false;
        saved();
      }
    }
    const asset = (item, thumb = false) => root + 'asset?ref=' + item.ref + (thumb ? '&thumb=1' : '');
    function show(item, src) {
      const img = new Image();
      img.alt = kinds[kind] + ' · ' + game.n;
      frame.replaceChildren(img);
      caption.textContent = [item.dimensions, item.animated ? 'Animation' : '', item.by].filter(Boolean).join(' · ');
      img.onload = () => {
        if (img.parentNode !== frame) return;
        if (!item.dimensions)
          caption.textContent =
            img.naturalWidth + ' × ' + img.naturalHeight + (caption.textContent ? ' · ' + caption.textContent : '');
        saved();
      };
      img.onerror = () => {
        if (img.parentNode === frame) caption.textContent = 'Aperçu indisponible';
      };
      img.src = src;
      saved();
    }
    function pick(item, b) {
      picked = item;
      for (const n of tiles.children) n.setAttribute('aria-pressed', String(n === b));
      show(item, asset(item));
    }
    async function load() {
      const at = ++version;
      controller?.abort();
      controller = new AbortController();
      const requestSignal = controller.signal;
      const stale = () => signal.aborted || at !== version;
      picked = null;
      box.dataset.kind = kind;
      for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
      for (const b of types.children) b.setAttribute('aria-pressed', String(b.dataset.type === type));
      tiles.replaceChildren();
      pager.replaceChildren();
      frame.replaceChildren();
      caption.textContent = '';
      note.textContent = 'Recherche des visuels…';
      content.hidden = lookup.hidden = true;
      await ready;
      const config = await settings();
      if (stale()) return;
      saved();
      if (!config.enabled) {
        note.textContent = 'Connecte SteamGridDB pour parcourir les visuels. ';
        note.append(button('Configurer dans Mon profil', connect));
        const item = current(game)[kind];
        if (item) {
          content.hidden = false;
          show(item, local(item));
        }
        return;
      }
      lookup.hidden = false;
      try {
        const p = params(game, kind);
        p.set('type', type);
        p.set('page', page);
        if (manual) p.set('id', manual.id);
        const { items, match, more } = await json('gallery?' + p, { signal: requestSignal });
        if (stale()) return;
        if (!match) {
          note.textContent = 'Aucune correspondance certaine. Choisis le jeu par son titre.';
          return;
        }
        const knownTitle = Object.values(current(game)).find((v) => v.id === match.id)?.title;
        const label = match.name || manual?.name || knownTitle || 'SteamGridDB #' + match.id;
        const via = { title: 'Titre', steam: 'Steam', egs: 'Epic', manual: 'Sélection' }[match.via];
        note.textContent = label + ' · ' + via + (items.length ? '' : ' · Aucun visuel pour ce filtre.');
        content.hidden = !items.length && !page && !more;
        for (const [i, item] of items.entries()) {
          const b = button('', () => pick(item, b), 'sg-tile'),
            img = new Image();
          b.dataset.ref = item.ref;
          b.title = [item.by, item.dimensions].filter(Boolean).join(' · ') || 'Visuel ' + (i + 1);
          b.setAttribute('aria-label', 'Aperçu ' + (i + 1) + ' · ' + b.title);
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.src = asset(item, true);
          img.onerror = () => {
            img.remove();
            b.textContent = 'Indisponible';
          };
          b.append(img);
          tiles.append(b);
        }
        if (page || more) {
          const prev = button('Précédent', () => {
            page--;
            load();
          });
          const next = button('Suivant', () => {
            page++;
            load();
          });
          prev.disabled = !page;
          next.disabled = !more;
          pager.append(prev, el('small', String(page + 1)), next);
        }
        if (items.length) {
          const index = Math.max(
            0,
            items.findIndex((i) => i.ref === current(game)[kind]?.ref)
          );
          pick(items[index], tiles.children[index]);
        }
      } catch (e) {
        if (!stale()) {
          note.textContent = e.message + ' ';
          note.append(button('Réessayer', load));
        }
      }
    }
    signal.addEventListener('abort', () => controller?.abort(), { once: true });
    window.addEventListener(
      'orbit:grid-config',
      () => {
        if (expanded) load();
      },
      { signal }
    );
    window.addEventListener(
      'orbit:visuals',
      (e) => {
        if (e.detail === identity(game)) {
          saved();
          changed();
        }
      },
      { signal }
    );
    ready.then(() => {
      if (!signal.aborted && Object.keys(current(game)).length) changed();
    });
  }
  return { url, params, attach, clear, ready };
};
