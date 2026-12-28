from app.core.config import settings
from app.seed import DEMO_PASSWORD
from tests.conftest import login

INCIDENT = {
    "title": "Family trapped on rooftop",
    "description": "Water entered the house, six people including two elderly are on the roof.",
    "category": "PEOPLE_TRAPPED",
    "people_trapped": 6,
    "vulnerable_groups": ["elderly"],
    "latitude": 22.3008,
    "longitude": 73.1702,
}


def test_health(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["database"]["status"] == "healthy"


def test_auth_required(client):
    assert client.get("/api/v1/incidents").status_code == 401


def test_register_is_always_citizen(client):
    r = client.post("/api/v1/auth/register", json={
        "full_name": "New User", "email": "new@example.com", "password": "Password1!", "role": "ADMIN"})
    assert r.status_code == 201
    assert r.json()["user"]["role"] == "CITIZEN"


def test_full_incident_workflow(client):
    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    admin = login(client, "admin.demo@example.com", settings.SEED_DEMO_ADMIN_PASSWORD)
    rescue = login(client, "rescue.demo@example.com", DEMO_PASSWORD)

    headers = {**citizen, "Idempotency-Key": "draft-123"}
    r1 = client.post("/api/v1/incidents", json=INCIDENT, headers=headers)
    r2 = client.post("/api/v1/incidents", json=INCIDENT, headers=headers)
    assert r1.status_code == 201 and r1.json()["id"] == r2.json()["id"]
    incident = r1.json()
    assert incident["recommended_priority"] in ("CRITICAL", "HIGH")

    # Citizens cannot verify; dispatch requires verification.
    assert client.post(f"/api/v1/incidents/{incident['id']}/verify", json={}, headers=citizen).status_code == 403
    teams = client.get("/api/v1/teams", headers=admin).json()
    team = next(t for t in teams if t["name"].startswith("NDRF"))
    r = client.post("/api/v1/assignments", json={"incident_id": incident["id"], "team_id": team["id"]}, headers=admin)
    assert r.status_code == 400

    assert client.post(f"/api/v1/incidents/{incident['id']}/verify", json={}, headers=admin).status_code == 200
    r = client.post("/api/v1/assignments", json={"incident_id": incident["id"], "team_id": team["id"]}, headers=admin)
    assert r.status_code == 201
    assignment = r.json()

    missions = client.get("/api/v1/assignments", headers=rescue).json()
    assert [m["id"] for m in missions] == [assignment["id"]]
    for status in ("ACKNOWLEDGED", "IN_PROGRESS", "COMPLETED"):
        r = client.post(f"/api/v1/assignments/{assignment['id']}/status", json={"status": status}, headers=rescue)
        assert r.status_code == 200
    detail = client.get(f"/api/v1/incidents/{incident['id']}", headers=citizen).json()
    assert detail["status"] == "IN_PROGRESS"  # resolution needs admin confirmation
    r = client.post(f"/api/v1/incidents/{incident['id']}/status", json={"status": "RESOLVED"}, headers=admin)
    assert r.status_code == 200

    notes = client.get("/api/v1/notifications", headers=citizen).json()
    assert {n["event_type"] for n in notes} >= {"INCIDENT_VERIFIED", "TEAM_ASSIGNED"}
    history = client.get(f"/api/v1/incidents/{incident['id']}/history", headers=citizen).json()
    assert history[-1]["new_status"] == "RESOLVED"


def test_resource_overallocation_blocked(client):
    admin = login(client, "admin.demo@example.com", settings.SEED_DEMO_ADMIN_PASSWORD)
    res = client.get("/api/v1/resources", headers=admin).json()[0]
    r = client.post("/api/v1/resources/allocations",
                    json={"resource_id": res["id"], "quantity": res["available_quantity"] + 1}, headers=admin)
    assert r.status_code == 409
    r = client.post("/api/v1/resources/allocations", json={"resource_id": res["id"], "quantity": 1}, headers=admin)
    assert r.status_code == 201
    r = client.post(f"/api/v1/resources/allocations/{r.json()['id']}/status", json={"status": "RELEASED"}, headers=admin)
    assert r.status_code == 200


def test_assistant_demo_hindi(client):
    r = client.post("/api/v1/assistant/chat", json={"message": "मेरे घर में पानी भर गया है, मुझे मदद चाहिए।"})
    body = r.json()
    assert r.status_code == 200 and body["is_demo"] and body["suggested_action"] == "prepare_report"
    assert "रिपोर्ट" in body["reply"]


def test_public_map_hides_contact(client):
    fc = client.get("/api/v1/incidents/map").json()
    for f in fc["features"]:
        assert "contact_phone" not in f["properties"]


def test_demo_login(client):
    r = client.post("/api/v1/auth/demo-login", json={"role": "RESCUE_TEAM"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "RESCUE_TEAM"
