# EmberWatch interview preparation

## V2 interview questions

**What improved smoke recall?** At the same .50 cutoff the original ResNet detected 1/18 smoke images. Changing the smoke training draw increased that to 5/18 on identical validation images. The denominator is small and related frames limit confidence.

**Why keep the app threshold unchanged?** A lower validation-selected cutoff caught all 24 probe positives and also flagged every fog patch. Independent incident-level evaluation must precede any recommendation.

**How would you demonstrate engineering reliability?** Show the review dialog, save a human correction, reload, retrieve the event and export the report. Demonstrate the synthetic WebSocket transport, then explain why it cannot measure camera accuracy.

**Did you train YOLO?** One CPU epoch on six labelled images exercised training, validation and inference. Validation AP was zero. The classifier remains the active model.

**Verified résumé bullets**

- Upgraded an eleven-page React and FastAPI research workspace with WebSocket inference, video review, Grad-CAM and SQLite-backed corrections.
- Compared six classifier runs on 54 common validation images and improved ResNet18 macro F1 from .685 to .757 in a multi-source development trial.
- Built Python and Playwright checks for model loading, media processing, review persistence, invalid inputs and responsive layouts.

## A short introduction

I built a local workflow for comparing visual evidence classifiers and reviewing predictions over time. I inspected a versioned archive remotely because it exceeded local storage, preserved its official split and trained three small experiments. The most useful finding was a mismatch between good ranking and weak positive recall. I would want independent event-level testing before considering any safety application.

## Questions to practice

1. **What is the prediction target?** The binary target is visual fire-related evidence. A flame or smoke label maps to evidence. Clear scenes are negative. The system cannot establish the cause of smoke or whether an emergency exists.
2. **Why count files independently?** A dataset description may cover a different release or count unique scenes. The ZIP contains repeated processed imagery and masks. Its file count alone overstates independent evidence.
3. **How did you inspect an archive larger than free space?** HTTP byte ranges supplied the ZIP directory and requested members. The reader checks for partial responses before consuming content.
4. **What is leakage in video classification?** If adjacent frames from one fire appear on opposite sides of a split, a model may recognize the background. Grouping at source level reduces that risk.
5. **How are near duplicates detected?** A small grayscale image encodes neighboring intensity comparisons into 64 bits. A small Hamming distance suggests similar structure. False matches and missed crops require review.
6. **Why preserve the official partition?** It supports comparisons with other work and reportedly groups patches by original source. The local checks add evidence without establishing complete source independence.
7. **Why track NIR separately?** Infrared describes how a scene was measured. Both positive and negative examples can be infrared. Treating all NIR as positive creates a shortcut.
8. **What does a convolution learn?** A filter slides over neighboring pixels with shared weights. Training adapts those weights to recognize recurring local patterns useful to classification.
9. **Why use activation functions?** Consecutive linear operations collapse into one linear operation. ReLU introduces nonlinearity so features can describe richer boundaries.
10. **What is lost by pooling?** Spatial detail. Pooling reduces memory and sensitivity to small shifts but can discard a tiny distant plume.
11. **What does a residual connection do?** It adds an input shortcut to a learned transformation. This lets a block learn a correction and creates a direct gradient path.
12. **Why try EfficientNet-B0?** It offers a compact pretrained alternative with depthwise operations. Its actual speed depends on hardware and operator implementations.
13. **When would ViT be useful?** Attention can relate distant regions, but a small dataset and limited memory favor pretrained convolutional baselines first.
14. **Why use cross-entropy?** It penalizes assigning low probability to the correct label. Computing it from logits avoids unstable manual exponentials and logarithms.
15. **What is focal loss?** A confidence-dependent multiplier reduces contributions from easy cases. It can also amplify persistent annotation errors.
16. **Why AdamW?** It adapts update sizes per parameter while decoupling weight decay from the gradient adaptation. The decay discourages unnecessarily large weights.
17. **How does early stopping work?** Save weights when validation loss improves and stop after a specified sequence of failures to improve. Keep the last optimizer state separately for continuation.
18. **What does mixed precision change?** Eligible GPU operations run at lower precision while sensitive operations retain precision. Scaling gradients reduces underflow.
19. **What is the difference between precision and recall?** Precision asks how many predicted positives were correct. Recall asks how many actual positives were recovered. A conservative threshold can increase precision while missing fires.
20. **Why report macro F1?** It weights each class equally after computing its harmonic mean of precision and recall. A large class cannot dominate by support alone.
21. **How can ROC AUC be high when recall is poor?** A model may rank most positives above negatives but put many positive scores below the selected cutoff. ResNet18 missed 17 of 36 positives here.
22. **Why report a majority baseline?** Always guessing evidence scores 36/54 on this sample. The best classifier scored 37/54, so accuracy alone makes a weak case.
23. **What does temperature scaling do?** Divide logits by a fitted positive value before softmax. Larger temperatures flatten confidence. The winning class stays the same.
24. **Why can calibrated scores fail?** Calibration uses a particular distribution. A new camera or season can invalidate it. A high softmax probability alone gives no protection against distribution shift.
25. **What does the Brier score measure?** Squared distance between predicted probabilities and a one-hot outcome. This implementation sums across classes before averaging across examples.
26. **How does Grad-CAM work?** Average the class-score gradients over each spatial feature map, combine maps using those weights and keep positive contributions. The result can expose reliance on the sky or horizon.
27. **How is patch localization different from detection?** Patch scores describe predefined windows. A supervised detector learns object extents from annotated coordinates. Heatmaps and patch scores cannot serve as ground-truth boxes.
28. **What are IoU and NMS?** Intersection over union divides overlap by union area. Non-maximum suppression removes redundant, lower-scoring boxes that overlap a stronger one.
29. **What does mAP50–95 summarize?** Average precision over classes and multiple matching thresholds from 0.50 to 0.95 IoU. A tighter box matters more at high thresholds.
30. **Why use three of five?** It tolerates isolated misses and rejects one-off spikes. It takes at least three samples to fire and can suppress brief events.
31. **How do you measure time to detection?** Use verified event onset and the first eligible alert timestamp. An upload time or a video's first frame is not automatically an onset.
32. **What controls duplicate alerts?** State changes open and close an event. A cooldown blocks immediate re-entry. It also risks suppressing a nearby second event.
33. **Why use WebSockets?** A persistent channel supports sequential binary frame requests and responses. Waiting for each prediction bounds queued frames and permits reconnect handling.
34. **What does the video throughput measure?** Model-path frames per second uses accumulated prediction time. Playback FPS comes from the source and sample rate depends on stride. End-to-end processing includes decode and encode.
35. **Why SQLite?** It provides transactions, persistence and simple local setup for one worker. Multiple analysts would need stronger concurrency, authentication and job management.
36. **How are checkpoints protected?** The service loads named local safetensors files and exposes no model upload endpoint. Optimizer state stays in the trusted offline training workflow.
37. **What did the external evaluation establish?** The small labeled smoke probe establishes positive-example behavior on those files. It cannot measure false positives, population accuracy or guaranteed camera independence.
38. **What would you change next?** Verify event IDs, gather long negative footage, hold out sites and time periods, separate calibration and test partitions, then compare event recall and false alarms per camera hour.

## Resume bullets

- Built a local PyTorch, FastAPI and React research platform with image inference, asynchronous MP4 analysis, WebSocket streaming, review records and Grad-CAM.
- Audited 157,833 image-format entries and 383 videos via ZIP range reads, then prepared a deduplicated 197-image development sample from GWFP v4.
- Compared a custom CNN, ResNet18 and EfficientNet-B0 on 54 validation images, documenting threshold sensitivity and a 19/36 positive recall count for ResNet18 at argmax.
- Tested browser image upload, annotated drone-video replay and synthetic-stream inference with Playwright, alongside eight Python tests.
