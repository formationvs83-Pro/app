import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, Card, EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, FileText, PencilRuler, HelpCircle, Paperclip, Link2, ExternalLink, Trash2, Pencil, Target, FolderOpen } from "lucide-react";
import { toast } from "sonner";

const TYPE_META = {
  cours: { label: "Cours", icon: FileText, color: "#2D4A22", bg: "#E8F0E9" },
  exercice: { label: "Exercice", icon: PencilRuler, color: "#4A6FA5", bg: "#EAF0F8" },
  quiz: { label: "Quiz", icon: HelpCircle, color: "#B45309", bg: "#FBF0E0" },
  document: { label: "Document", icon: Paperclip, color: "#5C5C5C", bg: "#F0EFEA" },
  lien: { label: "Lien", icon: Link2, color: "#C2410C", bg: "#F9EAE5" },
};

const empty = { titre: "", type: "cours", formation_id: "none", comp_ref: "none", url: "", drive_url: "", contenu: "", description: "" };

export default function Ressources() {
  const [ressources, setRessources] = useState([]);
  const [formations, setFormations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState("all");
  const [filterF, setFilterF] = useState("all");
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);

  const load = async () => {
    setLoading(true);
    try {
      const [r, f] = await Promise.all([api.listRessources(), api.listFormations()]);
      setRessources(r); setFormations(f);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm(empty); setDialog(true); };
  const openEdit = (r) => {
    setEditing(r);
    const comp_ref = r.competence_id ? `${r.bloc_id || ""}::${r.competence_id}` : "none";
    setForm({ ...r, formation_id: r.formation_id || "none", comp_ref });
    setDialog(true);
  };

  const save = async () => {
    if (!form.titre) { toast.error("Titre requis."); return; }
    let bloc_id = null, competence_id = null;
    if (form.comp_ref && form.comp_ref !== "none") {
      const [b, c] = form.comp_ref.split("::");
      bloc_id = b || null; competence_id = c || null;
    }
    const payload = {
      titre: form.titre, type: form.type, url: form.url, drive_url: form.drive_url || "", contenu: form.contenu, description: form.description,
      formation_id: form.formation_id === "none" ? null : form.formation_id,
      bloc_id, competence_id,
    };
    if (editing) { await api.updateRessource(editing.id, payload); toast.success("Ressource mise à jour."); }
    else { await api.createRessource(payload); toast.success("Ressource ajoutée."); }
    setDialog(false); load();
  };
  const remove = async (r) => { await api.deleteRessource(r.id); toast.success("Ressource supprimée."); load(); };

  const fName = (id) => formations.find((f) => f.id === id)?.code;
  const selectedFormation = formations.find((f) => f.id === form.formation_id);
  const compTitre = (cid) => {
    for (const f of formations) for (const b of f.blocs) for (const c of b.competences) if (c.id === cid) return `${c.code ? c.code + " · " : ""}${c.titre}`;
    return null;
  };
  const filtered = ressources.filter((r) => (filterType === "all" || r.type === filterType) && (filterF === "all" || r.formation_id === filterF));

  return (
    <div data-testid="ressources-page">
      <PageHeader title="Ressources" subtitle="Centralisez vos supports pédagogiques : cours, exercices, quiz et documents, rattachés à une formation.">
        <Button data-testid="add-ressource-button" onClick={openCreate} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg">
          <Plus className="h-4 w-4 mr-2" /> Nouvelle ressource
        </Button>
      </PageHeader>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-full sm:w-44 bg-white border-[#E5E4DE] rounded-lg" data-testid="filter-type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les types</SelectItem>
            {Object.entries(TYPE_META).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterF} onValueChange={setFilterF}>
          <SelectTrigger className="w-full sm:w-52 bg-white border-[#E5E4DE] rounded-lg" data-testid="filter-ressource-formation"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les formations</SelectItem>
            {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.code} — {f.intitule}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-[8px]" />)}</div>
      ) : filtered.length === 0 ? (
        <Card><EmptyState title="Aucune ressource" message="Ajoutez vos premiers supports pédagogiques pour les retrouver facilement."
          action={<Button onClick={openCreate} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg"><Plus className="h-4 w-4 mr-2" />Nouvelle ressource</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((r) => {
            const t = TYPE_META[r.type] || TYPE_META.cours;
            const Icon = t.icon;
            return (
              <Card key={r.id} className="p-5 flex flex-col group hover:shadow-sm hover:shadow-[#2C2C2C]/5 transition-shadow" data-testid={`ressource-${r.id}`}>
                <div className="flex items-start justify-between">
                  <div className="h-10 w-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: t.bg }}>
                    <Icon className="h-5 w-5" style={{ color: t.color }} strokeWidth={1.9} />
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-[#7C7C7C] hover:text-[#2D4A22]" onClick={() => openEdit(r)} data-testid={`edit-ressource-${r.id}`}><Pencil className="h-3.5 w-3.5" /></Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7 text-[#7C7C7C] hover:text-[#C2410C]" data-testid={`delete-ressource-${r.id}`}><Trash2 className="h-3.5 w-3.5" /></Button></AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader><AlertDialogTitle>Supprimer cette ressource ?</AlertDialogTitle></AlertDialogHeader>
                        <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={() => remove(r)} className="bg-[#C2410C] hover:bg-[#9A3412]">Supprimer</AlertDialogAction></AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
                <div className="mt-3 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-medium" style={{ color: t.color, backgroundColor: t.bg }}>{t.label}</span>
                    {r.formation_id && <span className="text-[11px] text-[#7C7C7C]">{fName(r.formation_id)}</span>}
                  </div>
                  <h3 className="text-sm font-medium text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{r.titre}</h3>
                  {r.competence_id && compTitre(r.competence_id) && (
                    <div className="mt-1.5 flex items-start gap-1 text-[11px] text-[#2D4A22]">
                      <Target className="h-3 w-3 mt-0.5 shrink-0" />
                      <span className="line-clamp-1">{compTitre(r.competence_id)}</span>
                    </div>
                  )}
                  {r.description && <p className="text-xs text-[#7C7C7C] mt-1.5 line-clamp-2">{r.description}</p>}
                </div>
                {(r.url || r.drive_url) && (
                  <div className="mt-3 flex flex-col gap-1.5">
                    {r.url && (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-[#2D4A22] font-medium hover:gap-2 transition-all" data-testid={`open-ressource-${r.id}`}>
                        Ouvrir le lien <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {r.drive_url && (
                      <a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-[#4A6FA5] font-medium hover:gap-2 transition-all" data-testid={`open-drive-${r.id}`}>
                        <FolderOpen className="h-3.5 w-3.5" /> Google Drive
                      </a>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="sm:max-w-lg" data-testid="ressource-dialog">
          <DialogHeader><DialogTitle style={{ fontFamily: "Work Sans" }}>{editing ? "Modifier la ressource" : "Nouvelle ressource"}</DialogTitle><DialogDescription className="sr-only">Formulaire ressource</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs">Titre *</Label>
              <Input data-testid="ressource-titre" value={form.titre} onChange={(e) => setForm({ ...form, titre: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                  <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="ressource-type"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(TYPE_META).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Formation</Label>
                <Select value={form.formation_id} onValueChange={(v) => setForm({ ...form, formation_id: v, comp_ref: "none" })}>
                  <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="ressource-formation"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucune / transversale</SelectItem>
                    {formations.map((f) => <SelectItem key={f.id} value={f.id}>{f.code}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {selectedFormation && selectedFormation.blocs.length > 0 && (
              <div>
                <Label className="text-xs">Compétence associée (optionnel)</Label>
                <Select value={form.comp_ref} onValueChange={(v) => setForm({ ...form, comp_ref: v })}>
                  <SelectTrigger className="mt-1.5 border-[#E5E4DE]" data-testid="ressource-competence"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="none">Aucune (toute la formation)</SelectItem>
                    {selectedFormation.blocs.map((b) => (
                      b.competences.map((c) => (
                        <SelectItem key={c.id} value={`${b.id}::${c.id}`}>
                          {b.code ? `${b.code} · ` : ""}{c.code ? `${c.code} ` : ""}{c.titre}
                        </SelectItem>
                      ))
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-[#A0A0A0] mt-1">Ce support sera proposé automatiquement aux apprenants qui n'ont pas encore validé cette compétence.</p>
              </div>
            )}
            <div>
              <Label className="text-xs">Lien (URL)</Label>
              <Input data-testid="ressource-url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Lien Google Drive</Label>
              <Input data-testid="ressource-drive" value={form.drive_url} onChange={(e) => setForm({ ...form, drive_url: e.target.value })} placeholder="https://drive.google.com/…" className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea data-testid="ressource-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1.5 border-[#E5E4DE]" rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)} className="rounded-lg">Annuler</Button>
            <Button onClick={save} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg" data-testid="save-ressource-button">Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
