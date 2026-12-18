import path from 'node:path';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { checkRelease, localRelease, verifiedFile, downloadRelease, pruneCache } from './orbit-updates.mjs';

export async function startInstaller(target) {
  const child=spawn(target,['/S','--updated','--force-run'],{detached:true,windowsHide:true,stdio:'ignore'});
  await new Promise((resolve,reject)=>{child.once('error',reject);child.once('spawn',resolve);});
  child.unref();
}

export function createUpdater({current,cache,lookup,notify,prepare,install,quit}) {
  let state={phase:'idle',message:'Vérification automatique activée.',current},prepared,busy=false;
  function set(phase,message,extra={}) {
    state={current,phase,message,...extra};notify(state);return state;
  }
  async function check() {
    if(busy || prepared)return state;
    busy=true;
    try {
      set('checking','Recherche d’une nouvelle version…');
      const release=await lookup();
      if(!release.version) {await pruneCache(cache);return set('idle',release.message);}
      set('downloading','Téléchargement d’Orbit '+release.version+'…',{version:release.version,percent:0});
      const target=await downloadRelease(release,cache,percent=>{
        if(percent!==state.percent)set('downloading','Téléchargement d’Orbit '+release.version+' · '+percent+' %',{version:release.version,percent});
      });
      prepared={release,target};await pruneCache(cache,release.name);
      return set('ready','Orbit '+release.version+' est prêt.',{version:release.version});
    } catch(error){return set('error',error.message||'Vérification impossible.');}
    finally{busy=false;}
  }
  async function apply() {
    if(busy || !prepared)return state;
    busy=true;
    const {release,target}=prepared;
    try {
      set('installing','Enregistrement avant le redémarrage…');
      if(!await verifiedFile(target,release)){prepared=null;throw Error('Fichier de mise à jour invalide. Relance la vérification.');}
      await prepare();
      await install(target);
      quit();
      return state;
    }catch(error){
      return set(prepared?'ready':'error',error.message||'Mise à jour interrompue.',prepared?{version:release.version}:{});
    }finally{busy=false;}
  }
  return {check,apply,get:()=>state,busy:()=>busy,reset:()=>{prepared=null;set('idle','Source de mise à jour modifiée.');}};
}

export function enableDesktopUpdates({app,ipcMain,dialog,dataDir,getWindow,fromLibrary,prepare,quit}) {
  const supported=process.platform==='win32' && app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE;
  const config=path.join(dataDir,'update-channel.json');
  let folder='',changing=false,timer;
  const initialized=readFile(config,'utf8').then(raw=>{const f=JSON.parse(raw).folder;if(typeof f==='string'&&path.isAbsolute(f))folder=f;}).catch(()=>{});
  const publicState=s=>({...s,supported,source:folder?'Dossier local':'GitHub'});
  const updater=createUpdater({
    current:app.getVersion(),cache:path.join(dataDir,'update-cache'),
    lookup:()=>folder?localRelease(folder,app.getVersion()):checkRelease(app.getVersion()),
    notify:s=>{const w=getWindow();if(w && !w.isDestroyed())w.webContents.send('orbit:update-state',publicState(s));},
    prepare,install:startInstaller,quit
  });
  function schedule(delay) {
    clearTimeout(timer);
    if(!supported)return;
    timer=setTimeout(async()=>{
      await initialized;
      if(!changing)await updater.check();
      schedule(folder?60000:4*60*60*1000);
    },delay);
    timer.unref();
  }
  schedule(12000);
  app.on('will-quit',()=>clearTimeout(timer));
  ipcMain.handle('orbit:update',async(event,action)=>{
    if(!fromLibrary(event))return {supported:false};
    await initialized;
    if(!supported || action==='state')return publicState(updater.get());
    if(changing || updater.busy())return publicState(updater.get());
    if(action==='apply')return publicState(await updater.apply());
    if(action==='local' || action==='github'){
      changing=true;
      try{
        let next='';
        if(action==='local'){
          const choice=await dialog.showOpenDialog(getWindow(),{title:'Choisir le dossier dist de ton projet Orbit',properties:['openDirectory']});
          if(choice.canceled || !choice.filePaths[0])return publicState(updater.get());
          next=choice.filePaths[0];
          await localRelease(next,app.getVersion());
          const answer=await dialog.showMessageBox(getWindow(),{type:'question',message:'Recevoir les versions Orbit depuis ce dossier ?',detail:next,buttons:['Utiliser ce dossier','Annuler'],cancelId:1,defaultId:1});
          if(answer.response!==0)return publicState(updater.get());
        }
        await writeFile(config+'.tmp',JSON.stringify({folder:next}),'utf8');await rename(config+'.tmp',config);
        folder=next;updater.reset();schedule(folder?60000:4*60*60*1000);
      }catch{return {...publicState(updater.get()),message:'Choisis le dossier dist contenant orbit-update.json, créé après la construction d’Orbit.'};}
      finally{changing=false;}
    }
    return publicState(await updater.check());
  });
}

