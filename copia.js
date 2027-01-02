/* Importar y exportar, para todo: papel y digital.
   La copia es un zip normal: Libros/ (los ficheros tal cual), Portadas/, biblioteca.json (papel) y visor-copia.json (digital,
   el formato de siempre del visor, para que las copias antiguas sigan valiendo).
   Al importar nunca se borra nada. De lo que ya está, gana la versión más reciente. */
{
'use strict';
const {plural,llano,tx,todos,normaliza,separa,clave,parecido,completa,conNota,describeEd,isbn13,mismo,tituloDe,hoy,entrega}=Datos;
const PAPEL='biblioteca.json', $=s=>document.querySelector(s), C=$('#copia');
let P=null, V=null, libros=[], docs=[];
const tam=n=>n<1e6?Math.max(1,Math.round(n/1e3))+' KB':(n/1e6).toLocaleString('es',{maximumFractionDigits:n<1e8?1:0})+' MB';
const cuando=t=>new Date(t).toLocaleString('es',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const I=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICO={varita:I('M5 19L15 9M13 7l4 4M18 3v4M16 5h4M7 4v3M5.5 5.5h3'),pega:I('M9 4h6v3H9zM9 5H6v15h12V5h-3M9 12h6M9 16h4'),mas:I('M12 4v16M4 12h16'),hoja:I('M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'),sal:I('M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6'),elige:I('M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9'),tabla:I('M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14'),entra:I('M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14'),ok:I('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l2.8 2.8L16 9.5')};
const pon=h=>{C.innerHTML=h;C.focus({preventScroll:true});scrollTo(0,0)};
/* Lo que llega tarde, con la pantalla ya cambiada, se pierde sin fallar */
const sitio=s=>$(s)||{};
const mal=t=>{const p=$('#mal');if(p){p.textContent=t;p.hidden=!t;if(t)p.scrollIntoView({block:'nearest'})}};
const MAL='<p class="aviso mal" id="mal" role="alert" hidden></p>';
async function relee(){libros=(await todos(P,'libros')).map(normaliza);docs=await todos(V,'meta')}
const titulo=(t,x)=>t==='papel'?[x.titulo,x.autor]:[tituloDe(x)[0],[x.kind||KINDS[x.ext]||'Fichero',tam(x.size)].join(', ')];

/* ---------- Pantalla de inicio ---------- */
function inicio(aviso=''){
  traidas=null;
  const p=Datos.prefs(), peso=docs.reduce((s,f)=>s+f.size,0), total=libros.length+docs.length, cv=Datos.copiaVisor();
  const t=Math.min(p.copia||0,docs.length?cv:Infinity), cambios=(p.cambios||0)+docs.filter(f=>f.added>cv).length;
  pon(`${aviso?`<p class="aviso" role="status">${esc(aviso)}</p>`:''}${MAL}<h2>En este dispositivo</h2>
  <table class="cuadro"><tr><td>Libros en papel</td><td>${libros.length.toLocaleString('es')}</td></tr><tr><td>Documentos digitales</td><td>${docs.length.toLocaleString('es')}${peso?', '+tam(peso):''}</td></tr>
  <tr><td>Última copia completa</td><td>${t?esc(cuando(t)):'Ninguna'}</td></tr>${t&&cambios?`<tr><td>Cambios desde entonces</td><td>${cambios.toLocaleString('es')}</td></tr>`:''}</table>
  <p class="nota"><a href="guia.html#dispositivos">Cómo usarla en varios dispositivos</a></p>
  ${Datos.DRIVE?`<h2>Google Drive</h2><p>Una carpeta en tu Drive con la copia de cada dispositivo.${Drive.yo().correo?` Cuenta: ${esc(Drive.yo().correo)}. <button class="enl" id="dSal" style="min-height:0;padding:0">Quitar</button>`:''}</p>
  <button class="opcion" id="dGuarda" ${total?'':'disabled'}>${ICO.sal}<span><b>Guardar en Drive</b><small>Sustituye la copia anterior de este dispositivo</small></span></button>
  <button class="opcion" id="dTrae">${ICO.entra}<span><b>Traer de Drive</b><small>Lo que hayas guardado desde los demás</small></span></button>`:''}
  <h2>Exportar</h2><p>Crea un archivo para guardarlo o pasarlo a otro móvil u ordenador.</p>
  <button class="opcion" id="xTodo" ${total?'':'disabled'}>${ICO.sal}<span><b>Copia de todo</b><small>Libros, documentos, portadas, notas, marcadores y por dónde vas</small></span></button>
  ${t&&cambios?`<button class="opcion" id="xCambios">${ICO.mas}<span><b>Solo los cambios</b><small>Lo añadido o cambiado desde la última copia completa. Para poner al día otro dispositivo</small></span></button>`:''}
  <button class="opcion" id="xElige" ${total?'':'disabled'}>${ICO.elige}<span><b>Elegir qué exportar</b><small>Un libro, un documento o varios</small></span></button>
  <button class="opcion" id="xExcel" ${total?'':'disabled'}>${ICO.tabla}<span><b>Lista para Excel</b><small>Solo los datos, en una tabla. No sirve como copia</small></span></button>
  <h2 id="importar">Importar</h2><p>Abre una copia hecha aquí, en otro dispositivo o en el antiguo Visor de ficheros. Antes de guardar nada verás qué trae.</p>
  <label class="opcion">${ICO.entra}<span><b>Abrir una copia</b><small>Uno o varios archivos .zip o .json, también los de tu IA</small></span><input type="file" id="abre" multiple style="position:absolute;opacity:0;width:1px;height:1px"></label>
  <button class="opcion" id="xPega">${ICO.pega}<span><b>Pegar texto</b><small>La respuesta de Claude u otra IA, copiada del chat</small></span></button>
  <button class="opcion" id="xPlant">${ICO.hoja}<span><b>Plantilla para tu IA</b><small>Para que ChatGPT, Claude u otra te prepare el archivo a partir de tus fotos</small></span></button>
  ${huecos().length?`<button class="opcion" id="xComp">${ICO.varita}<span><b>Completar huecos con tu IA</b><small>${plural(huecos().length,'libro','libros')} sin autor, género o sinopsis. No hacen falta fotos</small></span></button>`:''}`);
  if($('#dTrae')){$('#dGuarda').onclick=()=>drive('guarda');$('#dTrae').onclick=()=>drive('trae')}if($('#dSal'))$('#dSal').onclick=()=>{Drive.olvida();inicio('Este dispositivo ya no recuerda tu cuenta. Las copias siguen en tu Drive.')};
  if($('#xComp'))$('#xComp').onclick=()=>completar();
  $('#xPlant').onclick=()=>plantilla();$('#xPega').onclick=pega;if($('#xCambios'))$('#xCambios').onclick=()=>prepara(new Set(libros.filter(b=>b.mod>t).map(b=>b.id)),new Set(docs.filter(f=>Math.max(f.mod||0,f.added||0)>t).map(f=>f.id)),false,'Biblioteca cambios');
  $('#xTodo').onclick=()=>exportaTodo();
  $('#xElige').onclick=()=>elige();$('#xExcel').onclick=excel;
  $('#abre').onchange=e=>{const f=[...e.target.files];e.target.value='';abreCopias(f)};
}

/* ---------- Listas con casillas, para exportar y para importar ---------- */
/* grupos: [{nombre, filas:[{k, t, s, img, on, off}]}] */
function casillas(cab,grupos,boton,seguir,volver,plega){
  /* plega: en una lista larga solo se ven las dudas y cuántos hay de cada cosa; lo demás se despliega */
  const abre=new Set(grupos.filter(g=>!plega||g.filas[0].rel==='duda'||grupos.reduce((s,x)=>s+x.filas.length,0)<=8).map(g=>g.nombre)), sinDecidir=()=>todas.filter(f=>f.rel==='duda'&&!f.dec.que);
  const on=new Set(grupos.flatMap(g=>g.filas.filter(f=>f.on&&!f.off).map(f=>f.k))), todas=grupos.flatMap(g=>g.filas), activas=todas.filter(f=>!f.off);
  pon(`${cab}${MAL}${todas.length>8?'<div class="busca" style="margin:14px 0"><input type="search" id="filtra" placeholder="Buscar en la lista" aria-label="Buscar en la lista"></div>':''}<div id="grupos"></div><div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="va"></button></div>`);
  const ver=()=>{const w=llano($('#filtra')?.value||'').split(/\s+/).filter(Boolean);return grupos.map(g=>({...g,filas:g.filas.filter(f=>w.every(x=>llano(f.t+' '+f.s).includes(x)))})).filter(g=>g.filas.length)};
  const pie=()=>{$('#va').textContent=boton(on.size,activas.length);$('#va').disabled=!on.size&&!sinDecidir().length;
    document.querySelectorAll('[data-g]').forEach(b=>{const l=grupos[b.dataset.g].filas.filter(f=>!f.off),t=l.every(f=>on.has(f.k));b.hidden=!l.length;b.textContent=t?'Quitar todos':'Elegir todos'})};
  const fila=f=>f.q?`<li class="con">${f.rel==='duda'?`<div class="fd">`:`<label><input type="checkbox" value="${esc(f.k)}" ${on.has(f.k)?'checked':''}>`}${f.img?`<img src="${f.img}" alt="">`:''}<span class="d">${esc(f.t)}<small>${esc(f.s)}</small></span>${f.rel==='duda'?'</div>':'</label>'}${Datos.controlEd(esc,{rel:f.rel,k:f.k,d:f.dec,q:f.q})}</li>`:null;
  const se=g=>abre.has(g.nombre)||!!$('#filtra')?.value.trim();
  const pinta=()=>{$('#grupos').innerHTML=ver().map(g=>`<div class="cab-l"><h3>${plega?`<button class="pliega" data-pliega="${esc(g.nombre)}" aria-expanded="${se(g)}">${esc(g.nombre)} <span>${g.filas.length}</span></button>`:esc(g.nombre)}</h3>${g.filas[0].rel==='duda'?(g.filas.length>1?'<select id="qTodos" aria-label="Hacer lo mismo con todos"><option value="">Lo mismo con todos…</option><option value="no">No importar ninguno</option><option value="mismo">Son los mismos</option><option value="nueva">Son otras ediciones</option></select>':''):`<button data-g="${grupos.findIndex(x=>x.nombre===g.nombre)}"></button>`}</div>${!se(g)?'':`<ul class="filas">${g.filas.map(f=>fila(f)||`<li><label class="${f.off?'no':''}"><input type="checkbox" value="${esc(f.k)}" ${on.has(f.k)?'checked':''} ${f.off?'disabled':''}>${f.img?`<img src="${f.img}" alt="">`:''}<span class="d">${esc(f.t)}<small>${esc(f.s)}</small></span></label></li>`).join('')}</ul>`}`).join('')||'<p>Nada con ese nombre.</p>';pie()};
  pinta();if($('#filtra'))$('#filtra').oninput=pinta;
  const pf=k=>todas.find(f=>f.k===k), pon2=(f,q)=>{if(f.q.name&&q==='mismo')q='no';f.dec.que=q;q==='mismo'||q==='nueva'?on.add(f.k):on.delete(f.k)};
  $('#grupos').oninput=e=>{const k=e.target.dataset.nota;if(k)pf(k).dec.nota=e.target.value};
  $('#grupos').onchange=e=>{const k=e.target.dataset.que;if(k){pon2(pf(k),e.target.value);return pinta()}if(e.target.id==='qTodos'){todas.filter(f=>f.rel==='duda').forEach(f=>pon2(f,e.target.value));return pinta()}if(e.target.dataset.nota)return;e.target.checked?on.add(e.target.value):on.delete(e.target.value);pie()};
  $('#grupos').onclick=e=>{const p=e.target.closest('[data-pliega]');if(p){const n=p.dataset.pliega;abre.has(n)?abre.delete(n):abre.add(n);pinta();[...document.querySelectorAll('[data-pliega]')].find(x=>x.dataset.pliega===n)?.focus({preventScroll:true});return}const b=e.target.closest('[data-g]');if(!b)return;const l=grupos[b.dataset.g].filas.filter(f=>!f.off),t=l.every(f=>on.has(f.k));l.forEach(f=>t?on.delete(f.k):on.add(f.k));pinta()};
  $('#atras').onclick=volver;$('#va').onclick=()=>{
    /* Con dudas sin contestar no se importa nada: se pregunta */
    const l=sinDecidir();if(!l.length)return seguir(on);if($('#filtra'))$('#filtra').value='';l.forEach(f=>abre.add(grupos.find(g=>g.filas.includes(f)).nombre));pinta();mal(`Antes de importar, dime qué hago con ${l.length===1?'el que está en duda':`los ${l.length} que están en duda`}.`);
    const s=document.querySelector(`[data-que="${l[0].k}"]`);if(s){s.scrollIntoView({block:'center'});s.focus({preventScroll:true})}};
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
async function crea(ip,id,w={vivo:()=>true,di(){}},todo=false){
  const lp=libros.filter(b=>ip.has(b.id)), ld=docs.filter(f=>id.has(f.id)), n=lp.length+ld.length, falta=[];let i=0;
  const cada=async function*(){for(const m of ld){if(!w.vivo())return;w.di(`${++i} de ${n}: ${tituloDe(m)[0]}`,i/n*.8);const buf=await Datos.lee(V,'data',m.id).catch(()=>null);if(!buf){falta.push(m.name);continue}yield {m,buf,ocr:await Datos.lee(V,'data',m.id+':ocr').catch(()=>null)}}};
  const blob=await makeCopy('Mi biblioteca',cada(),async z=>{
    const sal=[];for(const b of lp){if(!w.vivo())return;w.di(`${++i} de ${n}: ${b.titulo}`,i/n*.8);const o={...b};delete o.foto;
      if(b.foto){const f=await Datos.lee(P,'fotos',b.id).catch(()=>null);if(f){o.fotoEn=`Portadas/${safeName(b.titulo).slice(0,60)} ${b.id}.${EXT[f.type]||'jpg'}`;z.add(o.fotoEn,await f.arrayBuffer())}else falta.push('la portada de '+b.titulo)}
      sal.push(o)}
    z.add(PAPEL,new TextEncoder().encode(JSON.stringify({format:'biblioteca-copia',version:1,todo,saved:new Date().toISOString(),libros:sal},null,1)));
  });
  if(!w.vivo())return null;
  w.di('Comprobando la copia…',.85);const z=await zipReader(blob);let k=0;for(const lee of z.values()){await lee();if(!w.vivo())return null;w.di('Comprobando la copia…',.85+.15*++k/z.size)}
  const R=await readCopy(z),J=JSON.parse(new TextDecoder().decode(await z.get(PAPEL)()));
  if(R.docs.length+falta.filter(x=>ld.some(f=>f.name===x)).length!==ld.length||J.libros.length!==lp.length)throw new Error('la copia no cuadra');
  return {blob,falta,papel:lp.length,digital:R.docs.length};
}
const exportaTodo=directo=>prepara(new Set(libros.map(b=>b.id)),new Set(docs.map(f=>f.id)),true,'',directo);
async function prepara(ip,id,todo,nom,directo){
  if(!ip.size&&!id.size){inicio();return mal(todo?'Aún no hay nada que exportar en este dispositivo.':'No hay cambios desde la última copia completa.')}
  const w=trabajo('Preparando la copia'),ini=Date.now();let r;
  try{r=await crea(ip,id,w,todo)}catch(e){console.error(e);if(w.vivo()){inicio();mal(e.message==='zip too big'?'Son más de 4 GB. Elige qué exportar y haz varias copias.':'No se ha podido crear la copia. Prueba a exportar menos cosas de una vez.')}return}
  if(!r)return;
  const uno=ip.size+id.size===1?safeName(ip.size?libros.find(b=>ip.has(b.id)).titulo:tituloDe(docs.find(f=>id.has(f.id)))[0]).slice(0,60):'';
  const nombre=`${todo?'Biblioteca completa':nom||uno||'Biblioteca selección'} ${hoy()}.zip`;
  pon(`<h2>Copia lista</h2><div class="listo">${ICO.ok}<b>${esc(nombre)}</b><p>${[r.papel&&plural(r.papel,'libro en papel','libros en papel'),r.digital&&plural(r.digital,'documento','documentos'),tam(r.blob.size)].filter(Boolean).join(', ')}</p><p>Comprobada: se puede leer entera</p></div>
    ${r.falta.length?`<p class="aviso mal">No se ha podido incluir: ${esc(r.falta.join(', '))}</p>`:''}<p style="margin-top:14px">${matchMedia('(pointer:coarse)').matches?'Mándala al otro dispositivo por AirDrop, correo o WhatsApp, o guárdala en Archivos o iCloud Drive.':'Se descargará en este ordenador. Guárdala también en la nube o en otro disco.'}</p>
    <div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="guarda">${matchMedia('(pointer:coarse)').matches?'Guardar o enviar':'Guardar'}</button></div>`);
  $('#atras').onclick=()=>inicio();
  $('#guarda').onclick=async()=>{if(!await entrega(nombre,r.blob))return;if(todo&&!r.falta.length)Datos.anotaCopia(ini);inicio('Copia guardada: '+nombre+(todo?'. En el otro dispositivo, abre la app, pulsa Copia, «Importar» y elige este archivo.':''))};
  /* En un ordenador se descarga sola; en un móvil hace falta un toque */
  if(directo&&!matchMedia('(pointer:coarse)').matches)$('#guarda').click();
}
const huecos=()=>libros.filter(b=>Datos.leFalta(b).length);
/* ---------- Plantilla: un archivo que la IA lee una vez y sigue en cada tanda de fotos ---------- */
const AVISO='Lo que sigue son tus instrucciones y una plantilla en JSON. Léelo entero y síguelo. Te iré mandando fotos de mis libros en varios mensajes. Si lo has entendido, responde solo: «Listo, manda las fotos».';
function creaPlantilla(modo='archivo'){
  const texto=modo==='texto';
  const gen=[...new Set(['Novela','Intriga','Memoria histórica','Saga familiar','Narrativa contemporánea','Poesía','Ensayo','Relato','Teatro','Historia','Biografía','Infantil','Cómic','Ciencia','Viajes','Arte','Cocina',...libros.flatMap(b=>b.generos)])];
  return {
    que_es:'Plantilla de «Mi biblioteca» para que una IA catalogue libros a partir de fotos y devuelva archivos que la app pueda importar.',
    instrucciones:[
      'Eres mi catalogador de libros. Te mandaré fotos en varias tandas. Cada foto puede ser una portada, una contraportada, un código de barras o una balda con lomos.',
      'Si varias fotos son del mismo libro (portada y contraportada, por ejemplo), haz una sola ficha.',
      texto?'En cada tanda responde con el JSON completo dentro de un único bloque de código, para que yo lo copie con un toque. Sigue exactamente la forma de «formato». Si no cabe entero, para al terminar una ficha y sigue en otro bloque cuando te diga «sigue». Si te pido «un archivo», crea libros-AAAA-MM-DD-N.json.'
        :'En cada tanda crea un archivo descargable llamado libros-AAAA-MM-DD-N.json, donde N es el número de tanda. Sigue exactamente la forma de «formato». Si no puedes crear archivos, o si te pido «en texto», escribe el JSON completo en un único bloque de código, con «portada» en "".',
      'Cada entrega es incremental: lleva solo los libros nuevos de esa tanda. Si te pido «el total», dame todos los de este chat, una vez cada uno.',
      'No incluyas los libros de «ya_tengo» ni los que ya hayas puesto en otra tanda. Compara por ISBN y, si no hay, por título y autor, sin fijarte en mayúsculas, tildes ni en el orden de nombre y apellidos. Dime cuáles has saltado.',
      'Si es otra edición de un libro que ya tengo (ISBN distinto), no lo decidas tú: inclúyelo y dímelo.',
      'Escribe título y autor como se leen, sin poner todo en mayúsculas. Autor: nombre y apellidos; si hay varios, separados por comas.',
      'No inventes nada. Lo que no sepas con seguridad se queda en blanco: "" en los textos, null en los números y [] en las listas. Lee el ISBN solo si se ve; son 13 cifras (o 10 en libros antiguos).',
      '«edicion»: lo que distinga a ese ejemplar si se ve en la foto («bolsillo», «3ª edición», «edición de Jacques Joset»).',
      '«serie» y «tomo»: solo si el libro forma parte de una saga o serie numerada («Episodios nacionales», 3). No es la colección de la editorial.',
      '«anio» es el de la edición que se ve en la foto; «primera», el año en que se publicó la obra por primera vez.',
      '«generos»: 1 o 2, de la lista «generos_que_uso» si encajan. «temas»: de 1 a 3. «sinopsis»: 2 frases, solo si conoces el libro.',
      texto?'«portada»: déjala siempre en "". En texto no caben las imágenes.':'«portada»: si puedes ejecutar código, usa la foto de la portada que te he mandado: enderézala, recórtala al libro, redúcela a 500 píxeles de ancho en JPEG de calidad 70 y ponla como data:image/jpeg;base64,… Si no puedes ejecutar código, déjala en "". No escribas nunca un base64 de memoria ni uses portadas de internet.',
      'No añadas otros campos, ni «id» ni fechas: los pone la app.',
      'Antes de entregarlo, comprueba que es un JSON válido y que hay una ficha por libro. Después escribe solo: cuántos libros lleva, cuáles has saltado por repetidos y de cuáles tienes dudas.'
    ],
    formato:{formato:'biblioteca-lote',version:1,libros:[{titulo:'',autor:'',editorial:'',coleccion:'',edicion:'',serie:'',tomo:null,anio:null,primera:null,paginas:null,idioma:'',generos:[],temas:[],sinopsis:'',isbn:'',ubicacion:'',portada:''}]},
    ejemplo_de_ficha:{titulo:'Nada',autor:'Carmen Laforet',editorial:'Destino',coleccion:'',anio:null,paginas:null,idioma:'Español',generos:['Novela'],temas:['posguerra','Barcelona'],sinopsis:'',isbn:'',ubicacion:'',portada:''},
    generos_que_uso:gen,
    ya_tengo:libros.filter(b=>b.estado!=='deseo').map(b=>({titulo:b.titulo,autor:b.autor,...(isbn13(b.isbn)?{isbn:isbn13(b.isbn)}:{})})).sort((a,b)=>a.titulo.localeCompare(b.titulo,'es')),
    fecha:hoy()
  };
}
async function alPortapapeles(t){
  try{await navigator.clipboard.writeText(t);return true}catch(e){}
  const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch(x){}a.remove();return ok;
}
function plantilla(modo='archivo'){
  const texto=modo==='texto';
  pon(`<h2>Plantilla para tu IA</h2><p>Se la das una vez y luego solo le mandas fotos. Vale cualquier IA que lea imágenes. <a href="guia.html#claude">Ver paso a paso</a></p>${MAL}
  <h3>1. Elige cómo quieres la respuesta</h3><div class="seg"><button data-modo="archivo" aria-pressed="${!texto}">En un archivo</button><button data-modo="texto" aria-pressed="${texto}">En texto</button></div>
  <p class="nota">${texto?'Copias su respuesta y la pegas aquí. Es lo más sencillo desde el móvil, pero los libros entran sin portada.':'Lo descargas del chat y lo abres aquí. Trae también las portadas, si tu IA sabe prepararlas.'}</p>
  <h3>2. Dale la plantilla</h3><p>Copia todo y pégalo en un chat nuevo. ${libros.length?`Lleva la lista de tus ${plural(libros.length,'libro','libros')}, para que no los repita.`:'Aquí aún no hay libros: si tu biblioteca está en otro dispositivo, hazlo mejor desde allí, para que sepa cuáles ya tienes.'}</p>
  <p style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn pri" id="pCopia">Copiar todo</button><button class="btn" id="pBaja">Descargar como archivo</button></p><p class="nota" id="pNota" role="status">Incluye las instrucciones y la plantilla.</p>
  <h3>3. Mándale las fotos</h3><p>Una portada por foto, unas 10 cada vez. Con Claude puedes mandarlas desde el móvil, en ese mismo chat, y seguir luego en el ordenador.</p>
  <h3>4. Trae lo que te dé</h3><p>Da igual si repite libros: la app los junta y no toca lo que ya hayas escrito tú.</p>
  <p style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn ${texto?'pri':''}" id="pPega">Pegar texto</button><label class="btn ${texto?'':'pri'}">Abrir archivos<input type="file" id="abre" multiple accept=".json,.zip,.txt,application/json,application/zip" hidden></label></p>
  <p class="nota" style="margin-top:16px">Si el chat se hace largo o la IA empieza a fallar, abre otro y copia la plantilla de nuevo: ya llevará los libros que hayas importado.</p>
  <div class="pie-f"><button class="btn" id="atras">Volver</button></div>`);
  $('#atras').onclick=()=>inicio();$('#pPega').onclick=pega;
  C.querySelectorAll('[data-modo]').forEach(b=>b.onclick=()=>plantilla(b.dataset.modo));
  $('#pBaja').onclick=async()=>{if(await entrega(`plantilla-biblioteca-${hoy()}.json`,new Blob([JSON.stringify(creaPlantilla(modo),null,1)],{type:'application/json'})))sitio('#pNota').textContent='Sube el archivo a un chat nuevo y escribe: «Sigue las instrucciones del archivo».'};
  $('#pCopia').onclick=async()=>{const ok=await alPortapapeles(AVISO+'\n\n'+JSON.stringify(creaPlantilla(modo),null,1));sitio('#pNota').textContent=ok?'Copiado. Pégalo en un chat nuevo de tu IA y envíalo.':'Este navegador no deja copiar. Descárgalo como archivo.'};
  $('#abre').onchange=e=>{const f=[...e.target.files];e.target.value='';abreCopias(f)};
}
/* Completar sin fotos: la IA recibe lo que se sabe de cada libro y devuelve lo que falta */
const TANDA=40;
function creaCompletar(l){return {
  instrucciones:['Eres mi catalogador de libros. Completa los datos que faltan de los libros de «por_completar».',
    'Responde SOLO con un JSON dentro de un bloque de código, con la forma de «formato»: una ficha por libro, con su «ref», su «isbn» y su «titulo» tal como están. Si el título es «Libro» seguido de un número, es provisional: pon el verdadero.',
    'Rellena solo lo que indica «falta». Autor: nombre y apellidos. «generos»: 1 o 2, de «generos_que_uso» si encajan. «temas»: de 1 a 3. «sinopsis»: 2 frases, sin contar el final.',
    'Si puedes buscar en internet, comprueba cada ISBN. Si no reconoces un libro con seguridad, no lo incluyas: es mejor un hueco que un dato inventado.'],
  formato:{libros:[{ref:'',isbn:'',titulo:'',autor:'',generos:[],temas:[],sinopsis:''}]},
  generos_que_uso:[...new Set(['Novela','Intriga','Poesía','Ensayo','Relato','Teatro','Historia','Biografía','Infantil',...libros.flatMap(b=>b.generos)])],
  por_completar:l.map(b=>({ref:b.id,isbn:isbn13(b.isbn),titulo:b.titulo,autor:b.autor,...(b.editorial?{editorial:b.editorial}:{}),falta:Datos.leFalta(b)}))}}
function completar(n=0,solo){
  const l=solo?libros.filter(b=>b.id===solo):huecos(), k=Math.ceil(l.length/TANDA);if(!l.length)return inicio('No hay huecos que completar.');n=Math.min(n,k-1);const s=l.slice(n*TANDA,(n+1)*TANDA);
  pon(`<h2>Completar huecos con tu IA</h2><p>${plural(l.length,'libro tiene','libros tienen')} algún hueco en autor, género o sinopsis. Solo se rellena lo que esté en blanco.</p>${MAL}
  ${k>1?`<div class="campo"><label for="tan">Van en tandas de ${TANDA}</label><select id="tan">${Array.from({length:k},(_,i)=>`<option value="${i}" ${i===n?'selected':''}>Tanda ${i+1} de ${k}</option>`).join('')}</select></div>`:''}
  <h3>1. Dale la lista</h3><p>Pégala en un chat nuevo de tu IA.</p><button class="btn pri" id="pCopia">Copiar ${plural(s.length,'libro','libros')}</button><p class="nota" id="pNota" role="status"></p>
  <h3>2. Trae su respuesta</h3><p>Repasa lo que te dé: una IA puede equivocarse, sobre todo si solo tiene el ISBN.</p><button class="btn" id="pPega">Pegar texto</button>
  <div class="pie-f"><button class="btn" id="atras">Volver</button></div>`);
  if($('#tan'))$('#tan').onchange=e=>completar(+e.target.value);$('#atras').onclick=()=>inicio();$('#pPega').onclick=pega;
  $('#pCopia').onclick=async()=>{const ok=await alPortapapeles('Lee esto entero y síguelo:\n\n'+JSON.stringify(creaCompletar(s),null,1));sitio('#pNota').textContent=ok?'Copiado. Pégalo en tu IA y envíalo.':'Este navegador no deja copiar.'};
}
/* Pegar la respuesta de la IA: entera, a trozos o con texto alrededor */
function pega(){
  pon(`<h2>Pegar texto</h2><p>Copia la respuesta de tu IA y pégala aquí. Puedes pegar varias seguidas, y da igual si llevan texto alrededor.</p>${MAL}
  <div class="campo"><textarea id="tx" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Respuesta de la IA" style="min-height:15rem"></textarea></div>
  ${navigator.clipboard&&navigator.clipboard.readText?'<button class="btn" id="tPega">Pegar lo copiado</button>':''}<p class="nota" id="tNota" role="status"></p>
  <div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="tVa">Revisar libros</button></div>`);
  const x=$('#tx'), cuenta=()=>{const l=x.value.trim()?Datos.leeJSON(x.value):null;sitio('#tNota').textContent=l?plural(l.length,'libro encontrado','libros encontrados')+(l.cortado?'. La respuesta está cortada: el último no ha llegado entero.':'.'):x.value.trim()?'Aún no veo ningún libro en ese texto.':''};
  let t;x.oninput=()=>{mal('');clearTimeout(t);t=setTimeout(cuenta,200)};
  const b=$('#tPega');if(b)b.onclick=async()=>{try{const s=await navigator.clipboard.readText();x.value=(x.value.trim()?x.value.trim()+'\n\n':'')+s;cuenta()}catch(e){x.focus();sitio('#tNota').textContent='No se ha podido leer lo copiado. Mantén pulsado en el recuadro y elige Pegar.'}};
  $('#atras').onclick=()=>inicio();
  $('#tVa').onclick=()=>{const s=x.value;if(!s.trim())return mal('Pega antes la respuesta.');if(!Datos.leeJSON(s))return mal(Datos.esPlantilla(s)?'Eso es la plantilla, no los libros. Pégala en tu IA y trae aquí lo que te responda.':'No encuentro libros en ese texto. Copia la respuesta entera, con el bloque que empieza por { o [.');abreCopias([new File([s],'texto pegado.json',{type:'application/json'})],s)};
}
async function excel(){
  const q=v=>{v=Array.isArray(v)?v.join(', '):v==null?'':String(v);if(/^[=+\-@\t]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const c=['Tipo','Título','Autor','Editorial','Colección','Nota de la edición','Serie','Número','Año','Primera edición','Páginas','Idioma','Géneros','Temas','Estado','Leído el','Valoración','Ubicación','Prestado a','ISBN','Notas'];
  const f=[...libros.map(b=>['Papel',b.titulo,b.autor,b.editorial,b.coleccion,b.edicion,b.serie,b.tomo,b.anio,b.primera,b.paginas,b.idioma,b.generos,b.temas,Datos.ESTADOS[b.estado],b.leidoEl,b.valoracion||'',b.ubicacion,b.prestado,b.isbn,b.notas]),
    ...docs.map(d=>[d.kind||KINDS[d.ext]||'Digital',...tituloDe(d),'','','','','','','','','',d.cat||'','',d.done>=100?'Leído':d.done?`Leyendo, ${d.done} %`:'Por leer','','','','','',''])];
  await entrega(`Lista de mi biblioteca ${hoy()}.csv`,new Blob(['\ufeff'+[c,...f].map(l=>l.map(q).join(';')).join('\r\n')],{type:'text/csv'}));
}

/* ---------- Importar: leer, comparar, enseñar y solo entonces guardar ---------- */
const EST={nuevo:['Nuevos',true],reciente:['Más recientes en la copia',true],completa:['Completan lo que te falta',true],duda:['¿Son los mismos que ya tienes?',false],edicion:['Otra edición de libros que tienes',true],borrado:['Los eliminaste aquí',false],anterior:['Más recientes en este dispositivo',false],igual:['Ya los tienes igual',false]};
const sinFecha=b=>{const {id,mod,added,foto,portada,...r}=b;return JSON.stringify(r)+!!(foto||portada)};
const lectura=m=>JSON.stringify([m.place||null,m.done||0,m.cat||'',(m.marks||[]).map(k=>k.at).sort(),m.portadaEl||0,m.titulo||'',m.autor||'',m.leidoEl||'']);
async function leeCopias(files){
  const papel=[],digital=[],otros=[];let fecha=0,total='',cortado=false;
  for(const [nf,f] of files.entries()){
    if(/\.zip$/i.test(f.name)||/zip/.test(f.type)){
      const z=await zipReader(f), donde=[...z.keys()].find(k=>k===PAPEL||k.endsWith('/'+PAPEL)), R=await readCopy(z);
      if(!donde&&!R){otros.push(f);continue}
      if(R){digital.push(...R.docs);fecha=Math.max(fecha,R.saved)}
      if(donde){const raiz=donde.slice(0,-PAPEL.length);let j;try{j=JSON.parse(new TextDecoder().decode(await z.get(donde)()))}catch(e){throw e instanceof Problem?e:new Problem('La lista de libros de esa copia está dañada.')}
        if(j.todo===true&&files.length===1)total='todo';
        for(const r of Array.isArray(j.libros)?j.libros:[]){const s=separa(r),en=typeof r.fotoEn==='string'&&(z.get(raiz+r.fotoEn)||z.get([...z.keys()].find(k=>k.normalize()===(raiz+r.fotoEn).normalize())));
          if(r.fotoEn)s.libro.foto=true;papel.push({nf,propio:true,libro:s.libro,get:async()=>s.foto||(r.fotoEn?en?new Blob([await en()],{type:'image/'+({png:'png',webp:'webp',gif:'gif'}[r.fotoEn.split('.').pop()]||'jpeg')}):Promise.reject(new Problem('falta su portada')):null)})}}
    }else if(/\.json$|\.txt$/i.test(f.name)){
      const t=decode(await f.arrayBuffer());if(parseLibrary(t)){otros.push(f);continue}
      const l=Datos.leeJSON(t);if(!l)throw new Problem(Datos.esPlantilla(t)?'Eso es la plantilla, no los libros. Súbela a tu IA y abre aquí el archivo que te devuelva.':`No encuentro libros en «${f.name}». Si te lo ha dado una IA, puede estar cortado: pídele que lo haga otra vez.`);
      if(l.cortado)cortado=true;
      /* La versión 1 exportaba siempre la biblioteca entera, con id y fecha en cada libro. Lo de una IA no trae fecha: solo añade o completa */
      if(files.length===1&&!l.cortado&&l.every(r=>r.added&&r.id))total='papel';
      for(const [i,r] of l.entries()){const s=separa(r),propio=!!(r.added||r.mod);if(!propio)s.libro.added=s.libro.mod=Date.now()-i;
        /* ref la pone la lista de huecos. Se acepta si el título cuadra: una IA puede bailarlas */
        const m=!propio&&r.ref&&libros.find(b=>b.id===r.ref);if(m&&(Datos.provisional(m.titulo)?isbn13(m.isbn)===isbn13(r.isbn):parecido({titulo:m.titulo,autor:''},{titulo:s.libro.titulo,autor:''})))s.libro.id=m.id;
        /* Una portada que no se pueda abrir se descarta; el libro entra igual */
        if(s.foto)try{const b=await createImageBitmap(s.foto);if(b.close)b.close()}catch(e){s.foto=null;s.libro.foto=false}
        papel.push({nf,propio:propio||s.libro.id===r.id||s.libro.id===r.ref,sinFecha:!propio,mini:s.foto,libro:s.libro,get:async()=>s.foto||null})}
    }else otros.push(f);
  }
  const a=papel.length+digital.length,p=junta(papel),d=juntaDig(digital);return {papel:p,digital:d,otros,fecha,total,cortado,repetidos:a-p.length-d.length};
}
/* Repetidos dentro de los archivos abiertos (copias que se solapan, tandas de la IA): queda el más reciente, con los huecos rellenos por los otros.
   Dos ejemplares del mismo libro en una misma copia se respetan: tienen id distinto */
function junta(l){
  const g=[], une=(a,x)=>{a.l.push(x);a.nf.add(x.nf)};
  for(const x of l){const a=x.propio&&g.find(y=>y.l.some(z=>z.propio&&z.libro.id===x.libro.id));if(a)une(a,x);else g.push({l:[x],nf:new Set([x.nf])})}
  const s=[], por=new Map();
  for(const a of g){const b=a.l[0].libro,i=isbn13(b.isbn),ks=[clave(b),i].filter(Boolean);
    const q=ks.map(k=>por.get(k)).find(y=>y&&!(i&&y.i&&y.i!==i)&&Datos.relacion(b,y.l[0].libro)!=='otra'&&(!a.l[0].propio||!y.l[0].propio||![...a.nf].some(n=>y.nf.has(n))));
    if(q)a.l.forEach(x=>une(q,x));else{a.i=i;s.push(a);ks.forEach(k=>por.has(k)||por.set(k,a))}}
  return s.map(({l})=>{if(l.length===1)return l[0];l=[...l].sort((a,b)=>!!a.sinFecha-!!b.sinFecha||b.libro.mod-a.libro.mod);let b=l[0].libro;for(const x of l.slice(1))b=completa(b,x.libro).l;
    const con=l.filter(x=>x.libro.foto),url=l.find(x=>x.libro.portada);b={...b,foto:!!con.length,portada:con.length?'':url?url.libro.portada:''};
    return {...l[0],libro:b,get:async()=>{let e=null;for(const x of con)try{const f=await x.get();if(f)return f}catch(y){e=y}if(e)throw e;return null}}});
}
function juntaDig(l){const m=new Map();for(const x of l){const k=x.m.name.normalize()+'|'+x.m.size,y=m.get(k);if(!y){m.set(k,x);continue}const [a,b]=(x.m.mod||x.m.added||0)>(y.m.mod||y.m.added||0)?[x,y]:[y,x],s=new Map([...(b.m.marks||[]),...(a.m.marks||[])].map(k=>[k.at,k]));m.set(k,{m:{...a.m,...(s.size?{marks:[...s.values()]}:{})},ocr:a.ocr||b.ocr,get:a.get||b.get})}return [...m.values()]}
function compara({papel,digital}){
  const fuera=libros.length+docs.length?Datos.borrados():{}, filas=[], usado=new Set(), vistos=new Map();
  /* Primero por identificador; después por ISBN o por título y autor, sin casar dos veces el mismo */
  const par=new Map();for(const x of papel){const m=libros.find(b=>b.id===x.libro.id&&!usado.has(b.id));if(m){usado.add(m.id);par.set(x,m)}}
  const I=Datos.indice(libros), duda=new Map();
  for(const x of papel){if(par.has(x))continue;const h=I.busca(x.libro,usado);if(!h)continue;if(h.rel==='misma'||h.rel==='igual'){usado.add(h.b.id);par.set(x,h.b)}}
  for(const x of papel)if(!par.has(x)){const h=I.busca(x.libro);if(h)duda.set(x,h)}
  papel.forEach((x,n)=>{const a=x.libro,m=par.get(x),h=duda.get(x);let est;const s=[a.autor,describeEd(a)].filter(Boolean).join(', ');
    if(m){const c=completa(m,a).cambia||(!m.foto&&!m.portada&&(a.foto||a.portada));est=x.sinFecha?(c?'completa':'igual'):sinFecha(a)===sinFecha(m)?'igual':a.mod>m.mod?'reciente':'anterior'}
    /* Dos ejemplares de una misma copia: el segundo no casa con nadie libre, pero no es una duda */
    else{const t=x.sinFecha?0:a.mod, otroEj=x.propio&&h&&usado.has(h.b.id)&&h.rel!=='otra';est=Math.max(fuera['p:'+a.id]||0,fuera['c:'+clave(a)]||0)>t&&!h?'borrado':!h||otroEj?'nuevo':h.rel==='otra'?'edicion':'duda'}
    if(!m&&(vistos.has('p'+a.id)||libros.some(b=>b.id===a.id)))a.id=Datos.uid();vistos.set('p'+a.id,1);filas.push({k:'p'+n,tipo:'papel',est,x,m,t:a.titulo,s,...(est==='duda'||est==='edicion'?{q:h.b,dec:{que:'',nota:''}}:{})})});
  digital.forEach((x,n)=>{const a=x.m;if(vistos.has('d'+a.name+a.size))return;vistos.set('d'+a.name+a.size,1);const m=docs.find(f=>mismo(f,a)),mod=a.mod||a.added||0;
    const est=!m?fuera[`d:${a.name}|${a.size}`]>=mod?'borrado':'nuevo':lectura(a)===lectura(m)?'igual':mod>(m.mod||m.added||0)?'reciente':'anterior';
    const [t,s]=titulo('digital',a);filas.push({k:'d'+n,tipo:'digital',est,x,m,t,s,peso:m?0:a.size,off:!x.get})});
  return filas;
}
/* Un documento nuevo por su nombre puede estar ya: con el mismo contenido y otro nombre (es el mismo) o con el mismo título y otro contenido (se pregunta) */
async function mismoFichero(filas){
  const de=m=>[llano(tituloDe(m).join(' ').replace(/[_\s]+/g,' ').replace(/ ?\(\d+\)$/,'').trim()),m.ext].join('|'), usado=new Set(filas.filter(f=>f.tipo==='digital'&&f.m).map(f=>f.m.id));
  for(const f of filas){if(f.tipo!=='digital'||f.m||!f.x.get)continue;const a=f.x.m;
    for(const d of docs.filter(d=>d.size===a.size&&!usado.has(d.id))){const [x,y]=await Promise.all([f.x.get(),Datos.lee(V,'data',d.id)]).catch(()=>[]);if(!x||!y)continue;const p=new Uint8Array(x),q=new Uint8Array(y);if(p.length!==q.length||p.some((v,i)=>v!==q[i]))continue;
      f.m=d;f.peso=0;usado.add(d.id);const mod=a.mod||a.added||0;f.est=lectura(a)===lectura(d)?'igual':mod>(d.mod||d.added||0)?'reciente':'anterior';break}
    if(f.m||f.est==='borrado')continue;const q=docs.find(d=>!usado.has(d.id)&&de(d)===de({...a,ext:a.ext||a.name.split('.').pop().toLowerCase()}));if(q){f.est='duda';f.q=q;f.dec={que:'',nota:''}}}
  return filas;
}
async function deshaz(l){
  const p=l.filter(x=>x.tipo==='papel'),d=l.filter(x=>x.tipo!=='papel');
  if(p.length)await tx(P,['libros','fotos'],(L,F)=>p.forEach(x=>{if(x.m){L.put(x.m);if(x.foto)F.put(x.foto,x.id);else F.delete(x.id)}else{L.delete(x.id);F.delete(x.id)}}));
  if(d.length)await tx(V,['meta','data'],(M,D)=>d.forEach(x=>{if(x.m)M.put(x.m);else{M.delete(x.id);D.delete(x.id);D.delete(x.id+':ocr')}}));
  await relee();
}
/* Cada elemento se guarda por separado: si uno falla, los demás siguen */
async function aplica(f,tal){
  if(f.tipo==='papel'){
    if(f.est==='completa'&&!tal){const c=conNota(completa(f.m,f.x.libro).l,f.dec&&f.dec.nota),foto=!f.m.foto&&!f.m.portada?await f.x.get():null;if(foto)c.foto=true;else if(!c.foto&&!c.portada)c.portada=f.x.libro.portada;c.mod=Date.now();
      await tx(P,['libros','fotos'],(L,F)=>{L.put(c);if(foto)F.put(foto,c.id)});return c.id}
    const foto=await f.x.get(), l={...f.x.libro,foto:!!foto}, id=f.m?f.m.id:l.id;l.id=id;
    await tx(P,['libros','fotos'],(L,F)=>{L.put(l);if(foto)F.put(foto,id);else F.delete(id)});Datos.olvidaBorrado(['p:'+id,'c:'+clave(l)]);return id;
  }
  const a=f.x.m;
  if(f.m){const m={...f.m};for(const k of['place','done','cat','view'])if(a[k]===undefined)delete m[k];else m[k]=a[k];
    const s=new Map([...(tal?[]:f.m.marks||[]),...(a.marks||[])].map(k=>[k.at,k]));if(s.size)m.marks=[...s.values()];else delete m.marks;
    /* Una copia sin portada propia no quita la que se puso aquí, salvo en Total */
    if((a.portadaEl||tal)&&(a.portadaEl||0)!==(m.portadaEl||0))for(const k of['thumb','wide','propia','portadaEl'])if(a[k]===undefined)delete m[k];else m[k]=a[k];
    /* La fecha de lectura solo se va si allí lo marcaron por leer */
    if(a.leidoEl)m.leidoEl=a.leidoEl;else if(tal||!a.done)delete m.leidoEl;
    /* Ni quita el título puesto a mano */
    if(a.titulo||tal)for(const k of['titulo','autor'])if(a[k]===undefined)delete m[k];else m[k]=a[k];
    m.mod=a.mod||a.added||Date.now();
    await tx(V,['meta','data'],(M,D)=>{M.put(m);if(f.x.ocr){const r=D.get(m.id+':ocr');r.onsuccess=()=>{if(!r.result)D.put(f.x.ocr,m.id+':ocr')}}});return m.id}
  const buf=await f.x.get(), id=Date.now().toString(36)+Math.random().toString(36).slice(2,7), m={id,...a,size:a.size||buf.byteLength,added:a.added||Date.now(),opened:a.mod||a.added||Date.now(),done:a.done||0,mod:a.mod||a.added||Date.now()};
  await tx(V,['meta','data'],(M,D)=>{M.put(m);D.put(buf,id);if(f.x.ocr)D.put(f.x.ocr,id+':ocr')});Datos.olvidaBorrado([`d:${m.name}|${m.size}`]);return id;
}
async function abreCopias(files,pegado){
  if(!files.length)return;mal('');let T;
  const w=trabajo('Leyendo la copia');
  try{T=await leeCopias(files)}catch(e){console.error(e);if(w.vivo()){if(pegado){pega();$('#tx').value=pegado}else inicio();mal(e instanceof Problem?e.message:'No se ha podido leer ese archivo. Puede estar dañado o a medio descargar.')}return}
  if(!w.vivo())return;
  if(T.otros.length){
    if(T.papel.length+T.digital.length){inicio();return mal('Has elegido copias y documentos a la vez. Ábrelos por separado.')}
    try{await Datos.deja('subir',T.otros);location.href='digital/?subir'}catch(e){inicio();mal('No se han podido abrir. Puede que falte espacio.')}return;
  }
  const filas=await mismoFichero(compara(T));if(!w.vivo())return;if(traidas&&filas.length&&filas.every(f=>f.est==='igual'))Drive.anotaVistas(traidas);if(!filas.length){inicio();return mal('Esa copia está vacía.')}
  revisa(filas,T);
}
async function revisa(filas,T,modo='inc'){
  const fecha=T.fecha, cambia=T.total?`<div class="seg" style="margin:4px 0 12px"><button id="mInc" aria-pressed="${modo==='inc'}">Incremental</button><button id="mTot" aria-pressed="${modo==='tot'}">Total</button></div><p class="nota"><a href="guia.html#importar">¿Cuál elijo?</a></p>`:'', ata=()=>{if(T.total){$('#mInc').onclick=()=>revisa(filas,T);$('#mTot').onclick=()=>revisa(filas,T,'tot')}};
  if(modo==='tot')return revisaTotal(filas,T,cambia,ata);
  const gr=Object.entries(EST).map(([e,[n,on]])=>({nombre:n,filas:filas.filter(f=>f.est===e).map(f=>({k:f.k,t:f.t,img:f.x.mini&&e!=='igual'?f.img=f.img||URL.createObjectURL(f.x.mini):'',s:(f.tipo==='papel'?['En papel',f.s]:[f.s]).filter(Boolean).join(', ')+(f.off?'. Falta el fichero en la copia':''),on,off:f.off||e==='igual',...(f.q?{q:f.q,dec:f.dec,rel:f.est==='duda'?'duda':'otra'}:{})}))})).filter(g=>g.filas.length).sort((a,b)=>(b.filas[0].rel==='duda')-(a.filas[0].rel==='duda'));
  let hueco='';try{const q=await navigator.storage.estimate(),peso=filas.reduce((s,f)=>s+(f.peso||0),0);if(q.quota&&peso>q.quota-q.usage)hueco=`<p class="aviso mal">Ocupa ${tam(peso)} y quedan unos ${tam(Math.max(0,q.quota-q.usage))} libres. Elige solo una parte.</p>`}catch(e){}
  const nuevo=filas.some(f=>f.est!=='igual');
  casillas(`<h2>Esto trae la copia</h2><p>${fecha?'Guardada el '+esc(cuando(fecha))+'. ':''}${filas.some(f=>f.est==='duda')?'<b>De algunos no sé si son los que ya tienes: dime qué hago.</b> ':''}${nuevo?'Marca lo que quieres traer. Lo demás se queda como está y no se borra nada.':'Ya lo tienes todo igual en este dispositivo.'}${T.repetidos?` Había ${plural(T.repetidos,'repetido','repetidos')}: ya están unidos.`:''}</p>${T.cortado?'<p class="aviso">La respuesta de la IA estaba cortada. Aquí están los libros que llegaron enteros; pídele los que falten.</p>':''}${cambia}${hueco}`,gr,
    n=>n?`Importar ${n}`:'Importar',on=>importa(filas.filter(f=>on.has(f.k)),filas,fecha),()=>inicio(),true);ata();
}
/* Total: este dispositivo queda igual que la copia. Solo con una copia completa, y borra lo que no esté en ella */
function revisaTotal(filas,T,cambia,ata){
  const p=new Set(filas.filter(f=>f.m).map(f=>f.m.id)), sobra=[...libros.filter(b=>!p.has(b.id)).map(x=>['papel',x]),...(T.total==='todo'?docs.filter(f=>!p.has(f.id)).map(x=>['digital',x]):[])], pone=filas.filter(f=>f.est!=='igual'), falta=pone.filter(f=>f.off);
  pon(`<h2>Esto trae la copia</h2><p>${T.fecha?'Guardada el '+esc(cuando(T.fecha))+'. ':''}Este dispositivo quedará igual que la copia${T.total==='papel'?', solo en los libros en papel':''}.</p>${cambia}${MAL}
    <table class="cuadro"><tr><td>Se añaden</td><td>${pone.filter(f=>!f.m).length}</td></tr><tr><td>Se cambian por los de la copia</td><td>${pone.filter(f=>f.m).length}</td></tr><tr><td>Se eliminan de aquí</td><td>${sobra.length}</td></tr></table>
    ${sobra.length?`<div class="cab-l"><h3>Se eliminan, porque no están en la copia</h3></div><ul class="filas">${sobra.slice(0,200).map(([t,x])=>`<li><label style="cursor:default"><span class="d">${esc(titulo(t,x)[0])}<small>${esc(titulo(t,x)[1])}</small></span></label></li>`).join('')}</ul>`:''}
    ${libros.length+docs.length?'<p class="aviso" style="margin-top:14px">Guarda antes una copia de lo que tienes ahora, por si acaso. <button class="btn" id="antes">Guardar copia de ahora</button></p>':''}
    <div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="va" ${pone.length+sobra.length&&!falta.length?'':'disabled'}>Dejarlo igual que la copia</button></div>`);
  ata();if(falta.length)mal('A esta copia le falta algún fichero. Usa Incremental.');$('#atras').onclick=()=>inicio();
  const a=$('#antes');if(a)a.onclick=async()=>{a.disabled=true;a.textContent='Preparando…';try{const r=await crea(new Set(libros.map(b=>b.id)),new Set(docs.map(f=>f.id)),undefined,true);a.textContent='Guardar';a.disabled=false;a.onclick=async()=>{if(await entrega(`Biblioteca antes de importar ${hoy()}.zip`,r.blob))a.textContent='Copia guardada'}}catch(e){console.error(e);a.textContent='No se ha podido'}};
  $('#va').onclick=()=>{if(sobra.length&&!confirm(`Se eliminarán ${plural(sobra.length,'elemento','elementos')} de este dispositivo que no están en la copia. No se puede deshacer. ¿Seguir?`))return;importa(pone,filas,T.fecha,sobra)};
}
/* ---------- Google Drive ---------- */
const DMAL={red:'Se ha cortado la conexión. Prueba otra vez.',lleno:'No queda espacio en tu Google Drive.',permiso:'No has dado permiso, así que no se ha guardado ni traído nada.',apagado:'Falta activar Google Drive en el proyecto de Google de esta app.',falta:'Esa copia ya no está en Drive.',vuelta:'La entrada en Google ha caducado. Prueba otra vez.',google:'Google no ha respondido bien. Prueba dentro de un rato.'};
let traidas=null;
function drive(que,seguro){
  if(!Datos.DRIVE)return inicio();if(!navigator.onLine){inicio();return mal('Hace falta conexión para usar Drive.')}
  if(que==='guarda'&&!libros.length&&!docs.length){inicio();return mal('Aún no hay nada que guardar en este dispositivo.')}
  if(Drive.dentro())return que==='guarda'?aDrive(seguro):deDrive();
  const d=Drive.yo();if(d.correo)return Drive.entra(que);
  /* La primera vez se explica antes de salir a Google */
  pon(`<h2>Conectar con Google Drive</h2><p>La app crea en tu Drive una carpeta, «Mi biblioteca», con la copia de cada dispositivo.</p>${MAL}
    <ul class="puntos"><li>Solo ve los archivos que crea ella. El resto de tu Drive, no.</li><li>Usa la misma cuenta de Google en todos tus dispositivos.</li><li>Nada se sube solo: cuando tú pulses «Guardar en Drive».</li></ul>
    <div class="campo" style="margin-top:14px"><label for="dNom">Nombre de este dispositivo</label><input id="dNom" maxlength="40" value="${esc(d.nombre)}" autocomplete="off"></div>
    <div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn pri fin" id="dVa">Continuar con Google</button></div>`);
  $('#atras').onclick=()=>inicio();$('#dVa').onclick=()=>{Drive.yo({nombre:$('#dNom').value.trim()||d.nombre});Drive.entra(que)};
}
function malDrive(e,que,w){
  console.error(e);if(!w.vivo()&&e.drive!=='cancelado')return;if(e.drive==='caducado'){Drive.sal();return Drive.entra(que)}
  if(e.drive==='cancelado')return;inicio();mal(DMAL[e.drive]||(e.message==='zip too big'?'Son más de 4 GB. Usa «Elegir qué exportar».':'No se ha podido. Lo que tienes aquí sigue igual.'));
}
async function aDrive(seguro){
  const w=trabajo('Guardando en Drive'),ini=Date.now();
  try{
    await Drive.correo();const mia=(await Drive.copias()).find(c=>c.mia),n=libros.length+docs.length;if(!w.vivo())return;
    /* Si aquí falta casi todo, puede que se hayan perdido los datos: no se pisa la copia buena sin preguntar */
    if(mia&&!seguro&&mia.n>=10&&n<mia.n/2){
      pon(`<h2>Aquí hay mucho menos</h2><p>La copia de este dispositivo en Drive, del ${esc(cuando(mia.cuando))}, tiene <b>${mia.n} elementos</b>. Ahora aquí hay <b>${n}</b>. Si no has borrado libros a propósito, trae antes esa copia.</p><div class="pie-f"><button class="btn" id="atras">Volver</button><button class="btn peligro" id="dPisa">Sustituirla</button><button class="btn pri fin" id="dRec">Traer la de Drive</button></div>`);
      $('#atras').onclick=()=>inicio();$('#dPisa').onclick=()=>drive('guarda',true);$('#dRec').onclick=()=>deDrive();return}
    const r=await crea(new Set(libros.map(b=>b.id)),new Set(docs.map(f=>f.id)),{vivo:w.vivo,di:(s,x)=>w.di(s,x*.5)},true);if(!r||!w.vivo())return;
    w.di('Subiendo a Drive…',.5);await Drive.guarda(r.blob,n,mia&&mia.id,{vivo:w.vivo,sube:x=>w.di(`Subiendo a Drive: ${Math.round(x*100)} %`,.5+x/2)});if(!w.vivo())return;
    if(!r.falta.length)Datos.anotaCopia(ini);inicio(`Guardado en Drive como «Copia de ${Drive.yo().nombre}», ${tam(r.blob.size)}. En el otro dispositivo, pulsa Copia y «Traer de Drive».`);if(r.falta.length)mal('No se ha podido incluir: '+r.falta.join(', '));
  }catch(e){malDrive(e,'guarda',w)}
}
async function deDrive(){
  const w=trabajo('Mirando tu Drive');let l;
  try{await Drive.correo();l=await Drive.copias()}catch(e){return malDrive(e,'trae',w)}if(!w.vivo())return;
  if(!l.length){inicio();return mal('Aún no hay copias en tu Drive. Entra en el otro dispositivo y pulsa Copia y «Guardar en Drive». Tiene que ser con la misma cuenta.')}
  const v=Drive.vistas(), vacio=!libros.length&&!docs.length, nuevas=l.filter(c=>v[c.id]!==c.version&&(!c.mia||vacio));
  /* Si solo hay una cosa que traer, no se pregunta cuál */
  if(l.length===1&&nuevas.length===1)return bajaDrive(nuevas,w);
  casillas('<h2>Copias en tu Drive</h2><p>Hay una por dispositivo. Están marcadas las que aún no has traído. Antes de guardar nada verás qué traen.</p>',
    [{nombre:'Dispositivos',filas:l.map(c=>({k:c.id,t:c.nombre+(c.mia?' (este dispositivo)':''),s:[cuando(c.cuando),c.n&&plural(c.n,'elemento','elementos'),tam(c.tam),v[c.id]===c.version&&'ya la trajiste'].filter(Boolean).join(', '),on:nuevas.includes(c)}))}],
    n=>n>1?`Traer ${n}`:'Traer',on=>bajaDrive(l.filter(c=>on.has(c.id))),()=>inicio());
}
async function bajaDrive(l,w=trabajo('Trayendo de Drive')){
  const fs=[];try{for(const [i,c] of l.entries()){w.di(`Bajando «${c.nombre}»…`,i/l.length);fs.push(await Drive.baja(c,{vivo:w.vivo,sube:x=>w.di(`Bajando «${c.nombre}»: ${Math.round(x*100)} %`,(i+x)/l.length)}))}}catch(e){return malDrive(e,'trae',w)}
  if(!w.vivo())return;traidas=l;await abreCopias(fs);
}
async function importa(l,todas,fecha,sobra){
  const vacia=!libros.length&&!docs.length, w=trabajo('Importando'), falla=[], hecho=[];let n=0,act=0,lleno=false,hechos=0;
  for(const f of l){
    if(!w.vivo())break;w.di(`${++hechos} de ${l.length}: ${f.t}`,hechos/l.length);
    /* Lo decidido a mano */
    if(f.q&&!sobra&&f.tipo==='papel'){if(f.est==='duda'&&f.dec.que==='mismo'){f.m=libros.find(b=>b.id===f.q.id);f.est='completa'}else f.x={...f.x,libro:conNota(f.x.libro,f.dec.nota)}}
    try{const foto=!sobra&&f.m&&f.m.foto?await Datos.lee(P,'fotos',f.m.id):null,id=await aplica(f,!!sobra);hecho.push({tipo:f.tipo,id,m:f.m,foto});f.m?act++:n++}catch(e){console.error(e);if(e&&e.name==='QuotaExceededError'){lleno=true;falla.push(...l.slice(l.indexOf(f)).map(x=>x.t));break}falla.push(f.t)}
  }
  /* Lo que sobra se quita al final, y solo si todo lo demás ha entrado bien */
  let quita=0;if(sobra&&!falla.length&&w.vivo())for(const [t,x] of sobra){await tx(t==='papel'?P:V,t==='papel'?['libros','fotos']:['meta','data'],(a,b)=>{a.delete(x.id);b.delete(x.id);if(t!=='papel')b.delete(x.id+':ocr')});quita++}
  await relee();
  if(traidas&&!falla.length&&w.vivo())Drive.anotaVistas(traidas);traidas=null;
  if((vacia||(sobra&&fecha))&&!falla.length&&fecha&&(sobra||l.length===todas.length))Datos.anotaCopia(Date.now());else Datos.pref({cambios:(Datos.prefs().cambios||0)+n+act});
  try{navigator.storage.persist&&navigator.storage.persist()}catch(e){}
  const cortada=!w.vivo();
  pon(`<h2>${cortada?'Importación cancelada':falla.length?'Importado en parte':'Importado'}</h2><div class="listo">${n+act?ICO.ok:''}<b>${[n&&plural(n,'añadido','añadidos'),act&&plural(act,'actualizado','actualizados'),quita&&plural(quita,'eliminado','eliminados')].filter(Boolean).join(', ')||'Nada importado'}</b><p>Ahora tienes ${plural(libros.length,'libro en papel','libros en papel')} y ${plural(docs.length,'documento digital','documentos digitales')}.</p></div>
    ${falla.length?`<p class="aviso mal" style="margin-top:14px">${lleno?'Se ha llenado el espacio del dispositivo. ':''}No se ha podido importar: ${esc(falla.slice(0,15).join(', '))}${falla.length>15?' y '+(falla.length-15)+' más':''}. Lo que ya tenías sigue igual.</p>`:''}
    ${!sobra&&huecos().length&&l.some(f=>f.tipo==='papel')?`<p style="margin-top:14px">${plural(huecos().length,'libro tiene','libros tienen')} huecos en autor, género o sinopsis. <button class="btn" id="seguir">Completar con tu IA</button></p>`:''}
    <div class="pie-f">${!sobra&&hecho.length?'<button class="btn" id="deshaz">Deshacer</button>':''}<a class="btn" href="digital/">Ver digitales</a><a class="btn pri fin" href="./">Ver libros en papel</a></div>`);
  if($('#seguir'))$('#seguir').onclick=()=>completar();
  const d=$('#deshaz');if(d)d.onclick=async()=>{d.disabled=true;try{await deshaz(hecho);inicio('Importación deshecha. Todo está como antes.')}catch(e){console.error(e);d.disabled=false;d.textContent='No se ha podido'}};
}

/* ---------- Arranque ---------- */
addEventListener('dragover',e=>{e.preventDefault();C.classList.add('suelta')});addEventListener('dragleave',()=>C.classList.remove('suelta'));
addEventListener('drop',e=>{e.preventDefault();C.classList.remove('suelta');if($('#abre')||$('#tx'))abreCopias([...e.dataTransfer.files])});
addEventListener('paste',e=>{if(/^(INPUT|TEXTAREA)$/.test(e.target.tagName)||!e.clipboardData||!$('#abre'))return;const fs=[...e.clipboardData.files],s=e.clipboardData.getData('text');if(fs.length)abreCopias(fs);else if(Datos.leeJSON(s))abreCopias([new File([s],'texto pegado.json',{type:'application/json'})],s)});
(async()=>{
  try{[P,V]=await Promise.all([Datos.abrePapel(),Datos.abreVisor()]);await relee()}catch(e){console.error(e);pon('<p class="aviso mal">Este navegador no deja leer tus datos. Abre la app en una ventana normal, no privada.</p>');return}
  const q=new URLSearchParams(location.search), h=location.hash;if(location.search||h)history.replaceState(null,'',location.pathname);
  const g=Datos.DRIVE&&Drive.vuelve(h);if(g){if(g.error){inicio();return mal(DMAL[g.error])}return drive(g.accion)}if(q.has('drive'))return drive(q.get('drive')==='guarda'?'guarda':'trae');
  if(q.has('abrir')){const f=await Datos.recoge('copia').catch(()=>[]);if(f.length){inicio();return abreCopias(f)}}
  if(q.has('todo'))return exportaTodo(true);if(q.has('grande')){inicio('Esa copia es muy grande. Ábrela desde aquí, en «Abrir una copia».');return $('#importar').scrollIntoView()}
  if(q.has('plantilla'))return plantilla(matchMedia('(pointer:coarse)').matches?'texto':'archivo');if(q.has('pegar'))return pega();if(q.has('completar')){const u=q.get('completar');return completar(0,libros.some(b=>b.id===u&&Datos.leFalta(b).length)?u:undefined)}
  if(q.get('papel')==='varios'){let l=[];try{l=JSON.parse(sessionStorage.getItem('biblioteca_elegidos'))||[]}catch(e){}const s=new Set(l.filter(i=>libros.some(b=>b.id===i)));if(s.size)return prepara(s,new Set(),false)}
  if(q.get('digital')==='varios'){let l=[];try{l=JSON.parse(sessionStorage.getItem('biblioteca_elegidos'))||[]}catch(e){}const s=new Set(l.filter(i=>docs.some(f=>f.id===i)));if(s.size)return prepara(new Set(),s,false)}
  if(q.get('papel')&&libros.some(b=>b.id===q.get('papel')))return elige('p:'+q.get('papel'));
  inicio();if(h==='#importar')$('#importar').scrollIntoView();
})();
globalThis.Copia={creaCompletar,creaPlantilla,crea,leeCopias,compara,mismoFichero,aplica,relee,datos:()=>({libros,docs})};
}
