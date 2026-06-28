import json
import urllib.request

BASE = "http://localhost:8001/api"


def req(method, path, data=None):
    url = BASE + path
    body = json.dumps(data).encode() if data is not None else None
    r = urllib.request.Request(url, data=body, method=method,
                               headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r) as resp:
        return json.loads(resp.read().decode())


# 1) Nettoyage des données de démonstration
formations = req("GET", "/formations")
fmap = {f["code"]: f for f in formations}
apprenants = req("GET", "/apprenants")
demo_names = {"Camille", "Lucas", "Sofia"}
for a in apprenants:
    if a["prenom"] in demo_names:
        req("DELETE", f"/apprenants/{a['id']}")
for r in req("GET", "/ressources"):
    if r["titre"] in ("Modèle de courrier professionnel", "Quiz - communication écrite"):
        req("DELETE", f"/ressources/{r['id']}")
for s in req("GET", "/sessions"):
    if s["titre"] == "Atelier traitement de texte avancé":
        req("DELETE", f"/sessions/{s['id']}")

# 2) Liens Google Drive par formation
DRIVE = {
    "SAMA": "https://drive.google.com/drive/folders/1tGU_u1rXyR0gzf8fhF0iqF1AWX6vXlw4?usp=drive_link",
    "SA": "https://drive.google.com/drive/folders/1V6s1invkTMxvsTAiJs6f-CvPBS2NzY9r?usp=drive_link",
    "SC": "https://drive.google.com/drive/folders/1OVSTd2KIFguN7uar4tHYpIf_bvBa4QCp?usp=drive_link",
}
for code, url in DRIVE.items():
    if code in fmap:
        req("PUT", f"/formations/{fmap[code]['id']}", {"drive_url": url})

# 3) Apprenantes
def fid(code):
    return fmap[code]["id"]

learners = [
    # SAMA
    dict(nom="MENDRE", prenom="Katerina", formation_id=fid("SAMA"), date_entree="2026-01-19", date_sortie_prevue="2027-01-27", jours_presence=["mardi", "jeudi"], notes="Alternance mardi/jeudi."),
    dict(nom="PELLEGRINO", prenom="Paloma", formation_id=fid("SAMA"), date_entree="2025-11-04", date_sortie_prevue="2026-11-04", jours_presence=["mardi", "jeudi"], notes="Alternance mardi/jeudi."),
    dict(nom="TRUMEAU", prenom="Chloé", formation_id=fid("SAMA"), date_entree="2026-04-07", date_sortie_prevue="2027-05-30", jours_presence=["mardi", "jeudi"], notes="Alternance mardi/jeudi."),
    dict(nom="RINGOT", prenom="Marie", formation_id=fid("SAMA"), date_entree="2026-07-02", date_sortie_prevue="2027-12-15", jours_presence=["mardi"], notes="Alternance 1 seul jour NON DÉFINI (mardi OU jeudi) — à préciser."),
    dict(nom="BOLLARO", prenom="Justine", formation_id=fid("SAMA"), date_entree="2025-09-11", date_sortie_prevue="2026-09-11", jours_presence=["mardi", "jeudi"], notes="Fin de parcours — révision, tout a été vu.", _revision=True),
    # SA
    dict(nom="FERRARA", prenom="Sara", formation_id=fid("SA"), date_entree="2026-02-24", date_sortie_prevue="2027-06-09", jours_presence=["mardi", "jeudi"], notes="Alternance mardi/jeudi."),
    dict(nom="DIERENDONCK", prenom="Manon", formation_id=fid("SA"), date_entree="2025-08-14", date_sortie_prevue="2026-08-14", jours_presence=["mardi", "jeudi"], notes="Fin de parcours — révision, tout a été vu.", _revision=True),
    # SC
    dict(nom="ROYER", prenom="Emma", formation_id=fid("SC"), date_entree="2026-06-11", date_sortie_prevue="2027-06-23", jours_presence=["mardi", "jeudi"], notes="Alternance mardi/jeudi."),
    dict(nom="COUR", prenom="Christelle", formation_id=fid("SC"), date_entree="2026-06-01", date_sortie_prevue="2027-01-13", jours_presence=["jeudi"], absences=[{"debut": "2026-10-05", "fin": "2026-10-30", "motif": "Stage"}], notes="Initial — uniquement le jeudi."),
    dict(nom="MIGNEREY", prenom="Pauline", formation_id=fid("SC"), date_entree="2025-09-04", date_sortie_prevue="2026-09-04", jours_presence=["mardi", "jeudi"], notes="Fin de parcours — révision, tout a été vu.", _revision=True),
    dict(nom="JEANNOT", prenom="Savannah", formation_id=fid("SC"), date_entree="2025-09-11", date_sortie_prevue="2026-09-11", jours_presence=["mardi", "jeudi"], notes="Fin de parcours — révision, tout a été vu.", _revision=True),
]

# compétences par formation (pour marquer révision = tout acquis)
comps_by_formation = {}
for code in ("SAMA", "SA", "SC"):
    f = req("GET", f"/formations/{fid(code)}")
    comps_by_formation[fid(code)] = [c["id"] for b in f["blocs"] for c in b["competences"]]

existing = {(a["nom"], a["prenom"]) for a in req("GET", "/apprenants")}
created = 0
for lo in learners:
    revision = lo.pop("_revision", False)
    if (lo["nom"], lo["prenom"]) in existing:
        continue
    a = req("POST", "/apprenants", lo)
    created += 1
    if revision:
        for cid in comps_by_formation.get(lo["formation_id"], []):
            req("PUT", f"/apprenants/{a['id']}/progression", {"competence_id": cid, "statut": "acquis"})

print(f"Apprenantes créées: {created}")

# 4) Ressources : dossiers Drive principaux par formation
res_existing = {r["titre"] for r in req("GET", "/ressources")}
for code in ("SAMA", "SA", "SC"):
    titre = f"Dossier Drive — {fmap[code]['intitule']}"
    if titre in res_existing:
        continue
    req("POST", "/ressources", {
        "titre": titre, "type": "document", "formation_id": fid(code),
        "drive_url": DRIVE[code],
        "description": "Dossier Google Drive contenant l'ensemble des supports de la formation.",
    })

print("Ressources Drive créées.")
print("Total apprenants:", len(req("GET", "/apprenants")))
