// Public catalogue only. Credentials and private collection data never go to the renderer or store.
const cache=new Map();
const id=n=>Number.isSafeInteger(n)&&n>0;
const label=s=>typeof s==='string'?s.trim().slice(0,200):'';
const steam='https://store.steampowered.com/api/';
async function request(url,headers={}){
  const res=await fetch(url,{headers,signal:AbortSignal.timeout(8500),redirect:'error'});
  if(!res.ok)throw Error('offline');
  return res.json();
}
function cached(key,load,ttl=1800000){
  const row=cache.get(key);
  if(row?.until>Date.now())return row.value;
  if(cache.size>=100)cache.delete(cache.keys().next().value);
  const value=load().catch(error=>{cache.delete(key);throw error});
  cache.set(key,{value,until:Date.now()+ttl});
  return value;
}
function game(x,upcoming=false){
  if(!id(x.id)||!label(x.name)||/^Steam (Deck|Machine|Frame|Controller|Link)( |$)/i.test(x.name)||![0,'app'].includes(x.type))return [];
  const img=x.large_capsule_image||x.tiny_image;
  const price=x.price?.final??x.final_price;
  return [{id:x.id,kind:'game',title:label(x.name),image:/^https:\/\/shared\.(akamai|fastly|cloudflare)\.steamstatic\.com\//.test(img)?img:'',
    price:(x.price?.currency||x.currency)==='EUR'&&Number.isInteger(price)&&price>0?price:null,
    date:upcoming&&Number(x.release_date)>0?new Date(x.release_date*1000).toISOString().slice(0,10):''}];
}
export async function feed(input,key){
  const {type}=input||{};
  if(type==='steam')return cached(type,async()=>{
    const s=await request(steam+'featuredcategories?cc=fr&l=french');
    return {trending:s.top_sellers.items.flatMap(x=>game(x)),soon:s.coming_soon.items.flatMap(x=>game(x,true)),deals:s.specials.items.flatMap(x=>game(x))};
  });
  if(type==='search'){
    const q=label(input.q);
    if(q.length<2)throw Error('invalid');
    return cached('q'+q,async()=>{
      const data=await request(steam+'storesearch/?cc=fr&l=french&term='+encodeURIComponent(q));
      return {results:data.items.flatMap(x=>game(x)).slice(0,16)};
    });
  }
  if(type==='prices'){
    const ids=[...new Set((Array.isArray(input.ids)?input.ids:[]).filter(id))].slice(0,50);
    if(!ids.length)return {};
    return cached('prices'+ids.join(','),async()=>{
      const data=await request(steam+'appdetails?cc=fr&l=french&filters=price_overview&appids='+ids.join(','));
      const prices={};
      for(const i of ids){
        const p=data[i]?.data?.price_overview;
        if(p?.currency==='EUR'&&Number.isSafeInteger(p.final)&&p.final>=0)prices[i]=p.final;
      }
      return {prices,at:Date.now()};
    },900000);
  }
  if(type!=='cinema'||!key)throw Error('configuration');
  return cached('cinema',async()=>{
    async function read(route,kind){
      const params=new URLSearchParams({language:'fr-FR',region:'FR'});
      const headers={accept:'application/json'};
      if(/^[a-f0-9]{32}$/i.test(key))params.set('api_key',key);
      else headers.Authorization='Bearer '+key;
      const data=await request('https://api.themoviedb.org/3/'+route+'?'+params,headers);
      return data.results.flatMap(x=>{
        const media=kind||x.media_type;
        if(!id(x.id)||!['tv','movie'].includes(media)||x.adult||!label(x.title||x.name))return [];
        const path=x.backdrop_path||x.poster_path;
        return [{id:x.id,title:label(x.title||x.name),kind:media==='tv'?'series':'film',date:label(x.release_date||x.first_air_date),
          genres:(x.genre_ids||[]).filter(id),image:/^\/[\w-]+\.jpg$/.test(path)?'https://image.tmdb.org/t/p/w780'+path:''}];
      });
    }
    const [trending,soon]=await Promise.allSettled([read('trending/all/week'),read('movie/upcoming','movie')]);
    if(!trending.value&&!soon.value)throw Error('offline');
    return {trending:trending.value||[],soon:(soon.value||[]).filter(x=>x.date>=new Date().toISOString().slice(0,10))};
  });
}
