import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api, formatDateFr } from "@/lib/api";
import { presenceLabel } from "@/pages/Apprenants";
import { Card, EtatBadge, StatutBadge, FormationPill, DualProgress } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Mail, Phone, CalendarDays, Circle, CircleDot, CheckCircle2, Lightbulb, ExternalLink, FileText, PencilRuler, HelpCircle, Paperclip, Link2, FileDown, FolderOpen, Compass } from "lucide-react";
import { toast } from "sonner";

const CYCLE = { non_demarre: "en_cours", en_cours: "acquis", acquis: "non_demarre" };
const STATE_META = {
  non_demarre: { icon: Circle, color: "#A0A0A0", label: "Non démarré" },
  en_cours: { icon: CircleDot, color: "#B45309", label: "En cours" },
  acquis: { icon: CheckCircle2, color: "#3A5A40", label: "Acquis" },
};
const RES_ICON = { cours: FileText, exercice: PencilRuler, quiz: HelpCircle, document: Paperclip, lien: Link2 };

export default function ApprenantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [reco, setReco] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReco = async () => {
    try { setReco(await api.getRecommandations(id)); } catch { setReco(null); }
  };

  const load = async () => {
    setLoading(true);
    try { setData(await api.getApprenant(id)); await loadReco(); }
    catch { toast.error("Apprenant introuvable."); navigate("/apprenants"); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [id]);

  const compStatut = (cid) => data?.progression?.[cid]?.statut || "non_demarre";

  const toggle = async (cid) => {
    const next = CYCLE[compStatut(cid)];
    const updated = await api.setProgression(id, { competence_id: cid, statut: next });
    setData((prev) => ({ ...updated, referentiel: prev.referentiel }));
    loadReco();
  };

  const setStatut = async (cid, statut) => {
    const updated = await api.setProgression(id, { competence_id: cid, statut });
    setData((prev) => ({ ...updated, referentiel: prev.referentiel }));
    loadReco();
  };

  if (loading || !data) {
    return <div className="space-y-4"><Skeleton className="h-10 w-40" /><Skeleton className="h-36 rounded-[8px]" /><Skeleton className="h-64 rounded-[8px]" /></div>;
  }

  const m = data.metrics;

  return (
    <div data-testid="apprenant-detail-page">
      <button onClick={() => navigate("/apprenants")} className="flex items-center gap-1.5 text-sm text-[#5C5C5C] hover:text-[#2D4A22] mb-5 transition-colors" data-testid="back-to-list">
        <ArrowLeft className="h-4 w-4" /> Retour aux apprenants
      </button>

      <Card className="p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-start gap-5">
          <div className="h-16 w-16 rounded-full bg-[#E8F0E9] flex items-center justify-center text-[#2D4A22] font-semibold text-xl shrink-0">
            {data.prenom?.[0]}{data.nom?.[0]}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-semibold text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{data.prenom} {data.nom}</h1>
              <FormationPill formation={data.formation} />
              <StatutBadge statut={data.statut} />
              <EtatBadge etat={m.etat} />
            </div>
            <div className="flex items-center gap-4 mt-2 text-xs text-[#7C7C7C] flex-wrap">
              {data.email && <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{data.email}</span>}
              {data.telephone && <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{data.telephone}</span>}
              <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />Entré le {formatDateFr(data.date_entree)} · {presenceLabel(data.jours_presence && data.jours_presence.length ? data.jours_presence : m.jours_presence)} · {m.jours_suivis} jours de cours suivis</span>
            </div>
          </div>
          <a href={api.bilanPdfUrl(id)} target="_blank" rel="noopener noreferrer" data-testid="export-pdf-button"
            className="inline-flex items-center gap-2 rounded-lg border border-[#2D4A22] text-[#2D4A22] px-3.5 py-2 text-sm font-medium hover:bg-[#E8F0E9] transition-colors shrink-0">
            <FileDown className="h-4 w-4" /> Bilan PDF
          </a>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <Stat label="Compétences acquises" value={`${m.competences_acquises}/${m.total_competences}`} />
          <Stat label="Progression réelle" value={`${m.pct_reel}%`} />
          <Stat label="Attendu (positionnement)" value={`${m.pct_attendu}%`} />
          <Stat label="Écart" value={`${m.ecart > 0 ? "+" : ""}${m.ecart} pts`} highlight={m.etat} />
        </div>
        <div className="mt-5"><DualProgress reel={m.pct_reel} attendu={m.pct_attendu} /></div>
        <p className="mt-2 text-[11px] text-[#A0A0A0]">Avancement attendu = jours de cours réellement suivis ({m.jours_suivis} j) ÷ objectif ({m.jours_cibles} j). Jours fériés et fermetures de l'école (mi-août, mi-décembre) déduits.</p>
        {data.notes && <p className="mt-5 text-sm text-[#5C5C5C] bg-[#F9F8F6] rounded-lg p-3 border border-[#E5E4DE]"><span className="text-xs uppercase tracking-wide text-[#A0A0A0] block mb-1">Notes</span>{data.notes}</p>}
      </Card>

      {reco && (reco.formation_drive_url || reco.competences.length > 0) && (
        <Card className="mb-4 p-5" data-testid="espace-travail">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Compass className="h-5 w-5 text-[#2D4A22] mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-medium text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>Espace de travail</h3>
                <p className="text-xs text-[#7C7C7C] mt-0.5 max-w-xl">
                  {reco.competences.length > 0
                    ? "Voici ce qu'il reste à travailler et apprendre. Ouvre le dossier Google Drive pour retrouver tous les supports de ta formation, puis avance compétence par compétence ci-dessous."
                    : "Toutes les compétences sont acquises 🎉 — phase de révision. Le dossier Google Drive contient l'ensemble des supports à revoir."}
                </p>
              </div>
            </div>
            {reco.formation_drive_url && (
              <a href={reco.formation_drive_url} target="_blank" rel="noopener noreferrer" data-testid="apprenant-drive-link"
                className="inline-flex items-center gap-2 rounded-lg bg-[#2D4A22] text-white px-3.5 py-2 text-sm font-medium hover:bg-[#1F3317] transition-colors shrink-0">
                <FolderOpen className="h-4 w-4" /> Dossier Google Drive
              </a>
            )}
          </div>
        </Card>
      )}

      {reco && reco.competences.length > 0 && (
        <Card className="mb-6 overflow-hidden" data-testid="recommandations-panel">
          <div className="flex items-center gap-2 px-5 py-3.5 bg-[#FBF7EE] border-b border-[#EFE7D6]">
            <Lightbulb className="h-4 w-4 text-[#B45309]" />
            <span className="text-sm font-medium text-[#7A4E13]" style={{ fontFamily: "Work Sans" }}>Supports recommandés à travailler</span>
            <span className="text-xs text-[#B45309]/80">· {reco.total_supports} support(s) pour {reco.competences.length} compétence(s) non acquise(s)</span>
          </div>
          <div className="divide-y divide-[#F0EFEA]">
            {reco.competences.slice(0, 6).map((item) => (
              <div key={item.competence_id} className="px-5 py-3" data-testid={`reco-comp-${item.competence_id}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                    style={item.statut === "en_cours" ? { color: "#B45309", backgroundColor: "#FBF0E0" } : { color: "#7C7C7C", backgroundColor: "#F0EFEA" }}>
                    {item.statut === "en_cours" ? "En cours" : "Non démarré"}
                  </span>
                  <span className="text-sm text-[#2C2C2C]">{item.competence_code ? `${item.competence_code} · ` : ""}{item.competence_titre}</span>
                </div>
                <div className="flex flex-wrap gap-2 pl-1">
                  {item.ressources.map((r) => {
                    const Icon = RES_ICON[r.type] || FileText;
                    const link = r.drive_url || r.url;
                    const inner = (
                      <>
                        {r.drive_url ? <FolderOpen className="h-3.5 w-3.5 text-[#4A6FA5]" /> : <Icon className="h-3.5 w-3.5 text-[#2D4A22]" />}
                        <span className="truncate max-w-[200px]">{r.titre}</span>
                        {link && <ExternalLink className="h-3 w-3 text-[#A0A0A0]" />}
                      </>
                    );
                    return link ? (
                      <a key={r.id} href={link} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs bg-white border border-[#E5E4DE] rounded-full px-3 py-1.5 hover:bg-[#F0EFEA] transition-colors"
                        data-testid={`reco-ressource-${r.id}`}>{inner}</a>
                    ) : (
                      <span key={r.id} className="inline-flex items-center gap-1.5 text-xs bg-white border border-[#E5E4DE] rounded-full px-3 py-1.5"
                        data-testid={`reco-ressource-${r.id}`}>{inner}</span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-medium text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>Référentiel & progression</h2>
        <span className="text-xs text-[#A0A0A0]">Cliquez sur une compétence pour changer son statut</span>
      </div>

      {data.referentiel.length === 0 ? (
        <Card className="p-6 text-sm text-[#7C7C7C]">Cette formation n'a pas encore de référentiel. Ajoutez des blocs et compétences dans <button onClick={() => navigate("/formations")} className="text-[#2D4A22] underline">Formations</button>.</Card>
      ) : (
        <div className="space-y-4">
          {data.referentiel.map((bloc) => {
            const total = bloc.competences.length;
            const acquis = bloc.competences.filter((c) => compStatut(c.id) === "acquis").length;
            return (
              <Card key={bloc.id} className="overflow-hidden" data-testid={`bloc-${bloc.id}`}>
                <div className="flex items-center justify-between px-5 py-3.5 bg-[#F9F8F6] border-b border-[#E5E4DE]">
                  <div className="flex items-center gap-2 min-w-0">
                    {bloc.code && <span className="text-xs font-semibold text-white bg-[#2D4A22] rounded px-1.5 py-0.5 shrink-0">{bloc.code}</span>}
                    <span className="text-sm font-medium text-[#2C2C2C] truncate">{bloc.titre}</span>
                  </div>
                  <span className="text-xs text-[#7C7C7C] shrink-0 ml-3">{acquis}/{total} acquis</span>
                </div>
                <div className="divide-y divide-[#F0EFEA]">
                  {bloc.competences.map((c) => {
                    const st = compStatut(c.id);
                    const Meta = STATE_META[st];
                    const Icon = Meta.icon;
                    return (
                      <div key={c.id} className="flex items-center gap-3 px-5 py-3 hover:bg-[#FCFCFB] transition-colors" data-testid={`competence-row-${c.id}`}>
                        <button onClick={() => toggle(c.id)} className="shrink-0" data-testid={`toggle-competence-${c.id}`} title="Changer le statut">
                          <Icon className="h-5 w-5" style={{ color: Meta.color }} strokeWidth={2} />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-[#2C2C2C] flex items-center gap-2">
                            {c.code && <span className="text-xs text-[#A0A0A0]">{c.code}</span>}
                            <span className={st === "acquis" ? "text-[#3A5A40]" : ""}>{c.titre}</span>
                          </div>
                        </div>
                        <div className="hidden sm:flex items-center gap-1 shrink-0">
                          {["non_demarre", "en_cours", "acquis"].map((s) => (
                            <button key={s} onClick={() => setStatut(c.id, s)}
                              className={`text-[11px] px-2 py-1 rounded-md transition-colors ${st === s ? "font-medium" : "text-[#A0A0A0] hover:bg-[#F0EFEA]"}`}
                              style={st === s ? { color: STATE_META[s].color, backgroundColor: STATE_META[s].color + "18" } : {}}
                              data-testid={`set-${s}-${c.id}`}>
                              {STATE_META[s].label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  {bloc.competences.length === 0 && <div className="px-5 py-3 text-xs text-[#A0A0A0]">Aucune compétence dans ce bloc.</div>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, highlight }) {
  const color = highlight === "retard" ? "#C2410C" : highlight === "leger_retard" ? "#B45309" : "#2C2C2C";
  return (
    <div className="bg-[#F9F8F6] rounded-lg p-3.5 border border-[#E5E4DE]">
      <div className="text-2xl font-semibold" style={{ fontFamily: "Work Sans", color }}>{value}</div>
      <div className="text-[11px] text-[#7C7C7C] mt-0.5">{label}</div>
    </div>
  );
}
