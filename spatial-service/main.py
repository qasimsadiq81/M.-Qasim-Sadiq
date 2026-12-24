import base64
import io
import os
from functools import lru_cache
from typing import Optional

import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from PIL import Image
from transformers import (
    AutoImageProcessor,
    AutoModelForDepthEstimation,
    AutoProcessor,
    AutoModelForZeroShotObjectDetection,
)

app = FastAPI(title="Telecom Spatial CV Service", version="1.0.0")
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
DEPTH_MODEL_ID = os.getenv("DEPTH_MODEL_ID", "depth-anything/Depth-Anything-V2-Small-hf")
GROUNDING_MODEL_ID = os.getenv("GROUNDING_MODEL_ID", "IDEA-Research/grounding-dino-tiny")
SAM2_MODEL_PATH = os.getenv("SAM2_MODEL_PATH", "sam2.1_b.pt")
MAX_IMAGE_BYTES = int(os.getenv("MAX_IMAGE_BYTES", str(15 * 1024 * 1024)))


class ImageRequest(BaseModel):
    image_base64: str = Field(min_length=20)
    mime_type: str = "image/jpeg"


class DetectRequest(ImageRequest):
    text_prompt: str = "telecom equipment. router. optical transport chassis. fiber cable. connector. rack. manhole. trench."
    box_threshold: float = Field(default=0.35, ge=0.05, le=0.95)
    text_threshold: float = Field(default=0.25, ge=0.05, le=0.95)


class SegmentRequest(BaseModel):
    image_base64: str = Field(min_length=20)
    boxes: list[list[float]] = Field(min_length=1, description="Pixel xyxy boxes from /detect")


def decode_image(encoded: str) -> Image.Image:
    try:
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > MAX_IMAGE_BYTES:
            raise HTTPException(413, "Image exceeds configured size limit.")
        return Image.open(io.BytesIO(raw)).convert("RGB")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(400, "Invalid base64 image payload.") from exc


@lru_cache(maxsize=1)
def depth_model():
    processor = AutoImageProcessor.from_pretrained(DEPTH_MODEL_ID)
    model = AutoModelForDepthEstimation.from_pretrained(DEPTH_MODEL_ID).to(DEVICE).eval()
    return processor, model


@lru_cache(maxsize=1)
def grounding_model():
    processor = AutoProcessor.from_pretrained(GROUNDING_MODEL_ID)
    model = AutoModelForZeroShotObjectDetection.from_pretrained(GROUNDING_MODEL_ID).to(DEVICE).eval()
    return processor, model


_sam_model = None

def sam_model():
    global _sam_model
    if _sam_model is None:
        from ultralytics import SAM
        _sam_model = SAM(SAM2_MODEL_PATH)
    return _sam_model


@app.get("/health")
def health():
    return {
        "status": "ok",
        "device": DEVICE,
        "models": {
            "depth_anything_v2_small": {"configured": True, "model_id": DEPTH_MODEL_ID, "loaded": depth_model.cache_info().currsize > 0},
            "grounding_dino": {"configured": True, "model_id": GROUNDING_MODEL_ID, "loaded": grounding_model.cache_info().currsize > 0},
            "sam2": {"configured": bool(os.getenv("ENABLE_SAM2", "false").lower() == "true"), "model_path": SAM2_MODEL_PATH, "loaded": _sam_model is not None},
        },
        "measurement_note": "Depth Anything produces relative monocular depth, not surveyed metric cable depth."
    }


@app.post("/depth-estimation")
def depth_estimation(req: ImageRequest):
    image = decode_image(req.image_base64)
    try:
        processor, model = depth_model()
        inputs = processor(images=image, return_tensors="pt").to(DEVICE)
        with torch.inference_mode():
            outputs = model(**inputs)
            predicted = outputs.predicted_depth
            predicted = torch.nn.functional.interpolate(
                predicted.unsqueeze(1), size=(image.height, image.width),
                mode="bicubic", align_corners=False
            ).squeeze().squeeze().float().cpu()
        low, high = torch.quantile(predicted, torch.tensor([0.02, 0.98]))
        normalized = ((predicted - low) / (high - low).clamp(min=1e-6)).clamp(0, 1)
        # Downsample the returned relative map to keep payloads manageable.
        thumb = torch.nn.functional.interpolate(
            normalized[None, None], size=(128, 128), mode="bilinear", align_corners=False
        )[0, 0]
        return {
            "model": DEPTH_MODEL_ID,
            "device": DEVICE,
            "depth_type": "RELATIVE_MONOCULAR",
            "measurement_status": "ESTIMATED_RELATIVE_ONLY",
            "width": image.width,
            "height": image.height,
            "depth_map_128": thumb.tolist(),
            "near_far_convention": "Higher normalized values indicate relatively nearer regions; verify on a known scene.",
            "metric_depth_m": None,
            "caveat": "This model does not measure absolute distance or underground cable depth. Metric calibration requires scene geometry and a reference object in the same plane."
        }
    except Exception as exc:
        raise HTTPException(503, f"Depth Anything inference unavailable: {exc}") from exc


@app.post("/detect")
def detect(req: DetectRequest):
    image = decode_image(req.image_base64)
    try:
        processor, model = grounding_model()
        inputs = processor(images=image, text=req.text_prompt, return_tensors="pt").to(DEVICE)
        with torch.inference_mode():
            outputs = model(**inputs)
        result = processor.post_process_grounded_object_detection(
            outputs, inputs.input_ids,
            box_threshold=req.box_threshold, text_threshold=req.text_threshold,
            target_sizes=[(image.height, image.width)]
        )[0]
        detections = []
        for box, score, label in zip(result["boxes"], result["scores"], result["labels"]):
            detections.append({
                "label": str(label),
                "score": round(float(score), 4),
                "box_xyxy": [round(float(v), 2) for v in box.tolist()]
            })
        return {"model": GROUNDING_MODEL_ID, "detections": detections}
    except Exception as exc:
        raise HTTPException(503, f"Grounding DINO inference unavailable: {exc}") from exc


@app.post("/segment")
def segment(req: SegmentRequest):
    if os.getenv("ENABLE_SAM2", "false").lower() != "true":
        raise HTTPException(503, "SAM2 is disabled. Set ENABLE_SAM2=true and install the SAM2 weights.")
    image = decode_image(req.image_base64)
    try:
        model = sam_model()
        results = model.predict(image, bboxes=req.boxes, verbose=False)
        masks = []
        for result in results:
            if result.masks is not None:
                masks.extend(result.masks.data.cpu().numpy().astype("uint8").tolist())
        return {"model": SAM2_MODEL_PATH, "mask_count": len(masks), "masks": masks}
    except Exception as exc:
        raise HTTPException(503, f"SAM2 segmentation unavailable: {exc}") from exc
