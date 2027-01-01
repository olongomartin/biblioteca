/* Importar y exportar, para todo: papel y digital.
   La copia es un zip normal: Libros/ (los ficheros tal cual), Portadas/, biblioteca.json (papel) y visor-copia.json (digital,
   el formato de siempre del visor, para que las copias antiguas sigan valiendo).
   Al importar nunca se borra nada. De lo que ya está, gana la versión más reciente. */
{
'use strict';
const {plural,llano,tx,todos,normaliza,separa,clave,isbn13,mismo,tituloDe,hoy,entrega}=Datos;
const PAPEL='biblioteca.json', $=s=>document.querySelector(s), C=$('#copia');
let P=null, V=null, libros=[], docs=[];
const tam=n=>n<1e6?Math.max(1,Math.round(n/1e3))+' KB':(n/1e6).toLocaleString('es',{maximumFractionDigits:n<1e8?1:0})+' MB';
const cuando=t=>new Date(t).toLocaleString('es',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const I=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICO={sal:I('M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6'),elige:I('M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9'),tabla:I('M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14'),entra:I('M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14'),ok:I('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l2.8 2.8L16 9.5')};
const pon=h=>{C.innerHTML=h;C.focus({preventScroll:true});scrollTo(0,0)};
const mal=t=>{const p=$('#mal');if(p){p.textContent=t;p.hidden=!t;if(t)p.scrollIntoView({block:'nearest'})}};
const MAL='<p class="aviso mal" id="mal" role="alert" hidden></p>';
async function relee(){libros=(await todos(P,'libros')).map(normaliza);docs=await todos(V,'meta')}
const titulo=(t,x)=>t==='papel'?[x.titulo,x.autor]:[tituloDe(x)[0],[x.kind||KINDS[x.ext]||'Fichero',tam(x.size)].join(', ')];

/* ---------- Pantalla de inicio ---------- */
function inicio(aviso=''){
  const p=Datos.prefs(), peso=docs.reduce((s,f)=>s+f.size,0), total=libros.length+docs.length, cv=Datos.copiaVisor();
  const t=Math.min(p.copia||0,docs.length?cv:Infinity), cambios=(p.cambios||0)+docs.filter(f=>f.added>cv).length;
  pon(`${aviso?`<p class="aviso" role="status">${esc(aviso)}</p>`:''}${MAL}<h2>En este dispositivo</h2>
  <table class="cuadro"><tr><td>Libros en papel</td><td>${libros.length.toLocaleString('es')}</td></tr><tr><td>Documentos digitales</td><td>${docs.length.toLocaleString('es')}${peso?', '+tam(peso):''}</td></tr>
  <tr><td>Última copia completa</td><td>${t?esc(cuando(t)):'Ninguna'}</td></tr>${t&&cambios?`<tr><td>Cambios desde entonces</td><td>${cambios.toLocaleString('es')}</td></tr>`:''}</table>
  <h2>Exportar</h2><p>Crea un archivo para guardarlo o pasarlo a otro móvil u ordenador.</p>
  <button class="opcion" id="xTodo" ${total?'':'disabled'}>${ICO.sal}<span><b>Copia de todo</b><small>Libros, documentos, portadas, notas, marcadores y por dónde vas</small></span></button>
  <button class="opcion" id="xElige" ${total?'':'disabled'}>${ICO.elige}<span><b>Elegir qué exportar</b><small>Un libro, un documento o varios</small></span></button>
  <button class="opcion" id="xExcel" ${total?'':'disabled'}>${ICO.tabla}<span><b>Lista para Excel</b><small>Solo los datos, en una tabla. No sirve como copia</small></span></button>
  <h2 id="importar">Importar</h2><p>Abre una copia hecha aquí, en otro dispositivo o en el antiguo Visor de ficheros. Antes de guardar nada verás qué trae.</p>
  <label class="opcion">${ICO.entra}<span><b>Abrir una copia</b><small>Archivo .zip o .json</small></span><input type="file" id="abre" multiple style="position:absolute;opacity:0;width:1px;height:1px"></label>`);
  $('#xTodo').onclick=()=>prepara(new Set(libros.map(b=>b.id)),new Set(docs.map(f=>f.id)),true);
  $('#xElige').onclick=()=>elige();$('#xExcel').onclick=excel;
  $('#abre').onchange=e=>{const f=[...e.target.files];e.target.value='';abreCopias(f)};
}

/* ---------- Listas con casillas, para exportar y para importar ---------- */
/* grupos: [{nombre, filas:[{k, t, s, img, on, off}]}] */
function casillas(cab,grupos,boton,seguir,volver){
  const on=new Set(grupos.flatMap(g=>g.filas.filter(f=>f.on&&!f.off).map(f=>f.k))), todas=grupos.flatMap(g=>g.filas), activas=todas.filter(f=>!f.off);
  pon(`${cab}${MAL}${todas.length>8?'<div class="busca" style="margin:14px 0"><input type="search" id="filtra" placeholder="Buscar en la lista" aria-label="Buscar en la lista"></div>':''}<div id="grupos"></div><div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="va"></button></div>`);
  const ver=()=>{const w=llano($('#filtra')?.value||'').split(/\s+/).filter(Boolean);return grupos.map(g=>({...g,filas:g.filas.filter(f=>w.every(x=>llano(f.t+' '+f.s).includes(x)))})).filter(g=>g.filas.length)};
  const pie=()=>{$('#va').textContent=boton(on.size,activas.length);$('#va').disabled=!on.size;
    document.querySelectorAll('[data-g]').forEach(b=>{const l=grupos[b.dataset.g].filas.filter(f=>!f.off),t=l.every(f=>on.has(f.k));b.hidden=!l.length;b.textContent=t?'Quitar todos':'Elegir todos'})};
  const pinta=()=>{$('#grupos').innerHTML=ver().map(g=>`<div class="cab-l"><h3>${esc(g.nombre)}</h3><button data-g="${grupos.findIndex(x=>x.nombre===g.nombre)}"></button></div><ul class="filas">${g.filas.map(f=>`<li><label class="${f.off?'no':''}"><input type="checkbox" value="${esc(f.k)}" ${on.has(f.k)?'checked':''} ${f.off?'disabled':''}><span class="d">${esc(f.t)}<small>${esc(f.s)}</small></span></label></li>`).join('')}</ul>`).join('')||'<p>Nada con ese nombre.</p>';pie()};
  pinta();if($('#filtra'))$('#filtra').oninput=pinta;
  $('#grupos').onchange=e=>{e.target.checked?on.add(e.target.value):on.delete(e.target.value);pie()};
  $('#grupos').onclick=e=>{const b=e.target.closest('[data-g]');if(!b)return;const l=grupos[b.dataset.g].filas.filter(f=>!f.off),t=l.every(f=>on.has(f.k));l.forEach(f=>t?on.delete(f.k):on.add(f.k));pinta()};
  $('#atras').onclick=volver;$('#va').onclick=()=>seguir(on);
}
function elige(solo){
  const g=(tipo,l)=>l.map(x=>{const [t,s]=titulo(tipo,x);return {k:tipo[0]+':'+x.id,t,s,on:solo===tipo[0]+':'+x.id}}).sort((a,b)=>b.on-a.on||a.t.localeCompare(b.t,'es',{numeric:true}));
  casillas('<h2>Elegir qué exportar</h2><p>Cada libro va con su portada, sus notas y por dónde vas.</p>',
    [{nombre:'En papel',filas:g('papel',libros)},{nombre:'Digitales',filas:g('digital',docs)}].filter(x=>x.filas.length),
    n=>n?`Exportar ${n}`:'Exportar',on=>{const de=c=>new Set([...on].filter(k=>k[0]===c).map(k=>k.slice(2)));prepara(de('p'),de('d'),false)},()=>inicio());
}

/* ---------- Exportar ---------- */
let turno=0;
function trabajo(t){const yo=++turno;pon(`<h2>${t}</h2><p id="paso" role="status">Empezando…</p><progress id="barra" max="1" value="0"></progress><div class="pie-f"><button class="btn" id="para">Cancelar</button></div>`);
  const r={vivo:()=>yo===turno,di:(s,x)=>{if(yo!==turno)return;$('#paso').textContent=s;$('#barra').value=x}};$('#para').onclick=()=>{turno++;relee().then(()=>inicio())};return r}
const EXT={'image/png':'png','image/webp':'webp','image/gif':'gif'};
/* Crea el zip y lo vuelve a leer entero para comprobar que está bien */
async function crea(ip,id,w={vivo:()=>true,di(){}}){
  const lp=libros.filter(b=>ip.has(b.id)), ld=docs.filter(f=>id.has(f.id)), n=lp.length+ld.length, falta=[];let i=0;
  const cada=async function*(){for(const m of ld){if(!w.vivo())return;w.di(`${++i} de ${n}: ${tituloDe(m)[0]}`,i/n*.8);const buf=await Datos.lee(V,'data',m.id).catch(()=>null);if(!buf){falta.push(m.name);continue}yield {m,buf,ocr:await Datos.lee(V,'data',m.id+':ocr').catch(()=>null)}}};
  const blob=await makeCopy('Mi biblioteca',cada(),async z=>{
    const sal=[];for(const b of lp){if(!w.vivo())return;w.di(`${++i} de ${n}: ${b.titulo}`,i/n*.8);const o={...b};delete o.foto;
      if(b.foto){const f=await Datos.lee(P,'fotos',b.id).catch(()=>null);if(f){o.fotoEn=`Portadas/${safeName(b.titulo).slice(0,60)} ${b.id}.${EXT[f.type]||'jpg'}`;z.add(o.fotoEn,await f.arrayBuffer())}else falta.push('la portada de '+b.titulo)}
      sal.push(o)}
    z.add(PAPEL,new TextEncoder().encode(JSON.stringify({format:'biblioteca-copia',version:1,saved:new Date().toISOString(),libros:sal},null,1)));
  });
  if(!w.vivo())return null;
  w.di('Comprobando la copia…',.85);const z=await zipReader(blob);let k=0;for(const lee of z.values()){await lee();if(!w.vivo())return null;w.di('Comprobando la copia…',.85+.15*++k/z.size)}
  const R=await readCopy(z),J=JSON.parse(new TextDecoder().decode(await z.get(PAPEL)()));
  if(R.docs.length+falta.filter(x=>ld.some(f=>f.name===x)).length!==ld.length||J.libros.length!==lp.length)throw new Error('la copia no cuadra');
  return {blob,falta,papel:lp.length,digital:R.docs.length};
}
async function prepara(ip,id,todo){
  const w=trabajo('Preparando la copia'),ini=Date.now();let r;
  try{r=await crea(ip,id,w)}catch(e){console.error(e);if(w.vivo()){inicio();mal(e.message==='zip too big'?'Son más de 4 GB. Elige qué exportar y haz varias copias.':'No se ha podido crear la copia. Prueba a exportar menos cosas de una vez.')}return}
  if(!r)return;
  const uno=ip.size+id.size===1?safeName(ip.size?libros.find(b=>ip.has(b.id)).titulo:tituloDe(docs.find(f=>id.has(f.id)))[0]).slice(0,60):'';
  const nombre=`${todo?'Biblioteca completa':uno||'Biblioteca selección'} ${hoy()}.zip`;
  pon(`<h2>Copia lista</h2><div class="listo">${ICO.ok}<b>${esc(nombre)}</b><p>${[r.papel&&plural(r.papel,'libro en papel','libros en papel'),r.digital&&plural(r.digital,'documento','documentos'),tam(r.blob.size)].filter(Boolean).join(', ')}</p><p>Comprobada: se puede leer entera</p></div>
    ${r.falta.length?`<p class="aviso mal">No se ha podido incluir: ${esc(r.falta.join(', '))}</p>`:''}<p style="margin-top:14px">${matchMedia('(pointer:coarse)').matches?'Pulsa Guardar y elige dónde: en Archivos, iCloud Drive, correo o AirDrop.':'Se descargará en este ordenador. Guárdala también en la nube o en otro disco.'}</p>
    <div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="guarda">Guardar</button></div>`);
  $('#atras').onclick=()=>inicio();
  $('#guarda').onclick=async()=>{if(!await entrega(nombre,r.blob))return;if(todo&&!r.falta.length)Datos.anotaCopia(ini);inicio('Copia guardada: '+nombre)};
}
async function excel(){
  const q=v=>{v=Array.isArray(v)?v.join(', '):v==null?'':String(v);if(/^[=+\-@\t]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const c=['Tipo','Título','Autor','Editorial','Colección','Año','Páginas','Idioma','Géneros','Temas','Estado','Valoración','Ubicación','Prestado a','ISBN','Notas'];
  const f=[...libros.map(b=>['Papel',b.titulo,b.autor,b.editorial,b.coleccion,b.anio,b.paginas,b.idioma,b.generos,b.temas,Datos.ESTADOS[b.estado],b.valoracion||'',b.ubicacion,b.prestado,b.isbn,b.notas]),
    ...docs.map(d=>[d.kind||KINDS[d.ext]||'Digital',...tituloDe(d),'','','','','',d.cat||'','',d.done>=100?'Leído':d.done?`Leyendo, ${d.done} %`:'Por leer','','','','',''])];
  await entrega(`Lista de mi biblioteca ${hoy()}.csv`,new Blob(['\ufeff'+[c,...f].map(l=>l.map(q).join(';')).join('\r\n')],{type:'text/csv'}));
}

/* ---------- Importar: leer, comparar, enseñar y solo entonces guardar ---------- */
const EST={nuevo:['Nuevos',true],reciente:['Más recientes en la copia',true],borrado:['Los eliminaste aquí',false],anterior:['Más recientes en este dispositivo',false],igual:['Ya los tienes igual',false]};
const sinFecha=b=>{const {id,mod,added,foto,portada,...r}=b;return JSON.stringify(r)+!!(foto||portada)};
const lectura=m=>JSON.stringify([m.place||null,m.done||0,m.cat||'',(m.marks||[]).map(k=>k.at).sort()]);
async function leeCopias(files){
  const papel=[],digital=[],otros=[];let fecha=0;
  for(const f of files){
    if(/\.zip$/i.test(f.name)||/zip/.test(f.type)){
      const z=await zipReader(f), donde=[...z.keys()].find(k=>k===PAPEL||k.endsWith('/'+PAPEL)), R=await readCopy(z);
      if(!donde&&!R){otros.push(f);continue}
      if(R){digital.push(...R.docs);fecha=Math.max(fecha,R.saved)}
      if(donde){const raiz=donde.slice(0,-PAPEL.length);let j;try{j=JSON.parse(new TextDecoder().decode(await z.get(donde)()))}catch(e){throw e instanceof Problem?e:new Problem('La lista de libros de esa copia está dañada.')}
        for(const r of Array.isArray(j.libros)?j.libros:[]){const s=separa(r),en=typeof r.fotoEn==='string'&&(z.get(raiz+r.fotoEn)||z.get([...z.keys()].find(k=>k.normalize()===(raiz+r.fotoEn).normalize())));
          if(r.fotoEn)s.libro.foto=true;papel.push({libro:s.libro,get:async()=>s.foto||(r.fotoEn?en?new Blob([await en()],{type:'image/'+({png:'png',webp:'webp',gif:'gif'}[r.fotoEn.split('.').pop()]||'jpeg')}):Promise.reject(new Problem('falta su portada')):null)})}}
    }else if(/\.json$|\.txt$/i.test(f.name)){
      const t=decode(await f.arrayBuffer());if(parseLibrary(t)){otros.push(f);continue}
      const l=Datos.leeJSON(t);if(!l){otros.push(f);continue}
      for(const r of l){const s=separa(r);papel.push({libro:s.libro,get:async()=>s.foto||null})}
    }else otros.push(f);
  }
  return {papel,digital,otros,fecha};
}
function compara({papel,digital}){
  const fuera=libros.length+docs.length?Datos.borrados():{}, filas=[], usado=new Set(), vistos=new Map();
  /* Primero por identificador; después por ISBN o por título y autor, sin casar dos veces el mismo */
  const par=new Map();for(const x of papel){const m=libros.find(b=>b.id===x.libro.id&&!usado.has(b.id));if(m){usado.add(m.id);par.set(x,m)}}
  for(const x of papel){if(par.has(x))continue;const i=isbn13(x.libro.isbn),m=libros.find(b=>!usado.has(b.id)&&((i&&isbn13(b.isbn)===i)||clave(b)===clave(x.libro)));if(m){usado.add(m.id);par.set(x,m)}}
  papel.forEach((x,n)=>{const a=x.libro,m=par.get(x),est=!m?fuera['p:'+a.id]>=a.mod?'borrado':'nuevo':sinFecha(a)===sinFecha({...m})?'igual':a.mod>m.mod?'reciente':'anterior';
    const ya=vistos.get('p'+a.id);if(ya&&!m)a.id=Datos.uid();vistos.set('p'+a.id,1);filas.push({k:'p'+n,tipo:'papel',est,x,m,t:a.titulo,s:a.autor})});
  digital.forEach((x,n)=>{const a=x.m;if(vistos.has('d'+a.name+a.size))return;vistos.set('d'+a.name+a.size,1);const m=docs.find(f=>mismo(f,a)),mod=a.mod||a.added||0;
    const est=!m?fuera[`d:${a.name}|${a.size}`]>=mod?'borrado':'nuevo':lectura(a)===lectura(m)?'igual':mod>(m.mod||m.added||0)?'reciente':'anterior';
    const [t,s]=titulo('digital',a);filas.push({k:'d'+n,tipo:'digital',est,x,m,t,s,peso:m?0:a.size,off:!x.get})});
  return filas;
}
/* Cada elemento se guarda por separado: si uno falla, los demás siguen */
async function aplica(f){
  if(f.tipo==='papel'){
    const foto=await f.x.get(), l={...f.x.libro,foto:!!foto}, id=f.m?f.m.id:l.id;l.id=id;
    await tx(P,['libros','fotos'],(L,F)=>{L.put(l);if(foto)F.put(foto,id);else F.delete(id)});Datos.olvidaBorrado(['p:'+id]);return;
  }
  const a=f.x.m;
  if(f.m){const m={...f.m};for(const k of['place','done','cat','view'])if(a[k]===undefined)delete m[k];else m[k]=a[k];
    const s=new Map([...(f.m.marks||[]),...(a.marks||[])].map(k=>[k.at,k]));if(s.size)m.marks=[...s.values()];m.mod=a.mod||a.added||Date.now();
    await tx(V,['meta','data'],(M,D)=>{M.put(m);if(f.x.ocr){const r=D.get(m.id+':ocr');r.onsuccess=()=>{if(!r.result)D.put(f.x.ocr,m.id+':ocr')}}});return}
  const buf=await f.x.get(), id=Date.now().toString(36)+Math.random().toString(36).slice(2,7), m={id,...a,size:a.size||buf.byteLength,added:a.added||Date.now(),opened:a.mod||a.added||Date.now(),done:a.done||0,mod:a.mod||a.added||Date.now()};
  await tx(V,['meta','data'],(M,D)=>{M.put(m);D.put(buf,id);if(f.x.ocr)D.put(f.x.ocr,id+':ocr')});Datos.olvidaBorrado([`d:${m.name}|${m.size}`]);
}
async function abreCopias(files){
  if(!files.length)return;mal('');let T;
  const w=trabajo('Leyendo la copia');
  try{T=await leeCopias(files)}catch(e){console.error(e);if(w.vivo()){inicio();mal(e instanceof Problem?e.message:'No se ha podido leer ese archivo. Puede estar dañado o a medio descargar.')}return}
  if(!w.vivo())return;
  if(T.otros.length){
    if(T.papel.length+T.digital.length){inicio();return mal('Has elegido copias y documentos a la vez. Ábrelos por separado.')}
    try{await Datos.deja('subir',T.otros);location.href='digital/?subir'}catch(e){inicio();mal('No se han podido abrir. Puede que falte espacio.')}return;
  }
  const filas=compara(T);if(!filas.length){inicio();return mal('Esa copia está vacía.')}
  revisa(filas,T.fecha);
}
async function revisa(filas,fecha){
  const gr=Object.entries(EST).map(([e,[n,on]])=>({nombre:n,filas:filas.filter(f=>f.est===e).map(f=>({k:f.k,t:f.t,s:(f.tipo==='papel'?['En papel',f.s]:[f.s]).filter(Boolean).join(', ')+(f.off?'. Falta el fichero en la copia':''),on,off:f.off||e==='igual'}))})).filter(g=>g.filas.length);
  let hueco='';try{const q=await navigator.storage.estimate(),peso=filas.reduce((s,f)=>s+(f.peso||0),0);if(q.quota&&peso>q.quota-q.usage)hueco=`<p class="aviso mal">Ocupa ${tam(peso)} y quedan unos ${tam(Math.max(0,q.quota-q.usage))} libres. Elige solo una parte.</p>`}catch(e){}
  const nuevo=filas.some(f=>f.est!=='igual');
  casillas(`<h2>Esto trae la copia</h2><p>${fecha?'Guardada el '+esc(cuando(fecha))+'. ':''}${nuevo?'Marca lo que quieres traer. Lo demás se queda como está y no se borra nada.':'Ya lo tienes todo igual en este dispositivo.'}</p>${hueco}`,gr,
    n=>n?`Importar ${n}`:'Importar',on=>importa(filas.filter(f=>on.has(f.k)),filas,fecha),()=>inicio());
}
async function importa(l,todas,fecha){
  const vacia=!libros.length&&!docs.length, w=trabajo('Importando'), falla=[];let n=0,act=0,lleno=false,hechos=0;
  for(const f of l){
    if(!w.vivo())break;w.di(`${++hechos} de ${l.length}: ${f.t}`,hechos/l.length);
    try{await aplica(f);f.m?act++:n++}catch(e){console.error(e);if(e&&e.name==='QuotaExceededError'){lleno=true;falla.push(...l.slice(l.indexOf(f)).map(x=>x.t));break}falla.push(f.t)}
  }
  await relee();
  if(vacia&&!falla.length&&fecha&&l.length===todas.length)Datos.anotaCopia(Date.now());else Datos.pref({cambios:(Datos.prefs().cambios||0)+n+act});
  try{navigator.storage.persist&&navigator.storage.persist()}catch(e){}
  if(!w.vivo())return inicio(`Cancelado. Se han importado ${n+act}.`);
  pon(`<h2>${falla.length?'Importado en parte':'Importado'}</h2><div class="listo">${n+act?ICO.ok:''}<b>${[n&&plural(n,'añadido','añadidos'),act&&plural(act,'actualizado','actualizados')].filter(Boolean).join(', ')||'Nada importado'}</b><p>Ahora tienes ${plural(libros.length,'libro en papel','libros en papel')} y ${plural(docs.length,'documento digital','documentos digitales')}.</p></div>
    ${falla.length?`<p class="aviso mal" style="margin-top:14px">${lleno?'Se ha llenado el espacio del dispositivo. ':''}No se ha podido importar: ${esc(falla.slice(0,15).join(', '))}${falla.length>15?' y '+(falla.length-15)+' más':''}. Lo que ya tenías sigue igual.</p>`:''}
    <div class="pie-f"><a class="btn" href="digital/">Ver digitales</a><a class="btn pri fin" href="./">Ver libros en papel</a></div>`);
}

/* ---------- Arranque ---------- */
addEventListener('dragover',e=>{e.preventDefault();C.classList.add('suelta')});addEventListener('dragleave',()=>C.classList.remove('suelta'));
addEventListener('drop',e=>{e.preventDefault();C.classList.remove('suelta');if($('#abre'))abreCopias([...e.dataTransfer.files])});
(async()=>{
  try{[P,V]=await Promise.all([Datos.abrePapel(),Datos.abreVisor()]);await relee()}catch(e){console.error(e);pon('<p class="aviso mal">Este navegador no deja leer tus datos. Abre la app en una ventana normal, no privada.</p>');return}
  const q=new URLSearchParams(location.search), h=location.hash;if(location.search||h)history.replaceState(null,'',location.pathname);
  if(q.has('abrir')){const f=await Datos.recoge('copia').catch(()=>[]);if(f.length){inicio();return abreCopias(f)}}
  if(q.get('papel')&&libros.some(b=>b.id===q.get('papel')))return elige('p:'+q.get('papel'));
  inicio();if(h==='#importar')$('#importar').scrollIntoView();
})();
globalThis.Copia={crea,leeCopias,compara,aplica,relee,datos:()=>({libros,docs})};
}
