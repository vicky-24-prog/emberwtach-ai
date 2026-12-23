# Early visual evidence of wildfire under a small-sample protocol

## V2 follow-up

Read [the new study](../MODEL_IMPROVEMENT_REPORT.md) alongside this original report. The [selection record](selection.json) precedes the [probe decisions](probe-results.json). The later [multi-source run](resnet-diverse/categories.json) was evaluated on validation only. The [YOLO wiring exercise](yolo-wiring.csv) is separate from the video study. Its zero AP gives no support for using detection boxes.

## Question

How do three classifier families behave on the same limited GWFP sample, and what does temporal verification change on a short drone clip?

## Method

See [data audit](../DATASET_CARD.md). The 143 training samples contained 47 flame, 48 smoke and 48 negative images. Validation had 18 of each. We trained weighted binary cross-entropy classifiers with AdamW, cosine scheduling, seed 42, four CPU epochs, batch 12, 96-pixel inputs, train-only augmentation and best validation-loss selection. Initial learning rates were 0.002 for the scratch CNN and 0.0003 for pretrained models. The optimizer and learning rate differ, so the experiment cannot isolate architecture effects. The comparison used an Intel i3-1115G4 and two Torch threads. Timing includes disk decode and single-image classification. It is a single run under variable load, excludes model loading and Grad-CAM, and should not be used as a capacity guarantee.

## Observations

| Model and artifact | Correct | Macro F1 | Evidence recall | ROC AUC | PR AUC | ECE | Brier | ms/image | MB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [CNN](cnn-dev/metrics.json) |25/54|.440|7/36|.677|.818|.125|.505|17.58|0.098|
| [ResNet18](resnet-dev/metrics.json) |37/54|.685|19/36|.998|.999|.203|.291|25.98|44.76|
| [EfficientNet-B0](efficient-dev/metrics.json) |34/54|.629|16/36|.883|.946|.097|.489|25.26|16.24|

Argmax accuracy was 46.3%, 68.5% and 63.0% respectively. Predicting evidence every time would score 36/54. All three correctly rejected the same 18 negatives. ResNet18 ranked examples well but missed 17 positives at argmax. Ranking metrics integrate over thresholds, so strong ranking can coexist with poor recall at one decision boundary. The data do not establish low real-world false-alarm risk.

ECE groups top confidence into ten equal bins and sums absolute confidence–accuracy gaps weighted by bin frequency. Brier here sums squared probability errors across both classes per image. Inspect each JSON for per-class errors, subgroup support, coverage, reliability and curves. Calibration and reporting used the same validation data. Treat ECE as descriptive only.

## External and temporal probes

On 11 explicitly box-positive Pyro25 test images, evidence argmax recall was 10/11 for the CNN and 11/11 for each pretrained model. Negative performance, precision in an operational population and generalization to unseen fires cannot be established. Positive-only macro scores are unsuitable for comparison. Selection, camera overlap and tiny denominators limit interpretation.

On [one GWFP drone clip](video-source.json), [ResNet18 sampled scores](video-timing.json) crossed 0.70 immediately under raw and moving-average rules. The three-of-five rule started at 2.002 seconds. The moving average uses a partial initial window. The two-second difference is verification latency relative to the first sampled hit. No reference onset or independently reviewed negative duration was available, so event recall, onset delay and false alerts per hour are pending. No mAP is reported.

## Next experiment

Verify original scene IDs, hold out entire cameras, separate calibration from final testing and compare predefined thresholds on extended negative and incident footage. Include fog, low light and NIR strata only with verified labels. Repeat across seeds and bootstrap at the event level. A frequency branch inspired by [Hamdan et al.](https://arxiv.org/pdf/2606.10174) remains optional. A Walsh–Hadamard transform repeatedly takes pairwise sums and differences to describe coarse and alternating patterns. The paper's HTE-ResNet architecture was neither implemented nor claimed as original here.
