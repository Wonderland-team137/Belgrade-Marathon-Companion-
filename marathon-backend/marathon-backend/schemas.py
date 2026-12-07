from typing import Literal, Optional

from pydantic import BaseModel, Field

Category = Literal["cafe", "restaurant", "toilet", "trash"]


class Coordinates(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


class Place(BaseModel):
    id: str  # e.g. "node/123456"
    name: Optional[str] = None
    category: Category
    latitude: float
    longitude: float
    distance_m: int
    address: Optional[str] = None
    opening_hours: Optional[str] = None
    cuisine: Optional[str] = None


class PlacesResponse(BaseModel):
    category: Category
    center: Coordinates
    search_radius_m: int
    count: int
    places: list[Place]
    message: Optional[str] = None
    data_source: str


class HealthResponse(BaseModel):
    status: str
    data_source: str


class ErrorResponse(BaseModel):
    error: str
    detail: Optional[str] = None
