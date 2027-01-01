/* Recortar y enderezar la foto de una portada. Todo ocurre en el dispositivo.
   Recorte.abre(fichero, {ancho, alto}) da un JPEG, o null si se cancela. Falla si la imagen no se puede leer. */
const Recorte=(()=>{
'use strict';
const CSS=`.rec{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#15120e;color:#f2e6cc;font:1rem/1.45 Cabin,system-ui,sans-serif;overflow:hidden}
.rec[open]{display:flex;flex-direction:column}.rec p{margin:0;padding:calc(12px + env(safe-area-inset-top)) 18px 10px;text-align:center}
.rec .zona{flex:1;min-height:0;position:relative;margin:0 22px;touch-action:none}.rec .marco{position:absolute}.rec canvas{display:block;width:100%;height:100%}.rec svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.rec .pico{position:absolute;width:48px;height:48px;min-height:0;margin:-24px 0 0 -24px;padding:0;border:0;border-radius:50%;background:none;touch-action:none;cursor:grab}.rec .pico::after{content:"";position:absolute;inset:12px;border-radius:50%;background:#dba850;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.6)}.rec .pico:focus-visible{outline:3px solid #fff}
.rec .pies{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;padding:16px 14px calc(16px + env(safe-area-inset-bottom))}.rec .pies button{min-height:46px;padding:0 16px;border-radius:9px;border:1px solid #6d5f4c;background:#2b241c;color:inherit;font:inherit;cursor:pointer}.rec .pies .si{background:#dba850;border-color:#dba850;color:#1f2a33;font-weight:600}`;
const lienzo=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const abreImg=f=>new Promise((ok,mal)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);i.naturalWidth?ok(i):mal(new Error('imagen'))};i.onerror=()=>{URL.revokeObjectURL(u);mal(new Error('imagen'))};i.src=u});
const entera=()=>[[0,0],[1,0],[1,1],[0,1]], lado=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const area=q=>Math.abs(q.reduce((s,p,i)=>{const n=q[(i+1)%4];return s+p[0]*n[1]-n[0]*p[1]},0))/2;
const convexo=q=>q.every((p,i)=>{const a=q[(i+1)%4],b=q[(i+2)%4];return (a[0]-p[0])*(b[1]-a[1])-(a[1]-p[1])*(b[0]-a[0])>0});
/* Busca el libro sobre un fondo liso. Si no está claro, null: se propone la foto entera */
function busca(src){
  const k=180/Math.max(src.width,src.height),c=lienzo(src.width*k,src.height*k),w=c.width,h=c.height,x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
  const borde=[];for(let i=0;i<w;i++)borde.push(i,(h-1)*w+i);for(let j=0;j<h;j++)borde.push(j*w,j*w+w-1);
  const fondo=[0,1,2].map(n=>borde.map(p=>d[p*4+n]).sort((a,b)=>a-b)[borde.length>>1]), dist=p=>Math.hypot(d[p*4]-fondo[0],d[p*4+1]-fondo[1],d[p*4+2]-fondo[2]);
  if(borde.filter(p=>dist(p)>42).length>borde.length*.12)return null;
  const visto=new Uint8Array(w*h);let mejor=null;
  for(let p=0;p<w*h;p++){if(visto[p]||dist(p)<=42)continue;const pila=[p];visto[p]=1;let n=0;const e=[[1e9],[-1e9],[-1e9],[1e9]];
    while(pila.length){const q=pila.pop(),X=q%w,Y=(q-X)/w;n++;if(X+Y<e[0][0])e[0]=[X+Y,X,Y];if(X-Y>e[1][0])e[1]=[X-Y,X+1,Y];if(X+Y>e[2][0])e[2]=[X+Y,X+1,Y+1];if(X-Y<e[3][0])e[3]=[X-Y,X,Y+1];
      for(const [v,ok] of[[q-1,X>0],[q+1,X<w-1],[q-w,Y>0],[q+w,Y<h-1]])if(ok&&!visto[v]&&dist(v)>42){visto[v]=1;pila.push(v)}}
    if(!mejor||n>mejor.n)mejor={n,e}}
  if(!mejor)return null;const q=mejor.e.map(([,X,Y])=>[X/w,Y/h]),a=area(q);
  return a>.12&&a<.97&&mejor.n/(w*h)/a>.75&&convexo(q)?q:null;
}
/* La transformación que lleva el rectángulo de salida a las cuatro esquinas */
function plano(q){
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,a=x1-x2,b=x3-x2,c=x0-x1+x2-x3,d=y1-y2,e=y3-y2,f=y0-y1+y2-y3,D=a*e-b*d||1e-9,g=(c*e-b*f)/D,h=(a*f-c*d)/D;
  return (u,v)=>{const w=g*u+h*v+1;return [((x1-x0+g*x1)*u+(x3-x0+h*x3)*v+x0)/w,((y1-y0+g*y1)*u+(y3-y0+h*y3)*v+y0)/w]};
}
function endereza(src,q,maxW,maxH){
  const P=q.map(([x,y])=>[x*src.width,y*src.height]), w=(lado(P[0],P[1])+lado(P[3],P[2]))/2, h=(lado(P[0],P[3])+lado(P[1],P[2]))/2, k=Math.min(1,maxW/w,maxH/h), sal=lienzo(w*k,h*k), W=sal.width, H=sal.height;
  /* Se reduce antes, para que al muestrear no salgan dientes */
  const z=Math.min(1,k*1.4), S=lienzo(src.width*z,src.height*z), sx=S.getContext('2d',{willReadFrequently:true});sx.imageSmoothingQuality='high';sx.fillStyle='#fff';sx.fillRect(0,0,S.width,S.height);sx.drawImage(src,0,0,S.width,S.height);
  const s=sx.getImageData(0,0,S.width,S.height).data, sw=S.width, sh=S.height, o=sal.getContext('2d'), D=o.createImageData(W,H), t=D.data, m=plano(q.map(([x,y])=>[x*sw,y*sh]));
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=4){let [X,Y]=m((x+.5)/W,(y+.5)/H);X=Math.min(sw-1,Math.max(0,X-.5));Y=Math.min(sh-1,Math.max(0,Y-.5));const a=X|0,b=Y|0,c=Math.min(sw-1,a+1),d=Math.min(sh-1,b+1),fx=X-a,fy=Y-b,A=(b*sw+a)*4,B=(b*sw+c)*4,C=(d*sw+a)*4,E=(d*sw+c)*4;
    for(let n=0;n<3;n++)t[i+n]=(s[A+n]*(1-fx)+s[B+n]*fx)*(1-fy)+(s[C+n]*(1-fx)+s[E+n]*fx)*fy;t[i+3]=255}
  o.putImageData(D,0,0);S.width=0;return new Promise((ok,mal)=>sal.toBlob(b=>b?ok(b):mal(new Error('imagen')),'image/jpeg',.82));
}
async function abre(file,{ancho=600,alto=1000}={}){
  const im=await abreImg(file), k=Math.min(1,2000/Math.max(im.naturalWidth,im.naturalHeight));let src=lienzo(im.naturalWidth*k,im.naturalHeight*k);{const x=src.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,src.width,src.height);x.drawImage(im,0,0,src.width,src.height)}
  if(!document.getElementById('rec-css')){const s=document.createElement('style');s.id='rec-css';s.textContent=CSS;document.head.append(s)}
  const visto=busca(src);let q=visto||entera();
  const d=document.createElement('dialog');d.className='rec';d.setAttribute('aria-label','Recortar la foto');
  d.innerHTML=`<p>${visto?'He buscado los bordes del libro. Mueve las esquinas si hace falta.':'Lleva las cuatro esquinas a los bordes de la portada.'}</p><div class="zona"><div class="marco"><svg aria-hidden="true"><path fill="rgba(10,8,5,.62)" fill-rule="evenodd"/><polygon fill="none" stroke="#dba850" stroke-width="2.5"/></svg>${['superior izquierda','superior derecha','inferior derecha','inferior izquierda'].map((n,i)=>`<button type="button" class="pico" data-p="${i}" aria-label="Esquina ${n}. Muévela con las flechas"></button>`).join('')}</div></div>
  <div class="pies"><button type="button" data-h="no">Cancelar</button><button type="button" data-h="gira">Girar</button><button type="button" data-h="toda">Foto entera</button><button type="button" class="si" data-h="si">Usar foto</button></div>`;
  document.body.append(d);d.showModal();const $=s=>d.querySelector(s), zona=$('.zona'), marco=$('.marco');
  const dibuja=()=>{const w=marco.clientWidth,h=marco.clientHeight,p=q.map(([x,y])=>[x*w,y*h]);$('polygon').setAttribute('points',p.map(a=>a.join()).join(' '));$('path').setAttribute('d',`M0 0H${w}V${h}H0ZM${p.map(a=>a.join(' ')).join('L')}Z`);d.querySelectorAll('.pico').forEach((b,i)=>{b.style.left=p[i][0]+'px';b.style.top=p[i][1]+'px'})};
  const coloca=()=>{const Z=zona.getBoundingClientRect(),e=Math.min(Z.width/src.width,Z.height/src.height);marco.style.cssText=`width:${src.width*e}px;height:${src.height*e}px;left:${(Z.width-src.width*e)/2}px;top:${(Z.height-src.height*e)/2}px`;const v=marco.querySelector('canvas');if(v!==src){if(v)v.remove();marco.prepend(src)}dibuja()};
  /* Una esquina no puede cruzarse con las otras */
  const mueve=(i,x,y)=>{const n=q.map(p=>p.slice());n[i]=[Math.min(1,Math.max(0,x)),Math.min(1,Math.max(0,y))];if(convexo(n)&&area(n)>.01){q=n;dibuja()}};
  coloca();addEventListener('resize',coloca);
  return new Promise((ok,mal)=>{
    const fin=(r,e)=>{removeEventListener('resize',coloca);d.close();d.remove();src.width=0;e?mal(e):ok(r)};
    d.addEventListener('cancel',e=>{e.preventDefault();fin(null)});
    d.addEventListener('keydown',e=>{e.stopPropagation();const b=e.target.closest('.pico'),m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!b||!m)return;e.preventDefault();const i=+b.dataset.p,s=e.shiftKey?.03:.005;mueve(i,q[i][0]+m[0]*s,q[i][1]+m[1]*s)});
    d.addEventListener('pointerdown',e=>{const b=e.target.closest('.pico');if(!b)return;const i=+b.dataset.p,M=marco.getBoundingClientRect(),dx=e.clientX-M.left-q[i][0]*M.width,dy=e.clientY-M.top-q[i][1]*M.height;b.setPointerCapture(e.pointerId);b.onpointermove=v=>mueve(i,(v.clientX-M.left-dx)/M.width,(v.clientY-M.top-dy)/M.height);b.onpointerup=b.onpointercancel=()=>{b.onpointermove=null}});
    d.addEventListener('click',e=>{const h=e.target.dataset&&e.target.dataset.h;
      if(h==='no')fin(null);else if(h==='toda'){q=entera();dibuja()}
      else if(h==='gira'){const c=lienzo(src.height,src.width),x=c.getContext('2d');x.translate(c.width,0);x.rotate(Math.PI/2);x.drawImage(src,0,0);src.remove();src=c;q=q.map(([a,b])=>[1-b,a]);q=[q[3],q[0],q[1],q[2]];coloca()}
      else if(h==='si'){e.target.disabled=true;endereza(src,q,ancho,alto).then(b=>fin(b),x=>fin(null,x))}});
  });
}
return {abre,busca,endereza};
})();
