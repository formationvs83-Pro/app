import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, Card, EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, Trash2, Pencil, Layers, Sparkles, GripVertical, FolderOpen } from "lucide-react";
import { toast } from "sonner";

export default function Formations() {
  const [formations, setFormations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState("");
  const [fDialog, setFDialog] = useState(false);
  const [fForm, setFForm] = useState({ code: "", intitule: "", description: "", jours_cibles: 90, couleur: "#2D4A22", drive_url: "" });
  const [editingF, setEditingF] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const f = await api.listFormations();
      setFormations(f);
      if (f.length && !f.find((x) => x.id === active)) setActive(f[0].id);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const refresh = async (keepActive) => {
    const f = await api.listFormations();
    setFormations(f);
    if (keepActive) setActive(keepActive);
  };

  const seed = async () => {
    const r = await api.seed();
    if (r.seeded) toast.success("Référentiels SAMA · SA · SC chargés.");
    else toast.info("Des formations existent déjà.");
    load();
  };

  const openCreateF = () => { setEditingF(null); setFForm({ code: "", intitule: "", description: "", jours_cibles: 90, couleur: "#2D4A22", drive_url: "" }); setFDialog(true); };
  const openEditF = (f) => { setEditingF(f); setFForm({ code: f.code, intitule: f.intitule, description: f.description || "", jours_cibles: f.jours_cibles ?? 90, couleur: f.couleur || "#2D4A22", drive_url: f.drive_url || "" }); setFDialog(true); };

  const saveF = async () => {
    if (!fForm.code || !fForm.intitule) { toast.error("Code et intitulé requis."); return; }
    const payload = { ...fForm, jours_cibles: Number(fForm.jours_cibles) || 90 };
    let res;
    if (editingF) { res = await api.updateFormation(editingF.id, payload); toast.success("Formation mise à jour."); }
    else { res = await api.createFormation(payload); toast.success("Formation créée."); }
    setFDialog(false);
    await refresh(res.id);
  };

  const deleteF = async (f) => { await api.deleteFormation(f.id); toast.success("Formation supprimée."); load(); };

  const current = formations.find((f) => f.id === active);

  return (
    <div data-testid="formations-page">
      <PageHeader title="Formations & Référentiels" subtitle="Structurez chaque formation en blocs de compétences (CCP). C'est ce référentiel qui sert de base au suivi de progression de chaque apprenant.">
        <Button data-testid="add-formation-button" onClick={openCreateF} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg">
          <Plus className="h-4 w-4 mr-2" /> Nouvelle formation
        </Button>
      </PageHeader>

      {loading ? (
        <Skeleton className="h-96 rounded-[8px]" />
      ) : formations.length === 0 ? (
        <Card><EmptyState title="Aucune formation" message="Démarrez avec les 3 référentiels types (SAMA, SA, SC) — vous pourrez tout modifier ensuite."
          action={<Button onClick={seed} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg"><Sparkles className="h-4 w-4 mr-2" />Charger SAMA · SA · SC</Button>} /></Card>
      ) : (
        <Tabs value={active} onValueChange={setActive}>
          <TabsList className="bg-transparent p-0 h-auto gap-2 mb-5 flex-wrap justify-start">
            {formations.map((f) => (
              <TabsTrigger key={f.id} value={f.id} data-testid={`formation-tab-${f.code}`}
                className="rounded-full border border-[#E5E4DE] bg-white px-4 py-2 data-[state=active]:bg-[#2D4A22] data-[state=active]:text-white data-[state=active]:border-[#2D4A22] data-[state=active]:shadow-none">
                <span className="h-2 w-2 rounded-sm mr-2" style={{ backgroundColor: f.couleur }} />
                {f.code}
              </TabsTrigger>
            ))}
          </TabsList>

          {current && (
            <TabsContent value={current.id} className="mt-0">
              <FormationEditor formation={current} onChange={() => refresh(current.id)} onEditFormation={() => openEditF(current)} onDeleteFormation={() => deleteF(current)} />
            </TabsContent>
          )}
        </Tabs>
      )}

      <Dialog open={fDialog} onOpenChange={setFDialog}>
        <DialogContent className="sm:max-w-md" data-testid="formation-dialog">
          <DialogHeader><DialogTitle style={{ fontFamily: "Work Sans" }}>{editingF ? "Modifier la formation" : "Nouvelle formation"}</DialogTitle><DialogDescription className="sr-only">Formulaire formation</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Code *</Label>
                <Input data-testid="formation-code" value={fForm.code} onChange={(e) => setFForm({ ...fForm, code: e.target.value })} placeholder="SAMA" className="mt-1.5 border-[#E5E4DE]" />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Couleur</Label>
                <input type="color" value={fForm.couleur} onChange={(e) => setFForm({ ...fForm, couleur: e.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-[#E5E4DE] cursor-pointer" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Intitulé *</Label>
              <Input data-testid="formation-intitule" value={fForm.intitule} onChange={(e) => setFForm({ ...fForm, intitule: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
            </div>
            <div>
              <Label className="text-xs">Objectif (jours de formation)</Label>
              <Input data-testid="formation-duree" type="number" value={fForm.jours_cibles} onChange={(e) => setFForm({ ...fForm, jours_cibles: e.target.value })} className="mt-1.5 border-[#E5E4DE]" />
              <p className="text-[11px] text-[#A0A0A0] mt-1">Nombre de jours de cours pour valider le titre. Sert au calcul de l'avancement attendu selon le rythme (mardi/jeudi) de chaque apprenante.</p>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea data-testid="formation-description" value={fForm.description} onChange={(e) => setFForm({ ...fForm, description: e.target.value })} className="mt-1.5 border-[#E5E4DE]" rows={2} />
            </div>
            <div>
              <Label className="text-xs">Lien Google Drive (dossier des supports)</Label>
              <Input data-testid="formation-drive" value={fForm.drive_url} onChange={(e) => setFForm({ ...fForm, drive_url: e.target.value })} placeholder="https://drive.google.com/..." className="mt-1.5 border-[#E5E4DE]" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFDialog(false)} className="rounded-lg">Annuler</Button>
            <Button onClick={saveF} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg" data-testid="save-formation-button">Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FormationEditor({ formation, onChange, onEditFormation, onDeleteFormation }) {
  const [blocTitre, setBlocTitre] = useState("");
  const [blocCode, setBlocCode] = useState("");
  const [adding, setAdding] = useState(false);

  const addBloc = async () => {
    if (!blocTitre) { toast.error("Titre du bloc requis."); return; }
    await api.addBloc(formation.id, { titre: blocTitre, code: blocCode });
    setBlocTitre(""); setBlocCode(""); setAdding(false);
    onChange();
  };

  const totalComp = formation.blocs.reduce((s, b) => s + b.competences.length, 0);

  return (
    <div>
      <Card className="p-5 mb-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{formation.intitule}</h2>
            <p className="text-sm text-[#7C7C7C] mt-1">{formation.description || "Aucune description."}</p>
            <div className="flex items-center gap-4 mt-3 text-xs text-[#7C7C7C] flex-wrap">
              <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" />{formation.blocs.length} bloc(s) · {totalComp} compétence(s)</span>
              <span>Objectif : {formation.jours_cibles ?? 90} jours de formation</span>
              {formation.drive_url && (
                <a href={formation.drive_url} target="_blank" rel="noopener noreferrer" data-testid="formation-drive-link"
                  className="inline-flex items-center gap-1.5 text-[#2D4A22] font-medium hover:underline">
                  <FolderOpen className="h-3.5 w-3.5" /> Dossier Google Drive
                </a>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button variant="outline" size="sm" onClick={onEditFormation} className="rounded-lg border-[#E5E4DE]" data-testid="edit-formation-button"><Pencil className="h-3.5 w-3.5 mr-1.5" />Modifier</Button>
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 text-[#7C7C7C] hover:text-[#C2410C]" data-testid="delete-formation-button"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Supprimer {formation.code} ?</AlertDialogTitle>
                  <AlertDialogDescription>Le référentiel sera supprimé. Les apprenants rattachés ne seront plus reliés à cette formation.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={onDeleteFormation} className="bg-[#C2410C] hover:bg-[#9A3412]">Supprimer</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {formation.blocs.map((bloc) => (
          <BlocEditor key={bloc.id} formationId={formation.id} bloc={bloc} onChange={onChange} />
        ))}
      </div>

      {adding ? (
        <Card className="p-4 mt-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input placeholder="Code (CCP1)" value={blocCode} onChange={(e) => setBlocCode(e.target.value)} className="sm:w-32 border-[#E5E4DE]" data-testid="new-bloc-code" />
            <Input placeholder="Intitulé du bloc de compétences" value={blocTitre} onChange={(e) => setBlocTitre(e.target.value)} className="flex-1 border-[#E5E4DE]" data-testid="new-bloc-titre" />
            <div className="flex gap-2">
              <Button onClick={addBloc} className="bg-[#2D4A22] hover:bg-[#1F3317] text-white rounded-lg" data-testid="confirm-add-bloc">Ajouter</Button>
              <Button variant="outline" onClick={() => setAdding(false)} className="rounded-lg">Annuler</Button>
            </div>
          </div>
        </Card>
      ) : (
        <Button variant="outline" onClick={() => setAdding(true)} className="mt-4 rounded-lg border-dashed border-[#C4C2B6] text-[#5C5C5C] w-full hover:bg-[#F0EFEA]" data-testid="add-bloc-button">
          <Plus className="h-4 w-4 mr-2" /> Ajouter un bloc de compétences
        </Button>
      )}
    </div>
  );
}

function BlocEditor({ formationId, bloc, onChange }) {
  const [compTitre, setCompTitre] = useState("");
  const [compCode, setCompCode] = useState("");

  const addComp = async () => {
    if (!compTitre) { toast.error("Intitulé de la compétence requis."); return; }
    await api.addCompetence(formationId, bloc.id, { titre: compTitre, code: compCode });
    setCompTitre(""); setCompCode("");
    onChange();
  };
  const delComp = async (cid) => { await api.deleteCompetence(formationId, bloc.id, cid); onChange(); };
  const delBloc = async () => { await api.deleteBloc(formationId, bloc.id); toast.success("Bloc supprimé."); onChange(); };

  return (
    <Card className="overflow-hidden" data-testid={`bloc-editor-${bloc.id}`}>
      <div className="flex items-center justify-between px-5 py-3 bg-[#F9F8F6] border-b border-[#E5E4DE]">
        <div className="flex items-center gap-2 min-w-0">
          <GripVertical className="h-4 w-4 text-[#C4C2B6] shrink-0" />
          {bloc.code && <span className="text-xs font-semibold text-white bg-[#2D4A22] rounded px-1.5 py-0.5 shrink-0">{bloc.code}</span>}
          <span className="text-sm font-medium text-[#2C2C2C] truncate">{bloc.titre}</span>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 text-[#7C7C7C] hover:text-[#C2410C]" data-testid={`delete-bloc-${bloc.id}`}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Supprimer ce bloc ?</AlertDialogTitle><AlertDialogDescription>Toutes les compétences de ce bloc seront supprimées.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={delBloc} className="bg-[#C2410C] hover:bg-[#9A3412]">Supprimer</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <div className="divide-y divide-[#F0EFEA]">
        {bloc.competences.map((c) => (
          <div key={c.id} className="flex items-center gap-3 px-5 py-2.5 group" data-testid={`comp-editor-${c.id}`}>
            {c.code && <span className="text-xs text-[#A0A0A0] shrink-0 w-12">{c.code}</span>}
            <span className="text-sm text-[#2C2C2C] flex-1">{c.titre}</span>
            <Button variant="ghost" size="icon" className="h-7 w-7 text-[#C4C2B6] hover:text-[#C2410C] opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => delComp(c.id)} data-testid={`delete-comp-${c.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
        ))}
      </div>
      <div className="flex flex-col sm:flex-row gap-2 px-5 py-3 bg-white border-t border-[#F0EFEA]">
        <Input placeholder="Code" value={compCode} onChange={(e) => setCompCode(e.target.value)} className="sm:w-24 h-9 border-[#E5E4DE] text-sm" data-testid={`new-comp-code-${bloc.id}`} />
        <Input placeholder="Ajouter une compétence…" value={compTitre} onChange={(e) => setCompTitre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addComp()} className="flex-1 h-9 border-[#E5E4DE] text-sm" data-testid={`new-comp-titre-${bloc.id}`} />
        <Button onClick={addComp} size="sm" variant="outline" className="rounded-lg border-[#2D4A22] text-[#2D4A22] h-9" data-testid={`add-comp-${bloc.id}`}><Plus className="h-4 w-4" /></Button>
      </div>
    </Card>
  );
}
