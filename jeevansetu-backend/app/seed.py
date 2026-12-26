"""Development-only demo seed. Fictional data, clearly flagged as simulated."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import make_wkt_point
from app.core.permissions import UserRole
from app.core.security import hash_password
from app.models import ReliefShelter, RescueTeam, Resource, User

DEMO_PASSWORD = "Demo@12345"
DEMO_USERS = [
    ("Dr. A. Sharma", "admin.demo@example.com", UserRole.ADMIN),
    ("Ravi Patel", "citizen.demo@example.com", UserRole.CITIZEN),
    ("NDRF Team 03 Lead", "rescue.demo@example.com", UserRole.RESCUE_TEAM),
]


async def seed_demo(db: AsyncSession) -> None:
    if settings.ENVIRONMENT not in ("development", "test"):
        return
    if await db.scalar(select(func.count()).select_from(User)):
        return
    users: dict[str, User] = {}
    for name, email, role in DEMO_USERS:
        password = settings.SEED_DEMO_ADMIN_PASSWORD if role == UserRole.ADMIN else DEMO_PASSWORD
        user = User(full_name=name, email=email, role=role.value, password_hash=hash_password(password))
        db.add(user)
        users[role.value] = user
    await db.flush()
    teams = [
        ("NDRF Team 03 (Demo)", 22.3008, 73.1850, 8, ["2 boats", "life jackets"], users[UserRole.RESCUE_TEAM.value].id),
        ("SDRF Boat 07 (Demo)", 22.2930, 73.1660, 6, ["1 inflatable"], None),
        ("Civil Defence 02 (Demo)", 22.2700, 73.1950, 10, ["2 trucks"], None),
    ]
    for name, lat, lon, size, equipment, leader in teams:
        db.add(RescueTeam(name=name, leader_name=name.split(" (")[0] + " Lead", contact_phone="+91-00000-00000",
                          team_size=size, current_latitude=lat, current_longitude=lon,
                          geom=make_wkt_point(lat, lon), equipment=equipment, leader_user_id=leader,
                          base_location="Vadodara, Gujarat"))
    for name, cat, unit, qty in [
        ("Rescue boats", "RESCUE_EQUIPMENT", "boats", 24),
        ("Emergency food packs", "FOOD_SUPPLIES", "packs", 2500),
        ("Clean drinking water", "DRINKING_WATER", "litres", 6000),
        ("Medical kits", "MEDICAL_KITS", "kits", 140),
        ("Life jackets", "RESCUE_EQUIPMENT", "units", 450),
    ]:
        db.add(Resource(name=name, category=cat, unit=unit, available_quantity=qty,
                        storage_location="Vadodara Central Depot (Demo)", latitude=22.3072, longitude=73.1812))
    db.add(ReliefShelter(name="Akota Community Hall (Demo)", address="Akota, Vadodara", district="Vadodara",
                         state="Gujarat", latitude=22.2985, longitude=73.1680, capacity=300, occupancy=120,
                         facilities="Water, food, first aid"))
    await db.commit()
