import { useEffect, useState } from "react";
import { api, formatDateFr } from "@/lib/api";
import { PageHeader, Card, EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, MapPin, Clock, Trash2, Pencil, CalendarDays } from "lucide-react";
import { toast } from "sonner";

const TYPE_META = {
  cours: { label: "Cours", color: "#2D4A22", bg: "#E8F0E9" },
  evaluation: { label: "Évaluation", color: "#C2410C", bg: "#F9EAE5" },
  atelier: { label: "Atelier", color: "#4A6FA5", bg: "#EAF0F8" },
  accompagnement: { label: "Accompagnement", color: "#B45309", bg: "#FBF0E0" },
};

const empty = { titre: "", formation_id: "none", date: "", heure_debut: "", heure_fin: "", lieu: "", type: "cours", notes: "" };

export default function Planning() {
  const [sessions, setSessions] = useState([]);
  const [formations, setFormations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);

  const load = async () => {
    setLoading(true);
    try {
      const [s, f] = await Promise.all([api.listSessions(), api.listFormations()]);
      setSessions(s); setFormations(f);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm({ ...empty, date: new Date().toISOString().slice(0, 10) }); setDialog(true); };
  const openEdit = (s) => { setEditing(s); setForm({ ...s, formation_id: s.formation_id || "none", date: (s.date || "").slice(0, 10) }); setDialog(true); };

  const save = async () => {
    if (!form.titre || !form.date) { toast.error("Titre et date requis."); return; }
    const payload = { ...form, formation_id: form.formation_id === "none" ? null : form.formation_id };
    if (editing) { await api.updateSession(editing.id, payload); toast.success("Séance mise à jour."); }
    else { await api.createSession(payload); toast.success("Séance ajoutée."); }
    setDialog(false); load();
  };
  const remove = async (s) => { await api.deleteSession(s.id); toast.success("Séance supprimée."); load(); };

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = sessions.filter((s) => s.date >= today);
  const past = sessions.filter((s) => s.date < today).reverse();
  const formationCode = (id) => formations.find((f) => f.id === id)?.code;

  const renderSession = (s) => {
    const t = TYPE_META[s.type] || TYPE_META.cours;
    const fc = formationCode(s.formation_id);
    return (
      <Card key={s.id} className="p-4 flex items-center gap-4 hover:bg-[#FCFCFB] transition-colors" data-testid={`session-${s.id}`}>
        <div className="text-center shrink-0 w-12">
          <div className="text-[10px] uppercase text-[#A0A0A0]">{new Date(s.date).toLocaleDateString("fr-FR", { month: "short" })}</div>
          <div className="text-xl font-semibold text-[#2D4A22] leading-none" style={{ fontFamily: "Work Sans" }}>{new Date(s.date).getDate()}</div>
          <div className="text-[10px] text-[#A0A0A0]">{new Date(s.date).getFullYear()}</div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-[#2C2C2C]">{s.titre}</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full font-medium" style={{ color: t.color, backgroundColor: t.bg }}>{t.label}</span>
            {fc && <span className="text-[11px] text-[#7C7C7C]">· {fc}</span>}
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-[#7C7C7C] flex-wrap">
            {(s.heure_debut || s.heure_fin) && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{s.heure_debut}{s.heure_fin ? ` – ${s.heure_fin}` : ""}</span>}
            {s.lieu && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{s.lieu}</span>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-[#7C7C7C] hover:text-[#2D4A22]" onClick={() => openEdit(s)} data-testid={`edit-session-${s.id}`}><Pencil className="h-4 w-4" /></Button>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 text-[#7C7C7C] hover:text-[#C2410C]" data-testid={`delete-session-${s.id}`}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Supprimer cette séance ?</AlertDialogTitle></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={() => remove(s)} className="bg-[#C2410C] hover:bg-[#9A3412]">Supprimer</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </Card>
    );
  };

  return (
    <div data-testid="planning-page">
      <PageHeader title="Planning" subtitle="Organisez vos séances : cours, ateliers, évaluations et accompagnements individuels.">
        <Button data-testid="add-session-button" onClick={openCreate} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg">
          <Plus className="h-4 w-4 mr-2" /> Nouvelle séance
        </Button>
      </PageHeader>

      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-[8px]" />)}</div>
      ) : sessions.length === 0 ? (
        <Card><EmptyState title="Aucune séance" message="Planifiez votre première séance pour structurer vos interventions."
          action={<Button onClick={openCreate} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg"><Plus className="h-4 w-4 mr-2" />Nouvelle séance</Button>} /></Card>
      ) : (
        <div className="space-y-6">
          <div>
            <h3 className="text-xs uppercase tracking-[0.15em] font-semibold text-[#7C7C7C] mb-3">À venir</h3>
            {upcoming.length === 0 ? <p className="text-sm text-[#A0A0A0]">Aucune séance à venir.</p> : <div className="space-y-3">{upcoming.map(renderSession)}</div>}
          </div>
          {past.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-[0.15em] font-semibold text-[#7C7C7C] mb-3">Passées</h3>
              <div className="space-y-3 opacity-70">{past.map(renderSession)}</div>
            </div>
          )}
        </div>
      )}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="sm:max-w-lg" data-testid="session-dialog">
          <DialogHeader><DialogTitle style={{ fontFamily: "Work Sans" }}>{editing ? "Modifier la séance" : "Nouvelle séance"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs">Titre *</Label>
              <Input data-testid="session-titre" value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                  <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="session-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPE_META).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Formation</Label>
                <Select value={form.formation_id} onValueChange={(v) => setForm({ ...form, formation_id: v })}>
                  <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="session-formation"><SelectValue placeholder="Toutes" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Toutes / non spécifié</SelectItem>
                    {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.code}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Date *</Label>
                <Input data-testid="session-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
              </div>
              <div>
                <Label className="text-xs">Début</Label>
                <Input data-testid="session-debut" type="time" value={form.heure_debut} onChange={(e) => setForm({ ...form, heure_debut: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
              </div>
              <div>
                <Label className="text-xs">Fin</Label>
                <Input data-testid="session-fin" type="time" value={form.heure_fin} onChange={(e) => setForm({ ...form, heure_fin: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Lieu</Label>
              <Input data-testid="session-lieu" value={form.lieu} onChange={(e) => setForm({ ...form, lieu: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Notes</Label>
              <Textarea data-testid="session-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1.5 border-[#E5E4DE]" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)} className="rounded-lg">Annuler</Button>
            <Button onClick={save} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg" data-testid="save-session-button">Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
