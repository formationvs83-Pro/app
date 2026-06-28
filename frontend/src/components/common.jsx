import { ETAT_META, STATUT_APPRENANT } from "@/lib/api";

export function PageHeader({ title, subtitle, children, testid }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-7" data-testid={testid}>
      <div>
        <h1 className="text-3xl tracking-tight font-semibold text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{title}</h1>
        {subtitle && <p className="text-sm text-[#5C5C5C] mt-1.5 max-w-2xl leading-relaxed">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
    </div>
  );
}

export function EtatBadge({ etat }) {
  const m = ETAT_META[etat] || ETAT_META.a_jour;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ color: m.color, backgroundColor: m.bg }}
      data-testid={`etat-badge-${etat}`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color }} />
      {m.label}
    </span>
  );
}

export function StatutBadge({ statut }) {
  const m = STATUT_APPRENANT[statut] || STATUT_APPRENANT.actif;
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ color: m.color, backgroundColor: m.bg }}>
      {m.label}
    </span>
  );
}

export function FormationPill({ formation }) {
  if (!formation) return <span className="text-xs text-[#A0A0A0]">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium border"
      style={{ borderColor: formation.couleur + "55", color: formation.couleur, backgroundColor: formation.couleur + "10" }}>
      <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: formation.couleur }} />
      {formation.code}
    </span>
  );
}

export function DualProgress({ reel, attendu }) {
  const enRetard = reel < attendu - 5;
  return (
    <div className="w-full" data-testid="learner-progress-bar">
      <div className="relative h-2 w-full rounded-full bg-[#E5E4DE]">
        <div
          className="absolute left-0 top-0 h-2 rounded-full transition-all duration-500"
          style={{ width: `${Math.min(100, reel)}%`, backgroundColor: enRetard ? "#D97757" : "#3A5A40" }}
        />
        {attendu > 0 && attendu < 100 && (
          <div
            className="absolute -top-1 h-4 w-[2px] rounded bg-[#5C5C5C]/60"
            style={{ left: `calc(${Math.min(100, attendu)}% - 1px)` }}
            title={`Attendu : ${attendu}%`}
          />
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#7C7C7C]">
        <span className="font-medium text-[#2C2C2C]">{reel}% acquis</span>
        <span>attendu {attendu}%</span>
      </div>
    </div>
  );
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-20 px-6">
      <img
        src="https://images.unsplash.com/photo-1533090161767-e6ffed986c88?crop=entropy&cs=srgb&fm=jpg&w=400&q=70"
        alt=""
        className="h-32 w-32 object-cover rounded-2xl mb-6 opacity-90"
      />
      <h3 className="text-lg font-medium text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{title}</h3>
      <p className="text-sm text-[#7C7C7C] mt-1.5 max-w-sm">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Card({ children, className = "", ...rest }) {
  return (
    <div className={`bg-white border border-[#E5E4DE] rounded-[8px] ${className}`} {...rest}>{children}</div>
  );
}
