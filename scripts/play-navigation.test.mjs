import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, writeFile, mkdir, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { bindPlayDesktop, installedSources } from '../play-desktop.mjs';

test('Orbit Play reconnaît les installations et ignore les manifestes incomplets',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'orbit-manifests-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(path.join(dir,'game'));await writeFile(path.join(dir,'game','Game.exe'),'');
  const manifest={DisplayName:'Portal',InstallLocation:path.join(dir,'game'),LaunchExecutable:'Game.exe',AppName:'Portal-Epic'};
  for(const [id,change] of Object.entries({ready:{},partial:{bIsIncompleteInstall:true},dlc:{MainGameAppName:'parent'},missing:{LaunchExecutable:'absent'},invalid:{AppName:'file://bad'}}))
    await writeFile(path.join(dir,id+'.item'),JSON.stringify({...manifest,...change}));
  const gogGame={PSChildName:'123',gameName:'Jeu GOG',path:path.join(dir,'game'),exe:'Game.exe'};
  const gog=()=>[gogGame,gogGame,{...gogGame,PSChildName:'124',exe:'Removed.exe'},{...gogGame,PSChildName:'125',exe:'../Other.exe'}];
  const games=await installedSources(dir,()=>[{name:'Portal',appId:400}],gog);
  assert.deepEqual(games.map(g=>g.store+':'+g.id),['Steam:400','Epic:Portal-Epic','GOG:123']);
  assert.deepEqual((await installedSources(path.join(dir,'without-epic'),()=>[],gog)).map(g=>g.id),['123']);
});

test('Bureau : raccourci, reprise à froid, liste Windows, validation et préférences persistantes',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'orbit-play-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const app=new EventEmitter(),handlers=new Map(),keys=new Map(),sent=[],urls=[];
  const epic={store:'Epic',id:'Portal-Epic',name:'Portal'};
  const gog={store:'GOG',id:'123',name:'Jeu GOG',executable:path.join(dir,'Game.exe')};
  const setup=()=>{
    app.removeAllListeners();
    bindPlayDesktop({app,ipcMain:{handle:(k,f)=>handlers.set(k,f)},globalShortcut:{
      register:(k,f)=>{if(keys.has(k))return false;keys.set(k,f);return true;},unregister:k=>keys.delete(k)},
      shell:{openExternal:async url=>urls.push(url),openPath:async file=>{urls.push(file);return '';}},dataDir:dir,fromLibrary:e=>e===true,showLibrary:()=>{},
      getWindow:()=>({webContents:{send:(_channel,v)=>sent.push(v)}}),here:dir,inventory:async()=>[epic,gog]});
  };
  const invoke=(k,...args)=>handlers.get('play:'+k)(true,...args);
  setup();assert.equal((await invoke('init')).prefs.shortcut,'Ctrl+Alt+Space');
  app.emit('second-instance',{},['--orbit-game=Epic:Portal-Epic']);
  assert.equal(await invoke('ready'),'Epic:Portal-Epic');
  keys.get('Ctrl+Alt+Space')();assert.deepEqual(sent,['palette']);
  keys.set('Alt+Shift+P',()=>{});assert.equal((await invoke('prefs','shortcut','Alt+Shift+P')).ok,false);
  assert(keys.has('Ctrl+Alt+Space'));
  await Promise.all([invoke('prefs','startup','installed'),invoke('prefs','aliases',{portal:['p1']})]);
  assert.deepEqual(JSON.parse(await readFile(path.join(dir,'play-navigation.json'),'utf8')).aliases,{portal:['p1']});
  assert.equal((await invoke('launch-source','Epic','wrong')).ok,false);
  assert.equal((await handlers.get('play:launch-source')(false,'Epic','Portal-Epic')).ok,false);
  assert.equal((await invoke('launch-source','Epic','Portal-Epic')).ok,true);
  assert.deepEqual(urls,['com.epicgames.launcher://apps/Portal-Epic?action=launch&silent=true']);
  assert.deepEqual(await invoke('launch-source','GOG','123'),{ok:true});
  assert.equal(urls.at(-1),gog.executable);
  assert.equal((await invoke('launch-source','GOG','absent')).missing,true);
  if(process.platform==='win32'){
    let tasks;app.setUserTasks=value=>{tasks=value;return true;};await invoke('recent-tasks',[epic]);
    assert(tasks[0].arguments.endsWith('--orbit-game=Epic:Portal-Epic'));
  }
  app.emit('will-quit');setup();assert.equal((await invoke('init')).prefs.startup,'installed');
});
