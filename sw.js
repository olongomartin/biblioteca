/* Mi biblioteca · sin conexión, las tres páginas.
   Lo ligero se pide siempre a la red (versión nueva) y, si no responde en 4 s o no hay red, se abre la copia del dispositivo.
   Lo pesado (lectores, letras, texto de imágenes) no cambia: sale siempre de la copia. Si cambia, sube PESADO.
   Los libros y documentos no pasan por aquí: están en IndexedDB. */
const APP='biblioteca-app-v33', PESADO='biblioteca-pesado-v1', D='digital/';
const LIGERO=['index.html','copia.html','guia.html','copia.js','datos.js','vistas.js','lote.js','recorte.js','portadas.js','drive.js','estilo.css','manifest.json','icono-180.png','icono-192.png','icono-512.png',...['index.html','app.js','read.js','library.js','backup.js','ocr.js','free.js','phone.js','style.css','union.css','fonts.css'].map(f=>D+f)];
const LECTOR=[...['cabin-latin-ext','cabin-latin','librecaslontext-latin-ext','librecaslontext-latin'].map(f=>D+'fonts/'+f+'.woff2'),...['jszip','mammoth.browser','marked','pdf','pdf.worker','purify'].map(f=>D+'lib/'+f+'.min.js')];
const IMAGENES=['core.wasm.js','eng.traineddata.gz','spa.traineddata.gz','tesseract.min.js','worker.min.js'].map(f=>D+'ocr/'+f);
const url=f=>new URL(f,self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(LIGERO.map(f=>new Request(url(f),{cache:'reload'})))).then(()=>self.skipWaiting())));
/* El dominio se comparte con otras apps: solo se borran las copias antiguas de esta */
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('biblioteca-')&&x!==APP&&x!==PESADO).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
/* Al abrir, la página pregunta: se baja lo que falte y se contesta si ya está todo */
async function entero(){let si=true;for(const [n,l] of[[APP,LIGERO],[PESADO,[...LECTOR,...IMAGENES]]]){const c=await caches.open(n);for(const f of l)if(!await c.match(url(f)))try{await c.add(new Request(url(f),{cache:'reload'}))}catch(x){si=false}}return si}
let yendo=null;
self.addEventListener('message',e=>{if(e.data==='check')e.waitUntil((yendo=yendo||entero().finally(()=>yendo=null)).then(ready=>e.source&&e.source.postMessage({ready})))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin)return;
  let f=(u.origin+u.pathname).slice(self.registration.scope.length);if(f===''||f.endsWith('/'))f+='index.html';const k=url(f);
  if(LECTOR.includes(f)||IMAGENES.includes(f))return e.respondWith(caches.open(PESADO).then(async c=>(await c.match(k))||fetch(r).then(x=>{if(x.status===200)e.waitUntil(c.put(k,x.clone()));return x})));
  if(!LIGERO.includes(f))return;
  const copia=()=>caches.open(APP).then(c=>c.match(k));
  const red=fetch(k,{cache:'no-cache'}).then(async x=>{if(x.ok){const c=await caches.open(APP);await c.put(k,x.clone())}return x});
  e.waitUntil(red.catch(()=>{}));
  e.respondWith(Promise.race([red.then(async x=>x.ok?x:(await copia())||x),new Promise(ok=>setTimeout(ok,4000)).then(copia).then(x=>x||red)]).catch(async()=>(await copia())||Response.error()));
});
