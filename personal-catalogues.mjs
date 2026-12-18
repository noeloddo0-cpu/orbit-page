import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { trophyCatalogue } from './trophy-catalogue.mjs';
import { playstationCatalogue } from './psn-catalogue.mjs';
import apps from './application-kinds.cjs';

const day = 86400000;
async function read(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function put(file, value) {
  await mkdir(path.dirname(file), {recursive:true});
  const tmp = file + '.' + randomUUID() + '.tmp';
  await writeFile(tmp, JSON.stringify(value));
  await rename(tmp, file);
}
function challenges() {
  return [
    ['first-session','Première session','Terminer une première session de jeu.','bronze'],
    ['five-hours','Cinq heures de jeu','Cumuler cinq heures sur ce jeu.','silver'],
    ['ten-sessions','Dix sessions','Jouer à ce jeu lors de dix sessions distinctes.','gold']
  ].map(([id,title,description,tier]) => ({id:'orbit-challenge:'+id,title,description,tier}));
}
// Older imports copied the public Steam catalogue into editable personal rows.
// Read them as a Steam list immediately, including while offline.
function steamCatalogue(list) {
  if(list.source !== 'Catalogue Steam') return list;
  const achievements=list.rows.map(row=>({
    name:row.id.split(':').slice(2).join(':'), title:row.title, description:row.description, tier:row.tier==='steam'?null:row.tier
  }));
  return {source:'Steam',rows:[],appId:list.rows[0]?.id.split(':')[1],achievements};
}
export function personalCatalogueWorker({dataDir, games, metadata, catalogue=trophyCatalogue, consoleCatalogue=playstationCatalogue}) {
  const dir=path.join(dataDir,'personal-trophy-catalogues');
  const indexFile=path.join(dir,'index.json');
  const filename=id=>path.join(dir,createHash('sha256').update(String(id)).digest('hex')+'.json');
  let state, running;
  async function scan() {
    const all=games().filter(g=>g.id && !apps.isApp(g.name||g.n,g.kind,metadata(g)?.playDetails?.kind));
    if (!all.length) return;
    if (!state) {
      state=await read(indexFile,null);
      if (!state) {
        state={version:1,initial:all.map(g=>String(g.id)),records:{}};
        await put(indexFile,state);
      }
    }
    const initial=new Set(state.initial);
    for(const g of all) {
      const id=String(g.id), old=state.records[id];
      if (!initial.has(id) && Number(g.m ?? g.minutes ?? 0)<=60 && !old) continue;
      const m=metadata(g)||{}, steam=String(m.localSteamId||m.appId||m.playDetails?.steamAppId||'');
      const name=g.name||g.n;
      if(old?.next>Date.now() && old.steam===steam && old.name===name && old.steamPolicy===1) continue;
      let result, alternative, retry=7*day;
      try { result=await catalogue(dataDir,name,steam); }
      catch { retry=6*3600000; }
      if(result && !result.synced && !result.achievements?.length) {
        try { alternative=await consoleCatalogue(g); } catch { retry=6*3600000; }
      }
      if (!result || (!alternative && old?.source==='Catalogue PlayStation' && !result.synced && !result.achievements?.length)) {
        state.records[id]={...old,name,steam,psnChecked:2,steamPolicy:1,next:Date.now()+retry};
      } else {
        const hasSteam=!!(result.synced || result.achievements?.length);
        const source=hasSteam?'Steam':alternative?.source||'Défis Orbit';
        const rows=hasSteam?[]:alternative?.rows||challenges();
        const appId=hasSteam?String(result.appId||steam):undefined;
        const achievements=hasSteam?result.achievements?.map(({unlocked,unlockTime,...definition})=>definition):undefined;
        await put(filename(id),{source,rows,appId,achievements,url:alternative?.url});
        state.records[id]={source,count:rows.length,appId,steamTotal:achievements?.length,name,steam,psnChecked:2,steamPolicy:1,next:Date.now()+retry};
      }
      await put(indexFile,state);
    }
  }
  return {
    run(){running??=scan().finally(()=>{running=undefined});return running;},
    async index(){return (state||await read(indexFile,null))?.records||{};},
    async list(id){return steamCatalogue(await read(filename(id),{rows:[]}));}
  };
}
