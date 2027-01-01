'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const SP = require(path.join(__dirname,'engine.js'))
function session(i,test) {
  const seed = (test ? 700000 : 1000) + i*277
  const r = SP.random(seed)
  const rate = (test ? [8000,22050,44100,48000] : [8000,16000,32000])[Math.floor(r()*(test?4:3))]
  const group = ['mixed','noise','double','skipped','silence'][i%5]
  if (group === 'silence') return {group,rate,truth:[],samples:new Float32Array(rate*5)}
  const period = (test ? .24 : .3) + r()*(test ? .59 : .4)
  return {group,...SP.synth(seed,rate,period, group==='noise' ? .14+.16*r() : .012+.09*r(),
    group==='double' ? 1 : .3, group==='skipped' ? 11 : -1, .018+.26*r())}
}
function match(events,truth) {
  let i=0, tp=0
  const missed=[]
  for (const t of truth) {
    while (events[i] < t-.05) i++
    if (events[i] <= t+.05) { tp++; i++ }
    else missed.push(t)
  }
  return {tp,missed}
}
function train() {
  const rows=[], sessions=[]
  for (let i=0;i<100;i++) {
    const {samples,rate,truth} = session(i,false)
    const peaks = SP.candidates(samples,rate)
    sessions.push({peaks,truth})
    for (const p of peaks) rows.push([p.x,Number(truth.some(t=>Math.abs(t-p.time)<=.05))])
  }
  const weights = Array(7).fill(0)
  for (let epoch=0;epoch<100;epoch++) {
    for (const [x,y] of rows) {
      const err = y-1/(1+Math.exp(-SP.score(x,weights)))
      for (let j=0;j<weights.length;j++) weights[j] += .045/(1+epoch*.04)*(err*x[j]-.0003*weights[j])
    }
  }
  let best=-1,peak
  for (let k=0;k<=100;k++) {
    let tp=0,n=0
    for (const {peaks,truth} of sessions) {
      const times = peaks.filter(p=>p.amp>=k/100).map(p=>p.time)
      tp+=match(times,truth).tp
      n+=times.length+truth.length
    }
    if (2*tp/n>best) { best=2*tp/n; peak=k/100 }
  }
  return {weights:weights.map(v=>+v.toFixed(7)),peak}
}
function evaluate() {
  const totals={}
  for (let i=0;i<100;i++) {
    const {samples,rate,truth,group}=session(i,true)
    const result=SP.analyze(samples,rate)
    for (const key of ['events','baseline']) {
      const times=result[key]
      const {tp,missed}=match(times,truth)
      for (const label of [group,'all']) {
        const a=totals[label+' '+key] ??= {n:0,tp:0,fp:0,fn:0,error:0,flags:0,useful:0}
        a.n++
        a.tp+=tp
        a.fp+=times.length-tp
        a.fn+=missed.length
        a.error+=Math.abs(times.length-truth.length)
        if (key==='events') {
          a.flags+=result.gaps.length
          a.useful+=match(result.gaps,missed).tp
        }
      }
    }
  }
  for (const a of Object.values(totals)) {
    const {n,tp,fp,fn,error}=a
    const ratio=(x,y)=>y ? +(x/y).toFixed(4) : null
    Object.assign(a,{P:ratio(tp,tp+fp),R:ratio(tp,tp+fn),F1:ratio(2*tp,2*tp+fp+fn),MAE:error/n,edits:(fp+fn)/n})
  }
  console.table(totals)
}
function wav(b) {
  assert(b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WAVE')
  let fmt,data
  for (let i=12;i+8<=b.length;) {
    const size=b.readUInt32LE(i+4), name=b.toString('ascii',i,i+4)
    assert(i+8+size<=b.length)
    if (name==='fmt ') fmt=b.subarray(i+8,i+8+size)
    if (name==='data') data=b.subarray(i+8,i+8+size)
    i+=8+size+(size%2)
  }
  assert(fmt && data)
  const channels=fmt.readUInt16LE(2), rate=fmt.readUInt32LE(4), width=fmt.readUInt16LE(14)/8
  const type=fmt.readUInt16LE(0)
  assert(channels && ((type===1 && [1,2,3,4].includes(width)) || (type===3 && width===4)), 'Unsupported WAV')
  const frame=width*channels
  assert.equal(data.length%frame,0)
  const samples=new Float32Array(data.length/frame)
  for (let i=0;i<data.length;i+=width) {
    const v=type===3 ? data.readFloatLE(i) : width===1 ? (data[i]-128)/128 : data.readIntLE(i,width)/2**(width*8-1)
    assert(Number.isFinite(v))
    samples[Math.floor(i/frame)]+=v/channels
  }
  return {samples,rate}
}
if (process.argv[2]==='--wav') {
  const file=fs.realpathSync(process.argv[3])
  assert(path.isAbsolute(process.argv[3]) && file.startsWith(__dirname+path.sep) && /\.wav$/i.test(file))
  const {samples,rate}=wav(fs.readFileSync(file))
  console.log(JSON.stringify(SP.analyze(samples,rate)))
} else {
  const fitted=train()
  console.log(fitted)
  if (process.argv[2]==='--fit') process.exit(0)
  assert.deepEqual(fitted,SP.model)
  const {samples,rate,truth}=SP.sample('miss')
  const rest=SP.sample("rest")
  assert.equal(truth.length,16)
  assert.deepEqual(rest.truth,truth.filter((_,i)=>i!==7))
  const raw=SP.analyze(samples,rate)
  assert.deepEqual(SP.analyze(rest.samples,rate),raw)
  assert.equal(raw.events.length,15)
  assert.deepEqual(raw.gaps,[4.2225])
  const start=Math.round(truth[7]*rate), end=start+Math.ceil(.21*rate)
  assert.deepEqual(samples.slice(0,start),rest.samples.slice(0,start))
  assert.deepEqual(samples.slice(end),rest.samples.slice(end))
  const peak=s=>Math.max(...s.slice(start,start+320).map(Math.abs))
  console.log("20 ms peaks",peak(samples),peak(rest.samples))
  assert(peak(samples)>peak(rest.samples))
  const b=Buffer.alloc(44+samples.length*2)
  b.write('RIFF'); b.writeUInt32LE(b.length-8,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16)
  b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(rate,24); b.writeUInt32LE(rate*2,28)
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36); b.writeUInt32LE(b.length-44,40)
  samples.forEach((v,i)=>b.writeInt16LE(Math.round(v*32767),44+2*i))
  const decoded=wav(b)
  const result=SP.analyze(decoded.samples,decoded.rate)
  console.log(result,truth[7])
  assert(result.gaps.some(t=>Math.abs(t-truth[7])<.05))
  assert(match(result.events,truth).missed.includes(truth[7]))
  assert(result.baseline.length!==truth.length || match(result.baseline,truth).missed.length)
  const silent=SP.sample('silent')
  assert.deepEqual(SP.analyze(silent.samples,silent.rate),{events:[],baseline:[],gaps:[],period:0})
  evaluate()
}
