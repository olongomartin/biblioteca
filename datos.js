/* Lo que comparten las tres páginas: los dos almacenes, las fichas y las copias.
   «biblioteca» guarda los libros en papel; «visor», los ficheros. Los nombres no se cambian: hay datos dentro. */
const Datos=(()=>{
'use strict';
const ESTADOS={porleer:'Por leer',leyendo:'Leyendo',leido:'Leído',deseo:'Lo quiero'};
const uid=()=>'b-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
const llano=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const plural=(n,a,b)=>n.toLocaleString('es')+' '+(n===1?a:b);
const abre=(nombre,crea)=>new Promise((ok,mal)=>{
  const r=indexedDB.open(nombre,1);r.onupgradeneeded=()=>crea(r.result);
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>mal(r.error);r.onblocked=()=>mal(new Error('bloqueada'));
});
const abrePapel=()=>abre('biblioteca',d=>{d.createObjectStore('libros',{keyPath:'id'});d.createObjectStore('fotos')});
const abreVisor=()=>abre('visor',d=>{d.createObjectStore('meta',{keyPath:'id'});d.createObjectStore('data')});
const pide=r=>new Promise((ok,mal)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>mal(r.error)});
/* Una sola transacción por operación: o se guarda todo o nada */
const tx=(db,alm,fn)=>new Promise((ok,mal)=>{const t=db.transaction(alm,'readwrite');t.oncomplete=()=>ok();t.onerror=t.onabort=()=>mal(t.error||new Error('sin guardar'));try{fn(...alm.map(a=>t.objectStore(a)))}catch(e){try{t.abort()}catch(x){}mal(e)}});
const lee=(db,alm,k)=>pide(db.transaction(alm).objectStore(alm).get(k));
const todos=(db,alm)=>pide(db.transaction(alm).objectStore(alm).getAll());

const SEGURA=/^(https?:\/\/|data:image\/(jpeg|png|webp|gif);base64,)/i;
const lista=v=>(Array.isArray(v)?v:v?String(v).split(','):[]).map(s=>String(s).trim()).filter(Boolean);
const num=v=>parseInt(v)||null, txt=(...v)=>{const x=v.find(y=>y!=null&&y!=='');return x==null?'':String(x).trim()};
/* Acepta los campos antiguos, los de la IA y variantes en inglés */
function normaliza(r){
  r=r&&typeof r==='object'?r:{};
  const p=txt(r.portada,r.cover), added=Number(r.added)||Date.now(), d=r.digital;
  return {
    id:/^(b|seed)-[\w-]+$/.test(r.id)?r.id:uid(),
    titulo:txt(r.titulo,r.title)||'(Sin título)',autor:sinRepe(txt(r.autor,r.author)),editorial:txt(r.editorial,r.publisher),coleccion:txt(r.coleccion,r.collection),edicion:txt(r.edicion),serie:txt(r.serie),tomo:num(r.tomo),
    anio:num(r.anio||r.year),primera:num(r.primera),paginas:num(r.paginas||r.pages),pagina:num(r.pagina),idioma:txt(r.idioma,r.language),
    generos:lista(r.generos||r.genre),temas:lista(r.temas||r.tags),sinopsis:txt(r.sinopsis,r.synopsis),
    estado:ESTADOS[r.estado]?r.estado:'porleer',valoracion:Math.max(0,Math.min(5,parseInt(r.valoracion||r.rating)||0)),
    ubicacion:txt(r.ubicacion),isbn:txt(r.isbn),color:/^#[0-9a-f]{6}$/i.test(r.color)?r.color:'',
    notas:txt(r.notas),prestado:txt(r.prestado),prestadoEl:/^\d{4}-\d\d-\d\d$/.test(r.prestadoEl)?r.prestadoEl:'',leidoEl:/^\d{4}-\d\d-\d\d$/.test(r.leidoEl)?r.leidoEl:'',
    digital:d&&typeof d.name==='string'&&d.size>0?{name:d.name.slice(0,250),size:+d.size}:null,
    portada:SEGURA.test(p)?p:'',foto:!!r.foto,fotoEl:Number(r.fotoEl)||0,added,mod:Number(r.mod)||added
  };
}
function deDataURL(u){const [c,d]=u.split(','),b=atob(d),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:c.slice(5).split(';')[0]})}
/* Separa la foto incrustada del resto de la ficha */
function separa(r){
  const libro=normaliza(r);let foto;libro.foto=false;
  if(/^data:/i.test(libro.portada)){try{foto=deDataURL(libro.portada);libro.foto=true}catch(e){}libro.portada=''}
  return {libro,foto};
}
const pal=s=>llano(s).replace(/[^a-z0-9]+/g,' ').trim();
/* «García Márquez, Gabriel» y «Gabriel García Márquez» son el mismo */
const clave=b=>pal(b.titulo)+'|'+pal(b.autor).split(' ').sort().join(' ');
/* Parecidos: mismo título sin subtítulo y algún apellido en común (o sin autor). Se avisa, no se decide */
const raiz=t=>{const r=pal(String(t).split(/[:(.\/]| - /)[0])||pal(t);return r.replace(/^(the|an?|el|la|los|las) (?=\S{3})/,'')}; /* «The Snowman» y «Snowman» */
function parecido(a,b){if(raiz(a.titulo).length<3||raiz(a.titulo)!==raiz(b.titulo))return false;const x=pal(a.autor).split(' ').filter(w=>w.length>3),y=new Set(pal(b.autor).split(' '));return !x.length||!pal(b.autor)||x.some(w=>y.has(w))}
/* «Libro 978…» es el título provisional de un código sin datos: cuenta como en blanco */
const provisional=s=>/^Libro 97\d{11}$/.test(s||'');
/* Lo que tu IA puede completar: la portada no */
const leFalta=b=>[provisional(b.titulo)&&'titulo',!b.autor&&'autor',!b.sinopsis&&'sinopsis',!b.generos.length&&'generos'].filter(Boolean);
/* Rellena solo lo que está en blanco. No toca estado, préstamo ni valoración puestos */
function completa(m,n){const l={...m};let cambia=false;if(provisional(l.titulo)&&n.titulo&&!provisional(n.titulo)){l.titulo=n.titulo;cambia=true}for(const k of['autor','editorial','coleccion','anio','primera','paginas','idioma','generos','temas','sinopsis','valoracion','ubicacion','isbn','color','edicion','notas','digital']){const v=x=>Array.isArray(x)?x.length>0:!!x;if(!v(l[k])&&v(n[k])){l[k]=n[k];cambia=true}}
  if(n.serie&&(!l.serie||(!l.tomo&&n.tomo&&pal(l.serie)===pal(n.serie)))){l.serie=l.serie||n.serie;l.tomo=n.tomo||null;cambia=true}return {l,cambia}}
/* Los tomos que faltan en una serie, del 1 al más alto que se tiene */
function faltan(libros,serie){const t=new Set(libros.filter(b=>b.estado!=='deseo'&&pal(b.serie)===pal(serie)).map(b=>b.tomo).filter(Boolean)),f=[];for(let i=1;i<Math.min(500,Math.max(0,...t));i++)if(!t.has(i))f.push(i);return f}
/* Open Library trae a veces autores repetidos, «Puffin Puffin» */
const REPE=/^(\S{3,}) \1$/i;
const autores=s=>{const l=String(s||'').split(',').map(x=>x.trim()).filter(Boolean),b=l.filter(x=>!REPE.test(x));return (b.length?b:l).join(', ')};
/* Para lo ya guardado: si no hay repetidos, no toca ni una coma */
const sinRepe=s=>s.split(',').some(x=>REPE.test(x.trim()))?autores(s):s;
/* ISBN: todo a 13 cifras, comprobando la cifra de control */
function isbn13(s){
  s=String(s||'').toUpperCase().replace(/[^0-9X]/g,'');
  const control=d=>(10-[...d].reduce((a,c,i)=>a+c*(i%2?3:1),0)%10)%10;
  if(/^97[89]\d{10}$/.test(s))return control(s.slice(0,12))==s[12]?s:'';
  if(/^\d{9}[\dX]$/.test(s)&&[...s].reduce((a,c,i)=>a+(c==='X'?10:+c)*(10-i),0)%11===0){const d='978'+s.slice(0,9);return d+control(d)}
  return '';
}
const conTitulo=x=>x&&typeof x==='object'&&(x.titulo||x.title);
/* Respuestas cortadas, varios bloques seguidos o texto por medio: se salvan los libros que estén enteros */
function rescata(t){
  const l=[];let i=0,cortado=false;
  while((i=t.indexOf('{',i))>=0){
    let n=0,cad=false,j=i,fin=-1;
    for(;j<t.length;j++){const c=t[j];if(cad){if(c==='\\')j++;else if(c==='"')cad=false}else if(c==='"')cad=true;else if(c==='{')n++;else if(c==='}'&&!--n){fin=j;break}}
    if(fin<0){if(/"(titulo|title)"/.test(t.slice(i,i+400)))cortado=true;i++;continue}
    let o=null;try{o=JSON.parse(t.slice(i,fin+1))}catch(e){}
    if(o&&(o.ya_tengo||o.por_completar)){i=fin+1;continue} /* la propia plantilla, pegada sin querer */
    if(conTitulo(o)){l.push(o);i=fin+1}else if(o&&Array.isArray(o.libros)){l.push(...o.libros.filter(conTitulo));i=fin+1}else i++;
  }
  if(l.length&&cortado)l.cortado=true;return l;
}
const esPlantilla=t=>/"(ya_tengo|por_completar)"/.test(t);
function leeJSON(t){
  t=t.replace(/^\ufeff/,'').trim();
  const prueba=s=>{try{const d=JSON.parse(s),l=(Array.isArray(d)?d:Array.isArray(d.libros)?d.libros:[d]).filter(conTitulo);return l.length?l:null}catch(e){return null}};
  const lee=s=>{const d=prueba(s);if(d)return d;const l=rescata(s);return l.length?l:null};
  return lee(t)||(/[“”]/.test(t)?lee(t.replace(/[“”]/g,'"')):null);
}
/* ---------- Ediciones: la misma obra puede estar dos veces. Con datos se decide; sin datos se pregunta ---------- */
const casaEd=b=>pal(b.editorial).replace(/\b(editorial|ediciones|editores|edicions|ed|grupo|libros|s a|sa|sl)\b/g,' ').replace(/\s+/g,' ').trim();
const hayEd=b=>!!(isbn13(b.isbn)||b.editorial||b.anio);
const describeEd=b=>[b.editorial,b.anio,b.edicion,!b.editorial&&!b.anio&&isbn13(b.isbn)?'ISBN '+isbn13(b.isbn):''].filter(Boolean).join(', ');
/* Todo lo que trae a ya está igual en b */
const yaEsta=(a,b)=>['editorial','coleccion','edicion','serie','tomo','anio','primera','paginas','idioma','sinopsis','notas','generos','temas'].every(k=>Array.isArray(a[k])?a[k].every(x=>b[k].includes(x)):!a[k]||pal(a[k])===pal(b[k]))&&(!a.isbn||isbn13(a.isbn)===isbn13(b.isbn));
function relacion(a,b){
  const i=isbn13(a.isbn),j=isbn13(b.isbn), obra=clave(a)===clave(b);
  if(i&&j&&i===j)return 'misma';
  if(!obra&&!parecido(a,b))return null;
  if(i&&j)return 'otra';
  const x=casaEd(a),y=casaEd(b), dist=x&&y&&!x.includes(y)&&!y.includes(x);
  if(dist||(a.anio&&b.anio&&a.anio!==b.anio))return 'otra';
  if(!obra)return 'duda';
  if(yaEsta(a,b)&&(hayEd(a)||!hayEd(b)))return 'igual';
  return x&&y&&a.anio&&b.anio?'misma':'duda';
}
/* Busca la obra entre los libros. Manda la coincidencia más segura */
function indice(l){
  const M=new Map(),I=new Map(), mete=b=>{const k=raiz(b.titulo);M.has(k)?M.get(k).push(b):M.set(k,[b]);const i=isbn13(b.isbn);if(i&&!I.has(i))I.set(i,b)};l.forEach(mete);
  const busca=(a,no)=>{const s=I.get(isbn13(a.isbn));if(s&&!(no&&no.has(s.id)))return {b:s,rel:'misma'};let m=null;
    for(const b of M.get(raiz(a.titulo))||[]){if(no&&no.has(b.id))continue;const rel=relacion(a,b),v=['otra','duda','misma','igual'].indexOf(rel);if(rel&&(!m||v>m.v))m={b,rel,v}}return m};
  return {busca,mete};
}
/* Lo que se pregunta cuando no se sabe si es la misma edición. d = {que, nota} */
function controlEd(esc,{rel,k,d,q}){
  /* Un documento: el mismo título, pero otro fichero */
  if(q.name)return `<div class="decide"><small>Tienes «${esc(tituloDe(q)[0])}», pero el fichero no es igual (${esc(q.name)}, ${(q.size/1e6).toLocaleString('es',{maximumFractionDigits:2})} MB).</small><select data-que="${esc(k)}" aria-label="Qué hacer con ${esc(q.name)}"><option value="">Elige qué hacer</option><option value="no" ${d.que==='no'?'selected':''}>Es el mismo: no importarlo</option><option value="nueva" ${d.que==='nueva'?'selected':''}>Es otro: añadirlo también</option></select></div>`;
  const ed=describeEd(q);
  return `<div class="decide"><small>${q.estado==='deseo'?'En «Lo quiero» está':'Tienes'} «${esc(q.titulo)}»${ed?' ('+esc(ed)+')':', sin datos de la edición'}. ${rel==='otra'?'Esta es otra edición: se añade aparte.':'No sé si es la misma edición.'}</small>${rel==='duda'?`<select data-que="${esc(k)}" aria-label="Qué hacer con ${esc(q.titulo)}"><option value="">Elige qué hacer</option><option value="no" ${d.que==='no'?'selected':''}>No importarlo</option><option value="mismo" ${d.que==='mismo'?'selected':''}>Es el mismo: completar lo que falte</option><option value="nueva" ${d.que==='nueva'?'selected':''}>Es otra edición: añadirla aparte</option></select>`:''}${rel==='otra'||d.que==='mismo'||d.que==='nueva'?`<input data-nota="${esc(k)}" value="${esc(d.nota||'')}" placeholder="Nota de la edición (opcional): bolsillo, firmado…" aria-label="Nota de la edición" autocomplete="off">`:''}</div>`;
}
const conNota=(b,nota)=>nota&&nota.trim()?{...b,edicion:[b.edicion,nota.trim()].filter(Boolean).join('; ')}:b;

/* Un fichero se reconoce por nombre y tamaño: así casa también en otro dispositivo */
const mismo=(a,b)=>!!a&&!!b&&a.name.normalize()===b.name.normalize()&&a.size===b.size;
/* ¿Parece el nombre de una persona? De 2 a 5 palabras con mayúscula, sin números y sin empezar por artículo */
const persona=s=>{const w=s.trim().split(/\s+/);return w.length>1&&w.length<6&&!/^(el|la|los|las|lo|un|una|the|a|an|le|les)$/i.test(w[0])&&w.every((x,i)=>/^\p{Lu}[\p{L}.,'’-]*$/u.test(x)||i>0&&i<w.length-1&&/^(de|del|la|las|los|y|e|i|van|von|der|da|di|do|dos|le)$/.test(x))};
/* [título, autor] de un documento: lo puesto a mano o, si no, lo que dice su nombre. En un PDF solo se separa si detrás del guion hay una persona */
const tituloDe=f=>{if(f.titulo)return [f.titulo,f.autor||''];const n=f.name.replace(/\.[^.]+$/,'').normalize('NFC'),m=/^(.+) [-–—] (.+)$/.exec(n);return m&&(f.ext==='epub'||f.free||f.ext==='pdf'&&persona(m[2]))?[m[1].trim(),m[2].trim()]:[n,'']};
const ficheroDe=(b,docs)=>b.digital?docs.find(f=>mismo(f,b.digital)):llano(b.titulo).length>3?docs.find(f=>llano(tituloDe(f)[0]).trim()===llano(b.titulo).trim()):undefined;

/* Ajustes y memoria de lo borrado: una copia antigua no lo devuelve sin preguntar */
const guardado=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}}, pon=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const prefs=()=>guardado('biblioteca_prefs',{});
function pref(o){const p=Object.assign(prefs(),o);pon('biblioteca_prefs',p);return p}
const borrados=()=>guardado('biblioteca_borrados',{});
function anotaBorrado(claves){const b=borrados();claves.forEach(k=>b[k]=Date.now());const l=Object.entries(b).sort((x,y)=>y[1]-x[1]).slice(0,2000);pon('biblioteca_borrados',Object.fromEntries(l))}
function olvidaBorrado(claves){const b=borrados();claves.forEach(k=>delete b[k]);pon('biblioteca_borrados',b)}
const copiaVisor=()=>{try{return +localStorage.getItem('visor-copia')||0}catch(e){return 0}};
function anotaCopia(t){pref({copia:t,cambios:0});try{localStorage.setItem('visor-copia',t)}catch(e){}}

/* Pasa ficheros de una página a otra */
async function deja(k,files){const l=[];for(const f of files)l.push({name:f.name,type:f.type,buf:await f.arrayBuffer()});const d=await abrePapel();await tx(d,['fotos'],F=>F.put(l,':'+k));d.close()}
async function recoge(k){const d=await abrePapel(),l=await lee(d,'fotos',':'+k);if(l)await tx(d,['fotos'],F=>F.delete(':'+k));d.close();return (l||[]).map(x=>new File([x.buf],x.name,{type:x.type}))}

const hoy=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
/* En el móvil abre «Compartir» (Guardar en Archivos, correo…); en el ordenador, descarga */
async function entrega(nombre,blob){
  const f=new File([blob],nombre,{type:blob.type||'application/octet-stream'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}
  }
  const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=nombre;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);return true;
}
function aspecto(){const p=prefs(),o=p.tema==='oscuro'||(p.tema!=='claro'&&matchMedia('(prefers-color-scheme:dark)').matches),r=document.documentElement;r.dataset.tema=o?'oscuro':'claro';r.dataset.theme=o?'dark':'light';r.dataset.letra=p.letra==='grande'?'grande':'normal'}
aspecto();try{matchMedia('(prefers-color-scheme:dark)').addEventListener('change',aspecto)}catch(e){}
/* La cabecera se queda arriba recogida: al bajar solo se ve la línea de las secciones, con la casita */
addEventListener('DOMContentLoaded',()=>{
  const h=document.querySelector('header'),n=h&&h.querySelector('nav');if(!n)return;
  const mide=()=>{if(!n.offsetHeight)return;const s=document.documentElement.style,y=n.getBoundingClientRect().top-h.getBoundingClientRect().top;s.setProperty('--sube',-Math.floor(y)+'px');s.setProperty('--nav',Math.ceil(h.offsetHeight-y)+'px')};
  mide();if(window.ResizeObserver)new ResizeObserver(mide).observe(h);
});
/* Al volver atrás, el navegador puede enseñar la página como estaba: se recarga para ver los datos de ahora */
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
/* ID de cliente de Google para guardar copias en Drive. Es público, no una clave. Vacío: nada de Drive se enseña */
const DRIVE='';
return {DRIVE,ESTADOS,autores,uid,llano,plural,abrePapel,abreVisor,pide,tx,lee,todos,SEGURA,lista,num,normaliza,separa,clave,parecido,provisional,leFalta,completa,faltan,relacion,indice,describeEd,hayEd,controlEd,conNota,isbn13,leeJSON,esPlantilla,mismo,tituloDe,ficheroDe,prefs,pref,borrados,anotaBorrado,olvidaBorrado,copiaVisor,anotaCopia,deja,recoge,hoy,entrega,aspecto};
})();
