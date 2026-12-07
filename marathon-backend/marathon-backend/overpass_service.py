import asyncio
import logging
import math
import time
import json
from pathlib import Path
from dataclasses import dataclass

import httpx

from config import settings
from schemas import Category, Place

log = logging.getLogger(__name__)

SAMPLE_PATH = (Path(__file__).parent / settings.sample_data_path).resolve()
_sample_places: list[dict] | None = None

CATEGORY_TAGS: dict[str, list[str]] = {
    "cafe": ['amenity="cafe"'],
    "restaurant": ['amenity="restaurant"'],
    "toilet": ['amenity="toilets"'],
    "trash": ['amenity="waste_basket"', 'amenity="waste_disposal"'],
}
SEARCH_RADII_M = (1000, 20000)
MAX_RESULTS = 10
EARTH_RADIUS_M = 6_371_000
CACHE_MAX_ENTRIES = 500


class OverpassUnavailableError(Exception):
    """Raised when no Overpass mirror returns a usable response."""


@dataclass(frozen=True)
class SearchResult:
    places: list[Place]
    radius_m: int


# key -> (stored_at, result)
_cache: dict[tuple, tuple[float, SearchResult]] = {}
# Limits concurrent outbound requests to Overpass.
_semaphore = asyncio.Semaphore(2)


def _load_sample() -> list[dict]:
    global _sample_places
    if _sample_places is None:
        _sample_places = json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))
    return _sample_places


def _find_sample_places(lat: float, lon: float, category: Category) -> SearchResult:
    candidates: list[Place] = []
    for item in _load_sample():
        if item["category"] != category:
            continue
        candidates.append(
            Place(
                id=item["id"],
                name=item.get("name") or None,
                category=category,
                latitude=item["latitude"],
                longitude=item["longitude"],
                distance_m=round(_haversine_m(lat, lon, item["latitude"], item["longitude"])),
                address=item.get("address"),
                opening_hours=item.get("opening_hours"),
                cuisine=item.get("cuisine"),
            )
        )
    candidates.sort(key=lambda p: p.distance_m)

    # Same 1 km then 20 km behaviour as the live search.
    for radius in SEARCH_RADII_M:
        within = [p for p in candidates if p.distance_m <= radius]
        if within:
            return SearchResult(places=within[:MAX_RESULTS], radius_m=radius)
    return SearchResult(places=[], radius_m=SEARCH_RADII_M[-1])

def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(a))


def _format_address(tags: dict) -> str | None:
    if tags.get("addr:full"):
        return tags["addr:full"]
    street = " ".join(p for p in (tags.get("addr:street"), tags.get("addr:housenumber")) if p)
    parts = [street, tags.get("addr:postcode"), tags.get("addr:city")]
    return ", ".join(p for p in parts if p) or None


def _build_query(lat: float, lon: float, category: str, radius_m: int) -> str:
    clauses = "".join(
        f"nwr[{tag}](around:{radius_m},{lat:.6f},{lon:.6f});"
        for tag in CATEGORY_TAGS[category]
    )
    return f"[out:json][timeout:25];({clauses});out body center;"


async def _run_query(query: str) -> dict:
    errors: list[str] = []
    async with _semaphore:
        async with httpx.AsyncClient(timeout=settings.overpass_timeout_s) as client:
            for url in settings.overpass_url_list:
                try:
                    resp = await client.post(url, data={"data": query})
                    if resp.status_code != 200:
                        errors.append(f"{url}: HTTP {resp.status_code}")
                        continue
                    data = resp.json()
                    # Overpass can return HTTP 200 with a "remark" when the query fails at runtime.
                    if "elements" in data:
                        return data
                    errors.append(f"{url}: runtime error")
                except (httpx.HTTPError, ValueError) as exc:
                    errors.append(f"{url}: {exc.__class__.__name__}")
    log.warning("Overpass unavailable: %s", "; ".join(errors))
    raise OverpassUnavailableError("Overpass API is unavailable")


def _parse_elements(elements: list[dict], category: str, lat: float, lon: float) -> list[Place]:
    places: list[Place] = []
    for el in elements:
        if el.get("type") == "node":
            p_lat, p_lon = el.get("lat"), el.get("lon")
        else:
            center = el.get("center") or {}
            p_lat, p_lon = center.get("lat"), center.get("lon")
        if p_lat is None or p_lon is None:
            continue

        tags = el.get("tags", {})
        places.append(
            Place(
                id=f"{el['type']}/{el['id']}",
                name=tags.get("name") or None,
                category=category,
                latitude=p_lat,
                longitude=p_lon,
                distance_m=round(_haversine_m(lat, lon, p_lat, p_lon)),
                address=_format_address(tags),
                opening_hours=tags.get("opening_hours"),
                cuisine=tags.get("cuisine"),
            )
        )

    places.sort(key=lambda p: p.distance_m)
    return places[:MAX_RESULTS]


def _store(key: tuple, value: SearchResult) -> None:
    if len(_cache) >= CACHE_MAX_ENTRIES:
        _cache.pop(next(iter(_cache)))  # evict the oldest entry
    _cache[key] = (time.monotonic(), value)


async def find_places(lat: float, lon: float, category: Category) -> SearchResult:
    # Rounding to 4 decimals (about 11 m) lets nearby repeat requests share a cache entry.
    if settings.data_source == "sample":
        return _find_sample_places(lat, lon, category)
    key = (category, round(lat, 4), round(lon, 4))
    cached = _cache.get(key)
    if cached and time.monotonic() - cached[0] < settings.cache_ttl_s:
        return cached[1]

    result = SearchResult(places=[], radius_m=SEARCH_RADII_M[-1])
    for radius in SEARCH_RADII_M:
        data = await _run_query(_build_query(lat, lon, category, radius))
        places = _parse_elements(data.get("elements", []), category, lat, lon)
        if places:
            result = SearchResult(places=places, radius_m=radius)
            break

    _store(key, result)
    return result
