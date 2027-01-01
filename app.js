'use strict';
(() => {
const $ = id => document.getElementById(id);
const fmt = t => t.toFixed(3) + ' s';
const sorted = arr => [...arr].sort((a,b) => a-b);
const ink = '#10213c', blue = '#184fe4', orange = '#ff762e';
let rec, cursor, reviewed, dismissed, history, audit, fullPeak, tolerance, span;
const views = new Map();

function readWav(buffer) {
  const v = new DataView(buffer), n = buffer.byteLength;
  const tag = p => String.fromCharCode(...new Uint8Array(buffer,p,4));
  const u16 = p => v.getUint16(p,true), u32 = p => v.getUint32(p,true);
  if (n < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE')
    throw Error('Choose a RIFF WAV file with uncompressed integer PCM audio.');
  const end = u32(4)+8;
  if (end > n) throw Error('Truncated WAV file.');
  let f, start, size;
  for (let p=12; p+8<=end;) {
    const len=u32(p+4), id=tag(p);
    p+=8;
    if (p+len>end) throw Error('Incomplete WAV chunk.');
    if (id==='fmt ' && len>=16) {
      f=p;
      if (u16(f)!==1 && !(u16(f)===65534 && len>=40 && u16(f+16)>=22 &&
          u32(f+24)===1 && u32(f+28)===0x00100000 && u32(f+32)===0xaa000080 && u32(f+36)===0x719b3800))
        throw Error('Use integer PCM WAV. Float and compressed formats are unsupported.');
    }
    if (id==='data') {
      if (start) throw Error('Use a WAV with one data chunk.');
      start=p; size=len;
    }
    p+=len+(len%2);
  }
  if (!f || !size) throw Error('Missing WAV format or audio data.');
  const channels=u16(f+2), rate=u32(f+4), bytes=u16(f+14)/8, stride=bytes*channels;
  if (![1,2].includes(channels) || ![1,2,3,4].includes(bytes) || rate<8000 || rate>192000)
    throw Error('Use mono or stereo PCM, 8/16/24/32-bit at 8–192 kHz.');
  if (u16(f+12)!==stride || size%stride) throw Error('Invalid WAV frame alignment.');
  const frames=size/stride;
  if (frames>6000000 || frames>120*rate) throw Error('Limit the recording to 120 seconds and 6 million frames.');
  function sample(p) {
    switch(bytes) {
      case 1: return (v.getUint8(p)-128)/128;
      case 2: return v.getInt16(p,true)/32768;
      case 3: return (u16(p)+v.getInt8(p+2)*65536)/8388608;
      case 4: return v.getInt32(p,true)/2147483648;
    }
  }
  const samples=new Float32Array(frames);
  for(let i=0,p=start;i<frames;i++,p+=stride)
    samples[i]=channels===1 ? sample(p) : (sample(p)+sample(p+bytes))/2;
  return {samples,rate};
}

function peak(a,lo,hi) {
  let max=0;
  for(let i=lo;i<hi;i++) max=Math.max(max,Math.abs(a[i]));
  return max;
}
function load(data,kind,name) {
  const {samples,rate}=data;
  const result=window.SP.analyze(samples,rate);
  rec={...data,...result,kind,name,duration:samples.length/rate};
  reviewed=sorted(rec.events);
  dismissed=new Set();
  history=[]; audit=[];
  tolerance=Math.min(.02,(rec.period || .4)/6);
  span=Math.min(rec.duration,.22,rec.period || .5);
  fullPeak=peak(samples,0,samples.length);
  $('name').textContent=name;
  $('type').textContent=kind==='file'?'Local WAV':'Synthetic sample';
  $('meta').textContent=rec.duration.toFixed(2)+' s · '+rate/1000+' kHz';
  $('base').textContent=rec.baseline.length;
  $('model').textContent=rec.events.length;
  $('period').textContent=rec.period?'Estimated period '+fmt(rec.period):'No stable period';
  $('sample').value=kind;
  $('seek').max=rec.duration;
  $('error').hidden=true;
  $('export').disabled=false;
  move(rec.gaps[0] ?? reviewed[0] ?? rec.duration/2);
}
const near=(a,b)=>Math.abs(a-b)<=tolerance;
function nearest(list,t) {
  return list.reduce((best,x)=>near(x,t) && (best==null || Math.abs(x-t)<Math.abs(best-t))?x:best,null);
}
const pending=()=>rec.gaps.filter(t=>!dismissed.has(t) && nearest(reviewed,t)==null);
function markers() {
  return sorted(new Set([...rec.events,...rec.baseline,...reviewed,...rec.gaps]));
}
function jump(list,dir) {
  if (!list.length) return;
  const order=dir===1?list:[...list].reverse();
  move(order.find(t=>(t-cursor)*dir>1e-8) ?? order[0]);
}
function move(t) {
  if (!rec) return;
  cursor=Math.min(rec.duration,Math.max(0,t));
  $('fallback').hidden=true; $('fallback').querySelector('textarea').value='';
  $('seek').value=cursor;
  $('seek').setAttribute('aria-valuetext',fmt(cursor));
  $('time').textContent=fmt(cursor);
  const event=nearest(reviewed,cursor), gap=nearest(rec.gaps,cursor);
  const open=pending(), empty=dismissed.has(gap);
  $('total').textContent=reviewed.length;
  $('gap').textContent='Next gap · '+open.length;
  $('gap').disabled=!open.length;
  $('prev').disabled=$('next').disabled=!markers().length;
  $('status').textContent=(gap!=null?'Gap · ':'Cursor · ')+fmt(gap ?? cursor);
  $('heading').textContent=event!=null?(rec.events.includes(event)?'Detected stroke':'Added stroke'):
    empty?'Kept empty':gap!=null?'Missing stroke?':!fullPeak?'Silent signal':'Inspect signal';
  $('hint').textContent=event!=null?'Remove the stroke at '+fmt(event)+' if it is a false detection.':
    empty?'This gap was dismissed. It contributes no stroke.':
    gap!=null?'The rhythm suggests a stroke here. Check the waveform before counting it.':
    'Select a point on the waveform to place a stroke.';
  const localPeak=(a,b)=>peak(rec.samples,Math.max(0,Math.floor((cursor+a)*rec.rate)),
    Math.min(rec.samples.length,Math.ceil((cursor+b)*rec.rate)));
  $('reading').textContent='Peak ±40 ms: '+localPeak(-.04,.04).toFixed(3)+
    '  /  Flanks: '+Math.max(localPeak(-.11,-.04),localPeak(.04,.11)).toFixed(3);
  $('edit').disabled=!fullPeak;
  if(!fullPeak) $('hint').textContent='No signal to inspect. Choose another recording.';
  $('edit').textContent=event==null?'Add stroke':'Remove stroke';
  $('keep').hidden=event!=null || gap==null || empty;
  $('undo').disabled=!history.length;
  $('truth').hidden=!rec.truth || !history.length;
  $('truth').textContent=$('truth').hidden?'':'Known synthetic count · '+rec.truth.length;
  draw(false); draw(true);
}
function edit(keep) {
  const gap=nearest(rec.gaps,cursor), event=nearest(reviewed,cursor);
  const action=keep?'keep_empty':event==null?'add':'remove';
  const time=keep?gap:event ?? cursor;
  history.push({action,time,gap,empty:dismissed.has(gap)});
  if (keep) dismissed.add(gap);
  else if (event==null) { reviewed=sorted([...reviewed,time]); dismissed.delete(gap); }
  else reviewed.splice(reviewed.indexOf(time),1);
  audit.push([action,time,gap]);
  move(time);
}
$('edit').onclick=()=>edit(false);
$('keep').onclick=()=>edit(true);
$('undo').onclick=()=>{
  const {action,time,gap,empty}=history.pop();
  if(action==='add') reviewed.splice(reviewed.indexOf(time),1);
  if(action==='remove') reviewed=sorted([...reviewed,time]);
  if(empty) dismissed.add(gap); else dismissed.delete(gap);
  audit.push(['undo_'+action,time,gap]);
  move(time);
};
$('prev').onclick=()=>jump(markers(),-1);
$('next').onclick=()=>jump(markers(),1);
$('gap').onclick=()=>jump(sorted(pending()),1);
$('seek').oninput=e=>move(Number(e.target.value));
document.addEventListener('keydown',e=>{
  if(!rec || ['SELECT','TEXTAREA','INPUT'].includes(e.target.tagName) || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    move(cursor+(['ArrowRight','ArrowUp'].includes(e.key)?1:-1)*(e.shiftKey?.01:.001));
  }
});

function draw(detail) {
  const canvas=$(detail?'zoom':'overview');
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio || 1;
  if(!w || !h) return;
  canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.scale(dpr,dpr);
  const left=detail?16:w<550?78:104, right=w-18, width=right-left;
  const len=detail?span:rec.duration, start=detail?cursor-span/2:0;
  const x=t=>left+(t-start)*width/len;
  const at=p=>start+(p-left)*len/width;
  views.set(canvas,at);
  const {samples,rate}=rec;
  const index=p=>Math.max(0,Math.min(samples.length,Math.floor(at(p)*rate)));
  const max=detail?peak(samples,index(left),index(right)):fullPeak;
  const gain=max?1/max:1;
  const bottom=detail?h-30:h-86,top=22,mid=(top+bottom)/2;
  const grid=detail?'#2a3b54':'#e6e7e1';
  function rect(a,b,c,d,color) {ctx.fillStyle=color;ctx.fillRect(a,b,c,d);}
  function label(str,a,b,color,align='center'){
    ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(str,a,b);
  }
  ctx.font='11px Menlo,Consolas,monospace';
  const columns=w<580?4:8;
  for(let i=0;i<=columns;i++){
    const p=left+i*width/columns,t=at(p);
    rect(p,top,1,(detail?bottom:h-10)-top,grid);
    if(t>=0 && t<=rec.duration)
      label(t.toFixed(detail?3:rec.duration<1?3:2),p,detail?h-10:15,detail?'#c6d7ef':'#59677a',i===0?'left':i===columns?'right':'center');
  }
  if(!detail){
    label('TIME / S',14,15,'#59677a','left');
    label('Signal',14,mid+4,ink,'left');
    const a=Math.max(left,x(cursor-span/2)),b=Math.min(right,x(cursor+span/2));
    rect(a,top,b-a,bottom-top,'#fff0df');
    [['Baseline',rec.baseline,'#79879b'],['Model',rec.events,ink],['Reviewed',reviewed,blue]].forEach(([name,list,color],i)=>{
      const y=bottom+18+i*25;
      label(name,14,y+4,color,'left');
      rect(left,y,width,1,grid);
      for(const t of list) rect(x(t)-1.5,y-7,3,14,color);
    });
  } else {
    $('scale').textContent=(len*1000).toFixed(0)+' ms · '+(max?(fullPeak/max).toFixed(1)+'× gain':'flat');
    for(const t of reviewed) if(x(t)>=left && x(t)<=right) rect(x(t)-2,top,4,8,'#94b9ff');
  }
  rect(left,mid,width,1,detail?'#506582':'#a0b5f4');
  for(let p=left;p<right;p++){
    let min=1,high=-1;
    const a=index(p),b=Math.min(samples.length,Math.max(a+1,index(p+1)));
    if(at(p+1)<0 || a>=b) continue;
    for(let j=a;j<b;j++){const v=samples[j];min=Math.min(min,v);high=Math.max(high,v);}
    const scale=(bottom-top)*.47*gain;
    rect(p,mid-high*scale,1.05,Math.max(1,(high-min)*scale),detail?'#9bc1ff':blue);
  }
  for(const t of rec.gaps){
    const p=x(t);
    if(p<left || p>right) continue;
    const color=dismissed.has(t)?'#8894a3':nearest(reviewed,t)!=null?'#14a38b':orange;
    for(let y=top;y<bottom;y+=7) rect(p-1,y,2,4,color);
    ctx.save();ctx.translate(p,top+1);ctx.rotate(Math.PI/4);rect(-5,-5,10,10,color);ctx.restore();
  }
  rect(x(cursor)-.75,top,1.5,(detail?bottom:h-10)-top,orange);
  rect(x(cursor)-5,bottom-3,10,4,orange);
}
for(const canvas of [$('zoom'),$('overview')]){
  canvas.onclick=e=>{
    if(!rec) return;
    const p=e.clientX-canvas.getBoundingClientRect().left,at=views.get(canvas);
    const t=at(p);
    if(canvas===$('overview')){
      if(t<0 || t>rec.duration) return;
      const closest=markers().reduce((best,v)=>Math.abs(v-t)<Math.abs(best-t)?v:best,Infinity);
      if(Math.abs(closest-t)<=at(p+7)-t) return move(closest);
    }
    move(t);
  };
}
window.addEventListener('resize',()=>{if(rec){draw(false);draw(true);}});
function report(error) {
  $('error').textContent=error.message;
  $('error').hidden=false;
  if(rec) $('sample').value=rec.kind;
}
function replaceAllowed(){
  return !history?.length || window.confirm('Switch recordings and discard the current audit? Cancel to export it first.');
}
function synthetic() {
  const select=$('sample');
  try {
    if(!replaceAllowed()){select.value=rec.kind;return;}
    load(window.SP.sample(select.value,42),select.value,select.selectedOptions[0].textContent);
  } catch(error) {report(error);}
}
$('sample').onchange=synthetic;
$('open').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file) return;
  try{
    if(file.size>32*1024*1024) throw Error('This WAV exceeds the 32 MiB limit.');
    $('sample').disabled=$('open').disabled=true;
    const data=readWav(await file.arrayBuffer());
    if(replaceAllowed()) load(data,'file',file.name);
  } catch(error){report(error);}
  finally{$('sample').disabled=$('open').disabled=false;}
};
$('export').onclick=()=>{
  const rows=[['source','kind','rate_hz','duration_s','period_s','record','time_s','gap_s','sequence','reviewed_count','known_count']];
  const name=/^[\s]*[=+@-]/.test(rec.name)?"'"+rec.name:rec.name;
  function row(action,t,gap,seq=''){
    rows.push([name,rec.kind,rec.rate,rec.duration,rec.period,action,t??'',gap??'',seq,reviewed.length,
      history.length && rec.truth ? rec.truth.length:'']);
  }
  row('summary');
  for(const key of ['baseline','events','gaps']) for(const t of rec[key]) row(key==='events'?'model':key,t);
  audit.forEach(([action,time,gap],i)=>row(action,time,gap,i+1));
  for(const t of pending()) row('pending',t,t);
  for(const t of dismissed) row('dismissed',t,t);
  for(const t of reviewed) row('reviewed',t);
  const csv=rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const fallback=$('fallback');
  fallback.hidden=false;
  fallback.open=true;
  fallback.querySelector('textarea').value=csv;
  fallback.scrollIntoView({block:'nearest'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download='strokeproof-'+rec.kind+'-audit.csv';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
synthetic();
})();
