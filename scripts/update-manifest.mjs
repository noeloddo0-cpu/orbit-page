import path from 'node:path';
import { readFile, rename, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fileDigest } from '../orbit-updates.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const {version}=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
const name='Orbit-Setup-'+version+'.exe', folder=path.join(root,'dist');
const target=path.join(folder,name),manifest=path.join(folder,'orbit-update.json');
const data={version,name,size:(await stat(target)).size,digest:await fileDigest(target)};
await writeFile(manifest+'.tmp',JSON.stringify(data,null,2)+'\n','utf8');
await rename(manifest+'.tmp',manifest);
console.log('Version '+version+' disponible dans le canal local.');

