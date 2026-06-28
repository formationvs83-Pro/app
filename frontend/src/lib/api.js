import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const client = axios.create({ baseURL: API });

export const api = {
  // dashboard
  stats: () => client.get("/dashboard/stats").then((r) => r.data),
  seed: () => client.post("/seed").then((r) => r.data),

  // formations
  listFormations: () => client.get("/formations").then((r) => r.data),
  getFormation: (id) => client.get(`/formations/${id}`).then((r) => r.data),
  createFormation: (d) => client.post("/formations", d).then((r) => r.data),
  updateFormation: (id, d) => client.put(`/formations/${id}`, d).then((r) => r.data),
  deleteFormation: (id) => client.delete(`/formations/${id}`).then((r) => r.data),
  addBloc: (fid, d) => client.post(`/formations/${fid}/blocs`, d).then((r) => r.data),
  updateBloc: (fid, bid, d) => client.put(`/formations/${fid}/blocs/${bid}`, d).then((r) => r.data),
  deleteBloc: (fid, bid) => client.delete(`/formations/${fid}/blocs/${bid}`).then((r) => r.data),
  addCompetence: (fid, bid, d) => client.post(`/formations/${fid}/blocs/${bid}/competences`, d).then((r) => r.data),
  updateCompetence: (fid, bid, cid, d) => client.put(`/formations/${fid}/blocs/${bid}/competences/${cid}`, d).then((r) => r.data),
  deleteCompetence: (fid, bid, cid) => client.delete(`/formations/${fid}/blocs/${bid}/competences/${cid}`).then((r) => r.data),

  // apprenants
  listApprenants: (params = {}) => client.get("/apprenants", { params }).then((r) => r.data),
  getApprenant: (id) => client.get(`/apprenants/${id}`).then((r) => r.data),
  createApprenant: (d) => client.post("/apprenants", d).then((r) => r.data),
  updateApprenant: (id, d) => client.put(`/apprenants/${id}`, d).then((r) => r.data),
  deleteApprenant: (id) => client.delete(`/apprenants/${id}`).then((r) => r.data),
  setProgression: (id, d) => client.put(`/apprenants/${id}/progression`, d).then((r) => r.data),
  getRecommandations: (id) => client.get(`/apprenants/${id}/recommandations`).then((r) => r.data),

  // sessions
  listSessions: () => client.get("/sessions").then((r) => r.data),
  createSession: (d) => client.post("/sessions", d).then((r) => r.data),
  genererSessions: (d) => client.post("/sessions/generer", d).then((r) => r.data),
  updateSession: (id, d) => client.put(`/sessions/${id}`, d).then((r) => r.data),
  deleteSession: (id) => client.delete(`/sessions/${id}`).then((r) => r.data),

  // ressources
  listRessources: (params = {}) => client.get("/ressources", { params }).then((r) => r.data),
  createRessource: (d) => client.post("/ressources", d).then((r) => r.data),
  updateRessource: (id, d) => client.put(`/ressources/${id}`, d).then((r) => r.data),
  deleteRessource: (id) => client.delete(`/ressources/${id}`).then((r) => r.data),

  bilanPdfUrl: (id) => `${API}/apprenants/${id}/bilan.pdf`,
};

export const ETAT_META = {
  a_jour: { label: "À jour", color: "#3A5A40", bg: "#E8F0E9" },
  leger_retard: { label: "Léger retard", color: "#B45309", bg: "#FBF0E0" },
  retard: { label: "En retard", color: "#C2410C", bg: "#F9EAE5" },
};

export const STATUT_APPRENANT = {
  actif: { label: "Actif", color: "#3A5A40", bg: "#E8F0E9" },
  termine: { label: "Terminé", color: "#4A6FA5", bg: "#EAF0F8" },
  suspendu: { label: "Suspendu", color: "#B45309", bg: "#FBF0E0" },
  abandon: { label: "Abandon", color: "#8C8C8C", bg: "#EFEFEF" },
};

export function formatDateFr(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return iso;
  }
}
