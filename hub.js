import {design} from './home-design.js';
import {createStyle,showEditor} from './home-studio.js';
import {periodActivity} from './desktop-studio.mjs';
import {norm,day,key,library,activity,summary,activityReport,activityBuckets,suggestions,updatePrices} from './hub-data.js';
const $=(tag,cls,label)=>{
  const e=document.createElement(tag);if(cls)e.className='oh-'+cls;if(label!=null)e.textContent=label;return e;
};
const glyph={
  arrow:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',
  search:'M18 10A7 7 0 1 1 4 10a7 7 0 0 1 14 0m-2 5 5 6',
  save:'M5 4Q5 3 6 3H18Q19 3 19 4V21L12 16 5 21Z',
  tick:'M4 12L9 17 20 6',plus:'M4 12H20M12 4V20',
  settings:'M3 7h6m4 0h8M3 17h10m4 0h4M9 4v6m8 4v6',
  cloud:'M6 18a4 4 0 0 1-1-8 7 7 0 0 1 14-1 5 5 0 0 1-1 9M12 21V11m-4 4 4-4 4 4',
  cup:'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 6 5 6m9-6h4q0 6-5 6m-4 3v6m-4 1h8',
  play:'M7 4v16l13-8Z',close:'M5 5l14 14m0-14L5 19',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  menu:'M4 5h16M4 12h16M4 19h16'
};
function icon(name){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  p.setAttribute('d',glyph[name]);svg.append(p);return svg;
}
function btn(label,fn,cls='btn',shape,only=false){
  const b=$('button',cls);b.type='button';b.onclick=fn;
  if(shape)b.append(icon(shape));
  if(only){b.title=label;b.setAttribute('aria-label',label)}else b.append(label);
  return b;
}
const img=(src,lazy=true)=>{
  const i=$('img');i.alt='';i.decoding='async';i.referrerPolicy='no-referrer';
  if(lazy)i.loading='lazy';i.onload=()=>i.classList.add('loaded');i.onerror=()=>i.remove();
  if(/^(https:\/\/|\/[^/]|data:image\/)/i.test(src||''))i.src=src;return i;
};
const pretty=(n,unit)=>n+' '+unit+(n>1?(unit==='jeu'?'x':unit==='prix'?'':'s'):'');
const duration=ms=>{if(ms>0&&ms<60000)return '< 1 min';const n=Math.round(ms/60000);return n<60?n+' min':Math.floor(n/60)+' h '+String(n%60).padStart(2,'0')};
const date=(t,long=false)=>new Date(t).toLocaleDateString('fr-FR',{day:'numeric',month:long?'long':'short',year:'numeric'});
const price=p=>Number.isInteger(p)?(p/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'}):'';
const type={game:'Jeu',film:'Film',series:'Série',trophy:'Trophée'};
const link=x=>x.kind==='game'?'https://store.steampowered.com/app/'+Number(x.id)+'/':'https://www.themoviedb.org/'+(x.kind==='series'?'tv':'movie')+'/'+Number(x.id);
const json=async(url,input,method='POST')=>{
  const r=await fetch(url,input?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{cache:'no-store'});
  if(!r.ok)throw Error('Indisponible');return r.json();
};
const feed=input=>json('/api/hub-feed',input);
const get=(url,fallback)=>json(url).catch(()=>fallback);
const dataUrl=async(file,width,ratio)=>{
  if(!file?.type.startsWith('image/')||file.size>20*1024*1024)throw Error('image');
  const bitmap=await createImageBitmap(file),c=$('canvas');c.width=width;c.height=Math.round(width/ratio);
  const k=Math.max(c.width/bitmap.width,c.height/bitmap.height),w=bitmap.width*k,h=bitmap.height*k;
  c.getContext('2d').drawImage(bitmap,(width-w)/2,(c.height-h)/2,w,h);bitmap.close();
  return c.toDataURL('image/webp',.86);
};
function group(title,control){
  const section=$('section','group'),h=$('div','head');h.append($('h2','',title));
  if(control)h.append(control);section.append(h);return section;
}
function notice(text){return $('p','quiet',text)}
function scrollButtons(track){
  const buttons=$('div','inline');
  for(const [label,step,arrow] of [['Précédent',-1,'back'],['Suivant',1,'arrow']]){
    buttons.append(btn(label,()=>track.scrollBy({left:track.clientWidth*.8*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}),'round',arrow,true));
  }
  const update=()=>{
    buttons.hidden=track.scrollWidth<=track.clientWidth+1;
    buttons.firstChild.disabled=track.scrollLeft<2;
    buttons.lastChild.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
  };
  track.onscroll=update;requestAnimationFrame(update);return buttons;
}

export async function mount({home,api,showScreen,settings,profile,direction}){
  const root=$('div','main'),header=$('header','header'),nav=$('nav','nav'),body=$('div','body'),toast=$('div','toast');
  const dialog=$('dialog','dialog'),legacy=home.querySelector('.orbit-home'),bar=$('div','tools');
  const goModern=btn('Nouvel accueil',()=>changeMode(false),'return','arrow');
  legacy.querySelector('.orbit-top').append(goModern);
  root.append(header,body,toast);document.body.append(dialog);
  const tracker=window.tracker;
  const tabs={home:'Accueil',library:'Bibliothèque',launcher:'Orbit Play',films:'Films & séries',discover:'Découvrir',memories:'Memories'};
  let view='home',state={},prefs={},uid,items=[],events=[],data,index={},scores=[],awards=[],won=0;
  let stamp=0,refreshTimer,search='',tab='Pour toi',period='month',offset=0,carousel='',saving=Promise.resolve(),scoreLoading,loading=false;
  let market={},news={},lookup=[],catalogTime=0,failed=[],pricesBusy=false;
  const wishes=()=>state.wishes||[];
  const byId=k=>items.find(x=>key(x)===k);
  const face=()=>prefs[uid+'-avatar'];
  function message(t){
    toast.textContent=t;toast.setAttribute('role','status');toast.classList.add('show');
    clearTimeout(message.t);message.t=setTimeout(()=>toast.classList.remove('show'),3700);
  }
  function push(kind,value){
    const k=uid+'-'+kind;
    saving=saving.catch(()=>{}).then(async()=>{
      await json('/api/desktop-preferences',{key:k,value},'PUT');
      prefs[k]=value;
      window.dispatchEvent(new CustomEvent('orbit:profile-art',{detail:{key:k,value}}));
    });
    return saving;
  }
  async function save(patch){
    const before=state,next={...state,...patch};state=next;
    try{await push('hub',JSON.stringify(next));return true}
    catch{if(state===next)state=before;message('Enregistrement impossible. Réessaie.');return false}
  }
  const classicHome=document.getElementById('theme-classic-home');
  function applyMode(classic){
    root.hidden=classic;
    home.classList.toggle('oh-enabled',!classic);
    classicHome.checked=classic;
    classicHome.disabled=false;
  }
  classicHome.onchange=()=>changeMode(classicHome.checked);
  async function changeMode(classic){
    if(classicHome.disabled)return;
    classicHome.disabled=true;
    const owner=uid;
    const saved=await save({classic});
    if(owner!==uid)return;
    applyMode(saved?classic:root.hidden);
    if(!saved)return;
    home.scrollTop=0;
    if(!classic){view='home';home.scrollTop=0;top();render();catalog();refreshPrices();loadScores()}else stopStage()
  }
  function avatar(){
    const a=$('span','avatar',(api.consoleProfile().name||'O')[0].toLocaleUpperCase('fr'));
    if(face())a.append(img(face(),false));return a;
  }
  function top(){
    const brand=btn('orbit',()=>go('home'),'brand');brand.prepend(img('/icon.svg',false));
    nav.replaceChildren();nav.setAttribute('aria-label','Espaces Orbit');
    for(const [k,name] of Object.entries(tabs)){
      const b=btn(name,()=>go(k),'tab');if(k===view)b.setAttribute('aria-current','page');
      if(['library','films','launcher'].includes(k))b.dataset.sectionId=k==='launcher'?'orbit-play':k;
      nav.append(b);
    }
    const p=btn('',()=>go('profile'),'account');p.setAttribute('aria-label','Mon profil');p.title='Mon profil';p.append(avatar());
    if(view==='profile')p.setAttribute('aria-current','page');
    bar.replaceChildren(btn('Rechercher',()=>tool(0),'tool','search',true),btn('Sauvegardes et synchronisation',()=>go('backup'),'tool','cloud',true),btn('Menu',menu,'tool','menu',true),p);
    if(view==='home'){
      const edit=btn('Personnaliser',()=>studio(),'tool','settings',true);
      edit.classList.add('oh-customize');bar.querySelector('[title="Menu"]').before(edit);
    }
    header.replaceChildren(brand,nav,bar);
  }
  function tool(i){const b=document.querySelectorAll('#activity-tools button')[i];if(b)b.click();else message('Chargement des outils…')}
  function modal(title){
    const h=$('div','head');h.append($('h2','',title),btn('Fermer',()=>dialog.close(),'round','close',true));
    dialog.replaceChildren(h);dialog.setAttribute('aria-label',title);
    if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
    return dialog;
  }
  function menu(){
    const d=modal('Menu');
    for(const [text,fn] of [['Personnaliser l’accueil',()=>studio()],['Mes thèmes',()=>studio(2)],['Mon profil',()=>go('profile')],['Mes envies',()=>{tab='Mes envies';go('discover')}],['Calendrier des séries',()=>tool(1)],['Journal',()=>tool(2)],['Statistiques',()=>tool(3)],['Sauvegardes et synchronisation',()=>go('backup')],['Réglages',settings],['Menu classique',()=>changeMode(true)]])
      d.append(btn(text,()=>{d.close();fn()},'option','arrow'));
    for(const id of ['orbit-update-restart','install-app']){
      const action=document.getElementById(id);
      if(action&&!action.hidden)d.append(btn(action.textContent.trim(),()=>{d.close();action.click()},'option','arrow'));
    }
    const foot=$('div','inline');
    for(const [label,href] of [['Mentions légales','/mentions-legales'],['Confidentialité','/confidentialite']]){const a=$('a','',label);a.href=href;foot.append(a)}
    d.append(foot);
  }
  function go(k){
    if(['library','films','launcher'].includes(k)){showScreen(k);return}
    if(k==='home'&&view===k&&body.querySelector('.oh-stage')&&!root.hidden){
      home.scrollTop=0;catalog();refreshPrices();return;
    }
    view=k;home.scrollTop=0;top();render();
    toast.classList.remove('show');
    if(k==='discover'||k==='home'){catalog();refreshPrices()}
  }
  function open(x){
    if(!x)return;
    if(!x.raw){window.open(link(x),'_blank','noopener,noreferrer');return}
    if(x.kind==='game')api.openGame(x.id);
    else api.openFilm(x.id);
  }
  let grids=new Map(),artIds=new Map(),artNames=new Map();
  const custom=(x,k)=>{
    if(!x.raw||x.kind!=='game')return '';
    const hash=grids.get(x.id)?.visuals?.[k]?.hash;
    return hash?'/api/desktop-grid/selected?ref='+hash:'';
  };
  const backdrop=x=>custom(x,'hero')||(artIds.get(x.id)||artNames.get(x.title))?.background;
  const cover=x=>x.image||(x.kind==='game'?backdrop(x)||custom(x,'grid')||api.coverFor(x.title)||api.portraitFor(x.title):x.raw?.poster);
  const meta=x=>{
    if(!x.raw)return [type[x.kind],price(x.price)||x.date?.slice(0,4)].filter(Boolean).join(' · ');
    const r=x.raw;
    if(x.kind==='game')return [type.game,api.formatTime(r.m||r.minutes||0)].join(' · ');
    return [type[x.kind],r.season?'S'+r.season+(r.episode?' · E'+r.episode:' vue'):r.year].filter(Boolean).join(' · ');
  };
  function tile(x,sub,click=()=>open(x)){
    const b=btn('',click,'tile'),pic=$('div','pic'),src=cover(x);
    const mark=x.title.length<13?x.title:x.title.split(' ').map(w=>w[0]).join('').slice(0,4).toUpperCase();
    pic.style.setProperty('--tone',String([...x.title].reduce((n,c)=>n+c.charCodeAt(0),0)%360));
    pic.append($('span','',mark));if(src)pic.append(img(src));
    b.append(pic,$('strong','',x.title),$('small','',sub||meta(x)));b.title=x.title;return b;
  }
  function shelf(title,rows,fn=x=>tile(x)){
    const track=$('div','track');
    track.append(...rows.map(fn));
    const s=group(title,scrollButtons(track));s.append(track);return s;
  }
  function current(){
    const list=items.filter(x=>x.at>0).sort((a,b)=>b.at-a.at);
    const media=list.filter(x=>x.kind!=='game').slice(0,3);
    const games=list.filter(x=>x.kind==='game');
    return [games[0],...media,...games.slice(1,9)].filter(Boolean);
  }
  function hero(x){
    const el=$('section','hero'),scene=$('div','scene'),copy=$('div','copy');
    el.append(scene,copy);
    if(!x){
      copy.append($('h1','','Bienvenue sur Orbit'),btn('Explorer ma bibliothèque',()=>go('library'),'primary','arrow'));
      return el;
    }
    const own=backdrop(x);
    const steam=x.kind==='game'&&(api.trophyAppId(x.raw)||api.detailsFor(x.title).steamAppId);
    const sources=[...new Set([own,steam?'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+steam+'/library_hero.jpg':'',cover(x),prefs[uid+'-banner']].filter(Boolean))];
    const show=()=>{
      const src=sources.shift();if(!src)return;
      const i=img(src,false);i.fetchPriority='high';i.onerror=()=>{i.remove();if(el.isConnected&&!el.inert)show()};scene.append(i);
    };
    show();
    const label=$('p','eyeline',[meta(x),...x.genres.slice(0,2)].filter(Boolean).join('   ·   '));
    const h=$('h1','',x.title);if(x.title.length>24)h.className='oh-long';
    const actions=$('div','inline'),launch=x.kind==='game'&&window.orbitPlayNav?.canLaunch(x.raw);
    if(launch)actions.append(btn('Jouer',e=>window.orbitPlayNav.launch(x.raw,e.currentTarget),'primary','play'));
    actions.append(btn('Voir la fiche',()=>open(x),launch?'btn':'primary','arrow'));
    if(x.kind!=='game')actions.append(btn(x.kind==='series'?'Épisodes':'Où regarder',()=>api.openFilm(x.id,x.kind==='series'?'episodes':'where'),'btn'));
    copy.append(label,h,actions);return el;
  }
  function stats(s,start,end,unit){
    const row=$('div','numbers'),buckets=activityBuckets(events,start,end,unit);
    const short=t=>new Date(t).toLocaleDateString('fr-FR',unit==='year'?{month:'short'}:{day:'numeric',month:'short'});
    const label=b=>unit==='month'&&day(b.from)!==day(b.until-1)?new Date(b.from).getDate()+' – '+short(b.until-1):short(b.from);
    for(const [name,k] of [['Temps de jeu','time'],['Films vus','films'],['Épisodes vus','episodes'],['Trophées datés','awards']]){
      const cell=$('div','metric'),value=$('strong'),caption=$('small'),bars=$('div','spark');
      const format=v=>k==='time'?duration(v):String(v);
      const peak=Math.max(1,...buckets.map(b=>b[k]));
      const restore=()=>{
        value.textContent=format(s[k]);caption.textContent=unit==='week'?'7 jours':unit==='year'?'Année':'Mois';
        bars.querySelector('.peek')?.classList.remove('peek');
      };
      buckets.forEach((b,i)=>{
        const title=label(b),v=b[k];
        const point=btn('',()=>peek(),'point');
        function peek(){
          restore();point.classList.add('peek');caption.textContent=title;value.textContent=format(v);
        }
        point.onpointerenter=point.onfocus=peek;
        point.style.setProperty('--value',(100*v/peak)+'%');
        point.setAttribute('aria-label',name+' · '+title+' · '+format(v));
        point.tabIndex=i? -1:0;
        point.onkeydown=e=>{
          const delta=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
          if(!delta)return;
          e.preventDefault();e.stopPropagation();
          const next=bars.children[i+delta];if(next){point.tabIndex=-1;next.tabIndex=0;next.focus()}
        };
        bars.append(point);
      });
      // Shapes represent different measures. The ring counts days with an episode.
      if(k==='episodes'){
        const active=new Set(events.filter(e=>e.kind==='series'&&e.at>=start&&e.at<end&&e.at<=Date.now()).map(e=>day(e.at)));
        const stop=Math.min(end,Date.now()),d=new Date(start);let days=0;
        while(+d<stop){days++;d.setDate(d.getDate()+1)}
        const ratio=Math.round(100*active.size/Math.max(days,1));
        const ring=btn(ratio+' %',()=>{caption.textContent=active.size+' / '+days+' j';},'ratio');
        ring.setAttribute('aria-label',active.size+' jours avec épisode sur '+days);
        ring.style.setProperty('--ratio',ratio+'%');
        ring.onfocus=ring.onpointerenter=ring.onclick;
        bars.replaceChildren(ring);
      }else if(k==='films'&&buckets.length>1){
        const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'polyline');
        svg.setAttribute('viewBox','0 0 84 42');svg.setAttribute('preserveAspectRatio','none');
        svg.setAttribute('aria-hidden','true');
        path.setAttribute('points',buckets.map((b,i)=>[(i+.5)*84/buckets.length,38-34*b[k]/peak].join(',')).join(' '));
        svg.append(path);bars.append(svg);bars.classList.add('oh-curve');
      }
      cell.onpointerleave=restore;
      cell.onfocusout=e=>{if(!cell.contains(e.relatedTarget))restore()};
      cell.append($('span','',name),value,caption,bars);row.append(cell);restore();
    }
    return row;
  }
  function chart(s,start,n){
    const chart=$('div','chart'),max=Math.max(...s.days.values(),1);
    for(let i=0;i<n;i++){
      const d=new Date(start);d.setDate(d.getDate()+i);
      const ms=s.days.get(day(d))||0,slot=$('div','slot'),bar=$('div','bar');
      bar.style.setProperty('--amount',(ms/max*100)+'%');
      const text=date(d)+' · '+duration(ms);
      slot.title=text;slot.setAttribute('aria-label',text);slot.tabIndex=0;
      slot.append(bar,$('small','',n===7?d.toLocaleDateString('fr-FR',{weekday:'short'}):d.getDate()),$('span','',duration(ms)));
      chart.append(slot);
    }
    return chart;
  }
  function trophyList(rows,controls=false){
    const list=$('div','list');
    for(const t of rows){
      const line=$('div','row'),art=$('span','icon'),text=$('div');
      art.append(icon('cup'));if(t.icon)art.append(img(t.icon));
      text.append($('strong','',t.title),$('small','',[t.game,t.at?date(t.at):''].filter(Boolean).join(' · ')));
      line.append(art,text);
      if(controls){
        const pins=readPins(),selected=pins.includes(t.key);
        const b=btn(selected?'Retirer':'Épingler',async()=>{
          const next=selected?pins.filter(p=>p!==t.key):[...pins,t.key];
          try{await push('pins',JSON.stringify(next));editAwards();render()}
          catch{message('Vitrine indisponible.')}
        },'round',selected?'tick':'plus',true);
        b.disabled=!selected&&pins.length>=3;line.append(b);
      }
      list.append(line);
    }
    return list;
  }
  const mediaCache=new Map();
  async function loadBackdrop(x,el,alive){
    const id=key(x)+'|'+x.raw.tmdbId+'|'+x.title;
    let pending=mediaCache.get(id);
    if(!pending){
      pending=json('/api/cinema/media',{id:+x.raw.tmdbId||null,type:x.kind,title:x.title,year:x.raw.year})
        .then(m=>m?.backdrop||'').catch(()=>'');
      if(mediaCache.size>=24)mediaCache.delete(mediaCache.keys().next().value);
      mediaCache.set(id,pending);
    }
    const path=await pending;
    if(!path){
      setTimeout(()=>{if(mediaCache.get(id)===pending)mediaCache.delete(id)},30000);
      return;
    }
    if(!alive()||!el.isConnected)return;
    const i=img('https://image.tmdb.org/t/p/w1280'+path,false);
    i.onload=()=>{if(alive()){const scene=el.firstChild;scene.append(i);requestAnimationFrame(()=>i.classList.add('loaded'));setTimeout(()=>{if(alive())scene.replaceChildren(i)},380)}};
  }
  let layout=design(),editing=null,stopStage=()=>{};
  const updateStyle=createStyle();
  // Choosing any original theme, including the current one, clears the override only.
  document.getElementById('theme-grid')?.addEventListener('click',async event=>{
    if(!event.target.closest('.theme-card')||!layout.look||editing||!uid)return;
    const owner=uid,next={...layout,look:null,base:''};
    if(await save({design:next})&&owner===uid&&!editing){
      layout=next;updateStyle(layout);body.querySelector('.oh-stage')?.syncMotion?.();
    }
  });
  const animateHome=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches&&!(layout.base===document.documentElement.dataset.orbitTheme&&layout.look?.motion==='still');
  new MutationObserver(()=>{updateStyle(layout);body.querySelector('.oh-stage')?.syncMotion?.()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-orbit-theme']});
  function studio(initial=0){
    if(editing||!uid||profile()!==uid)return;
    const owner=uid,before=layout,previous=carousel,position=view==='home'?home.scrollTop:0;
    if(view!=='home')go('home');
    root.classList.add('editing');home.scrollTop=0;
    const preview=(d,part,id)=>{
      layout=d;updateStyle(layout);
      if(part==='feature'||part==='playlist'){
        if(part==='feature')carousel=id||'';body.querySelector('.oh-stage')?.reset?.();
      }else if(part==='order')arrange(body.querySelector('.oh-page'),true);
      body.querySelector('.oh-stage')?.syncMotion?.();
      if(id==='hero')home.scrollTop=0;
      else if(part==='order'){
        const block=body.querySelector('[data-block="'+id+'"]');
        if(block&&!block.hidden)home.scrollTop+=block.getBoundingClientRect().top-home.getBoundingClientRect().top-header.offsetHeight-20;
      }
    };
    editing=showEditor({config:layout,items,cover,img,initial,preview,
      commit:d=>owner===uid&&owner===profile()?save({design:d}):Promise.resolve(false),
      finish:saved=>{
        editing=null;root.classList.remove('editing');
        layout=saved?design(state.design):before;
        carousel=saved?(layout.feature[0]||''):previous;
        updateStyle(layout);const page=body.querySelector('.oh-page');arrange(page,false);
        page.querySelector('.oh-stage')?.reset?.();
        home.scrollTop=saved?0:position;
        header.querySelector('.oh-customize')?.focus({preventScroll:true});
        if(saved){catalog();message('Personnalisation enregistrée.')}
      }
    });
  }
  function arrange(page,motion){
    const wrapper=page.querySelector('.oh-sections'),stage=page.querySelector('.oh-stage');
    if(!wrapper||!stage)return;
    const controls=[...wrapper.children],rects=controls.map(el=>el.getBoundingClientRect());
    stage.dataset.size=layout.height;
    const visible=layout.order.filter(k=>!layout.hidden.includes(k));
    const paired=Math.abs(visible.indexOf('week')-visible.indexOf('awards'))===1&&visible.includes('week')&&visible.includes('awards')&&layout.sizes.week!=='large'&&layout.sizes.awards!=='large';
    for(const k of layout.order){
      const el=controls.find(c=>c.dataset.block===k);if(!el)continue;
      el.hidden=layout.hidden.includes(k);el.dataset.size=layout.sizes[k];
      el.classList.toggle('paired',paired&&(k==='week'||k==='awards'));
      wrapper.append(el);
    }
    if(motion&&animateHome())controls.forEach((el,i)=>{
      el.getAnimations().forEach(a=>a.cancel());
      if(el.hidden)return;
      const delta=rects[i].width?rects[i].top-el.getBoundingClientRect().top:0;
      el.animate([{opacity:.55,transform:'translateY('+Math.max(-42,Math.min(42,delta))+'px)'},{opacity:1,transform:'none'}],{duration:225,easing:'cubic-bezier(.22,1,.36,1)'});
    });
    for(const track of wrapper.querySelectorAll('.oh-track'))track.onscroll?.();
  }
  function dashboard(page){
    const recent=current(),stage=$('div','stage'),pager=$('div','pager'),wrapper=$('div','sections');
    page.append(stage,wrapper);stage.append(pager);
    const add=(el,k)=>{el.dataset.block=k;wrapper.append(el)};
    let playlist=[],timer,hoverTimer,visible=false,seq=0,currentHero,focusTimer;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    function sync(){
      clearTimeout(timer);
      const running=visible&&home.classList.contains('on')&&!root.hidden&&!document.hidden&&animateHome();
      stage.classList.toggle('drift',layout.drift&&animateHome()&&!(layout.base===document.documentElement.dataset.orbitTheme&&layout.look?.motion==='quick'));
      stage.classList.toggle('playing',running);
      if(running&&layout.rotate&&playlist.length>1&&!editing&&!stage.matches(':hover,:focus-within')&&!wrapper.querySelector('.oh-tile:is(:hover,:focus)')&&!document.querySelector('dialog[open]')){
        timer=setTimeout(()=>{if(!document.querySelector('dialog[open]'))select(playlist[(playlist.findIndex(x=>key(x)===stage.dataset.ref)+1)%playlist.length]);else sync()},9000);
      }
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(stage);
    const watch=new MutationObserver(sync);watch.observe(home,{attributes:true,attributeFilter:['class']});
    const dialogs=new MutationObserver(sync);dialogs.observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']});
    wrapper.addEventListener('focusout',()=>queueMicrotask(sync));
    document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);
    for(const event of ['pointerenter','pointerleave','focusin','focusout'])stage.addEventListener(event,sync);
    stage.syncMotion=sync;
    stopStage=()=>{
      seq++;clearTimeout(hoverTimer);clearTimeout(timer);clearTimeout(focusTimer);
      observer.disconnect();watch.disconnect();dialogs.disconnect();
      document.removeEventListener('visibilitychange',sync);reduced.removeEventListener('change',sync);
    };
    function select(x){
      const ref=x?key(x):'';
      if(stage.dataset.ref===ref){sync();return}
      stage.dataset.ref=ref;
      const old=currentHero,next=hero(x),step=++seq;currentHero=next;
      stage.querySelector('.out')?.remove();
      if(old){
        if(!animateHome())old.remove();
        else{
          // Retain one decoded frame until the replacement artwork can paint.
          const frame=[...old.querySelectorAll('.oh-scene img.loaded')].at(-1);
          if(frame&&next.firstChild.querySelector('img')){
            frame.style.transform=getComputedStyle(frame).transform;
            frame.classList.add('previous');
            next.firstChild.prepend(frame);
            const release=()=>frame.remove();
            frame.addEventListener('transitionend',release,{once:true});
            setTimeout(release,1800);
          }
          old.inert=true;old.classList.add('out');
          old.addEventListener('transitionend',e=>{if(e.target===old)old.remove()});
          setTimeout(()=>old.remove(),385);
        }
      }
      stage.insertBefore(next,pager);
      for(const node of wrapper.querySelectorAll('[data-ref]'))node.classList.toggle('picked',node.dataset.ref===ref);
      for(const node of pager.children)node.setAttribute('aria-pressed',String(node.dataset.ref===ref));
      if(x&&x.kind!=='game')loadBackdrop(x,next,()=>step===seq);
      sync();
    }
    stage.reset=()=>{
      clearTimeout(focusTimer);clearTimeout(hoverTimer);
      const pinned=layout.feature.map(byId).filter(Boolean);
      playlist=pinned.length?pinned:recent;
      const selected=playlist.find(x=>key(x)===carousel)||(pinned.length?pinned[0]:recent.find(cover)||items.find(cover)||recent[0]||items[0]);
      pager.replaceChildren();
      if(playlist.length>1&&(pinned.length||layout.rotate))for(const x of playlist){
        const b=btn(x.title,()=>{carousel=key(x);select(x)},'dot',null,true);
        b.dataset.ref=key(x);b.setAttribute('aria-pressed',String(x===selected));pager.append(b);
      }
      select(selected);
    };
    if(recent.length){
      const shelfNode=shelf('Reprendre',recent,x=>{
        const b=tile(x);b.dataset.ref=key(x);
        const activate=()=>{
          if(!stage.isConnected||editing||layout.feature.some(byId))return;
          carousel=key(x);select(x);
        };
        b.onpointerenter=()=>{clearTimeout(timer);clearTimeout(hoverTimer);hoverTimer=setTimeout(activate,180)};
        b.onpointerleave=()=>{clearTimeout(hoverTimer);sync()};
        b.onfocus=()=>{clearTimeout(focusTimer);clearTimeout(timer);focusTimer=setTimeout(activate,85)};
        b.onblur=()=>{clearTimeout(focusTimer);sync()};
        return b;
      });
      add(shelfNode,'resume');
    }
    const week=group('Ces 7 derniers jours',btn('Memories',()=>go('memories'),'text','arrow'));
    const a=new Date();a.setHours(0,0,0,0);a.setDate(a.getDate()-6);
    const s=summary(events,+a,Date.now());
    week.classList.add('oh-week');week.append(stats(s,+a,Date.now(),'week'),chart(s,a,7));add(week,'week');
    const last=group('Derniers trophées',btn('Ma vitrine',()=>go('profile'),'text','arrow'));
    const recentAwards=awards.filter(t=>t.at).slice(0,3);
    if(recentAwards.length)last.append(trophyList(recentAwards));
    else if(scores.some(s=>s.won))last.append(trophyList(scores.filter(s=>s.won).sort((a,b)=>b.won-a.won).slice(0,3).map(s=>({title:s.game.n,game:s.won+' / '+s.total+' trophées · Date inconnue'}))));
    else last.append(notice('Les déblocages datés apparaîtront ici.'));
    add(last,'awards');
    const next=$('div','next');add(next,'upcoming');upcoming(next);
    arrange(page,false);stage.reset();
  }
  function upcoming(node){
    const soon=wishes().filter(x=>x.upcoming&&(!x.date||x.date>=day(Date.now())));
    const selection=soon.length?soon:[...(news.soon||[]),...(market.soon||[])].slice(0,12);
    const head=group(soon.length?'Sorties attendues':'Prochaines sorties',btn('Découvrir',()=>{tab='À venir';go('discover')},'text','arrow'));
    if(selection.length){
      const track=$('div','track');
      for(const x of selection)track.append(storeCard(x));
      head.firstChild.append(scrollButtons(track));head.append(track);
    }else head.append(notice(loading?'Recherche des sorties…':'Ajoute tes prochaines sorties dans Découvrir.'));
    node.replaceChildren(head);
  }
  function readPins(){try{return JSON.parse(prefs[uid+'-pins']||'[]')}catch{return []}}
  function editAwards(){
    const d=modal('Ma vitrine'),input=$('input','input'),result=$('div');
    input.type='search';input.placeholder='Jeu ou trophée';input.setAttribute('aria-label',input.placeholder);
    const update=()=>{const found=awards.filter(x=>norm(x.game+' '+x.title).includes(norm(input.value)));
      const pins=readPins();found.sort((a,b)=>Number(pins.includes(b.key))-Number(pins.includes(a.key)));
      result.replaceChildren(found.length?trophyList(found.slice(0,80),true):notice('Aucun trophée individuel trouvé.'))};
    d.append(notice('Jusqu’à trois trophées, partagés avec ton profil Orbit Play.'),input,result);input.oninput=update;update();
  }
  function editProfile(){
    const d=modal('Personnaliser mon profil');
    const title=$('input','input');title.value=state.title||'';title.maxLength=55;title.placeholder='Ton titre de profil';
    d.append($('label','','Titre du profil'),title);
    const changes={};
    for(const [kind,name,width,ratio] of [['avatar','Avatar',320,1],['banner','Bannière',1600,3.5]]){
      const input=$('input','input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.setAttribute('aria-label',name);
      const line=$('div','head');line.append($('span','',name),btn('Retirer',()=>{input.value='';changes[kind]=null;line.firstChild.textContent=name+' supprimé'},'text'));
      input.onchange=()=>{if(input.files[0]){changes[kind]=()=>dataUrl(input.files[0],width,ratio);line.firstChild.textContent=name}};
      d.append(line,input);
    }
    const error=notice('');
    d.append(error,btn('Enregistrer',async e=>{
      e.currentTarget.disabled=true;
      try{
        const values=await Promise.all(Object.entries(changes).map(async([k,fn])=>[k,fn?await fn():null]));
        for(const [k,v] of values)await push(k,v);
        if(!await save({title:title.value.trim()}))throw Error();
        d.close();top();render();
      }catch{error.textContent='Vérifie tes images (20 Mo maximum) et réessaie.';d.lastChild.disabled=false}
    },'primary','tick'));
  }
  function pinsEditor(){
    const d=modal('Mes incontournables'),find=$('input','input'),list=$('div','list'),count=notice('');
    const chosen=new Set(state.pins||[]);
    find.type='search';find.placeholder='Jeu, film ou série';find.setAttribute('aria-label',find.placeholder);
    const draw=()=>{
      list.replaceChildren();count.textContent=chosen.size+' / 8 épinglés';
      for(const x of items.filter(x=>norm(x.title).includes(norm(find.value))).sort((a,b)=>Number(chosen.has(key(b)))-Number(chosen.has(key(a)))).slice(0,80)){
        const k=key(x),yes=chosen.has(k);
        const b=btn(x.title,()=>{if(yes)chosen.delete(k);else chosen.add(k);draw()},'option',yes?'tick':'plus');
        b.disabled=!yes&&chosen.size>=8;b.append($('small','',type[x.kind]));list.append(b);
      }
      if(!list.children.length)list.append(notice('Aucun titre trouvé.'));
    };
    find.oninput=draw;d.append(find,count,btn('Valider',async()=>{if(await save({pins:[...chosen]})){d.close();render()}},'primary','tick'),list);draw();
  }
  function profilePage(page){
    const panel=$('div','identity'),main=$('div','info'),banner=prefs[uid+'-banner']||cover(current()[0]||items[0]||{});
    if(banner)panel.append(img(banner,false));
    main.append(avatar());const labels=$('div');
    labels.append($('h1','',api.consoleProfile().name),$('p','',state.title||[pretty(data.games.length,'jeu'),pretty(data.films.filter(x=>x.type==='film').length,'film'),pretty(data.films.filter(x=>x.type==='series').length,'série')].join(' · ')));
    main.append(labels,btn('Personnaliser',editProfile,'btn','settings'));panel.append(main);page.append(panel);
    const badges=$('div','badges'),films=items.filter(x=>x.kind==='film'&&x.raw.status==='watched').length;
    badges.append($('strong','','Niveau '+(1+Math.floor(won/25))),$('span','',pretty(won,'trophée')+' · '+(25-won%25)+' avant le prochain niveau'));
    for(const [name,count,n,unit] of [['Cinéphile',films,25,'films vus'],['Collectionneur',items.length,100,'titres'],['Complétionniste',scores.filter(s=>s.total&&s.won===s.total).length,1,'jeu à 100 %'],['Marathon',events.filter(e=>e.kind==='series').length,20,'épisodes datés']]){
      if(count<n)continue;const badge=$('span','badge',name);badge.prepend(icon('tick'));badge.title=n+' '+unit;badges.append(badge);
    }
    page.append(badges);
    const pinned=(state.pins||[]).map(byId).filter(Boolean);
    const picks=pinned.length?pinned:items.filter(i=>i.kind==='game'?data.favorites.includes(i.id)||data.favorites.includes(norm(i.title)):i.raw.rating===5).filter(cover).slice(0,5);
    const shelfNode=group(pinned.length?'Mes incontournables':'Favoris et coups de cœur',btn('Épingler',pinsEditor,'btn','plus'));
    if(picks.length){const track=$('div','track');track.append(...picks.map(x=>tile(x)));shelfNode.append(track);shelfNode.firstChild.append(scrollButtons(track))}
    else shelfNode.append(notice('Épingle jusqu’à huit jeux, films et séries de ta collection.'));
    const split=$('div','split'),caseNode=group('Ma vitrine',btn('Choisir',editAwards,'text','arrow'));
    const pinnedT=readPins().map(k=>awards.find(t=>t.key===k)).filter(Boolean);
    if(!pinnedT.length&&awards.length)caseNode.firstChild.firstChild.textContent='Mes derniers trophées';
    caseNode.append(pinnedT.length?trophyList(pinnedT):awards.length?trophyList(awards.slice(0,3)):notice('Choisis trois trophées à exposer ici.'));
    const history=group('Activité récente',btn('Journal',()=>tool(2),'text','arrow'));
    const rows=$('div','list');
    for(const e of events.slice(0,6)){
      const row=$('div','row');row.append($('strong','',e.title),$('small','',e.kind==='game'?duration(e.ms):e.detail||type[e.kind]),$('small','',date(e.at)));rows.append(row);
    }
    history.append(rows.children.length?rows:notice('Aucune activité datée.'));split.append(caseNode,history);page.append(shelfNode,split);
  }
  function storeCard(x){
    const box=$('div','store'),fav=wishes().find(w=>key(w)===key(x));
    const extra=fav?.previous!=null&&fav.price!=null&&fav.previous!==fav.price?' · '+(fav.price<fav.previous?'−':'+')+price(Math.abs(fav.price-fav.previous)):'';
    const when=x.upcoming&&x.date?date(x.date+'T12:00:00'):x.upcoming?'À venir':'';
    const b=tile(x,[x.reason||type[x.kind],when,price(fav?.price??x.price)].filter(Boolean).join(' · ')+extra);
    const add=btn(fav?'Retirer de mes envies':'Ajouter à mes envies',async()=>{
      if(!fav&&wishes().length>=100)return message('Ta liste contient déjà 100 titres.');
      const next=fav?wishes().filter(w=>key(w)!==key(x)):[{...x,checked:0,low:x.price,added:Date.now()},...wishes()];
      if(!await save({wishes:next}))return;
      message(fav?'Titre retiré':'Ajouté à tes envies');
      if(view==='discover'&&tab==='Mes envies')render();
      else for(const same of root.querySelectorAll('.oh-store'))if(same.dataset.ref===key(x))same.replaceWith(storeCard(x));
    },'wish',fav?'tick':'save',true);
    if(fav?.checked)b.title+=' · Prix du '+date(fav.checked)+' · Plus bas observé '+price(fav.low);
    add.setAttribute('aria-pressed',String(!!fav));box.dataset.ref=key(x);box.append(b,add);return box;
  }
  async function catalog(force=false){
    if(!force&&view==='home'&&layout.hidden.includes('upcoming'))return;
    if(loading||(!force&&Date.now()-catalogTime<1800000))return;
    loading=true;failed=[];
    const results=await Promise.allSettled([feed({type:'steam'}),feed({type:'cinema'})]);
    if(results[0].value)market=results[0].value;else failed.push('Steam');
    if(results[1].value)news=results[1].value;else failed.push('TMDB');
    for(const source of [news,market])for(const x of source.soon||[])x.upcoming=true;
    loading=false;catalogTime=Date.now();
    const next=root.querySelector('.oh-next');if(next)upcoming(next);
    if(view==='discover')drawCatalog();
  }
  async function refreshPrices(force=false){
    if(pricesBusy)return;
    const ids=wishes().filter(w=>w.kind==='game'&&(force||!w.checked||Date.now()-w.checked>3600000)).map(w=>w.id);
    if(!ids.length)return;
    const owner=uid;pricesBusy=true;
    try{
      let found=0;
      while(ids.length){
        const {prices,at}=await feed({type:'prices',ids:ids.splice(0,50)});
        if(owner!==uid)return;
        if(prices&&Object.keys(prices).length){
          found+=Object.keys(prices).length;
          if(!await save({wishes:updatePrices(wishes(),prices,at)}))throw Error();
        }
      }
      if(force)message(found?pretty(found,'prix')+' vérifié'+(found>1?'s':''):'Aucun prix Steam disponible.');
    }catch{message('Prix Steam indisponibles. Derniers relevés conservés.')}
    finally{pricesBusy=false;if(view==='discover')drawCatalog()}
  }
  function discover(page){
    const h=$('div','head'),form=$('form','inline'),input=$('input','input');
    input.type='search';input.placeholder='Rechercher sur Steam';input.value=search;input.setAttribute('aria-label',input.placeholder);
    const run=btn('Rechercher',null,'round','search',true);run.type='submit';form.append(input,run);
    form.onsubmit=async e=>{
      e.preventDefault();const q=input.value.trim();if(q.length<2)return message('Saisis au moins deux caractères.');
      run.disabled=true;
      try{const r=await feed({type:'search',q});if(form.isConnected){search=q;lookup=r.results;tab='Résultats';render()}}
      catch{message('La recherche Steam est indisponible.')}finally{run.disabled=false}
    };
    h.append($('h1','','Découvrir'),form);
    const options=$('div','modes');
    for(const label of ['Pour toi','Tendances','À venir','Promotions','Mes envies',...(search?['Résultats']:[])]){
      const b=btn(label,()=>{tab=label;render()},'tab');b.setAttribute('aria-pressed',String(tab===label));options.append(b);
    }
    page.append(h,options,$('div','results'));
  }
  function drawCatalog(){
    const results=body.querySelector('.oh-results');if(!results)return;
    results.replaceChildren();
    function show(title,entries,extra){
      if(!entries?.length)return;
      const unique=[...new Map(entries.map(x=>[key(x),x])).values()];
      const s=group(title,extra),cards=$('div','grid');
      for(const row of unique)cards.append(row.raw?tile(row,row.reason||meta(row)):storeCard(row));s.append(cards);results.append(s);
    }
    if(tab==='Pour toi'){
      const rows=suggestions(items,[...(news.trending||[]),...(news.soon||[])]);
      show('Selon tes notes et tes genres préférés',rows.filter(x=>x.kind!=='game').slice(0,10));
      const reference=items.filter(x=>x.kind==='game'&&x.genres.length&&x.weight).sort((a,b)=>b.weight-a.weight)[0];
      if(reference){
        const same=items.filter(x=>x.kind==='game'&&x!==reference).map(x=>{
          const match=x.genres.filter(g=>reference.genres.map(norm).includes(norm(g)));
          return {...x,matches:match.length,reason:match.slice(0,2).join(' · ')};
        }).filter(x=>x.matches).sort((a,b)=>b.matches-a.matches||a.weight-b.weight).slice(0,10);
        show('Dans ta bibliothèque · Comme '+reference.title,same);
      }
      show('Jeux à essayer',rows.filter(x=>x.kind==='game').slice(0,5));
      if(!results.children.length)show('À découvrir cette semaine',news.trending||market.trending);
    }else if(tab==='Tendances'){show('Meilleures ventes Steam',market.trending);show('Films et séries de la semaine',news.trending)}
    else if(tab==='À venir'){show('Prochaines sorties cinéma',news.soon);show('Prochainement sur Steam',market.soon)}
    else if(tab==='Promotions')show('Offres Steam',market.deals);
    else if(tab==='Résultats')show('Steam · '+search,lookup);
    else {
      const games=wishes().filter(x=>x.kind==='game');
      show('Jeux sur Steam',games,btn('Actualiser les prix',()=>refreshPrices(true),'btn'));
      if(games.length)results.append(notice('Prix en France, en euros. Les écarts comparent les deux derniers prix différents relevés. Survole un titre pour voir la date du relevé et le minimum observé.'));
      show('Films et séries',wishes().filter(x=>x.kind!=='game'));
    }
    if(!results.children.length)results.append(notice(tab==='Mes envies'?'Utilise le marque-page sur les affiches pour les retrouver ici.':loading?'Chargement des catalogues…':'Aucun titre disponible.'));
    if(failed.length&&tab!=='Mes envies'){
      const p=notice(failed.join(' et ')+' indisponible. ');p.append(btn('Réessayer',()=>catalog(true),'text'));results.append(p);
    }
    results.append(notice('Steam · Films et séries via TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.'));
  }
  function memories(page,update=false){
    const now=new Date(),monthly=period==='month';
    const a=new Date(now.getFullYear()-(monthly?0:offset),monthly?now.getMonth()-offset:0,1);
    const b=new Date(a.getFullYear()+(monthly?0:1),monthly?a.getMonth()+1:0,1);
    const s=activityReport(events,+a,+b,+now),label=a.toLocaleDateString('fr-FR',{year:'numeric',month:monthly?'long':undefined});
    const h=$('div','head'),mode=$('div','modes');
    for(const k of ['month','year']){
      const m=btn(k==='month'?'Mensuel':'Annuel',()=>{period=k;offset=0;render()},'tab');
      m.setAttribute('aria-pressed',String(k===period));mode.append(m);
    }
    h.append($('h1','','Memories'),mode);
    const head=$('div','head'),controls=$('div','inline');
    const next=btn('Suivant',()=>{offset--;render()},'round','arrow',true);next.disabled=!offset;
    controls.append(btn('Précédent',()=>{offset++;render()},'round','back',true),$('strong','',label),next);
    head.append(controls,btn('Exporter la carte',()=>share(s,label),'btn','download'));
    page.append(h,head);
    page.append(stats(s,+a,+b,period));
    if(!update){
      const previousStart=+new Date(a.getFullYear()-(monthly?0:1),monthly?a.getMonth()-1:0,1);
      const previous=summary(events,previousStart,+a);
      page.append(periodActivity(api,{
        games:data.games, visual:(g,k)=>custom({kind:'game',id:g.id,raw:g},k)
      },s,previous,!monthly));
    }
    const highlights=events.filter(e=>e.at>=+a&&e.at<Math.min(+b,Date.now())&&e.kind!=='game');
    if(highlights.length){
      const list=group(monthly?'Moments du mois':'Moments de l’année');
      for(const x of highlights.slice(0,8)){
        const line=$('div','row');line.append($('strong','',x.title),$('small','',x.game||x.detail||type[x.kind]),$('small','',date(x.at)));list.append(line);
      }
      page.append(list);
    }
    page.append(notice('Memories inclut les sessions datées, même pour les titres absents de la bibliothèque. Les heures importées sans date sont exclues.'));
  }
  function share(s,label){
    const c=$('canvas');c.width=1080;c.height=1350;
    const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,1080,1350);
    g.addColorStop(0,'#242426');g.addColorStop(.55,'#161618');g.addColorStop(1,'#0a0a0c');
    ctx.fillStyle=g;ctx.fillRect(0,0,1080,1350);
    ctx.strokeStyle='#ffffff29';ctx.lineWidth=3;
    for(let i=0;i<8;i++){ctx.beginPath();ctx.ellipse(960,130,300+i*28,170+i*15,-.65,0,Math.PI*2);ctx.stroke()}
    const text=(x,y,n,value,color='#fff')=>{ctx.fillStyle=color;ctx.font='600 '+n+'px Segoe UI';ctx.fillText(value,x,y,900)};
    text(80,115,40,'orbit   /   Memories');text(80,280,52,label,'#e7e7ea');
    text(80,440,124,duration(s.time));text(80,514,36,pretty(s.days.size,'jour')+' de jeu');
    text(80,645,36,'Mes jeux les plus joués','#e7e7ea');
    for(const [i,[name,t]] of s.top.slice(0,3).entries())text(80,730+i*88,46,(i+1)+'   '+name+'  ·  '+duration(t));
    text(80,1110,46,pretty(s.films,'film')+'   /   '+pretty(s.episodes,'épisode'));
    text(80,1194,46,pretty(s.awards,'trophée')+' daté'+(s.awards>1?'s':''));text(80,1280,25,'Activité enregistrée dans Orbit','#e7e7ea');
    c.toBlob(blob=>{
      if(!blob)return message('Export impossible.');
      const a=$('a');a.href=URL.createObjectURL(blob);a.download='Orbit Memories - '+label+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    });
  }
  async function backups(page){
    page.append($('h1','','Sauvegardes'));
    if(!tracker?.listBackups){page.append(notice('Ouvre l’application Windows pour accéder aux sauvegardes.'));return}
    const status=notice(''),tools=$('div','inline');
    const run=async(task,label,redraw=true)=>{
      if(run.busy)return;run.busy=true;status.textContent='Opération en cours…';
      try{
        const result=await task();status.textContent='';
        if(result?.canceled)return;
        if(!result?.ok){status.textContent=result?.message||'Opération impossible.';return}
        message(result.message||label);
        if(redraw&&view==='backup'&&page.isConnected)render();
      }catch{status.textContent='Opération impossible. Vérifie le dossier et l’espace disponible.'}
      finally{run.busy=false}
    };
    for(const [text,fn,ok] of [['Sauvegarder maintenant',tracker.backupNow,'Sauvegarde créée'],['Vérifier la dernière',tracker.verifyLatestBackup,'Sauvegarde vérifiée'],['Exporter',tracker.exportData,'Export enregistré'],['Importer',tracker.importData,'Import terminé'],['Ouvrir le dossier',tracker.openBackupFolder,'Dossier ouvert']]){
      tools.append(btn(text,()=>run(fn,ok,fn===tracker.backupNow),fn===tracker.backupNow?'primary':'btn'));
    }
    page.append(notice('Copie locale automatique au démarrage puis toutes les 24 h. L’export JSON inclut la bibliothèque, les jaquettes locales, les préférences et le suivi. Les clés, installations, captures et visuels personnalisés d’Orbit Play restent sur ce PC.'),tools,status);
    const [all,sync]=await Promise.all([tracker.listBackups(),tracker.syncLibrary('status')]);
    if(!page.isConnected)return;
    const cloud=group('Synchronisation entre PC');
    if(sync.enabled){
      cloud.append(notice(sync.folder),notice(sync.issue||'Dernière copie de ce PC · '+(sync.at?new Date(sync.at).toLocaleString('fr-FR'):'en attente')));
      const buttons=$('div','inline');
      buttons.append(btn('Envoyer maintenant',()=>run(()=>tracker.syncLibrary('send'),'Copie envoyée'),'btn','cloud'),btn('Désactiver',()=>run(()=>tracker.syncLibrary('disable'),'Envois arrêtés. Les copies existantes sont conservées.')));
      cloud.append(buttons);
      for(const row of sync.copies.filter(x=>!x.local)){
        const line=$('div','row');line.append($('strong','','PC '+row.name.slice(6,12)),notice(new Date(row.at).toLocaleString('fr-FR')),
          btn('Recevoir',()=>run(()=>tracker.syncLibrary('pull',{name:row.name}),'Copie reçue')));cloud.append(line);
      }
    }else{
      cloud.append(notice('Choisis le même dossier partagé sur chaque PC, par exemple dans OneDrive. Chaque PC y dépose sa propre copie chiffrée toutes les 15 minutes en cas de changement. La réception reste manuelle et remplace la collection après confirmation.'));
      cloud.append(btn('Configurer un dossier partagé',()=>{
        const d=modal('Synchronisation entre PC'),pass=$('input','input'),again=$('input','input'),warn=notice('');
        pass.type=again.type='password';pass.autocomplete=again.autocomplete='new-password';pass.maxLength=again.maxLength=256;
        pass.placeholder='Phrase secrète · 12 caractères minimum';again.placeholder='Confirmer la phrase secrète';
        d.append(notice('Utilise la même phrase sur tes PC et garde-la en lieu sûr. Sans elle, les copies partagées ne sont pas récupérables.'),pass,again,warn,btn('Choisir le dossier',()=>{
          if(pass.value.length<12||pass.value!==again.value){warn.textContent='Vérifie la longueur et la confirmation de la phrase.';return}
          const password=pass.value;pass.value=again.value='';d.close();run(()=>tracker.syncLibrary('setup',{password}),'Synchronisation activée');
        },'primary'));
      },'btn','cloud'));
    }
    page.append(cloud);
    const list=group('Copies locales');
    if(!all.backups?.length)list.append(notice(all.message||'Aucune copie locale disponible.'));
    for(const row of all.backups||[]){
      const line=$('div','row'),info=$('div');
      info.append($('strong','',new Date(row.createdAt).toLocaleString('fr-FR')),notice([row.verified?'Vérifiée':'À vérifier',pretty(row.counts.games||0,'jeu'),pretty(row.counts.films||0,'film'),pretty(row.counts.series||0,'série')].join(' · ')));
      line.append(info,$('small','',Math.round(row.size/1048576)+' Mo'),btn('Restaurer',()=>run(()=>tracker.restoreBackup(row.name),'Copie restaurée')));
      list.append(line);
    }
    page.append(list);
  }
  function render(){
    stopStage();stopStage=()=>{};
    const page=$('div','page');page.dataset.page=view;
    if(view==='home')dashboard(page);
    if(view==='discover')discover(page);
    if(view==='profile')profilePage(page);
    if(view==='memories')memories(page);
    body.replaceChildren(page);
    if(view==='backup')backups(page).catch(()=>page.append(notice('Impossible de lire les sauvegardes.')));
    if(view==='discover')drawCatalog();
  }
  let stampList='';
  function updateData(){
    data=api.getData();items=library(data,index);events=activity(data,awards);
    stampList=JSON.stringify(current().map(x=>[x.title,x.at,x.raw.status,x.raw.rating,cover(x)]));
  }
  async function loadScores(){
    if(!window.orbitHubScores||scoreLoading||!data.games.length)return;
    const ctl=scoreLoading=new AbortController(),owner=uid;
    try{
      const result=await window.orbitHubScores(data.games,owner,ctl.signal);
      if(owner!==uid||ctl.signal.aborted)return;
      scores=result;won=scores.reduce((a,x)=>a+x.won,0);
      awards=scores.flatMap(s=>s.rows.map(t=>({...t,key:(s.historyId||s.id)+':'+(t.id??t.title),game:s.game.n,at:t.unlockTime?t.unlockTime*1000:0}))).sort((a,b)=>b.at-a.at);
      events=activity(data,awards);
      if(view==='home'){
        const last=body.querySelector('[data-block=awards]');
        if(last&&awards.some(x=>x.at))last.lastElementChild.replaceWith(trophyList(awards.filter(x=>x.at).slice(0,3)));
        else if(last&&won)last.lastElementChild.replaceWith(trophyList(scores.filter(s=>s.won).sort((a,b)=>b.won-a.won).slice(0,3).map(s=>({title:s.game.n,game:s.won+' / '+s.total+' trophées · Date inconnue'}))));
        const numbers=body.querySelector('.oh-numbers'),start=new Date();start.setHours(0,0,0,0);start.setDate(start.getDate()-6);
        if(numbers)numbers.replaceWith(stats(summary(events,+start,Date.now()),+start,Date.now(),'week'));
      }else if(view==='profile')render();
      else if(view==='memories'){
        // A late trophy response must not reset the selected game or replay the chart.
        const current=body.querySelector('.oh-page'),fresh=$('div','page');
        memories(fresh,true);
        for(const selector of ['.oh-numbers','.oh-group']){
          const before=current.querySelector(selector),after=fresh.querySelector(selector);
          if(before&&after)before.replaceWith(after);
          else if(before)before.remove();
          else if(after)current.querySelector('.oh-report').after(after);
        }
        const shareButton=fresh.querySelector('.oh-head .oh-btn');
        if(shareButton)current.querySelector('.oh-head .oh-btn')?.replaceWith(shareButton);
      }
    }catch{}finally{if(scoreLoading===ctl)scoreLoading=null}
  }
  async function init(){
    const n=++stamp;
    const [p,i,a,g]=await Promise.all([get('/api/desktop-preferences',{}),get('/api/desktop-index',{}),get('/api/desktop-art-index',[]),get('/api/desktop-grid/index',[])]);
    if(n!==stamp)return;
    uid=profile();prefs=p;index=i;
    const art=Array.isArray(a)?a:[],gridArt=Array.isArray(g)?g:[];
    try{state=JSON.parse(prefs[uid+'-hub']||'{}')}catch{state={}}
    grids=new Map(gridArt.map(a=>[a.id,a]));artIds=new Map(art.map(a=>[a.id,a]));artNames=new Map(art.map(a=>[a.name,a]));
    layout=design(state.design);updateStyle(layout);carousel='';mediaCache.clear();
    updateData();top();render();
    if(!root.isConnected)home.prepend(root);
    applyMode(!!state.classic);
    if(root.hidden)stopStage();
    if(!root.hidden){catalog();refreshPrices();loadScores()}
  }
  function refresh(){
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>{
      if(!home.classList.contains('on'))return;
      if(profile()!==uid){editing?.();editing=null;root.classList.remove("editing");scoreLoading?.abort();scoreLoading=null;scores=[];awards=[];won=0;init();return}
      if(root.hidden||editing)return;
      const before=stampList;
      updateData();
      if(view==='home'&&before!==stampList)render();
      if(view==='discover'&&!root.querySelector('input:focus'))drawCatalog();
      if(!scores.length)loadScores();
    },200);
  }
  new MutationObserver(()=>{
    if(home.classList.contains('on')&&!home.classList.contains('entering')&&!root.hidden){
      refresh();
      get('/api/desktop-preferences',null).then(values=>{
        if(!values||!root.isConnected)return;
        if(['avatar','banner','pins'].some(k=>values[uid+'-'+k]!==prefs[uid+'-'+k])){
          prefs=values;top();if(view==='profile')render();
        }
      });
    }
  }).observe(home,{attributes:true,attributeFilter:['class']});
  home.addEventListener('scroll',()=>header.classList.toggle('scrolled',home.scrollTop>30),{passive:true});
  for(const name of ['orbit:launcher-data','orbit:cinema-changed','orbit:profiles-updated'])window.addEventListener(name,refresh);
  window.addEventListener('orbit:trophies',()=>{if(uid&&!root.hidden&&home.classList.contains('on')&&!scoreLoading)loadScores()});
  root.addEventListener('keydown',e=>{
    if(e.target.matches('input,select'))return;
    if(e.key==='Escape'&&view!=='home'){e.preventDefault();go('home')}
    if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();direction(e.key.slice(5).toLowerCase())}
  });
  await init();
}
