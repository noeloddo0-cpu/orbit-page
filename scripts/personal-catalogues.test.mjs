import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {personalCatalogueWorker} from '../personal-catalogues.mjs';

test('Steam est prioritaire même si la progression est inconnue ou nulle',async t=>{
  const dataDir=await mkdtemp(path.join(tmpdir(),'orbit-source-'));
  t.after(()=>rm(dataDir,{recursive:true,force:true}));
  const games=['public','local','sans','indisponible'].map(id=>({id,name:id,kind:'game'}));
  const consoleChecks=[];
  const options={dataDir,games:()=>games,metadata:()=>({}),
    consoleCatalogue:async g=>{consoleChecks.push(g.id);return null;},
    catalogue:async (_,name)=>{
      if(name==='indisponible')throw Error('hors ligne');
      if(name==='sans')return {achievements:[]};
      return {appId:'620',synced:name==='local',achievements:[{name:'a',title:'Un succès',unlocked:false,unlockTime:0}]};
    }};
  const worker=personalCatalogueWorker(options);
  const folder=path.join(dataDir,'personal-trophy-catalogues');
  await mkdir(folder);
  const old=path.join(folder,createHash('sha256').update('public').digest('hex')+'.json');
  await writeFile(old,JSON.stringify({source:'Catalogue Steam',rows:[{id:'steam-catalogue:620:a',title:'Un succès',tier:'silver'}]}));
  const before=await worker.list('public');
  assert.equal(before.source,'Steam');assert.equal(before.appId,'620');assert.deepEqual(before.rows,[]);
  await worker.run();
  const reopened=personalCatalogueWorker(options);
  for(const id of ['local','public']){
    const list=await reopened.list(id);
    assert.equal(list.source,'Steam');assert.deepEqual(list.rows,[]);
    assert.equal(list.achievements.length,1);assert.equal('unlocked' in list.achievements[0],false);
    assert.equal((await reopened.index())[id].count,0);
  }
  assert.deepEqual(consoleChecks,['sans']);
  assert.equal((await reopened.list('sans')).rows.length,3);
  assert.deepEqual((await reopened.list('indisponible')).rows,[]);
});
