const CACHE="orbit-shell-v70";
const CORE=["/","/manifest.webmanifest","/app-config.json","/application-kinds.cjs","/icon.svg","/launcher.css","/launcher.js","/themes/refinement.css","/themes/orbit-play/assets/SourceSans3-400-latin.woff2","/themes/orbit-play/assets/SourceSans3-400-latin-ext.woff2","/themes/orbit-play/assets/SourceSans3-600-latin.woff2","/themes/orbit-play/assets/SourceSans3-600-latin-ext.woff2","/themes/sillage/assets/BarlowSemiCondensed-400-latin.woff2","/themes/sillage/assets/BarlowSemiCondensed-400-latin-ext.woff2","/themes/sillage/assets/BarlowSemiCondensed-600-latin.woff2","/themes/sillage/assets/BarlowSemiCondensed-600-latin-ext.woff2"];
CORE.push("/themes/orbit-play/welcome-hub.js?v=69","/themes/orbit-play/big-screen.js","/themes/orbit-play/big-screen.css");
CORE.push("/themes/orbit-play/big-screen.js?v=tiles-113","/themes/orbit-play/big-screen.css?v=collection-2","/launcher.js?v=desktop-totals-114","/desktop-visuals.js","/desktop-visuals.css","/desktop-stories.js","/desktop-stories.css","/desktop-gallery.js","/desktop-gallery.css","/desktop-game-page.mjs","/desktop-studio.mjs","/desktop-journal.mjs","/desktop-trophies.js","/library-mosaic.js","/library-mosaic.css","/library-panel.css","/statistics-hub.js","/statistics-hub.css","/cinema-ui.js","/cinema-ui.css","/hub.js","/home-design.js","/home-studio.js","/home-studio.css","/hub-data.js","/hub.css","/cinema-progress.js","/cinema-page.js","/cinema-page.css","/themes/statistics-data.js","/themes/orbit-play/console-sound.js?v=48","/themes/orbit-play/trophy-cups.js?v=63","/themes/orbit-play/trophy-views.js?v=tiles-113","/themes/orbit-play/console-pages.js?v=paths-1","/themes/orbit-play/system-screens.js?v=tiles-113");
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("orbit-shell-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put("/",copy));}return response;}).catch(()=>caches.match("/").then(response=>response||Response.error())));return;
 }
 if(url.pathname==="/app-config.json"||url.pathname==="/manifest.webmanifest"){
  event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;}).catch(()=>caches.match(request).then(response=>response||Response.error())));return;
 }
 if(url.pathname.startsWith("/covers/")){
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;})));return;
 }
 if(CORE.includes(url.pathname)||url.pathname==="/sw.js")event.respondWith(caches.match(request).then(cached=>cached||fetch(request)));
});
