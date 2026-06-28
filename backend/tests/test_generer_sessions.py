"""Tests for POST /api/sessions/generer (recurring session generation)."""
import os
import uuid
import pytest
import requests
from datetime import date

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    # fallback: read frontend/.env
    try:
        with open('/app/frontend/.env') as fh:
            for line in fh:
                if line.startswith('REACT_APP_BACKEND_URL='):
                    BASE_URL = line.split('=', 1)[1].strip().rstrip('/')
    except Exception:
        pass

API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def created_ids():
    ids = []
    yield ids
    # teardown - cleanup all created TEST sessions
    for sid in ids:
        try:
            requests.delete(f"{API}/sessions/{sid}", timeout=10)
        except Exception:
            pass


def _cleanup_by_titre(titre):
    sessions = requests.get(f"{API}/sessions", timeout=15).json()
    for s in sessions:
        if s.get("titre") == titre:
            requests.delete(f"{API}/sessions/{s['id']}", timeout=10)


def test_generation_basic_aout_dec_2026(created_ids):
    """2026-08-01 -> 2026-12-31 mardi+jeudi : created=35, skipped_closed=9 (manual check)."""
    titre = f"TEST_GEN_{uuid.uuid4().hex[:6]}"
    _cleanup_by_titre(titre)
    payload = {
        "titre": titre, "type": "cours", "formation_id": None,
        "lieu": "Salle A", "heure_debut": "09:00", "heure_fin": "16:30",
        "jours": ["mardi", "jeudi"],
        "date_debut": "2026-08-01", "date_fin": "2026-12-31",
        "exclure_feries_fermetures": True,
    }
    r = requests.post(f"{API}/sessions/generer", json=payload, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["created"] == 35, f"expected 35, got {data}"
    assert data["skipped_closed"] == 9, f"expected 9, got {data}"
    assert data["skipped_existing"] == 0

    # Track new ids for cleanup
    sessions = requests.get(f"{API}/sessions", timeout=15).json()
    new_ids = [s["id"] for s in sessions if s.get("titre") == titre]
    assert len(new_ids) == 35
    created_ids.extend(new_ids)

    # Validate fields on one
    s0 = next(s for s in sessions if s.get("titre") == titre)
    assert s0["heure_debut"] == "09:00"
    assert s0["heure_fin"] == "16:30"
    assert s0["lieu"] == "Salle A"
    assert s0["type"] == "cours"
    # Date format ISO YYYY-MM-DD
    assert len(s0["date"]) == 10 and s0["date"][4] == "-"

    # Verify no session falls on a closed day (Aug 17-31 or Dec 17-31 or holiday)
    for s in sessions:
        if s.get("titre") != titre:
            continue
        d = s["date"]
        m = int(d[5:7]); day = int(d[8:10])
        assert not (m == 8 and day >= 17), f"created on closed Aug day: {d}"
        assert not (m == 12 and day >= 17), f"created on closed Dec day: {d}"
        assert d != "2026-08-15", "Assomption should be skipped"
        assert d != "2026-11-11", "Armistice should be skipped"


def test_idempotence(created_ids):
    """Same generation a 2nd time -> created=0, skipped_existing=35."""
    titre = f"TEST_IDEM_{uuid.uuid4().hex[:6]}"
    _cleanup_by_titre(titre)
    payload = {
        "titre": titre, "type": "cours",
        "jours": ["mardi", "jeudi"],
        "date_debut": "2026-08-01", "date_fin": "2026-12-31",
        "exclure_feries_fermetures": True,
    }
    r1 = requests.post(f"{API}/sessions/generer", json=payload, timeout=30)
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["created"] == 35
    assert d1["skipped_existing"] == 0

    r2 = requests.post(f"{API}/sessions/generer", json=payload, timeout=30)
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["created"] == 0, f"expected idempotent, got {d2}"
    assert d2["skipped_existing"] == 35
    assert d2["skipped_closed"] == 9

    # cleanup
    sessions = requests.get(f"{API}/sessions", timeout=15).json()
    for s in sessions:
        if s.get("titre") == titre:
            created_ids.append(s["id"])


def test_validation_date_fin_avant_debut():
    payload = {
        "titre": "TEST_BAD",
        "jours": ["mardi"],
        "date_debut": "2026-09-01", "date_fin": "2026-08-01",
    }
    r = requests.post(f"{API}/sessions/generer", json=payload, timeout=10)
    assert r.status_code == 400


def test_validation_jours_vide():
    payload = {
        "titre": "TEST_BAD",
        "jours": [],
        "date_debut": "2026-08-01", "date_fin": "2026-08-31",
    }
    r = requests.post(f"{API}/sessions/generer", json=payload, timeout=10)
    assert r.status_code == 400


def test_validation_plage_trop_large():
    payload = {
        "titre": "TEST_BAD",
        "jours": ["mardi"],
        "date_debut": "2024-01-01", "date_fin": "2027-01-01",  # > 800j
    }
    r = requests.post(f"{API}/sessions/generer", json=payload, timeout=10)
    assert r.status_code == 400


def test_generated_sessions_listed_correctly(created_ids):
    """Verify created sessions appear in GET /api/sessions with correct fields."""
    titre = f"TEST_LIST_{uuid.uuid4().hex[:6]}"
    _cleanup_by_titre(titre)
    payload = {
        "titre": titre, "type": "atelier", "lieu": "Salle B",
        "heure_debut": "10:00", "heure_fin": "12:00",
        "jours": ["mardi"],
        "date_debut": "2026-03-01", "date_fin": "2026-03-31",
        "exclure_feries_fermetures": True,
    }
    r = requests.post(f"{API}/sessions/generer", json=payload, timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert data["created"] >= 4  # March 2026 has 5 Tuesdays (3,10,17,24,31)

    sessions = requests.get(f"{API}/sessions", timeout=15).json()
    mine = [s for s in sessions if s.get("titre") == titre]
    assert len(mine) == data["created"]
    for s in mine:
        assert s["type"] == "atelier"
        assert s["lieu"] == "Salle B"
        assert s["heure_debut"] == "10:00"
        assert s["heure_fin"] == "12:00"
        # All should be Tuesdays
        d = date.fromisoformat(s["date"])
        assert d.weekday() == 1
        created_ids.append(s["id"])
