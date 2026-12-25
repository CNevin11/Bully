// Versioned static app-shell cache. Does not capture or cache camera data.
const CACHE='bully-shell-0.1.12';
const ASSETS=['./','./index.html','./styles.css','./manifest.webmanifest','./assets/bully-logo.png','./assets/bully-icon-192.png','./assets/bully-icon-512.png','./src/app.js','./src/domain.js','./src/camera.js','./src/auto-calibration.js','./src/geometry.js','./src/vision.js','./src/view-registration.js','./src/dataset.js','./replay.html','./src/replay.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bully-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;const url=new URL(e.request.url);const isAsset=ASSETS.some(a=>new URL(a,self.location.href).pathname===url.pathname);if(!isAsset)return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request)))});
