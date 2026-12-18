import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Transform, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const repo = 'noeloddo0-cpu/orbit-page';
const versionPattern = /^v?(\d+\.\d+\.\d+)$/;
export function newer(candidate, current) {
  const a = versionPattern.exec(candidate), b = versionPattern.exec(current);
  if (!a || !b) return false;
  const av = a[1].split('.').map(Number), bv = b[1].split('.').map(Number);
  for (let i=0; i<3; i++) if (av[i] !== bv[i]) return av[i] > bv[i];
  return false;
}
export async function checkRelease(current) {
  const response = await fetch('https://api.github.com/repos/'+repo+'/releases/latest', {
    headers:{Accept:'application/vnd.github+json','User-Agent':'Orbit-Desktop'}, signal:AbortSignal.timeout(12000)
  });
  if (response.status===404) return {message:'Aucune version publique disponible.'};
  if (!response.ok) throw Error('GitHub est momentanément indisponible.');
  const release=await response.json(), version=versionPattern.exec(release.tag_name)?.[1];
  if (!version || release.draft || release.prerelease) return {message:'Aucune version stable compatible.'};
  if (!newer(version,current)) return {message:'Orbit '+current+' est à jour.'};
  const name='Orbit-Setup-'+version+'.exe';
  const url='https://github.com/'+repo+'/releases/download/'+release.tag_name+'/'+name;
  const asset=release.assets.find(a=>a.name===name && a.browser_download_url===url);
  if (!asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest) || !Number.isSafeInteger(asset.size) || asset.size<1 || asset.size>512*1024*1024) throw Error('La version publiée ne contient pas d’installateur vérifiable.');
  return {version,name,url,size:asset.size,digest:asset.digest,message:'Orbit '+version+' est disponible.'};
}
export async function fileDigest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return 'sha256:'+hash.digest('hex');
}

export async function localRelease(folder,current) {
  const raw=await readFile(path.join(folder,'orbit-update.json'),'utf8');
  const {version,name,size,digest}=JSON.parse(raw);
  if(typeof version!=='string' || !/^\d+\.\d+\.\d+$/.test(version) || name!=='Orbit-Setup-'+version+'.exe' ||
     !Number.isSafeInteger(size) || size<1 || size>512*1024*1024 || !/^sha256:[a-f0-9]{64}$/.test(digest))
    throw Error('Le dossier ne contient pas une version Orbit vérifiable.');
  if(!newer(version,current))return {message:'Orbit '+current+' est à jour.'};
  return {version,name,size,digest,file:path.join(folder,name)};
}

export async function verifiedFile(target, release) {
  try {return (await stat(target)).size===release.size && await fileDigest(target)===release.digest;}
  catch {return false;}
}

export async function pruneCache(folder,keep) {
  const names=await readdir(folder).catch(()=>[]);
  for(const name of names) {
    if(name!==keep && /^Orbit-Setup-\d+\.\d+\.\d+\.exe(?:\.part)?$/.test(name))
      await rm(path.join(folder,name),{force:true}).catch(()=>{});
  }
}

export async function downloadRelease(release, folder, progress=()=>{}) {
  await mkdir(folder,{recursive:true});
  const target=path.join(folder,release.name),part=target+'.part';
  if(await verifiedFile(target,release))return target;
  await rm(part,{force:true});
  try {
    let source;
    if(release.file)source=createReadStream(release.file);
    else {
      const response=await fetch(release.url,{signal:AbortSignal.timeout(240000)});
      if (!response.ok || !response.body) throw Error();
      source=Readable.fromWeb(response.body);
    }
    const digest=createHash('sha256'); let size=0;
    const verify=new Transform({transform(chunk,_encoding,done){
      size+=chunk.length;
      if(size>release.size) return done(Error('Taille incorrecte'));
      digest.update(chunk);progress(Math.floor(100*size/release.size));done(null,chunk);
    }});
    await pipeline(source, verify, createWriteStream(part,{flags:'wx'}));
    if(size!==release.size || 'sha256:'+digest.digest('hex')!==release.digest) throw Error();
    await rename(part,target);
    return target;
  } catch {
    await rm(part,{force:true}).catch(()=>{});
    throw Error('Téléchargement incomplet ou fichier non conforme.');
  }
}
