// Public metadata for Orbit Cinéma. Never forward TMDB authentication to the renderer.
const text=(value,n=140)=>typeof value==='string'?value.trim().slice(0,n):'';
const picture=value=>/^\/[\w-]{1,100}\.(?:jpg|jpeg|png|webp)$/i.test(value||'')?value:null;
const list=value=>Array.isArray(value)?value.filter(x=>x&&typeof x==='object'):[];
const normalize=s=>text(s,250).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const minutes=n=>Number.isSafeInteger(n)&&n>0?n:null;
const allowed=['flatrate','free','ads','rent','buy'];
const cache=new Map(), pending=new Map();

export function exactTitle(input,results){
  const wanted=normalize(input.title);
  if(!wanted)return null;
  const matches=list(results).filter(r=>minutes(r.id)&&
    (!input.year||String(r.release_date||r.first_air_date||'').slice(0,4)===String(input.year))&&
    [r.title,r.original_title,r.name,r.original_name].some(name=>normalize(name)===wanted));
  return matches.length===1?matches[0].id:null;
}

export function trailer(videos){
  const rank=v=>(v.type==='Trailer'?20:0)+(v.iso_639_1==='fr'?8:v.iso_639_1==='en'?2:0)+(v.official?4:0);
  const v=list(videos).filter(x=>x.site==='YouTube'&&['Trailer','Teaser'].includes(x.type)&&
    typeof x.key==='string'&&/^[a-zA-Z0-9_-]{11}$/.test(x.key)).sort((a,b)=>rank(b)-rank(a))[0];
  return v?{key:v.key,language:text(v.iso_639_1,2),teaser:v.type==='Teaser'}:null;
}

export function cinemaMedia(item,kind){
  const series=kind==='tv',credits=(series&&item.aggregate_credits)||item.credits||{};
  const cast=[],seen=new Set();
  for(const person of list(credits.cast)){
    const name=text(person.name);
    if(!name||seen.has(person.id||name))continue;
    seen.add(person.id||name);
    const mainRole=series&&list(person.roles).sort((a,b)=>b.episode_count-a.episode_count)[0];
    cast.push({name,role:text(mainRole?.character||person.character),picture:picture(person.profile_path)});
    if(cast.length>=24)break;
  }
  const makers=series?list(item.created_by):list(credits.crew).filter(c=>c.job==='Director');
  const offers=item['watch/providers']?.results?.FR;
  let watch='https://www.themoviedb.org/'+kind+'/'+item.id+'/watch?locale=FR';
  if(typeof offers?.link==='string'){
    try{
      const link=new URL(offers.link);
      const base='/'+kind+'/'+item.id;
      if(link.origin==='https://www.themoviedb.org'&&!link.username&&!link.password&&
        (link.pathname===base+'/watch'||(link.pathname.startsWith(base+'-')&&link.pathname.endsWith('/watch'))))
        watch=link.origin+link.pathname+'?locale=FR';
    }catch{}
  }
  const providers={};
  for(const method of allowed){
    const unique=new Map();
    for(const entry of list(offers?.[method])){
      const name=text(entry.provider_name);
      if(name)unique.set(entry.provider_id||name,{name,logo:picture(entry.logo_path)});
    }
    if(unique.size)providers[method]=[...unique.values()].slice(0,30);
  }
  return {
    id:item.id,kind,poster:picture(item.poster_path),backdrop:picture(item.backdrop_path),
    title:text(item.title||item.name,240),original:text(item.original_title||item.original_name,240),
    date:text(item.release_date||item.first_air_date,10),overview:text(item.overview,5000),
    genres:list(item.genres).map(g=>text(g.name)).filter(Boolean).slice(0,7),
    runtime:minutes(item.runtime||item.episode_run_time?.[0]),seasons:minutes(item.number_of_seasons),
    ...(series?{ended:['Ended','Canceled'].includes(item.status),
      seasonList:list(item.seasons).filter(x=>validSeason(x.season_number)).map(x=>({
        number:x.season_number,name:text(x.name),count:minutes(x.episode_count)||0,
        date:text(x.air_date,10),overview:text(x.overview,5000),poster:picture(x.poster_path)
      })).sort((a,b)=>(a.number||Infinity)-(b.number||Infinity))}:{}),
    makers:makers.map(c=>text(c.name)).filter(Boolean).slice(0,5),cast,
    trailer:trailer(item.videos?.results),providers,region:'FR',
    watch
  };
}

function fail(status,reason){throw Object.assign(new Error(reason),{status,reason})}
const requester=key=>async(route,params)=>{
    const query=new URLSearchParams({language:'fr-FR',...params});
    if(/^[a-f0-9]{32}$/i.test(key))query.set('api_key',key);
    const res=await fetch('https://api.themoviedb.org/3/'+route+'?'+query,{
      headers:query.has('api_key')?{accept:'application/json'}:{Authorization:'Bearer '+key,accept:'application/json'},
      signal:AbortSignal.timeout(10000),redirect:'error'
    });
    if(res.status===401||res.status===403)fail(401,'configuration');
    if(res.status===404)fail(404,'match');
    if(!res.ok)fail(502,'offline');
    return res.json();
  };

export async function fetchCinemaMedia(input,key){
  const kind=input?.type==='film'?'movie':input?.type==='series'?'tv':null;
  if(!kind||(!input.id&&!text(input.title))||(input.id!=null&&!minutes(input.id)))fail(400,'invalid');
  if(!key)fail(400,'configuration');
  const identity=JSON.stringify([kind,input.id||null,input.id?'':text(input.title,200),Number(input.year)||0]);
  const known=cache.get(identity);
  if(known&&known.until>Date.now())return known.value;
  if(pending.has(identity))return pending.get(identity);
  const request=requester(key);
  const load=async()=>{
    let id=input.id;
    if(!id){
      const params={query:text(input.title,200),include_adult:'false'};
      if(input.year)params[kind==='movie'?'year':'first_air_date_year']=String(Number(input.year));
      id=exactTitle(input,(await request('search/'+kind,params)).results);
      if(!id)fail(404,'match');
    }
    const route=kind+'/'+id;
    const data=await request(route,{include_video_language:'fr,en,null',
      append_to_response:(kind==='tv'?'aggregate_credits':'credits')+',videos,watch/providers'});
    if(data?.id!==id)fail(502,'offline');
    const info=cinemaMedia(data,kind);
    if(!info.trailer){
      try{info.trailer=trailer((await request(route+'/videos',{language:'en-US'})).results)}catch{}
    }
    if(cache.size>=100)cache.delete(cache.keys().next().value);
    cache.set(identity,{value:info,until:Date.now()+30*60*1000});
    return info;
  };
  const job=load().finally(()=>pending.delete(identity));
  pending.set(identity,job);
  return job;
}

function validSeason(n){return Number.isSafeInteger(n)&&n>=0&&n<=1000}
export async function fetchSeason(id,number,key){
  if(!minutes(id)||!validSeason(number))fail(400,'invalid');
  if(!key)fail(400,'configuration');
  const route='tv/'+id+'/season/'+number;
  const known=cache.get(route);
  if(known&&known.until>Date.now())return known.value;
  if(pending.has(route))return pending.get(route);
  const request=requester(key);
  async function load(){
    const data=await request(route);
    if(data?.season_number!==number||!Array.isArray(data.episodes))fail(502,'offline');
    const rows=list(data.episodes).filter(x=>minutes(x.episode_number)&&x.episode_number<=10000&&
      (x.season_number==null||x.season_number===number)&&(x.show_id==null||x.show_id===id));
    const fallback=new Map();
    if(rows.some(x=>!text(x.overview)||!text(x.name))){
      try{
        const en=await request(route,{language:'en-US'});
        for(const x of list(en.episodes))if(minutes(x.id))fallback.set(x.id,x);
      }catch{} // A translation outage must not hide the French episode list.
    }
    const episodes=rows.map(x=>{
      const en=fallback.get(x.id);
      const translated=!text(x.overview)&&text(en?.overview,5000);
      return {number:x.episode_number,title:text(x.name,300)||text(en?.name,300),
        overview:translated||text(x.overview,5000),english:!!translated,
        picture:picture(x.still_path),date:text(x.air_date,10),runtime:minutes(x.runtime)};
    }).sort((a,b)=>a.number-b.number);
    const value={number,episodes};
    if(cache.size>=100)cache.delete(cache.keys().next().value);
    cache.set(route,{value,until:Date.now()+30*60*1000});
    return value;
  }
  const task=load().finally(()=>pending.delete(route));
  pending.set(route,task);
  return task;
}
