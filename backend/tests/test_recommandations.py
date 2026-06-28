"""Tests for the new ressources<->competences linking + GET /apprenants/{id}/recommandations endpoint."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    # fallback from frontend env file
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().strip('"')
                break
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def sama(session):
    """Return SAMA formation doc"""
    r = session.get(f"{API}/formations")
    assert r.status_code == 200
    for f in r.json():
        if f["code"] == "SAMA":
            return f
    pytest.skip("SAMA not seeded")


@pytest.fixture(scope="module")
def created_ids():
    # registry to cleanup
    return {"apprenants": [], "ressources": []}


@pytest.fixture(scope="module", autouse=True)
def cleanup(session, created_ids):
    yield
    for aid in created_ids["apprenants"]:
        session.delete(f"{API}/apprenants/{aid}")
    for rid in created_ids["ressources"]:
        session.delete(f"{API}/ressources/{rid}")


def _new_apprenant(session, created_ids, sama):
    r = session.post(f"{API}/apprenants", json={
        "nom": "TEST_Reco",
        "prenom": "Sofia",
        "formation_id": sama["id"],
        "date_entree": "2025-09-01",
        "statut": "actif",
    })
    assert r.status_code == 200, r.text
    a = r.json()
    created_ids["apprenants"].append(a["id"])
    return a


def test_health(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200


def test_recommandations_with_competence_linked_ressource(session, sama, created_ids):
    a = _new_apprenant(session, created_ids, sama)
    bloc = sama["blocs"][0]
    comp = bloc["competences"][0]  # e.g. C1.1

    # create a resource linked to comp
    r = session.post(f"{API}/ressources", json={
        "titre": "TEST_modele_courrier",
        "type": "document",
        "formation_id": sama["id"],
        "bloc_id": bloc["id"],
        "competence_id": comp["id"],
    })
    assert r.status_code == 200, r.text
    res = r.json()
    created_ids["ressources"].append(res["id"])

    # GET recommendations
    rr = session.get(f"{API}/apprenants/{a['id']}/recommandations")
    assert rr.status_code == 200
    data = rr.json()
    assert "competences" in data and "total_supports" in data
    # find the competence
    matching = [c for c in data["competences"] if c["competence_id"] == comp["id"]]
    assert len(matching) == 1
    assert matching[0]["statut"] in ("non_demarre", "en_cours")
    assert any(rs["id"] == res["id"] for rs in matching[0]["ressources"])
    assert data["total_supports"] >= 1

    # Now mark as acquis -> disappears
    up = session.put(f"{API}/apprenants/{a['id']}/progression",
                     json={"competence_id": comp["id"], "statut": "acquis"})
    assert up.status_code == 200
    rr2 = session.get(f"{API}/apprenants/{a['id']}/recommandations").json()
    assert all(c["competence_id"] != comp["id"] for c in rr2["competences"])
    assert rr2["total_supports"] == data["total_supports"] - len(matching[0]["ressources"])


def test_recommandations_bloc_linked_ressource_appears_for_all_non_acquis_in_bloc(session, sama, created_ids):
    a = _new_apprenant(session, created_ids, sama)
    bloc = sama["blocs"][1] if len(sama["blocs"]) > 1 else sama["blocs"][0]
    comps = bloc["competences"]
    assert len(comps) >= 2

    # bloc-only ressource (no competence_id)
    r = session.post(f"{API}/ressources", json={
        "titre": "TEST_bloc_only_support",
        "type": "cours",
        "formation_id": sama["id"],
        "bloc_id": bloc["id"],
        "competence_id": None,
    })
    assert r.status_code == 200
    res = r.json()
    created_ids["ressources"].append(res["id"])

    data = session.get(f"{API}/apprenants/{a['id']}/recommandations").json()
    # every comp of this bloc (non acquis) must contain this ressource
    bloc_comp_ids = {c["id"] for c in comps}
    reco_comps = [c for c in data["competences"] if c["competence_id"] in bloc_comp_ids]
    assert len(reco_comps) == len(bloc_comp_ids)
    for c in reco_comps:
        assert any(rs["id"] == res["id"] for rs in c["ressources"])

    # Acquire one -> disappears for that one only
    target = comps[0]["id"]
    session.put(f"{API}/apprenants/{a['id']}/progression",
                json={"competence_id": target, "statut": "acquis"})
    data2 = session.get(f"{API}/apprenants/{a['id']}/recommandations").json()
    remaining = [c for c in data2["competences"] if c["competence_id"] in bloc_comp_ids]
    assert all(c["competence_id"] != target for c in remaining)
    assert len(remaining) == len(bloc_comp_ids) - 1


def test_recommandations_sorting_en_cours_before_non_demarre(session, sama, created_ids):
    a = _new_apprenant(session, created_ids, sama)
    bloc = sama["blocs"][0]
    c1, c2 = bloc["competences"][0], bloc["competences"][1]
    # link a resource to each
    for c in (c1, c2):
        r = session.post(f"{API}/ressources", json={
            "titre": f"TEST_sort_{c['code']}",
            "type": "quiz",
            "formation_id": sama["id"],
            "bloc_id": bloc["id"],
            "competence_id": c["id"],
        })
        created_ids["ressources"].append(r.json()["id"])
    # set c2 -> en_cours, c1 stays non_demarre
    session.put(f"{API}/apprenants/{a['id']}/progression",
                json={"competence_id": c2["id"], "statut": "en_cours"})
    data = session.get(f"{API}/apprenants/{a['id']}/recommandations").json()
    # locate first en_cours and first non_demarre in returned order, within our subset
    seq = [c for c in data["competences"] if c["competence_id"] in (c1["id"], c2["id"])]
    assert len(seq) == 2
    assert seq[0]["competence_id"] == c2["id"]
    assert seq[0]["statut"] == "en_cours"
    assert seq[1]["statut"] == "non_demarre"


def test_acquis_never_in_recommandations(session, sama, created_ids):
    a = _new_apprenant(session, created_ids, sama)
    comp = sama["blocs"][0]["competences"][2]
    r = session.post(f"{API}/ressources", json={
        "titre": "TEST_never_show",
        "type": "lien",
        "formation_id": sama["id"],
        "bloc_id": sama["blocs"][0]["id"],
        "competence_id": comp["id"],
    })
    created_ids["ressources"].append(r.json()["id"])
    session.put(f"{API}/apprenants/{a['id']}/progression",
                json={"competence_id": comp["id"], "statut": "acquis"})
    data = session.get(f"{API}/apprenants/{a['id']}/recommandations").json()
    assert all(c["competence_id"] != comp["id"] for c in data["competences"])


def test_recommandations_404_for_unknown_apprenant(session):
    r = session.get(f"{API}/apprenants/does-not-exist/recommandations")
    assert r.status_code == 404
