import * as pdfjsLib from 'pdfjs-dist/build/pdf';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import {PDFDocument} from 'pdf-lib';
import {Capacitor} from '@capacitor/core';
import {Filesystem,Directory} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';

function b64(u){let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)}
async function savePdf(bytes,name){
 if(Capacitor.isNativePlatform()){
  const r=await Filesystem.writeFile({path:name,data:b64(bytes),directory:Directory.Cache});
  await Share.share({title:name,url:r.uri,dialogTitle:'Simpan atau kirim PDF'});
 }else{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)}}

const $=s=>document.querySelector(s);
let sigs=[],sel=-1,pdfBytes=null,fname='dokumen',places=[],pid=0;
try{sigs=JSON.parse(localStorage.getItem('sigs')||'[]')}catch(e){}
if(sigs.length)sel=0;
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('s');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('s'),2400)}
function persist(){try{localStorage.setItem('sigs',JSON.stringify(sigs))}catch(e){}}

/* ---- kanvas tanda tangan ---- */
const pad=$('#pad'),ctx=pad.getContext('2d');
let strokes=[],cur=null;
function drawStroke(c,s,k){c.strokeStyle=s.c;c.fillStyle=s.c;c.lineWidth=s.w*k;c.lineCap='round';c.lineJoin='round';const p=s.p;
 if(p.length==1){c.beginPath();c.arc(p[0][0]*k,p[0][1]*k,s.w*k/2,0,7);c.fill();return}
 c.beginPath();c.moveTo(p[0][0]*k,p[0][1]*k);
 for(let i=1;i<p.length-1;i++){c.quadraticCurveTo(p[i][0]*k,p[i][1]*k,(p[i][0]+p[i+1][0])/2*k,(p[i][1]+p[i+1][1])/2*k)}
 const l=p[p.length-1];c.lineTo(l[0]*k,l[1]*k);c.stroke()}
function redraw(){ctx.clearRect(0,0,pad.width,pad.height);strokes.forEach(s=>drawStroke(ctx,s,2))}
function sizePad(){const r=pad.getBoundingClientRect();pad.width=r.width*2;pad.height=r.height*2;redraw()}
addEventListener('resize',sizePad);
const pt=e=>{const r=pad.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
pad.addEventListener('pointerdown',e=>{pad.setPointerCapture(e.pointerId);cur={c:$('#col').value,w:+$('#wid').value,p:[pt(e)]};strokes.push(cur);redraw()});
pad.addEventListener('pointermove',e=>{if(!cur)return;cur.p.push(pt(e));redraw()});
['pointerup','pointercancel'].forEach(n=>pad.addEventListener(n,()=>{cur=null}));
$('#undo').onclick=()=>{strokes.pop();redraw()};
$('#clr').onclick=()=>{strokes=[];redraw()};
$('#save').onclick=()=>{
 if(!strokes.length)return toast('Gambar tanda tangan dulu');
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 strokes.forEach(s=>s.p.forEach(q=>{x0=Math.min(x0,q[0]-s.w);y0=Math.min(y0,q[1]-s.w);x1=Math.max(x1,q[0]+s.w);y1=Math.max(y1,q[1]+s.w)}));
 const k=3,m=6,cv=document.createElement('canvas');cv.width=(x1-x0+2*m)*k;cv.height=(y1-y0+2*m)*k;
 const c=cv.getContext('2d');
 strokes.forEach(s=>drawStroke(c,{c:s.c,w:s.w,p:s.p.map(q=>[q[0]-x0+m,q[1]-y0+m])},k));
 sigs.unshift(cv.toDataURL('image/png'));sel=0;persist();renderList();
 strokes=[];redraw();toast('Tanda tangan disimpan')};

function renderList(){
 const l=$('#list');l.innerHTML='';
 sigs.forEach((s,i)=>{const d=document.createElement('div');d.className='sg'+(i==sel?' on':'');
  const im=document.createElement('img');im.src=s;d.appendChild(im);
  const x=document.createElement('b');x.textContent='×';
  x.onclick=e=>{e.stopPropagation();sigs.splice(i,1);if(sel>=sigs.length)sel=sigs.length-1;persist();renderList()};
  d.appendChild(x);d.onclick=()=>{sel=i;renderList()};l.appendChild(d)});
 $('#lh').textContent=sigs.length?'Yang bertanda biru dipakai saat menempel.':'Belum ada tanda tangan tersimpan.'}

/* ---- PDF ---- */
pdfjsLib.GlobalWorkerOptions.workerSrc=workerUrl;
$('#file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  fname=f.name.replace(/\.pdf$/i,'');pdfBytes=new Uint8Array(await f.arrayBuffer());
  $('#drop').hidden=true;$('#ctl').hidden=false;
  const doc=await pdfjsLib.getDocument({data:pdfBytes.slice()}).promise;
  const box=$('#pages');box.innerHTML='';places=[];
  const wpx=box.clientWidth||600,dpr=Math.min(devicePixelRatio||1,2);
  for(let i=1;i<=doc.numPages;i++){
   const pg=await doc.getPage(i),v1=pg.getViewport({scale:1}),v=pg.getViewport({scale:wpx/v1.width*dpr});
   const w=document.createElement('div');w.className='pg';w.dataset.i=i-1;
   const cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;w.appendChild(cv);box.appendChild(w);
   w.addEventListener('click',ev=>{if(ev.target!==cv)return;
    if(sel<0)return toast('Simpan atau pilih tanda tangan dulu');
    const r=cv.getBoundingClientRect();addPlace(w,i-1,(ev.clientX-r.left)/r.width,(ev.clientY-r.top)/r.height)});
   await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise}
 }catch(err){toast('PDF tidak bisa dibuka');console.error(err)}
 e.target.value=''};

function addPlace(w,pi,x,y){
 const o={id:++pid,pi,w:.28,x:0,y:0,sig:sigs[sel]};
 o.x=Math.max(0,Math.min(1-o.w,x-o.w/2));o.y=Math.max(0,Math.min(.95,y-.03));
 places.push(o);mount(w,o)}
function mount(w,o){
 const d=document.createElement('div');d.className='ph';
 const im=document.createElement('img');im.src=o.sig;d.appendChild(im);
 const x=document.createElement('span');x.className='x';x.textContent='×';
 const rs=document.createElement('span');rs.className='rs';rs.textContent='↘';
 d.append(x,rs);w.appendChild(d);
 const put=()=>{d.style.left=o.x*100+'%';d.style.top=o.y*100+'%';d.style.width=o.w*100+'%'};put();
 x.addEventListener('click',e=>{e.stopPropagation();places=places.filter(p=>p!==o);d.remove()});
 d.addEventListener('click',e=>e.stopPropagation());
 const drag=(el,fn)=>el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();el.setPointerCapture(e.pointerId);
  const r=w.getBoundingClientRect(),sx=e.clientX,sy=e.clientY,ox=o.x,oy=o.y,ow=o.w;
  const mv=ev=>{fn((ev.clientX-sx)/r.width,(ev.clientY-sy)/r.height,ox,oy,ow);put()};
  const up=()=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up)};
  el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up)});
 drag(d,(dx,dy,ox,oy)=>{o.x=Math.max(0,Math.min(1-o.w,ox+dx));o.y=Math.max(0,Math.min(1,oy+dy))});
 drag(rs,(dx,dy,ox,oy,ow)=>{o.w=Math.max(.06,Math.min(1-o.x,ow+dx))})}

$('#dl').onclick=async()=>{
 if(!pdfBytes)return;
 if(!places.length)return toast('Tempel tanda tangan ke halaman dulu');
 try{
  const doc=await PDFDocument.load(pdfBytes),pgs=doc.getPages(),cache={};
  for(const o of places){
   const img=cache[o.sig]||(cache[o.sig]=await doc.embedPng(o.sig));
   const pg=pgs[o.pi],{width:W,height:H}=pg.getSize(),w=o.w*W,h=w*img.height/img.width;
   pg.drawImage(img,{x:o.x*W,y:H-o.y*H-h,width:w,height:h})}
  const out=await doc.save();
  await savePdf(out,fname+'-ttd.pdf');
 }catch(err){if(err&&(err.code==='declined'||/cancel/i.test(err.message||'')))return;toast('Gagal membuat PDF');console.error(err)}};

renderList();sizePad();
