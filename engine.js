(function () {
  'use strict'
  const model = { weights: [0.4785155,-1.60098,1.4293677,3.080142,10.3774403,5.1567274,-0.6878864], peak: 0 }
  function random(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  }

  function synth(seed, rate, period, noise, bounce, skip, quiet, demo = false) {
    const rand = random(seed)
    const samples = new Float32Array(Math.ceil(rate * (.85 + 15 * period)))
    const truth = []
    const freq = 240 + rand() * 550
    const decay = .014 + .028 * rand()
    for (let i = 0; i < samples.length; i++)
      samples[i] = noise * (2 * rand() - 1 + .4 * Math.sin(377 * i / rate))
    function hit(t, amp, hz, tau, hiss) {
      const start = Math.round(t * rate)
      for (let i = start; i < Math.min(samples.length, start + rate * tau * 5); i++) {
        const dt = (i - start) / rate
        const phase = 2 * Math.PI * hz * dt
        samples[i] += amp * Math.exp(-dt / tau) *
          (.67 * Math.sin(phase) + .28 * Math.sin(2.31 * phase) + hiss * (rand() * 2 - 1))
      }
    }
    for (let i = 0; i < 16; i++) {
      const t = .38 + i * period + (rand() - .5) * .018
      if (i === skip) continue
      truth.push(t)
      const amp = i === 7 ? quiet : .28 + .46 * rand()
      hit(t, amp, freq * (.94 + .12 * rand()), decay, .16)
      if (i !== 7 && rand() < bounce)
        hit(t + .045 + rand() * .071, amp * .78, freq, decay, .18)
    }
    for (let i = 0; i < (demo ? 5 : 8); i++) {
      const t = demo ? .38 + (i * 3 + .5) * period : rand() * samples.length / rate
      hit(t, .25 + rand() * .56, 950 + rand() * 1900, .002 + .006 * rand(), .65)
    }
    for (let i = 0; i < samples.length; i++) samples[i] = Math.max(-1, Math.min(1, samples[i]))
    return {samples, rate, truth}
  }
  function sample(kind, seed = 42) {
    if (kind === 'silent') return {samples: new Float32Array(128000), rate: 16000, truth: []}
    if (kind === 'miss' || kind === 'rest') {
      // A zero-gain hit consumes exactly the same random draws as the quiet stroke.
      const clip = synth(seed, 16000, .55, .035, .25, -1, kind === 'rest' ? 0 : .059, true)
      if (kind === 'rest') clip.truth.splice(7, 1)
      return clip
    }
    if (kind === 'noise') return synth(seed, 16000, .42, .16, .65, -1, .26)
    throw new RangeError('Unknown sample')
  }
  function median(a) {
    return a.sort((x,y) => x-y)[Math.floor(a.length / 2)] || 0
  }
  function candidates(samples, rate) {
    if (!Number.isFinite(rate) || rate < 1000) throw new RangeError('Invalid sample rate')
    const hop = Math.round(rate * .005)
    const env = new Float32Array(Math.ceil(samples.length / hop))
    let max = 0
    for (let i = 0; i < env.length; i++) {
      let power = 0
      for (let j = i * hop; j < Math.min(samples.length, (i+1)*hop); j++)
        power += samples[j] ** 2
      env[i] = Math.sqrt(power / hop)
      max = Math.max(max, env[i])
    }
    if (!max) return []
    const floor = Math.max(1e-9, median(env.slice()))
    const peaks = []
    for (let i = 0; i < env.length; i++) {
      const p = env[i]
      if (p < 1.35 * floor) continue
      let keep = true
      for (let j = Math.max(0,i-25); j <= Math.min(i+25,env.length-1); j++)
        if (env[j] > p || (j < i && env[j] === p)) { keep = false; break }
      if (!keep) continue
      let diff = 0, energy = 0
      for (let j = Math.max(1,i*hop); j < Math.min(samples.length,(i+4)*hop); j++) {
        diff += (samples[j] - samples[j-1]) ** 2
        energy += samples[j] ** 2
      }
      const rel = k => Math.max(0, (env[i+k] || 0) - floor) / p
      peaks.push({time:i*hop/rate, amp:p/max, x:[1, Math.min(5,Math.log(p/floor)),
        rel(-2), rel(1), rel(3), rel(6), Math.sqrt(diff/energy)*rate/16000]})
    }
    return peaks
  }
  function score(x,w) { return w.reduce((s,v,i) => s + v*x[i], 0) }
  function analyze(samples, rate) {
    const peaks = candidates(samples,rate)
    const events = peaks.filter(p => score(p.x,model.weights) >= 0).map(p => p.time)
    const baseline = peaks.filter(p => p.amp >= model.peak).map(p => p.time)
    const gaps = []
    const intervals = events.slice(1).map((t,i) => t-events[i])
    const m = median(intervals.slice())
    const regular = intervals.filter(d => Math.abs(d-m) < .15*m)
    const period = regular.length >= 3 && regular.length >= .55*intervals.length ? median(regular) : 0
    if (period) intervals.forEach((d,i) => {
      if (Math.abs(d/period - 2) <= .18) gaps.push(events[i]+d/2)
    })
    return {events,baseline,gaps,period}
  }
  const api = {sample,analyze}
  if (typeof window !== 'undefined') window.SP = api
  if (typeof module !== 'undefined' && module.exports)
    module.exports = {...api, synth, candidates, score, model, random}
})()
