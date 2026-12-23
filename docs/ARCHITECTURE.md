# Runtime boundaries

## V2 runtime additions

~~~mermaid
flowchart LR
  Browser -->|HTTP and WebSocket| API[FastAPI]
  API --> Model[Cached CPU predictor]
  API --> Queue[Single video worker]
  Queue --> Model
  API --> Records[(SQLite and derived media)]
  API --> Artifacts[Manifests and experiment JSON]
  Browser -->|Optional geographic tiles| OSM[OpenStreetMap]
~~~

The React hash router keeps old links working. Research views load separately. Command Center requests ephemeral sample inference and reads the latest video timeline separately. Jobs expose progress and cancellation. Each live connection owns a temporal filter. Sample and file streams carry a source tag. The events API supports offset and limit. The current UI fetches summaries together for global search and paginates displayed rows locally. Detail, review and thumbnail requests use record IDs. SQLite errors return HTTP 503 and storage failures close affected streams. Browser preferences stay in local storage.

Keep one API worker and bind to loopback. Jobs and model cache are process-local. A restart retains SQLite records and saved media but loses in-flight jobs. The Compose web service waits for API health and forwards requests. Research data, checkpoints and reports are read-only mounts. The artifacts mount is writable.

```mermaid
sequenceDiagram
    participant User as Researcher
    participant UI as React
    participant API as FastAPI
    participant CPU as Single video worker
    participant DB as SQLite
    User->>UI: Select video and thresholds
    UI->>API: Multipart upload
    API->>API: Check signature, size, named snapshot
    API->>CPU: Queue private file ID
    API-->>UI: Job ID
    loop Until complete
        CPU->>CPU: Decode, sample, predict, verify, encode
        UI->>API: Request progress or cancel
        API-->>UI: State and latest sample
    end
    CPU->>DB: Persist result and model version
    CPU->>CPU: Remove original upload
    UI->>API: Request report and annotated video
    API-->>UI: JSON and MP4
    User->>UI: Review candidate
    UI->>API: Update review status
    API->>DB: Commit review
```

Image predictions return synchronously. Simulations use the same inference code and skip persistence. Live frames are processed sequentially and only event starts are recorded. Camera permissions remain in the browser. Tracking jobs in process is intentional for a single-machine prototype. A server restart loses pending jobs. Completed records survive in SQLite. Replace the queue and storage before scaling to multiple workers.

For experiment flow, see [the learning guide](../LEARNING_GUIDE.md).
