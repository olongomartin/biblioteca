/* Lo que comparten las vistas de papel y de digitales: los tramos, la estantería y la ficha que sale al señalar un lomo */
const Vistas=(()=>{
'use strict';
const esc=s=>(s==null?'':String(s)).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const huella=s=>{let h=7;for(const c of String(s))h=(h*31+c.codePointAt(0))>>>0;return h};
const letra=s=>(/[a-z]|\d/.exec(Datos.llano(s))||['·'])[0].toUpperCase().replace(/\d/,'0-9');
/* Junta los seguidos que comparten placa: autor, letra, década, sitio… */
function tramos(l,f){const g=[];for(const b of l){const n=f?f(b):'',k=Datos.llano(n),u=g[g.length-1];if(u&&u.k===k)u.l.push(b);else g.push({k,n,l:[b]})}return g}
/* d={titulo,autor,color,paginas,clase,attr} */
function lomo(d,i,n){
  const h=huella(d.titulo+d.autor), w=Math.round(Math.max(30,Math.min(68,d.paginas?22+d.paginas/14:36+h%11))), alto=184+h%56;
  /* El último de un tramo, a veces, se apoya en los demás */
  const apoya=i===n-1&&i>1&&h%3===0;
  return `<button class="lomo t${h%5} ${d.clase||''} ${apoya?'apoya':''}" ${d.attr} aria-label="${esc(d.titulo)}${d.autor?', '+esc(d.autor):''}" style="--c:${d.color};width:${w}px;height:${alto}px"><span class="${w>=46?'dos':''}"><b>${esc(d.titulo)}</b>${w>=38&&d.autor?`<i>${esc(d.autor)}</i>`:''}</span></button>`;
}
const estanteria=(g,deLomo,placas)=>`<ul class="estanteria ${placas?'placas':''}">`+g.map(x=>`<li class="tramo" ${x.n?`style="--m:${Math.min(210,Math.round(x.n.length*7.3)+26)}px"`:''}>${x.l.map((b,i)=>`<div class="hueco">${lomo(deLomo(b),i,x.l.length)}</div>`).join('')}${x.n?`<span class="placa" title="${esc(x.n)}">${esc(x.n)}</span>`:''}</li>`).join('')+'</ul>';
/* Un tramo que sigue en otra balda repite allí su placa */
function repite(){
  const e=document.querySelector('.estanteria.placas');if(!e)return;e.querySelectorAll('.placa.sigue').forEach(x=>x.remove());const alto=parseFloat(getComputedStyle(e).getPropertyValue('--h'));
  const l=[...e.querySelectorAll('.tramo')].map(t=>[t,Math.round(t.offsetHeight/alto)]);
  for(const [t,n] of l){const p=t.querySelector('.placa');for(let i=1;p&&i<n;i++){const c=p.cloneNode(true);c.classList.add('sigue');c.setAttribute('aria-hidden','true');c.style.setProperty('--fila',i);t.append(c)}}
}
addEventListener('resize',repite);
/* La ficha que sale al señalar un libro. Con el dedo: un toque la enseña y el segundo abre el libro */
let senalado=null,dedo=false,ficha=null;const G=()=>document.getElementById('globo');
document.addEventListener('pointerdown',e=>{dedo=e.pointerType==='touch'},true);
function ensena(el){
  const html=ficha&&ficha(el);if(!html)return;
  if(senalado&&senalado!==el)senalado.classList.remove('alto');senalado=el;el.classList.add('alto');
  const g=G();g.innerHTML=html;if(dedo)g.lastElementChild.insertAdjacentHTML('beforeend','<small class="otro">Toca otra vez para abrirlo</small>');g.hidden=false;
  const r=el.getBoundingClientRect(),w=g.offsetWidth,h=g.offsetHeight,arriba=r.top-h-26;
  g.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';g.style.top=(arriba>8?arriba:Math.min(innerHeight-h-8,r.bottom+14))+'px';
}
function esconde(){if(senalado)senalado.classList.remove('alto');senalado=null;const g=G();if(g)g.hidden=true}
function globo(raiz,f){
  ficha=f;const de=e=>e.target.closest('.lomo');
  raiz.addEventListener('pointerover',e=>{const t=de(e);if(t&&e.pointerType!=='touch')ensena(t)});
  raiz.addEventListener('pointerout',e=>{if(e.pointerType!=='touch'&&de(e)&&!(e.relatedTarget&&e.relatedTarget.closest&&e.relatedTarget.closest('.lomo')===senalado))esconde()});
  raiz.addEventListener('focusin',e=>{const t=de(e);if(t&&!dedo&&t.matches(':focus-visible'))ensena(t)});
  raiz.addEventListener('focusout',e=>{if(!dedo&&de(e))esconde()});
}
addEventListener('scroll',()=>{if(senalado)esconde()},{passive:true});
/* Con el dedo, el primer toque en un lomo solo enseña: true si se queda ahí. Un toque fuera la quita */
function toque(t){if(t&&t.classList.contains('lomo')&&dedo&&senalado!==t){ensena(t);return true}esconde();return false}
/* La portada a pantalla completa. Se cierra con la X, con Escape o tocando fuera. Sin foto no hace nada */
function amplia(el,titulo){
  const i=el&&el.querySelector('img');if(!i||!i.src)return;const d=document.createElement('dialog');d.className='amplia';d.setAttribute('aria-label','Portada de '+titulo);
  d.innerHTML='<button type="button" class="cerrar" aria-label="Cerrar">×</button><img alt="">';d.lastChild.src=i.src;d.lastChild.alt='Portada de '+titulo;
  d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('click',e=>{if(e.target!==d.lastChild)d.close()});d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
}
/* El botón Copia de la cabecera: llevarse todo en un archivo, o traer el de otro dispositivo. Lo demás está en copia.html */
function copia(raiz){
  const b=document.querySelector('#copiaBtn'),m=document.querySelector('#copiaMenu'),op=(k,t,s)=>`<button data-copia="${k}"><span class="cop2"><b>${t}</b><small>${s}</small></span></button>`;
  m.innerHTML=(Datos.DRIVE?op('guarda','Guardar en Drive','Deja ahí la copia de este dispositivo')+op('baja','Traer de Drive','Lo que hayas guardado desde los demás')+'<hr>':'')+op('todo','Exportar todo','Un archivo con todos tus libros y documentos')+op('trae','Importar','Abre el archivo de otro dispositivo. No repite lo que ya tienes')+'<hr>'+op('mas','Más opciones','Solo una parte, solo los cambios, Excel o tu IA')+'<input type="file" id="copiaFich" multiple hidden>';
  const f=m.querySelector('input'),pon=si=>{m.hidden=!si;b.setAttribute('aria-expanded',!!si)};
  b.onclick=()=>pon(m.hidden);document.addEventListener('click',e=>{if(!m.hidden&&!e.composedPath().includes(b.parentNode))pon(false)});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!m.hidden){pon(false);b.focus()}});
  m.onclick=e=>{const k=e.target.closest('[data-copia]')?.dataset.copia;if(!k)return;if(k==='trae')return f.click();pon(false);location.href=raiz+'copia.html'+({todo:'?todo',guarda:'?drive=guarda',baja:'?drive=trae'}[k]||'')};
  f.onchange=async()=>{const l=[...f.files];f.value='';if(!l.length)return;const t=m.querySelector('[data-copia=trae] small');t.textContent='Abriendo…';
    /* Una copia enorme no se pasa de una página a otra: se abre allí directamente */
    if(l.reduce((s,x)=>s+x.size,0)<2e8)try{await Datos.deja('copia',l);location.href=raiz+'copia.html?abrir';return}catch(e){console.error(e)}
    location.href=raiz+'copia.html?grande'};
}
/* En el móvil, una hoja se cierra tirando de ella hacia abajo. Solo si está arriba del todo, y nunca desde un campo o algo que se arrastra */
function desliza(hoja,sube,cierra){
  let y0=null,x0=0,dy=0,t0=0,tira=false;const suelta=()=>{hoja.style.transition='transform .18s';hoja.style.transform='';setTimeout(()=>{hoja.style.transition=''},200)};
  hoja.addEventListener('touchstart',e=>{y0=null;tira=false;dy=0;if(e.touches.length!==1||e.target.closest('input,select,textarea,video,canvas,.rec'))return;
    if(sube.scrollTop>0)return;for(let n=e.target;n&&n!==hoja;n=n.parentElement)if(n.scrollTop>0)return;y0=e.touches[0].clientY;x0=e.touches[0].clientX;t0=Date.now()},{passive:true});
  hoja.addEventListener('touchmove',e=>{if(y0===null)return;if(e.touches.length!==1){y0=null;if(tira)suelta();return}dy=e.touches[0].clientY-y0;const dx=Math.abs(e.touches[0].clientX-x0);
    if(!tira){if(dy<=0||dx>dy){y0=null;return}tira=true}if(e.cancelable)e.preventDefault();hoja.style.transform=`translateY(${Math.max(0,dy)}px)`},{passive:false});
  const fin=e=>{if(y0===null||!tira)return;y0=null;tira=false;const si=e.type==='touchend'&&(dy>120||dy>45&&dy/(Date.now()-t0)>.6);if(si&&cierra()!==false)hoja.style.transform='';else suelta()};
  hoja.addEventListener('touchend',fin);hoja.addEventListener('touchcancel',fin);
}
/* Los botones de vista: con dibujo; en el móvil solo se ve el dibujo, para que quepan en una línea */
const boton=(k,t)=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${{fichas:'M4 4h6.500v7H4zM13.500 4H20v7h-6.500zM4 14h6.500v6H4zM13.500 14H20v6h-6.500z',lista:'M4 6h3M10.500 6H20M4 12h3M10.500 12H20M4 18h3M10.500 18H20',estanteria:'M3 20h18M5 20V5h4v15M9 20V8h4v12M14.500 8.500l3.700-1L21 19.500'}[k]}"/></svg><span>${t}</span>`;
return {copia,desliza,boton,amplia,huella,letra,tramos,estanteria,repite,globo,esconde,toque};
})();
