/* Buscar la portada en los catálogos: la misma pantalla en papel y en digitales */
const Portadas=(()=>{
'use strict';
const {isbn13,llano}=Datos, esc=s=>(s==null?'':String(s)).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const anioDe=s=>(String(s||'').match(/\b(1[4-9]|20)\d\d\b/)||[null])[0], OLC=(c,t)=>`https://covers.openlibrary.org/b/id/${c}-${t}.jpg`;
async function pide(u,ms=9000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);return await r.json()}finally{clearTimeout(t)}}
/* Da las portadas que haya: {mini, url, nota, peso}. Primero la de ese ISBN, luego las ediciones en español */
async function busca({titulo,autor,isbn,editorial,google:clave,pide,consulta},llega){
  const i=isbn13(isbn),visto=new Set();let mal=0;const pon=x=>{const l=x.filter(y=>/^https:/.test(y.url)&&!visto.has(y.url));l.forEach(y=>visto.add(y.url));if(l.length)llega(l)};
  const q=encodeURIComponent, tit=titulo.split(':')[0].trim(), aut=Datos.autores(autor).split(',')[0].trim();
  const ol=async()=>{
    if(!tit)return;const j=await pide(`https://openlibrary.org/search.json?limit=8&fields=key,title,author_name,cover_i,editions,editions.title&title=${q(tit)}${aut?'&author='+q(aut):''}`);
    const ob=(j.docs||[]).filter(x=>[x.title,...((x.editions||{}).docs||[]).map(e=>e.title)].some(n=>Datos.parecido({titulo:n||'',autor:(x.author_name||[]).join(' ')},{titulo:tit,autor:aut}))).slice(0,3);
    await Promise.all(ob.map(async o=>{
      const e=/^\/works\/OL\w+$/.test(o.key)?((await pide('https://openlibrary.org'+o.key+'/editions.json?limit=100').catch(()=>{mal++;return {}})).entries||[]):[];
      pon([...e.flatMap(x=>{const c=(x.covers||[]).find(n=>n>0);if(!c)return [];const su=i&&[...(x.isbn_13||[]),...(x.isbn_10||[])].some(n=>isbn13(n)===i),es=(x.languages||[]).some(l=>l.key==='/languages/spa'),ed=(x.publishers||[])[0]||'',casa=editorial&&ed&&(llano(ed).includes(llano(editorial))||llano(editorial).includes(llano(ed)));
        return [{mini:OLC(c,'M'),url:OLC(c,'L'),nota:su?'Tu edición':[ed,anioDe(x.publish_date)].filter(Boolean).join(', '),peso:(su?8:0)+(casa?3:0)+(es?2:0)}]}),
        ...(o.cover_i&&!e.some(x=>(x.covers||[])[0]===o.cover_i)?[{mini:OLC(o.cover_i,'M'),url:OLC(o.cover_i,'L'),nota:'',peso:0}]:[])]);
    }));
  };
  const porIsbn=async()=>{if(!i||!consulta)return;const d=await consulta(i);if(d&&d.error)mal++;if(d&&d.portada)pon([{mini:d.portada,url:d.portada,nota:'Tu edición',peso:9}])};
  const google=async()=>{if(!clave||!tit)return;const j=await pide(`https://www.googleapis.com/books/v1/volumes?country=ES&maxResults=20&q=${q(`intitle:"${tit}"`+(aut?` inauthor:"${aut}"`:''))}&key=${q(clave)}`);
    pon((j.items||[]).flatMap(({volumeInfo:g={}})=>{const u=((g.imageLinks||{}).thumbnail||'').replace(/^http:/,'https:').replace('&edge=curl','');return u?[{mini:u,url:u,nota:[g.publisher,anioDe(g.publishedDate)].filter(Boolean).join(', '),peso:(g.language==='es'?2:0)+((g.industryIdentifiers||[]).some(x=>i&&isbn13(x.identifier)===i)?8:0)}]:[]}))};
  await Promise.all([ol,porIsbn,google].map(f=>f().catch(()=>{mal++})));
  return mal;
}
/* o={titulo,autor,isbn,editorial,google,pide,consulta,foto(fichero),elige(imagen o null,url)}. Si elige() devuelve un texto, se enseña y se sigue aquí */
function monta(raiz,o){
  let vivo=true,l=[],turno=0;const $=s=>raiz.querySelector(s), campo=(k,n,v)=>`<div class="campo"><label for="f_${k}">${n}</label><input id="f_${k}" value="${esc(v)}"></div>`;
  raiz.innerHTML=`<form id="pF" class="dos" autocomplete="off">${campo('pt','Título',o.titulo)}${campo('pa','Autor',o.autor)}<button class="btn" style="grid-column:1/-1">Buscar otra vez</button></form>
    <h3 class="sub" id="pH" hidden>Elige una</h3><p class="nota" id="pN" role="status"></p><div class="prog" id="pB" hidden><i></i></div><ul class="tapas" id="pL"></ul>
    <div class="bloque" style="margin-top:20px"><p>¿No está la tuya?</p><p class="nota" style="margin:0 0 10px">Búscala en Google, copia la imagen y pégala aquí. O hazle una foto.</p><div class="linea"><a class="btn" id="pG" target="_blank" rel="noopener noreferrer">Buscar en Google</a><button type="button" class="btn" id="pP">Pegar imagen</button><label class="btn">Hacer o elegir foto<input type="file" id="pS" accept="image/*" hidden></label></div></div>`;
  const nota=t=>{if(vivo)$('#pN').textContent=t}, barra=si=>{if(!vivo)return;$('#pB').hidden=!si;$('#pB').classList.toggle('va',si)}, L=$('#pL'), TOCA='Toca la que sea la tuya para guardarla.';
  const pinta=()=>{if(!vivo)return;l.sort((a,c)=>c.peso-a.peso);$('#pH').hidden=!l.length;L.innerHTML=l.slice(0,36).map(x=>`<li><button type="button" data-u="${esc(x.url)}" aria-label="Usar esta portada${x.nota?': '+esc(x.nota):''}"><img src="${esc(x.mini)}" alt="" loading="lazy" referrerpolicy="no-referrer"><small>${esc(x.nota)}</small></button></li>`).join('')};
  /* Los catálogos dan a veces una imagen vacía de un punto */
  const fuera=im=>{const li=im.closest('li');if(!li)return;const u=li.querySelector('button').dataset.u;l=l.filter(x=>x.url!==u);li.remove()};
  L.addEventListener('load',e=>{if(e.target.tagName==='IMG'&&e.target.naturalWidth<40)fuera(e.target)},true);L.addEventListener('error',e=>{if(e.target.tagName==='IMG')fuera(e.target)},true);
  const otra=async()=>{
    const yo=++turno,titulo=$('#f_pt').value.trim(),autor=$('#f_pa').value.trim();l=[];pinta();barra(false);
    $('#pG').href='https://www.google.com/search?udm=2&q='+encodeURIComponent([titulo,autor,o.editorial,'portada libro'].filter(Boolean).join(' ')||'libro '+o.isbn);
    if(!navigator.onLine)return nota('Hace falta conexión para buscar.');if(!titulo&&!isbn13(o.isbn))return nota('Escribe el título.');
    nota('Buscando…');barra(true);const mal=await busca({...o,pide:o.pide||pide,titulo,autor},x=>{if(yo===turno&&vivo){l.push(...x);pinta();nota(TOCA)}});
    if(!vivo||yo!==turno)return;barra(false);nota(l.length?'Búsqueda terminada. '+TOCA:mal?'Los catálogos no responden ahora. Prueba luego.':'No hay portadas de este libro en los catálogos.');
  };
  $('#pF').onsubmit=e=>{e.preventDefault();e.stopPropagation();otra()};$('#pS').onchange=e=>{const f=e.target.files[0];e.stopPropagation();if(f)o.foto(f)};
  $('#pP').onclick=async()=>{try{for(const x of await navigator.clipboard.read()){const k=x.types.find(y=>/^image\//.test(y));if(k)return o.foto(await x.getType(k))}nota('No hay ninguna imagen copiada. En Google, mantén pulsada la foto (o botón derecho) y elige Copiar imagen.')}catch(e){nota('El navegador no deja leer lo copiado. Guarda la imagen y usa «Hacer o elegir foto».')}};
  L.onclick=async e=>{const x=e.target.closest('[data-u]');if(!x)return;const u=x.dataset.u;turno++;L.inert=true;nota('Guardando la portada…');barra(true);
    let f=null;try{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000),z=await fetch(u,{signal:c.signal,referrerPolicy:'no-referrer'}),g=z.ok&&await z.blob();clearTimeout(t);if(g&&/^image\//.test(g.type)&&g.size>500)f=g}catch(y){}
    if(!vivo)return;const m=await o.elige(f,u);if(m&&vivo){L.inert=false;barra(false);nota(m)}};
  otra();return {cierra(){vivo=false}};
}
return {busca,monta};
})();
