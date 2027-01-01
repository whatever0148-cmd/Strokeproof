const {sample,analyze}=require('./engine.js')
const assert=require('node:assert/strict')
let ref
for(const kind of ['miss','rest','noise','silent']){
 const {samples,rate,truth}=sample(kind)
 const result=analyze(samples,rate)
 const {events,baseline,gaps}=result
 console.log(kind,'actual',truth.length,'peaks',baseline.length,'model',events.length,'review',gaps)
 if(kind==='miss'){
   assert.equal(truth.length,16)
   assert.equal(events.length,15)
   assert.equal(gaps.length,1)
   assert(Math.abs(gaps[0]-truth[7])<.04)
   ref=result
 }
 if(kind==='rest'){
   assert.deepEqual(result,ref)
   assert.equal(events.length,truth.length)
   assert(truth.every(t=>Math.abs(t-gaps[0])>.4))
 }
 if(kind==='silent')assert.deepEqual([...events,...baseline,...gaps],[])
}
