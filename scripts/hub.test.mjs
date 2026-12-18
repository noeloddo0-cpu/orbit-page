import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {activity,day,summary,updatePrices,suggestions,activityReport,activityBuckets} from '../hub-data.js';
import {receive,sendCopy,sharedCopies,validCover,validExtras,readExtras,unseal} from '../hub-sync.mjs';
import {feed} from '../hub-feed.mjs';
import {createBackup,verifyBackup,restoreFilesFromBackup} from '../orbit-backup.mjs';

test('Memories · même durée dans le classement, le calendrier, le podium et les miniatures',()=>{
  const first=+new Date(2026,2,1),end=+new Date(2026,3,1),cut=+new Date(2026,2,8);
  const rows=activity({sessions:[
    {game:'A',start:cut-60000,end:cut+60000,durationMs:60000},
    {game:'B',start:first-1000,end:first+1000,durationMs:2000},
    {game:'A',start:end-3000,end:end+3000},
    {game:'Import',start:first,end:cut,dated:false}
  ],films:[{title:'F',type:'film',watchedAt:'2026-03-08'}]},[{at:cut},{at:end}]);
  const s=activityReport(rows,first,end,end);
  assert.equal(s.calendar.size,31);
  assert.equal(s.total,64000);
  assert.equal(s.games.get('A'),63000);
  assert.equal(s.bestDay[1],30000);
  assert.equal(s.record,2);
  assert.equal(s.longest,60000);
  assert.equal(s.events.reduce((a,b)=>a+b.ms,0),s.total);
  const buckets=activityBuckets(rows,first,end,'month',end);
  assert.deepEqual(buckets.map(b=>b.time),[31000,30000,0,0,3000]);
  assert.deepEqual(buckets.map(b=>b.films+b.awards),[0,2,0,0,0]);
});
test('Memories · année bissextile et jours à venir sans activité inventée',()=>{
  const a=+new Date(2024,0,1),b=+new Date(2025,0,1),now=+new Date(2024,1,29,12);
  const rows=activity({sessions:[{game:'A',start:now-60000,end:now+60000}],films:[]});
  const r=activityReport(rows,a,b,now);
  assert.equal(r.calendar.size,366);
  assert.equal(r.total,60000);
  assert.deepEqual(activityBuckets(rows,a,b,'year',now).map(x=>x.time),[0,60000]);
  assert.equal(activityReport([],a,b,now).bestDay,null);
});
test('Memories · minuit, durée corrigée, ancien import et dates uniques',()=>{
  const a=+new Date(2026,1,1);
  const rows=activity({sessions:[{game:'A',start:a-60000,end:a+60000,durationMs:60000},{game:'B',start:a,end:a+60000,dated:false}],
    films:[{title:'F',type:'film',watchedAt:day(a),watchedDates:[day(a)]},{title:'S',type:'series',episodeHistory:[{s:1,e:1,at:a}]}]},[{at:a-1},{at:a+1}]);
  const m=summary(rows,a,a+86400000);
  assert.deepEqual([m.time,m.days.size,m.episodes,m.films,m.awards,m.record],[30000,1,1,1,1,'A']);
  assert.equal(summary(rows,a-86400000,a).time,30000);
});
test('Découvrir · goûts réels et exclusion des titres possédés',()=>{
  const rows=suggestions([{title:'Déjà vu',genres:['Drame'],weight:8,kind:'film',raw:{status:'watched'}}],[{title:'Deja Vu',genres:[18]},{title:'Nouveau',genres:[18]}]);
  assert.deepEqual(rows.map(x=>x.title),['Nouveau']);
});
test('Envies · dernier prix, minimum et gestion des prix manquants',()=>{
  const list=[{kind:'game',id:1,price:1600,checked:0},{kind:'film',id:1}];
  const next=updatePrices(list,{1:500},10);
  assert.equal(next[0].previous,1600);assert.equal(next[0].low,500);
  assert.deepEqual(updatePrices(next,{},11),next);
  assert.deepEqual(updatePrices(next,{1:400},9),next);assert.equal(next[1],list[1]);
});
test('Boutique · vérification des prix France et des identifiants',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).searchParams.get('appids'),'12,14');
    return Response.json({12:{data:{price_overview:{currency:'EUR',final:490}}},14:{data:{price_overview:{currency:'USD',final:470}}}});
  });
  const result=await feed({type:'prices',ids:[12,12,14,0,-1,'bad']});assert.deepEqual(result.prices,{12:490});
});
test('Copies entre deux appareils · chiffrement, mauvais mot de passe, intégrité, isolation',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'orbit-share-')),a='a'.repeat(16),b='b'.repeat(16),pass='only a test fixture';
  await sendCopy(folder,a,pass,{games:['A']});await sendCopy(folder,b,pass,{games:['B']});
  const all=await sharedCopies(folder,b);assert.equal(all.length,2);
  const name=all.find(f=>!f.local).name;
  assert.deepEqual(await receive(folder,name,pass),{games:['A']});
  await assert.rejects(receive(folder,name,pass+'!'));await assert.rejects(receive(folder,'../'+name,pass));
  const bytes=await readFile(join(folder,name));bytes[bytes.length-1]^=1;
  await assert.rejects(unseal(bytes,pass));
  assert.equal(validExtras({extras:{'secrets.json':{}}}),false);
  for(const s of ['../foo.png','file:alt.png','con.png','..\\foo.png'])assert.equal(validCover(s),false);
});
test('Sauvegarde · profil, trophées et suivi restaurés sans inclure les secrets',async()=>{
  const dataDir=await mkdtemp(join(tmpdir(),'orbit-hub-'));
  await mkdir(join(dataDir,'covers'));
  const save=(file,data)=>writeFile(join(dataDir,file+'.json'),JSON.stringify(data));
  await save('library',{games:[],sessions:[],favorites:[]});await save('cinema',{items:[]});
  await save('recap',{});await save('settings',{});await save('secrets',{dummy:true});
  await save('desktop-preferences',{'main-hub':'{}'});await save('psn-trophies',{entries:[]});
  const snapshot=await createBackup({dataDir,reason:'manual',appVersion:'1.2.0'});
  assert.ok((await verifyBackup(snapshot.directory)).ok);
  await save('desktop-preferences',{});await restoreFilesFromBackup(snapshot.directory,dataDir);
  const extras=await readExtras(dataDir);
  assert.equal(extras['desktop-preferences.json']['main-hub'],'{}');assert.equal(extras['secrets.json'],undefined);
});

import { design, ink, parseTheme } from '../home-design.js';

test('Accueil · sections uniques, titres choisis et valeurs de secours', () => {
  const d=design({order:['upcoming','week','week','unknown'],hidden:['awards','awards','fake'],
    sizes:{resume:'large',week:'0px'},feature:['game:4','game:4','series:2','film:5','bad']});
  assert.deepEqual(d.order,['upcoming','week','resume','awards']);
  assert.deepEqual(d.hidden,['awards']);
  assert.deepEqual(d.feature,['game:4','series:2','film:5']);
  assert.equal(d.sizes.resume,'large');
  assert.equal(d.sizes.week,'regular');
  assert.deepEqual(design(d),d);
  assert.equal(design({feature:Array.from({length:20},(_,i)=>'game:'+i)}).feature.length,8);
});

test('Thème personnel · import borné, sans code, sans réglages de bibliothèque', () => {
  const theme={name:'Brume',bg:'#111111',accent:'#ffffff',opacity:75,motion:'cinema'};
  const parse=(patch,version=1)=>parseTheme(JSON.stringify({version,format:'orbit.desktop.theme',theme:{...theme,...patch}}));
  assert.deepEqual(parse({secret:'absent',feature:['film:2']}),theme);
  assert.equal(parse({bg:'red;display:none'}),null);
  assert.equal(parse({opacity:300}),null);
  assert.equal(parse({motion:'url()'}),null);
  assert.equal(parse({},2),null);
  assert.equal(design({themes:[null,false,theme]}).themes.length,1);
});

test('Thèmes · texte et accent lisibles même sur une couleur médiane', () => {
  const luma=hex=>hex.slice(1).match(/../g).reduce((sum,c,i)=>{
    const x=parseInt(c,16)/255;
    return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  },0);
  for(const bg of ['#23235c','#e4e6f4','#ff2200',...Array.from({length:256},(_,i)=>'#'+i.toString(16).padStart(2,'0').repeat(3))]){
    const tokens=ink({bg,accent:bg,opacity:80});
    for(const k of ['--fg','--muted','--ui-highlight'])for(const surface of ['--bg','--surface','--surface-2']){
      const a=luma(tokens[k]),b=luma(tokens[surface]);
      assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,bg+' '+k+' '+surface);
    }
  }
});
