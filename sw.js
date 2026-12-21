const CACHE='dafati-v6.0.0-beta.25-social2';const FILES=['./','./index.html','./guide.html','./v6/guide-public22.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./v6/browser-cloud.js','./v6/app-beta3.js','./v6/beta17.js','./v6/pdf17.js','./v6/kufi.css','./v6/cover-home.svg','./v6/cover-commercial.svg','./v6/cover-renovation.svg'];
const urls=new Set(FILES.map(x=>new URL(x,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dafati-v')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!urls.has(e.request.url))return;e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)));});
