/* Google Drive, opcional: cada dispositivo guarda su copia en la carpeta «Mi biblioteca» del Drive de cada persona.
   Se entra por redirección, sin código de Google en la página. El permiso es drive.file: solo se ven los archivos que crea esta app.
   El acceso dura una hora y vive en la memoria de la página: ni se guarda ni va en las copias. */
const Drive=(()=>{
'use strict';
const PERMISO='https://www.googleapis.com/auth/drive.file', API='https://www.googleapis.com/drive/v3/', SUBE='https://www.googleapis.com/upload/drive/v3/files', CARPETA='application/vnd.google-apps.folder';
const K='biblioteca_drive', E='biblioteca_drive_ida';
let acceso='';
const lee=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch(e){return {}}}, pon=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const fallo=(c,t)=>Object.assign(new Error(t||c),{drive:c});
const nombrePropio=()=>{const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad/.test(u)||/Mac/.test(u)&&navigator.maxTouchPoints>1?'iPad':/Android/.test(u)?'Móvil Android':/Mac/.test(u)?'Mac':'Ordenador'};
/* Este dispositivo: un identificador al azar y el nombre que se ve en Drive */
function yo(o){const d=lee(K);if(!d.id)d.id=Datos.uid();if(!d.nombre)d.nombre=nombrePropio();Object.assign(d,o);pon(K,d);return d}
const vuelta=()=>new URL('copia.html',location.href).href.split(/[?#]/)[0];
/* Ir a Google. Para cambiar de forma de entrar, basta con tocar entra() y vuelve() */
function entra(accion,otraCuenta){
  const s=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join(''), d=lee(K);pon(E,{s,accion,t:Date.now()});
  const q=new URLSearchParams({client_id:Datos.DRIVE,redirect_uri:vuelta(),response_type:'token',scope:PERMISO,state:s});
  if(otraCuenta||!d.correo)q.set('prompt','select_account');else q.set('login_hint',d.correo);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+q);
}
/* Al volver: {accion} o {accion,error}; null si no se viene de Google. Solo vale una ida reciente que saliera de aquí */
function vuelve(hash){
  const h=new URLSearchParams(String(hash).slice(1));if(!h.has('state')||!h.has('access_token')&&!h.has('error'))return null;
  const i=lee(E);try{localStorage.removeItem(E)}catch(e){}
  if(!i.s||i.s!==h.get('state')||Date.now()-i.t>9e5)return {accion:'',error:'vuelta'};
  if(h.has('error'))return {accion:i.accion,error:h.get('error')==='access_denied'?'permiso':'google'};
  if(!(h.get('scope')||'').split(' ').includes(PERMISO))return {accion:i.accion,error:'permiso'};
  acceso=h.get('access_token');return {accion:i.accion};
}
const mira=async r=>{if(r.ok)return r;let m='';try{m=JSON.stringify((await r.json()).error)}catch(e){}
  throw fallo(r.status===401?'caducado':/storageQuotaExceeded/.test(m)?'lleno':/accessNotConfigured|SERVICE_DISABLED/.test(m)?'apagado':r.status===404?'falta':'google',r.status+' '+m.slice(0,300))};
async function pide(u,o={}){let r;try{r=await fetch(u,{...o,headers:{Authorization:'Bearer '+acceso,...o.headers}})}catch(e){if(e.name==='AbortError')throw e;throw fallo('red')}return mira(r)}
const json=(u,o)=>pide(u,o).then(r=>r.json()), cuerpo=(method,b)=>({method,body:JSON.stringify(b),headers:{'Content-Type':'application/json; charset=UTF-8'}});
async function lista(q){let l=[],p='';do{const j=await json(API+'files?'+new URLSearchParams({q:q+' and trashed=false',spaces:'drive',pageSize:'100',orderBy:'modifiedTime desc',fields:'nextPageToken,files(id,name,size,modifiedTime,appProperties)',...(p?{pageToken:p}:{})}));l.push(...(j.files||[]));p=j.nextPageToken}while(p);return l}
const marca=(k,v)=>`appProperties has { key='${k}' and value='${v}' }`;
async function carpeta(){const l=await lista(marca('biblioteca','carpeta'));return l.length?l[0].id:(await json(API+'files?fields=id',cuerpo('POST',{name:'Mi biblioteca',mimeType:CARPETA,appProperties:{biblioteca:'carpeta'}}))).id}
/* Las copias que hay, una por dispositivo, primero la más reciente */
const copias=async()=>(await lista(marca('biblioteca','copia'))).map(f=>{const a=f.appProperties||{};return {id:f.id,disp:a.disp||'',nombre:a.nombre||f.name.replace(/\.zip$/i,''),n:+a.n||0,tam:+f.size||0,cuando:Date.parse(f.modifiedTime)||0,version:f.modifiedTime,mia:a.disp===yo().id}});
async function correo(){try{const j=await json(API+'about?fields=user(emailAddress)');if(j.user&&j.user.emailAddress)yo({correo:j.user.emailAddress})}catch(e){if(e.drive==='caducado')throw e}}
/* Sube la copia de este dispositivo encima de la suya anterior; Drive guarda un tiempo las versiones viejas */
async function guarda(blob,n,anterior,w){
  const d=yo(), meta={name:`Copia de ${d.nombre}.zip`,mimeType:'application/zip',appProperties:{biblioteca:'copia',disp:d.id,nombre:d.nombre.slice(0,40),n:String(n)}};
  if(!anterior)meta.parents=[await carpeta()];
  const o=cuerpo(anterior?'PATCH':'POST',meta);o.headers['X-Upload-Content-Type']='application/zip';o.headers['X-Upload-Content-Length']=String(blob.size);
  const donde=(await pide(SUBE+(anterior?'/'+encodeURIComponent(anterior):'')+'?uploadType=resumable&fields=id',o)).headers.get('Location');
  if(!donde||!/^https:\/\/www\.googleapis\.com\//.test(donde))throw fallo('google','sin dirección de subida');
  await new Promise((ok,mal)=>{const x=new XMLHttpRequest();x.open('PUT',donde);x.setRequestHeader('Content-Type','application/zip');
    x.upload.onprogress=e=>{if(!w.vivo())return x.abort();if(e.lengthComputable)w.sube(e.loaded/e.total)};x.onabort=()=>mal(fallo('cancelado'));x.onerror=()=>mal(fallo('red'));
    x.onload=()=>x.status<300?ok():mal(fallo(x.status===401?'caducado':/storageQuotaExceeded/.test(x.responseText)?'lleno':'google',x.status+' '+x.responseText.slice(0,200)));x.send(blob)});
}
async function baja(c,w){
  const r=await pide(API+'files/'+encodeURIComponent(c.id)+'?alt=media'), t=c.tam||+r.headers.get('Content-Length')||0, l=r.body.getReader(), p=[];let n=0;
  for(;;){let x;try{x=await l.read()}catch(e){throw fallo('red')}if(x.done)break;if(!w.vivo()){l.cancel();throw fallo('cancelado')}p.push(x.value);n+=x.value.length;if(t)w.sube(n/t)}
  if(c.tam&&n!==c.tam)throw fallo('red','a medias');
  return new File(p,c.nombre+'.zip',{type:'application/zip'});
}
/* Lo ya traído, para no ofrecerlo marcado otra vez */
const vistas=()=>lee(K).vistas||{}, anotaVistas=l=>{const v=vistas();for(const c of l)v[c.id]=c.version;yo({vistas:v})};
const olvida=()=>{acceso='';const d=yo();pon(K,{id:d.id,nombre:d.nombre,vistas:d.vistas})};
return {entra,vuelve,yo,dentro:()=>!!acceso,sal:()=>{acceso=''},copias,correo,guarda,baja,vistas,anotaVistas,olvida,marca};
})();
