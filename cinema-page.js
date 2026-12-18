import {episodeState,seenLookup} from './cinema-progress.js';
(() => {
  const paths={
    back:'M20 12H4M11 5l-7 7 7 7', right:'M9 5l7 7-7 7', left:'M15 5l-7 7 7 7',
    play:'M6 4v16l13-8z', close:'M5 5l14 14M19 5 5 19', screen:'M3 4h18v13H3zM8 21h8M12 17v4',
    arrow:'M5 19 19 5M6 5h13v13', edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',
    profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
    tick:'M5 12l5 5L20 6', plus:'M4 12h16M12 4v16'
  };
  const make=(tag,cls,label)=>{
    const node=document.createElement(tag);
    if(cls)node.className='cp-'+cls;
    if(label!=null)node.textContent=label;
    return node;
  };
  function icon(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]);
    if(name==='play')p.setAttribute('fill','currentColor');
    svg.append(p);return svg;
  }
  function button(label,cls,shape,click,compact=false){
    const b=make('button',cls);b.type='button';b.onclick=click;
    if(shape)b.append(icon(shape));
    if(compact){b.title=label;b.setAttribute('aria-label',label)}else b.append(label);
    return b;
  }
  function link(label,url){
    const a=make('a','external',label);
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.append(icon('arrow'));return a;
  }
  const path=(src,size='w342')=>src?'https://image.tmdb.org/t/p/'+size+src:'';
  function image(src,alt='',priority=false){
    const img=make('img');img.alt=alt;img.referrerPolicy='no-referrer';img.decoding='async';
    if(priority)img.fetchPriority='high';else img.loading='lazy';
    img.onload=()=>img.classList.add('ready');img.onerror=()=>img.remove();img.src=src;return img;
  }
  const states={watchlist:'À voir',watching:'En cours',watched:'Vu'};
  const methods={flatrate:'Abonnement',free:'Gratuit',ads:'Avec publicité',rent:'Location',buy:'Achat'};
  const day=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Date(value+'T12:00:00').toLocaleDateString('fr-FR',{dateStyle:'long'}):'';
  const duration=m=>m>=60?Math.floor(m/60)+' h'+(m%60?' '+String(m%60).padStart(2,'0'):''):m+' min';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const jump=node=>node.scrollIntoView({block:'start',behavior:reduce.matches?'instant':'smooth'});

  async function metadata(item,signal){
    const res=await fetch('/api/cinema/media',{method:'POST',headers:{'Content-Type':'application/json'},signal,
      body:JSON.stringify({id:Number(item.tmdbId)||null,type:item.type,title:item.title,year:item.year})});
    const result=await res.json();
    if(!res.ok)throw Error(result.error||'offline');
    return result;
  }

  async function seasonRequestApi(data,signal){
    const res=await fetch('/api/cinema/season',{method:'POST',signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const result=await res.json();
    if(!res.ok&&!result.error)throw Error('offline');
    return result;
  }

  window.createCinemaPage=({root,lookup,edit,settings,load=metadata,seasonApi=seasonRequestApi,onEpisode})=>{
    const page=make('article','page');
    page.id='cinema-page';page.hidden=true;page.setAttribute('aria-labelledby','cp-title');
    root.append(page);
    let id,opener,fromDate,savedTop,controller,identity,details,issue,returnTo,frame,sceneKey;
    const isOpen=()=>!page.hidden;
    const focus=e=>e?.focus({preventScroll:true});
    const nav=make('div','nav'),hero=make('div','hero'),bg=make('div','bg'),copy=make('div','copy');
    const back=button('Retour','back','back',()=>close());
    const body=make('div','body'),about=make('section','about'),personal=make('section','personal');
    const cast=make('section','cast'),where=make('section','where'),video=make('section','video');
    const notice=make('div','notice'),intro=make('div','intro');
    const heading=make('h1','title');heading.id='cp-title';
    const facts=make('div','facts'),actions=make('div','actions'),kind=make('span','kind');
    const sectionButton=(label,target)=>button(label,'jump',null,()=>{jump(target);focus(target)});
    const guide=make('section','episodes');
    const episodeLink=sectionButton('Épisodes',guide);
    guide.tabIndex=-1;guide.hidden=episodeLink.hidden=true;
    let activeSeason,seasonRequest,episodeRows=[],seasonTabs=[],counter,feedback,episodeList,summary;
    let saves=Promise.resolve();
    const pending=new Set();
    function resetGuide(){
      seasonRequest?.abort();
      guide.replaceChildren();guide.hidden=episodeLink.hidden=true;
      episodeRows=[];seasonTabs=[];activeSeason=null;
    }
    function syncMarks(){
      if(!activeSeason||!details)return;
      const x=lookup(id),state=episodeState(x,details),has=seenLookup(x,state);
      for(const {season,b,count} of seasonTabs){
        const selected=season===activeSeason;
        b.setAttribute('aria-pressed',String(selected));
        let n=0;
        for(let i=1;i<=season.count;i++)if(has(season.number,i))n++;
        count.textContent=season.count?n+' / '+season.count+(n===season.count?' · Vue':''):'À venir';
      }
      let total=0;
      for(const {row,b,ep,key} of episodeRows){
        const seen=has(activeSeason.number,ep.number);
        if(seen)total++;
        row.classList.toggle('seen',seen);
        b.setAttribute('aria-pressed',String(seen));
        b.setAttribute('aria-busy',String(pending.has(key)));
        b.title=seen?'Marquer comme non vu':'Marquer comme vu';
        b.setAttribute('aria-label','Épisode '+ep.number+' · '+(ep.title||'')+' · Vu');
        b.lastChild.textContent=seen?'Vu':'À voir';
      }
      counter.textContent=episodeRows.length?total+' épisode'+(total>1?'s':'')+' vu'+(total>1?'s':'')+' sur '+episodeRows.length:'';
    }
    function toggleEpisode(key,ep,b){
      if(pending.has(key))return;
      const seriesId=id,season=activeSeason.number,tvId=details.id;
      const seen=b.getAttribute('aria-pressed')!=='true';
      const target=feedback;
      target.textContent='';pending.add(key);syncMarks();
      // Keep writes ordered even if the viewer changes season or closes the page.
      saves=saves.then(async()=>{
        try{
          const x=lookup(seriesId);
          if(!x)return;
          const result=await seasonApi({id:seriesId,tvId,season,episode:ep.number,seen,revision:x.progressUpdatedAt||0});
          if(result.item)onEpisode(result.item);
          if(result.error)throw Error(result.error);
        }catch(error){
          target.textContent=error.message==='changed'?'Ton suivi a changé. Vérifie la case avant de réessayer.':'Impossible d’enregistrer l’épisode '+ep.number+'. Réessaie.';
        }finally{pending.delete(key);syncMarks()}
      });
    }
    function episodeCard(ep){
      const key=JSON.stringify([id,activeSeason.number,ep.number]);
      const row=make('article','episode'),still=make('div','shot'),text=make('div','ep-text');
      still.append(make('span','',String(ep.number).padStart(2,'0')));
      if(ep.picture)still.append(image(path(ep.picture,'w500')));
      const label=make('div','ep-meta');
      label.append(make('strong','','Épisode '+ep.number));
      if(ep.date)label.append(make('span','',day(ep.date)));
      if(ep.runtime)label.append(make('span','',duration(ep.runtime)));
      text.append(label);
      if(ep.title&&ep.title!=='Épisode '+ep.number)text.append(make('h3','ep-title',ep.title));
      const story=make('p','ep-story',ep.overview||'Résumé indisponible.');
      if(ep.english)story.lang='en';
      text.append(story);
      const b=button('À voir','seen','tick',()=>toggleEpisode(key,ep,b));
      row.append(still,text,b);
      episodeRows.push({ep,b,row,key});
      return row;
    }
    async function selectSeason(season){
      seasonRequest?.abort();
      seasonRequest=new AbortController();
      const {signal}=seasonRequest;
      activeSeason=season;episodeRows=[];
      summary.textContent=season.overview;
      summary.hidden=!season.overview;
      episodeList.replaceChildren(make('p','quiet','Chargement des épisodes…'));
      episodeList.setAttribute('aria-busy','true');syncMarks();
      try{
        const data=await seasonApi({id,tvId:details.id,season:season.number},signal);
        if(signal.aborted)return;
        if(data.error||!Array.isArray(data.episodes))throw Error('offline');
        episodeList.replaceChildren(...data.episodes.map(episodeCard));
        if(!episodeRows.length)episodeList.append(make('p','quiet','Aucun épisode annoncé pour cette saison.'));
        syncMarks();
      }catch{
        if(signal.aborted)return;
        const line=make('div','notice','Impossible de charger cette saison.');
        line.append(button('Réessayer','edit',null,()=>selectSeason(season)));
        episodeList.replaceChildren(line);
      }finally{if(!signal.aborted)episodeList.setAttribute('aria-busy','false')}
    }
    function buildGuide(x,info){
      resetGuide();
      if(x.type!=='series'||!info?.seasonList?.length)return;
      guide.hidden=episodeLink.hidden=false;
      const head=make('div','line'),track=make('div','seasons');
      counter=make('span','ep-count');counter.setAttribute('aria-live','polite');
      summary=make('p','season-story');episodeList=make('div','ep-list');
      feedback=make('p','ep-error');feedback.setAttribute('role','alert');
      const scroll=by=>track.scrollBy({left:track.clientWidth*.8*by,behavior:reduce.matches?'instant':'smooth'});
      const prev=button('Saisons précédentes','round','left',()=>scroll(-1),true);
      const next=button('Saisons suivantes','round','right',()=>scroll(1),true);
      head.append(make('h2','','Saisons et épisodes'),counter,prev,next);
      const arrows=()=>{
        prev.hidden=next.hidden=track.scrollWidth<=track.clientWidth+1;
        prev.disabled=track.scrollLeft<2;
        next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
      };
      track.onscroll=arrows;
      const observer=new ResizeObserver(()=>{
        const selected=track.querySelector('[aria-pressed=true]');
        if(selected)track.scrollLeft=Math.max(0,selected.offsetLeft-(track.clientWidth-selected.offsetWidth)/2);
        arrows();
      });observer.observe(track);
      controller.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
      const current=info.seasonList.find(s=>s.number===x.season);
      const following=current&&(!x.episode||x.episode===current.count)&&info.seasonList.find(s=>s.number===x.season+1);
      const start=following||current||info.seasonList[0];
      for(const season of info.seasonList){
        const title=season.number?'Saison '+season.number:'Hors-série';
        const b=button('','season',null,()=>{
          if(activeSeason!==season)selectSeason(season);
          b.scrollIntoView({block:'nearest',inline:'nearest',behavior:reduce.matches?'instant':'smooth'});
        });
        b.dataset.season=season.number;b.title=season.name||title;
        const art=make('div','season-art'),txt=make('div'),count=make('span');
        if(season.poster)art.append(image(path(season.poster,'w92')));
        else art.append(icon('screen'));
        txt.append(make('strong','',title),count);b.replaceChildren(art,txt);
        seasonTabs.push({b,count,season});track.append(b);
      }
      guide.append(head,track,summary,feedback,episodeList);
      const first=seasonTabs.find(t=>t.season===start).b;
      track.scrollLeft=Math.max(0,first.offsetLeft-(track.clientWidth-first.offsetWidth)/2);
      selectSeason(start);
    }
    nav.append(back,sectionButton('Mon suivi',personal),episodeLink,sectionButton('Casting',cast),sectionButton('Où regarder',where));
    for(const node of [personal,cast,where,video])node.tabIndex=-1;
    copy.append(kind,heading,facts,actions);hero.append(bg,copy);
    intro.append(about,personal);notice.setAttribute('role','status');
    body.append(intro,notice,guide,cast,where,video,make('p','source','Données et images TMDB · This product uses the TMDB API but is not endorsed or certified by TMDB.'));
    page.append(nav,hero,body);
    function stopVideo(){
      if(!frame)return;
      frame.remove();frame=null;video.hidden=true;
      if(returnTo?.isConnected){returnTo.scrollIntoView({block:'center'});focus(returnTo)}
    }
    function close(){
      if(!isOpen())return;
      if(frame){stopVideo();return}
      controller?.abort();resetGuide();identity=null;details=null;page.hidden=true;rendered=null;
      bg.replaceChildren();cast.replaceChildren();where.replaceChildren();video.replaceChildren();returnTo=null;
      root.classList.remove('cp-open');
      root.scrollTop=savedTop;
      focus(opener?.isConnected?opener:[...root.querySelectorAll('[data-film-id]')].find(x=>x.dataset.filmId===String(id))||root.querySelector('nav [aria-pressed=true]'));
    }
    function leave(){if(frame)stopVideo();close()}
    function handleBack(){
      if(!isOpen()||!root.classList.contains('on')||document.querySelector('dialog:modal')||document.querySelector('#settings-drawer:not([hidden])'))return false;
      close();return true;
    }
    window.addEventListener('keydown',e=>{
      if((e.key==='Escape'||(e.key==='ArrowLeft'&&e.altKey))&&handleBack()){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    window.addEventListener('auxclick',e=>{if(e.button===3&&handleBack())e.preventDefault()},true);
    window.tracker?.play?.onBack?.(handleBack);
    root.addEventListener('scroll',()=>{if(isOpen())nav.classList.toggle('scrolled',root.scrollTop>40)},{passive:true});
    function play(clip,trigger){
      if(!/^[a-zA-Z0-9_-]{11}$/.test(clip.key))return;
      const external='https://www.youtube.com/watch?v='+clip.key;
      if(location.protocol==='file:'){window.open(external,'_blank','noopener,noreferrer');return}
      if(frame){jump(video);return}
      returnTo=trigger;
      const head=make('div','line');
      head.append(make('h2','',clip.teaser?'Teaser':'Bande-annonce'),link('Ouvrir sur YouTube',external),button('Fermer la vidéo','round','close',stopVideo,true));
      frame=make('iframe');frame.title='Bande-annonce de '+heading.textContent;
      frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.src='https://www.youtube-nocookie.com/embed/'+clip.key+'?autoplay=1&rel=0&hl=fr';
      video.replaceChildren(head,frame);video.hidden=false;jump(video);focus(head.lastChild);
    }
    function background(x){
      const cover=x.poster||path(details?.poster,'w500');
      const photo=path(details?.backdrop,'w1280');
      const key=[cover,photo].join('|');
      if(sceneKey===key)return;
      sceneKey=key;
      const old=bg.lastElementChild;
      const scene=make('div','scene');
      if(cover){
        const poster=image(cover,'',true);poster.className='cp-fallback';scene.append(poster);
        const haze=image(cover,'',true);haze.className='cp-haze';scene.prepend(haze);
      }
      if(photo){
        const still=image(photo,'',true);
        still.className='cp-still';
        still.onerror=()=>{
          if(still.src.includes('/w1280/'))still.src=photo.replace('/w1280/','/original/');
          else still.remove()
        };
        scene.append(still);
      }
      bg.replaceChildren(...(old?[old]:[]),scene);
      if(old)setTimeout(()=>old.remove(),650);
    }
    function people(rows){
      cast.replaceChildren();
      const head=make('div','line'),track=make('div','track');
      head.append(make('h2','','Casting'));cast.append(head,track);
      if(!rows.length){track.append(make('p','quiet','Distribution non renseignée.'));return}
      for(const actor of rows){
        const fig=make('figure','actor'),photo=make('div','portrait');
        photo.append(icon('profile'));if(actor.picture)photo.append(image(path(actor.picture,'w185')));
        fig.append(photo,make('strong','',actor.name),make('span','',actor.role));
        track.append(fig);
      }
      const move=dir=>track.scrollBy({left:track.clientWidth*dir,behavior:reduce.matches?'instant':'smooth'});
      const prev=button('Acteurs précédents','round','left',()=>move(-1),true);
      const next=button('Acteurs suivants','round','right',()=>move(1),true);
      head.append(prev,next);
      function arrows(){
        const max=track.scrollWidth-track.clientWidth;
        prev.hidden=next.hidden=max<2;prev.disabled=track.scrollLeft<2;next.disabled=track.scrollLeft>=max-2;
      }
      track.onscroll=arrows;
      requestAnimationFrame(arrows);
    }
    const observer=new ResizeObserver(()=>cast.querySelector('.cp-track')?.onscroll?.());
    observer.observe(cast);
    function platforms(data){
      where.replaceChildren();
      const head=make('div','line');head.append(make('h2','','Où regarder en France'));
      head.append(link('Voir les offres',data.watch));where.append(head);
      const offers=make('div','offers');
      for(const [key,label] of Object.entries(methods)){
        const list=data.providers[key];
        if(!list?.length)continue;
        const row=make('div','method');
        row.append(make('h3','',label));
        for(const provider of list){
          const el=make('span','provider');
          if(provider.logo)el.append(image(path(provider.logo,'w92')));
          el.append(provider.name);row.append(el);
        }
        offers.append(row);
      }
      where.append(offers.childElementCount?offers:make('p','quiet','Aucune offre répertoriée en France pour ce titre.'));
      where.append(make('p','quiet','Disponibilités fournies par JustWatch via TMDB.'+(data.kind==='tv'?' Les saisons disponibles peuvent varier.':'')));
    }
    function personalInfo(x){
      const top=make('div','line');top.append(make('h2','','Mon suivi'),button('Modifier','edit','edit',()=>edit(lookup(id))));
      const dl=make('dl');
      const add=(name,value)=>{dl.append(make('dt','',name),make('dd','',value))};
      add('Statut',states[x.status]||'Non renseigné');
      if(x.type==='series'&&details?.seasonList?.length){
        const state=episodeState(x,details),has=seenLookup(x,state);
        let watchedCount=0,count=0;
        for(const [s,n] of Object.entries(state.lengths)){
          count+=n;
          for(let e=1;e<=n;e++)if(has(+s,e))watchedCount++;
        }
        if(count)add('Épisodes vus',watchedCount+' / '+count);
      }
      if(x.type==='series'&&x.status==='watching'&&x.season)add('Vu jusqu’à','Saison '+x.season+(x.episode?' · Épisode '+x.episode:''));
      add('Ma note',x.rating>0?Number(x.rating).toLocaleString('fr-FR')+' / 5':'Non noté');
      const watched=day(fromDate||x.watchedAt||x.watchedDates?.at(-1));
      if(watched)add(fromDate?'Dans le journal':'Dernier visionnage',watched);
      personal.replaceChildren(top,dl);
    }
    let rendered;
    function render(x){
      background(x);
      const info=details||{},series=x.type==='series';
      const yr=x.year||info.date?.slice(0,4);
      kind.textContent=[series?'Série':'Film',yr].filter(Boolean).join('   ·   ');
      heading.textContent=x.title;heading.classList.toggle('long',x.title.length>28);
      const runtime=x.runtime||info.runtime;
      const genre=x.genres?.length?x.genres:info.genres||[];
      const format=series&&info.seasons?info.seasons+' saison'+(info.seasons>1?'s':''):runtime?duration(runtime):'';
      facts.replaceChildren(...[format,...genre.slice(0,3)].filter(Boolean).map(val=>make('span','',val)));
      personalInfo(x);
      about.replaceChildren(make('h2','','À propos'));
      if(x.overview||info.overview)about.append(make('p','story',x.overview||info.overview));
      const factsList=make('div','credits');
      function fact(k,v){if(v){const line=make('p');line.append(make('span','',k),v);factsList.append(line)}}
      fact(series?'Création':'Réalisation',info.makers?.join(', '));
      fact(series?'Première diffusion':'Sortie',day(x.releaseDate||info.date));
      const original=x.originalTitle||info.original;
      if(original&&original.toLowerCase()!==x.title.toLowerCase())fact('Titre original',original);
      if(!factsList.childElementCount&&!about.querySelector('p'))fact('Titre',x.title);
      about.append(factsList);
      notice.replaceChildren();
      notice.hidden=!!details;
      if(issue){
        const match=issue==='match',setup=issue==='configuration',preview=issue==='preview';
        const message=preview?'Aperçu local limité à une sélection de titres.':match?'Aucune correspondance certaine. Sélectionne la fiche officielle dans l’éditeur.':
          setup?'Configure TMDB dans les réglages pour les épisodes, le casting, les offres et les bandes-annonces.':'Impossible de charger les informations en ligne.';
        notice.append(make('p','',message));
        if(!preview)notice.append(button(match?'Choisir la fiche':setup?'Réglages':'Réessayer','edit',null,()=>match?edit(x):setup?settings?.():refresh(true)));
      }else if(!details)notice.textContent='Recherche du casting, des vidéos et des offres…';
      actions.replaceChildren();
      if(info.trailer){
        const b=button(info.trailer.teaser?'Teaser':'Bande-annonce','play','play',()=>play(info.trailer,b));
        if(info.trailer.language)b.title=(info.trailer.teaser?'Teaser':'Bande-annonce')+' · '+info.trailer.language.toUpperCase();
        actions.append(b);
      }
      if(series&&info.seasonList?.length)actions.append(button('Épisodes','glass',null,()=>{jump(guide);focus(guide)}));
      if(details)actions.append(button('Où regarder',info.trailer?'glass':'play','screen',()=>{jump(where);focus(where)}));
      actions.append(button('Mon suivi','glass','edit',()=>{jump(personal);focus(personal)}));
      if(details&&!info.trailer)actions.append(make('span','unavailable','Aucune bande-annonce disponible'));
      cast.hidden=where.hidden=!details;
      nav.children[4].hidden=nav.children[3].hidden=!details;
      if(rendered!==details)buildGuide(x,details);
      else syncMarks();
      if(details&&rendered!==details){people(info.cast);platforms(info)}
      rendered=details;
    }
    async function refresh(force=false){
      if(!isOpen())return;
      const x=lookup(id);if(!x){leave();return}
      const key=JSON.stringify([x.id,x.type,x.title,x.year,x.tmdbId]);
      if(!force&&key===identity){render(x);return}
      controller?.abort();controller=new AbortController();
      const {signal}=controller;
      if(frame)stopVideo();
      identity=key;details=null;issue=null;render(x);
      try{
        const data=await load(x,signal);
        if(signal.aborted)return;
        details=data;
      }catch(error){if(signal.aborted)return;issue=error.message||'offline'}
      if(isOpen()&&lookup(id))render(lookup(id));
    }
    function open(item,trigger,date){
      if(!item)return;
      if(isOpen())leave();
      savedTop=root.scrollTop;opener=trigger||document.activeElement;fromDate=date;id=item.id;
      page.hidden=false;video.hidden=true;sceneKey=null;
      root.classList.add('cp-open');root.scrollTop=0;nav.classList.remove('scrolled');
      refresh();focus(back);
    }
    return {page,isOpen,close,leave,open,refresh};
  };
})();
