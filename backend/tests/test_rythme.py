"""Tests for iteration 3 - rythme (jours_presence) + formation.jours_cibles"""
import os
import pytest
import requests
from datetime import date, timedelta

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://staggered-progress.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def seeded(session):
    session.post(f"{API}/seed")
    formations = session.get(f"{API}/formations").json()
    assert len(formations) >= 1
    return formations


@pytest.fixture(scope="module")
def sama(seeded):
    f = next((x for x in seeded if x["code"] == "SAMA"), seeded[0])
    return f


def _cleanup(session, ids):
    for i in ids:
        try:
            session.delete(f"{API}/apprenants/{i}")
        except Exception:
            pass


# --- Formation jours_cibles ---
class TestFormationJoursCibles:
    def test_list_formations_has_jours_cibles(self, seeded):
        for f in seeded:
            assert "jours_cibles" in f
            assert isinstance(f["jours_cibles"], int)
        # SAMA seed = 90
        sama = next((x for x in seeded if x["code"] == "SAMA"), None)
        if sama:
            assert sama["jours_cibles"] == 90

    def test_update_formation_jours_cibles_persists(self, session, sama):
        original = sama["jours_cibles"]
        # Update to 60
        r = session.put(f"{API}/formations/{sama['id']}", json={"jours_cibles": 60})
        assert r.status_code == 200
        assert r.json()["jours_cibles"] == 60

        # GET verify
        r2 = session.get(f"{API}/formations/{sama['id']}")
        assert r2.status_code == 200
        assert r2.json()["jours_cibles"] == 60

        # Restore
        session.put(f"{API}/formations/{sama['id']}", json={"jours_cibles": original})


# --- Apprenants rythme ---
class TestApprenantRythme:
    @pytest.fixture(scope="class")
    def date_entree_60d_ago(self):
        return (date.today() - timedelta(days=60)).isoformat()

    def test_create_2j_vs_1j_metrics(self, session, sama, date_entree_60d_ago):
        ids = []
        try:
            # 2 jours/semaine (mardi+jeudi)
            r1 = session.post(f"{API}/apprenants", json={
                "nom": "TEST_2J", "prenom": "Alice",
                "formation_id": sama["id"],
                "date_entree": date_entree_60d_ago,
                "jours_presence": ["mardi", "jeudi"],
            })
            assert r1.status_code == 200, r1.text
            a2 = r1.json()
            ids.append(a2["id"])

            # 1 jour/semaine (mardi seul)
            r2 = session.post(f"{API}/apprenants", json={
                "nom": "TEST_1J", "prenom": "Bob",
                "formation_id": sama["id"],
                "date_entree": date_entree_60d_ago,
                "jours_presence": ["mardi"],
            })
            assert r2.status_code == 200, r2.text
            a1 = r2.json()
            ids.append(a1["id"])

            m2 = a2["metrics"]
            m1 = a1["metrics"]

            # jours_suivis 2j approx 2x 1j
            assert m1["jours_suivis"] >= 1
            assert m2["jours_suivis"] >= m1["jours_suivis"] * 1.5  # ~2x mais tolérance
            assert m2["pct_attendu"] > m1["pct_attendu"]
            # jours_par_semaine deduction
            assert m1["jours_par_semaine"] == 1
            assert m2["jours_par_semaine"] == 2
            # jours_cibles from formation (re-fetch in case modified by another test)
            current_sama = session.get(f"{API}/formations/{sama['id']}").json()
            assert m1["jours_cibles"] == current_sama["jours_cibles"]
            # pct_attendu = round(jours_suivis/jours_cibles*100), bounded 0-100
            for m in (m1, m2):
                assert 0 <= m["pct_attendu"] <= 100
                expected = max(0, min(100, round((m["jours_suivis"] / m["jours_cibles"]) * 100)))
                assert m["pct_attendu"] == expected

            # jours_presence echoed
            assert m1["jours_presence"] == ["mardi"]
            assert m2["jours_presence"] == ["mardi", "jeudi"]
        finally:
            _cleanup(session, ids)

    def test_count_mardis_jeudis_60d(self, session, sama, date_entree_60d_ago):
        """Compte manuellement les mardis+jeudis entre date_entree et today et compare."""
        d_entree = date.fromisoformat(date_entree_60d_ago)
        today = date.today()
        manual = 0
        cur = d_entree
        while cur <= today:
            if cur.weekday() in (1, 3):
                manual += 1
            cur += timedelta(days=1)

        r = session.post(f"{API}/apprenants", json={
            "nom": "TEST_COUNT", "prenom": "X",
            "formation_id": sama["id"],
            "date_entree": date_entree_60d_ago,
            "jours_presence": ["mardi", "jeudi"],
        })
        assert r.status_code == 200
        try:
            assert r.json()["metrics"]["jours_suivis"] == manual
        finally:
            _cleanup(session, [r.json()["id"]])

    def test_update_jours_presence_recomputes(self, session, sama, date_entree_60d_ago):
        r = session.post(f"{API}/apprenants", json={
            "nom": "TEST_UPD", "prenom": "Carla",
            "formation_id": sama["id"],
            "date_entree": date_entree_60d_ago,
            "jours_presence": ["mardi", "jeudi"],
        })
        assert r.status_code == 200
        a = r.json()
        try:
            old_suivis = a["metrics"]["jours_suivis"]
            # PUT to only mardi
            u = session.put(f"{API}/apprenants/{a['id']}", json={"jours_presence": ["mardi"]})
            assert u.status_code == 200
            new_m = u.json()["metrics"]
            assert new_m["jours_presence"] == ["mardi"]
            assert new_m["jours_par_semaine"] == 1
            assert new_m["jours_suivis"] < old_suivis
            # GET to confirm persisted
            g = session.get(f"{API}/apprenants/{a['id']}").json()
            assert g["jours_presence"] == ["mardi"]
            assert g["metrics"]["jours_suivis"] == new_m["jours_suivis"]
        finally:
            _cleanup(session, [a["id"]])

    def test_retrocompat_no_jours_presence_field(self, session, sama, date_entree_60d_ago):
        """Insert apprenant directement via API mais retire jours_presence via PUT->None impossible.
        Au lieu, on simule un doc legacy : on n'envoie pas jours_presence à la création (default ['mardi','jeudi']).
        Pour tester la rétrocompat réelle (champ absent en DB), on update vers liste vide n'est pas possible (default vide=valide).
        On vérifie au minimum qu'absence d'envoi à la création applique défaut mardi+jeudi."""
        r = session.post(f"{API}/apprenants", json={
            "nom": "TEST_LEGACY", "prenom": "Dora",
            "formation_id": sama["id"],
            "date_entree": date_entree_60d_ago,
        })
        assert r.status_code == 200
        a = r.json()
        try:
            assert a["jours_presence"] == ["mardi", "jeudi"]
            assert a["metrics"]["jours_presence"] == ["mardi", "jeudi"]
            assert a["metrics"]["jours_suivis"] > 0
        finally:
            _cleanup(session, [a["id"]])

    def test_jours_cibles_change_affects_pct_attendu(self, session, sama, date_entree_60d_ago):
        # Create apprenant
        r = session.post(f"{API}/apprenants", json={
            "nom": "TEST_CIBLES", "prenom": "Eva",
            "formation_id": sama["id"],
            "date_entree": date_entree_60d_ago,
            "jours_presence": ["mardi", "jeudi"],
        })
        assert r.status_code == 200
        a = r.json()
        original_cibles = sama["jours_cibles"]
        try:
            pct_initial = a["metrics"]["pct_attendu"]
            # Halve jours_cibles -> pct_attendu should double (cap 100)
            session.put(f"{API}/formations/{sama['id']}", json={"jours_cibles": max(1, original_cibles // 2)})
            g = session.get(f"{API}/apprenants/{a['id']}").json()
            new_pct = g["metrics"]["pct_attendu"]
            assert new_pct >= pct_initial
        finally:
            session.put(f"{API}/formations/{sama['id']}", json={"jours_cibles": original_cibles})
            _cleanup(session, [a["id"]])
