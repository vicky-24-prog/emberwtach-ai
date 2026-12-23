# How to explain EmberWatch AI

## V2 guided walkthrough

Read the earlier chapters below using Command Center for Overview, Image Intelligence for Image Analysis and Video Intelligence for Video Analysis.

1. Start at frontend/src/main.tsx. The URL hash selects a workspace. React stores model and threshold choices in browser storage. A clock component updates separately and the research bundle loads on demand.
2. Follow the example request in command.tsx into backend/app/main.py. FormData carries image bytes. Query fields carry validated options. Simulation requests bypass database writes. Ordinary analyses store summaries and derived previews. A version identifies the model used.
3. Look at ml/data/prepare.py. Decode images, map source labels, connect exact copies and near matches, then quarantine groups crossing splits. Resize and normalize inputs consistently with ml/models.py. Augmentation affects training only. A hundred adjacent frames may describe one incident.
4. A CNN learns local filters. ResNet adds a shortcut around a stack of filters, making deep networks easier to optimize. EfficientNet uses lightweight channel and spatial operations and scales depth, width and resolution together. Freezing updates only the head in the frozen experiment. Focal loss downweights easy cases. A sampler changes which examples appear often.
5. The classifier produces one image decision. YOLO predicts many candidate boxes and scores. Non-maximum suppression removes overlaps. Only trained, verified detector weights can support meaningful box claims. Grad-CAM averages gradients to weight feature maps and highlights influential regions. Test whether the highlight follows haze or the horizon.
6. Temperature scaling divides logits by a fitted positive number before softmax. It changes confidence while preserving class order. Entropy rises as probabilities spread out. The review rule considers entropy above .85 or a score within .10 of the cutoff. A confident model can still be wrong on fog.
7. The WebSocket keeps one connection open for repeated frames and predictions. Each stream has its own short history. A three-of-five vote needs three qualifying scores. Persistence requires consecutive qualifying windows. Cooldown blocks immediate restarts after an end. Try this in Python from the project root.

~~~python
from ml.temporal import Filter
f = Filter(threshold=.7, m=3, n=5, persistence=2, cooldown=5)
for t, score in enumerate([.8, .3, .9, .9, .8, .1, .1, .1]):
    print(t, f.update(t, score))
~~~

8. Train on training images, tune on validation, then freeze the decision before opening test labels. Read [the experiment report](MODEL_IMPROVEMENT_REPORT.md). Explain how one model can rank smoke above ordinary negatives while assigning most smoke scores below .50. Use Model Lab to test that explanation.

## Architecture

```mermaid
flowchart LR
    K[Kaggle v4 range reader] --> M[Decode and group]
    H[Pyro25 test probe] --> M
    M --> C[Manifest and audit]
    C --> T[PyTorch trainer]
    T --> W[Safetensors and JSON]
    W --> E[Evaluation reports]
    W --> A[FastAPI inference]
    E --> A
    B[React browser] <-->|REST and WebSocket| A
    A --> V[OpenCV sampler and FFmpeg]
    A --> D[(SQLite records)]
    V --> D
    V --> F[Annotated MP4]
    D --> A
```

Start with a single example. Follow its filename through the manifest, find the class index in config.json, trace its tensor through the classifier and compare the response with the stored record. This is the shortest route from a label to a user decision.

### Phase 1 • Audit

ml/data/download.py implements seek and read over HTTP ranges so Python's ZIP reader can inspect a 56 GB remote file without allocating it locally. A 206 response indicates partial content. The version is fixed in the URL. Use the README index command and sum reports/index.json by extension. Check DATASET_CARD.md before deciding which folders can train a classifier.

### Phase 2 • Build evidence of independence

ml/data/prepare.py reads still images or samples a video by rounded FPS divided by target Hz. All frames retain their source group. For each image it records a digest and a short hash of adjacent brightness comparisons. Group merging protects both direct and indirect matches. Try the group tests in ml/tests/test_core.py. Inspect artifacts/data/audit.csv for duplicate, conflict and quarantine flags. The label map is intentionally narrow. Sources.csv can supply verified labels and groups. ml/preview.py compares augmented training images with their originals. ml/data/external.py verifies pinned Pyro25 positives with explicit annotations.

### Phase 3 • Classification

ml/models.py defines the shared RGB transform, CNN and torchvision heads. An image tensor has shape channels × height × width. Convolutions reuse small filters everywhere. Batch normalization stabilizes activation scales. ReLU clips negative activations, max pooling reduces resolution and global average pooling converts spatial features to one number per channel. A linear layer produces logits. Softmax turns these into a distribution. Training uses logits directly for numerical stability.

ml/configs/dev.json is the short CNN run. transfer.json and efficient.json match its input size, batches and epochs. full.json raises resolution and training budget. In ml/train.py inverse-frequency weights give minority examples more influence. Focal gamma above zero adds a factor (1 − probability of the true class) raised to gamma. AdamW decouples weight decay from adaptive gradients. A cosine schedule gradually reduces step size. Unweighted validation loss controls early stopping. AMP uses a scaler on CUDA to mitigate gradient underflow. Inspect history.json and compare the best epoch with the final epoch. Training and validation losses have different weighting.

### Phase 4 • Inference and storage

backend/app/main.py defines application settings, request types, local SQLAlchemy records and routes. The model selector permits bounded alphanumeric names. Weights come only from the server's checkpoint tree. ml/inference.py normalizes and predicts from decoded pixels and includes a weight digest. Try /docs with an invalid file, then an ordinary JPEG. The response includes class probabilities, summed evidence and a review flag. The SQLite row preserves a UTC timestamp and model version. Changes to human review status never retrain the model.

### Phase 5 • Browser

frontend/src/main.tsx owns navigation, the local settings, overview and API refresh. api.ts holds shared types, error conversion and downloads. button.tsx uses the shadcn/ui composition pattern with Radix Slot and class-variance-authority. style.css provides the responsive theme and Tailwind integration. vite.config.ts routes /api and /ws to the local service. Open the dashboard at a narrow viewport and toggle the sidebar. Simulations never enter event counts.

### Phase 6 • Streams

frontend/src/analysis.tsx handles browser permissions, file drops, job polling, sampled playback and downloads. The browser waits for each WebSocket response before scheduling the next capture. Hz is an upper target. Stop releases tracks. A shared window can show a camera feed without accepting arbitrary network URLs on the server. backend/app/video.py runs one job at a time to bound CPU pressure, decodes with OpenCV and writes silent H.264 at the effective sampling rate to preserve elapsed time approximately. Source FPS, sampled FPS and inference throughput answer different questions. Click an event to seek. The browser may not decode all uploaded codecs before conversion.

### Phase 7 • Interpretation and temporal logic

ml/temporal.py keeps a rolling window. Single checks the latest score, mean considers magnitudes and votes counts hits. A rising edge starts an event. Falling below the condition closes it and starts cooldown. compare accepts scored time pairs and nonoverlapping reference intervals in seconds. Do not substitute clip-level labels for onset times. ml/compare.py copies measured JSON and can replay a specific local video with --video-id.

ml/evaluate.py fits a single positive temperature by minimizing validation negative log likelihood. Dividing logits by a positive number changes sharpness while preserving ranking within each example. Entropy is the average surprise under the model distribution, divided by log of class count. ml/distance.py compares normalized penultimate vectors to class centers. A distant vector is a reason to review, with no guarantee it represents a novel distribution. Inspect MODEL_CARD.md before discussing heatmaps or uncertainty.

ml/detector.py parses normalized class, center x/y and width/height. Build the YOLO YAML only after label validation. ONNX inference rescales corners to original pixels and non-maximum suppression removes lower scoring overlaps. Check the bounding-box unit test. Whole-image probabilities are separate from object scores.

### Phase 8 • Research workspace

frontend/src/research.tsx draws tables and Recharts curves from actual checkpoint artifacts. The first axis of the confusion matrix is truth. The explorer switches between primary and external manifests, with source, split, class, resolution and modality filters. The simulation uses locally generated tiles and the same inference endpoint with persistence disabled. The Leaflet map ignores missing coordinates. Reports exports stored JSON and videos. Try an explicit location only if verified.

### Phase 9 • Evaluation

ml/evaluate.py separates validation and external results. Check macro F1 when classes differ in frequency. ROC compares true-positive and false-positive rates. Precision–recall measures how many hits are relevant as sensitivity changes. This project integrates the PR curve with trapezoids. Review rate in coverage tables uses maximum class probability and differs from the UI entropy heuristic. ml/verify_metrics.py can recompute aggregate metrics using TorchMetrics from the confusion counts. The external probe has only positives. Compare recall only. Read reports/RESEARCH.md for what the measurements support.

### Phase 10 • Reproduce and deploy

scripts/export_source.py makes a small allowlisted ZIP for ml/notebooks/Colab.ipynb. Backend requirements and the Windows package snapshot support repeat installs. frontend/package-lock.json pins JS packages. The two Dockerfiles build the API and static UI. frontend/nginx.conf proxies the API and upgrades WebSockets. docker-compose.yml keeps files local. The GitHub workflow runs tests and builds from a fresh checkout. frontend/tests contains dashboard, streaming and optional real-media checks. Run the README verification commands. Check IMPLEMENTATION_PROGRESS.md for test scope and remaining limits.
