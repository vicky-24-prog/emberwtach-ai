# Implementation log

## V2 handoff

[Changes](CHANGELOG.md), [test matrix](TEST_REPORT.md), [experiments](MODEL_IMPROVEMENT_REPORT.md) and [GPU guide](GPU_TRAINING_GUIDE.md) supersede earlier status notes. All eleven pages have browser coverage. The next research priorities are independent event labels, extended negative videos and full GPU detector evaluation. Docker runtime validation remains blocked by the unavailable Linux engine. Earlier milestones below are retained as history.

| Phase | Implemented and checked | Remaining scope |
|---|---|---|
| 1 | Inspected empty Windows workspace, Intel i3-1115G4, 7.65 GiB RAM, 44.5 GiB initially free, Intel UHD graphics, driver-reported 128 MiB adapter memory, no CUDA. Indexed the v4 ZIP. | Shared integrated GPU memory is not dedicated training VRAM. |
| 2 | Decoded 198 official images, removed one duplicate, checked groups and produced training preview, distribution plot and CSV files. | Full corpus corruption and event overlap audit. |
| 3 | Trained a small CNN and ResNet18 on CPU. Evaluated 54 validation cases. | Full training, multiclass evaluation and independent calibration. |
| 4 | Verified image prediction, model versioning, invalid inputs, origin checks, records and review updates. | Authentication, retention and multi-user hardening. |
| 5 | Built all 11 pages, inspected actual desktop and mobile screenshots and corrected a Model Lab overflow. | Formal accessibility review and further JS bundle splitting. |
| 6 | Checked real MP4 processing, H.264 output, replay and stop in Chrome. Browser-generated canvas stream passed WebSocket inference. | Chrome's fake capture device disconnected. Physical cameras, persistent reconnect stress and remote streams remain unverified. No direct RTSP ingestion. |
| 7 | Checked Grad-CAM, temperature fitting, entropy, temporal rules and Pyro25 box parsing. Fitted optional CNN feature centers. | YOLO code and ONNX integration have no trained detector here. No mAP, flame boxes or validated novelty threshold. |
| 8 | Connected model comparisons, filters, real synthetic-scene inference, exports, map and settings. | No verified GPS examples, geographic validation or fire spread model. |
| 9 | Trained EfficientNet-B0 and checked all three snapshots on a small external positive-only probe. Cross-checked ResNet18 metrics with TorchMetrics. | ViT, HTE-ResNet, full external study, true event onset and negative-hours experiments. |
| 10 | Verified isolated install, eight pytest checks, Playwright workspace, camera and error flows, separate opt-in real media flow, Vite production build and Compose syntax. | Colab, GitHub-hosted CI, MLflow logging and Docker runtime unexecuted. Docker Desktop Linux engine unavailable. |

The verified .runtime environment was installed separately after Windows locked a loaded package in the initial .venv. The model runs used the initial environment with CPU Torch 2.8.0 and torchvision 0.23.0. Server and final tests use .runtime. Pytest raised a Starlette/AnyIO deprecation warning. Vite reported ignored client directives and a large JavaScript bundle. The full raw dataset and model weights are deliberately excluded from version control.

See [reproduction commands](README.md), [phase walkthrough](LEARNING_GUIDE.md), [architecture](docs/ARCHITECTURE.md) and [measured results](reports/RESEARCH.md).
