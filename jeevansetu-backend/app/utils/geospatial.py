"""Geospatial math and PostGIS/SQLite query utilities."""

import math
from typing import Any

EARTH_RADIUS_METERS = 6_371_000.0


def haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in meters between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_METERS * c


def bounding_box_around_point(
    latitude: float,
    longitude: float,
    radius_meters: float,
) -> tuple[float, float, float, float]:
    """Compute an approximate (min_lat, min_lon, max_lat, max_lon) bounding box."""
    lat_delta = math.degrees(radius_meters / EARTH_RADIUS_METERS)
    cos_lat = max(0.01, math.cos(math.radians(latitude)))
    lon_delta = math.degrees(radius_meters / (EARTH_RADIUS_METERS * cos_lat))
    return (
        max(-90.0, latitude - lat_delta),
        max(-180.0, longitude - lon_delta),
        min(90.0, latitude + lat_delta),
        min(180.0, longitude + lon_delta),
    )


def parse_bbox(bbox_str: str) -> tuple[float, float, float, float]:
    """Parse Leaflet/RFC7946 bbox string 'min_lon,min_lat,max_lon,max_lat'.

    Returns:
        (min_lon, min_lat, max_lon, max_lat)
    """
    parts = [p.strip() for p in bbox_str.split(",")]
    if len(parts) != 4:
        raise ValueError("bbox must contain 4 comma-separated numbers: min_lon,min_lat,max_lon,max_lat")
    min_lon, min_lat, max_lon, max_lat = (float(p) for p in parts)
    if not (-180 <= min_lon <= 180 and -180 <= max_lon <= 180):
        raise ValueError("Longitude values must be between -180 and 180")
    if not (-90 <= min_lat <= 90 and -90 <= max_lat <= 90):
        raise ValueError("Latitude values must be between -90 and 90")
    if min_lon > max_lon or min_lat > max_lat:
        raise ValueError("Invalid bounding box: min values cannot exceed max values")
    return min_lon, min_lat, max_lon, max_lat


def build_geojson_feature(
    feature_id: str,
    latitude: float,
    longitude: float,
    properties: dict[str, Any],
) -> dict[str, Any]:
    """Return an RFC 7946 GeoJSON Feature with Point geometry [lon, lat]."""
    return {
        "type": "Feature",
        "id": feature_id,
        "geometry": {
            "type": "Point",
            "coordinates": [longitude, latitude],
        },
        "properties": properties,
    }


def build_geojson_feature_collection(features: list[dict[str, Any]]) -> dict[str, Any]:
    """Return an RFC 7946 GeoJSON FeatureCollection."""
    return {
        "type": "FeatureCollection",
        "features": features,
    }
