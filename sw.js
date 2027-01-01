/* Mi biblioteca · sin conexión.
   Con conexión se pide siempre la versión nueva; si no hay red (o tarda más de 4 s), se abre la copia guardada.
   Los libros no pasan por aquí: están en IndexedDB, en el dispositivo. */
const CACHE='biblioteca-app-v1', APP='./index.html', TODO=[APP,'./manifest.json','./icono-180.png','./icono-192.png','./icono-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(TODO.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
/* El dominio se comparte con otras apps: solo se borran las copias antiguas de esta */
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('biblioteca-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const app=e.request.mode==='navigate'&&/\/(index\.html)?$/.test(u.pathname);
  if(!app&&!TODO.some(t=>new URL(t,self.registration.scope).pathname===u.pathname))return;
  const llave=app?new URL(APP,self.registration.scope).href:u.origin+u.pathname;
  const red=fetch(llave,{cache:'no-cache'}).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(llave,r.clone())}return r});
  e.waitUntil(red.catch(()=>{}));
  const copia=()=>caches.open(CACHE).then(c=>c.match(llave));
  const espera=new Promise(ok=>setTimeout(ok,4000)).then(copia).then(r=>r||red);
  e.respondWith(Promise.race([red.then(async r=>r.ok?r:(await copia())||r),espera]).catch(async()=>(await copia())||Response.error()));
});
