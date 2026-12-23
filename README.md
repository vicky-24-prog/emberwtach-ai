# EmberWatch AI · Forest Intelligence V2

A local wildfire vision research workspace for comparing classifiers and reviewing image, video and live-stream evidence. Research use only. It cannot confirm a wildfire or establish safety.

![Running dashboard](docs/screens/after/Command%20Center-1440.png)

**Start at [localhost](http://localhost:5173)** with the services below running. Use Command Center to inspect a generated scene, then Simulation Lab to change the pixels. Compare resnet-dev and resnet-diverse at 0.50 in Model Lab, inspect fog errors, then review the real drone clip in Video Intelligence. The default cutoff remains 0.70. All six classifiers are experimental. There is no deployed box detector.

[Changes](CHANGELOG.md) · [Before and after](docs/screens/) · [Design](UI_DESIGN_SYSTEM.md) · [Test results](TEST_REPORT.md) · [Training findings](MODEL_IMPROVEMENT_REPORT.md) · [GPU and weight import](GPU_TRAINING_GUIDE.md)

Local backup in artifacts/before-v2/project.zip includes private application state. Keep it local. The archive and generated data are excluded from Git. The current event list includes ten research QA records in addition to two existing analyses. The physical camera check did not create an event. For a clean test database set EMBER_STORE to a new directory before starting a separate API instance.

[Research findings](reports/RESEARCH.md) • [Dataset card](DATASET_CARD.md) • [Model card](MODEL_CARD.md) • [Learning guide](LEARNING_GUIDE.md) • [Status](IMPLEMENTATION_PROGRESS.md) • [Interview guide](INTERVIEW_PREPARATION.md) • [Mobile](docs/mobile.png) • [Simulation](docs/simulation.png)

## Run locally

Use PowerShell at the project root. The verified machine uses Python 3.11.4 and Node 22.18.0. The current workspace already contains .runtime, frontend dependencies, six trained development snapshots and the sample manifest. A fresh clone needs the data and training steps or an imported checkpoint. No model downloads occur at inference.

```powershell
python -m venv .runtime
.\.runtime\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.runtime\Scripts\python.exe -m pip check
npm.cmd ci --prefix frontend
```

For the exact Windows Python package set use backend/windows-lock.txt in place of backend/requirements.txt. The older .venv directory used during setup inherits machine packages and is unnecessary. Keep commands below in separate terminals for the two servers.

```powershell
.\.runtime\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

```powershell
npm.cmd run dev --prefix frontend
```

Open [the workspace](http://localhost:5173) and [API docs](http://127.0.0.1:8000/docs). Choose Simulation Lab and run a synthetic scene. Select Model Lab to inspect saved experiments. Try an ordinary photo in Image Intelligence. For recorded video use Video Intelligence with datasets/clip.mp4 after the clip command below. Reports exports the actual records. Manually entered coordinates can appear on the map for candidate records. Map tiles require internet and reveal the viewed area to the tile provider.

## Prepare data

The [GWFP v4 source](https://www.kaggle.com/datasets/emadeldeenhamdan/wildfire) allowed anonymous partial reads here. If Kaggle requires authentication, sign in, accept dataset terms, create a token in [Kaggle settings](https://www.kaggle.com/settings) and set it only for this shell. Legacy KAGGLE_USERNAME and KAGGLE_KEY are also supported. No .env file is loaded automatically.

```powershell
$env:KAGGLE_API_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Kaggle token' -AsSecureString)).Password
```

Run the following in one PowerShell window. Sample mode reads 198 images. Clip mode gets one 295,143-byte MP4. Neither needs the complete archive. Full mode below selects only documented classification folders. Allow extra free space for decoding, model caches and training. Never put raw folders under the official training root.

```powershell
$py = '.\.runtime\Scripts\python.exe'
$env:NO_ALBUMENTATIONS_UPDATE='1'
$env:MPLBACKEND='Agg'
& $py -m ml.data.download index
& $py -m ml.data.download sample
& $py -m ml.data.download clip
Remove-Item Env:KAGGLE_API_TOKEN -ErrorAction SilentlyContinue
& $py -m ml.data.prepare
& $py -m ml.preview
```

Review artifacts/data/audit.csv, manifest.csv, stats.json, distribution.png and preview.png. The original partitions are preserved. Class counts and selection limits matter more than the ZIP entry count. See [audit notes](DATASET_CARD.md).

## Fit, compare and export

Use fresh run names. The trainer refuses to replace an existing directory. To repeat experiments in this workspace copy a JSON config and change its name. For interrupted runs append --resume with the original config and unchanged manifest. Resume accepts only locally generated state via restricted weights-only loading.

```powershell
& $py -m ml.train ml/configs/dev.json
& $py -m ml.train ml/configs/transfer.json
& $py -m ml.train ml/configs/efficient.json
& $py -m ml.evaluate resnet-dev --split val
& $py -m ml.distance cnn-dev
& $py -m ml.data.external
& $py -m ml.evaluate resnet-dev --manifest artifacts/pyro/manifest.csv --split test --external
& $py -m ml.compare
```

For multiclass set binary to false and use a distinct name. Classes come from the training manifest. Optional architecture vit_b_16 needs size 224. The full configuration uses ResNet18, AdamW, validation early stopping and automatic mixed precision on CUDA. The first pretrained run requires outbound access to the torchvision weight host.

## GPU and import

The easiest route from this CPU machine is Colab. Run the following and open [the GPU notebook](ml/notebooks/Colab.ipynb) in Colab. Select a GPU runtime, upload source.zip when prompted and change mode to full after reviewing storage. The notebook exports export.zip. Import only your own trusted export into a workspace without an existing run of the same name. Restart the server to refresh cached models.

```powershell
& $py scripts/export_source.py
Expand-Archive -LiteralPath "$HOME\Downloads\export.zip" -DestinationPath .
```

For a separate CUDA machine use a fresh project with a compatible NVIDIA driver. These commands install the CUDA 12.6 wheel pair, check availability and train. Use a separate checkout for full data to preserve the development manifest.

```powershell
python -m venv .runtime
$py = '.\.runtime\Scripts\python.exe'
& $py -m pip install torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cu126
& $py -m pip install -r backend/requirements.txt
& $py -c "import torch; assert torch.cuda.is_available(); print(torch.cuda.get_device_name(0))"
& $py -m ml.data.download full
& $py -m ml.data.prepare
& $py -m ml.train ml/configs/full.json
& $py -m ml.evaluate resnet18 --split val
```

## Optional research dependencies

Use a separate research environment for ml/optional.txt. The detector needs complete verified Pyro25 train, val and test directories under datasets/Pyro25 with images and labels in corresponding YOLO partitions. The small external probe is insufficient. Review the [license discussion](MODEL_CARD.md) and storage quota first. The implementation expects class 0 smoke only and refuses other IDs or absent label files. Explicit empty labels must mean verified negatives. The detector script validates coordinates and writes YAML for already converted YOLO files. It trains from a lightweight architecture and exports ONNX and test metrics into the chosen classifier folder. Install onnxruntime in the inference environment before adding that export.

```powershell
& $py -m pip install -r ml/optional.txt
& $py -m ml.verify_metrics resnet-dev
$env:MLFLOW_TRACKING_URI='sqlite:///artifacts/mlflow.db'
& $py -m ml.detector datasets/Pyro25 resnet-dev --epochs 50 --batch 8
```

MLflow logging applies to subsequent classifier runs. No MLflow server is required for normal use. Avoid remote tracking URLs for local research data.

## Tests and deployment

Start both servers first for browser tests. The default channel is installed Chrome. Alternatively run npx playwright install chromium inside frontend and set CHROME_CHANNEL to chromium. The additional media test requires cnn-dev, resnet-dev, clip and external downloads. It creates real local analysis records. Unit tests use temporary SQLite databases.

```powershell
.\.runtime\Scripts\python.exe -m pytest ml/tests -q
npm.cmd run build --prefix frontend
npm.cmd test --prefix frontend
$env:MEDIA_TEST='1'
npm.cmd test --prefix frontend -- media.spec.ts
Remove-Item Env:MEDIA_TEST
docker compose config --quiet
```

For local containers, stop the development servers to free ports, start Docker Desktop with Linux containers and run the following.

```powershell
docker compose up --build
docker compose down
```

Compose mounts data and checkpoints read-only and writes to artifacts. Use one API worker. The API has no login or tenant isolation. Bind only to localhost. Before multi-user deployment add authentication, HTTPS/WSS, rate and request limits at the proxy, media isolation, retention rules and persistent job infrastructure. Original video uploads are deleted after processing. SQLite stores prediction data, visual outputs and any coordinates entered. Annotated videos remain under artifacts/local. Never commit that directory. See .env.example for shell settings and [CI](.github/workflows/ci.yml) for fresh-checkout verification.
