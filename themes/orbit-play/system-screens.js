window.createOrbitSystemScreens=function(api,root,nav){
  const names=['boot','signin','profile','settings','display','mediaHub','search','avatar','wps','welcomeSettings'];
  let featuredId,searchTerm='',searchKind='games';
  function read(key){try{return localStorage.getItem('orbit-console-'+key)!=='off';}catch{return true;}}
  function wpsEnabled(){
    try{return localStorage.getItem('orbit-console-wps')==='on';}catch{return false;}
  }
  function node(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;}
  function button(title,action,cls){const b=node('button',title,cls);b.type='button';b.onclick=action;return b;}
  function heading(title){root.append(node('h2',title));}
  function row(title,value,action){
    const b=button(title,action,'bs-system-row');b.append(node('small',value));root.append(b);return b;
  }
  function toggle(title,key){
    const b=row(title,'',()=>{const next=b.getAttribute('aria-pressed')!=='true';try{localStorage.setItem('orbit-console-'+key,next?'on':'off');}catch{}paint(next);});
    function paint(on){b.lastElementChild.textContent=on?'Activé':'Désactivé';b.setAttribute('aria-pressed',String(on));}
    paint(read(key));
  }
  function drawMedia(){
    const films=api.media(),title=node('h2'),hero=node('section',null,'bs-media-hero'),art=node('img'),rail=node('nav',null,'bs-media-rail');
    art.alt='';hero.append(art,title);root.append(hero,rail);
    function preview(f){featuredId=f.id;title.textContent=f.title;art.hidden=!f.poster;if(f.poster)art.src=f.poster;}
    art.onerror=()=>{art.hidden=true;};
    const collection=button('Collection',()=>nav.enter('media'));rail.append(collection);
    for(const film of films.slice(0,10)){
      const b=button('',()=>nav.film(film.id));b.setAttribute('aria-label',film.title);
      if(film.poster){const img=node('img');img.alt='';img.src=film.poster;b.append(img);}else b.textContent=film.title;
      b.onfocus=b.onpointerenter=()=>preview(film);rail.append(b);
    }
    if(films.length)preview(films.find(f=>f.id===featuredId)||films[0]);else {title.textContent='Films et séries';art.hidden=true;}
  }
  function drawSearch(){
    const input=node('input'),tabs=node('nav'),results=node('div',null,'bs-search-results');
    heading('Rechercher');input.type='search';input.placeholder='Jeux, films et séries';input.setAttribute('aria-label',input.placeholder);input.value=searchTerm;
    root.append(input,tabs,results);
    const clean=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('fr');
    function refresh(){
      searchTerm=input.value;const games=searchKind==='games',items=games?api.catalogue():api.media();
      [...tabs.children].forEach((tab,i)=>tab.setAttribute('aria-pressed',String(games===(i===0))));
      results.replaceChildren();
      for(const item of items.filter(it=>clean(games?it.n:it.title).includes(clean(searchTerm)))){
        const title=games?item.n:item.title,b=button('',games?()=>nav.enter('portal',item):()=>nav.film(item.id));
        b.dataset.searchId=searchKind+':'+item.id;
        const img=node('img');img.alt='';img.loading='lazy';if(games)api.tileArt(img,item,()=>api.art(img,title,true));else if(item.poster)img.src=item.poster;else img.hidden=true;
        b.append(img,node('span',title));results.append(b);
      }
      if(!results.childElementCount)results.append(node('p','Aucun résultat.'));
    }
    for(const [label,kind] of [['Jeux','games'],['Médias','media']]){
      tabs.append(button(label,()=>{searchKind=kind;refresh();}));
    }
    input.oninput=refresh;refresh();root.append(button('Retour',nav.back,'bs-system-back'));
  }
    function avatarKey(id){return 'orbit-console-avatar-'+String(id);}
    function avatar(id,label){
      const disc=node('span',label.trim().slice(0,1).toLocaleUpperCase('fr')||'O','bs-profile-disc');
      let game;try{game=api.games().find(g=>String(g.id)===localStorage.getItem(avatarKey(id)));}catch{}
      if(game){const img=node('img');img.alt='';api.art(img,game.n,true);disc.append(img);}
      return disc;
    }
  function show(screen){
    root.replaceChildren();
    const profile=api.profile(),name=profile.name;
    if(screen==='boot'||screen==='signin'){
      heading(screen==='boot'?'Orbit':'Bienvenue sur Orbit');
      if(screen==='boot'){
        const b=button('',()=>nav.enter('signin'),'bs-enter-profile');b.append(node('span','O','bs-profile-disc'),node('b','Appuyez pour commencer'));root.append(b);
      }else{
        const group=node('div',null,'bs-signin-choices');root.append(group);
        const profiles=[...(profile.profiles||[])].sort((a,b)=>Number(b.id===profile.active)-Number(a.id===profile.active));
        for(const p of profiles.length?profiles:[{id:profile.active,name}]){
          const b=button('',()=>{if(p.id!==profile.active)api.selectProfile(p.id);nav.home();},'bs-enter-profile');b.append(avatar(p.id,p.name),node('b',p.name));group.append(b);
        }
      }return;
    }
    if(screen==='mediaHub'){drawMedia();return;}
    if(screen==='welcomeSettings'){nav.welcomeSettings(root);root.append(button('Retour',nav.back,'bs-system-back'));return;}
    if(screen==='search'){drawSearch();return;}
    if(screen==='profile'){
      root.append(avatar(profile.active,name));heading(name);const stats=api.welcomeStats(),cards=node('div',null,'bs-profile-tiles');
      for(const [label,value,target] of [['Bibliothèque',stats.games,'library'],['Temps de jeu',stats.hours,'library'],['Trophées',stats.scores?stats.won+' / '+stats.total:'—','collectionTrophies']]){
        const b=target==='library'&&label==='Temps de jeu'?node('section'):button('',()=>nav.enter(target));
        b.append(node('strong',String(value)),node('span',label));cards.append(b);
      }root.append(cards);row('Modifier l’avatar','',()=>nav.enter('avatar'));
    }else if(screen==='avatar'){
      heading('Avatar');const choices=node('div',null,'bs-avatar-grid');root.append(choices);
      for(const g of [null,...api.games()]){
        const b=button('',()=>{try{if(g)localStorage.setItem(avatarKey(profile.active),String(g.id));else localStorage.removeItem(avatarKey(profile.active));}catch{}nav.back();});
        let current=null;try{current=localStorage.getItem(avatarKey(profile.active));}catch{}
        b.setAttribute('aria-pressed',String(g?current===String(g.id):!current));
        b.setAttribute('aria-label',g?.n||'Initiale du profil');if(g){const img=node('img');img.alt='';api.art(img,g.n,true);b.append(img);}else b.textContent=name.slice(0,1);
        choices.append(b);
      }
    }else if(screen==='wps'){
      heading('WPS5');
      const layout=row('Interface WPS5','',()=>{const on=!wpsEnabled();try{localStorage.setItem('orbit-console-wps',on?'on':'off');}catch{}nav.layout(on);paint(on);});
      function paint(on){layout.lastElementChild.textContent=on?'Activée':'Désactivée';layout.setAttribute('aria-pressed',String(on));}
      paint(wpsEnabled());
      const file=node('input'),message=node('p');file.type='file';file.accept='.json,application/json';file.hidden=true;message.setAttribute('role','status');
      row('Importer les titres de WPS5','database.json',()=>file.click());root.append(file,message);
      file.onchange=async()=>{
        const selected=file.files[0];if(!selected)return;
        try{
          if(selected.size>32*1024*1024)throw Error('Le fichier dépasse 32 Mo.');
          const db=JSON.parse((await selected.text()).replace(/^\uFEFF/,''));
          if(!Array.isArray(db.games))throw Error('Ce fichier ne contient pas de catalogue WPS5.');
          const titles=[...new Set(db.games.map(g=>typeof g?.title==='string'?g.title.replace(/[\r\n]+/g,' ').trim():'').filter(Boolean))];
          if(!titles.length)throw Error('Aucun titre de jeu dans ce catalogue.');
          if(!root.contains(file))return;
          nav.importTitles(titles);
        }catch(error){message.textContent=error instanceof SyntaxError?'Fichier JSON illisible.':error.message;}
        file.value='';
      };
    }else if(screen==='settings'){
      heading('Paramètres');row('Bienvenue','Fond et widgets',()=>nav.enter('welcomeSettings'));row('Son','Volume et ambiance',()=>nav.enter('sound'));row('Écran et démarrage','Affichage',()=>nav.enter('display'));row('Utilisateur',name,()=>nav.enter('profile'));row('WPS5','Interface et catalogue',()=>nav.enter('wps'));
      row('Centre de contrôle','F1',nav.center);row('Quitter Big Screen','Orbit Play',nav.exit);
    }else{
      heading('Écran et démarrage');toggle('Écran de bienvenue au démarrage','boot');
      const motion=row('Animations','',()=>{nav.setMotion(!nav.motionSetting());paintMotion();});
      function paintMotion(){motion.lastElementChild.textContent=nav.motionSetting()?'Réduites':'Suivre Windows';motion.setAttribute('aria-pressed',String(nav.motionSetting()));}
      paintMotion();
    }
    root.append(button('Retour',nav.back,'bs-system-back'));
  }
  return {has:s=>names.includes(s),show,avatar,wpsEnabled,bootEnabled:()=>read('boot')};
};
