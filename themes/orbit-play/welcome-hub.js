window.createWelcomeHub=function(api,welcome,openGame){
  const root=document.getElementById('op-big');
  const widgets={recent:'Reprendre',pads:'Manettes','score-widget':'Trophées','library-widget':'Bibliothèque','fav-widget':'Favoris','other-widget':'Jeux récents','time-widget':'Temps de jeu','film-widget':'Films et séries','wps-shortcuts':'Raccourcis'};
  const backgrounds={constellation:'Constellations',winter:'Hiver',recent:'Dernier jeu'};
  const cards=Object.entries(widgets).map(([id,label])=>({id,label,node:welcome.querySelector('.bs-'+id)}));
  let profile,prefs,favKey;
  function load(){
    const key='orbit-welcome-hub-'+api.profile().active;
    if(key===profile)return;
    profile=key;try{prefs=JSON.parse(localStorage.getItem(key))||{};}catch{prefs={};}
    if(!Array.isArray(prefs.hidden))prefs.hidden=[];
  }
  const initialOrder=['recent','time-widget','pads','score-widget','fav-widget','library-widget','other-widget','film-widget','wps-shortcuts'];
  function widgetOrder(){
    return [...new Set([...(Array.isArray(prefs.order)?prefs.order:[]),...initialOrder])].filter(id=>initialOrder.includes(id));
  }
  function rows(id){return prefs.rows?.[id] || (['recent','score-widget','fav-widget'].includes(id)?2:1);}
  function apply(){
    load();
    const bg=prefs.background||'constellation';
    root.dataset.welcomeBackground=bg;
    const recent=api.recent()[0];
    const url=bg==='custom'?prefs.photo:bg==='recent'&&recent?api.images(recent).slice().reverse().find(Boolean):null;
    if(url)root.style.setProperty('--hub-wall','url('+JSON.stringify(url)+')');else root.style.removeProperty('--hub-wall');
    const order=widgetOrder();
    for(const {id,node} of cards){
      node.hidden=prefs.hidden.includes(id);
      node.style.order=order.indexOf(id)+1;
      node.style.setProperty('grid-row','span '+rows(id),'important');
    }
    const favs=api.games().filter(api.isFavorite).slice(0,4),key=JSON.stringify(favs.map(g=>[g.id,...api.images(g)]));
    if(key!==favKey){
      favKey=key;const list=document.getElementById('bs-welcome-fav');list.replaceChildren();
      for(const game of favs){const b=document.createElement('button'),im=new Image();im.alt='';b.title=game.n;api.art(im,game.n,true,null,()=>api.art(im,game.n,false));b.append(im,document.createTextNode(game.n));b.onclick=()=>openGame(game);list.append(b);}
      if(!favs.length)list.textContent='Aucun jeu favori dans le lanceur.';
    }
    document.getElementById('bs-welcome-media').textContent=api.media().length+' titres · Ouvrir';
  }
  function settings(panel){
    load();
    const heading=t=>{const h=document.createElement('h2');h.textContent=t;panel.append(h);};
    function choice(parent,label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;parent.append(b);return b;}
    function group(){const g=document.createElement('div');g.className='hub-choices';panel.append(g);return g;}
    const message=document.createElement('p');message.setAttribute('role','status');
    function save(next){try{localStorage.setItem(profile,JSON.stringify(next));prefs=next;apply();paint();message.textContent='';}catch{message.textContent='Espace insuffisant pour enregistrer ce choix.';}}
    heading('Fond d’écran');const walls=group(),buttons=new Map();
    for(const [id,label] of Object.entries(backgrounds))buttons.set(id,choice(walls,label,()=>save({...prefs,background:id})));
    const custom=choice(walls,'Mon image',()=>save({...prefs,background:'custom'}));buttons.set('custom',custom);
    const file=document.createElement('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';file.hidden=true;panel.append(file);
    choice(walls,'Choisir une image…',()=>file.click());
    file.onchange=async()=>{
      const f=file.files[0];if(!f)return;
      let bitmap;
      try{bitmap=await createImageBitmap(f);const scale=Math.min(1,1600/bitmap.width,1000/bitmap.height),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);if(file.isConnected)save({...prefs,background:'custom',photo:canvas.toDataURL('image/webp',.84)});}
      catch{message.textContent='Impossible de lire cette image.';}finally{bitmap?.close();file.value='';}
    };
    heading('Widgets');const menu=group(),toggles=new Map();
    for(const {id,label} of cards)toggles.set(id,choice(menu,label,()=>save({...prefs,hidden:prefs.hidden.includes(id)?prefs.hidden.filter(x=>x!==id):[...prefs.hidden,id]})));
    function paint(){for(const [id,b] of buttons)b.setAttribute('aria-pressed',String((prefs.background||'constellation')===id));custom.disabled=!prefs.photo;for(const [id,b] of toggles)b.setAttribute('aria-pressed',String(!prefs.hidden.includes(id)));}
    heading('Disposition');const layout=group();
    let selected=widgetOrder()[0];
    const target=choice(layout,'',()=>{const order=widgetOrder();selected=order[(order.indexOf(selected)+1)%order.length];describe();});
    function describe(){target.textContent='Widget · '+widgets[selected];size.textContent='Hauteur · '+rows(selected)+'/3';}
    for(const [label,step] of [['Avancer',-1],['Reculer',1]]){
      choice(layout,label,()=>{const order=widgetOrder(),i=order.indexOf(selected),j=(i+step+order.length)%order.length;order.splice(i,1);order.splice(j,0,selected);save({...prefs,order});describe();});
    }
    const size=choice(layout,'',()=>{save({...prefs,rows:{...prefs.rows,[selected]:rows(selected)%3+1}});describe();});
    describe();panel.append(message);paint();
  }
  return {apply,settings};
};
