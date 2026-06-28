import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, formatDateFr } from "@/lib/api";
import { PageHeader, Card, EtatBadge, StatutBadge, FormationPill, DualProgress, EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, ChevronRight, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";

const empty = { nom: "", prenom: "", email: "", telephone: "", formation_id: "", date_entree: "", date_sortie_prevue: "", jours_presence: ["mardi", "jeudi"], absences: [], statut: "actif", notes: "" };

const JOURS = [
  { key: "lundi", label: "Lun" },
  { key: "mardi", label: "Mar" },
  { key: "mercredi", label: "Mer" },
  { key: "jeudi", label: "Jeu" },
  { key: "vendredi", label: "Ven" },
];

export function presenceLabel(jours) {
  if (!jours || jours.length === 0) return "—";
  const map = { lundi: "Lun", mardi: "Mar", mercredi: "Mer", jeudi: "Jeu", vendredi: "Ven" };
  return jours.map((j) => map[j] || j).join(" · ");
}

export default function Apprenants() {
  const [apprenants, setApprenants] = useState([]);
  const [formations, setFormations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterFormation, setFilterFormation] = useState("all");
  const [filterStatut, setFilterStatut] = useState("actif");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const [a, f] = await Promise.all([api.listApprenants(), api.listFormations()]);
      setApprenants(a);
      setFormations(f);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...empty, date_entree: new Date().toISOString().slice(0, 10), formation_id: formations[0]?.id || "" });
    setDialogOpen(true);
  };
  const openEdit = (a) => {
    setEditing(a);
    setForm({
      nom: a.nom, prenom: a.prenom, email: a.email || "", telephone: a.telephone || "",
      formation_id: a.formation_id, date_entree: (a.date_entree || "").slice(0, 10),
      date_sortie_prevue: (a.date_sortie_prevue || "").slice(0, 10),
      jours_presence: a.jours_presence && a.jours_presence.length ? a.jours_presence : ["mardi", "jeudi"],
      absences: a.absences || [],
      statut: a.statut, notes: a.notes || "",
    });
    setDialogOpen(true);
  };

  const toggleJour = (key) => {
    setForm((f) => {
      const has = f.jours_presence.includes(key);
      const next = has ? f.jours_presence.filter((j) => j !== key) : [...f.jours_presence, key];
      const ordered = JOURS.filter((d) => next.includes(d.key)).map((d) => d.key);
      return { ...f, jours_presence: ordered };
    });
  };

  const addAbsence = () => setForm((f) => ({ ...f, absences: [...(f.absences || []), { debut: "", fin: "", motif: "" }] }));
  const updateAbsence = (i, field, value) => setForm((f) => {
    const next = [...f.absences];
    next[i] = { ...next[i], [field]: value };
    return { ...f, absences: next };
  });
  const removeAbsence = (i) => setForm((f) => ({ ...f, absences: f.absences.filter((_, idx) => idx !== i) }));

  const save = async () => {
    if (!form.nom || !form.prenom || !form.formation_id || !form.date_entree) {
      toast.error("Nom, prénom, formation et date d'entrée sont requis.");
      return;
    }
    if (!form.jours_presence || form.jours_presence.length === 0) {
      toast.error("Sélectionnez au moins un jour de présence.");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, date_sortie_prevue: form.date_sortie_prevue || null };
      if (editing) { await api.updateApprenant(editing.id, payload); toast.success("Apprenant mis à jour."); }
      else { await api.createApprenant(payload); toast.success("Apprenant ajouté."); }
      setDialogOpen(false);
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (a) => {
    await api.deleteApprenant(a.id);
    toast.success("Apprenant supprimé.");
    load();
  };

  const filtered = apprenants.filter((a) => {
    const q = search.toLowerCase();
    const matchSearch = !q || `${a.prenom} ${a.nom} ${a.email}`.toLowerCase().includes(q);
    const matchF = filterFormation === "all" || a.formation_id === filterFormation;
    const matchS = filterStatut === "all" || a.statut === filterStatut;
    return matchSearch && matchF && matchS;
  });

  return (
    <div data-testid="apprenants-page">
      <PageHeader title="Apprenants" subtitle="Suivez chaque apprenant à son rythme. Le repère gris sur la barre indique l'avancement attendu selon sa date d'entrée.">
        <Button data-testid="add-learner-button" onClick={openCreate} disabled={formations.length === 0}
          className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg">
          <Plus className="h-4 w-4 mr-2" /> Nouvel apprenant
        </Button>
      </PageHeader>

      {formations.length === 0 && !loading && (
        <Card className="p-4 mb-5 text-sm text-[#7C7C7C]">
          Créez d'abord une formation dans <button onClick={() => navigate("/formations")} className="text-[#2D4A22] font-medium underline">Formations & Référentiels</button> avant d'ajouter des apprenants.
        </Card>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A0A0A0]" />
          <Input data-testid="search-learner-input" placeholder="Rechercher un apprenant…" value={search}
            onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-white border-[#E5E4DE] rounded-lg" />
        </div>
        <Select value={filterFormation} onValueChange={setFilterFormation}>
          <SelectTrigger className="w-full sm:w-52 bg-white border-[#E5E4DE] rounded-lg" data-testid="filter-formation">
            <SelectValue placeholder="Formation" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les formations</SelectItem>
            {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.code} — {f.intitule}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterStatut} onValueChange={setFilterStatut}>
          <SelectTrigger className="w-full sm:w-40 bg-white border-[#E5E4DE] rounded-lg" data-testid="filter-statut">
            <SelectValue placeholder="Statut" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous statuts</SelectItem>
            <SelectItem value="actif">Actifs</SelectItem>
            <SelectItem value="termine">Terminés</SelectItem>
            <SelectItem value="suspendu">Suspendus</SelectItem>
            <SelectItem value="abandon">Abandons</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-[8px]" />)}</div>
      ) : filtered.length === 0 ? (
        <Card><EmptyState title="Aucun apprenant" message="Ajoutez votre premier apprenant pour commencer le suivi individualisé."
          action={formations.length > 0 && <Button onClick={openCreate} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg"><Plus className="h-4 w-4 mr-2" />Nouvel apprenant</Button>} /></Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <Card key={a.id} className="p-4 hover:bg-[#FCFCFB] transition-colors" data-testid={`learner-row-${a.id}`}>
              <div className="flex items-center gap-4">
                <div className="h-11 w-11 rounded-full bg-[#E8F0E9] flex items-center justify-center text-[#2D4A22] font-semibold text-sm shrink-0">
                  {a.prenom?.[0]}{a.nom?.[0]}
                </div>
                <div className="min-w-0 flex-1 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  <div className="md:col-span-3">
                    <button onClick={() => navigate(`/apprenants/${a.id}`)} className="text-sm font-medium text-[#2C2C2C] hover:text-[#2D4A22] text-left" data-testid={`learner-name-${a.id}`}>
                      {a.prenom} {a.nom}
                    </button>
                    <div className="text-xs text-[#A0A0A0] truncate">Entré le {formatDateFr(a.date_entree)} · {presenceLabel(a.jours_presence && a.jours_presence.length ? a.jours_presence : a.metrics.jours_presence)}</div>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-2">
                    <FormationPill formation={a.formation} />
                    <StatutBadge statut={a.statut} />
                  </div>
                  <div className="md:col-span-4">
                    <DualProgress reel={a.metrics.pct_reel} attendu={a.metrics.pct_attendu} />
                  </div>
                  <div className="md:col-span-2 flex md:justify-center">
                    <EtatBadge etat={a.metrics.etat} />
                  </div>
                  <div className="md:col-span-1 flex items-center justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-[#7C7C7C] hover:text-[#2D4A22]" onClick={() => openEdit(a)} data-testid={`edit-learner-${a.id}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-[#7C7C7C] hover:text-[#C2410C]" data-testid={`delete-learner-${a.id}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Supprimer {a.prenom} {a.nom} ?</AlertDialogTitle>
                          <AlertDialogDescription>Cette action est définitive et supprime toute la progression de l'apprenant.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(a)} className="bg-[#C2410C] hover:bg-[#9A3412]">Supprimer</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-[#7C7C7C]" onClick={() => navigate(`/apprenants/${a.id}`)} data-testid={`open-learner-${a.id}`}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg" data-testid="learner-dialog">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: "Work Sans" }}>{editing ? "Modifier l'apprenant" : "Nouvel apprenant"}</DialogTitle>
            <DialogDescription className="sr-only">Formulaire apprenant</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div>
              <Label className="text-xs">Prénom *</Label>
              <Input data-testid="input-prenom" value={form.prenom} onChange={(e) => setForm({ ...form, prenom: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Nom *</Label>
              <Input data-testid="input-nom" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Email</Label>
              <Input data-testid="input-email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Téléphone</Label>
              <Input data-testid="input-tel" value={form.telephone} onChange={(e) => setForm({ ...form, telephone: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Formation *</Label>
              <Select value={form.formation_id} onValueChange={(v) => setForm({ ...form, formation_id: v })}>
                <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="input-formation"><SelectValue placeholder="Choisir une formation" /></SelectTrigger>
                <SelectContent>
                  {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.code} — {f.intitule}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Date de début de formation *</Label>
              <Input data-testid="input-date-entree" type="date" value={form.date_entree} onChange={(e) => setForm({ ...form, date_entree: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Date de fin de formation</Label>
              <Input data-testid="input-date-sortie" type="date" value={form.date_sortie_prevue} onChange={(e) => setForm({ ...form, date_sortie_prevue: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Jours de présence *</Label>
              <div className="mt-1.5 flex gap-2" data-testid="jours-presence">
                {JOURS.map((d) => {
                  const active = form.jours_presence.includes(d.key);
                  return (
                    <button key={d.key} type="button" onClick={() => toggleJour(d.key)}
                      data-testid={`jour-${d.key}`}
                      className={`flex-1 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${active ? "bg-[#2D4A22] text-white border-[#2D4A22]" : "bg-white text-[#5C5C5C] border-[#E5E4DE] hover:bg-[#F0EFEA]"}`}>
                      {d.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#A0A0A0] mt-1">{form.jours_presence.length} jour(s)/semaine — sert au calcul de l'avancement attendu.</p>
            </div>
            <div className="col-span-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Absences (stage, congés…)</Label>
                <button type="button" onClick={addAbsence} data-testid="add-absence" className="text-xs text-[#2D4A22] font-medium hover:underline flex items-center gap-1">
                  <Plus className="h-3.5 w-3.5" /> Ajouter
                </button>
              </div>
              <div className="mt-1.5 space-y-2" data-testid="absences-list">
                {(form.absences || []).length === 0 && <p className="text-[11px] text-[#A0A0A0]">Aucune absence. Les jours d'absence sont déduits des jours de cours suivis.</p>}
                {(form.absences || []).map((ab, i) => (
                  <div key={i} className="flex flex-col sm:flex-row gap-2 items-start sm:items-center bg-[#F9F8F6] border border-[#E5E4DE] rounded-lg p-2" data-testid={`absence-${i}`}>
                    <Input type="date" value={ab.debut} onChange={(e) => updateAbsence(i, "debut", e.target.value)} className="h-8 text-xs border-[#E5E4DE] bg-white sm:w-36" data-testid={`absence-debut-${i}`} />
                    <span className="text-xs text-[#A0A0A0]">au</span>
                    <Input type="date" value={ab.fin} onChange={(e) => updateAbsence(i, "fin", e.target.value)} className="h-8 text-xs border-[#E5E4DE] bg-white sm:w-36" data-testid={`absence-fin-${i}`} />
                    <Input placeholder="Motif" value={ab.motif} onChange={(e) => updateAbsence(i, "motif", e.target.value)} className="h-8 text-xs border-[#E5E4DE] bg-white flex-1" data-testid={`absence-motif-${i}`} />
                    <button type="button" onClick={() => removeAbsence(i)} className="text-[#C4C2B6] hover:text-[#C2410C]" data-testid={`remove-absence-${i}`}><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Statut</Label>
              <Select value={form.statut} onValueChange={(v) => setForm({ ...form, statut: v })}>
                <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="input-statut"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="actif">Actif</SelectItem>
                  <SelectItem value="termine">Terminé</SelectItem>
                  <SelectItem value="suspendu">Suspendu</SelectItem>
                  <SelectItem value="abandon">Abandon</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Notes</Label>
              <Textarea data-testid="input-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1.5 border-[#E5E4DE]" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-lg">Annuler</Button>
            <Button onClick={save} disabled={saving} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg" data-testid="save-learner-button">
              {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
