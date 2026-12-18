import {design,sections,parseTheme,named,ink} from './home-design.js';
import {key,norm} from './hub-data.js';

// Scope to the contemporary desktop surfaces. Do not write to html, body or the theme files.
const surfaces=['#home-screen.oh-enabled .oh-main','.oh-dialog',
  '#library-screen[data-mosaic] #app','#library-screen[data-mosaic] #panel',
  '#films-screen.oc-active .oc','#films-screen .cp-page','body:has(.oc-active) #film-editor'];
export function createStyle() {
  const style=document.createElement('style');
  document.head.append(style);
  let previous='';
  return d=>{
    const value=d.base===document.documentElement.dataset.orbitTheme && d.look;
    const tokens=value?Object.entries(ink(value)).map(([k,v])=>k+':'+v).join(';'):'';
    const selector=surfaces.join(',');
    let css=tokens ? selector+'{'+tokens+'}' : '';
    if(value){
      css+='.oh-main :is(.oh-metric,.oh-chart,.oh-page[data-page=memories]>.oh-group), .oh-main .oh-header.scrolled,.oh-main .oh-copy .oh-btn,.oc .oc-top.oc-solid,.cp-page .cp-nav.scrolled{background:color-mix(in srgb,var(--surface) var(--studio-opacity),transparent)!important}';
      css+='.oh-main .oh-header.scrolled,.oh-main .oh-copy .oh-btn{backdrop-filter:blur(16px)}.oh-main .oh-tab[aria-current],.oh-main .oh-primary{background:var(--ui-highlight);color:var(--bg)}';
      if(value.motion!=='cinema'){
        const motion=value.motion==='still'
          ? 'animation:none!important;transition:none!important'
          : 'animation-duration:.14s!important;transition-duration:.14s!important;animation-delay:0s!important';
        const scope=':is('+selector+')';
        css+=['',' *',' *::before',' *::after'].map(suffix=>scope+suffix).join(',')+'{'+motion+'}';
      }
    }
    const grid=document.getElementById('orbit-mosaic');
    if(grid)grid.dataset.motion=value?.motion||'cinema';
    if(css!==previous){style.textContent=css;previous=css}
  };
}

const node=(tag,cls,text)=>{
  const el=document.createElement(tag);el.className=cls||'';
  if(text!=null)el.textContent=text;
  return el;
};
const button=(text,handler,cls='')=>{
  const b=node('button',cls,text);b.type='button';b.onclick=handler;return b;
};
const paths={up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',close:'M6 6l12 12M18 6L6 18',grip:'M9 5v1m6-1v1m-6 5v1m6-1v1m-6 5v1m6-1v1',add:'M12 5v14M5 12h14',check:'M4 12l5 5L20 6'};
function symbol(id,label,fn) {
  const b=button('',fn,'hs-icon'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[id]);
  svg.setAttribute('viewBox','0 0 24 24');svg.append(path);b.append(svg);b.title=label;b.setAttribute('aria-label',label);
  return b;
}
function field(name,input){
  const line=node('label','hs-field');line.append(node('span','',name),input);return line;
}
function toggle(label,value,change){
  const box=node('input');box.type='checkbox';box.checked=value;box.onchange=()=>change(box.checked);
  return field(label,box);
}
function choice(label,values,current,fn){
  const el=node('select');el.setAttribute('aria-label',label);
  for(const [id,title] of Object.entries(values))el.add(new Option(title,id));
  el.value=current;el.onchange=()=>fn(el.value);return el;
}
const sizes={compact:'Compact',regular:'Normal',large:'Grand'};
export function showEditor({config,items,cover,img,preview,commit,finish,initial=0}){
  const d=design(config),modal=node('dialog','home-studio');
  const title=node('h2','','Personnaliser'),head=node('header'),tabs=node('nav'),content=node('div','hs-content');
  const status=node('output'),footer=node('footer'),base=document.documentElement.dataset.orbitTheme;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||d.base===base&&d.look?.motion==='still';
  modal.setAttribute('aria-label','Personnaliser l’accueil');status.setAttribute('aria-live','polite');
  let section=initial,active=true,busy=false,name='',query='';
  const tell=text=>status.textContent=text;
  const apply=(part,id)=>{modal.toggleAttribute('data-still',reduced());preview(d,part,id)};
  const close=async saved=>{
    if(!active||busy)return;
    if(saved){
      busy=true;modal.inert=true;
      const ok=await commit(design(d)).catch(()=>false);busy=false;modal.inert=false;
      if(!ok){tell('Enregistrement impossible. Réessaie.');return}
    }
    active=false;
    modal.inert=true;
    if(!reduced())await modal.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateX(18px)'}],{duration:135,easing:'ease-in'}).finished.catch(()=>{});
    modal.close();modal.remove();finish(saved);
  };
  head.append(title,symbol('close','Fermer sans enregistrer',()=>close(false)));
  footer.append(button('Annuler',()=>close(false)),button('Enregistrer',()=>close(true),'hs-save'));
  modal.oncancel=e=>{e.preventDefault();close(false)};
  modal.addEventListener('keydown',e=>e.stopPropagation());
  modal.append(head,tabs,content,status,footer);
  const move=(k,by,focus)=>{
    const from=d.order.indexOf(k),to=from+by;
    if(to<0||to>=d.order.length||!by)return;
    const rows=[...content.querySelectorAll('[data-row]')];
    const rects=new Map(rows.map(r=>[r,r.getBoundingClientRect().top]));
    d.order.splice(from,1);d.order.splice(to,0,k);
    const el=rows[from];rows[to][by<0?'before':'after'](el);
    for(const row of rows){
      const offset=rects.get(row)-row.offsetTop-row.offsetParent.getBoundingClientRect().top;
      const i=d.order.indexOf(row.dataset.row);
      row.querySelector('.hs-up').disabled=i===0;row.querySelector('.hs-down').disabled=i===rows.length-1;
      row.getAnimations().forEach(a=>a.cancel());
      if(!reduced() && offset && !row.classList.contains("hs-moving"))row.animate([{transform:'translateY('+offset+'px)'},{transform:'none'}],{duration:235,easing:'cubic-bezier(.22,1,.36,1)'});
    }
    if(focus)(focus.disabled?el.querySelector('.hs-grip'):focus).focus({preventScroll:true});
    tell(sections[k]+' en position '+(to+1));apply('order',k);
  };
  function layout(){
    content.append(field('Hauteur de l’affiche',choice('Hauteur',sizes,d.height,v=>{d.height=v;apply('order','hero')})),
      toggle('Animer le fond',d.drift,v=>{d.drift=v;apply('motion','hero')}),
      node('h3','','Sections'));
    const list=node('div','hs-stack');content.append(list);
    for(const [i,k] of d.order.entries()){
      const line=node('div','hs-row');line.dataset.row=k;
      const grip=symbol('grip','Déplacer '+sections[k],()=>{});grip.classList.add('hs-grip');
      grip.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(k,e.key==='ArrowUp'?-1:1,grip)}};
      grip.onpointerdown=e=>{
        if(e.button!==0)return;
        const id=e.pointerId,offset=e.clientY-line.getBoundingClientRect().top;
        list.setPointerCapture(id);line.classList.add('hs-moving');
        list.onpointermove=ev=>{
          const index=d.order.indexOf(k),box=list.getBoundingClientRect();
          const target=Math.max(0,Math.min(d.order.length-1,Math.floor((ev.clientY-box.top)/line.offsetHeight)));
          if(index!==target)move(k,target-index);
          line.style.translate='0 '+(ev.clientY-offset-box.top-line.offsetTop)+'px';
        };
        list.onlostpointercapture=()=>{line.style.translate='';line.classList.remove('hs-moving');list.onpointermove=null};
      };
      const arrows=node('div','hs-arrows');
      for(const [step,dir,verb] of [[-1,'up','Monter '],[1,'down','Descendre ']]){
        const b=symbol(dir,verb+sections[k],()=>move(k,step,b));b.classList.add('hs-'+dir);b.disabled=!d.order[i+step];arrows.append(b);
      }
      const show=node('input');show.type='checkbox';show.checked=!d.hidden.includes(k);show.setAttribute('aria-label','Afficher '+sections[k]);
      const size=choice('Taille de '+sections[k],sizes,d.sizes[k],v=>{d.sizes[k]=v;apply('order',k)});
      size.disabled=!show.checked;
      show.onchange=()=>{d.hidden=show.checked?d.hidden.filter(j=>j!==k):[...d.hidden,k];size.disabled=!show.checked;apply('order',k)};
      line.append(grip,node('span','',sections[k]),size,arrows,show);list.append(line);
    }
    content.append(button('Rétablir la disposition',()=>{Object.assign(d,{order:Object.keys(sections),hidden:[],sizes:design().sizes,height:'regular',drift:true});apply('order','hero');render()},'hs-link'));
  }

  function feature(){
    const search=node('input','hs-search'),list=node('div','hs-list'),chosen=node('div','hs-list');
    const title=node('h3'),results=node('h3','','Bibliothèque');
    search.type='search';search.placeholder='Rechercher un jeu, un film, une série';search.setAttribute('aria-label',search.placeholder);search.value=query;
    const map=new Map(items.map(x=>[key(x),x]));
    d.feature=d.feature.filter(k=>map.has(k));
    const build=(x,on)=>{
      const id=key(x),line=node('div','hs-item'),pic=node('div','hs-picture'),src=cover(x);
      if(src)pic.append(img(src));
      const info=node('div');info.append(node('b','',x.title),node('small','',{game:'Jeu',film:'Film',series:'Série'}[x.kind]));
      const pick=button('',()=>{
        if(on){d.feature=[id,...d.feature.filter(k=>k!==id)];tell(x.title+' en premier')}
        else {if(d.feature.length>=8){tell('Huit titres maximum. Retire un titre pour continuer.');return}d.feature.push(id)}
        apply('feature',id);draw();chosen.querySelectorAll('button')[d.feature.indexOf(id)*2]?.focus({preventScroll:true});
      },'hs-pick');
      pick.title=on?'Afficher en premier':'Ajouter à l’affiche';pick.append(pic,info);line.append(pick);
      if(on)line.append(symbol('close','Retirer '+x.title,()=>{
        d.feature=d.feature.filter(k=>k!==id);apply('feature',d.feature[0]);draw();search.focus({preventScroll:true});
      }));
      else line.append(symbol('add','Ajouter '+x.title,()=>pick.click()));
      return line;
    };
    let limit=16;
    function draw(){
      title.textContent='À l’affiche · '+d.feature.length+'/8';
      chosen.replaceChildren(...d.feature.map(id=>build(map.get(id),true)));
      chosen.append(node('p','',d.feature.length?'Clique sur un titre pour le placer en premier.':'Sélection automatique selon ton activité.'));
      const q=norm(query);
      const pool=items.filter(x=>!d.feature.includes(key(x))&&norm(x.title).includes(q));
      list.replaceChildren(...pool.slice(0,limit).map(x=>build(x,false)));
      if(pool.length>limit)list.append(button('Voir plus',()=>{limit+=24;draw()},'hs-link'));
      if(!pool.length)list.append(node('p','','Aucun autre titre.'));
    }
    search.oninput=()=>{query=search.value;limit=16;draw()};
    content.append(toggle('Défilement automatique',d.rotate,v=>{d.rotate=v;apply('playlist','hero')}),title,chosen,results,search,list);draw();
  }
  function appearance(){
    const current=window.__orbitThemeBoot.current().tokens;
    const activeLook=d.base===base&&d.look;
    const look={...(activeLook||{bg:current['--bg'],accent:current['--accent'],opacity:86,motion:'cinema'})};
    const enable=()=>{d.look=look;d.base=base;apply('palette','hero');tell('Aperçu du thème personnel')};
    const presets=node('div','hs-presets');
    const change=(v,label='')=>{tell('');d.look=v;d.base=v?base:'';name=label;apply('palette','hero');render()};
    for(const [label,bg,accent,opacity] of [['Encre','#10141d','#b0c9ff',80],['Sauge','#17201d','#b4debd',74],['Sable','#f3eee5','#8c472f',90]]){
      const b=button(label,()=>change({bg,accent,opacity,motion:look.motion}),'hs-sample');
      b.style.setProperty('--swatch',bg);b.style.setProperty('--spot',accent);presets.append(b);
    }
    content.append(presets);
    for(const [k,label] of [['bg','Fond'],['accent','Accent']]){
      const input=node('input');input.type='color';input.value=look[k];input.oninput=()=>{look[k]=input.value;enable()};content.append(field(label,input));
    }
    const slider=node('input');slider.type='range';slider.min=30;slider.max=100;slider.value=look.opacity;
    const range=field('Opacité · '+look.opacity+' %',slider);slider.oninput=()=>{look.opacity=+slider.value;range.firstChild.textContent='Opacité · '+slider.value+' %';enable()};
    const motion=choice('Animations',{cinema:'Cinéma',quick:'Rapides',still:'Aucune'},look.motion,v=>{look.motion=v;enable()});
    const input=node('input','hs-search');input.maxLength=36;input.value=name;input.placeholder='Nom du thème';input.setAttribute('aria-label',input.placeholder);input.oninput=()=>{name=input.value};
    const add=button('Ajouter',()=>{
      const v=named({...look,name});if(!v){tell('Choisis un nom pour le thème.');input.focus();return}
      if(d.themes.some(t=>norm(t.name)===norm(v.name))){tell('Ce nom existe déjà. Choisis un autre nom.');return}
      if(d.themes.length>=16){tell('La collection contient déjà 16 thèmes.');return}
      d.themes.unshift(v);change(look,v.name);tell('Thème ajouté. Enregistre pour le conserver.');
    });
    const create=node('div','hs-create');create.append(input,add);
    const file=node('input');file.type='file';file.accept='.json';file.hidden=true;
    file.onchange=async()=>{
      try{
        const f=file.files[0];if(!f)return;if(f.size>8192)throw Error();
        const theme=parseTheme(await f.text());if(!theme)throw Error();
        if(!active)return;change(theme,theme.name);tell('Thème importé en aperçu. Ajoute-le à ta collection pour le garder.');
      }catch{tell('Fichier de thème Orbit invalide.')}finally{file.value=''}
    };
    const tools=node('div','hs-io');
    tools.append(button('Importer',()=>file.click(),'hs-link'),button('Exporter',()=>{
      const theme=named({...look,name:name.trim()||'Mon thème'});
      const url=URL.createObjectURL(new Blob([JSON.stringify({format:'orbit.desktop.theme',version:1,theme},null,2)],{type:'application/json'}));
      const link=node('a');link.download='Orbit-'+(norm(theme.name)||'theme')+'.json';link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    },'hs-link'),file);
    content.append(range,field('Animations',motion),button('Revenir au thème d’origine',()=>{change(null);tell('Thème d’origine rétabli en aperçu.')},'hs-link'),node('h3','','Mes thèmes'),create,tools);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)content.append(node('p','','Les animations sont désactivées dans les réglages du système.'));
    for(const theme of d.themes){
      const row=node('div','hs-item'),b=button(theme.name,()=>change(theme,theme.name),'hs-saved');
      b.style.setProperty('--swatch',theme.bg);b.style.setProperty('--spot',theme.accent);
      row.append(b,symbol('close','Supprimer '+theme.name,()=>{d.themes=d.themes.filter(t=>t!==theme);render();tell('Retiré de la collection. Annuler rétablit les réglages précédents.')}));content.append(row);
    }
  }
  function render(){
    tabs.style.setProperty('--tab',section);
    [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(section===i)));
    content.replaceChildren();[layout,feature,appearance][section]();
  }
  ['Accueil','À l’affiche','Thèmes'].forEach((label,i)=>tabs.append(button(label,()=>{
    if(section===i)return;
    const dx=i>section?6:-6;section=i;tell('');render();content.scrollTop=0;apply('motion','hero');
    if(!reduced())content.animate([{opacity:.35,transform:'translateX('+dx+'px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
  })));
  modal.toggleAttribute('data-still',reduced());render();document.body.append(modal);modal.showModal();tabs.children[initial].focus();
  if(!reduced())modal.animate([{opacity:0,transform:'translateX(26px)'},{opacity:1,transform:'none'}],{duration:270,easing:'cubic-bezier(.22,1,.36,1)'});
  return ()=>{active=false;modal.close();modal.remove()};
}
