(() => {
  const cups=window.orbitCups, tiers=Object.keys(cups.names);
  const number=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1});
  function el(tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    return node;
  }
  function thumb(api,game){
    const box=el('span','tc-cover',game.n.trim().slice(0,1));
    const img=new Image();img.alt='';img.loading='lazy';
    box.append(img);api.tileArt(img,game);
    return box;
  }
  function metals(values){
    const box=el('div','tc-metals');
    for(const tier of tiers){
      const count=values?.[tier];
      const item=el('span');item.title=cups.names[tier]+' Orbit';
      item.append(cups.icon(tier),document.createTextNode(count==null?'—':number.format(count)));
      box.append(item);
    }
    return box;
  }
  function meter(score){
    const box=el('div','tc-meter');
    if(!score?.ok||!score.synced||!score.total){box.textContent='—';box.title='Progression indisponible';return box;}
    const p=score.percent ?? Math.floor(100*score.unlocked/score.total);
    const bar=el('progress');bar.max=100;bar.value=p;bar.setAttribute('aria-label','Progression des trophées');
    box.append(el('span',null,p+' %'),bar);
    return box;
  }
  function stat(label,value){
    const part=el('div','tc-stat');
    part.append(el('small',null,label),el('strong',null,value));
    return part;
  }
  function ranks(score){
    if(!score?.synced)return null;
    if(score.orbitTrophies)return score.orbitTrophies.earned;
    const complete=Number(score.total>0 && score.unlocked===score.total);
    const pending=score.unlocked?null:0;
    return {platinum:complete,gold:pending,silver:pending,bronze:pending};
  }
  async function collection(body,api,openGame,active){
    body.replaceChildren(el('p',null,'Lecture des trophées…'));
    let entries;
    try{entries=await api.trophyCollection();}catch{if(active())body.textContent='La collection de trophées est indisponible.';return;}
    if(!active())return;
    const header=el('header','tc-header'),scores=el('div','tc-scores'),list=el('div','tc-list tc-games');
    header.append(el('h2',null,'Trophées'),scores);
    body.replaceChildren(header,list);
    const records=[];
    function totals(){
      const counts=Object.fromEntries(tiers.map(t=>[t,0]));
      let won=0,known=0;
      for(const {summary:s} of records){
        if(!s?.ok||!s.synced)continue;
        known++;const r=ranks(s);
        won+=s.unlocked+(s.source==="PSN"||s.source==="Orbit"?0:r.platinum);
        for(const t of tiers)counts[t]=counts[t]==null||r[t]==null?null:counts[t]+r[t];
      }
      scores.replaceChildren(stat('Total obtenu',known?number.format(won):'—'),metals(known?counts:null));
      scores.title='Trophées PlayStation, succès Steam et platines Orbit. Les succès sans rang connu sont inclus dans le total.';
    }
    function paint(record){
      const {summary,stats}=record;
      stats.replaceChildren(meter(summary),metals(ranks(summary)));
    }
    for(const {game,summary} of entries){
      const row=el('button','tc-game');row.type='button';row.dataset.trophyGame=String(game.id);
      const name=el('span','tc-game-name',game.n);name.append(el('small','tc-source',summary?.platform||'Steam'));
      const stats=el('span','tc-row-stats');row.append(thumb(api,game),name,stats);
      row.onclick=()=>openGame(game.psnScore?game:{...game,steamTrophyRow:true});
      const record={game,summary,stats,row};records.push(record);paint(record);list.append(row);
    }
    totals();
    const empty=()=>{if(!list.children.length)list.append(el('p','tc-empty','Aucun jeu avec des trophées Steam disponibles dans ta bibliothèque.'));};
    empty();
    const pending=records.filter(r=>!r.summary || (!['PSN','Orbit'].includes(r.summary.source) && r.summary.synced && r.summary.unlocked>0));
    let index=0;
    async function enrich(){
      while(active() && index<pending.length){
        const rec=pending[index++];
        let result;try{result=await api.steamTrophies(rec.game);}catch{}
        if(!active())return;
        if(result?.ok){rec.summary=result;if(!result.total)rec.row.remove();else paint(rec);totals();empty();}
      }
    }
    // The local summary appears immediately. Fetch missing ranks with bounded concurrency.
    for(let worker=0;worker<Math.min(3,pending.length);worker++)void enrich();
  }
  function inspectTrophy(body,row,game){
    if(body.querySelector('.tc-inspect'))return;
    const panel=el('dialog','tc-inspect'),name=row.querySelector('.tc-copy b').textContent;
    panel.setAttribute('aria-label',name);
    const close=el('button',null,'Retour');close.type='button';close.autofocus=true;
    const copy=el('section');
    copy.append(el('small',null,game.n),el('h2',null,name));
    const meta=el('div','tc-inspect-meta');
    for(const node of row.querySelectorAll('.tc-tier,.tc-date'))meta.append(node.cloneNode(true));
    copy.append(meta);
    for(const node of row.querySelectorAll('.tc-description,.tc-copy small')){
      if(node.textContent)copy.append(node.cloneNode(true));
    }
    panel.append(row.querySelector('.tc-art').cloneNode(true),copy,close);
    const dismiss=()=>{
      panel.close();panel.remove();
      if(row.isConnected)row.focus({preventScroll:true});
    };
    close.onclick=dismiss;
    panel.oncancel=e=>{e.preventDefault();e.stopPropagation();dismiss();};
    body.append(panel);panel.showModal();
  }
  function detail(body,api,game,result,formatDate,restore){
    const header=el('header','tc-header'),name=el('div','tc-heading');
    if(api.art)name.append(thumb(api,game));
    name.append(el('h2',null,game.n));header.append(name);body.replaceChildren(header);
    if(!result?.ok||!result.total){
      body.append(el('p','tc-empty',result?.ok?'Ce jeu ne propose aucun trophée.':'Les données de trophées sont indisponibles pour ce jeu.'));return;
    }
    const known=result.synced===true, scores=el('div','tc-scores'),progress=stat('Progression','');
    progress.lastChild.replaceWith(meter(result));
    scores.append(progress,stat('Obtenus',known?result.unlocked+'/'+result.total:'—'),metals(ranks(result)));header.append(scores);
    if(result.source==='PSN'){
      scores.title='Trophées PlayStation · '+result.platform;
      body.append(el('p','tc-empty',result.platform+' · Le relevé contient les compteurs par métal. Le détail de chaque trophée est indisponible.'));
      return;
    }
    scores.title=result.source==='Orbit'?'Progression de ta liste personnelle.':'Progression Steam. Le platine Orbit récompense la totalité des succès du jeu.';
    const items=[...(result.achievements||[])].sort((a,b)=>a.group-b.group||a.index-b.index);
    const platinum=result.source!=='Orbit' && result.orbitTrophies && {title:'Platine Orbit',description:'Obtenir tous les succès Steam de ce jeu.',tier:'platinum',unlocked:!!result.orbitTrophies.earned.platinum};
    if(platinum)items.unshift(platinum);
    const controls=el('div','tc-controls'),filters=el('nav'),sort=el('button','tc-sort'),list=el('div','tc-list tc-achievements');
    filters.setAttribute('aria-label','Afficher les trophées');controls.append(filters,sort);body.append(controls,list);
    let filter=known?restore?.filter??0:0,order=restore?.order??0;
    const keys=new Map(items.map((item,index)=>[item,item===platinum?'orbit:platinum':item.id!=null?'id:'+item.id:item.apiName?'api:'+item.apiName:'index:'+index]));
    const orders=['Ordre du jeu','Date d’obtention','Rareté'];
    function draw(){
      list.dataset.filter=String(filter);list.dataset.order=String(order);
      sort.textContent='Tri · '+orders[order];
      Array.from(filters.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===filter)));
      const rows=items.filter(t=>!filter||(filter===1? t.unlocked:!t.unlocked));
      if(order===1)rows.sort((a,b)=>(b.unlockTime||0)-(a.unlockTime||0));
      if(order===2)rows.sort((a,b)=>(a.globalPercent??101)-(b.globalPercent??101));
      const fragment=document.createDocumentFragment();
      for(const t of rows){
        const secret=t.hidden&&(!known||!t.unlocked), row=el('article','tc-achievement');row.tabIndex=0;
        row.dataset.achievement=keys.get(t);
        const art=el('span','tc-art');
        const src=secret?cups.hiddenImage:(!known||!t.unlocked?t.iconGray:t.icon)||t.icon;
        if(src){const img=new Image();img.loading='lazy';img.alt='';img.src=src;img.onerror=()=>{if(t.tier && !secret)img.replaceWith(cups.icon(t.tier));else img.hidden=true;};art.append(img);}
        else if(t.tier)art.append(cups.icon(t.tier));
        const copy=el('div','tc-copy');
        copy.append(el('b',null,secret?'Trophée masqué':t.title||'Trophée'));
        if(t.tier){const tier=el('span','tc-tier',cups.names[t.tier]);tier.prepend(cups.icon(t.tier));copy.append(tier);}
        if(!secret && Number.isFinite(t.globalPercent))copy.append(el('small',null,number.format(t.globalPercent)+' % des joueurs Steam'));
        if(!t.tier && !Number.isFinite(t.globalPercent))copy.append(el('small',null,'Rareté indisponible'));
        row.append(art,copy,el('small','tc-date',!known?'Statut inconnu':t.unlocked?(t.unlockTime?formatDate(t.unlockTime):'Obtenu'):'À débloquer'),
          el('p','tc-description',secret?'Continue à jouer pour le découvrir.':t.description||''));
        if(result.source==='Orbit' && !t.automatic){
          const action=el('button',null,t.unlocked?'Annuler le déblocage':'Débloquer');
          action.type='button';
          action.onclick=async()=>{
            if(list.inert)return;
            list.inert=true;
            try{
              await api.togglePersonalTrophy(game,t.id);
              const next=await api.trophies(game);
              if(!list.isConnected)return;
              const updated=next.achievements.find(item=>item.id===t.id);
              Object.assign(t,updated);
              progress.lastChild.replaceWith(meter(next));
              scores.replaceChildren(progress,stat('Obtenus',next.unlocked+'/'+next.total),metals(ranks(next)));
              const position=list.scrollTop;
              draw();list.scrollTop=position;
              list.inert=false;
              Array.from(list.querySelectorAll('button')).find(b=>b.dataset.id===t.id)?.focus({preventScroll:true});
            }catch{action.textContent='Réessayer';}
            finally{list.inert=false;}
          };
          action.dataset.id=t.id;
          copy.append(action);
        }
        if(body.closest('#op-big')){
          row.setAttribute('aria-haspopup','dialog');
          row.onclick=e=>{if(!e.target.closest('button'))inspectTrophy(body,row,game);};
          row.onkeydown=e=>{
            if(e.target===row&&(e.key==='Enter'||e.key===' ')){
              e.preventDefault();e.stopPropagation();if(!e.repeat)inspectTrophy(body,row,game);
            }
          };
        }
        fragment.append(row);
      }
      if(!rows.length)fragment.append(el('p','tc-empty',filter===1?'Aucun trophée obtenu.':filter===2?'Tous les trophées sont obtenus.':'Détails indisponibles.'));
      list.replaceChildren(fragment);list.scrollTop=0;
    }
    ['Tous','Obtenus','À débloquer'].forEach((text,i)=>{
      const b=el('button',null,text);b.type='button';b.disabled=!known&&i!==0;b.onclick=()=>{filter=i;draw();};filters.append(b);
    });
    sort.type='button';sort.onclick=()=>{order=(order+1)%orders.length;draw();};draw();
  }
  window.orbitTrophyViews={collection,detail};
})();
