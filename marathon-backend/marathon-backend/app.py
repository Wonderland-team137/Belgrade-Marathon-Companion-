import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import overpass_service
from config import settings
from overpass_service import OverpassUnavailableError
from schemas import (
    Category,
    Coordinates,
    ErrorResponse,
    HealthResponse,
    PlacesResponse,
)

CATEGORY_LABELS = {
    "cafe": "cafés",
    "restaurant": "restaurants",
    "toilet": "toilets",
    "trash": "trash bins",
}

app = FastAPI(title="Marathon Assistant API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET"],
    allow_headers=["Content-Type"],
)


class RateLimiter:
    """In-memory sliding window limiter keyed by client IP."""

    def __init__(self, limit: int, window_s: int = 60):
        self.limit = limit
        self.window_s = window_s
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        hits = self._hits[key]
        while hits and now - hits[0] > self.window_s:
            hits.popleft()
        if len(hits) >= self.limit:
            raise HTTPException(status_code=429, detail="Too many requests. Please slow down.")
        hits.append(now)


rate_limiter = RateLimiter(settings.rate_limit_per_minute)


def enforce_rate_limit(request: Request) -> None:
    rate_limiter.check(request.client.host if request.client else "unknown")


@app.exception_handler(OverpassUnavailableError)
async def overpass_error_handler(request: Request, exc: OverpassUnavailableError):
    return JSONResponse(
        status_code=503,
        content=ErrorResponse(
            error="Map data service is temporarily unavailable.",
            detail=str(exc),
        ).model_dump(),
    )


@app.exception_handler(HTTPException)
async def http_error_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content=ErrorResponse(error=str(exc.detail)).model_dump(),
    )


@app.get("/api/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok", data_source=settings.data_source)


@app.get("/api/places", response_model=PlacesResponse)
async def get_places(
    request: Request,
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    category: Category = Query(...),
) -> PlacesResponse:
    enforce_rate_limit(request)
    result = await overpass_service.find_places(latitude, longitude, category)

    message = None
    if not result.places:
        message = f"No {CATEGORY_LABELS[category]} found within {result.radius_m // 1000} km."

    return PlacesResponse(
        category=category,
        center=Coordinates(latitude=latitude, longitude=longitude),
        search_radius_m=result.radius_m,
        count=len(result.places),
        places=result.places,
        message=message,
        data_source=settings.data_source,
    )
