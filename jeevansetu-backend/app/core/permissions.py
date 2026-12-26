"""Role-based access control enums and permission helpers."""

from enum import StrEnum


class UserRole(StrEnum):
    """Authorized platform roles."""

    CITIZEN = "CITIZEN"
    ADMIN = "ADMIN"
    RESCUE_TEAM = "RESCUE_TEAM"


ADMIN_ONLY = (UserRole.ADMIN,)
ADMIN_OR_RESCUE = (UserRole.ADMIN, UserRole.RESCUE_TEAM)
ALL_AUTHENTICATED_ROLES = (UserRole.CITIZEN, UserRole.ADMIN, UserRole.RESCUE_TEAM)


def has_role(user_role: str | UserRole, allowed_roles: tuple[UserRole, ...]) -> bool:
    """Return True if user_role matches one of the allowed roles."""
    try:
        normalized = UserRole(user_role)
    except ValueError:
        return False
    return normalized in allowed_roles
