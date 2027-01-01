# Strokeproof signal model

Run `node benchmark.cjs` to retrain, check the frozen parameters, verify the paired examples and a PCM16 round trip, and score 100 held-out synthetic sessions. Add `--fit` for training alone. To inspect a local recording, pass `--wav` followed by its absolute path inside the project directory. The CLI averages channels and reads RIFF integer PCM at 8/16/24/32 bits or IEEE float32. It prints seconds without playback. No real recording was available for validation.

## What the detector learns

The classic script exposes window.SP and also supports CommonJS. analyze takes mono samples and their sample rate. No labels, generator parameters or sample names enter inference.

Both counters use 5 ms RMS peaks above 1.35 times the recording median, keeping a local maximum within ±25 frames. The peak counter additionally sweeps 101 relative cutoffs from 0 through 1 on training data, maximizing pooled event F1 with ties going to the lowest cutoff. Zero won, so it keeps every qualifying local peak.

A logistic classifier scores the same candidates. Features are a bias, capped log peak-to-median ratio, above-median energy envelope relative to peak at offsets −2, +1, +3 and +6 frames, and the RMS first difference divided by signal RMS over four frames scaled by rate/16000. Training starts from zero and uses 100 deterministic passes of stochastic gradient descent with L2 penalty 0.0003 and learning rate 0.045/(1 + 0.04 × epoch). A candidate within 50 ms of an onset is positive. Scores ≥0 pass. The seven frozen coefficients are rounded to seven decimal places.

At least three intervals and 55% of all intervals must lie within 15% of the median. Their median estimates period. Otherwise period is zero. Intervals of 1.82–2.18 periods produce midpoint suggestions only. No suggestion changes the count.

## Synthetic evidence

Training uses 100 sessions starting at seed 1000 and testing uses 100 starting at 700000, both stepping by 277. Each split contains 20 sessions per group. Training spans 8/16/32 kHz and periods 0.30–0.70 s. Testing spans 8/22.05/44.1/48 kHz and periods 0.24–0.83 s. Both use the same family of decaying impacts, random clicks, hum and noise. Double impacts add a rebound after 45–116 ms except on the quiet cycle. Skipped sessions omit a cycle completely. Silence is digital zero.

One-to-one chronological matching allows ±50 ms. Precision, recall and F1 pool events. Count MAE averages absolute count differences per clip including silence. Edits estimate insertions plus deletions per clip from unmatched events, without timing human review.

| Method | Precision | Recall | F1 | Count MAE | Edits |
|---|---:|---:|---:|---:|---:|
| Logistic | .9805 | .8373 | .9033 | 1.92 | 2.26 |
| Peak | .7774 | .9008 | .8346 | 2.38 | 4.50 |

| Group | Logistic F1 | Peak F1 | Logistic MAE | Peak MAE | Flags matching misses / flags |
|---|---:|---:|---:|---:|---:|
| Mixed | .9441 | .8394 | 1.70 | 3.50 | 24/24 |
| Heavy noise | .8101 | .8349 | 4.55 | 2.50 | 22/22 |
| Double | .9274 | .8453 | 1.70 | 2.90 | 24/24 |
| Skipped | .9244 | .8176 | 1.65 | 3.00 | 12/24 |
| Silence | undefined | undefined | 0 | 0 | 0/0 |

Of 1,260 strokes the classifier missed 205 and added 21 false positives. Reviewing 94 flags would surface 82 misses, leaving 123 unflagged. Heavy noise favored the peak counter. True pauses generated misleading flags. Rapid strokes can merge, changing speeds can defeat cadence estimation and another machine may have a different decay signature. No field reliability or human time savings have been measured.

## Matched demonstration

Seed 42 uses the same random draws for miss and rest. The eighth impact at 4.23848 s has gain 0.059 or zero. This demonstration gain was selected separately from training and evaluation as the largest missed gain on a 0–0.300 grid spaced by 0.001. The first 20 ms peak magnitude is 0.0772 versus 0.0480. Both produce 15 detections, 20 baseline peaks and a suggestion at 4.2225 s. Only miss contains a sixteenth stroke. Inspect the waveform before adding anything.
