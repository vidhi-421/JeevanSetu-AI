"""Authenticated, role-aware WebSocket ConnectionManager.

NOTE: This in-memory manager is suitable for single-instance MVP/hackathon deployments.
For multi-instance horizontal scaling behind a load balancer, replace the internal
fan-out with shared pub/sub infrastructure such as Redis Pub/Sub.
"""

import logging
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from fastapi import WebSocket

from app.core.permissions import UserRole
from app.utils.helpers import utc_now

logger = logging.getLogger("jeevansetu.ws")


@dataclass
class ConnectedClient:
    websocket: WebSocket
    user_id: UUID
    role: UserRole


class ConnectionManager:
    """Tracks active authenticated WebSocket connections and filters broadcasts by role/user."""

    def __init__(self) -> None:
        self._connections: list[ConnectedClient] = []

    @property
    def active_count(self) -> int:
        return len(self._connections)

    async def connect(self, websocket: WebSocket, user_id: UUID, role: UserRole) -> None:
        await websocket.accept()
        self._connections.append(ConnectedClient(websocket=websocket, user_id=user_id, role=role))
        logger.info("WebSocket connected user=%s role=%s total=%d", user_id, role.value, len(self._connections))

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections = [c for c in self._connections if c.websocket is not websocket]

    def _build_envelope(self, event: str, data: dict[str, Any]) -> dict[str, Any]:
        return {
            "event": event,
            "timestamp": utc_now().isoformat(),
            "data": data,
        }

    async def _send_safe(self, client: ConnectedClient, message: dict[str, Any]) -> bool:
        try:
            await client.websocket.send_json(message)
            return True
        except Exception:
            return False

    async def broadcast_event(
        self,
        event: str,
        data: dict[str, Any],
        target_roles: set[UserRole] | None = None,
        target_user_ids: set[UUID] | None = None,
    ) -> int:
        """Broadcast an event to matching connected clients.

        A client receives the message if:
        - neither filter is set (all authenticated clients), OR
        - its role is in target_roles, OR
        - its user_id is in target_user_ids.
        """
        envelope = self._build_envelope(event, data)
        delivered = 0
        stale: list[ConnectedClient] = []

        for client in list(self._connections):
            if target_roles is not None or target_user_ids is not None:
                role_match = target_roles is not None and client.role in target_roles
                user_match = target_user_ids is not None and client.user_id in target_user_ids
                if not (role_match or user_match):
                    continue
            ok = await self._send_safe(client, envelope)
            if ok:
                delivered += 1
            else:
                stale.append(client)

        if stale:
            stale_sockets = {c.websocket for c in stale}
            self._connections = [c for c in self._connections if c.websocket not in stale_sockets]

        return delivered

    async def send_to_user(self, user_id: UUID, event: str, data: dict[str, Any]) -> int:
        return await self.broadcast_event(
            event=event,
            data=data,
            target_roles=set(),
            target_user_ids={user_id},
        )


ws_manager = ConnectionManager()
