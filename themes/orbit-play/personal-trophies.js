(() => {
  const tiers = { bronze: 'Bronze', silver: 'Argent', gold: 'Or', platinum: 'Platine' };
  const panel = document.getElementById('p-orbit-trophies');
  const snapshots = new Map();
  const pending = new Set();
  const notices = [];
  let playing = false;

  function node(tag, text) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    return element;
  }

  function button(text, action) {
    const element = node('button', text);
    element.type = 'button';
    element.className = 'btn';
    element.onclick = action;
    return element;
  }

  function soundEnabled() {
    return window.tracker?.trophySound ? window.tracker.trophySound() : localStorage.getItem('orbit:trophy-sound') !== 'off';
  }

  async function notify(game, title, tier, icon = '') {
    notices.push({ game, title, icon, tier: Object.hasOwn(tiers, tier) ? tier : 'steam' });
    if (playing) return;
    playing = true;
    try {
      while (notices.length) {
        const detail = notices.shift();
        try {
          if (await window.tracker?.trophyNotice?.(detail)) continue;
        } catch { /* Use the in-app card if the desktop window is unavailable. */ }
        const card = node('aside');
        card.className = 'orbit-trophy-notice orbit-trophy-in-app';
        card.dataset.tier = detail.tier;
        card.setAttribute('role', 'status');
        await window.orbitNoticeAppearance.decorate(card, detail);
        const audible = await soundEnabled();
        if (audible) window.orbitTrophyChime.prepare();
        await new Promise(resolve => requestAnimationFrame(() => {
          document.body.append(card);
          if (audible) window.orbitTrophyChime.play(detail.tier);
          resolve();
        }));
        await new Promise(resolve => setTimeout(resolve, 5500));
        card.remove();
      }
    } finally { playing = false; }
  }

  async function sharedList(game, profile, updated) {
    const key = 'orbit:personal-trophies:' + JSON.stringify([profile, game.id]);
    const catalogue = SRV ? await fetch('/api/personal-catalogues?id=' + encodeURIComponent(game.id)).then(async r => {
        if (!r.ok) throw Error();
        return r.json();
      }) : { rows: [] };
    if (catalogue.source === 'Steam') {
      const achievements = catalogue.achievements || [];
      const steam = {ok:true, source:'Steam', appId:catalogue.appId, synced:false, total:achievements.length, achievements};
      return {source:'Steam', steam, rows:[], auto:new Map()};
    }
    const saved = updated || (window.tracker?.trophyList ? await window.tracker.trophyList(key) : JSON.parse(localStorage.getItem(key) || '[]'));
    if (!Array.isArray(saved) || !Array.isArray(catalogue.rows)) throw Error();
    const defaults = new Map(catalogue.rows.map(r => [r.id, r]));
    const merged = new Map(defaults);
    for (const row of saved) merged.set(row.id, row);
    const auto = new Map();
    if (/^cyberpunk\s*2077\b/i.test(game.n) && window.tracker?.cyberpunkTrophies) {
      const result = await window.tracker.cyberpunkTrophies().catch(() => null);
      const names = { lovers:'TheLovers', fortune:'TheWheelOfFortune', hermit:'TheHermit', streetcred:'YouKnowWhoIAm' };
      for (const goal of result?.goals || []) auto.set('steam-catalogue:1091500:' + names[goal.id], goal.earned);
    }
    return { rows:[...merged.values()], saved, defaults, auto, source:catalogue.source };
  }

  async function score(game, profile) {
    const {rows,auto,steam} = await sharedList(game,profile);
    if (steam) return steam.total ? steam : null;
    if (!rows.length) return null;
    const earned = {platinum:0,gold:0,silver:0,bronze:0};
    const achievements = rows.map((r,index) => {
      const unlocked = !!(r.earnedAt || auto.get(r.id));
      if (unlocked && Object.hasOwn(earned,r.tier)) earned[r.tier]++;
      return {...r,index,tier:Object.hasOwn(earned,r.tier)?r.tier:null,unlocked,automatic:!!auto.get(r.id),unlockTime:r.earnedAt/1000||0};
    });
    const unlocked = achievements.filter(r=>r.unlocked).length;
    return {ok:true,synced:true,source:'Orbit',platform:'Orbit perso',total:rows.length,unlocked,
      percent:Math.floor(100*unlocked/rows.length),achievements,orbitTrophies:{earned}};
  }

  async function render(game, profile, updated) {
    if (!game || game.kind === 'app' || !window.orbitCups) {
      panel.hidden=true; panel.listRevision=null; delete panel.dataset.listKey; return;
    }
    const key = 'orbit:personal-trophies:' + JSON.stringify([profile, game.id]);
    if (hasSteamTrophyList(game)) {
      panel.hidden = true;
      panel.listRevision = null;
      delete panel.dataset.listKey;
      return;
    }
    if (panel.dataset.listKey === key && !updated && (Date.now() - panel.loadedAt < 60000 || panel.contains(document.activeElement))) return;
    const revision = Symbol();
    panel.listRevision = revision;
    panel.dataset.listKey = key;
    panel.loadedAt = Date.now();
    panel.hidden=true;
    let rows, defaults, auto, source, steam;
    try { ({rows,defaults,auto,source,steam} = await sharedList(game,profile,updated)); }
    catch {
      if (panel.listRevision !== revision) return;
      delete panel.dataset.listKey;
      panel.hidden=false;
      panel.replaceChildren(node('p', 'Impossible de lire les trophées perso.'),button('Réessayer',()=>render(game,profile)));
      return;
    }
    if (panel.listRevision !== revision) return;
    if (steam || hasSteamTrophyList(game)) {
      if (steam?.total) publicSteamLists.set(game.id,steam);
      panel.hidden = true;
      renderTrophies(game);
      return;
    }
    const heading = node('h3', source && source !== 'Steam' ? 'Trophées perso · ' + source : 'Trophées perso');
    panel.hidden=false;
    const list = node('div');
    list.className = 'orbit-personal-list';
    const status = node('p', rows.length ? rows.filter(row => row.earnedAt || auto.get(row.id)).length + ' / ' + rows.length + ' obtenus' : 'Ajoute les défis que tu veux suivre pour ce jeu.');
    status.setAttribute('aria-live', 'polite');
    const form = node('form');
    form.className = 'orbit-personal-form';
    form.hidden = true;
    const title = node('input');
    title.required = true;
    title.maxLength = 100;
    title.placeholder = 'Nom du trophée';
    title.setAttribute('aria-label', title.placeholder);
    const description = node('input');
    description.required = true;
    description.maxLength = 240;
    description.placeholder = 'Objectif à accomplir';
    description.setAttribute('aria-label', description.placeholder);
    const tier = node('select');
    tier.setAttribute('aria-label', 'Rang du trophée');
    for (const [value, label] of Object.entries(tiers)) tier.add(new Option(label, value));
    const save = node('button', 'Enregistrer');
    save.className = 'btn';
    const add = button('Ajouter un trophée', () => edit());
    let editing;
    function edit(row) {
      editing = row;
      title.value = row?.title || '';
      description.value = row?.description || '';
      tier.value = row?.tier || 'bronze';
      form.hidden = false;
      title.focus();
    }

    let saving = false;
    async function store(next) {
      if (saving) return false;
      saving = true;
      next = next.filter(row => JSON.stringify(row) !== JSON.stringify(defaults.get(row.id)));
      try {
        if (window.tracker?.trophyList) {
          if (!await window.tracker.trophyList(key, next)) throw new Error();
        } else localStorage.setItem(key, JSON.stringify(next));
        if (panel.listRevision === revision) void render(game, profile, next);
        return true;
      } catch {
        status.textContent = 'Impossible d’enregistrer les trophées.';
        return false;
      } finally { saving = false; }
    }

    form.onsubmit = async event => {
      event.preventDefault();
      if (!title.value.trim() || !description.value.trim()) return;
      const row = { ...editing, id: editing?.id || crypto.randomUUID(), title: title.value.trim(), description: description.value.trim(), tier: tier.value };
      const next = editing ? rows.map(item => item.id === row.id ? row : item) : [...rows, row];
      await store(next);
    };
    form.append(title, description, tier, save, button('Annuler', () => { form.hidden = true; add.focus(); }));
    for (const row of rows) {
      const entry = node('div');
      entry.className = 'orbit-personal-row';
      const copy = node('div');
      copy.append(node('strong', row.title), node('small', row.description));
      const toggle = button(row.earnedAt ? 'Annuler le déblocage' : 'Débloquer', async () => {
        const earnedAt = row.earnedAt ? null : Date.now();
        if (!await store(rows.map(item => item.id === row.id ? { ...item, earnedAt } : item))) return;
        if (earnedAt) void notify(game.n, row.title, row.tier, row.icon || row.iconGray);
      });
      if (Object.hasOwn(tiers, row.tier)) entry.append(window.orbitCups.icon(row.tier));
      entry.append(copy, button('Modifier', () => edit(row)));
      if (auto.get(row.id)) entry.append(node('span', 'Obtenu dans ta sauvegarde'));
      else entry.append(toggle);
      list.append(entry);
    }
    panel.replaceChildren(heading, status, list, add, form);
    {
      const label = node('label');
      const sound = node('input');
      sound.type = 'checkbox';
      sound.checked = await soundEnabled();
      if (panel.listRevision !== revision) return;
      sound.onchange = async () => { if (window.tracker?.trophySound) sound.checked = await window.tracker.trophySound(sound.checked);
        else localStorage.setItem('orbit:trophy-sound', sound.checked ? 'on' : 'off'); };
      label.append(sound, ' Son des trophées');
      panel.append(label);
    }
    const previews = node('fieldset');
    previews.className = 'orbit-trophy-previews';
    previews.append(node('legend', 'Aperçu des notifications'));
    const previewRank = node('select');
    previewRank.setAttribute('aria-label', 'Rang à tester');
    for (const [rank, name] of Object.entries(tiers)) previewRank.add(new Option(name, rank));
    previews.append(previewRank, button('Tester la notification', () => {
      if (!window.tracker?.trophyNotice && soundEnabled() === true) window.orbitTrophyChime.prepare();
      void notify(game.n, 'Aperçu du trophée', previewRank.value);
    }));
    panel.append(previews);
    if (/^cyberpunk\s*2077\b/i.test(game.n) && window.tracker?.cyberpunkTrophies) {
      const block = node('div');
      panel.append(block);
      async function refresh() {
        try {
          const result = await window.tracker.cyberpunkTrophies();
          block.replaceChildren(node('h4', 'Objectifs suivis dans tes sauvegardes'),
            node('p', result.cred == null ? 'En attente d’une sauvegarde Cyberpunk.' : 'Réputation de la dernière sauvegarde : ' + result.cred + ' / 50'),
            ...result.goals.map(goal => node('p', goal.title + (goal.earned ? ' · Obtenu' : ' · ' + goal.objective))),
            button('Actualiser', refresh));
        } catch { block.replaceChildren(node('p', 'Suivi des sauvegardes indisponible.'),button('Réessayer',refresh)); }
      }
      void refresh();
    }
    if (/^minecraft(?:\s*[:–-]?\s*java(?: edition)?)?$/i.test(game.n.trim()) && window.tracker?.minecraftTrophies) {
      const block = node('div');
      panel.append(block);
      async function refresh(action) {
        try {
          const link = await window.tracker.minecraftTrophies(key, action);
          block.replaceChildren(node('h4', 'Progrès du monde Java'));
          if (link) {
            block.append(node('p', link.world), ...link.goals.map(goal => node('p', goal.title + (goal.earned ? ' · Obtenu' : ' · À débloquer'))),
              button('Actualiser', () => refresh()), button('Dissocier ce monde', () => refresh('unlink')));
          } else block.append(node('p', 'Choisis le fichier de ton joueur dans le dossier advancements de ton monde.'),
            button('Associer un monde', () => refresh('choose')));
        } catch { block.append(node('p', 'Impossible de lire ce fichier de progrès Java.')); }
      }
      void refresh();
    }

  }

  async function watch(game, appId, startedAt) {
    if (!appId || pending.has(appId)) return;
    pending.add(appId);
    try {
      const response = await fetch('/api/steam/achievements?appId=' + encodeURIComponent(appId), { cache: 'no-store' });
      const result = await response.json();
      if (!result.ok || !result.synced || !Array.isArray(result.achievements)) return;
      const current = new Set(result.achievements.filter(item => item.unlocked).map(item => item.id));
      const previous = snapshots.get(appId);
      snapshots.set(appId, current);
      if (!previous) return;
      for (const item of result.achievements) {
        if (!item.unlocked || previous.has(item.id)) continue;
        if (item.unlockTime && item.unlockTime * 1000 < startedAt - 1000) continue;
        void notify(game.n, item.title || item.name, item.tier, item.icon || item.iconGray);
      }
      if (result.orbitTrophies?.earned.platinum && previous.size < result.total && current.size === result.total) {
        void notify(game.n, 'Tous les succès Steam obtenus', 'platinum');
      }
    } catch { /* Steam stats can be temporarily unavailable during a game. */ }
    finally { pending.delete(appId); }
  }

  async function toggle(game,profile,id) {
    const {rows,saved,auto} = await sharedList(game,profile);
    const row=rows.find(item=>item.id===id);
    if(!row || auto.get(id)) return;
    const key='orbit:personal-trophies:'+JSON.stringify([profile,game.id]);
    const earnedAt=row.earnedAt?null:Date.now();
    const next=[...saved.filter(item=>item.id!==id),{...row,earnedAt}];
    if(window.tracker?.trophyList){
      if(!await window.tracker.trophyList(key,next)) throw Error('Enregistrement impossible');
    }else localStorage.setItem(key,JSON.stringify(next));
    if(panel.dataset.listKey===key) delete panel.dataset.listKey;
    if(earnedAt) void notify(game.n,row.title,row.tier,row.icon || row.iconGray);
  }
  window.orbitPersonalTrophies = { render, score, toggle };
  function scan() {
    const game = sessGame();
    if (!SRV || !game) return;
    const appId = window.orbitPlayNav?.steamIdFor?.(game) || trophySteamApp(game);
    void watch(game, appId, S.session.start);
  }
  if (window.tracker?.trophyNotice) return;
  setInterval(scan, 8000);
  scan();
})();
