import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,writeFile,readFile,rm,mkdir,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createUpdater} from '../desktop-updates.mjs';
import {checkRelease,localRelease,downloadRelease} from '../orbit-updates.mjs';
const version='1.0.42',name='Orbit-Setup-'+version+'.exe';
const bytes=Buffer.from('fixture inerte pour la mise à jour Orbit');
const metadata={version,name,size:bytes.length,digest:'sha256:'+createHash('sha256').update(bytes).digest('hex')};
async function fixture(t){
  const dir=await mkdtemp(path.join(tmpdir(),'orbit-updates-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const cache=path.join(dir,'cache');await mkdir(cache);
  await writeFile(path.join(dir,'orbit-update.json'),JSON.stringify(metadata));await writeFile(path.join(dir,name),bytes);
  return {dir,cache};
}
test('canal local : vérification, téléchargement unique et redémarrage après sauvegarde',async t=>{
  const {dir,cache}=await fixture(t),events=[];let count=0;
  const updater=createUpdater({current:'1.0.41',cache,lookup:()=>{count++;return localRelease(dir,'1.0.41');},
    notify:s=>events.push(s.phase),prepare:async()=>events.push('sauvegarde'),install:async file=>{
      assert.deepEqual(await readFile(file),bytes);events.push('installateur');
    },quit:()=>events.push('quitter')});
  await Promise.all([updater.check(),updater.check()]);assert.equal(count,1);assert.equal(updater.get().phase,'ready');
  await updater.check();assert.equal(count,1);
  assert(!events.includes('quitter'));await Promise.all([updater.apply(),updater.apply()]);
  assert.deepEqual(events.slice(-4),['installing','sauvegarde','installateur','quitter']);
  assert(!('version' in await localRelease(dir,version)));
});
test('canal local : rejet d’un nom hors dossier et d’un téléchargement altéré',async t=>{
  const {dir,cache}=await fixture(t);
  await writeFile(path.join(dir,name),'corrompu');
  await assert.rejects(downloadRelease(await localRelease(dir,'1.0.40'),cache));
  assert.deepEqual(await readdir(cache),[]);
  await writeFile(path.join(dir,'orbit-update.json'),JSON.stringify({...metadata,name:'../Orbit.exe'}));
  await assert.rejects(localRelease(dir,'1.0.40'));
});
test('la sauvegarde peut être retentée et un fichier altéré après téléchargement ne démarre jamais',async t=>{
  const {dir,cache}=await fixture(t);let attempted=0;
  const updater=createUpdater({current:'1.0.40',cache,lookup:()=>localRelease(dir,'1.0.40'),notify:()=>{},
    prepare:async()=>{attempted++;throw Error('Sauvegarde indisponible');},install:assert.fail,quit:assert.fail});
  await updater.check();assert.equal((await updater.apply()).phase,'ready');assert.equal(attempted,1);
  await writeFile(path.join(cache,name),'un autre fichier');assert.equal((await updater.apply()).phase,'error');assert.equal(attempted,1);
  await updater.check();assert.equal(updater.get().phase,'ready');
});
test('canal GitHub : téléchargement vérifié depuis la release stable officielle',async t=>{
  const {cache}=await fixture(t);
  const url='https://github.com/noeloddo0-cpu/orbit-page/releases/download/v'+version+'/'+name;
  const release={tag_name:'v'+version,assets:[{...metadata,browser_download_url:url}]};
  t.mock.method(globalThis,'fetch',async address=>{
    if(address===url)return new Response(bytes);
    assert.equal(address,'https://api.github.com/repos/noeloddo0-cpu/orbit-page/releases/latest');
    return Response.json(release);
  });
  const info=await checkRelease('1.0.40');assert.equal(info.url,url);
  assert.deepEqual(await readFile(await downloadRelease(info,cache)),bytes);
  release.prerelease=true;assert.equal((await checkRelease('1.0.40')).version,undefined);
  release.prerelease=false;release.assets[0].browser_download_url='https://other.invalid/file';
  await assert.rejects(checkRelease('1.0.40'));
});
