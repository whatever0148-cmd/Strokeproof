# Strokeproof

Two nine second recordings. Both give you twenty peaks, fifteen model detections and a gap near 4.22 seconds. One has a sixteenth stroke. The other has a pause.

Strokeproof is a local review tool for people checking the output of repetitive machines from audio. It proposes timestamps. A reviewer decides what to count. Never use it to operate machinery, certify output or make a safety decision.

## Try the pair

1. Download the source and open index.html in a recent desktop browser. No installation, account or microphone needed.
2. Start with Quiet stroke. Inspect the orange gap and the detail view. The weak burst just after the cursor is the missed impact. Add it, then check the reviewed total against the generator.
3. Export before changing clips. Try True pause. The timing is identical. Keep the gap empty. Undo to test the alternative.
4. Try Noisy signal and Silence. For your own data, use Open WAV with a short permitted PCM recording. The app neither uploads nor plays it. The comparison labels exist only for the built in examples.

## Check the evidence

With Node 24 in this folder, run these commands separately.

    node benchmark.cjs
    node pair.cjs
    node transfer.cjs

The first command retrains the classifier and reproduces the table in [the model notes](MODEL.md). The second checks the paired gap and silence. The third uses a different signal generator to test four sample rates with two attack lengths. Each condition uses ten synthetic clips with jitter and a deliberate rest. Compare errors before correcting anything.

Across 100 held out synthetic sessions, mean absolute count error fell from 2.38 to 1.92. Under heavy noise the model lost to peak counting, 4.55 versus 2.50. The timing check found only 82 of 205 misses, so clearing all flags does not certify a count. No factory recording or operator study was used.

## Design

The analysis in engine.js separates transient detection from learned classification and timing review. app.js reads PCM, draws the evidence, handles edits and exports the audit. All processing is per clip on the user's machine. Longer jobs would require chunking with overlap and stable timing across boundaries. Validate with independent machine counters and new machines before relying on this beyond a prototype.

## Credits

Solo project by Muhammad Ahmed for Machine Age. AI coding assistants helped develop the implementation, tests, documentation and demonstration. All signals are generated here. No third party recordings or pretrained weights.

The [DCASE 2025 Task 2 results](https://dcase.community/challenge2025/task-first-shot-unsupervised-anomalous-sound-detection-for-machine-condition-monitoring-results) inspired the focus on acoustic features, disagreement and unfamiliar operating conditions. Wang MYPS, Saengthong SCITOK and Yang NBU ranked first through third by submission. Their task was anomaly detection. Our experiment evaluates event timing and count correction.

## Walkthrough

[Download the captioned walkthrough](walkthrough.mp4). It shows real browser captures of the running prototype with generated test cases. Presentation time is edited. There is no recorded factory audio. If a browser blocks the CSV download, copy the CSV text shown after export.

The detail readout compares the largest absolute sample within 40 ms of the cursor to the peak just outside it. This is an inspection aid. The model does not use this readout as a decision rule. On the paired examples, amplitude alone would be a poor basis for a general rule because we intentionally chose a weak event the model misses.
