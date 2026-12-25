// Versioned static app-shell cache. Does not capture or cache camera data.
const CACHE='bully-shell-0.1.15';
const ASSETS=['./','./index.html','./styles.css','./manifest.webmanifest','./assets/bully-logo.png','./assets/bully-icon-192.png','./assets/bully-icon-512.png','./src/app.js','./src/domain.js','./src/camera.js','./src/ai-vision.js','./src/hybrid-vision.js','./src/score-voice.js','./src/auto-calibration.js','./src/geometry.js','./src/vision.js','./src/view-registration.js','./src/dataset.js','./replay.html','./src/replay.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bully-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;const url=new URL(e.request.url);const isAsset=ASSETS.some(a=>new URL(a,self.location.href).pathname===url.pathname);if(!isAsset)return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request)))});
// The optional AI runtime is large. Fetch on first use rather than blocking
// installation of the scoring app. Model/version files are kept under this release cache.
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 const scope=new URL('./',self.location.href);
 if(!u.pathname.startsWith(scope.pathname+'models/')&&!u.pathname.startsWith(scope.pathname+'vendor/litert/'))return;
 e.respondWith((async()=>{let c;try{c=await caches.open(CACHE);const hit=await c.match(e.request);if(hit)return hit}catch{}const response=await fetch(e.request);if(response.ok&&c)try{await c.put(e.request,response.clone())}catch{}return response;})())
});
