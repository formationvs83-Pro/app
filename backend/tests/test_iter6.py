"""Iteration 6 backend tests: absences, drive_url (formation+ressource), recommandations.formation_drive_url, révision=100%."""
import os
import pytest
import requests
from datetime import date

BASE_URL = os.environ['REACT_APP_BACKEND_URL'].rstrip('/')
API = f"{BASE_URL}/api"

REVISION_LASTNAMES = {"BOLLARO", "DIERENDONCK", "MIGNEREY", "JEANNOT"}


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


@pytest.fixture(scope="module")
def apprenants(s):
    r = s.get(f"{API}/apprenants")
    assert r.status_code == 200
    return r.json()


@pytest.fixture(scope="module")
def formations(s):
    r = s.get(f"{API}/formations")
    assert r.status_code == 200
    return r.json()


# ----- Drive URL on formations -----
def test_formations_have_drive_url(formations):
    for code in ("SAMA", "SA", "SC"):
        f = next((x for x in formations if x["code"] == code), None)
        assert f is not None, f"Formation {code} missing"
        assert f.get("drive_url"), f"{code} drive_url missing: {f.get('drive_url')}"
        assert f["drive_url"].startswith("http"), f["drive_url"]


def test_formation_drive_url_put_persists(s, formations):
    f = next(x for x in formations if x["code"] == "SAMA")
    original = f.get("drive_url", "")
    new_url = "https://drive.google.com/drive/folders/TEST_iter6_xyz"
    r = s.put(f"{API}/formations/{f['id']}", json={"drive_url": new_url})
    assert r.status_code == 200
    assert r.json()["drive_url"] == new_url
    # Verify persistence
    r2 = s.get(f"{API}/formations/{f['id']}")
    assert r2.json()["drive_url"] == new_url
    # Restore
    s.put(f"{API}/formations/{f['id']}", json={"drive_url": original})


# ----- Drive URL on ressources -----
def test_ressource_drive_url_create_and_get(s, formations):
    f = next(x for x in formations if x["code"] == "SC")
    payload = {
        "titre": "TEST_iter6_ressource",
        "type": "document",
        "formation_id": f["id"],
        "drive_url": "https://drive.google.com/drive/folders/TEST_RES",
    }
    r = s.post(f"{API}/ressources", json=payload)
    assert r.status_code == 200, r.text
    created = r.json()
    rid = created["id"]
    assert created["drive_url"] == payload["drive_url"]
    try:
        # Verify via list
        rl = s.get(f"{API}/ressources").json()
        found = next((x for x in rl if x["id"] == rid), None)
        assert found and found["drive_url"] == payload["drive_url"]
        # PUT updates drive_url
        upd = {**payload, "drive_url": "https://drive.google.com/drive/folders/TEST_RES_UPD"}
        r2 = s.put(f"{API}/ressources/{rid}", json=upd)
        assert r2.status_code == 200
        assert r2.json()["drive_url"] == upd["drive_url"]
    finally:
        s.delete(f"{API}/ressources/{rid}")


# ----- Recommandations exposes formation_drive_url -----
def test_recommandations_returns_drive_url(s, apprenants):
    # pick any apprenant
    a = apprenants[0]
    r = s.get(f"{API}/apprenants/{a['id']}/recommandations")
    assert r.status_code == 200
    data = r.json()
    assert "formation_drive_url" in data
    assert "formation_intitule" in data
    assert isinstance(data["formation_drive_url"], str)
    # for known formations the URL should be set
    if a["formation"] and a["formation"]["code"] in ("SAMA", "SA", "SC"):
        assert data["formation_drive_url"].startswith("http")


# ----- Absences persistence + impact on jours_suivis -----
def test_cour_christelle_absence_persists_and_metrics(s, apprenants):
    cour = next((a for a in apprenants if a["nom"].upper() == "COUR" and a["prenom"].lower().startswith("christ")), None)
    assert cour is not None, "COUR Christelle introuvable"
    detail = s.get(f"{API}/apprenants/{cour['id']}").json()
    # jours_presence should include jeudi only (per spec)
    assert "jeudi" in detail["jours_presence"]
    jours_suivis_before = detail["metrics"]["jours_suivis"]

    # PUT absence 2026-10-05 -> 2026-10-30
    absences = [{"debut": "2026-10-05", "fin": "2026-10-30", "motif": "Stage"}]
    r = s.put(f"{API}/apprenants/{cour['id']}", json={"absences": absences})
    assert r.status_code == 200, r.text
    after = r.json()
    # absences echoed
    got = s.get(f"{API}/apprenants/{cour['id']}").json()
    assert len(got.get("absences", [])) == 1
    assert got["absences"][0]["debut"] == "2026-10-05"
    assert got["absences"][0]["fin"] == "2026-10-30"
    assert got["absences"][0]["motif"] == "Stage"

    # Today=juin 2026 → l'absence d'oct est future, jours_suivis ne devrait PAS bouger
    today = date.today()
    if today < date(2026, 10, 5):
        assert after["metrics"]["jours_suivis"] == jours_suivis_before, \
            f"Future absence should not change jours_suivis ({after['metrics']['jours_suivis']} vs {jours_suivis_before})"
    else:
        # 4 jeudis dans la plage 05-30 oct 2026 (8,15,22,29) déduits
        assert after["metrics"]["jours_suivis"] <= jours_suivis_before

    # Vérifie impact direct: ajouter absence couvrant tout juin 2026 doit baisser jours_suivis
    r2 = s.put(f"{API}/apprenants/{cour['id']}",
               json={"absences": [{"debut": "2026-06-01", "fin": "2026-06-30", "motif": "TEST"}]})
    assert r2.status_code == 200
    js_after = r2.json()["metrics"]["jours_suivis"]
    assert js_after < jours_suivis_before, f"Past absence must reduce jours_suivis ({js_after} vs {jours_suivis_before})"

    # Restore: remove absences
    s.put(f"{API}/apprenants/{cour['id']}", json={"absences": []})


# ----- Révision = 100% pour les 4 apprenantes en fin de parcours -----
def test_revision_apprenantes_at_100(s, apprenants):
    found = [a for a in apprenants if a["nom"].upper() in REVISION_LASTNAMES]
    assert len(found) == 4, f"Expected 4 révision learners, got {len(found)}: {[a['nom'] for a in found]}"
    for a in found:
        assert a["metrics"]["pct_reel"] == 100, f"{a['nom']} pct_reel={a['metrics']['pct_reel']}"
        assert a["metrics"]["etat"] == "a_jour", f"{a['nom']} etat={a['metrics']['etat']}"
        # all competences acquises
        assert a["metrics"]["competences_acquises"] == a["metrics"]["total_competences"], \
            f"{a['nom']} {a['metrics']['competences_acquises']}/{a['metrics']['total_competences']}"


# ----- Dashboard lists all real apprenants -----
def test_apprenants_count(apprenants):
    # 11 real apprenantes per request
    assert len(apprenants) >= 11, f"Expected >=11 apprenants, got {len(apprenants)}"
