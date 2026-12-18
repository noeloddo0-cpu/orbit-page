export const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
export const day=t=>{const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export const key=x=>x.kind+':'+x.id;
export function library(data,index){
  const games=data.games.map(g=>({kind:'game',id:g.id,title:g.n,raw:g,
    genres:[...new Set([...(index[g.n]?.genres||[]),...(g.tags||[])])],
    weight:Math.log2(1+(g.minutes||g.m||0))+(data.favorites.includes(g.id)||data.favorites.includes(norm(g.n))?5:0),at:0}));
  const map=new Map(games.map(g=>[norm(g.title),g]));
  for(const s of data.sessions){
    const g=map.get(norm(s.game));if(g&&s.dated!==false)g.at=Math.max(g.at,+s.end||+s.start||0);
  }
  for(const r of data.recent||[]){
    const g=map.get(norm(r.name));if(g)g.at=Math.max(g.at,+r.at||0);
  }
  const films=data.films.map(f=>({kind:f.type,id:f.id,title:f.title,raw:f,genres:f.genres||[],weight:f.rating>=3?f.rating*2:0,
    at:f.status==='watching'?f.progressUpdatedAt||f.addedAt||1:0}));
  return [...games,...films];
}
export function activity(data,trophies=[]){
  const rows=[];
  for(const x of data.sessions){
    if(x.dated===false||!(x.end>x.start)||!(x.start>0))continue;
    const ms=Number(x.durationMs)>0?Number(x.durationMs):x.minutes>0?x.minutes*60000:x.end-x.start;
    rows.push({title:x.game,kind:'game',at:+x.start,end:+x.end,ms});
  }
  for(const x of data.films){
    if(x.type==='film'){
      for(const date of new Set([...(x.watchedDates||[]),x.watchedAt])){
        if(date&&/^\d{4}-\d\d-\d\d$/.test(date))rows.push({kind:'film',title:x.title,at:+new Date(date+'T00:00:00')});
      }
    }else{
      for(const e of x.episodeHistory||[])if(e.at>0)rows.push({kind:'series',title:x.title,at:+e.at,detail:'S'+e.s+' · E'+e.e});
    }
  }
  for(const t of trophies)if(t.at>0)rows.push({...t,kind:'trophy'});
  return rows.sort((a,b)=>b.at-a.at);
}
// Split sessions at local midnights. Imported all-time totals have no dated activity.
export function summary(rows,start,end,spans){
  const days=new Map(),games=new Map();
  let time=0,films=0,episodes=0,awards=0,longest=0,record='';
  for(const row of rows){
    if(row.at>=end)continue;
    if(row.kind!=='game'){
      if(row.at<start)continue;
      if(row.kind==='film')films++;
      if(row.kind==='series')episodes++;
      if(row.kind==='trophy')awards++;
      continue;
    }
    const a=Math.max(start,row.at),b=Math.min(end,row.end);
    if(!(b>a))continue;
    const rate=row.ms/(row.end-row.at),ms=(b-a)*rate;
    spans?.push({game:row.title,start:a,end:b,ms});
    games.set(row.title,(games.get(row.title)||0)+ms);time+=ms;
    if(ms>longest){longest=ms;record=row.title}
    for(let i=a;i<b;){
      const d=new Date(i),next=Math.min(b,d.setHours(24,0,0,0));
      days.set(day(i),(days.get(day(i))||0)+(next-i)*rate);i=next;
    }
  }
  return {time,days,films,episodes,awards,record,longest,top:[...games].sort((a,b)=>b[1]-a[1])};
}
const genreNames={28:'Action',12:'Aventure',16:'Animation',35:'Comédie',80:'Crime',99:'Documentaire',18:'Drame',10751:'Familial',14:'Fantastique',36:'Histoire',27:'Horreur',10402:'Musique',9648:'Mystère',10749:'Romance',878:'Science-Fiction',53:'Thriller',10752:'Guerre',37:'Western',10759:'Action & Adventure',10765:'Science-Fiction & Fantastique'};
export function suggestions(items,external){
  const taste=new Map(),owned=new Set(items.map(x=>norm(x.title)));
  for(const i of items){
    if(!(i.weight>0))continue;
    for(const g of i.genres){const k=norm(g);taste.set(k,(taste.get(k)||0)+i.weight)}
  }
  const matches=[...items.filter(i=>i.kind==='game'?!i.at&&!i.weight&&!(i.raw.m||i.raw.minutes):i.raw.status==='watchlist'),
    ...external.filter(i=>!owned.has(norm(i.title)))];
  return matches.map(i=>{
    const groups=(i.genres||[]).map(g=>genreNames[g]||g).filter(g=>taste.get(norm(g))).sort((a,b)=>taste.get(norm(b))-taste.get(norm(a)));
    return {...i,reason:groups[0],value:groups.reduce((s,g)=>s+taste.get(norm(g)),0)};
  }).filter(i=>i.value>0).sort((a,b)=>b.value-a.value);
}
export function updatePrices(wishes,prices,at){
  return wishes.map(w=>{
    const price=prices?.[w.id];
    if(w.kind!=='game'||!Number.isInteger(price)||price<0||!(at>(w.checked||0)))return w;
    return {...w,price,checked:at,previous:price!==w.price?w.price:w.previous,low:Math.min(w.low??price,price)};
  });
}

// Keep the duration used by Memories, including corrections and sessions spanning midnight.
export function activityReport(rows,start,end,now=Date.now()){
  const spans=[],s=summary(rows,start,Math.min(end,now),spans),calendar=new Map();
  let streak=0,record=0,bestDay=null;
  for(let d=new Date(start);+d<end;d.setDate(d.getDate()+1)){
    const value=s.days.get(day(d))||0;
    calendar.set(+d,value);
    streak=value?streak+1:0;
    record=Math.max(streak,record);
    if(value&&(!bestDay||value>bestDay[1]))bestDay=[+d,value];
  }
  return {...s,start,end,total:s.time,games:new Map(s.top),events:spans,calendar,record,bestDay};
}

// Week: days. Calendar month: consecutive seven-day blocks. Year: calendar months.
export function activityBuckets(rows,start,end,unit,now=Date.now()){
  const buckets=[];
  for(let cursor=start;cursor<end&&cursor<=now;){
    const next=new Date(cursor);
    if(unit==='year')next.setMonth(next.getMonth()+1);
    else next.setDate(next.getDate()+(unit==='month'?7:1));
    const stop=Math.min(end,+next,now);
    buckets.push({from:cursor,until:stop,...summary(rows,cursor,stop)});
    cursor=+next;
  }
  return buckets;
}
