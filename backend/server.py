from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone, date, timedelta
from functools import lru_cache


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Pilotage Formation API")
api_router = APIRouter(prefix="/api")


# ----------------------------- Helpers -----------------------------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def clean(doc: dict) -> dict:
    doc.pop("_id", None)
    return doc


STATUTS_COMP = {"non_demarre", "en_cours", "acquis"}

WEEKDAY_MAP = {"lundi": 0, "mardi": 1, "mercredi": 2, "jeudi": 3, "vendredi": 4, "samedi": 5, "dimanche": 6}


def _easter(year: int) -> date:
    """Dimanche de Pâques (algorithme de Meeus/Butcher)."""
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = ((h + l - 7 * m + 114) % 31) + 1
    return date(year, month, day)


@lru_cache(maxsize=None)
def jours_feries_fr(year: int) -> frozenset:
    """Jours fériés nationaux français (fixes + mobiles)."""
    paques = _easter(year)
    return frozenset({
        date(year, 1, 1),    # Jour de l'an
        date(year, 5, 1),    # Fête du Travail
        date(year, 5, 8),    # Victoire 1945
        date(year, 7, 14),   # Fête nationale
        date(year, 8, 15),   # Assomption
        date(year, 11, 1),   # Toussaint
        date(year, 11, 11),  # Armistice
        date(year, 12, 25),  # Noël
        paques + timedelta(days=1),   # Lundi de Pâques
        paques + timedelta(days=39),  # Ascension
        paques + timedelta(days=50),  # Lundi de Pentecôte
    })


def est_ferme(d: date) -> bool:
    """École fermée : jours fériés FR + 15 derniers jours d'août + 15 derniers jours de décembre."""
    if d in jours_feries_fr(d.year):
        return True
    if d.month == 8 and d.day >= 17:
        return True
    if d.month == 12 and d.day >= 17:
        return True
    return False


def count_jours_presence(d_entree: date, d_today: date, jours: list, absences: list = None) -> int:
    """Compte les jours de cours réellement suivis (jours de présence), hors fermetures, jours fériés et absences individuelles."""
    targets = {WEEKDAY_MAP[j] for j in (jours or []) if j in WEEKDAY_MAP}
    if not targets or d_today < d_entree:
        return 0
    periods = []
    for a in (absences or []):
        ad = parse_date(a.get("debut"))
        af = parse_date(a.get("fin"))
        if ad and af:
            periods.append((ad, af))

    def in_absence(d):
        return any(ad <= d <= af for ad, af in periods)

    count = 0
    cur = d_entree
    while cur <= d_today:
        if cur.weekday() in targets and not est_ferme(cur) and not in_absence(cur):
            count += 1
        cur += timedelta(days=1)
    return count


# ----------------------------- Models -----------------------------
class Competence(BaseModel):
    id: str = Field(default_factory=new_id)
    titre: str
    code: Optional[str] = ""
    ordre: int = 0


class Bloc(BaseModel):
    id: str = Field(default_factory=new_id)
    titre: str
    code: Optional[str] = ""
    ordre: int = 0
    competences: List[Competence] = []


class Formation(BaseModel):
    id: str = Field(default_factory=new_id)
    code: str
    intitule: str
    description: Optional[str] = ""
    duree_mois: int = 12
    jours_cibles: int = 90
    couleur: Optional[str] = "#2D4A22"
    drive_url: Optional[str] = ""
    blocs: List[Bloc] = []
    created_at: str = Field(default_factory=now_iso)


class FormationCreate(BaseModel):
    code: str
    intitule: str
    description: Optional[str] = ""
    duree_mois: int = 12
    jours_cibles: int = 90
    couleur: Optional[str] = "#2D4A22"
    drive_url: Optional[str] = ""


class FormationUpdate(BaseModel):
    code: Optional[str] = None
    intitule: Optional[str] = None
    description: Optional[str] = None
    duree_mois: Optional[int] = None
    jours_cibles: Optional[int] = None
    couleur: Optional[str] = None
    drive_url: Optional[str] = None
    blocs: Optional[List[Bloc]] = None


class Apprenant(BaseModel):
    id: str = Field(default_factory=new_id)
    nom: str
    prenom: str
    email: Optional[str] = ""
    telephone: Optional[str] = ""
    formation_id: str
    date_entree: str  # ISO date YYYY-MM-DD
    date_sortie_prevue: Optional[str] = None
    jours_par_semaine: int = 2  # déduit de jours_presence
    jours_presence: List[str] = ["mardi", "jeudi"]  # parmi mardi / jeudi
    absences: List[dict] = []  # [{debut, fin, motif}]
    statut: str = "actif"  # actif | termine | abandon | suspendu
    notes: Optional[str] = ""
    progression: dict = {}  # competence_id -> {statut, date_maj}
    created_at: str = Field(default_factory=now_iso)


class ApprenantCreate(BaseModel):
    nom: str
    prenom: str
    email: Optional[str] = ""
    telephone: Optional[str] = ""
    formation_id: str
    date_entree: str
    date_sortie_prevue: Optional[str] = None
    jours_presence: List[str] = ["mardi", "jeudi"]
    absences: List[dict] = []
    statut: str = "actif"
    notes: Optional[str] = ""


class ApprenantUpdate(BaseModel):
    nom: Optional[str] = None
    prenom: Optional[str] = None
    email: Optional[str] = None
    telephone: Optional[str] = None
    formation_id: Optional[str] = None
    date_entree: Optional[str] = None
    date_sortie_prevue: Optional[str] = None
    jours_presence: Optional[List[str]] = None
    absences: Optional[List[dict]] = None
    statut: Optional[str] = None
    notes: Optional[str] = None


class ProgressionUpdate(BaseModel):
    competence_id: str
    statut: str


class Session(BaseModel):
    id: str = Field(default_factory=new_id)
    titre: str
    formation_id: Optional[str] = None
    date: str  # YYYY-MM-DD
    heure_debut: Optional[str] = ""
    heure_fin: Optional[str] = ""
    lieu: Optional[str] = ""
    type: Optional[str] = "cours"  # cours | evaluation | atelier | accompagnement
    apprenant_ids: List[str] = []
    notes: Optional[str] = ""
    created_at: str = Field(default_factory=now_iso)


class SessionCreate(BaseModel):
    titre: str
    formation_id: Optional[str] = None
    date: str
    heure_debut: Optional[str] = ""
    heure_fin: Optional[str] = ""
    lieu: Optional[str] = ""
    type: Optional[str] = "cours"
    apprenant_ids: List[str] = []
    notes: Optional[str] = ""


class Ressource(BaseModel):
    id: str = Field(default_factory=new_id)
    titre: str
    type: str = "cours"  # cours | exercice | quiz | document | lien
    formation_id: Optional[str] = None
    bloc_id: Optional[str] = None
    competence_id: Optional[str] = None
    url: Optional[str] = ""
    drive_url: Optional[str] = ""
    contenu: Optional[str] = ""
    description: Optional[str] = ""
    created_at: str = Field(default_factory=now_iso)


class RessourceCreate(BaseModel):
    titre: str
    type: str = "cours"
    formation_id: Optional[str] = None
    bloc_id: Optional[str] = None
    competence_id: Optional[str] = None
    url: Optional[str] = ""
    drive_url: Optional[str] = ""
    contenu: Optional[str] = ""
    description: Optional[str] = ""


# ----------------------------- Progression logic -----------------------------
def parse_date(s: Optional[str]) -> Optional[date]:
    if not s:
        return None
    try:
        return datetime.fromisoformat(s).date()
    except ValueError:
        try:
            return datetime.strptime(s[:10], "%Y-%m-%d").date()
        except ValueError:
            return None


def compute_metrics(apprenant: dict, formation: Optional[dict]) -> dict:
    competences = []
    if formation:
        for bloc in formation.get("blocs", []):
            for comp in bloc.get("competences", []):
                competences.append(comp["id"])
    total = len(competences)
    prog = apprenant.get("progression", {})
    acquis = sum(1 for cid in competences if prog.get(cid, {}).get("statut") == "acquis")
    en_cours = sum(1 for cid in competences if prog.get(cid, {}).get("statut") == "en_cours")
    pct_reel = round((acquis / total) * 100) if total else 0

    d_entree = parse_date(apprenant.get("date_entree"))
    jours_cibles = (formation.get("jours_cibles") if formation else 90) or 90
    jours_presence = apprenant.get("jours_presence")
    if not jours_presence:
        # rétro-compatibilité : déduit du nb de jours/semaine si présent, sinon mardi+jeudi
        jpw = apprenant.get("jours_par_semaine")
        jours_presence = ["mardi"] if jpw == 1 else ["mardi", "jeudi"]
    jps = len(jours_presence)
    pct_attendu = 0
    jours_ecoules = 0
    jours_suivis = 0
    if d_entree:
        today = date.today()
        jours_ecoules = max(0, (today - d_entree).days)
        jours_suivis = count_jours_presence(d_entree, today, jours_presence, apprenant.get("absences"))
        if jours_cibles > 0:
            pct_attendu = max(0, min(100, round((jours_suivis / jours_cibles) * 100)))

    ecart = pct_reel - pct_attendu
    if ecart >= -5:
        etat = "a_jour"
    elif ecart >= -20:
        etat = "leger_retard"
    else:
        etat = "retard"

    return {
        "total_competences": total,
        "competences_acquises": acquis,
        "competences_en_cours": en_cours,
        "pct_reel": pct_reel,
        "pct_attendu": pct_attendu,
        "ecart": ecart,
        "etat": etat,
        "jours_ecoules": jours_ecoules,
        "jours_suivis": jours_suivis,
        "jours_par_semaine": jps,
        "jours_presence": jours_presence,
        "jours_cibles": jours_cibles,
    }


# ----------------------------- Routes: Formations -----------------------------
@api_router.get("/")
async def root():
    return {"message": "Pilotage Formation API", "status": "ok"}


@api_router.get("/formations", response_model=List[Formation])
async def list_formations():
    docs = await db.formations.find().to_list(1000)
    docs = sorted([clean(d) for d in docs], key=lambda x: x.get("code", ""))
    return docs


@api_router.post("/formations", response_model=Formation)
async def create_formation(payload: FormationCreate):
    f = Formation(**payload.model_dump())
    await db.formations.insert_one(f.model_dump())
    return f


@api_router.get("/formations/{formation_id}", response_model=Formation)
async def get_formation(formation_id: str):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    return clean(doc)


@api_router.put("/formations/{formation_id}", response_model=Formation)
async def update_formation(formation_id: str, payload: FormationUpdate):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if updates:
        await db.formations.update_one({"id": formation_id}, {"$set": updates})
    doc = await db.formations.find_one({"id": formation_id})
    return clean(doc)


@api_router.delete("/formations/{formation_id}")
async def delete_formation(formation_id: str):
    await db.formations.delete_one({"id": formation_id})
    return {"deleted": True}


class BlocCreate(BaseModel):
    titre: str
    code: Optional[str] = ""


@api_router.post("/formations/{formation_id}/blocs", response_model=Formation)
async def add_bloc(formation_id: str, payload: BlocCreate):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    blocs = doc.get("blocs", [])
    bloc = Bloc(titre=payload.titre, code=payload.code or "", ordre=len(blocs))
    blocs.append(bloc.model_dump())
    await db.formations.update_one({"id": formation_id}, {"$set": {"blocs": blocs}})
    doc = await db.formations.find_one({"id": formation_id})
    return clean(doc)


@api_router.put("/formations/{formation_id}/blocs/{bloc_id}", response_model=Formation)
async def update_bloc(formation_id: str, bloc_id: str, payload: BlocCreate):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    for bloc in doc.get("blocs", []):
        if bloc["id"] == bloc_id:
            bloc["titre"] = payload.titre
            bloc["code"] = payload.code or ""
    await db.formations.update_one({"id": formation_id}, {"$set": {"blocs": doc["blocs"]}})
    return clean(doc)


@api_router.delete("/formations/{formation_id}/blocs/{bloc_id}", response_model=Formation)
async def delete_bloc(formation_id: str, bloc_id: str):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    doc["blocs"] = [b for b in doc.get("blocs", []) if b["id"] != bloc_id]
    await db.formations.update_one({"id": formation_id}, {"$set": {"blocs": doc["blocs"]}})
    return clean(doc)


class CompetenceCreate(BaseModel):
    titre: str
    code: Optional[str] = ""


@api_router.post("/formations/{formation_id}/blocs/{bloc_id}/competences", response_model=Formation)
async def add_competence(formation_id: str, bloc_id: str, payload: CompetenceCreate):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    for bloc in doc.get("blocs", []):
        if bloc["id"] == bloc_id:
            comps = bloc.setdefault("competences", [])
            comp = Competence(titre=payload.titre, code=payload.code or "", ordre=len(comps))
            comps.append(comp.model_dump())
    await db.formations.update_one({"id": formation_id}, {"$set": {"blocs": doc["blocs"]}})
    return clean(doc)


@api_router.put("/formations/{formation_id}/blocs/{bloc_id}/competences/{competence_id}", response_model=Formation)
async def update_competence(formation_id: str, bloc_id: str, competence_id: str, payload: CompetenceCreate):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    for bloc in doc.get("blocs", []):
        if bloc["id"] == bloc_id:
            for comp in bloc.get("competences", []):
                if comp["id"] == competence_id:
                    comp["titre"] = payload.titre
                    comp["code"] = payload.code or ""
    await db.formations.update_one({"id": formation_id}, {"$set": {"blocs": doc["blocs"]}})
    return clean(doc)


@api_router.delete("/formations/{formation_id}/blocs/{bloc_id}/competences/{competence_id}", response_model=Formation)
async def delete_competence(formation_id: str, bloc_id: str, competence_id: str):
    doc = await db.formations.find_one({"id": formation_id})
    if not doc:
        raise HTTPException(404, "Formation introuvable")
    for bloc in doc.get("blocs", []):
        if bloc["id"] == bloc_id:
            bloc["competences"] = [c for c in bloc.get("competences", []) if c["id"] != competence_id]
    await db.formations.update_one({"id": formation_id}, {"$set": {"blocs": doc["blocs"]}})
    return clean(doc)


# ----------------------------- Routes: Apprenants -----------------------------
def _enrich_with_formation(doc: dict, formation: Optional[dict]) -> dict:
    doc = clean(doc)
    doc["formation"] = {
        "id": formation["id"],
        "code": formation["code"],
        "intitule": formation["intitule"],
        "couleur": formation.get("couleur"),
    } if formation else None
    doc["metrics"] = compute_metrics(doc, formation)
    return doc


async def enrich_apprenant(doc: dict) -> dict:
    formation = await db.formations.find_one({"id": doc.get("formation_id")})
    if formation:
        formation = clean(formation)
    return _enrich_with_formation(doc, formation)


@api_router.get("/apprenants")
async def list_apprenants(formation_id: Optional[str] = None, statut: Optional[str] = None):
    query = {}
    if formation_id:
        query["formation_id"] = formation_id
    if statut:
        query["statut"] = statut
    docs = await db.apprenants.find(query).to_list(2000)
    # Batch-load formations once (évite le problème N+1)
    fids = list({d.get("formation_id") for d in docs if d.get("formation_id")})
    formations = await db.formations.find({"id": {"$in": fids}}).to_list(1000) if fids else []
    fmap = {f["id"]: clean(f) for f in formations}
    result = [_enrich_with_formation(d, fmap.get(d.get("formation_id"))) for d in docs]
    result.sort(key=lambda x: (x.get("nom") or "").lower())
    return result


@api_router.post("/apprenants")
async def create_apprenant(payload: ApprenantCreate):
    formation = await db.formations.find_one({"id": payload.formation_id})
    if not formation:
        raise HTTPException(400, "Formation invalide")
    a = Apprenant(**payload.model_dump())
    await db.apprenants.insert_one(a.model_dump())
    doc = await db.apprenants.find_one({"id": a.id})
    return await enrich_apprenant(doc)


@api_router.get("/apprenants/{apprenant_id}")
async def get_apprenant(apprenant_id: str):
    doc = await db.apprenants.find_one({"id": apprenant_id})
    if not doc:
        raise HTTPException(404, "Apprenant introuvable")
    enriched = await enrich_apprenant(doc)
    formation = await db.formations.find_one({"id": doc.get("formation_id")})
    enriched["referentiel"] = clean(formation).get("blocs", []) if formation else []
    return enriched


@api_router.put("/apprenants/{apprenant_id}")
async def update_apprenant(apprenant_id: str, payload: ApprenantUpdate):
    doc = await db.apprenants.find_one({"id": apprenant_id})
    if not doc:
        raise HTTPException(404, "Apprenant introuvable")
    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if updates:
        await db.apprenants.update_one({"id": apprenant_id}, {"$set": updates})
    doc = await db.apprenants.find_one({"id": apprenant_id})
    return await enrich_apprenant(doc)


@api_router.delete("/apprenants/{apprenant_id}")
async def delete_apprenant(apprenant_id: str):
    await db.apprenants.delete_one({"id": apprenant_id})
    return {"deleted": True}


@api_router.put("/apprenants/{apprenant_id}/progression")
async def update_progression(apprenant_id: str, payload: ProgressionUpdate):
    if payload.statut not in STATUTS_COMP:
        raise HTTPException(400, "Statut invalide")
    doc = await db.apprenants.find_one({"id": apprenant_id})
    if not doc:
        raise HTTPException(404, "Apprenant introuvable")
    prog = doc.get("progression", {})
    prog[payload.competence_id] = {"statut": payload.statut, "date_maj": now_iso()}
    await db.apprenants.update_one({"id": apprenant_id}, {"$set": {"progression": prog}})
    doc = await db.apprenants.find_one({"id": apprenant_id})
    return await enrich_apprenant(doc)


@api_router.get("/apprenants/{apprenant_id}/recommandations")
async def recommandations(apprenant_id: str):
    """Supports à travailler : ressources liées aux compétences non encore acquises."""
    doc = await db.apprenants.find_one({"id": apprenant_id})
    if not doc:
        raise HTTPException(404, "Apprenant introuvable")
    doc = clean(doc)
    formation = await db.formations.find_one({"id": doc.get("formation_id")})
    if not formation:
        return {"competences": [], "total_supports": 0}
    formation = clean(formation)
    prog = doc.get("progression", {})

    ressources = [clean(r) for r in await db.ressources.find(
        {"$or": [{"formation_id": doc.get("formation_id")}, {"formation_id": None}]}
    ).to_list(2000)]
    by_comp = {}
    by_bloc = {}
    for r in ressources:
        if r.get("competence_id"):
            by_comp.setdefault(r["competence_id"], []).append(r)
        elif r.get("bloc_id"):
            by_bloc.setdefault(r["bloc_id"], []).append(r)

    rang = {"en_cours": 0, "non_demarre": 1}  # en cours prioritaire
    items = []
    for bloc in formation.get("blocs", []):
        for comp in bloc.get("competences", []):
            statut = prog.get(comp["id"], {}).get("statut", "non_demarre")
            if statut == "acquis":
                continue
            supports = list(by_comp.get(comp["id"], [])) + list(by_bloc.get(bloc["id"], []))
            if not supports:
                continue
            items.append({
                "competence_id": comp["id"],
                "competence_titre": comp["titre"],
                "competence_code": comp.get("code", ""),
                "bloc_code": bloc.get("code", ""),
                "bloc_titre": bloc.get("titre", ""),
                "statut": statut,
                "ressources": supports,
            })
    items.sort(key=lambda x: rang.get(x["statut"], 2))
    total = sum(len(i["ressources"]) for i in items)
    return {
        "competences": items,
        "total_supports": total,
        "formation_drive_url": formation.get("drive_url", ""),
        "formation_intitule": formation.get("intitule", ""),
    }


@api_router.get("/apprenants/{apprenant_id}/bilan.pdf")
async def bilan_pdf(apprenant_id: str):
    from io import BytesIO
    from fastapi.responses import Response
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle)

    doc = await db.apprenants.find_one({"id": apprenant_id})
    if not doc:
        raise HTTPException(404, "Apprenant introuvable")
    doc = clean(doc)
    formation = await db.formations.find_one({"id": doc.get("formation_id")})
    formation = clean(formation) if formation else None
    m = compute_metrics(doc, formation)
    prog = doc.get("progression", {})

    GREEN = colors.HexColor("#2D4A22")
    DARK = colors.HexColor("#2C2C2C")
    GREY = colors.HexColor("#5C5C5C")
    LIGHT = colors.HexColor("#E5E4DE")
    BG = colors.HexColor("#F9F8F6")

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Title"], textColor=GREEN, fontSize=20, spaceAfter=2, alignment=0)
    sub = ParagraphStyle("sub", parent=styles["Normal"], textColor=GREY, fontSize=9, spaceAfter=10)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=DARK, fontSize=12, spaceBefore=12, spaceAfter=6)
    normal = ParagraphStyle("n", parent=styles["Normal"], textColor=DARK, fontSize=9, leading=13)
    small = ParagraphStyle("s", parent=styles["Normal"], textColor=GREY, fontSize=8)

    STATUT_LABEL = {"acquis": "Acquis", "en_cours": "En cours", "non_demarre": "Non démarré"}
    STATUT_HEX = {"acquis": "#3A5A40", "en_cours": "#B45309", "non_demarre": "#5C5C5C"}

    jours_label = " · ".join(j.capitalize()[:3] for j in (m.get("jours_presence") or []))
    etat_label = {"a_jour": "À jour", "leger_retard": "Léger retard", "retard": "En retard"}.get(m["etat"], m["etat"])

    buf = BytesIO()
    pdf = SimpleDocTemplate(buf, pagesize=A4, topMargin=18 * mm, bottomMargin=16 * mm,
                            leftMargin=18 * mm, rightMargin=18 * mm, title=f"Bilan {doc['prenom']} {doc['nom']}")
    elems = []
    elems.append(Paragraph("Bilan de positionnement", h1))
    elems.append(Paragraph(f"{doc['prenom']} {doc['nom']} — {formation['intitule'] if formation else 'Sans formation'} ({formation['code'] if formation else '—'})", sub))

    info = [
        ["Date d'entrée", format_fr(doc.get("date_entree")), "Jours de présence", jours_label or "—"],
        ["Jours de cours suivis", str(m["jours_suivis"]), "Objectif (jours)", str(m["jours_cibles"])],
        ["Date d'édition", format_fr(date.today().isoformat()), "État", etat_label],
    ]
    t = Table(info, colWidths=[40 * mm, 45 * mm, 40 * mm, 45 * mm])
    t.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("TEXTCOLOR", (0, 0), (0, -1), GREY),
        ("TEXTCOLOR", (2, 0), (2, -1), GREY),
        ("TEXTCOLOR", (1, 0), (1, -1), DARK),
        ("TEXTCOLOR", (3, 0), (3, -1), DARK),
        ("BACKGROUND", (0, 0), (-1, -1), BG),
        ("BOX", (0, 0), (-1, -1), 0.5, LIGHT),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, LIGHT),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
    ]))
    elems.append(t)
    elems.append(Spacer(1, 8))

    metrics_data = [[
        Paragraph(f"<b>{m['competences_acquises']}/{m['total_competences']}</b><br/><font size=7 color='#5C5C5C'>Compétences acquises</font>", normal),
        Paragraph(f"<b>{m['pct_reel']}%</b><br/><font size=7 color='#5C5C5C'>Progression réelle</font>", normal),
        Paragraph(f"<b>{m['pct_attendu']}%</b><br/><font size=7 color='#5C5C5C'>Attendu (positionnement)</font>", normal),
        Paragraph(f"<b>{'+' if m['ecart'] > 0 else ''}{m['ecart']} pts</b><br/><font size=7 color='#5C5C5C'>Écart</font>", normal),
    ]]
    mt = Table(metrics_data, colWidths=[42 * mm] * 4)
    mt.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.5, LIGHT), ("INNERGRID", (0, 0), (-1, -1), 0.5, LIGHT),
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LEFTPADDING", (0, 0), (-1, -1), 8), ("ALIGN", (0, 0), (-1, -1), "LEFT"),
    ]))
    elems.append(mt)

    elems.append(Paragraph("Référentiel & progression", h2))
    if not formation or not formation.get("blocs"):
        elems.append(Paragraph("Aucun référentiel défini pour cette formation.", small))
    else:
        for bloc in formation["blocs"]:
            comps = bloc.get("competences", [])
            acquis = sum(1 for c in comps if prog.get(c["id"], {}).get("statut") == "acquis")
            elems.append(Spacer(1, 6))
            elems.append(Paragraph(f"<b>{bloc.get('code','')}</b> — {bloc.get('titre','')} <font color='#5C5C5C'>({acquis}/{len(comps)} acquis)</font>", normal))
            rows = []
            for c in comps:
                st = prog.get(c["id"], {}).get("statut", "non_demarre")
                rows.append([
                    Paragraph(f"<font color='#5C5C5C' size=8>{c.get('code','')}</font> {c['titre']}", normal),
                    Paragraph(f"<font color='{STATUT_HEX[st]}'>{STATUT_LABEL[st]}</font>", normal),
                ])
            if rows:
                ct = Table(rows, colWidths=[130 * mm, 30 * mm])
                ct.setStyle(TableStyle([
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("LINEBELOW", (0, 0), (-1, -2), 0.4, colors.HexColor("#F0EFEA")),
                    ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]))
                elems.append(ct)

    elems.append(Spacer(1, 16))
    elems.append(Paragraph("Document généré par Atelier · Pilotage de formation. L'avancement attendu tient compte du rythme (jours de présence), des jours fériés et des fermetures de l'école.", small))

    pdf.build(elems)
    buf.seek(0)
    filename = f"bilan_{doc['nom']}_{doc['prenom']}.pdf".replace(" ", "_")
    return Response(content=buf.getvalue(), media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{filename}"'})


def format_fr(iso: Optional[str]) -> str:
    d = parse_date(iso)
    if not d:
        return "—"
    mois = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
    return f"{d.day:02d} {mois[d.month - 1]} {d.year}"


# ----------------------------- Routes: Sessions -----------------------------
@api_router.get("/sessions", response_model=List[Session])
async def list_sessions():
    docs = await db.sessions.find().to_list(2000)
    docs = sorted([clean(d) for d in docs], key=lambda x: (x.get("date", ""), x.get("heure_debut", "")))
    return docs


@api_router.post("/sessions", response_model=Session)
async def create_session(payload: SessionCreate):
    s = Session(**payload.model_dump())
    await db.sessions.insert_one(s.model_dump())
    return s


class GenererSessions(BaseModel):
    titre: str
    type: Optional[str] = "cours"
    formation_id: Optional[str] = None
    lieu: Optional[str] = ""
    heure_debut: Optional[str] = ""
    heure_fin: Optional[str] = ""
    jours: List[str] = ["mardi", "jeudi"]
    apprenant_ids: List[str] = []
    date_debut: str
    date_fin: str
    exclure_feries_fermetures: bool = True


@api_router.post("/sessions/generer")
async def generer_sessions(payload: GenererSessions):
    d1 = parse_date(payload.date_debut)
    d2 = parse_date(payload.date_fin)
    if not d1 or not d2 or d2 < d1:
        raise HTTPException(400, "Plage de dates invalide")
    if (d2 - d1).days > 800:
        raise HTTPException(400, "Plage trop large (max ~2 ans)")
    targets = {WEEKDAY_MAP[j] for j in payload.jours if j in WEEKDAY_MAP}
    if not targets:
        raise HTTPException(400, "Sélectionnez au moins un jour")

    existing = await db.sessions.find(
        {"date": {"$gte": payload.date_debut, "$lte": payload.date_fin}},
        {"_id": 0, "date": 1, "titre": 1, "formation_id": 1},
    ).to_list(5000)
    existing_keys = {(clean(s).get("date"), s.get("titre"), s.get("formation_id")) for s in existing}

    created = 0
    skipped_existing = 0
    skipped_closed = 0
    to_insert = []
    cur = d1
    while cur <= d2:
        if cur.weekday() in targets:
            if payload.exclure_feries_fermetures and est_ferme(cur):
                skipped_closed += 1
            else:
                key = (cur.isoformat(), payload.titre, payload.formation_id)
                if key in existing_keys:
                    skipped_existing += 1
                else:
                    s = Session(
                        titre=payload.titre, type=payload.type, formation_id=payload.formation_id,
                        lieu=payload.lieu, heure_debut=payload.heure_debut, heure_fin=payload.heure_fin,
                        apprenant_ids=payload.apprenant_ids, date=cur.isoformat(),
                    )
                    to_insert.append(s.model_dump())
                    existing_keys.add(key)
                    created += 1
        cur += timedelta(days=1)

    if to_insert:
        await db.sessions.insert_many(to_insert)

    return {"created": created, "skipped_existing": skipped_existing, "skipped_closed": skipped_closed}


@api_router.put("/sessions/{session_id}", response_model=Session)
async def update_session(session_id: str, payload: SessionCreate):
    doc = await db.sessions.find_one({"id": session_id})
    if not doc:
        raise HTTPException(404, "Session introuvable")
    await db.sessions.update_one({"id": session_id}, {"$set": payload.model_dump()})
    doc = await db.sessions.find_one({"id": session_id})
    return clean(doc)


@api_router.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    await db.sessions.delete_one({"id": session_id})
    return {"deleted": True}


# ----------------------------- Routes: Ressources -----------------------------
@api_router.get("/ressources", response_model=List[Ressource])
async def list_ressources(formation_id: Optional[str] = None):
    query = {}
    if formation_id:
        query["formation_id"] = formation_id
    docs = await db.ressources.find(query).to_list(2000)
    docs = sorted([clean(d) for d in docs], key=lambda x: x.get("created_at", ""), reverse=True)
    return docs


@api_router.post("/ressources", response_model=Ressource)
async def create_ressource(payload: RessourceCreate):
    r = Ressource(**payload.model_dump())
    await db.ressources.insert_one(r.model_dump())
    return r


@api_router.put("/ressources/{ressource_id}", response_model=Ressource)
async def update_ressource(ressource_id: str, payload: RessourceCreate):
    doc = await db.ressources.find_one({"id": ressource_id})
    if not doc:
        raise HTTPException(404, "Ressource introuvable")
    await db.ressources.update_one({"id": ressource_id}, {"$set": payload.model_dump()})
    doc = await db.ressources.find_one({"id": ressource_id})
    return clean(doc)


@api_router.delete("/ressources/{ressource_id}")
async def delete_ressource(ressource_id: str):
    await db.ressources.delete_one({"id": ressource_id})
    return {"deleted": True}


# ----------------------------- Dashboard -----------------------------
@api_router.get("/dashboard/stats")
async def dashboard_stats():
    formations = [clean(f) for f in await db.formations.find().to_list(1000)]
    formations_by_id = {f["id"]: f for f in formations}
    apprenants = await db.apprenants.find({}, {
        "_id": 0, "id": 1, "formation_id": 1, "statut": 1, "progression": 1,
        "date_entree": 1, "jours_presence": 1, "jours_par_semaine": 1,
    }).to_list(2000)

    total_actifs = 0
    en_retard = 0
    a_jour = 0
    leger_retard = 0
    par_formation = {f["id"]: {"id": f["id"], "code": f["code"], "intitule": f["intitule"],
                               "couleur": f.get("couleur"), "nb": 0, "somme_pct": 0,
                               "nb_retard": 0} for f in formations}

    for a in apprenants:
        a = clean(a)
        if a.get("statut") != "actif":
            continue
        total_actifs += 1
        formation = formations_by_id.get(a.get("formation_id"))
        m = compute_metrics(a, formation)
        if m["etat"] == "retard":
            en_retard += 1
        elif m["etat"] == "leger_retard":
            leger_retard += 1
        else:
            a_jour += 1
        bucket = par_formation.get(a.get("formation_id"))
        if bucket:
            bucket["nb"] += 1
            bucket["somme_pct"] += m["pct_reel"]
            if m["etat"] == "retard":
                bucket["nb_retard"] += 1

    formations_stats = []
    for b in par_formation.values():
        b["progression_moyenne"] = round(b["somme_pct"] / b["nb"]) if b["nb"] else 0
        del b["somme_pct"]
        formations_stats.append(b)
    formations_stats.sort(key=lambda x: x["code"])

    today = date.today().isoformat()
    sessions = await db.sessions.find({"date": {"$gte": today}}).to_list(1000)
    sessions = sorted([clean(s) for s in sessions], key=lambda x: (x.get("date", ""), x.get("heure_debut", "")))[:5]

    return {
        "total_apprenants_actifs": total_actifs,
        "a_jour": a_jour,
        "leger_retard": leger_retard,
        "en_retard": en_retard,
        "nb_formations": len(formations),
        "formations": formations_stats,
        "prochaines_sessions": sessions,
    }


# ----------------------------- Seed -----------------------------
@api_router.post("/seed")
async def seed():
    existing = await db.formations.count_documents({})
    if existing > 0:
        return {"seeded": False, "message": "Donnees deja presentes"}

    seeds = [
        Formation(
            code="SAMA",
            intitule="Secrétaire Assistant Médico-Administratif",
            description="Titre professionnel de niveau 4 (Bac).",
            duree_mois=12, jours_cibles=90, couleur="#2D4A22",
            blocs=[
                Bloc(titre="Assister une équipe dans la communication des informations et l'organisation des activités",
                     code="CCP1", ordre=0, competences=[
                         Competence(titre="Produire des documents professionnels courants", code="C1.1"),
                         Competence(titre="Communiquer des informations par écrit", code="C1.2"),
                         Competence(titre="Assurer la traçabilité et la conservation des informations", code="C1.3"),
                         Competence(titre="Accueillir un visiteur et transmettre des informations oralement", code="C1.4"),
                         Competence(titre="Planifier et organiser les activités de l'équipe", code="C1.5"),
                     ]),
                Bloc(titre="Assurer l'accueil et la prise en charge administrative du patient ou de l'usager",
                     code="CCP2", ordre=1, competences=[
                         Competence(titre="Renseigner et orienter le public dans un service sanitaire", code="C2.1"),
                         Competence(titre="Planifier et gérer les rendez-vous de patients/usagers", code="C2.2"),
                         Competence(titre="Assurer la prise en charge médico-administrative du patient", code="C2.3"),
                     ]),
                Bloc(titre="Traiter les dossiers et coordonner les opérations liées au parcours du patient",
                     code="CCP3", ordre=2, competences=[
                         Competence(titre="Retranscrire des écrits médicaux", code="C3.1"),
                         Competence(titre="Assurer le suivi et la mise à jour des dossiers de patients", code="C3.2"),
                         Competence(titre="Coordonner les opérations liées au parcours du patient", code="C3.3"),
                     ]),
            ],
        ),
        Formation(
            code="SA",
            intitule="Secrétaire Assistant(e)",
            description="Titre professionnel de niveau 4 (Bac).",
            duree_mois=10, jours_cibles=75, couleur="#4A6FA5",
            blocs=[
                Bloc(titre="Assister une équipe dans la communication des informations et l'organisation des activités",
                     code="CCP1", ordre=0, competences=[
                         Competence(titre="Produire des documents professionnels courants", code="C1.1"),
                         Competence(titre="Communiquer des informations par écrit", code="C1.2"),
                         Competence(titre="Assurer la traçabilité et la conservation des informations", code="C1.3"),
                         Competence(titre="Accueillir un visiteur et transmettre des informations oralement", code="C1.4"),
                         Competence(titre="Planifier et organiser les activités de l'équipe", code="C1.5"),
                     ]),
                Bloc(titre="Traiter les opérations administratives liées à la gestion commerciale et aux ressources humaines",
                     code="CCP2", ordre=1, competences=[
                         Competence(titre="Assurer l'administration des achats et des ventes", code="C2.1"),
                         Competence(titre="Répondre aux demandes d'information des clients et traiter les réclamations", code="C2.2"),
                         Competence(titre="Élaborer et actualiser des tableaux de suivi de l'activité commerciale", code="C2.3"),
                         Competence(titre="Assurer le suivi administratif courant du personnel", code="C2.4"),
                     ]),
            ],
        ),
        Formation(
            code="SC",
            intitule="Secrétaire Comptable",
            description="Titre professionnel de niveau 4 (Bac).",
            duree_mois=12, couleur="#D97757",
            blocs=[
                Bloc(titre="Assurer les travaux administratifs de secrétariat au quotidien",
                     code="AT1", ordre=0, competences=[
                         Competence(titre="Produire des documents professionnels courants", code="C1.1"),
                         Competence(titre="Communiquer des informations par écrit", code="C1.2"),
                         Competence(titre="Assurer la traçabilité et la conservation des informations", code="C1.3"),
                         Competence(titre="Accueillir un visiteur et transmettre des informations oralement", code="C1.4"),
                         Competence(titre="Planifier et organiser les activités de l'équipe", code="C1.5"),
                     ]),
            ],
        ),
    ]
    await db.formations.insert_many([f.model_dump() for f in seeds])
    return {"seeded": True, "count": len(seeds)}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
