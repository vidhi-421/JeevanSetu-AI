"""Seed clearly labelled SIMULATED flood emergency demo data into the database.

Usage:
    python -m scripts.seed_demo_data

All records created by this script are fictional hackathon demonstration data
and have `is_simulated=True` on incidents. NEVER represent this as live data.
"""

import asyncio
from datetime import timedelta
from sqlalchemy import select

from app.core.config import settings
from app.core.database import async_session_factory, init_db_models, make_wkt_point
from app.core.permissions import UserRole
from app.core.security import hash_password
from app.models.assignment import Assignment
from app.models.base_mixins import (
    AIProcessingStatus,
    AssignmentStatus,
    IncidentCategory,
    IncidentStatus,
    PriorityLevel,
    ResourceCategory,
    TeamAvailabilityStatus,
    VerificationStatus,
)
from app.models.incident import Incident
from app.models.incident_update import IncidentUpdate
from app.models.rescue_team import RescueTeam
from app.models.resource import Resource, ResourceAllocation
from app.models.user import User
from app.services.duplicate_service import detect_potential_duplicates
from app.services.priority_service import calculate_priority_recommendation
from app.utils.helpers import utc_now


async def _get_or_create_user(
    session,
    email: str,
    full_name: str,
    password: str,
    role: UserRole,
    phone: str,
    language: str = "en",
) -> User:
    existing = (await session.execute(select(User).where(User.email == email))).scalar_one_or_none()
    if existing:
        return existing
    user = User(
        full_name=full_name,
        email=email,
        phone=phone,
        password_hash=hash_password(password),
        role=role.value,
        preferred_language=language,
        is_active=True,
    )
    session.add(user)
    await session.flush()
    return user


async def seed() -> None:
    if settings.is_sqlite:
        await init_db_models()

    async with async_session_factory() as session:
        # 1. Users (SIMULATED / DEMO)
        admin = await _get_or_create_user(
            session,
            email=settings.SEED_DEMO_ADMIN_EMAIL,
            full_name="Demo Flood Coordinator (Admin)",
            password=settings.SEED_DEMO_ADMIN_PASSWORD,
            role=UserRole.ADMIN,
            phone="+91-00000-00001",
        )
        citizen1 = await _get_or_create_user(
            session,
            email="citizen1@jeevansetu.example.com",
            full_name="Demo Citizen — Asha Devi",
            password="Citizen@12345!",
            role=UserRole.CITIZEN,
            phone="+91-00000-10001",
            language="en",
        )
        citizen2 = await _get_or_create_user(
            session,
            email="citizen2@jeevansetu.example.com",
            full_name="Demo Citizen — Karthik R",
            password="Citizen@12345!",
            role=UserRole.CITIZEN,
            phone="+91-00000-10002",
            language="ta",
        )
        leader1 = await _get_or_create_user(
            session,
            email="rescue1@jeevansetu.example.com",
            full_name="Demo Team Leader — Rohan Nair",
            password="Rescue@12345!",
            role=UserRole.RESCUE_TEAM,
            phone="+91-00000-20001",
        )
        leader2 = await _get_or_create_user(
            session,
            email="rescue2@jeevansetu.example.com",
            full_name="Demo Team Leader — Meena Iyer",
            password="Rescue@12345!",
            role=UserRole.RESCUE_TEAM,
            phone="+91-00000-20002",
        )

        # 2. Rescue Teams
        team1 = (
            await session.execute(select(RescueTeam).where(RescueTeam.name == "NDRF Sim-Unit Alpha"))
        ).scalar_one_or_none()
        if not team1:
            team1 = RescueTeam(
                name="NDRF Sim-Unit Alpha",
                leader_name=leader1.full_name,
                leader_user_id=leader1.id,
                contact_phone=leader1.phone or "+91-00000-20001",
                contact_email=leader1.email,
                team_size=8,
                availability_status=TeamAvailabilityStatus.BUSY.value,
                current_latitude=13.0580,
                current_longitude=80.2420,
                geom=make_wkt_point(13.0580, 80.2420),
                base_location="SIMULATED Staging Depot — Central Zone",
                equipment=["inflatable_boat", "life_jackets", "first_aid_kit", "rope_throw_bag"],
                notes="Fictional simulated team for demonstration.",
            )
            session.add(team1)
            await session.flush()

        team2 = (
            await session.execute(select(RescueTeam).where(RescueTeam.name == "SDRF Sim-Unit Bravo"))
        ).scalar_one_or_none()
        if not team2:
            team2 = RescueTeam(
                name="SDRF Sim-Unit Bravo",
                leader_name=leader2.full_name,
                leader_user_id=leader2.id,
                contact_phone=leader2.phone or "+91-00000-20002",
                contact_email=leader2.email,
                team_size=6,
                availability_status=TeamAvailabilityStatus.AVAILABLE.value,
                current_latitude=13.0250,
                current_longitude=80.2150,
                geom=make_wkt_point(13.0250, 80.2150),
                base_location="SIMULATED Fire Station — South Sector",
                equipment=["motor_boat", "portable_generator", "water_pump", "trauma_kit"],
                notes="Fictional simulated team for demonstration.",
            )
            session.add(team2)
            await session.flush()

        # Check if incidents already seeded
        existing_inc = (await session.execute(select(Incident).where(Incident.is_simulated.is_(True)))).scalars().first()
        if existing_inc:
            await session.commit()
            print("Simulated demo data already present. Skipping duplicate seed.")
            return

        now = utc_now()
        samples = [
            {
                "reporter": citizen1,
                "title": "[SIMULATED] Family trapped on 2nd floor — Anna Street",
                "description": (
                    "Water is entering our house rapidly. Five people are trapped on the second floor. "
                    "One elderly person needs medical assistance."
                ),
                "category": IncidentCategory.PEOPLE_TRAPPED,
                "people_affected": 5,
                "people_trapped": 5,
                "injuries_reported": None,
                "medical_assistance_required": True,
                "vulnerable_groups": ["elderly"],
                "lat": 13.0604,
                "lon": 80.2496,
                "loc": "SIMULATED Ward 14, Near Anna Street Culvert",
                "reported_at": now - timedelta(hours=2),
                "status": IncidentStatus.ASSIGNED,
                "verification_status": VerificationStatus.VERIFIED,
                "verified_priority": PriorityLevel.CRITICAL,
                "team": team1,
            },
            {
                # Intentional near-duplicate of sample #1 for human-review demo
                "reporter": citizen2,
                "title": "[SIMULATED] 5 people stranded upstairs near Anna Street culvert",
                "description": (
                    "Flood water rising rapidly at Anna Street building. Five people trapped on the second "
                    "floor including an elderly person needing medical assistance."
                ),
                "category": IncidentCategory.PEOPLE_TRAPPED,
                "people_affected": 5,
                "people_trapped": 5,
                "injuries_reported": None,
                "medical_assistance_required": True,
                "vulnerable_groups": ["elderly"],
                "lat": 13.0610,
                "lon": 80.2501,
                "loc": "SIMULATED Anna Street East Lane",
                "reported_at": now - timedelta(hours=1, minutes=45),
                "status": IncidentStatus.REVIEW_REQUIRED,
                "verification_status": VerificationStatus.PENDING,
                "verified_priority": None,
                "team": None,
            },
            {
                "reporter": citizen2,
                "title": "[SIMULATED] Injured cyclist and submerged road near Market Bridge",
                "description": (
                    "Strong current across Market Bridge approach road. Two people affected and one "
                    "person has leg injury needing first aid. Chest-deep water."
                ),
                "category": IncidentCategory.MEDICAL_EMERGENCY,
                "people_affected": 2,
                "people_trapped": 0,
                "injuries_reported": True,
                "medical_assistance_required": True,
                "vulnerable_groups": [],
                "lat": 13.0402,
                "lon": 80.2337,
                "loc": "SIMULATED Market Bridge Junction",
                "reported_at": now - timedelta(hours=3),
                "status": IncidentStatus.VERIFIED,
                "verification_status": VerificationStatus.VERIFIED,
                "verified_priority": PriorityLevel.HIGH,
                "team": None,
            },
            {
                "reporter": citizen1,
                "title": "[SIMULATED] Knee-deep waterlogging in residential lane",
                "description": (
                    "Rainwater has accumulated in our residential street blocking vehicle movement. "
                    "Twelve households affected. No people trapped and no injuries reported."
                ),
                "category": IncidentCategory.WATERLOGGING,
                "people_affected": 12,
                "people_trapped": 0,
                "injuries_reported": False,
                "medical_assistance_required": False,
                "vulnerable_groups": [],
                "lat": 13.0120,
                "lon": 80.2210,
                "loc": "SIMULATED Lake View Colony 3rd Cross",
                "reported_at": now - timedelta(hours=5),
                "status": IncidentStatus.AI_PROCESSED,
                "verification_status": VerificationStatus.PENDING,
                "verified_priority": None,
                "team": None,
            },
            {
                "reporter": citizen2,
                "title": "[SIMULATED] Minor drainage overflow near bus stop",
                "description": (
                    "Shallow waterlogging near old bus stop after heavy rainfall. "
                    "Road still passable slowly."
                ),
                "category": IncidentCategory.WATERLOGGING,
                "people_affected": None,
                "people_trapped": 0,
                "injuries_reported": False,
                "medical_assistance_required": False,
                "vulnerable_groups": [],
                "lat": 13.0827,
                "lon": 80.2707,
                "loc": "SIMULATED North Bus Stand",
                "reported_at": now - timedelta(hours=8),
                "status": IncidentStatus.RESOLVED,
                "verification_status": VerificationStatus.VERIFIED,
                "verified_priority": PriorityLevel.LOW,
                "team": None,
            },
        ]

        created_incidents: list[Incident] = []
        for s in samples:
            prio = calculate_priority_recommendation(
                description=s["description"],
                people_trapped=s["people_trapped"],
                people_affected=s["people_affected"],
                injuries_reported=s["injuries_reported"],
                medical_assistance_required=s["medical_assistance_required"],
                vulnerable_groups=s["vulnerable_groups"],
            )
            inc = Incident(
                reporter_id=s["reporter"].id,
                title=s["title"],
                original_description=s["description"],
                original_language="en",
                ai_summary=f"[SIMULATED DEMO] {s['description'][:120]}",
                ai_processing_status=AIProcessingStatus.COMPLETED.value,
                ai_confidence=0.88,
                is_simulated=True,
                category=s["category"].value,
                people_affected=s["people_affected"],
                people_trapped=s["people_trapped"],
                injuries_reported=s["injuries_reported"],
                medical_assistance_required=s["medical_assistance_required"],
                vulnerable_groups=s["vulnerable_groups"],
                missing_information=[] if s["injuries_reported"] is not None else ["injuries_reported"],
                contact_name=s["reporter"].full_name,
                contact_phone=s["reporter"].phone,
                latitude=s["lat"],
                longitude=s["lon"],
                geom=make_wkt_point(s["lat"], s["lon"]),
                location_description=s["loc"],
                reported_at=s["reported_at"],
                recommended_priority=prio.recommended_priority.value,
                priority_score=prio.score,
                priority_explanation=prio.explanation,
                verified_priority=s["verified_priority"].value if s["verified_priority"] else None,
                verification_status=s["verification_status"].value,
                verified_by_id=admin.id if s["verification_status"] == VerificationStatus.VERIFIED else None,
                verified_at=now - timedelta(hours=1) if s["verification_status"] == VerificationStatus.VERIFIED else None,
                status=s["status"].value,
                assigned_team_id=s["team"].id if s["team"] else None,
            )
            session.add(inc)
            await session.flush()

            session.add(
                IncidentUpdate(
                    incident_id=inc.id,
                    previous_status=None,
                    new_status=IncidentStatus.REPORTED.value,
                    updated_by_id=s["reporter"].id,
                    remarks="SIMULATED demo report created.",
                    created_at=s["reported_at"],
                )
            )
            if s["status"] != IncidentStatus.REPORTED:
                session.add(
                    IncidentUpdate(
                        incident_id=inc.id,
                        previous_status=IncidentStatus.REPORTED.value,
                        new_status=s["status"].value,
                        updated_by_id=admin.id,
                        remarks="SIMULATED lifecycle transition for demo.",
                        created_at=s["reported_at"] + timedelta(minutes=15),
                    )
                )
            created_incidents.append(inc)

        # Create sample assignment for incident #1
        session.add(
            Assignment(
                incident_id=created_incidents[0].id,
                team_id=team1.id,
                assigned_by_id=admin.id,
                status=AssignmentStatus.ASSIGNED.value,
                instructions="[SIMULATED] Proceed with inflatable boat; elderly person needs medical kit.",
                assigned_at=now - timedelta(minutes=45),
            )
        )

        # 3. Relief Resources
        resources_data = [
            ("Drinking Water Cartons (20L) [SIM]", ResourceCategory.DRINKING_WATER, "cartons", 250, 20, "SIM Depot A — Central Hub", 13.055, 80.240),
            ("Dry Food Ration Kits [SIM]", ResourceCategory.FOOD_SUPPLIES, "kits", 400, 35, "SIM Depot A — Central Hub", 13.055, 80.240),
            ("Trauma & First-Aid Kits [SIM]", ResourceCategory.MEDICAL_KITS, "kits", 60, 5, "SIM Health Warehouse B", 13.038, 80.230),
            ("Essential Emergency Medicines [SIM]", ResourceCategory.EMERGENCY_MEDICINES, "packs", 120, 10, "SIM Health Warehouse B", 13.038, 80.230),
            ("Inflatable Rescue Boats [SIM]", ResourceCategory.RESCUE_EQUIPMENT, "boats", 6, 1, "SIM Marine Yard C", 13.070, 80.265),
            ("Temporary School Shelter Beds [SIM]", ResourceCategory.TEMPORARY_SHELTERS, "beds", 180, 0, "SIM Govt High School Hall", 13.028, 80.218),
        ]
        created_resources = []
        for name, cat, unit, avail, resv, loc, lat, lon in resources_data:
            res = Resource(
                name=name,
                category=cat.value,
                unit=unit,
                available_quantity=avail,
                reserved_quantity=resv,
                storage_location=loc,
                latitude=lat,
                longitude=lon,
                geom=make_wkt_point(lat, lon),
                notes="SIMULATED inventory record for hackathon demo.",
            )
            session.add(res)
            await session.flush()
            created_resources.append(res)

        session.add(
            ResourceAllocation(
                resource_id=created_resources[2].id,
                incident_id=created_incidents[0].id,
                team_id=team1.id,
                allocated_by_id=admin.id,
                quantity=5,
                status="RESERVED",
                notes="[SIMULATED] Medical kits reserved for Anna Street response.",
            )
        )

        await session.commit()

        # Run duplicate detector to populate pending duplicate review candidate
        await detect_potential_duplicates(session, created_incidents[1].id)

    print("SIMULATED demo data seeded successfully.")
    print(f"  Admin:   {settings.SEED_DEMO_ADMIN_EMAIL} / {settings.SEED_DEMO_ADMIN_PASSWORD}")
    print("  Citizen: citizen1@jeevansetu.example.com / Citizen@12345!")
    print("  Rescue:  rescue1@jeevansetu.example.com / Rescue@12345!")


if __name__ == "__main__":
    asyncio.run(seed())
