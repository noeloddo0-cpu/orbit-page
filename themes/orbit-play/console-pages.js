window.createOrbitConsolePages = function(api,sound,openGame) {
  const get=id=>document.getElementById(id), body=get('bs-page-body');
  const labels={collectionTrophies:'Trophées',trophies:'Trophées',activity:'Activité',about:'À propos',sound:'Son'};
  let revision=0;
  function element(tag,text){const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;}
  function date(value){
    const n=Number(value), d=new Date(n && n<1e11 ? n*1000 : n||value);
    return !value || !Number.isFinite(+d)?'Date inconnue':d.toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'});
  }
  function activity(game){
    const {hours,last,rows,format}=api.activity(game);
    body.append(element('h3',hours+' de jeu'),element('p',last?'Dernière partie · '+date(last):'Dernière partie inconnue'));
    const list=element('div');list.className='bs-records';body.append(list);
    for(const s of rows){const row=element('article');row.tabIndex=0;row.append(element('b',s.dated===false?'Session sans date':date(s.start)),element('small',format(s.minutes??Math.round(s.durationMs/60000))));list.append(row);}
    if(!rows.length)list.append(element('p','Aucune session enregistrée.'));
  }
  function audioSettings(){
    const source=element('p'),updateSource=()=>{source.textContent='Navigation · '+sound.packName+'　/　Accueil · '+sound.musicName;};
    body.append(source);updateSource();sound.ready().then(updateSource);
    for(const [key,label] of [['effects','Effets de navigation'],['ambient','Musique des jeux et de l’accueil']]){
      const row=element('div'),title=element('label',label),slider=element('input'),value=element('output'),preview=element('button','Aperçu');
      row.className='bs-volume';slider.type='range';slider.min=0;slider.max=100;slider.step=5;slider.value=sound.levels[key];slider.id='bs-volume-'+key;title.htmlFor=slider.id;
      function update(){sound.set(key,+slider.value);value.textContent=slider.value+' %';}
      value.textContent=slider.value+' %';slider.oninput=update;preview.onclick=()=>sound.preview(key);row.append(title,slider,value,preview);body.append(row);
    }
  }
  async function show(page,game,restore){
    const rev=++revision;
    get('bs-page-title').textContent=labels[page];get('bs-page-game').textContent=page==='sound'?'Big Screen':game?.n||'';body.replaceChildren();
    if(page==='collectionTrophies'){await window.orbitTrophyViews.collection(body,api,openGame,()=>rev===revision);return;}
    if(page==='sound'){audioSettings();return;}
    if(page==='activity'){activity(game);return;}
    const loading=element('p',page==='about'?'Chargement de la fiche…':'Chargement des trophées…');
    loading.setAttribute('role','status');body.append(loading);
    let result;try{result=await (page==='about'?api.metadata(game):api.trophies(game));}catch{}
    if(rev!==revision)return;
    body.replaceChildren();
    function retry(){
      const button=element('button','Réessayer');button.type='button';
      button.onclick=()=>{
        get('bs-page-back').focus({preventScroll:true});
        const request=show(page,game),attempt=revision;
        request.then(()=>{
          if(attempt===revision && document.activeElement===get('bs-page-back'))body.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
        });
      };
      body.append(button);
    }
    if(page==='trophies'){
      window.orbitTrophyViews.detail(body,api,game,result,date,restore);
      if(!result?.ok && api.heroId(game))retry();
      return;
    }
    const meta=result||{},facts=[meta.genres?.join(' · '),meta.developers?.join(', '),meta.releaseDate].filter(Boolean);
    if(facts.length)body.append(element('h3',facts.join('   /   ')));
    body.append(element('p',meta.description || (facts.length?'':'Aucune information disponible pour ce jeu.')));
    if(!result)retry();
  }
  return {show,clear(){revision++;body.replaceChildren();}};
};
