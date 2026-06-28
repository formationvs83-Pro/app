"""Iteration 5: bilan PDF + apprenant_ids dans sessions."""
import os
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    # Fallback to frontend env file
    from pathlib import Path
    for line in Path('/app/frontend/.env').read_text().splitlines():
        if line.startswith('REACT_APP_BACKEND_URL='):
            BASE_URL = line.split('=', 1)[1].strip().rstrip('/')


@pytest.fixture(scope="module")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def seed_data(api):
    # Ensure formations exist
    api.post(f"{BASE_URL}/api/seed")
    formations = api.get(f"{BASE_URL}/api/formations").json()
    assert formations, "Aucune formation"
    apprenants = api.get(f"{BASE_URL}/api/apprenants").json()
    assert apprenants, "Aucun apprenant - vérifier seed"
    return {"formation": formations[0], "apprenants": apprenants}


# ----- Bilan PDF -----
class TestBilanPdf:
    def test_pdf_existing_apprenant(self, api, seed_data):
        ap = seed_data["apprenants"][0]
        r = api.get(f"{BASE_URL}/api/apprenants/{ap['id']}/bilan.pdf")
        assert r.status_code == 200, r.text
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert len(r.content) > 1024, f"PDF too small: {len(r.content)} bytes"
        assert r.content[:4] == b"%PDF", "Invalid PDF header"

    def test_pdf_unknown_apprenant(self, api):
        r = api.get(f"{BASE_URL}/api/apprenants/nonexistent-id-xyz/bilan.pdf")
        assert r.status_code == 404


# ----- Sessions avec apprenant_ids -----
class TestSessionAttendees:
    created_ids = []

    def test_post_session_with_apprenant_ids(self, api, seed_data):
        aps = seed_data["apprenants"][:2]
        ids = [a["id"] for a in aps]
        payload = {
            "titre": "TEST_iter5_session",
            "date": "2026-09-08",
            "type": "cours",
            "apprenant_ids": ids,
        }
        r = api.post(f"{BASE_URL}/api/sessions", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["apprenant_ids"] == ids
        self.__class__.created_ids.append(data["id"])

        # GET verifies persistence
        r2 = api.get(f"{BASE_URL}/api/sessions")
        assert r2.status_code == 200
        match = [s for s in r2.json() if s["id"] == data["id"]]
        assert match and match[0]["apprenant_ids"] == ids

    def test_put_session_updates_apprenant_ids(self, api, seed_data):
        # Create then update
        aps = seed_data["apprenants"]
        ids = [aps[0]["id"]]
        payload = {"titre": "TEST_iter5_put", "date": "2026-09-10", "type": "cours", "apprenant_ids": ids}
        r = api.post(f"{BASE_URL}/api/sessions", json=payload)
        sid = r.json()["id"]
        self.__class__.created_ids.append(sid)

        new_ids = [aps[1]["id"], aps[2]["id"]] if len(aps) >= 3 else [aps[1]["id"]]
        payload["apprenant_ids"] = new_ids
        r2 = api.put(f"{BASE_URL}/api/sessions/{sid}", json=payload)
        assert r2.status_code == 200, r2.text
        assert r2.json()["apprenant_ids"] == new_ids

        # Persistence
        r3 = api.get(f"{BASE_URL}/api/sessions").json()
        match = [s for s in r3 if s["id"] == sid][0]
        assert match["apprenant_ids"] == new_ids

    def test_generer_sessions_with_apprenant_ids(self, api, seed_data):
        ids = [seed_data["apprenants"][0]["id"]]
        payload = {
            "titre": "TEST_iter5_gen",
            "type": "cours",
            "jours": ["mardi"],
            "apprenant_ids": ids,
            "date_debut": "2026-10-06",
            "date_fin": "2026-10-20",
            "exclure_feries_fermetures": True,
        }
        r = api.post(f"{BASE_URL}/api/sessions/generer", json=payload)
        assert r.status_code == 200, r.text
        assert r.json().get("created", 0) >= 1

        # Vérifier que les séances créées contiennent apprenant_ids
        all_s = api.get(f"{BASE_URL}/api/sessions").json()
        gen_sessions = [s for s in all_s if s["titre"] == "TEST_iter5_gen"]
        assert gen_sessions
        for s in gen_sessions:
            assert s["apprenant_ids"] == ids
            self.__class__.created_ids.append(s["id"])

    def test_cleanup(self, api):
        # Nettoie aussi par titre au cas où
        all_s = api.get(f"{BASE_URL}/api/sessions").json()
        for s in all_s:
            if s.get("titre", "").startswith("TEST_iter5"):
                api.delete(f"{BASE_URL}/api/sessions/{s['id']}")
        # Vérifie suppression
        rem = [s for s in api.get(f"{BASE_URL}/api/sessions").json() if s.get("titre", "").startswith("TEST_iter5")]
        assert rem == []
