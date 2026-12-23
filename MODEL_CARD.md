# EmberWatch experimental classifiers

## V2 status

The three original runs below remain available alongside resnet-frozen, resnet-tuned and resnet-diverse. See [full protocols and metrics](MODEL_IMPROVEMENT_REPORT.md). The last run detects 5/18 validation smoke images at .50. The default resnet-dev misses all 18 at .70. Fog can score highly. The app displays uncertainty and review flags. Neither a low score nor a high score establishes scene safety. Use only for local research.

The optional smoke-only detector completed a CPU wiring test with zero validation AP. No detector is active. Approximate patch highlights and Grad-CAM have no box accuracy claim. Existing V1 status statements below refer to the original experiments.

Use only for studying visual evidence in still imagery. A positive can represent smoke or flame. Neither a negative nor a low score establishes safety. Human review is required. Do not dispatch responders, automate alerts or infer location from these scores.

Three local safetensors snapshots were fitted on 143 retained GWFP training images at 96×96 and evaluated on the same 54 validation images. The small CNN starts from random weights. ResNet18 and EfficientNet-B0 use torchvision ImageNet initialization. See [measured results](reports/RESEARCH.md). ResNet18 is the initial UI choice when installed. All are development models. A separate full configuration uses 224×224. ViT requires 224 and substantially more memory.

BGR inputs become RGB, are resized and normalized with ImageNet channel statistics. The order of logits is saved with every snapshot. In binary mode the second probability is evidence. In multiclass mode evidence sums flame, smoke, ember and generic fire when available. The default candidate threshold is 0.70. The experimental review rule uses normalized entropy above 0.85 or scores within 0.10 of threshold. Optional cosine distance beyond the 99th training percentile is another review signal. None of these cutoffs was optimized for deployment.

Temperature is selected by minimum validation log loss. Reusing validation for early stopping, calibration and reporting biases estimates. Reported class decisions use argmax. The deployment threshold differs and can miss additional fires. No independent calibration set or operational false-alarm estimate exists. Small plumes may disappear with resizing. Camera, weather, night, fog and spectral shifts can change errors drastically.

Grad-CAM differentiates the winning logit with respect to convolutional feature maps, spatially averages gradients, weights maps, keeps positive activation and rescales for display. Color intensity is relative within the image. It may highlight backgrounds. Optional patch scores classify nine windows. Only separately trained detectors emit learned object boxes. No detector weights are bundled. The [Ultralytics license](https://www.ultralytics.com/license) offers AGPL-3.0 or enterprise terms. Review obligations for the entire application before redistribution or commercial use. GWFP has separate noncommercial terms.

The server accepts local named installations only. Configure a trusted checkpoint directory and restart after replacement. Keep optimizer resume files private. Check imported provenance, hashes, label order and preprocessing before installing any snapshot.
