import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, formatDateFr } from "@/lib/api";
import { PageHeader, Card, EtatBadge, FormationPill } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, CheckCircle2, AlertTriangle, Clock, CalendarDays, ArrowRight, Sparkles } from "lucide-react";
import { toast } from "sonner";

const TYPE_LABEL = { cours: "Cours", evaluation: "Évaluation", atelier: "Atelier", accompagnement: "Accompagnement" };

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [apprenants, setApprenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const [s, a] = await Promise.all([api.stats(), api.listApprenants()]);
      setStats(s);
      setApprenants(a);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSeed = async () => {
    const res = await api.seed();
    if (res.seeded) toast.success("3 formations de référence ajoutées (modifiables).");
    else toast.info("Des formations existent déjà.");
    load();
  };

  const cards = stats ? [
    { label: "Apprenants actifs", value: stats.total_apprenants_actifs, icon: Users, color: "#2D4A22", bg: "#E8F0E9", testid: "stat-actifs" },
    { label: "À jour", value: stats.a_jour, icon: CheckCircle2, color: "#3A5A40", bg: "#E8F0E9", testid: "stat-ajour" },
    { label: "Léger retard", value: stats.leger_retard, icon: Clock, color: "#B45309", bg: "#FBF0E0", testid: "stat-leger" },
    { label: "En retard", value: stats.en_retard, icon: AlertTriangle, color: "#C2410C", bg: "#F9EAE5", testid: "stat-retard" },
  ] : [];

  return (
    <div data-testid="dashboard-page">
      <PageHeader
        title="Tableau de bord"
        subtitle="Vue d'ensemble de vos apprenants en entrées permanentes. Chaque progression est comparée à l'avancement attendu selon la date d'entrée."
      >
        <Button data-testid="dashboard-add-learner" onClick={() => navigate("/apprenants")}
          className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg">
          <Users className="h-4 w-4 mr-2" /> Gérer les apprenants
        </Button>
      </PageHeader>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-[8px]" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <Card key={c.label} className="p-5" data-testid={c.testid}>
                  <div className="flex items-start justify-between">
                    <div className="h-10 w-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: c.bg }}>
                      <Icon className="h-5 w-5" style={{ color: c.color }} strokeWidth={1.9} />
                    </div>
                  </div>
                  <div className="mt-4 text-3xl font-semibold text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{c.value}</div>
                  <div className="text-xs text-[#7C7C7C] mt-0.5">{c.label}</div>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
            <Card className="lg:col-span-2 p-6">
              <h3 className="text-lg font-medium mb-1" style={{ fontFamily: "Work Sans" }}>Par formation</h3>
              <p className="text-xs text-[#7C7C7C] mb-5">Effectifs actifs et progression moyenne</p>
              {stats.formations.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-[#7C7C7C] mb-4">Aucune formation. Démarrez avec les 3 référentiels types.</p>
                  <Button data-testid="seed-button" onClick={handleSeed} variant="outline" className="rounded-lg border-[#2D4A22] text-[#2D4A22]">
                    <Sparkles className="h-4 w-4 mr-2" /> Charger SAMA · SA · SC
                  </Button>
                </div>
              ) : (
                <div className="space-y-5">
                  {stats.formations.map((f) => (
                    <div key={f.id} data-testid={`dash-formation-${f.code}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: f.couleur }} />
                          <span className="text-sm font-medium text-[#2C2C2C]">{f.code}</span>
                          <span className="text-xs text-[#A0A0A0] hidden sm:inline">· {f.intitule}</span>
                        </div>
                        <div className="text-xs text-[#7C7C7C]">
                          {f.nb} apprenant{f.nb > 1 ? "s" : ""}
                          {f.nb_retard > 0 && <span className="text-[#C2410C] font-medium"> · {f.nb_retard} en retard</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 rounded-full bg-[#E5E4DE]">
                          <div className="h-2 rounded-full transition-all duration-500"
                            style={{ width: `${f.progression_moyenne}%`, backgroundColor: f.couleur }} />
                        </div>
                        <span className="text-xs font-medium text-[#2C2C2C] w-10 text-right">{f.progression_moyenne}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-6">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-lg font-medium" style={{ fontFamily: "Work Sans" }}>Prochaines séances</h3>
                <CalendarDays className="h-4 w-4 text-[#A0A0A0]" />
              </div>
              <p className="text-xs text-[#7C7C7C] mb-4">À venir</p>
              {stats.prochaines_sessions.length === 0 ? (
                <p className="text-sm text-[#A0A0A0] py-6 text-center">Aucune séance planifiée.</p>
              ) : (
                <div className="space-y-3">
                  {stats.prochaines_sessions.map((s) => (
                    <div key={s.id} className="flex items-start gap-3 pb-3 border-b border-[#F0EFEA] last:border-0 last:pb-0">
                      <div className="text-center shrink-0 w-11">
                        <div className="text-[10px] uppercase text-[#A0A0A0]">{new Date(s.date).toLocaleDateString("fr-FR", { month: "short" })}</div>
                        <div className="text-lg font-semibold text-[#2D4A22] leading-none" style={{ fontFamily: "Work Sans" }}>{new Date(s.date).getDate()}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#2C2C2C] truncate">{s.titre}</div>
                        <div className="text-xs text-[#7C7C7C]">{TYPE_LABEL[s.type] || s.type}{s.heure_debut ? ` · ${s.heure_debut}` : ""}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button onClick={() => navigate("/planning")} data-testid="dash-go-planning"
                className="mt-4 text-xs text-[#2D4A22] font-medium flex items-center gap-1 hover:gap-2 transition-all">
                Voir le planning <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </Card>
          </div>

          <Card className="mt-4 md:mt-6 overflow-hidden" data-testid="dash-learners-list">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E4DE]">
              <div>
                <h3 className="text-lg font-medium" style={{ fontFamily: "Work Sans" }}>Apprenantes & dates de formation</h3>
                <p className="text-xs text-[#7C7C7C] mt-0.5">Début → fin de parcours et état d'avancement</p>
              </div>
              <button onClick={() => navigate("/apprenants")} className="text-xs text-[#2D4A22] font-medium flex items-center gap-1 hover:gap-2 transition-all">
                Gérer <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {apprenants.length === 0 ? (
              <p className="px-6 py-8 text-sm text-[#A0A0A0] text-center">Aucune apprenante enregistrée.</p>
            ) : (
              <div className="divide-y divide-[#F0EFEA]">
                {apprenants.map((a) => (
                  <button key={a.id} onClick={() => navigate(`/apprenants/${a.id}`)} data-testid={`dash-learner-${a.id}`}
                    className="w-full flex items-center gap-4 px-6 py-3 hover:bg-[#FCFCFB] transition-colors text-left">
                    <div className="h-9 w-9 rounded-full bg-[#E8F0E9] flex items-center justify-center text-[#2D4A22] font-semibold text-xs shrink-0">
                      {a.prenom?.[0]}{a.nom?.[0]}
                    </div>
                    <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-4 min-w-0">
                        <div className="text-sm font-medium text-[#2C2C2C] truncate">{a.prenom} {a.nom}</div>
                        <FormationPill formation={a.formation} />
                      </div>
                      <div className="sm:col-span-5 text-xs text-[#5C5C5C] flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5 text-[#A0A0A0]" />
                        {formatDateFr(a.date_entree)} <ArrowRight className="h-3 w-3 text-[#C4C2B6]" /> {a.date_sortie_prevue ? formatDateFr(a.date_sortie_prevue) : "—"}
                      </div>
                      <div className="sm:col-span-3 flex sm:justify-end items-center gap-2">
                        <span className="text-xs text-[#7C7C7C]">{a.metrics.pct_reel}%</span>
                        <EtatBadge etat={a.metrics.etat} />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
