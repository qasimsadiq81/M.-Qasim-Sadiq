# Optional Python Computer-Vision Service

This service is separate from the React/Express app. Gemini Vision remains the primary analysis engine and fallback. The Python service adds three specialist capabilities:

- **Depth Anything V2 Small**: relative monocular depth map only.
- **Grounding DINO**: text-prompted object detection and pixel bounding boxes.
- **SAM 2**: optional box-prompted segmentation; disabled by default.

## Run locally

```bash
cd spatial-service
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Models are downloaded from Hugging Face on first inference. CPU inference is supported but can be slow; NVIDIA GPU with a compatible PyTorch build is recommended for field-scale use. Set `ENABLE_SAM2=true` only after validating the installed Ultralytics SAM2 checkpoint and its licensing/weight terms.

## Connect Express

Set these variables in the Express server environment (not browser/client variables):

```env
SPATIAL_SERVICE_URL=http://127.0.0.1:8000
# Optional shared-secret header for a privately hosted service
SPATIAL_SERVICE_API_KEY=replace-with-a-long-random-secret
```

For remote deployments, use HTTPS and restrict access at the hosting/network layer. Do not expose this service publicly without authentication and rate limiting.

## API

- `GET /health`
- `POST /depth-estimation` with `{ "image_base64": "...", "mime_type": "image/jpeg" }`
- `POST /detect` with image plus `text_prompt`
- `POST /segment` with image plus pixel `boxes` (SAM2 must be enabled)

The depth endpoint deliberately returns `RELATIVE_MONOCULAR` data and `metric_depth_m: null`. It must never be used as an absolute cable burial-depth measurement. Underground depth requires a surveyed reference, known geometry, or physical measurement.
