// The old editor records a continuous position. Keep its implicit episodes
// separate from actual dated views, so migration never fabricates activity.
const code=(s,e)=>s+':'+e;
export function episodeState(item,info){
  const lengths=Object.fromEntries(info.seasonList.filter(s=>s.number>0).map(s=>[s.number,s.count]));
  const state=item.episodeState;
  if(state)return {...state,lengths,ended:info.ended};
  const base={};
  for(const [n,count] of Object.entries(lengths)){
    const position=item.season||(item.episode?1:0);
    if(item.status==='watched'||(item.status==='watching'&&Number(n)<=position))
      base[n]=Number(n)===position&&item.status==='watching'&&item.episode?Math.min(item.episode,count):count;
  }
  return {base,lengths,ended:info.ended,skipped:[]};
}

export function seenLookup(item,state){
  const explicit=new Set((item.episodeHistory||[]).map(x=>code(x.s,x.e)));
  const skipped=new Set(state.skipped);
  return (s,e)=>explicit.has(code(s,e))||(e<=state.base[s]&&!skipped.has(code(s,e)));
}

export function markEpisode(item,state,s,e,seen,at=Date.now()){
  const key=code(s,e);
  if(seenLookup(item,state)(s,e)===seen)return item;
  const skipped=new Set(state.skipped);
  const history=item.episodeHistory||[];
  // Removing a mark hides its dated record from statistics. Undo restores
  // the original date, including records from automatic detection.
  const removed={...state.removed};
  let rows=history;
  if(seen){
    skipped.delete(key);
    if(removed[key]){
      rows=[...history,...removed[key]];
      delete removed[key];
    }else if(!(e<=state.base[s]))rows=[...history,{s,e,at}];
  }else{
    if(e<=state.base[s])skipped.add(key);
    const previous=history.filter(x=>x.s===s&&x.e===e);
    if(previous.length)removed[key]=previous;
    rows=history.filter(x=>x.s!==s||x.e!==e);
  }
  const episodeState={...state,removed,skipped:[...skipped]};
  const next={...item,episodeState,episodeHistory:rows,
    progressUpdatedAt:Math.max(at,(item.progressUpdatedAt||0)+1)};
  if(s===0)return next;
  const has=seenLookup(next,episodeState);
  let season=null,episode=null,complete=true;
  // Continue from the first gap, even if a more recent episode was checked.
  for(const [n,count] of Object.entries(state.lengths)){
    if(!count){complete=false;break}
    for(let i=1;i<=count;i++){
      if(!has(+n,i)){complete=false;break}
      season=+n;episode=i;
    }
    if(!complete)break;
  }
  next.season=season;next.episode=episode;
  next.status=complete&&season&&state.ended?'watched':'watching';
  if(next.status==='watched'){
    next.episode=next.season=null;
    if(!next.watchedAt&&!(e<=state.base[s])){
      const date=new Date(at);
      const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
      next.watchedAt=day;next.firstWatchedAt ||= day;
      next.watchedDates=[...new Set([...(item.watchedDates||[]),day])].sort();
    }
  }else if(!season&&!rows.some(x=>x.s>0)&&Object.values(state.base).reduce((sum,n)=>sum+n,0)<=skipped.size){
    next.status='watchlist';
  }
  return next;
}
