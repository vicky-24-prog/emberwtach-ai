# Forest Intelligence V2 verification

## Results

Windows, i3-1115G4, Intel integrated graphics, 7.65 GiB RAM, CPU Torch 2.8.0, Python 3.11 and local Chrome. The V1 baseline passed eight Python tests. A local pre-upgrade backup passed ZIP integrity checking. The [original captures](docs/screens/before/) and [redesign](docs/screens/after/) are browser screenshots.

- **20 Python tests passed** in 27.85 s. One Starlette/AnyIO deprecation warning. Covered isolated SQLite writes, simulated unavailable database, review, formats and image limits, invalid codec and cancellation, WebSocket origin, video job output, missing weights, all six CPU checkpoints, saliency, calibration, group splits, duplicates, persistence, cooldown and synthetic NMS output.
- **Eight Playwright tests passed across two runs**. Seven ran together with media enabled in 1.6 minutes. The additional keyboard, navigation, preferences and download test passed separately in 21.3 seconds. Local logs are artifacts/qa-seven.log and frontend/qa-all.log. The first scenario sweep exposed an incorrect low-resolution image URL. After correction, all presets loaded. Screenshots wait for the terrain canvas and classifier comparison.
- TypeScript and Vite production build passed. Framer Motion client directive warnings and a large initial bundle remain. Main JS measured 855.02 kB (265.01 kB gzip), lazy research JS 178.71 kB (54.05 kB gzip). One final development navigation measured 704 ms. Browser caching and system load vary. No controlled speedup claim.
- All pages were checked at 1440×900 and 390×844. Command Center also ran at 1920×1080, 1280×720 and 820×1180. No uncaught page errors, console errors, failing HTTP responses or horizontal page overflow were observed during the final visual sweep. The offline test deliberately intercepts requests. See [contact sheet](docs/screens/overview.png).
- The API restarted successfully. Both original event IDs, ten added research QA records including two dismissed fog reviews, and all six classifier runs were present. An earlier replay record was relabelled sample stream. No physical webcam event was created.

## Page coverage

| Workspace | Status | Verified behavior |
|---|---|---|
| Command Center | Pass | Generated sample inference, viewing modes, scene buttons, menu, keyboard activation, missing weights and service failure |
| Live Detection | Pass | Synthetic browser stream, recorded drone replay over WebSocket, pause, resume and stop. Separate one-frame physical check |
| Image Intelligence | Pass | Pyro25 upload, original/detection/heat/overlay/comparison, slider, annotated image and JSON downloads, coordinate fields and patch toggle |
| Video Intelligence | Pass | Real clip upload, processing, replay advancing, stop, frame stepping, output switching, frame filtering and MP4 download |
| Wildfire Map | Pass for local views | Rotation, zoom, aerial illustration, relief and empty events. No verified geolocated incident or external tile test |
| Simulation Lab | Pass | All 14 preset selections, six sliders, inference and reset. One combined change produced a 1.11 percentage point score difference |
| Model Lab | Pass | Recorded runs, threshold, false positives and confusion cell inspection |
| Dataset Explorer | Pass | Pagination, collection and label filtering, preview and resized sample |
| Event History | Pass | ID search, inspect, human fog correction, dismissal, close, persisted after reload and API restart |
| Reports | Pass | Event CSV/JSON, experiment JSON, comparison CSV, filtered review, per-record CSV/JSON, pagination |
| Settings | Pass | Model, threshold, source, motion, verification modes, window, sampling, cooldown and persistence after reload |

## Workflow interpretation

The 14 requested workflows were exercised. Numbers 1–4 used a real Pyro25 smoke image, a stationary no-fire wooded hillside, a labelled fog patch and a GWFP drone MP4. Upload, analysis and requested file downloads worked. The hillside and fog both triggered above .70 and required review. These are model failure cases. Numbers 5–6 covered live transport and the separately approved local webcam check. One in-memory frame was processed on localhost within the 15-second limit. Tracks ended immediately. No camera images or recording were saved.

Numbers 7–10 checked changed predictions, model and cutoff controls, experiment artifacts and dataset filters. Numbers 11–14 checked human review, exports, API restart persistence, HTTP 503 for absent weights and browser recovery UI for unavailable services. The browser's missing model and offline cases used mocked empty responses and aborted health requests. The backend's missing model test used a real invalid checkpoint name.

Coverage is representative. Native print-to-PDF, actual screen sharing, every browser permission outcome, every control combination, long-duration streams, all codecs, concurrent load, animation frame rates and full accessibility compliance remain unverified. The physical camera test checks access and inference only. Generated presets have no benchmark labels.

## Reproduce

Use the local services and prepared fixtures. In an empty workspace, follow README first, then prepare the additional probe and hillside using ml.data.probes and ml.data.qualitative. The opt-in browser tests create local research events. The controls suite needs reviewed fog data and an experiment with Grad-CAM. Run it after the media tests.

~~~powershell
Set-Location C:\EmberWatch-AI
$env:MPLBACKEND = 'Agg'
.\.runtime\Scripts\python.exe -m pytest ml/tests -q
npm.cmd run build --prefix frontend
$env:MEDIA_TEST = '1'
npm.cmd test --prefix frontend -- camera.spec.ts media.spec.ts v2.spec.ts visual.spec.ts workspace.spec.ts
npm.cmd test --prefix frontend -- controls.spec.ts
Remove-Item Env:MEDIA_TEST
~~~

## Runtime limits and Docker

One V1 drone analysis measured 29.97 source FPS, .999 sampled FPS and 9.58 inference FPS. A V2 multi-source evaluation measured 58.8 ms/image under local CPU load. These workflows have different costs. GPU training, full detector scoring, real ONNX detector integration and long-duration false alarms per hour remain unverified. See [research results](MODEL_IMPROVEMENT_REPORT.md).

Docker Compose configuration parsed. Docker Desktop's Linux engine pipe was unavailable, so image builds, container health, network, persistent mounts and integration remain unverified. Review the local mounts and ports in docker-compose.yml. To test, stop the native development servers, enable Docker Desktop Linux containers, wait for docker info to return server details and run the following from the root.

~~~powershell
docker info
docker compose config --quiet
docker compose up --build --wait
docker compose ps
Invoke-RestMethod http://127.0.0.1:8000/api/health
Invoke-RestMethod http://localhost:5173/api/health
$env:MEDIA_TEST='1'
npm.cmd test --prefix frontend -- media.spec.ts v2.spec.ts
docker compose restart api
docker compose up --wait
Invoke-RestMethod http://localhost:5173/api/events
Remove-Item Env:MEDIA_TEST
docker compose down
~~~

Check that the fog correction survives the restart. Docker uses the same local artifacts directory. Keep this single-worker prototype on loopback.
