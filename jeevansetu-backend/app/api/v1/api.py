"""Aggregated API v1 router."""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    ai,
    analytics,
    assignments,
    auth,
    incidents,
    maps,
    notifications,
    resources,
    teams,
    users,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(incidents.router)
api_router.include_router(incidents.duplicates_router)
api_router.include_router(ai.router)
api_router.include_router(teams.router)
api_router.include_router(assignments.router)
api_router.include_router(resources.router)
api_router.include_router(analytics.router)
api_router.include_router(maps.router)
api_router.include_router(notifications.router)
