/* Alta rápida de libros en papel: muchas fotos con ayuda de una IA externa, o muchos códigos seguidos.
   La app no se conecta a ninguna IA: prepara láminas numeradas y unas instrucciones, y lee la respuesta pegada.
   El lote se guarda en el dispositivo (clave «:lote»), para poder salir a la otra app y volver. */
const Lote=(()=>{
'use strict';
const MAX=60, CELDA=6;
let L=null;
const guardaL=()=>db?escribe((_,F)=>L?F.put(L,':lote'):F.delete(':lote')):Promise.resolve();
const instrucciones=()=>{
  const lomos=L.modo==='lomos', n=L.fotos.length, nums=L.fotos.map(f=>f.n);
  return `Eres un catalogador de libros. ${lomos?`Te paso ${n===1?'1 foto':n+' fotos'} de estanterías. Lee los lomos, de izquierda a derecha y de arriba abajo, y dame un objeto por cada libro.`:`Te paso ${Math.ceil(n/CELDA)===1?'1 imagen':Math.ceil(n/CELDA)+' imágenes'} con ${n===1?'1 portada':n+' portadas'}. Cada portada lleva debajo su número, FOTO 1, FOTO 2… Dame un objeto por cada portada: ${nums.length===1?'la '+nums[0]:'de la '+nums[0]+' a la '+nums[nums.length-1]}.`}

Devuelve SOLO un array JSON dentro de un bloque de código, sin más texto. Cada objeto, con este esquema exacto:

{
  "foto": ${nums[0]},
  "titulo": "",
  "autor": "",
  "editorial": "",
  "coleccion": "",
  "anio": null,
  "paginas": null,
  "idioma": "",
  "generos": [],
  "temas": [],
  "sinopsis": "",
  "isbn": ""
}

Reglas:
- "foto": ${lomos?'el número de orden de la foto en la que sale el libro (la primera es la 1).':'el número escrito debajo de la portada. Es imprescindible y no se puede cambiar.'}
- Escribe título y autor como se leen, sin todo mayúsculas. Autor: nombre y apellidos.
- Si no sabes algo con seguridad, déjalo en null o "". No inventes año, páginas ni ISBN.
- "generos": 1 o 2 de esta lista si encajan: ${[...new Set([...Object.keys(COLOR),'Historia','Biografía','Infantil','Cómic','Ciencia','Viajes','Arte','Cocina',...todosGeneros()])].slice(0,30).join(', ')}.
- "temas": de 1 a 3. "sinopsis": 2 frases, solo si conoces el libro.
- ${lomos?'Si no puedes leer un lomo, no lo incluyas.':'Si no puedes leer una portada, inclúyela con su número y el título vacío.'}
- No dejes ninguno fuera. Si la respuesta es larga, sigue hasta el final.`;
};
/* Láminas: seis portadas por imagen, grandes y con su número debajo */
async function laminas(){
  const sal=[], abre=b=>new Promise((ok,mal)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=mal;i.src=u});
  if(L.modo==='lomos')return L.fotos.map(f=>new File([f.blob],`estanteria-${String(f.n).padStart(2,'0')}.jpg`,{type:'image/jpeg'}));
  for(let k=0;k<L.fotos.length;k+=CELDA){
    const g=L.fotos.slice(k,k+CELDA),col=Math.min(3,g.length),fil=Math.ceil(g.length/3),W=520,H=700,T=64,c=document.createElement('canvas');c.width=col*W;c.height=fil*(H+T);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.textAlign='center';x.font='bold 44px Arial,sans-serif';
    for(const [i,f] of g.entries()){const im=await abre(f.blob),e=Math.min((W-20)/im.width,(H-16)/im.height),w=im.width*e,h=im.height*e,X=(i%3)*W,Y=Math.floor(i/3)*(H+T);
      x.drawImage(im,X+(W-w)/2,Y+8+(H-16-h)/2,w,h);x.fillStyle='#000';x.fillText('FOTO '+f.n,X+W/2,Y+H+44);x.strokeStyle='#999';x.strokeRect(X,Y,W,H+T)}
    const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.88));c.width=0;sal.push(new File([b],`laminas-${String(k/CELDA+1).padStart(2,'0')}.jpg`,{type:'image/jpeg'}));
  }
  return sal;
}
async function carga(){if(!L&&db)try{L=await pide(db.transaction('fotos').objectStore('fotos').get(':lote'))||null}catch(e){}return L}
async function abreLote(){await carga()?envia():elige()}
/* Prepara las fotos sin código. Si ya había portadas esperando, se suman a ellas */
async function desde(files,sitio,modo='portadas',para='porleer'){
  await carga();const suma=L&&L.modo==='portadas'&&modo==='portadas'?L.fotos:[], tope=Math.max(0,(modo==='lomos'?10:MAX)-suma.length), fs=files.slice(0,tope), ok=[], rotas=[];let vivo=true;
  if(!fs.length)return envia(),di(`Ya hay ${suma.length} portadas esperando. Termina ese lote antes de añadir más.`);
  hoja(cab('Preparando las fotos','')+'<div class="hoja-b"><p class="nota" id="nLote" role="status"></p></div>',{alCerrar:()=>{vivo=false}});
  let n=Math.max(0,...suma.map(f=>f.n));
  for(const [i,f] of fs.entries()){$('#nLote').textContent=`${i+1} de ${fs.length}`;try{ok.push({n:++n,blob:await reduce(f,modo==='lomos'?2000:700)})}catch(x){n--;rotas.push(f.name)}if(!vivo)return}
  if(!ok.length){$('#nLote').textContent='No se ha podido leer ninguna de esas fotos. '+(rotas.some(heic)?HEIC:'');return}
  L={modo,estado:suma.length?L.estado:para,sitio:sitio||(suma.length?L.sitio:''),fotos:[...suma,...ok],t:Date.now()};try{await guardaL()}catch(x){/* sigue en memoria */}
  envia();if(files.length>fs.length)di(`Caben ${MAX} por lote. Quedan ${files.length-fs.length} para el siguiente.`);else if(rotas.length)di(`${plural(rotas.length,'foto no se ha podido leer','fotos no se han podido leer')}.`);
}
function elige(){
  let modo='portadas';
  hoja(cab('Elegir fotos','Todas de golpe')+`<div class="hoja-b">
    <div class="bloque"><p>¿Qué vas a fotografiar?</p><div class="seg"><button data-m="portadas" aria-pressed="true">Libros sueltos</button><button data-m="lomos" aria-pressed="false">Estanterías</button></div><p class="nota" id="nModo"></p></div>
    <div class="campo"><label for="lSitio">Dónde están (se pone en todos)</label><input id="lSitio" placeholder="Salón, estante 2" autocomplete="off"></div></div>
    <div class="hoja-p"><button class="btn" data-hacer="importa">Ya tengo la respuesta</button><label class="btn pri fin">Elegir fotos<input type="file" id="fLote" accept="image/*,.heic,.heif" multiple hidden></label></div>`);
  const nota=()=>$('#nModo').textContent=modo==='lomos'?'Una foto por balda, de cerca y de frente, que se lean los lomos. Es lo más rápido, pero entran sin portada.':'Una foto por libro: al código de barras, de cerca, o a la portada si no tiene. Pueden ir mezcladas: la app lee los códigos y aparta las portadas para pasárselas a tu IA.';nota();
  $$('[data-m]').forEach(b=>b.onclick=()=>{modo=b.dataset.m;$$('[data-m]').forEach(x=>x.setAttribute('aria-pressed',x===b));nota()});
  $('#fLote').onchange=e=>{
    const fs=[...e.target.files], sitio=$('#lSitio').value.trim();e.target.value='';if(!fs.length)return;
    if(modo==='lomos')desde(fs,sitio,'lomos');else serie({files:fs,sitio});
  };
}
function envia(){
  const n=L.fotos.length, lam=L.modo==='lomos'?n:Math.ceil(n/CELDA), tactil=matchMedia('(pointer:coarse)').matches;let fs=null;
  hoja(cab(L.modo==='lomos'?plural(n,'foto de estantería','fotos de estanterías'):plural(n,'portada','portadas'),'Este lote se guarda: puedes salir y volver')+`<div class="hoja-b">
    <div class="bloque"><h3>1. Copia las instrucciones</h3><p>Pégalas en un chat nuevo de tu IA.</p><button class="btn" id="lCopia">Copiar instrucciones</button></div>
    <div class="bloque"><h3>2. Añade ${lam===1?'la imagen':'las '+lam+' imágenes'} al mismo chat</h3><p>${L.modo==='lomos'?'En este orden.':'Son tus portadas, numeradas y juntas de seis en seis.'}</p><button class="btn" id="lFotos" disabled>Preparando…</button></div>
    <div class="bloque campo"><h3>3. Pega aquí su respuesta</h3><p>Entera, desde [ hasta ].</p><textarea id="lResp" spellcheck="false" aria-label="Respuesta de la IA"></textarea><p class="nota" id="nResp" role="status"></p></div></div>
    <div class="hoja-p"><button class="btn peligro" id="lTira">Descartar lote</button><button class="btn pri fin" id="lLee">Revisar libros</button></div>`,{sucio:()=>!!$('#lResp').value.trim()});
  $('#lCopia').onclick=()=>copiaTxt(instrucciones(),'Instrucciones copiadas');
  const b=$('#lFotos');laminas().then(r=>{fs=r;if(!b.isConnected)return;b.disabled=false;b.textContent=(tactil?'Guardar o compartir ':'Descargar ')+(lam===1?'la imagen':'las '+lam+' imágenes')},()=>{b.textContent='No se han podido preparar'});
  b.onclick=async()=>{
    if(tactil&&navigator.canShare&&navigator.canShare({files:fs}))try{await navigator.share({files:fs});return}catch(e){if(e.name==='AbortError')return}
    for(const f of fs){const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4);await new Promise(o=>setTimeout(o,250))}
  };
  $('#lTira').onclick=async()=>{if(!confirm('Se descartan las fotos de este lote. Los libros que ya añadiste no se tocan. ¿Seguir?'))return;L=null;await guardaL().catch(()=>{});cierra(true)};
  $('#lLee').onclick=()=>{const t=$('#lResp').value, l=t.trim()&&leeJSON(t);if(!l){$('#nResp').textContent=t.trim()?'No encuentro libros ahí. Copia la respuesta entera. Si la IA la cortó, pídele que siga y pega las dos partes en una sola lista.':'Pega antes la respuesta de la IA.';return}revisa(l)};
}
/* Casa cada libro con su foto por el número. Si la IA no lo puso y salen tantos como fotos, por orden */
function casa(l){
  const num=r=>parseInt(String(r.foto==null?'':r.foto).replace(/\D+/g,''))||0, sin=l.every(r=>!num(r))&&l.length===L.fotos.length, visto=new Set();
  return l.map((r,i)=>{const n=sin?L.fotos[i].n:num(r);let f=L.modo==='portadas'&&L.fotos.find(x=>x.n===n);if(f&&visto.has(n))f=null;if(f)visto.add(n);const {foto,portada,...q}=r;
    return {r:{...q,estado:L.estado||'porleer',ubicacion:r.ubicacion||L.sitio},f}});
}
function revisa(l){
  const x=casa(l), falta=L.modo==='portadas'?L.fotos.filter(f=>!x.some(y=>y.f===f)):[], us=[];
  const I=Datos.indice(books), H=x.map(y=>I.busca(normaliza(y.r))), D=x.map(()=>({que:'',nota:''})), pregunta=i=>H[i]&&(H[i].rel==='otra'||H[i].rel==='duda');
  hoja(cab('Revisa antes de añadir','Corrige lo que haga falta. Lo demás puedes completarlo luego')+`<div class="hoja-b">
    ${falta.length?`<p class="aviso">La IA no ha contestado a ${falta.length===1?'la foto '+falta[0].n:'las fotos '+falta.map(f=>f.n).join(', ')}. ${falta.length===1?'Se queda':'Se quedan'} en el lote para otro intento.</p>`:''}
    <ul class="filas lote">${x.map((y,i)=>{const d=H[i], duda=d&&d.rel==='duda';let u='';if(y.f){u=URL.createObjectURL(y.f.blob);us.push(u)}
      return `<li><input type="checkbox" data-i="${i}" ${duda?'hidden':''} ${d&&d.rel!=='otra'?'':'checked'} aria-label="Añadir ${esc(y.r.titulo||'este libro')}">${u?`<img src="${u}" alt="">`:'<span class="mini"></span>'}<span class="d"><input data-t="${i}" value="${esc(y.r.titulo||y.r.title)}" placeholder="Título" aria-label="Título"><input data-a="${i}" value="${esc(y.r.autor||y.r.author)}" placeholder="Autor" aria-label="Autor">${pregunta(i)?`<div data-c="${i}">${Datos.controlEd(esc,{rel:d.rel,k:i,d:D[i],q:d.b})}</div>`:d?`<small>${d.b.estado==='deseo'?'Está en «Lo quiero». Si lo marcas, pasa a tus libros':'Ya lo tienes. Si lo marcas, se completa lo que le falte'}</small>`:''}</span></li>`}).join('')}</ul></div>
    <div class="hoja-p"><button class="btn" id="lAtras">Volver</button><button class="btn pri fin" id="lMete"></button></div>`,{alCerrar:()=>us.forEach(u=>URL.revokeObjectURL(u)),sucio:()=>true});
  const on=()=>$$('#hoja [data-i]').filter(c=>c.checked).map(c=>+c.dataset.i), pie=()=>{const n=on().length;$('#lMete').textContent=n?`Añadir ${n}`:'Añadir';$('#lMete').disabled=!n};pie();
  $('#hoja .lote').onchange=e=>{const i=e.target.dataset.que;if(i!==undefined){D[i].que=e.target.value;$(`[data-c="${i}"]`).innerHTML=Datos.controlEd(esc,{rel:H[i].rel,k:i,d:D[i],q:H[i].b});$(`#hoja [data-i="${i}"]`).checked=['mismo','nueva'].includes(e.target.value)}pie()};
  $('#hoja .lote').oninput=e=>{const i=e.target.dataset.nota;if(i!==undefined)D[i].nota=e.target.value};$('#lAtras').onclick=()=>envia();
  $('#lMete').onclick=async()=>{
    const k=on(), sel=k.map(i=>({...x[i].r,title:'',author:'',titulo:$(`[data-t="${i}"]`).value.trim()||(x[i].f?`Sin título (foto ${x[i].f.n})`:'Sin título '+(i+1)),autor:$(`[data-a="${i}"]`).value.trim(),blob:x[i].f?x[i].f.blob:null,...(pregunta(i)?{que:H[i].rel==='otra'?'nueva':D[i].que,con:H[i].b.id,nota:D[i].nota}:{})}));$('#lMete').disabled=true;
    try{const r=await mete(sel);
      const quedan=L.modo==='portadas'?falta:[];if(quedan.length)L.fotos=quedan;else L=null;await guardaL().catch(()=>{});
      cierra(true);pinta();persiste();di([r.nuevos&&plural(r.nuevos,'libro añadido','libros añadidos'),r.comp&&plural(r.comp,'completado','completados'),quedan.length&&plural(quedan.length,'foto pendiente','fotos pendientes')].filter(Boolean).join(', ')||'No había nada nuevo');
    }catch(e){di('No se han podido guardar. Puede que falte espacio.');const b=$('#lMete');if(b)b.disabled=false}
  };
}

/* Chrome y Edge no abren las fotos HEIC del iPhone */
const heic=n=>/\.hei[cf]$/i.test(n), HEIC='Las fotos .heic del iPhone no se abren en este navegador: pásalas por WhatsApp o por correo y llegarán en .jpg.';
/* ---------- Varios códigos seguidos ---------- */
function serie(ini={}){
  const pc=!!ini.files||!matchMedia('(any-pointer:coarse)').matches, M=new Map();let resto=[],leyendo=false,flujo=null,vivo=true,ult='';
  hoja(cab(ini.files?'Libros de tus fotos':'Escanear códigos',pc?'Con las fotos que hiciste con el móvil':'Pasa los códigos uno tras otro. No hace falta esperar')+`<div class="hoja-b"><div class="visor" id="visor" ${pc?'hidden':''}><video id="vid" playsinline muted autoplay></video></div><p class="nota" id="nCam" role="status">${pc?'Elige todas las fotos de golpe: códigos de barras y portadas, mezclados.':'Abriendo la cámara…'}</p>
    ${BARRA('bSerie')}<ul class="filas" id="sLista"></ul><div class="campo" style="margin-top:14px"><label for="sPara">Guardar en</label><select id="sPara"><option value="porleer">Mis libros</option><option value="deseo">Lo quiero (aún no lo tengo)</option></select></div><div class="campo"><label for="sSitio">Dónde están (se pone en todos)</label><input id="sSitio" value="${esc(ini.sitio||'')}" placeholder="Salón, estante 2" autocomplete="off"></div></div>
    <div class="hoja-p"><label class="btn">${ini.files?'Más fotos':pc?'Elegir fotos':'Usar fotos'}<input type="file" id="fSerie" accept="image/*,.heic,.heif" multiple hidden></label>${pc&&!ini.files?'<button class="btn" id="sCam">Usar la cámara</button>':''}<button class="btn pri fin" id="sGuarda" disabled>Guardar</button></div>`,
    {sucio:()=>M.size+resto.length>0,alCerrar:()=>{vivo=false;if(flujo)flujo.getTracks().forEach(t=>t.stop())}});
  const nota=t=>{if(vivo)$('#nCam').textContent=t};
  const relaciona=(i,x)=>{if(!x.d||!x.d.titulo)return null;const h=Datos.indice(books).busca(normaliza({...x.d,isbn:i}));x.h=h;x.dec=x.dec||{que:'',nota:''};return h};
  let espera=false;const destino=()=>$('#sPara')?$('#sPara').value:'porleer';
  const lis=()=>{if(!vivo)return;if($('#sLista').contains(document.activeElement)&&document.activeElement.tagName==='INPUT'){espera=true;return}const l=[...M].reverse();$('#sLista').innerHTML=l.map(([i,x])=>`<li><label>${x.d&&x.d.fotoBlob?`<img src="${x.u=x.u||URL.createObjectURL(x.d.fotoBlob)}" alt="">`:'<span class="mini"></span>'}<span class="d">${esc(x.d&&x.d.titulo||i)}<small>${esc(x.d&&x.d.titulo?x.d.autor:x.fin?'Sin datos. Se guarda con su ISBN para completarlo luego':'Buscando título y autor…')}</small>${x.fin?'':'<div class="prog va"><i></i></div>'}${(h=>h&&(h.rel==='otra'||h.rel==='duda')?Datos.controlEd(esc,{rel:h.rel,k:i,d:x.dec,q:h.b}):h?`<small>${h.b.estado==='deseo'?(destino()==='deseo'?'Ya está en «Lo quiero»':'Lo querías: pasa a tus libros'):'Ya lo tienes: se completa lo que le falte'}</small>`:'')(relaciona(i,x))}</span></label><button class="btn" data-q="${i}" aria-label="Quitar ${esc(x.d&&x.d.titulo||i)}">Quitar</button></li>`).join('');
    $('#sLista').querySelectorAll('li').forEach(x=>x.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px');$('#sGuarda').disabled=leyendo||!(M.size+resto.length);$('#sGuarda').textContent=M.size?`Guardar ${M.size}`+(resto.length?' y seguir':''):resto.length?'Seguir con '+plural(resto.length,'portada','portadas'):'Guardar'};
  /* De dos en dos, para no saturar los buscadores */
  const cola=[];let yendo=0;const tira=()=>{while(yendo<2&&cola.length){const i=cola.shift(),x=M.get(i);if(!x)continue;yendo++;consulta(i,d=>{x.d=d;lis()}).then(d=>{x.d=d&&!d.error?d:null}).catch(()=>{}).then(()=>{x.fin=true;x.ok(x.d);yendo--;lis();tira()})}};
  const leido=i=>{const v=$('#visor');if(!v||v.hidden)return;v.classList.remove('bien');void v.offsetWidth;v.classList.add('bien')};
  const pon=i=>{if(M.has(i)){if(ult!==i)nota('Ese ya está en la lista.');ult=i;return}ult=i;const y=buscaIsbn(i);if(y&&(y.estado!=='deseo'||destino()==='deseo')){nota(y.estado==='deseo'?`«${corto(y.titulo)}» ya está en «Lo quiero».`:`Ya lo tienes: «${corto(y.titulo)}».`);return}
    if(navigator.vibrate)navigator.vibrate(60);const x={fin:!navigator.onLine};x.p=new Promise(ok=>x.ok=ok);M.set(i,x);leido();nota('Código leído. Puedes pasar el siguiente.');if(navigator.onLine){cola.push(i);tira()}lis()};
  $('#sLista').onchange=e=>{const q=e.target.dataset.que;if(q&&M.has(q)){M.get(q).dec.que=e.target.value;lis()}};
  $('#sLista').oninput=e=>{const q=e.target.dataset.nota;if(q&&M.has(q))M.get(q).dec.nota=e.target.value};
  $('#sLista').addEventListener('focusout',()=>{if(espera){espera=false;setTimeout(lis,0)}});
  $('#sLista').onclick=e=>{const q=e.target.dataset.q;if(q){M.delete(q);ult='';lis()}};
  const fotos=async fs=>{
    const rotas=[];let sin=0,antes=M.size;leyendo=true;lis();
    for(const [k,f] of fs.entries()){nota(`Mirando foto ${k+1} de ${fs.length}…`);barra($('#bSerie'),(k+.5)/fs.length);const i=await leeFoto(f);if(!vivo)return;if(i)pon(i);else if(i===null)rotas.push(f.name);else{resto.push(f);sin++}}
    leyendo=false;barra($('#bSerie'),false);lis();
    /* Ni un código: son portadas, y se pasa directamente a ellas */
    if(ini.files&&sin&&sin===fs.length&&!M.size)return desde(resto,$('#sSitio').value.trim(),'portadas',destino());
    nota([M.size>antes&&plural(M.size-antes,'código leído','códigos leídos'),fs.length-sin-rotas.length>M.size-antes&&'algunos ya estaban',sin&&(sin===1?'1 foto sin código: se trata como portada':`${sin} fotos sin código: se tratan como portadas`)].filter(Boolean).join(', ')+'.'+(rotas.length?` No se abre ${rotas.slice(0,8).join(', ')}. ${rotas.some(heic)?HEIC:''}`:''));
  };
  $('#sPara').onchange=()=>lis();
  $('#fSerie').onchange=e=>{const fs=[...e.target.files];e.target.value='';if(fs.length)fotos(fs)};
  $('#sGuarda').onclick=async()=>{const sitio=$('#sSitio').value.trim(), para=destino(), faltan=[...M.values()].filter(x=>x.fin&&(!x.d||!x.d.autor)).length, enCamino=[...M].filter(([,x])=>!x.fin), otras=resto;if(!M.size)return desde(otras,sitio,'portadas',para);
    const pend=[...M.values()].filter(x=>x.h&&x.h.rel==='duda'&&!x.dec.que).length;if(pend){nota(`Falta elegir qué hacer con ${plural(pend,'libro que quizá ya tienes','libros que quizá ya tienes')}.`);const s=[...$('#sLista').querySelectorAll('select')].find(y=>!y.value);if(s){s.scrollIntoView({block:'center'});s.focus()}return}
    $('#sGuarda').disabled=true;
    const l=[...M].filter(([,x])=>!(x.h&&x.h.rel==='duda'&&x.dec.que==='no')).map(([i,{d,h,dec}])=>({titulo:`Libro ${i}`,idioma:'',...(d?{...d,fotoBlob:undefined}:{}),isbn:i,ubicacion:para==='deseo'?'':sitio,estado:para,...(h?{que:h.rel==='otra'?'nueva':h.rel==='duda'?dec.que:'mismo',con:h.b.id,nota:dec.nota}:{}),blob:d&&d.fotoBlob||null}));
    try{const r=await mete(l);cierra(true);pinta();persiste();const m=([r.nuevos&&plural(r.nuevos,'libro añadido','libros añadidos'),r.comp&&plural(r.comp,'completado','completados')].filter(Boolean).join(', ')||'Nada que añadir')+(enCamino.length?`. Completando datos de ${enCamino.length}…`:'');
      /* No hay que esperar a los buscadores: lo que falte se rellena cuando llegue */
      if(enCamino.length){let n=0;Promise.all(enCamino.map(async([i,x])=>{const d=await x.p,b=buscaIsbn(i);if(b&&d&&await aplicaDatos(b.id,d).catch(()=>false)){n++;pinta()}})).then(()=>{if($('#velo').hidden)di(n?plural(n,'libro completado','libros completados'):'No hay más datos de esos libros')})}
      if(otras.length){await desde(otras,sitio,'portadas',para);di(m+'. Ahora, las portadas.')}else if(faltan)di(`${m}, ${faltan===1?'1 con huecos':faltan+' con huecos'}`,'Completar',()=>fuentes());else di(m)}catch(e){di('No se han podido guardar. Puede que falte espacio.');const g=$('#sGuarda');if(g)g.disabled=false}};
  const cam=()=>camara(s=>{flujo=s},()=>vivo,nota,pon);if(ini.files)fotos(ini.files);else if(pc)$('#sCam').onclick=()=>{$('#sCam').hidden=true;$('#visor').hidden=false;cam()};else cam();
}
return {abre:abreLote,fotos:elige,carga,serie,instrucciones,laminas,lote:()=>L,pon:x=>{L=x}};
})();
