# GPU training and weight import

The verified Windows machine has an Intel i3-1115G4, 7.65 GiB RAM and no CUDA device. Full GPU runs remain unverified. Use a fresh GPU workspace so development manifests and checkpoint names stay intact. The GWFP archive alone is about 59.6 GB. Check available storage, network limits and dataset terms before scaling up.

## Colab or Kaggle

1. In PowerShell run the following to build a source-only package.

~~~powershell
Set-Location C:\EmberWatch-AI
.\.runtime\Scripts\python.exe scripts/export_source.py
~~~

2. Open [Colab.ipynb](ml/notebooks/Colab.ipynb). Enable GPU and internet. Upload source.zip when prompted or attach it as a private Kaggle input. Add KAGGLE_API_TOKEN to notebook secrets only if required. Run the setup cells and verify CUDA before training.
3. Leave mode='sample' for a first pass. Inspect the split audit, quarantined items and image previews. Run training and evaluation, then download export.zip. For the larger classification partitions, restart in an empty environment with mode='full'. The runs are named gpu-sample and gpu-full. Preserve the manifest, evaluation and source revision with each experiment.
4. Optional smoke boxes require the final notebook section. Review [Pyro25](https://huggingface.co/datasets/pyronear/wildfires2025) and [Ultralytics terms](https://www.ultralytics.com/license). Start with FULL_DETECTOR=False. Set True only with sufficient storage and appropriate license rights. Inspect source-prefix conflicts, image integrity, missing labels, class IDs and bounding boxes. Stop on conflicts and review event IDs. Export again after successful detector evaluation. The tiny wiring run has no usable detector.

## Separate NVIDIA workstation

Use a fresh project copy and Python 3.11 with a CUDA 12.6 compatible driver. Run from the project root.

~~~powershell
python -m venv .runtime
$py = '.\.runtime\Scripts\python.exe'
& $py -m pip install torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cu126
& $py -m pip install -r backend/requirements.txt
& $py -c "import torch; assert torch.cuda.is_available(); print(torch.cuda.get_device_name(0))"
& $py -m ml.data.download full
& $py -m ml.data.prepare
Get-Content artifacts/data/stats.json
& $py -m ml.train ml/configs/full.json
& $py -m ml.evaluate resnet18 --split val
~~~

If memory runs out, reduce batch in a copied config with a fresh name. Use --resume only for your own matching interrupted run. For the optional detector, prepare complete YOLO images and labels under datasets/Pyro25 following the notebook, then run in a dedicated research environment with the classifier checkpoint available.

~~~powershell
& $py -m pip install -r ml/optional.txt
& $py -m ml.detector datasets/Pyro25 resnet18 --epochs 50 --batch 8
~~~

Review per-class support, precision, recall, AP and missed boxes before considering use. Pyro25 supplies smoke only. Retain separate calibration and final event test sets for future experiments.

## Import on Windows

Stop the API with Ctrl+C in its terminal. For your own trusted notebook archive, change gpu-sample below to gpu-full if applicable. Use the matching classifier folder and never overwrite an existing run.

~~~powershell
Set-Location C:\EmberWatch-AI
$name = 'gpu-sample'
$stage = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
Expand-Archive -LiteralPath "$HOME\Downloads\export.zip" -DestinationPath $stage
$run = Join-Path $stage "checkpoints\$name"
if (Test-Path "checkpoints\$name") { throw 'Run already exists' }
foreach ($file in 'config.json','model.safetensors','metrics.json') {
  if (!(Test-Path (Join-Path $run $file))) { throw "Missing $file" }
}
$py = '.\.runtime\Scripts\python.exe'
if (Get-ChildItem $run -Filter *.onnx) { & $py -m pip install onnxruntime }
& $py -c "from pathlib import Path; from ml.inference import Predictor; import sys; Predictor(Path(sys.argv[1]))" $run
if ($LASTEXITCODE) { throw 'Checkpoint did not load' }
Copy-Item -LiteralPath $run -Destination "checkpoints\$name" -Recurse
& $py -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
~~~

Refresh Settings, select the imported run and analyze a known image. Check the returned model version and label order. For workstation runs use the same folder layout under checkpoints/resnet18. A raw .pt training snapshot alone cannot be loaded by the app.
