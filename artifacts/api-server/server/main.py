import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .routes import router
from .database import create_tables

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(title="Youth Connect API", version="1.0.0")
WEB_ROOT = Path(__file__).resolve().parents[2] / "web" / "dist" / "public"

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


def service_status():
    return {"status": "ok", "service": "youth-connect-api"}


@app.get("/api", include_in_schema=False)
@app.get("/healthz", include_in_schema=False)
async def root_health():
    return service_status()


@app.get("/", include_in_schema=False)
async def frontend_root():
    index = WEB_ROOT / "index.html"
    if not index.is_file():
        return service_status()
    return FileResponse(index)


@app.get("/{path:path}", include_in_schema=False)
async def frontend_fallback(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404)

    web_root = WEB_ROOT.resolve()
    index = web_root / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=404)

    requested_file = (web_root / path).resolve()
    if not requested_file.is_relative_to(web_root):
        raise HTTPException(status_code=404)
    if requested_file.is_file():
        return FileResponse(requested_file)
    if Path(path).suffix:
        raise HTTPException(status_code=404)
    return FileResponse(index)


@app.on_event("startup")
async def startup():
    create_tables()
    logger.info("Database tables verified.")
