"""Backend API tests for Pilotage Formation."""
import os
import pytest
import requests
from datetime import date, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'http://localhost:8001').rstrip('/')
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def seeded(client):
    # ensure seed at least once
    client.post(f"{API}/seed", timeout=30)
    r = client.get(f"{API}/formations", timeout=30)
    assert r.status_code == 200
    return r.json()


# ---- Health ----
def test_health_root(client):
    r = client.get(f"{API}/", timeout=15)
    assert r.status_code == 200
    data = r.json()
    assert data.get("status") == "ok"


# ---- Seed ----
def test_seed_idempotent(client):
    # First call (may seed or not depending on state)
    r1 = client.post(f"{API}/seed", timeout=30)
    assert r1.status_code == 200
    # Second call MUST return seeded:false
    r2 = client.post(f"{API}/seed", timeout=30)
    assert r2.status_code == 200
    assert r2.json().get("seeded") is False


def test_seed_creates_three_formations(client, seeded):
    codes = sorted([f["code"] for f in seeded])
    assert "SAMA" in codes
    assert "SA" in codes
    assert "SC" in codes
    for f in seeded:
        assert isinstance(f.get("blocs"), list)
        assert len(f["blocs"]) >= 1
        # check at least one competence in first bloc
        assert len(f["blocs"][0].get("competences", [])) >= 1


# ---- Formations CRUD ----
def test_formation_crud(client):
    create = {"code": "TEST_F1", "intitule": "Formation Test", "description": "desc",
              "duree_mois": 6, "couleur": "#123456"}
    r = client.post(f"{API}/formations", json=create, timeout=15)
    assert r.status_code == 200
    f = r.json()
    fid = f["id"]
    assert f["code"] == "TEST_F1"
    # GET
    r = client.get(f"{API}/formations/{fid}", timeout=15)
    assert r.status_code == 200
    assert r.json()["intitule"] == "Formation Test"
    # PUT
    r = client.put(f"{API}/formations/{fid}", json={"intitule": "Updated"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["intitule"] == "Updated"
    # Verify GET
    r = client.get(f"{API}/formations/{fid}", timeout=15)
    assert r.json()["intitule"] == "Updated"

    # Add bloc
    r = client.post(f"{API}/formations/{fid}/blocs", json={"titre": "Bloc 1", "code": "B1"}, timeout=15)
    assert r.status_code == 200
    f = r.json()
    assert len(f["blocs"]) == 1
    bloc_id = f["blocs"][0]["id"]

    # Add competence
    r = client.post(f"{API}/formations/{fid}/blocs/{bloc_id}/competences",
                    json={"titre": "Comp 1", "code": "C1"}, timeout=15)
    assert r.status_code == 200
    f = r.json()
    comps = f["blocs"][0]["competences"]
    assert len(comps) == 1
    comp_id = comps[0]["id"]

    # Update competence
    r = client.put(f"{API}/formations/{fid}/blocs/{bloc_id}/competences/{comp_id}",
                   json={"titre": "Comp Updated", "code": "C1b"}, timeout=15)
    assert r.status_code == 200
    f = r.json()
    assert f["blocs"][0]["competences"][0]["titre"] == "Comp Updated"

    # Delete competence
    r = client.delete(f"{API}/formations/{fid}/blocs/{bloc_id}/competences/{comp_id}", timeout=15)
    assert r.status_code == 200

    # Delete bloc
    r = client.delete(f"{API}/formations/{fid}/blocs/{bloc_id}", timeout=15)
    assert r.status_code == 200

    # Delete formation
    r = client.delete(f"{API}/formations/{fid}", timeout=15)
    assert r.status_code == 200
    r = client.get(f"{API}/formations/{fid}", timeout=15)
    assert r.status_code == 404


# ---- Apprenants ----
def test_apprenant_create_invalid_formation(client):
    payload = {"nom": "TEST_X", "prenom": "Y", "formation_id": "nonexistent-uuid",
               "date_entree": "2025-01-01"}
    r = client.post(f"{API}/apprenants", json=payload, timeout=15)
    assert r.status_code == 400


def test_apprenant_crud_and_progression(client, seeded):
    formation = next(f for f in seeded if f["code"] == "SAMA")
    fid = formation["id"]
    payload = {"nom": "TEST_Durand", "prenom": "Alice", "formation_id": fid,
               "date_entree": date.today().isoformat()}
    r = client.post(f"{API}/apprenants", json=payload, timeout=15)
    assert r.status_code == 200
    a = r.json()
    aid = a["id"]
    assert a["nom"] == "TEST_Durand"
    assert "metrics" in a
    assert a["metrics"]["pct_reel"] == 0

    # GET detail (with referentiel)
    r = client.get(f"{API}/apprenants/{aid}", timeout=15)
    assert r.status_code == 200
    detail = r.json()
    assert "referentiel" in detail
    assert len(detail["referentiel"]) > 0
    # pick a competence
    comp_id = detail["referentiel"][0]["competences"][0]["id"]

    # update progression
    r = client.put(f"{API}/apprenants/{aid}/progression",
                   json={"competence_id": comp_id, "statut": "en_cours"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["metrics"]["competences_en_cours"] == 1

    r = client.put(f"{API}/apprenants/{aid}/progression",
                   json={"competence_id": comp_id, "statut": "acquis"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["metrics"]["competences_acquises"] == 1
    assert r.json()["metrics"]["pct_reel"] > 0

    # invalid statut
    r = client.put(f"{API}/apprenants/{aid}/progression",
                   json={"competence_id": comp_id, "statut": "bogus"}, timeout=15)
    assert r.status_code == 400

    # update apprenant
    r = client.put(f"{API}/apprenants/{aid}", json={"telephone": "0606"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["telephone"] == "0606"

    # delete
    r = client.delete(f"{API}/apprenants/{aid}", timeout=15)
    assert r.status_code == 200
    r = client.get(f"{API}/apprenants/{aid}", timeout=15)
    assert r.status_code == 404


def test_positionnement_etat_retard(client, seeded):
    # Apprenant who entered 11 months ago with 0% acquired -> etat 'retard'
    formation = next(f for f in seeded if f["code"] == "SAMA")
    long_ago = (date.today() - timedelta(days=330)).isoformat()
    payload = {"nom": "TEST_Retard", "prenom": "Old", "formation_id": formation["id"],
               "date_entree": long_ago}
    r = client.post(f"{API}/apprenants", json=payload, timeout=15)
    assert r.status_code == 200
    a = r.json()
    assert a["metrics"]["pct_attendu"] > 50
    assert a["metrics"]["etat"] == "retard"
    client.delete(f"{API}/apprenants/{a['id']}", timeout=15)


def test_positionnement_etat_a_jour_recent(client, seeded):
    formation = next(f for f in seeded if f["code"] == "SAMA")
    payload = {"nom": "TEST_Recent", "prenom": "New", "formation_id": formation["id"],
               "date_entree": date.today().isoformat()}
    r = client.post(f"{API}/apprenants", json=payload, timeout=15)
    a = r.json()
    assert a["metrics"]["etat"] in ("a_jour", "leger_retard")
    client.delete(f"{API}/apprenants/{a['id']}", timeout=15)


# ---- Sessions ----
def test_sessions_crud(client, seeded):
    formation = seeded[0]
    payload = {"titre": "TEST_Session", "formation_id": formation["id"],
               "date": (date.today() + timedelta(days=1)).isoformat(),
               "heure_debut": "09:00", "heure_fin": "12:00", "lieu": "Salle 1",
               "type": "cours"}
    r = client.post(f"{API}/sessions", json=payload, timeout=15)
    assert r.status_code == 200
    sid = r.json()["id"]

    r = client.get(f"{API}/sessions", timeout=15)
    assert r.status_code == 200
    assert any(s["id"] == sid for s in r.json())

    r = client.put(f"{API}/sessions/{sid}", json={**payload, "titre": "TEST_Session_v2"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["titre"] == "TEST_Session_v2"

    r = client.delete(f"{API}/sessions/{sid}", timeout=15)
    assert r.status_code == 200


# ---- Ressources ----
def test_ressources_crud(client, seeded):
    formation = seeded[0]
    payload = {"titre": "TEST_Res", "type": "cours", "formation_id": formation["id"],
               "url": "https://x", "description": "desc"}
    r = client.post(f"{API}/ressources", json=payload, timeout=15)
    assert r.status_code == 200
    rid = r.json()["id"]

    r = client.get(f"{API}/ressources", timeout=15)
    assert r.status_code == 200
    assert any(x["id"] == rid for x in r.json())

    r = client.get(f"{API}/ressources?formation_id={formation['id']}", timeout=15)
    assert r.status_code == 200
    assert all(x["formation_id"] == formation["id"] for x in r.json())

    r = client.delete(f"{API}/ressources/{rid}", timeout=15)
    assert r.status_code == 200


# ---- Dashboard ----
def test_dashboard_stats(client, seeded):
    r = client.get(f"{API}/dashboard/stats", timeout=15)
    assert r.status_code == 200
    data = r.json()
    for k in ("total_apprenants_actifs", "a_jour", "leger_retard", "en_retard",
              "formations", "prochaines_sessions"):
        assert k in data
    assert isinstance(data["formations"], list)
    if data["formations"]:
        assert "progression_moyenne" in data["formations"][0]
        assert "code" in data["formations"][0]
