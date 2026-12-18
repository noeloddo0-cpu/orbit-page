// Films & séries. The catalogue and all mutations stay with Orbit.
(() => {
  const paths = {
    back: 'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', arrow:'M4 12h16m-6-6 6 6-6 6',
    search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
    plus:'M12 4v16M4 12h16', close:'M6 6l12 12M6 18 18 6',
    star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1z',
    bookmark:'M6 3h12v18l-6-4-6 4z', chart:'M5 20V10m7 10V4m7 16v-7',
    edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4', dots:'M5 12h.2M12 12h.2M19 12h.2',
    shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3',
    film:'M3 4h18v16H3zM7 4v16m10 0V4M3 9h4m-4 6h4m10-6h4m-4 6h4',
    sort:'M6 4v16m-4-4 4 4 4-4M12 5h10M12 10h7m-7 5h4',
    down:'M6 9l6 6 6-6', clock:'M12 7v5l4 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  }
  const element=(tag,cls,text)=>{
    const el=document.createElement(tag)
    if(cls)el.className=cls
    if(text!=null)el.textContent=text
    return el
  }
  function icon(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('aria-hidden','true')
    svg.classList.add('oc-'+name)
    const p=document.createElementNS(svg.namespaceURI,'path')
    p.setAttribute('d',paths[name])
    svg.append(p)
    return svg
  }
  function button(label,cls,action,symbol,visible=true){
    const b=element('button',cls)
    b.type='button'
    if(symbol)b.append(icon(symbol))
    if(visible)b.append(label)
    else {b.title=label;b.setAttribute('aria-label',label)}
    b.onclick=action
    return b
  }
  const press=(b,val)=>b.setAttribute('aria-pressed',String(val))
  const names={home:'Accueil',all:'Collection',film:'Films',series:'Séries',watchlist:'À voir',diary:'Journal'}
  const states={watching:'En cours',watched:'Vu',watchlist:'À voir'}
  const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
  const date=(s,options)=>new Date(s+'T12:00:00').toLocaleDateString('fr-FR',options)
  const rating=x=>Number(x.rating).toLocaleString('fr-FR')
  const progress=x=>x.type==='series'&&x.status==='watching'&&x.season?
    'Saison '+x.season+(x.episode?' · Épisode '+x.episode:' vue'):states[x.status]
  const time=x=>x.runtime>=60?Math.floor(x.runtime/60)+' h'+(x.runtime%60?' '+String(x.runtime%60).padStart(2,'0'):''):x.runtime+' min'
  // Optional editorial crops, tied to the exact artwork rather than the title.
  const crops=new Map([
    ['scaiAT7I2KZ2GAeMvoU6Ro1515J.jpg',11],['PgK9d0vegvPCx92b7c15sk4x8h.jpg',28],
    ['5KIj6aioW1UtUT1IV0qqW5iZbNH.jpg',44],['nkWXW5blXGmOEoDejRgy83sSb6T.jpg',39],
    ['qWD9E0Wgn8w6nMMutCNFAUiSHrX.jpg',11]
  ])
  const art=x=>x.poster?.split('/').pop()
  function image(item,large=false){
    const img=element('img')
    img.alt='';img.referrerPolicy='no-referrer';img.decoding='async'
    if(!large)img.loading='lazy'
    const original=item.poster
    img.onload=()=>img.classList.add('oc-loaded')
    img.onerror=()=>{if(img.getAttribute('src')!==original)img.src=original
      else {img.parentElement?.classList.add('oc-missing');img.remove()}}
    img.src=large?original.replace('image.tmdb.org/t/p/w500/','image.tmdb.org/t/p/original/'):original
    return img
  }
  function shuffle(list){
    const arr=list.slice()
    for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}
    return arr
  }

  window.createOrbitCinema=(root,api)=>{
    let items=[],tab='home',state='',query='',sort='recent',index=0,selection=[],listIds=[],signature=''
    const el=element,ui=el('div','oc'),top=el('div','oc-top'),nav=el('nav'),actions=el('div','oc-actions')
    const content=el('div','oc-content'),tools=el('div','oc-tools'),results=el('div'),menu=el('div','oc-menu')
    nav.setAttribute('aria-label','Films et séries')
    function go(key){
      query='';field.value='';state='';root.scrollTop=0;menu.hidden=true
      api.select(key)
    }
    const brand=button('Orbit Cinéma','oc-brand',api.back,null,false)
    brand.title='Retour au menu Orbit';brand.setAttribute('aria-label',brand.title)
    const mark=el('img');mark.src=api.icon;mark.alt=''
    brand.append(mark,el('b',null,'Orbit'),el('span',null,'Cinéma'))
    for(const [key,name] of Object.entries(names)){
      const b=button(name,'',()=>go(key));b.dataset.section=key;nav.append(b)
    }
    const field=el('input');field.type='search';field.placeholder='Rechercher un titre…';field.setAttribute('aria-label','Rechercher un titre')
    field.oninput=()=>{query=clean(field.value);renderList()}
    const search=button('Rechercher','oc-round',()=>{if(tab==='home')go('all');root.scrollTop=0;field.focus();field.select()},'search',false)
    const add=button('Ajouter','oc-add',()=>api.edit(),'plus')
    add.setAttribute('aria-label','Ajouter un titre')
    const more=button('Options','oc-round',()=>{menu.hidden=!menu.hidden;more.setAttribute('aria-expanded',String(!menu.hidden))},'dots',false)
    menu.hidden=true
    if(api.posters)menu.append(api.posters)
    if(api.settings)menu.append(button('Réglages','',api.settings))
    menu.append(button('Menu principal','',api.back,'back'))
    actions.append(search)
    if(api.stats)actions.append(button('Statistiques','oc-round',api.stats,'chart',false))
    actions.append(add,more,menu)
    top.append(brand,nav,actions)
    ui.append(top)
    if(api.discord)ui.append(api.discord)
    ui.append(content)
    if(api.credit)ui.append(api.credit)
    root.prepend(ui)
    root.classList.add('oc-active')
    function hideMenu(){menu.hidden=true;more.setAttribute('aria-expanded','false')}
    document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!more.contains(e.target)&&!menu.contains(e.target))hideMenu()})
    menu.addEventListener('click',hideMenu)
    ui.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!menu.hidden){e.stopPropagation();hideMenu();more.focus()}
      else if(e.key==='Escape'&&e.target===field){e.stopPropagation();field.value='';field.oninput();search.focus()}
    })
    root.addEventListener('scroll',()=>top.classList.toggle('oc-solid',root.scrollTop>25),{passive:true})
    const bar=el('label','oc-searchbar');bar.append(icon('search'),field)
    const select=el('select');select.setAttribute('aria-label','Trier les titres')
    for(const [k,v] of Object.entries({recent:'Ajouts récents',title:'Titre',year:'Année',rating:'Ma note'})){
      const o=el('option','',v);o.value=k;select.append(o)
    }
    select.onchange=()=>{sort=select.value;renderList()}
    const sortby=el('label','oc-sortby');sortby.append(icon('sort'),select,icon('down'))
    const filters=el('div','oc-states'),count=el('span','oc-total'),heading=el('h1')
    const intro=el('div','oc-intro');intro.append(heading,count)
    tools.append(filters,bar,sortby)
    function poster(x){
      const cover=el('span','oc-art')
      cover.append(el('span','oc-noart',x.title))
      if(x.poster)cover.append(image(x))
      return cover
    }
    function card(x){
      const b=button(x.title,'oc-card',()=>api.view(x,b),null,false)
      b.dataset.filmId=x.id;b.removeAttribute('title')
      const row=el('span','oc-sub')
      row.append(el('span',null,x.year|| (x.type==='series'?'Série':'Film')))
      if(x.rating>0){const r=el('span','oc-rating',rating(x));r.prepend(icon('star'));row.append(r)}
      else if(x.status==='watching')row.append(el('span',null,x.episode?'S'+x.season+' · E'+x.episode:progress(x)))
      b.append(poster(x),el('span','oc-title',x.title),row)
      return b
    }
    const observer=new ResizeObserver(entries=>entries.forEach(({target})=>target.updatePages?.()))
    function section(name,all,key){
      const part=el('section','oc-section'),head=el('div','oc-heading'),rail=el('div','oc-rail')
      head.append(el('h2','',name))
      if(key!=='watching'){
        const controls=el('div','oc-pages')
        for(const [n,sym,label] of [[-1,'back','Précédents'],[1,'right','Suivants']]){
          controls.append(button(label,'oc-round',()=>rail.scrollBy({left:n*rail.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}),sym,false))
        }
        head.append(controls)
        function updatePages(){
          controls.hidden=rail.scrollWidth<=rail.clientWidth+1
          controls.firstChild.disabled=rail.scrollLeft<2
          controls.lastChild.disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2
        }
        rail.onscroll=updatePages
        observer.observe(rail)
        rail.updatePages=updatePages
      }
      if(all){const b=button('Tout voir','oc-link',()=>{
          go(key==='watching'?'all':key)
          if(key==='watching'){state='watching';renderList()}
        });b.append(icon('right'));head.append(b)}
      part.append(head,rail);content.append(part)
      return {head,rail}
    }
    function resume(x){
      const b=button(x.title,'oc-resume',()=>api.view(x,b),null,false)
      const copy=el('span','oc-copy')
      copy.append(el('strong','',x.title),el('span','',progress(x)))
      if(x.poster){
        const art=image(x)
        art.style.objectPosition='center '+(x.poster.endsWith('7KyuCBjxsr4sNQga16DcN9ccEyf.jpg')?'22%':'52%')
        b.append(art)
      }
      b.append(copy,icon('right'))
      return b
    }
    function drawHero(stage,picks){
      const x=picks[index],layer=el('div','oc-scene'),text=el('div','oc-hero-copy')
      if(x.poster){
        const crop=crops.get(art(x))
        layer.classList.toggle('oc-framed',crop===undefined)
        const picture=image(x,true);picture.style.objectPosition='center '+(crop??38)+'%'
        layer.append(picture)
      }
      const label=el('div','oc-kicker',x.status==='watchlist'?'La sélection du soir':states[x.status])
      const h=el('h1',x.title.length>23?'oc-long':'',x.title)
      const facts=el('div','oc-facts')
      for(const value of [x.year,x.type==='series'?'Série':'Film',x.runtime?time(x):null,...(x.genres||[]).slice(0,2)])if(value)facts.append(el('span','',value))
      const controls=el('div','oc-row')
      const open=button('Voir la fiche','oc-primary',()=>api.view(x,open))
      open.append(icon('arrow'))
      controls.append(open,button('Mon suivi','oc-secondary',()=>api.edit(x),'edit'))
      text.append(label,h,facts,controls)
      layer.append(text)
      stage.querySelectorAll('.oc-scene').forEach(old=>{
        if(old.classList.contains('oc-leave'))old.remove()
        else{old.inert=true;old.classList.add('oc-leave');setTimeout(()=>old.remove(),450)}
      })
      stage.prepend(layer)
      stage.querySelectorAll('.oc-dots button').forEach((b,i)=>press(b,index===i))
    }
    function makeHero(picks){
      if(!picks.length)return
      const stage=el('section','oc-hero'),step=el('div','oc-step'),dots=el('div','oc-dots')
      function jump(n){index=(n+picks.length)%picks.length;drawHero(stage,picks)}
      picks.forEach((x,i)=>dots.append(button(x.title,'',()=>jump(i),null,false)))
      step.append(dots,button('Précédent','oc-round',()=>jump(index-1),'back',false),button('Suivant','oc-round',()=>jump(index+1),'right',false))
      if(picks.length>1)stage.append(step)
      content.append(stage);jump(index)
    }
    function home(){
      const waiting=items.filter(x=>x.status==='watchlist')
      const pool=waiting.length?waiting:items
      const current=items.filter(x=>x.status==='watching').sort((a,b)=>(b.progressUpdatedAt||b.addedAt||0)-(a.progressUpdatedAt||a.addedAt||0))
      if(!items.length){signature='';content.append(el('div','oc-empty','Ajoute ton premier film ou ta première série pour commencer.'));return}
      const next=JSON.stringify([new Date().toDateString(),!!waiting.length,pool.map(x=>[x.id,art(x)])])
      if(signature!==next){
        signature=next;index=0
        const ordered=[...crops.keys()].map(k=>pool.find(x=>art(x)===k)).filter(Boolean)
        // Rotate the lead feature each day. The spare slots remain open to any poster.
        if(ordered.length){
          const day=(new Date().getDate()-1)%ordered.length
          ordered.push(...ordered.splice(0,day))
        }
        const others=shuffle(pool.filter(x=>x.poster&&!ordered.includes(x)))
        selection=[...new Set([...ordered.slice(0,3),...others.slice(0,2),...ordered.slice(3),...others.slice(2),...pool])].slice(0,5).map(x=>x.id)
        listIds=shuffle(waiting).map(x=>x.id)
      }
      const find=id=>items.find(x=>x.id===id)
      makeHero(selection.map(find).filter(Boolean))
      if(current.length){
        const {rail}=section('Reprendre',current.length>2,'watching')
        rail.classList.add('oc-resumes');rail.append(...current.slice(0,2).map(resume))
      }
      if(waiting.length){
        const {rail,head}=section('Dans ma liste',true,'watchlist')
        function refill(){rail.replaceChildren(...listIds.slice(0,12).map(find).filter(Boolean).map(card))}
        if(waiting.length>1)head.firstChild.after(button('Autre sélection','oc-round',()=>{
          const cut=Math.min(7,Math.ceil(listIds.length/2))
          listIds=[...shuffle(listIds.slice(cut)),...listIds.slice(0,cut)];refill()
        },'shuffle',false))
        refill()
      }
      const recent=items.filter(x=>x.watchedAt||x.watchedDates?.length).sort((a,b)=>lastDate(b).localeCompare(lastDate(a)))
      if(recent.length)section('Vus récemment',true,'diary').rail.append(...recent.slice(0,12).map(card))
      const best=items.filter(x=>x.rating>0).sort((a,b)=>b.rating-a.rating)
      if(best.length)section('Mes meilleures notes').rail.append(...best.slice(0,12).map(card))
    }
    function dates(x){
      const values=(x.watchedDates||[]).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d))
      return [...new Set(values.length?values:x.watchedAt?[x.watchedAt]:[])].sort()
    }
    function lastDate(x){return dates(x).at(-1)||''}
    function diary(list){
      const rows=list.flatMap(x=>dates(x).map(d=>({d,x}))).sort((a,b)=>b.d.localeCompare(a.d))
      count.textContent=rows.length
      let month=''
      for(const {x,d} of rows){
        if(month!==d.slice(0,7)){
          month=d.slice(0,7);results.append(el('h2','oc-month',date(d,{month:'long',year:'numeric'})))
        }
        const b=button(x.title,'oc-entry',()=>api.view(x,b,d),null,false)
        const day=el('span','oc-day',d.slice(-2));day.append(el('small','',date(d,{weekday:'short'})))
        const copy=el('span','oc-copy');copy.append(el('strong','',x.title),el('span','',[x.type==='series'?'Série':'Film',x.year].filter(Boolean).join(' · ')))
        b.append(day,poster(x),copy)
        if(x.rating>0){const score=el('span','oc-rating',rating(x)+' / 5');score.prepend(icon('star'));b.append(score)}
        b.append(icon('right'));results.append(b)
      }
    }
    function seriesCard(x){
      const wrap=el('article','oc-show')
      const b=button(x.title,'oc-portrait',()=>api.view(x,b),null,false)
      b.dataset.filmId=x.id
      b.append(poster(x))
      const copy=el('div','oc-show-info')
      const line=el('span','oc-sub',x.year||'Série')
      if(x.rating>0){const r=el('span','oc-rating',rating(x));r.prepend(icon('star'));line.append(r)}
      const title=button(x.title,'oc-show-title',()=>api.view(x,title))
      const follow=button(progress(x)||'Suivi','oc-follow',()=>api.edit(x),'edit')
      copy.append(line,title,follow)
      wrap.append(b,copy)
      return wrap
    }
    function renderList(){
      const list=items.filter(x=>(tab==='all'||tab==='diary'||x.status===tab||x.type===tab)&&
        (!state||x.status===state)&&(!query||clean(x.title+' '+(x.originalTitle||'')).includes(query)))
      filters.querySelectorAll('button').forEach(b=>press(b,b.dataset.status===state))
      results.replaceChildren();count.textContent=list.length
      if(tab==='diary')diary(list)
      else{
        const cmp={title:(a,b)=>a.title.localeCompare(b.title,'fr'),rating:(a,b)=>b.rating-a.rating,year:(a,b)=>b.year-a.year,recent:(a,b)=>b.addedAt-a.addedAt}
        results.append(...list.sort(cmp[sort]).map(tab==='series'?seriesCard:card))
      }
      if(!results.childElementCount)results.append(el('p','oc-empty',query?'Aucun titre ne correspond à ta recherche.':tab==='diary'?'Aucun visionnage daté.':'Aucun titre dans cette sélection.'))
    }
    function update(data,key){
      items=data
      if(key!==tab){state='';field.value='';query='';root.scrollTop=0}
      tab=key
      const homeTab=tab==='home'
      ui.classList.toggle('oc-home',homeTab)
      for(const b of nav.children)press(b,b.dataset.section===tab)
      observer.disconnect();content.replaceChildren()
      if(homeTab){home();return}
      heading.textContent=names[tab]||states[tab]||'Collection'
      filters.replaceChildren()
      if(['film','series','all'].includes(tab)){
        for(const [s,name] of Object.entries({'':'Tous',watchlist:'À voir',watching:'En cours',watched:'Vus'})){
          const b=button(name,'',()=>{state=s;renderList()})
          b.dataset.status=s;filters.append(b)
        }
      }
      sortby.hidden=tab==='diary'
      results.className=tab==='diary'?'oc-log':tab==='series'?'oc-shows':'oc-grid'
      content.append(intro,tools,results);renderList()
    }
    return {update}
  }
})()
