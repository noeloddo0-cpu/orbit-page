import {createCipheriv,createDecipheriv,randomBytes,scrypt,createHash} from 'node:crypto';
import {gzip,gunzip} from 'node:zlib';
import {promisify} from 'node:util';
import {readFile,writeFile,rename,stat,readdir,lstat} from 'node:fs/promises';
import {join} from 'node:path';

const derive=promisify(scrypt),zip=promisify(gzip),unzip=promisify(gunzip);
const marker=Buffer.from('ORBIT120');
const pattern=/^Orbit-([a-f0-9]{16})\.orbit$/;
export const portable=['desktop-preferences.json','psn-trophies.json','psn-reference.json','steam-trophy-history.json'];
export async function readExtras(dir){
  const extras={};
  for(const name of portable){
    try{extras[name]=JSON.parse(await readFile(join(dir,name),'utf8'))}
    catch(e){if(e.code!=='ENOENT')throw e}
  }
  return extras;
}
export function validExtras(bundle){
  if(!bundle.extras)return true;
  return typeof bundle.extras==='object'&&!Array.isArray(bundle.extras)&&
    Object.entries(bundle.extras).every(([k,v])=>portable.includes(k)&&v&&typeof v==='object'&&!Array.isArray(v));
}
export function validCover(name){
  return typeof name==='string'&&name.length<=255&&!/[\\/:*?"<>|\x00-\x1f]/.test(name)&&!/^(\.+|con|aux|nul|prn|com\d|lpt\d)\./i.test(name);
}
export async function seal(bundle,password){
  const salt=randomBytes(16),iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',await derive(password,salt,32),iv);
  const data=await zip(JSON.stringify(bundle),{level:1});
  if(data.length>300*1024*1024)throw Error('Archive trop volumineuse.');
  const bytes=Buffer.concat([cipher.update(data),cipher.final()]);
  return Buffer.concat([marker,salt,iv,cipher.getAuthTag(),bytes]);
}
export async function unseal(bytes,password){
  if(bytes.length<53||!bytes.subarray(0,8).equals(marker))throw Error('Archive incompatible.');
  const decipher=createDecipheriv('aes-256-gcm',await derive(password,bytes.subarray(8,24),32),bytes.subarray(24,36));
  decipher.setAuthTag(bytes.subarray(36,52));
  const compressed=Buffer.concat([decipher.update(bytes.subarray(52)),decipher.final()]);
  return JSON.parse(await unzip(compressed,{maxOutputLength:440*1024*1024}));
}
export async function sharedCopies(folder,device){
  const files=(await readdir(folder,{withFileTypes:true})).filter(f=>f.isFile()&&pattern.test(f.name)).slice(0,40);
  return Promise.all(files.map(async f=>{
    const info=await stat(join(folder,f.name));
    return {name:f.name,local:f.name==='Orbit-'+device+'.orbit',at:info.mtimeMs,size:info.size};
  }));
}
export async function receive(folder,name,password){
  if(!pattern.test(name))throw Error('Nom invalide.');
  const file=join(folder,name),info=await lstat(file);
  if(!info.isFile()||info.size>301*1024*1024)throw Error('Archive invalide.');
  return unseal(await readFile(file),password);
}
export async function sendCopy(folder,device,password,bundle){
  if(!/^[a-f0-9]{16}$/.test(device))throw Error('Appareil invalide.');
  const file=join(folder,'Orbit-'+device+'.orbit');
  const temp=file+'.'+randomBytes(8).toString('hex')+'.tmp';
  const bytes=await seal(bundle,password);
  await writeFile(temp,bytes,{flag:'wx'});
  const hash=b=>createHash('sha256').update(b).digest('hex');
  if(hash(await readFile(temp))!==hash(bytes))throw Error('Copie incomplète.');
  await rename(temp,file);
}
export async function fingerprint(dir){
  const hash=createHash('sha256');
  const files=['library.json','settings.json','recap.json','cinema.json','meta.json',...portable,'covers'];
  for(const file of files){
    const info=await stat(join(dir,file)).catch(()=>null);
    if(info)hash.update(file+':'+info.size+':'+info.mtimeMs);
  }
  return hash.digest('hex');
}
