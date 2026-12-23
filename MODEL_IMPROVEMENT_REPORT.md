# V2 experiments and error analysis

## What changed the results?

Changing the smoke training examples helped more on the original validation set than either of the two optimizer and backbone variants. All rows use the same 54 validation files and a 0.50 evidence cutoff. The final row used a different training draw. Smoke and flame both count as evidence. A smoke hit means evidence was detected on a smoke-labelled image.

| Run | Correct | Accuracy | Macro F1 | Evidence hits | Smoke hits |
|---|---:|---:|---:|---:|---:|
| [CNN](reports/cnn-dev/metrics.json) |25|46.3%|.440|7/36|0/18|
| [EfficientNet-B0](reports/efficient-dev/metrics.json) |34|63.0%|.629|16/36|0/18|
| [ResNet18 baseline](reports/resnet-dev/metrics.json) |37|68.5%|.685|19/36|1/18|
| [Frozen backbone](reports/resnet-frozen/metrics.json) |36|66.7%|.667|18/36|0/18|
| [Fine-tuned, focal loss](reports/resnet-tuned/metrics.json) |36|66.7%|.667|18/36|0/18|
| [Multi-source smoke](reports/resnet-diverse/categories.json) |41|75.9%|.757|23/36|5/18|

The always-positive rule scores 36/54. All six models rejected all 18 ordinary negatives. The baseline missed 17 smoke images and no flames. Mean scores were .377 on smoke, .835 on flame and .052 on negatives. At the interface cutoff of .70 it missed every validation smoke image. The initial 48 training smoke patches trace to one Tomahawk sequence. They offer little diversity. This is a plausible contributor alongside low resolution and the binary objective. Saliency cannot establish a cause.

## Protocol and artifacts

Windows CPU, two Torch threads, seed 42, four epochs, AdamW with cosine scheduling, early stopping and best validation loss. Development has 47 flame, 48 smoke and 48 negative training images, plus 18 per category in validation. Frozen used 128 px, batch 8, weighted cross-entropy and LR .002. Tuned used 128 px, batch 8, LR .00008, focal gamma 1 and balanced replacement sampling without double weighting. Multiple variables changed together. CUDA mixed precision was inactive.

The follow-up used the baseline 96 px, batch 12, LR .0003 and changed only the 48 training smoke images. Validation SHA sets matched. The [draw](reports/diverse-sources.json) contains 18 apparent filename families including numbered frames and flipped siblings. Source counts are uneven despite the original config's “source-balanced” description. It took 40.62 s to train. ECE fell from .203 to .150 and summed two-class Brier from .291 to .250 on reused validation. These values describe this draw only. This follow-up happened after opening the probes and was excluded from their evaluation. A new independent test is necessary.

## Threshold selection and transfer

For the first five runs, maximize the average of macro F1 and smoke recall over .20 to .80 in .02 steps. Break ties by fewer misses then proximity to .50. [Validation selection](reports/selection.json) chose resnet-dev at .22, with 53/54 correct. Model choice, temperature fitting and cutoff selection reuse validation. The resulting 98.1% is optimistic. The application remains at .70.

[Probe decisions](reports/probe-results.json) use the fixed .22 cutoff. No screened overlap was found by SHA, near hash or available group keys. Camera IDs and source histories remain incomplete.

| Probe | TN | FP | FN | TP | Interpretation |
|---|---:|---:|---:|---:|---|
| Additional GWFP blocks |11|13|0|24|35/48 correct, macro F1 .708|
| Pyro25, annotated smoke only |0|0|0|11|11/11 positive recall. No negative examples|

All 12 fog patches from one sequence and one other negative triggered. The 12 smoke patches also share a sequence. This is poor evidence for a general cutoff. Pyro25 had previously been examined in V1. It is an external positive check with unknown event overlap. One cloudy, wooded hillside and one fog input returned 79.0% and 79.6% at the .70 UI setting. Both requested review. No reliable stratified rates are available for cloud, mist, sun, sunset, dust, low light, industrial smoke, plume distance or density. Generated presets demonstrate sensitivity only.

Open [the local Grad-CAM gallery](artifacts/error-gallery/index.html) for 17 validation misses and 13 probe false alarms. Model Lab includes score distributions and adjustable error filters. For temporal results see [the recorded clip study](reports/RESEARCH.md). Only synthetic intervals have reference timing.

## Detector and next study

The [wiring run](reports/yolo-wiring.csv) trained YOLO11n from scratch for one CPU epoch at 160 px, batch 2, on six annotated Pyro25 images and validated on three. Precision, recall, smoke AP50 and mAP50–95 were zero. Fused validation inference was about 14 ms/image for this tiny batch of examples. [Inference](reports/yolo-smoke.json) returned zero boxes. This verifies plumbing only. The app has no deployable detector. Labels support smoke only. The full workflow validates existing YOLO partitions and refuses detected group conflicts. No new event-disjoint split was established.

Next, obtain independently verified camera and incident IDs, balance smoke scale and weather within training, include extended negatives, and reserve separate calibration and final unseen incidents. Pre-register acceptable false starts per hour and onset delay. Evaluate by incident across seeds before changing defaults.

## Reproduction

Use a fresh project copy with the [README](README.md) baseline runs, clip, GWFP and Pyro25 manifests prepared. Keep historical checkpoint folders intact. The strengthened source parser also groups numbered and flipped siblings on future preparations, so manifest hashes may differ. The gallery uses the frozen reports and checks prediction agreement.

~~~powershell
$py = '.\.runtime\Scripts\python.exe'
& $py -m ml.train ml/configs/frozen.json
& $py -m ml.train ml/configs/tuned.json
& $py -m ml.data.probes
& $py -m ml.audit_models
& $py -m ml.gallery
& $py -m ml.data.diverse
& $py -m ml.train ml/configs/diverse.json --manifest artifacts/diverse/manifest.csv
~~~
