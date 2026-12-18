const base = 'https://psn100.net';
const ranks = ['platinum','gold','silver','bronze'];
const decode = value => value.replace(/<[^>]+>/g,' ').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|nbsp|lt|gt);/gi,(_,code)=>{
  if(code[0]==='#')return String.fromCodePoint(code[1]==='x'?parseInt(code.slice(2),16):Number(code.slice(1)));
  return {amp:'&',quot:'"',apos:"'",nbsp:' ',lt:'<',gt:'>'}[code] || '';
}).replace(/\s+/g,' ').trim();
const key = s=>s.normalize('NFKD').toLowerCase().replace(/\p{M}|[®™©]/gu,'').replace(/[^a-z0-9]/g,'');
const aliases = new Map(Object.entries({
  'resident evil 9':'Resident Evil Requiem','god of war ragnar?k':'God of War Ragnarök','ghost of yotei':'Ghost of Yōtei',
  'sekirot: shadows die twice':'Sekiro: Shadows Die Twice','rise of the ronint':'Rise of the Ronin','horizon call of the mountaint':'Horizon Call of the Mountain'
}));
async function page(url){
  const res=await fetch(url,{signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Catalogue PSN indisponible');
  return res.text();
}
export async function playstationCatalogue(game){
  const original=game.name||game.n;
  const suffix=original.match(/\s*\((PS[345]|PSVR2)\)$/i);
  const title=aliases.get(original.toLowerCase())||original.slice(0,suffix?.index??original.length);
  const requested=suffix?.[1]?.toUpperCase();
  const search=await page(base+'/game?search='+encodeURIComponent(title));
  if(!search.includes('Search game...'))throw Error('Format de recherche PSN inconnu');
  const choices=[];
  for(const match of search.matchAll(/<a href="(\/game\/\d+-[\w%-]+)">\s*<img[^>]*alt="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)){
    if(key(decode(match[2]))!==key(title))continue;
    const platforms=[...match[3].matchAll(/>(PS[345]|PSVita|PSVR2)</gi)].map(m=>m[1].toUpperCase());
    if(requested && !platforms.includes(requested==='PSVR2'?'PS5':requested))continue;
    choices.push({url:match[1],platforms});
  }
  let candidates=choices;
  if(choices.length>1){
    const preferences=(game.platforms||[]).map(p=>String(p).toUpperCase());
    const filtered=choices.filter(c=>c.platforms.some(p=>preferences.includes(p)));
    if(filtered.length)candidates=filtered;
  }
  if(!candidates.length)return null;
  const url=base+candidates[0].url;
  const html=await page(url);
  const totals=Object.fromEntries(ranks.map(r=>[r,Number(html.match(new RegExp('<span class="trophy-'+r+'">(\\d+)</span>'))?.[1]??NaN)]));
  const colors=new Map(ranks.map(r=>[html.match(new RegExp('\\.trophy-'+r+'\\s*\\{\\s*color:\\s*(#[a-fA-F0-9]+)'))?.[1]?.toLowerCase(),r]));
  const rows=[];
  for(const [tr] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
    const trophy=tr.match(/href="\/trophy\/(\d+)-[^"]*"\s*>\s*<b>([\s\S]*?)<\/b>\s*<\/a>\s*<\/span>([\s\S]*?)<\/div>/);
    if(!trophy)continue;
    const tier=colors.get(tr.match(/--trophy-earned-color:\s*(#[a-f0-9]+)/i)?.[1]?.toLowerCase());
    if(!tier)throw Error('Rang PSN inconnu');
    rows.push({id:'psn-trophy:'+trophy[1],title:decode(trophy[2]),description:decode(trophy[3]),tier});
  }
  if(!rows.length || new Set(rows.map(r=>r.id)).size!==rows.length || ranks.some(r=>rows.filter(row=>row.tier===r).length!==totals[r]))throw Error('Liste PSN incomplète');
  return {source:'Catalogue PlayStation',url,rows};
}
