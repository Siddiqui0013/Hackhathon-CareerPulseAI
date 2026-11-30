from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_endpoint():
    resp = client.get("/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "CareerPulse AI"
    assert "Understand your market value" in data["promise"]


def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "database" in data
    assert "llm_router" in data
    assert data["taxonomy"]["total_skills"] >= 150


def test_taxonomy_search_and_extraction():
    resp = client.get("/api/taxonomy", params={"search": "k8s"})
    assert resp.status_code == 200
    data = resp.json()
    names = [s["canonical_name"] for s in data["skills"]]
    assert "Kubernetes" in names


def test_modules_status():
    resp = client.get("/api/modules/status")
    assert resp.status_code == 200
    assert len(resp.json()["modules"]) == 6
