// The launcher owns the catalogue, launch permissions and play history.
window.createOrbitBigScreen = function (api) {
  const get = id => document.getElementById(id);
  const dialog = get('op-big'), strip = get('bs-strip'), exit = get('bs-exit');
  const play = get('bs-play'), detail = get('bs-detail'), feedback = get('bs-feedback');
  const opener = get('op-big-open'), scenery = dialog.querySelector('.bs-scenery');
  const library = get('bs-library'), grid = get('bs-grid'), query = get('bs-query');
  const sortButton=document.createElement('button');
  sortButton.type='button';sortButton.id='bs-library-sort';query.after(sortButton);
  const gridOrders=['Ordre de la bibliothèque','Titre A–Z','Titre Z–A'];
  const titleOrder=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
  let gridOrder=0;
  sortButton.onclick=()=>{
    if(view==='library'){toggleSort(sortChoices.hidden);return;}
    gridOrder=(gridOrder+1)%gridOrders.length;renderGrid();library.scrollTop=0;
  };
  const center = get('bs-center'), infoPanel = dialog.querySelector('.bs-info');
  const options = get('bs-options'), filters = get('bs-filters');
  const sound=window.createOrbitConsoleSound(), pages=window.createOrbitConsolePages(api,sound,g=>enter('trophies',g));
  let trophySubject;
  get('bs-collection-open').onclick=()=>enter('collectionTrophies');
  const page=get('bs-page'), history=[];
  const system=get('bs-system');
  const screens=window.createOrbitSystemScreens(api,system,{
    welcomeSettings:root=>hub.settings(root),enter,back:goBack,layout:wps=>dialog.classList.toggle('bs-wps',wps),
    importTitles(names){close();api.importWpsTitles(names);},home(){history.length=0;openView('home');welcomeTile.focus();},
    film(id){close();api.openMedia(id);},exit:close,center:showCenter,
    motionSetting:()=>localMotion,
    setMotion(on){localMotion=on;try{localStorage.setItem('orbit-big-reduce-motion',String(on));}catch{}applyMotion();}
  });
  dialog.classList.toggle('bs-wps',screens.wpsEnabled());
  const platformBar=get('bs-platforms');
  let libraryScope='installed',platform='';
  const libraryTools=get('bs-library-tools'),libraryCount=get('bs-library-count');
  const libraryPreview=get('bs-library-preview'),previewOpen=get('bs-preview-open');
  let previewCoversKey=null;
  previewOpen.onclick=()=>enter('library');
  function showLibraryPreview(active){
    libraryPreview.hidden=!active;dialog.classList.toggle('bs-library-previewing',active);
    if(!active)return;
    const catalogue=api.catalogue(),installed=games.filter(api.installed);
    get('bs-preview-count').textContent=catalogue.length+' '+(catalogue.length===1?'jeu':'jeux')+' dans ta collection · '+installed.length+' '+(installed.length===1?'installé':'installés');
    const sample=[...new Map([...installed,...catalogue].map(game=>[game.id,game])).values()].slice(0,5);
    const key=JSON.stringify(sample.map(game=>[game.id,game.n,...api.images(game),api.tileIcon(game)]));
    if(key===previewCoversKey)return;
    previewCoversKey=key;
    get('bs-preview-art').replaceChildren(...sample.map(game=>{
      const cover=document.createElement('span'),img=new Image();
      cover.textContent=game.n.trim().slice(0,1);img.alt='';cover.append(img);
      api.tileArt(img,game);
      return cover;
    }));
  }
  const sortChoices=document.createElement('div'),libraryOrders=[...gridOrders,'Temps de jeu'];
  sortChoices.id='bs-sort-choices';sortChoices.hidden=true;sortChoices.setAttribute('role','group');
  sortChoices.setAttribute('aria-label','Ordre des jeux');libraryTools.append(sortChoices);
  libraryOrders.forEach((label,index)=>{
    const choice=document.createElement('button');choice.type='button';choice.textContent=label;
    choice.onclick=()=>{gridOrder=index;toggleSort(false,true);renderGrid();library.scrollTop=0;};
    sortChoices.append(choice);
  });
  function toggleSort(open,returnFocus=false){
    sortChoices.hidden=!open;
    if(view==='library')sortButton.setAttribute('aria-expanded',String(open));
    if(open){
      [...sortChoices.children].forEach((choice,index)=>choice.setAttribute('aria-pressed',String(index===gridOrder)));
      sortChoices.children[gridOrder].focus({preventScroll:true});
    }else if(returnFocus)sortButton.focus({preventScroll:true});
  }
  dialog.addEventListener('focusin',event=>{
    if(!sortChoices.hidden && event.target!==sortButton && !sortChoices.contains(event.target))toggleSort(false);
  });
  dialog.addEventListener('pointerdown',event=>{
    if(!sortChoices.hidden && !libraryTools.contains(event.target))toggleSort(false,true);
  });
  get('bs-nav-library').onclick=()=>{if(view!=='library')enter('library');};
  function syncPlatforms(){
    platformBar.hidden=view!=='library'||!dialog.classList.contains('bs-wps');
    if(platformBar.hidden)return;
    const choices=['',...new Set(games.flatMap(api.platforms))];
    if(!choices.includes(platform))platform='';
    if(JSON.stringify(choices)!==platformBar.dataset.options){
      platformBar.dataset.options=JSON.stringify(choices);
      platformBar.replaceChildren(...choices.map(store=>{
        const b=document.createElement('button');b.type='button';b.textContent=store||'Toutes les plateformes';b.dataset.store=store;
        b.onclick=()=>{platform=store;renderGrid();};return b;
      }));
    }
    for(const b of platformBar.children)b.setAttribute('aria-pressed',String(b.dataset.store===platform));
  }
  const welcome=get('bs-welcome'), welcomeTile=document.createElement('button');
  const storeTile=document.createElement('button'), storeTabs=get('bs-store-tabs');
  let storeScope='all';
  storeTile.type='button';storeTile.className='bs-store-tile';storeTile.setAttribute('aria-label','PlayStation Store');
  storeTile.onfocus=()=>{setWelcome(false);updateSelection();};
  storeTile.onclick=()=>enter('store');
  get('bs-store-back').onclick=goBack;
  storeTabs.onclick=e=>{
    const tab=e.target.closest('[data-scope]');if(!tab)return;
    storeScope=tab.dataset.scope;renderGrid();library.scrollTop=0;
  };
  welcomeTile.type='button'; welcomeTile.className='bs-welcome-tile';welcomeTile.setAttribute('aria-label','Bienvenue');
  welcomeTile.innerHTML='<svg aria-hidden="true" viewBox="0 0 32 32"><path d="M3 4h10v10H3zM18 14l5.5-10L29 14zM3 19l10 10m0-10L3 29"/><circle cx="23.5" cy="24" r="5"/></svg>';
  let watchingWelcome=false,padTimer,padRevision=0,recentKey=null;
  async function updatePads(){
    const revision=++padRevision;
    const pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean);
    let rows=[];
    try{rows=await window.tracker?.controllerBatteries?.()||[];}catch{}
    if(!watchingWelcome||revision!==padRevision)return;
    const list=get('bs-pad-list');list.replaceChildren();
    const count=Math.max(pads.length,rows.length);
    if(!count){list.textContent='Aucune manette détectée';return;}
    for(let i=0;i<count;i++){
      const line=document.createElement('p'),row=rows[i];
      const value=row?.percent, valid=Number.isFinite(value)&&value>=0&&value<=100;
      const meter=document.createElement('i');meter.textContent=valid?value+' %':'—';
      if(valid)meter.style.setProperty('--charge',value+'%');
      line.append(meter,document.createTextNode('Manette '+(i+1)+(row?.status==='Charging'?' · en charge':valid?'':' · niveau indisponible')));list.append(line);
    }
  }
  const hub=window.createWelcomeHub(api,welcome,game=>enter('portal',game));
  get('bs-welcome-edit').onclick=()=>enter('welcomeSettings');
  get('bs-welcome-media').onclick=()=>enter('mediaHub');
  get('bs-welcome-cups').append(...Object.keys(window.orbitCups.names).map(window.orbitCups.icon));
  function drawWelcome(){
    hub.apply();
    get('bs-quick-random').disabled=!games.length;
    const stats=api.welcomeStats();
    get('bs-welcome-installed').textContent=stats.installed;get('bs-welcome-faves').textContent=stats.favorites;
    get('bs-welcome-games').textContent=stats.games;get('bs-welcome-hours').textContent=stats.hours;
    get('bs-welcome-score').textContent=stats.scores?stats.won+' / '+stats.total:'—';
    get('bs-welcome-total').textContent=stats.scores?stats.scores+(stats.scores===1?' jeu synchronisé':' jeux synchronisés'):'Progression indisponible';
    const bar=get('bs-welcome-bar');bar.hidden=!stats.total;bar.max=stats.total||1;bar.value=stats.won;
    const recent=api.recent().slice(0,3), key=JSON.stringify(recent.map(g=>[g.id,g.n,...api.images(g),api.tileIcon(g)]));
    if(key===recentKey)return;
    recentKey=key;
    const list=get('bs-recent-list'),others=get('bs-other-recent');list.replaceChildren();others.replaceChildren();
    if(recent.length<2)others.textContent='Aucun autre jeu récent';
    if(!recent.length)list.textContent='Aucune partie récente';
    recent.forEach((game,index)=>{const b=document.createElement('button'),img=new Image();img.alt='';
      const heroId=index===0 && api.heroId(game);
      const fallback=()=>api.art(img,game.n,false);
      if(heroId && /^\d{1,10}$/.test(String(heroId)))steamVisual(img,heroId,'library_hero.jpg',fallback);
      else if(index>0)api.tileArt(img,game,fallback);
      else fallback();
      b.append(img,document.createTextNode(game.n));b.onclick=()=>enter('portal',game);(index===0?list:others).append(b);});
  }
  function setWelcome(on){
    watchingWelcome=on;dialog.classList.toggle('bs-welcoming',on);welcome.hidden=!on;
    welcomeTile.setAttribute('aria-current',String(on));clearInterval(padTimer);
    if(on){finishPreview();previewId=null;drawWelcome();updatePads();padTimer=setInterval(updatePads,30000);}
  }
  welcomeTile.onfocus=()=>{if(view==='home'){setWelcome(true);updateSelection();}};
  get('bs-quick-faves').onclick=()=>{enter('library');filters.lastElementChild.click();(grid.firstElementChild||filters.lastElementChild).focus();};
  get('bs-quick-random').onclick=()=>{if(games.length)enter('portal',games[Math.floor(Math.random()*games.length)]);};
  get('bs-browse-all').onclick=()=>enter('library');
  welcomeTile.onclick=()=>{get('bs-welcome-edit').focus();};
  window.addEventListener('gamepadconnected',()=>{if(watchingWelcome)updatePads();});
  window.addEventListener('gamepaddisconnected',()=>{if(watchingWelcome)updatePads();});
  function snapshot(){
    const focus=centerOpen ? lastFocus : document.activeElement;
    const list=get('bs-page-body').querySelector('.tc-list');
    const trophyScroll=menuScrolls.get(list)?.top ?? list?.scrollTop ?? 0;
    const trophyState=list?.matches('.tc-achievements')?{
      filter:Number(list.dataset.filter),order:Number(list.dataset.order),
      row:focus?.closest('[data-achievement]')?.dataset.achievement,
      action:focus?.matches('.tc-achievement button'),
      control:[...page.querySelectorAll('.tc-controls button')].indexOf(focus)
    }:null;
    return {platform,trophySubject,trophyRow:focus?.dataset?.trophyGame,trophyScroll,systemFocus:system.contains(focus)?Array.from(system.querySelectorAll('input,button')).indexOf(focus):-1,
      searchId:focus?.dataset.searchId,systemScroll:menuScrolls.get(system)?.top??system.scrollTop,welcome:watchingWelcome,view,game:selectedId,left:slideFrame?slideTarget:strip.scrollLeft,top:menuScrolls.get(library)?.top??library.scrollTop,pageTop:page.scrollTop,gridOrder,
      trophyState,focus,query:query.value,storeScope,libraryScope,center:centerOpen,card:[...center.querySelectorAll('button')].indexOf(document.activeElement)};
  }
  function enter(next,game){
    history.push(snapshot());
    if(next==='trophies')trophySubject=game||selected();
    else if(game)select(game);
    openView(next);
  }
  function goBack(){
    sound.cue('back');
    const prev=history.pop();if(!prev){if(view==='home'||view==='boot')close();else openView('home');return;}
    const game=api.catalogue().find(g=>g.id===prev.game);if(game)select(game);
    trophySubject=prev.trophySubject;
    openView(prev.view,false,prev);if(prev.welcome){setWelcome(true);updateSelection();}
    if(prev.view==='home' && prev.focus===previewOpen)strip.lastElementChild.focus({preventScroll:true});
    const target=prev.focus?.isConnected?prev.focus:prev.searchId?system.querySelector('[data-search-id="'+CSS.escape(prev.searchId)+'"]'):prev.systemFocus>=0?system.querySelectorAll('input,button')[prev.systemFocus]:
      (isGrid()?[...grid.children].find(b=>b.dataset.key===prev.focus?.dataset.key):null);
    const fallback=screens.has(view)?system.querySelector('button'):isGrid()?query:!page.hidden?get('bs-page-back'):view==='portal'?firstAction():tile()||get('bs-games');
    (target?.getClientRects().length?target:fallback)?.focus({preventScroll:true});
    strip.scrollTo({left:prev.left,behavior:'instant'});page.scrollTop=prev.pageTop;system.scrollTop=prev.systemScroll||0;
    if(prev.center){showCenter(false);center.querySelectorAll('button')[prev.card]?.focus();}
  }
  function isGrid(){return view==='library'||view==='media'||view==='store';}
  let slideFrame=0,slideTarget=0;
  let stepDuration=190;
  strip.addEventListener('focusin',event=>{
    const button=event.target.closest('button');
    if(view!=='home'||!button)return;
    strip.style.setProperty('--bs-step-duration',stepDuration+'ms');
    align(button,false,stepDuration);
  });
  function align(button,instant=false,duration=190){
    cancelAnimationFrame(slideFrame);
    slideFrame=0;
    const left=Math.max(0,Math.min(strip.scrollWidth-strip.clientWidth,button.offsetLeft-parseFloat(getComputedStyle(strip).paddingLeft)));
    slideTarget=left;
    if(instant||reduce.matches){strip.scrollTo({left,behavior:'instant'});return;}
    const start=strip.scrollLeft, at=performance.now();
    if(Math.abs(left-start)<1)return;
    function frame(now){
      const t=Math.min(1,Math.max(0,(now-at)/duration)), eased=1-(1-t)**3;
      strip.scrollTo({left:start+(left-start)*eased,behavior:'instant'});
      slideFrame=t<1?requestAnimationFrame(frame):0;
    }
    slideFrame=requestAnimationFrame(frame);
  }
  let optionMotion;
  function setOptions(open, animated){
    const opacity=options.hidden?0:getComputedStyle(options).opacity;
    const transform=options.hidden?'translateY(5px)':getComputedStyle(options).transform;
    optionMotion?.cancel();
    optionMotion=null;
    detail.setAttribute('aria-expanded',String(open));
    options.inert=!open;
    options.hidden=false;
    if(animated)optionMotion=animate(options,{opacity,transform},open?{opacity:1,transform:'none'}:{opacity:0,transform:'translateY(5px)'},open?150:110);
    if(!optionMotion){options.hidden=!open;return;}
    const motion=optionMotion;
    motion.finished.then(()=>{
      if(optionMotion===motion){options.hidden=!open;optionMotion=null;}
    },()=>{});
  }
  function closeOptions(focus=false){
    if(options.hidden)return;
    setOptions(false,focus);
    if(focus)detail.focus({preventScroll:true});
  }
  new ResizeObserver(()=>{
    if(!dialog.open)return;
    stopPortalMotion();
    if(view==='home')align(strip.contains(document.activeElement)?document.activeElement:watchingWelcome?welcomeTile:tile()||welcomeTile,true);
  }).observe(dialog.querySelector('.bs-stage'));
  function openDetail(){closeOptions(true);if(selected())enter('about');}
  const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let localMotion=false;
  try{localMotion=localStorage.getItem('orbit-big-reduce-motion')==='true';}catch{}
  const reduce={get matches(){return localMotion||systemMotion.matches;}};
  dialog.classList.toggle('bs-reduce',reduce.matches);
  let view = 'home', lastFocus, artKey, artVersion = 0, gridKey, centerOpen = false, trayAnimation;
  const clockFormat = new Intl.DateTimeFormat('fr-FR', {hour:'2-digit', minute:'2-digit'});
  let games = [], selectedId = null, signature = '', clockTimer, ownsWebFullscreen = false;
  let opening = 0, viewRevision = 0;
  const selected = () => games.find(game => game.id === selectedId) || api.catalogue().find(game=>game.id===selectedId);
  const tile = () => strip.querySelector('[aria-current="true"]') || strip.lastElementChild;

  function animate(el, from, to, duration) {
    return reduce.matches ? null : el.animate([from,to],{duration,easing:'cubic-bezier(.2,.72,.22,1)'});
  }
  function steamVisual(image,id,file,missing){
    image.onerror=()=>{
      if(!navigator.onLine){missing?.();return;}
      image.onerror=()=>missing?.();
      image.src='https://cdn.cloudflare.steamstatic.com/steam/apps/'+id+'/'+file;
    };
    image.src='/api/game-visual/'+id+'/'+file;
  }
  let sceneReady=Promise.resolve(), cancelScene;
  function scene(game) {
    const id=game && api.heroId(game);
    const key=game ? JSON.stringify([game.id,id,...api.images(game)]) : '';
    if(key===artKey)return sceneReady;
    cancelScene?.();
    artKey=key;
    const version=++artVersion;
    if(!game){scenery.replaceChildren();return sceneReady=Promise.resolve();}

    let ready,localTimer,deadline,quality=-1;
    sceneReady=new Promise(resolve=>{ready=resolve;});
    function clearTimers(){clearTimeout(localTimer);clearTimeout(deadline);}
    cancelScene=()=>{clearTimers();ready();};
    function reveal(layer,rank){
      // Commit one illustration per selection. A slow Steam hero must not
      // replace an already visible local cover while the controls are entering.
      if(version!==artVersion || !dialog.open || quality>0 || rank<=quality)return;
      quality=rank;
      clearTimers();
      const previous=[...scenery.children];
      scenery.append(layer);
      const fade=animate(layer,{opacity:0,transform:'scale(1.015)'},{opacity:1,transform:'scale(1)'},360);
      const retire=()=>previous.forEach(old=>old.remove());
      if(fade)fade.finished.then(retire,retire);else retire();
      ready();
    }
    // Keep controls available if the artwork server is slow or offline.
    const neutral=()=>{const layer=document.createElement('span');layer.className='bs-neutral-scene';reveal(layer,0);};
    const hasHero=/^[0-9]{1,10}$/.test(String(id));
    deadline=setTimeout(neutral,650);
    if(hasHero){
      const hero=new Image();hero.alt='';hero.decoding='async';
      hero.onload=()=>{if(hero.naturalWidth>hero.naturalHeight)reveal(hero,2);};
      steamVisual(hero,id,'library_hero.jpg');
    }
    const local=new Image();local.alt='';local.decoding='async';
    api.art(local,game.n,false,()=>{
      if(version!==artVersion || quality>=1)return;
      if(hasHero)localTimer=setTimeout(()=>reveal(local,1),240);
      else reveal(local,1);
    },()=>{if(!hasHero)neutral();});
    return sceneReady;
  }

  let previewId=null, revealTimer, previewRevision=0;
  function finishPreview(){
    ++previewRevision;
    clearTimeout(revealTimer);
    delete dialog.dataset.preview;
  }
  function stagePreview(game,ready){
    if(reduce.matches){if(dialog.dataset.preview)finishPreview();return;}
    if(view!=='home' || watchingWelcome || !game || game.id===previewId)return;
    finishPreview();previewId=game.id;
    const revision=previewRevision;
    dialog.dataset.preview='waiting';
    ready.then(()=>{
      if(revision!==previewRevision)return;
      // Let the new illustration establish itself before the controls rise into view.
      revealTimer=setTimeout(()=>{
        if(revision===previewRevision)dialog.dataset.preview='arriving';
      },300);
    });
  }
  infoPanel.addEventListener('focusin',()=>{if(dialog.dataset.preview==='waiting')finishPreview();});

  function swipeRail(direction){
    if(view!=='home' || centerOpen)return;
    if(!strip.contains(document.activeElement))(watchingWelcome?welcomeTile:tile())?.focus({preventScroll:true});
    move(direction);
  }
  let wheelDistance=0,lastWheel=0,wheelStepped=false;
  strip.addEventListener('wheel',event=>{
    if(event.ctrlKey || Math.abs(event.deltaX)<=Math.abs(event.deltaY))return;
    event.preventDefault();
    const now=performance.now();
    if(now-lastWheel>150 || wheelDistance*event.deltaX<0){wheelDistance=0;wheelStepped=false;}
    lastWheel=now;
    wheelDistance+=event.deltaX*(event.deltaMode===1?16:event.deltaMode===2?strip.clientWidth:1);
    if(!wheelStepped && Math.abs(wheelDistance)>=32){
      wheelStepped=true;swipeRail(wheelDistance>0?'right':'left');
    }
  },{passive:false});
  let touchStart=null;
  strip.addEventListener('touchstart',event=>{touchStart=event.touches.length===1?event.touches[0]:null;},{passive:true});
  strip.addEventListener('touchcancel',()=>{touchStart=null;});
  strip.addEventListener('touchend',event=>{
    const end=event.changedTouches[0],start=touchStart;touchStart=null;
    if(!start || !end || end.identifier!==start.identifier)return;
    const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    if(Math.abs(dx)<35 || Math.abs(dx)<1.4*Math.abs(dy))return;
    event.preventDefault();swipeRail(dx<0?'right':'left');
  },{passive:false});
  let heroKey, descriptionTimer;
  const summaries=new Map(), detailsByGame=new Map(), logoImages=new Map();
  function describe(game){
    const key=game && JSON.stringify([game.id,api.heroId(game)]);
    if(key===heroKey)return;
    heroKey=key;clearTimeout(descriptionTimer);
    const logo=get('bs-game-logo'), excerpt=get('bs-excerpt');
    logo.replaceChildren();logo.hidden=true;infoPanel.classList.remove('has-logo');excerpt.textContent='';
    if(!game)return;
    const id=api.heroId(game);
    function showLogo(img){
      if(heroKey!==key || !dialog.open)return;
      logo.replaceChildren(img);logo.hidden=false;infoPanel.classList.add('has-logo');
    }
    if(logoImages.has(id))showLogo(logoImages.get(id));
    descriptionTimer=setTimeout(async()=>{
      if(!logoImages.has(id) && /^[0-9]{1,10}$/.test(String(id))){
        const img=new Image();img.alt='';
        img.onload=()=>{if(img.naturalWidth>8){logoImages.set(id,img);showLogo(img);}};
        steamVisual(img,id,'logo.png');
      }
      api.trophies(game).then(result=>{
        if(result?.ok)detailsByGame.set(game.id,result);
        if(heroKey===key && dialog.open)updateHome(game,result);
      }).catch(()=>{});
      try{
        let meta=summaries.get(key);
        if(!meta){meta=await api.metadata(game);if(meta)summaries.set(key,meta);}
        if(heroKey===key && meta?.source!=='Aucune source'){
          const copy=(meta?.tagline||meta?.description||'').trim();
          excerpt.textContent=copy.match(/^.{12,180}?[.!?](?:\s|$)/u)?.[0]?.trim()||copy;
        }
      }catch{}
      },115);
  }
  const homeCards=get('bs-home-cards'), summary=get('bs-home-summary');
  function updateHome(game, trophies){
    const showGame=view==='home' || (view==='portal' && !dialog.classList.contains('bs-wps'));
    homeCards.hidden=!showGame || !game;
    trophies=trophies?.synced?trophies:game && detailsByGame.get(game.id)||trophies;
    const known=trophies?.ok && trophies.synced && trophies.total>0;
    summary.hidden=true;
    homeCards.inert=view==='home' && !dialog.classList.contains('bs-wps');
    if(homeCards.hidden)return;
    const detailed=trophies?.orbitTrophies?trophies:detailsByGame.get(game.id);
    const metals=get('bs-trophy-metals');
    metals.hidden=!(detailed?.orbitTrophies && detailed.synced===trophies?.synced && detailed.unlocked===trophies?.unlocked && detailed.total===trophies?.total);
    if(!metals.hidden && metals._result!==detailed){
      metals.replaceChildren(...window.orbitCups.counts(detailed).childNodes);
      metals._result=detailed;
    }
    const count=known?trophies.unlocked+' / '+trophies.total:'';
    const manual=Number(game.c)===2;
    const activity=api.activity(game);
    const minutes=Math.max(0,Math.floor(Number(game.m)||0));
    const progressCell=get('bs-progress-cell'), timeCell=get('bs-time-cell');
    const percent=known?Math.min(100,Math.max(0,trophies.percent ?? Math.floor(100*trophies.unlocked/trophies.total))):manual?100:null;
    progressCell.hidden=percent===null;
    get('bs-percent').textContent=percent===null?'':percent+'%';
    progressCell.title=known?'Succès obtenus · '+count:manual?'Complétion indiquée dans la bibliothèque':'';
    progressCell.setAttribute('aria-label',progressCell.title+' '+get('bs-percent').textContent);
    timeCell.hidden=minutes===0;
    get('bs-home-time').textContent=minutes>=60?Math.floor(minutes/60)+'h':minutes?minutes+' min':'';
    timeCell.title='Temps de jeu · '+activity.hours;
    timeCell.setAttribute('aria-label',timeCell.title);
    summary.hidden=progressCell.hidden && timeCell.hidden;
    get('bs-trophy-count').textContent=known?count+' remportés':'Consulter les succès';
    const last=activity.last && new Date(activity.last);
    get('bs-hours').textContent=last?'Dernière partie · '+last.toLocaleDateString('fr-FR',{day:'numeric',month:'short'}):activity.hours+' de jeu';
  }
  get('bs-portal-about').onclick=()=>enter('about');
  get('bs-home-trophies').onclick=()=>enter('trophies');
  get('bs-home-activity').onclick=()=>enter('activity');
  function updateSelection() {
    const game = selected();
    const focused=document.activeElement;
    const atLibrary=view==='home' && !watchingWelcome && (focused?.matches('.bs-collection')||
      (!strip.contains(focused) && !libraryPreview.hidden));
    showLibraryPreview(atLibrary);
    if(view==='home'||view==='portal'){
      const onUtility=view==='home' && (document.activeElement===storeTile || document.activeElement?.classList.contains('bs-collection'));
      sound.game(watchingWelcome || onUtility || atLibrary ? null : game);
    }
    const info = game && api.info(game);
    get('bs-title').textContent = game?.n || 'Aucun jeu installé';
    get('bs-source').textContent = info?.stores || '';
    get('bs-meta').textContent = info?.meta || 'Les jeux installés reconnus par Orbit Play apparaîtront ici.';
    play.hidden = !info?.playable;
    detail.hidden = !game;
    if(game)get('bs-favorite').textContent=api.isFavorite(game)?'Retirer des favoris':'Ajouter aux favoris';
    updateHome(game,info?.trophies);
    const ready=scene(atLibrary?null:watchingWelcome?(dialog.classList.contains('bs-wps')?null:api.recent()[0]||games[0]):game);
    if(atLibrary){finishPreview();previewId=null;}else stagePreview(game,ready);
    describe(watchingWelcome||atLibrary?null:game);
    if(watchingWelcome)drawWelcome();
    for (const button of strip.children) {
      if(button===welcomeTile)continue;
      const utility=view==='home' && (focused===storeTile || focused?.classList.contains('bs-collection'));
      const current = !watchingWelcome && (atLibrary?button.matches('.bs-collection'):utility ? button===focused : game && button.dataset.id === String(game.id));
      button.setAttribute('aria-current', String(!!current));
      button.tabIndex = current || !button.dataset.id ? 0 : -1;
    }
  }

  function select(game) {
    if(!game)return;
    if (selectedId === game.id) return;
    stopPortalMotion();
    selectedId = game.id;
    feedback.textContent = '';
    updateSelection();
  }
  function refresh() {
    if (!dialog.open) return;
    games = api.games();
    const next = JSON.stringify(games.map(g => [g.id, g.n, ...api.images(g), api.tileIcon(g)]));
    if (!selected()) {selectedId=games[0]?.id??null;if(['portal','activity','about'].includes(view)){history.length=0;openView('home');}}
    if (signature !== next) {
      const previousFocus = strip.contains(document.activeElement) ? document.activeElement : null;
      signature = next;
      const buttons = games.map(game => {
        const button = document.createElement('button'), img = new Image();
        button.type = 'button'; button.dataset.id = String(game.id);
        button.setAttribute('aria-label', game.n);
        const initial = document.createElement('span');
        initial.textContent = game.n.trim().slice(0, 1);
        img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
        api.tileArt(img,game);
        button.append(initial, img);
        button.onfocus = () => {
          if(watchingWelcome)setWelcome(false);
          if(selectedId===game.id)updateSelection();else select(game);
        };
        button.onclick = () => enter('portal',game);
        return button;
      });
      const collection = document.createElement('button');
      collection.type='button'; collection.className='bs-collection'; collection.setAttribute('aria-label','Bibliothèque de jeux');
      collection.title='Bibliothèque de jeux'; collection.innerHTML='<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="currentColor" stroke="none" d="M2 3h7v7H2zm9 0h7v7h-7zm9 0h7v7h-7zM2 12h7v7H2z"/><path d="M15 16c1-2 3-2 5-1h3c2-1 4-1 5 2l2 8c0 3-2 3-4 1l-2-2h-6l-2 2c-2 2-5 2-4-1zM16 19h4m-2-2v4m7-2h.1"/></svg>';
      collection.onclick=()=>enter('library');
      collection.onfocus=()=>{setWelcome(false);updateSelection();};
      strip.replaceChildren(storeTile,welcomeTile,...buttons,collection);
      updateSelection();
      if(previousFocus){
        const target=previousFocus.isConnected?previousFocus:previousFocus.classList.contains('bs-collection')?collection:tile();
        target?.focus({preventScroll:true});
      }
    } else updateSelection();
    if (isGrid()) renderGrid();
  }
  function firstAction() { return !play.hidden ? play : !detail.hidden ? detail : get('bs-games'); }
  function showTime() { get('bs-clock').textContent = clockFormat.format(new Date()); }
  function open() {
    if (dialog.open) return;
    const version = ++opening;
    feedback.textContent = '';
    history.length=0;sound.start();dialog.showModal();
    openView('home',false);
    refresh(); showTime(); clockTimer = setInterval(showTime, 15000);
    const profile=api.profile();
    get('bs-profile').replaceChildren(screens.avatar(profile.active,profile.name));
    if(api.profile().intro && screens.bootEnabled())openView('boot');
    else {welcomeTile.focus({preventScroll:true});align(welcomeTile,true);}
    if (window.tracker?.bigScreen) {
      window.tracker.bigScreen(true).catch(() => {});
    } else if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => {
        if (version === opening && dialog.open) ownsWebFullscreen = true;
        else if (!dialog.open && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }).catch(() => {});
    }
  }
  function close() {
    stopMenuScroll();
    cancelAnimationFrame(slideFrame);
    if (!dialog.open) return;
    pages.clear();finishPreview();previewId=null;cancelScene?.();
    stopPortalMotion();
    ++opening;setWelcome(false);sound.stop();history.length=0;
    hideCenter(false); dialog.close(); clearInterval(clockTimer);
    closeOptions();
    clearTimeout(descriptionTimer);heroKey=undefined;artVersion++; artKey=undefined; scenery.replaceChildren();
    if (window.tracker?.bigScreen) window.tracker.bigScreen(false).catch(() => {});
    else if (ownsWebFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ownsWebFullscreen = false;
    api.returned();
    if (opener.getClientRects().length) opener.focus({preventScroll:true});
  }
  // Keep the outgoing rail visible while the selected cover travels to the header.
  let outgoingRail,flight;
  const portalAnimations=new Set();
  const movingParts=()=>[infoPanel.classList.contains('has-logo')?get('bs-game-logo').querySelector('img'):get('bs-title'),play,detail,summary,...homeCards.children].filter(Boolean);
  function stopPortalMotion(){
    for(const anim of portalAnimations)anim.cancel();
    portalAnimations.clear();
    if(flight){flight.target.classList.remove('bs-cover-in-flight');flight.face.remove();flight=null;}
    outgoingRail?.remove();outgoingRail=null;
  }
  function travel(el,from,to,duration){
    if(reduce.matches)return;
    const anim=el.animate([from,to],{duration,easing:'cubic-bezier(.22,.78,.22,1)'});
    portalAnimations.add(anim);
    anim.finished.then(()=>portalAnimations.delete(anim),()=>portalAnimations.delete(anim));
    return anim;
  }
  function moveCover(from,target,source){
    const to=target?.getBoundingClientRect();
    if(!from?.width || !to?.width || reduce.matches)return;
    const face=document.createElement('span');
    face.className='bs-travelling-cover';face.setAttribute('aria-hidden','true');
    const image=source?.querySelector('img:not([hidden])');
    if(image?.naturalWidth)face.append(image.cloneNode(false));
    else face.textContent=selected()?.n?.slice(0,1)||'';
    Object.assign(face.style,{left:to.left+'px',top:to.top+'px',width:to.width+'px',height:to.height+'px'});
    dialog.append(face);target.classList.add('bs-cover-in-flight');
    flight={face,target};
    const start='translate('+ (from.left-to.left)+'px,'+(from.top-to.top)+'px) scale('+from.width/to.width+')';
    const anim=travel(face,{transform:start},{transform:'none'},285);
    const finish=()=>{if(flight?.face===face){target.classList.remove('bs-cover-in-flight');face.remove();flight=null;}};
    anim.finished.then(finish,finish);
  }
  function applyMotion(){
    dialog.classList.toggle('bs-reduce',reduce.matches);
    if(!reduce.matches)return;
    if(slideFrame){cancelAnimationFrame(slideFrame);slideFrame=0;strip.scrollLeft=slideTarget;}
    for(const [container,motion] of menuScrolls)container.scrollTo({left:motion.left,top:motion.top,behavior:'instant'});
    stopMenuScroll();stopPortalMotion();finishPreview();
    for(const animation of dialog.getAnimations({subtree:true})){
      if(animation.effect?.getTiming().iterations===1)animation.finish();
    }
  }
  systemMotion.addEventListener('change',applyMotion);
  function fadeRail(selectedTile){
    const viewport=strip.getBoundingClientRect();
    const layer=document.createElement('div');
    layer.className='bs-leaving-rail';
    layer.setAttribute('aria-hidden','true');
    layer.inert=true;
    for(const tileButton of strip.children){
      if(tileButton===selectedTile)continue;
      const rect=tileButton.getBoundingClientRect();
      if(rect.right<0 || rect.left>viewport.right)continue;
      const face=document.createElement('span');
      const image=tileButton.querySelector('img:not([hidden]),svg');
      if(image)face.append(image.cloneNode(true));
      else face.textContent=tileButton.textContent;
      Object.assign(face.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
      layer.append(face);
    }
    dialog.append(layer);outgoingRail=layer;
    const animation=animate(layer,{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-20px)'},180);
    if(animation)animation.finished.then(()=>layer.remove(),()=>layer.remove());
    else layer.remove();
  }
  function openView(next, focus=true,restore=null) {
    toggleSort(false);
    showLibraryPreview(false);
    stopMenuScroll();
    cancelAnimationFrame(slideFrame);
    slideFrame=0;
    dialog.classList.remove('bs-launching');
    const previous=view;
    const pageVisit=++viewRevision;
    const classic=!dialog.classList.contains('bs-wps');
    const identity=get('bs-hub-identity');
    const entering=previous==='home' && next==='portal' && !watchingWelcome;
    const leaving=previous==='portal' && next==='home' && restore && !restore.welcome;
    const shared=classic && (entering || leaving) && !reduce.matches;
    const coverStart=shared?(flight?.face || (entering?tile():identity))?.getBoundingClientRect():null;
    const rects=new Map();
    if(shared)for(const el of movingParts())rects.set(el,el.getBoundingClientRect());
    finishPreview();
    stopPortalMotion();
    if(shared && entering)fadeRail(tile());
    const profile=api.profile();
    get('bs-profile').replaceChildren(screens.avatar(profile.active,profile.name));
    hideCenter(false);
    closeOptions();
    setWelcome(false);view=next; dialog.dataset.view=next; updateHome(selected(),selected() && api.info(selected()).trophies);
    const home=next==='home', media=next==='media', portal=next==='portal', special=screens.has(next), sub=!home&&!portal&&!isGrid()&&!special;
    if(!['home','portal','about','activity','trophies'].includes(next))sound.game(null);
    const logo=get('bs-game-logo');
    if(portal && dialog.classList.contains('bs-wps')){
      scenery.after(logo);
    }else if(logo.parentElement!==infoPanel){
      get('bs-title').after(logo);
    }
    const backButton=get('bs-hub-back');
    if(portal && !dialog.classList.contains('bs-wps'))scenery.after(backButton);
    else if(backButton.parentElement!==infoPanel)infoPanel.prepend(backButton);
    if(portal){
      updateSelection();
      const game=selected();
      get('bs-hub-name').textContent=classic && game?game.n:'Retour';
      identity.replaceChildren();
      if(classic && game){
        const icon=new Image();
        icon.alt='';
        identity.textContent=game.n.trim().slice(0,1);
        identity.append(icon);
        api.tileArt(icon,game);
      }
    }
    get('bs-portal-about').hidden=!portal || !classic || !selected();
    system.hidden=!special;if(special){screens.show(next);system.scrollTop=0;}
    get('bs-hub-back').hidden=!portal;pages.clear();page.hidden=!sub;library.hidden=!isGrid();strip.hidden=!home;infoPanel.hidden=!home&&!portal;
    for(const b of infoPanel.querySelectorAll('[data-bs-page]'))b.hidden=!portal;
    play.textContent='Jouer';detail.hidden=!selected();
    if(portal && selected() && !api.info(selected()).playable)feedback.textContent='Dans ta collection · Aucune installation disponible pour lancer ce jeu.';
    if(sub){page.scrollTop=0;pages.show(next,next==='trophies'?trophySubject||selected():selected(),restore?.trophyState).then(()=>{
      if(pageVisit!==viewRevision || !dialog.open)return;
      if(next==='collectionTrophies' && view===next){
        const list=page.querySelector('.tc-list');
        const row=restore?.trophyRow?list?.querySelector('[data-trophy-game="'+CSS.escape(restore.trophyRow)+'"]'):list?.querySelector('button');
        if(list)list.scrollTop=restore?.trophyScroll||0;
        if(row && restore?.center && centerOpen)lastFocus=row;
        else if(document.activeElement===get('bs-page-back'))(row||get('bs-page-back')).focus({preventScroll:true});
      }
      if(view==='trophies'){
        const state=restore?.trophyState,list=page.querySelector('.tc-achievements');
        if(state && list){
          list.scrollTop=restore.trophyScroll;
          const row=state.row==null?null:list.querySelector('[data-achievement="'+CSS.escape(state.row)+'"]');
          const target=(state.action?row?.querySelector('button'):row)||page.querySelectorAll('.tc-controls button')[state.control];
          if(target && centerOpen)lastFocus=target;
          else if(target && document.activeElement===get('bs-page-back'))target.focus({preventScroll:true});
        }else if(document.activeElement===get('bs-page-back'))get('bs-page-body').querySelector('nav button')?.focus({preventScroll:true});
      }
    });
      // The detail header and list already enter separately when their data arrives.
      if(!['trophies','activity','about'].includes(next))
        animate(page,{opacity:.2,transform:restore?'translateX(-8px)':'translateX(10px)'},{opacity:1,transform:'none'},190);
    }
    if(shared){
      if(leaving)strip.scrollTo({left:restore.left,behavior:'instant'});
      for(const [el,from] of rects){
        const to=el.getBoundingClientRect();
        if(!to.width || !from.width)continue;
        const dx=from.left-to.left,dy=from.top-to.top;
        // Artwork can scale uniformly. Buttons, figures and card labels stay legible in motion.
        const isLogo=el.parentElement===get('bs-game-logo');
        const transform='translate('+dx+'px,'+dy+'px)'+(isLogo?' scale('+from.width/to.width+')':'');
        const duration=homeCards.contains(el)?390:320;
        travel(el,{transform,transformOrigin:'0 0'},{transform:'none',transformOrigin:'0 0'},duration);
      }
      moveCover(coverStart,entering?identity:tile(),entering?tile():identity);
      if(leaving){
        travel(strip,{opacity:0},{opacity:1},190);
        travel(get('bs-excerpt'),{opacity:0},{opacity:1},240);
      }
    }else if(portal){
      const returning=['activity','about','trophies'].includes(previous);
      animate(infoPanel,{opacity:0,transform:returning?'translateX(-12px)':'translateY(10px)'},{opacity:1,transform:'none'},240);
      if(returning)animate(homeCards,{opacity:.35,transform:'translateY(8px)'},{opacity:1,transform:'none'},210);
    }
    get('bs-games').setAttribute('aria-pressed',String(!media && next!=='mediaHub'));
    get('bs-media').setAttribute('aria-pressed',String(media || next==='mediaHub'));
    get('bs-store-back').hidden=next!=='store';storeTabs.hidden=next!=='store';storeScope=restore?.storeScope??'all';
    get('bs-library-title').textContent=next==='store'?'PlayStation Store':media?'Films et séries':'Bibliothèque de jeux';
    query.value=restore?.query??'';gridOrder=restore?.gridOrder??0;gridKey=undefined;
    libraryScope=restore?.libraryScope??'installed';platform=restore?.platform??'';
    filters.hidden=next!=='library';libraryTools.hidden=next!=='library';
    if (isGrid()) {
      if(next==='library'){
        libraryTools.insertBefore(sortButton,sortChoices);sortButton.setAttribute('aria-expanded','false');
        sortButton.setAttribute('aria-controls',sortChoices.id);
      }else{
        query.after(sortButton);sortButton.removeAttribute('aria-expanded');sortButton.removeAttribute('aria-controls');
      }
      renderGrid();
      library.scrollTop=restore?.top??0;
      animate(library,{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'},280);
    }
    if(special)animate(system,{opacity:0,transform:focus?'translateY(8px)':'translateY(-6px)'},{opacity:1,transform:'none'},250);
    if(home && !shared){
      animate(strip,{opacity:0,transform:'translateX(-10px)'},{opacity:1,transform:'none'},220);
      animate(infoPanel,{opacity:0},{opacity:1},300);
    }
    if(focus)(special?system.querySelector('input,button'):home ? tile() || get('bs-games') : portal ? firstAction() : sub ? get('bs-page-back') : grid.firstElementChild || query).focus({preventScroll:true});
  }
  function renderGrid() {
    syncPlatforms();
    const media=view==='media';
    const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('fr');
    const store=view==='store';
    if(store)for(const tab of storeTabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.scope===storeScope));
    const catalogue=media?api.media():store||libraryScope!=='installed'?api.catalogue():games;
    const term=clean(query.value.trim());
    const entries=catalogue.filter(item=>{
      if(media)return clean(item.title).includes(term);
      if(store && storeScope!=='all' && api.installed(item)!==(storeScope==='installed'))return false;
      if(!store && libraryScope==='installed' && !api.installed(item))return false;
      if(!store && libraryScope==='favorites' && !api.isFavorite(item))return false;
      return (!platform||api.platforms(item).includes(platform)) && clean(item.n).includes(term);
    });
    if(view==='library'){
      for(const tab of filters.children)tab.setAttribute('aria-pressed',String(tab.dataset.libraryScope===libraryScope));
      libraryCount.textContent=entries.length+' '+(entries.length===1?'jeu':'jeux');
    }
    sortButton.textContent='Tri · '+libraryOrders[gridOrder];
    if(gridOrder===3)entries.sort((a,b)=>(Number(b.m)||0)-(Number(a.m)||0)||titleOrder.compare(a.n,b.n));
    else if(gridOrder)entries.sort((a,b)=>(gridOrder===1?1:-1)*titleOrder.compare(media?a.title:a.n,media?b.title:b.n));
    const key=JSON.stringify([view,term,platform,libraryScope,storeScope,entries.map(x=>[x.id,x.title||x.n,media?x.poster:[...api.images(x),api.tileIcon(x),store && api.installed(x)]])]);
    if(key===gridKey)return;
    gridKey=key;
    const focused=grid.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    grid.replaceChildren(...entries.map(item=>{
      const b=document.createElement('button'), cover=document.createElement('span'), name=document.createElement('b'), img=new Image();
      b.type='button';b.dataset.key=String(item.id);name.textContent=media?item.title:item.n;
      cover.textContent=name.textContent.trim().slice(0,1);img.alt='';img.loading='lazy';cover.append(img);
      if(media){if(item.poster){img.onerror=()=>img.hidden=true;img.src=item.poster;}else img.hidden=true;}
      else api.tileArt(img,item);
      b.append(cover,name);
      if(store){const label=document.createElement('small');label.textContent=api.installed(item)?'Installé':'Dans la collection';b.append(label);}
      b.onclick=()=>{if(media){close();api.openMedia(item.id);}else{enter('portal',item);}};
      return b;
    }));
    get('bs-empty').hidden=!!entries.length;
    get('bs-empty').textContent=term?'Aucun titre ne correspond à ta recherche.':store?'Aucun jeu dans cette sélection.':media?'Aucun film ni série dans ta collection.':platform?'Aucun jeu pour ces filtres.':libraryScope==='favorites'?'Aucun jeu dans tes favoris.':libraryScope==='collection'?'Ta collection est vide.':'Aucun jeu installé.';
    if(focused)(Array.from(grid.children).find(b=>b.dataset.key===focused)||grid.firstElementChild||query).focus();
  }
  const trayInerted=new Set();
  let trayTravel;
  function centerTransition(open,instant=false){
    const tray=center.querySelector('.bs-tray');
    const alpha=trayAnimation?getComputedStyle(center).opacity:open?0:1;
    const position=trayTravel?getComputedStyle(tray).transform:open?'translateY(24px)':'none';
    trayAnimation?.cancel();trayTravel?.cancel();
    trayAnimation=trayTravel=null;
    if(instant || reduce.matches){center.hidden=!open;return;}
    trayAnimation=animate(center,{opacity:alpha},{opacity:open?1:0},open?220:160);
    trayTravel=animate(tray,{transform:position},{transform:open?'none':'translateY(18px)'},open?220:160);
    const current=trayAnimation;
    current.finished.then(()=>{
      if(current!==trayAnimation)return;
      center.hidden=!centerOpen;
      trayAnimation=null;trayTravel=null;
    },()=>{});
  }
  function hideCenter(restore=true) {
    if(!centerOpen)return;
    stopMenuScroll();
    centerOpen=false;
    for(const el of trayInerted)el.inert=false;
    trayInerted.clear();
    center.inert=true;
    centerTransition(false,!restore);
    if(restore){
      const replacement=view==='home' && lastFocus?.dataset.id
        ?strip.querySelector('[data-id="'+CSS.escape(lastFocus.dataset.id)+'"]')
        :isGrid() && lastFocus?.dataset.key?grid.querySelector('[data-key="'+CSS.escape(lastFocus.dataset.key)+'"]'):null;
      (lastFocus?.isConnected && lastFocus.getClientRects().length ? lastFocus : replacement || (view==='home'?tile():null) || get('bs-settings')).focus({preventScroll:true});
    }
  }
  function showCenter(withCue=true) {
    if(centerOpen){sound.cue('dismiss');hideCenter();return;}
    stopMenuScroll();
    if(withCue)sound.cue('center');lastFocus=document.activeElement;centerOpen=true;center.hidden=false;center.inert=false;
    for(const el of center.parentElement.children)if(el!==center && !el.inert){el.inert=true;trayInerted.add(el);}
    const cards=get('bs-activities'), game=selected();
    const card=(label,title,game,callback)=>{
      const b=document.createElement('button'), caption=document.createElement('small'), name=document.createElement('b'), img=new Image();
      b.type='button'; caption.textContent=label;name.textContent=title;img.alt='';
      api.art(img,game.n,false);b.append(img,caption,name);b.onclick=callback;return b;
    };
    cards.replaceChildren();
    if(game){
      cards.append(card('Portail du jeu',game.n,game,()=>enter('portal',game)));
      const trophies=api.info(game).trophies;
      cards.append(card('Trophées',trophies?.ok&&trophies.synced?trophies.unlocked+' / '+trophies.total:game.n,game,()=>enter('trophies',game)));
    }
    for(const recent of api.recent().filter(g=>g.id!==game?.id).slice(0,4)){
      cards.append(card('Joué récemment',recent.n,recent,()=>enter('portal',recent)));
    }
    centerTransition(true);
    (cards.firstElementChild || center.querySelector('nav button')).focus({preventScroll:true});
  }
  const menuScrolls=new Map();
  function stopMenuScroll() {
    for(const motion of menuScrolls.values())cancelAnimationFrame(motion.frame);
    menuScrolls.clear();
  }
  function scrollMenuTo(container,left,top,repeating) {
    const motion=menuScrolls.get(container);
    if(motion?.left===left && motion.top===top)return;
    if(motion)cancelAnimationFrame(motion.frame);
    menuScrolls.delete(container);
    if(reduce.matches){container.scrollTo({left,top,behavior:'instant'});return;}
    const x=container.scrollLeft,y=container.scrollTop,start=performance.now(),duration=repeating?90:145;
    const next={left,top,frame:0};
    function frame(now){
      const t=Math.min(1,(now-start)/duration),eased=1-(1-t)**3;
      container.scrollTo({left:x+(left-x)*eased,top:y+(top-y)*eased,behavior:'instant'});
      if(t<1)next.frame=requestAnimationFrame(frame);
      else menuScrolls.delete(container);
    }
    menuScrolls.set(container,next);
    next.frame=requestAnimationFrame(frame);
  }
  function menuOffset(start,end,edge,size,current,limit) {
    if(end-start>size){
      const shift=start>=edge || end<edge+size?start-edge:0;
      return Math.max(0,Math.min(limit,Math.round(current+shift)));
    }
    const margin=end-start+8<=size?4:0;
    const shift=start<edge+margin?start-edge-margin:
      end>edge+size-margin?end-edge-size+margin:0;
    return Math.max(0,Math.min(limit,Math.round(current+shift)));
  }
  function focusMenuItem(target,repeating) {
    const previous=document.activeElement;
    if(target.matches('.bs-system-row, #bs-options button, .tc-game, .tc-achievement, .tc-controls button') && previous.parentElement===target.parentElement){
      const before=previous.getBoundingClientRect(),after=target.getBoundingClientRect();
      const dx=before.left-after.left,dy=before.top-after.top;
      const horizontal=Math.abs(dx)>Math.abs(dy);
      target.style.setProperty('--rim-x',(horizontal?Math.sign(dx)*3:0)+'px');
      target.style.setProperty('--rim-y',(horizontal?0:Math.sign(dy)*3)+'px');
      target.style.setProperty('--rim-time',repeating?'85ms':'135ms');
    }
    target.focus({preventScroll:true});
    const rect=target.getBoundingClientRect();
    let dx=0,dy=0;
    for(let container=target.parentElement;container && dialog.contains(container);container=container.parentElement){
      const maxX=container.scrollWidth-container.clientWidth,maxY=container.scrollHeight-container.clientHeight;
      if(maxX<=0 && maxY<=0)continue;
      const style=getComputedStyle(container),bounds=container.getBoundingClientRect();
      const x=container.scrollLeft,y=container.scrollTop;
      const left=maxX>0 && /^(auto|scroll)$/.test(style.overflowX)?menuOffset(rect.left+dx,rect.right+dx,bounds.left+container.clientLeft,container.clientWidth,x,maxX):x;
      const top=maxY>0 && /^(auto|scroll)$/.test(style.overflowY)?menuOffset(rect.top+dy,rect.bottom+dy,bounds.top+container.clientTop,container.clientHeight,y,maxY):y;
      if(left!==x || top!==y || menuScrolls.has(container))scrollMenuTo(container,left,top,repeating);
      dx+=x-left;dy+=y-top;
    }
    sound.cue('move');
    return true;
  }
  function spatial(key,scope,repeating=false) {
    const active=document.activeElement, r=active.getBoundingClientRect();
    const horizontal=key==='left'||key==='right', sign=key==='left'||key==='up'?-1:1;
    const row=active.closest('.tc-game,.tc-achievement');
    if(row && !horizontal){
      const next=sign>0?row.nextElementSibling:row.previousElementSibling;
      if(next?.matches('.tc-game,.tc-achievement'))return focusMenuItem(next,repeating);
      if(sign>0)return false;
    }
    const cx=r.left+r.width/2,cy=r.top+r.height/2;
    const targets=[...scope.querySelectorAll('button:not(:disabled),input,article[tabindex]')].filter(b=>b!==active && !b.closest('[inert],[hidden]') && b.getClientRects().length);
    let best,score=Infinity;
    for(const b of targets){
      if(!horizontal && (b.closest('.tc-achievement button') || (row && b.closest('.tc-list'))))continue;
      const t=b.getBoundingClientRect(), dx=t.left+t.width/2-cx,dy=t.top+t.height/2-cy;
      const forward=(horizontal?dx:dy)*sign,side=Math.abs(horizontal?dy:dx);
      if(forward<2 || side>forward*2)continue;
      const cost=forward+side*3;
      if(cost<score){best=b;score=cost;}
    }
    return best?focusMenuItem(best,repeating):false;
  }
  function move(key,repeating=false) {
    if (!dialog.open || document.querySelector('#op-game-layer[open]')) return false;
    const current = document.activeElement;
    if(!sortChoices.hidden){
      if(key==='accept')current.click();
      else if(key==='back'){toggleSort(false,true);sound.cue('back');}
      else if(key==='up'||key==='down'){
        const next=key==='up'?current.previousElementSibling:current.nextElementSibling;
        if(next && sortChoices.contains(next))focusMenuItem(next,repeating);
      }else if(key==='options'){toggleSort(false,true);showCenter();}
      return true;
    }
    if(['boot','signin'].includes(view)){if(key==='accept'||key==='options')current.click();else if(key==='back')goBack();else if(key==='left'||key==='right')spatial(key,system);return true;}
    const trophyDialog=dialog.querySelector('.tc-inspect[open]');
    if(trophyDialog){
      if(key==='back'||key==='accept')trophyDialog.querySelector('button').click();
      return true;
    }
    if(key==='options'){if(!options.hidden&&!options.inert)closeOptions(true);showCenter();return true;}
    if(key==='back' && centerOpen){hideCenter();sound.cue('dismiss');return true;}
    if(centerOpen){if(key==='accept')current.click();else if(['up','down','left','right'].includes(key))spatial(key,center,repeating);return true;}
    if(!options.hidden && !options.inert){if(key==='back')closeOptions(true);else if(key==='accept')current.click();else if(['up','down'].includes(key))spatial(key,options,repeating);return true;}
    if(watchingWelcome && current===get('bs-welcome-edit') && (key==='up'||key==='back'||key==='down')){(key==='down'?[...welcome.querySelectorAll('button:not(:disabled)')].find(b=>b.getClientRects().length)||welcomeTile:welcomeTile).focus();return true;}
    if(watchingWelcome && welcome.contains(current) && (key==='back'||(key==='up'&&!spatial('up',welcome,repeating)))){welcomeTile.focus();sound.cue(key==='back'?'back':'move');return true;}
    if(watchingWelcome && welcome.contains(current) && key==='up')return true;
    if(watchingWelcome && welcome.contains(current) && ['left','right','down'].includes(key)){spatial(key,welcome,repeating);return true;}
    if(current===storeTile && key==='down'){enter('store');return true;}
    if(view==='home' && !libraryPreview.hidden){
      if(current.matches('.bs-collection') && key==='down'){focusMenuItem(previewOpen,false);return true;}
      if(current===previewOpen && (key==='back'||key==='up')){strip.lastElementChild.focus({preventScroll:true});sound.cue(key==='back'?'back':'move');return true;}
      if(current===previewOpen && ['left','right','down'].includes(key))return true;
    }
    if(watchingWelcome && current===welcomeTile && key==='down'){welcomeTile.onclick();return true;}
    if(key==='back'){goBack();return true;}
    if(key==='search'){if(view!=='search')enter('search');system.querySelector('input')?.focus();return true;}
    if(key==='nextTab'||key==='previousTab'){
      if(view==='store'){
        const tabs=[...storeTabs.children],i=tabs.findIndex(t=>t.dataset.scope===storeScope);
        const target=tabs[Math.max(0,Math.min(tabs.length-1,i+(key==='nextTab'?1:-1)))];
        target.click();target.focus();return true;
      }
      if(view==='library'){
        const active=filters.querySelector('[aria-pressed=true]');
        const tab=key==='nextTab'?active?.nextElementSibling:active?.previousElementSibling;
        if(tab){tab.focus({preventScroll:true});tab.click();(grid.firstElementChild||tab).focus({preventScroll:true});}
        return true;
      }
      if(view==='home' && strip.contains(current))key=key==='nextTab'?'right':'left';else return true;
    }
    if(!page.hidden && current.type==='range' && ['left','right'].includes(key)){
      key==='right'?current.stepUp():current.stepDown();current.dispatchEvent(new Event('input'));return true;
    }
    if(view!=='home' && ['up','down','left','right'].includes(key)){spatial(key,dialog,repeating);return true;}
    if(view==='home' && homeCards.inert && key==='down' && current.closest('.bs-actions') && selected()){enter('portal',selected());return true;}
    if(view==='home' && !homeCards.inert && !homeCards.hidden && homeCards.getClientRects().length){
      const onCard=homeCards.contains(current);
      const target=onCard && key==='up'?firstAction():
        onCard && key==='left'?homeCards.firstElementChild:
        onCard && key==='right'?homeCards.lastElementChild:
        key==='down' && current.closest('.bs-actions')?homeCards.firstElementChild:null;
      if(target){if(target!==current){target.focus({preventScroll:true});sound.cue('move');}return true;}
      if(onCard && key==='down')return true;
    }
    if (key === 'accept') current?.click();
    else if (key === 'up' || key === 'down') {
      const next=key==='up' ? (strip.contains(current)?get('bs-games'):tile()||exit)
        : (current.closest('.bs-top')?tile()||exit:firstAction());
      if(next!==current){next.focus();sound.cue('move');}
    }
    else if (key === 'left' || key === 'right') {
      if (strip.contains(current)) {
        const next = key === 'right' ? current.nextElementSibling : current.previousElementSibling;
        if (next) {
          stepDuration=repeating?82:190;
          next.focus({preventScroll:true});
          stepDuration=190;sound.cue('move');
        } else sound.cue('edge');
      } else if (current === play && key === 'right') {detail.focus();sound.cue('move');}
      else if (current === detail && key === 'left') {firstAction().focus();sound.cue('move');}
      else if(current.closest('.bs-top'))spatial(key,current.closest('.bs-top'));
    }
    return true;
  }
  opener.onclick = open; exit.onclick = close;
  get('bs-games').onclick=()=>{history.length=0;openView('home');welcomeTile.focus();};get('bs-media').onclick=()=>{if(view!=='mediaHub')enter('mediaHub');};
  get('bs-settings').onclick=()=>enter('settings');get('bs-profile').onclick=()=>enter('profile');
  get('bs-controls').onclick=showCenter;get('bs-search').onclick=()=>move('search');
  query.oninput=renderGrid;
  filters.onclick=e=>{
    const tab=e.target.closest('[data-library-scope]');
    if(!tab||tab.dataset.libraryScope===libraryScope)return;
    libraryScope=tab.dataset.libraryScope;stopMenuScroll();renderGrid();library.scrollTop=0;
  };
  center.onclick=e=>{if(e.target===center){hideCenter();return;}const cmd=e.target.closest('[data-bs-command]')?.dataset.bsCommand;if(cmd==='exit')close();else if(cmd==='home'){enter('home');welcomeTile.focus();}else if(cmd)enter(cmd);};
  for(const button of infoPanel.querySelectorAll('[data-bs-page]'))button.onclick=()=>enter(button.dataset.bsPage);
  get('bs-page-back').onclick=goBack;get('bs-hub-back').onclick=goBack;
  let launchFade;
  function endLaunchFade(){clearTimeout(launchFade);dialog.classList.remove('bs-launching');}
  window.addEventListener('blur',endLaunchFade);
  play.onclick = () => {
    if(!selected())return;
    endLaunchFade();dialog.classList.add('bs-launching');
    launchFade=setTimeout(endLaunchFade,1100);
    const game=selected(),hadFocus=document.activeElement===play;
    sound.launch();Promise.resolve(api.launch(game,play)).finally(()=>{
      if(hadFocus && dialog.open && view==='portal' && selectedId===game.id &&
        (document.activeElement===document.body || document.activeElement===dialog))play.focus({preventScroll:true});
    });
  };
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(b?.closest('.tc-inspect')){sound.cue('back');return;}
    if(b && b!==get('bs-controls') && !b.matches('#bs-page-back,#bs-hub-back,#bs-store-back,.bs-system-back') && !b.closest('.bs-volume'))sound.cue(b===play?'launch':'accept');
  },true);
  detail.onclick = () => {
    if(!options.hidden && !options.inert){closeOptions(true);return;}
    setOptions(true,true);options.firstElementChild.focus({preventScroll:true});
  };
  get('bs-show-detail').onclick=openDetail;
  for(const [id,action] of [['bs-game-music','choose'],['bs-clear-music','remove']]){
    const b=get(id);b.hidden=!window.tracker?.gameAmbience;
    b.onclick=async()=>{
      const game=selected();if(!game)return;
      closeOptions(true);
      try{
        const ok=await window.tracker.gameAmbience(String(game.id),action);
        if(ok && dialog.open && selected()?.id===game.id && ['home','portal'].includes(view)){
          sound.game(game,true);
          feedback.textContent=action==='choose'?'Musique associée au jeu.':'Ambiance par défaut restaurée.';
        }
      }catch{feedback.textContent='Import impossible. Choisis un extrait audio de moins de 12 Mo.';}
    };
  }
  get('bs-favorite').onclick=()=>{if(selected())api.favorite(selected().id);closeOptions(true);updateSelection();};
  dialog.addEventListener('focusin', e=>{if(!options.contains(e.target) && e.target!==detail)closeOptions();});
  dialog.addEventListener('wheel',stopMenuScroll,{passive:true,capture:true});
  dialog.addEventListener('pointerdown',stopMenuScroll,true);
  dialog.addEventListener('keydown', e => {
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)move('back');return;}
    if(e.key==='F1'||(e.key==='Home' && !e.target.matches('input,textarea'))){e.preventDefault();e.stopPropagation();if(!e.repeat)move('options');return;}
    if(e.target.type==='range' && ['ArrowLeft','ArrowRight'].includes(e.key))return;
    if(e.target.type==='search' && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const direction = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[e.key];
    if (direction && move(direction,e.repeat)) { e.preventDefault(); e.stopPropagation(); }
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); move('back'); });
  window.tracker?.onBigScreenExit?.(close);
  document.addEventListener('fullscreenchange', () => {
    if (ownsWebFullscreen && !document.fullscreenElement) close();
  });
  return {open, close, refresh, move, active:() => dialog.open,
    report(game,text,retry){if(dialog.open && selectedId===game.id){feedback.textContent=text;if(view==='portal')play.textContent=retry?'Réessayer':'Jouer';if(retry){endLaunchFade();sound.start();}}}};
};
