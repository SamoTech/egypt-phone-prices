"""FastAPI application and API route registration."""
from __future__ import annotations

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .api import admin, devices, prices, trends
from .core.config import settings
from .tasks.scrape_tasks import run_full_scrape, run_price_refresh

app = FastAPI(title="Egypt Phone Prices API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Public data API. These paths intentionally match the frontend's BACKEND_URL proxy.
app.include_router(devices.router, prefix="/devices", tags=["devices"])
app.include_router(prices.router, prefix="/prices", tags=["prices"])
app.include_router(trends.router, prefix="/trends", tags=["trends"])
app.include_router(admin.router, tags=["admin"])


@app.get("/health")
async def health():
    return {"status": "ok"}


def _require_admin(authorization: str) -> None:
    expected = f"Bearer {settings.ADMIN_TOKEN}"
    if not settings.ADMIN_TOKEN or authorization != expected:
        raise HTTPException(status_code=403, detail="Invalid admin token")


@app.post("/admin/trigger-scrape")
@app.post("/api/admin/trigger-scrape", include_in_schema=False)
@app.get("/api/admin/trigger-scrape", include_in_schema=False)
async def trigger_scrape(full: bool = False, authorization: str = Header(default="")):
    """Queue a scrape after validating the configured admin token."""
    _require_admin(authorization)
    task = run_full_scrape.delay() if full else run_price_refresh.delay()
    return {"queued": True, "task_id": task.id, "type": "full" if full else "price"}


@app.post("/admin/trigger-seed")
@app.get("/api/admin/trigger-seed", include_in_schema=False)
async def trigger_seed(authorization: str = Header(default="")):
    """Queue a full metadata and price scrape after validating the admin token."""
    _require_admin(authorization)
    task = run_full_scrape.delay()
    return {"queued": True, "task_id": task.id}
