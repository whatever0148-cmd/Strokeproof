// Independent stress test. No use of the training synthesizer, model fitting or threshold selection.
const { analyze } = require('./engine.js')
const assert = require('node:assert/strict')
function run(rate,seed,attack){
  const x=new Float32Array(rate*12), truth=[]
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
  for(let i=0;i<x.length;i++)x[i]=.04*Math.sin(2*Math.PI*50*i/rate)+.04*(rand()-.5)
  for(let t=.5;t<11.65;t+=.44+.13*rand()){
    if(t>5 && t<5.6)continue
    truth.push(t)
    const pitch=190+rand()*610, amp=.18+.5*rand()
    for(let j=0;j<rate*.1;j++){
      const u=j/rate, envelope=Math.min(u/attack,1)*Math.exp(-u/.026)
      x[Math.round(rate*t)+j]+=amp*envelope*(Math.cos(2*Math.PI*pitch*u)+.16*(rand()-.5))
    }
  }
  const {events,baseline,gaps}=analyze(x,rate)
  for(const list of [events,baseline,gaps])assert(list.every((v,i)=>v>=0&&v<12&&(!i||v>list[i-1])))
  return [truth.length,Math.abs(events.length-truth.length),Math.abs(baseline.length-truth.length),gaps.length]
}
console.log('Rate | attack ms | reference events | model count MAE | baseline count MAE | review prompts')
for(const rate of [8000,16000,44100,48000])for(const a of [.001,.018]){
  const totals=[0,0,0,0]
  for(let i=1;i<=10;i++)run(rate,i*311,a).forEach((v,k)=>totals[k]+=v)
  console.log([rate,a*1000,totals[0],totals[1]/10,totals[2]/10,totals[3]].join(' | '))
}
