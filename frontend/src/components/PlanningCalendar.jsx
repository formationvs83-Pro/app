import { useState } from "react";
import { buildMonthGrid, estFerme, isoDate, MOIS_FR, JOURS_FR } from "@/lib/calendar";
import { ChevronLeft, ChevronRight } from "lucide-react";

const TYPE_COLOR = {
  cours: "#2D4A22", evaluation: "#C2410C", atelier: "#4A6FA5", accompagnement: "#B45309",
};

export default function PlanningCalendar({ sessions, onDayClick, onSessionClick }) {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const cells = buildMonthGrid(year, month);
  const todayIso = isoDate(today);

  const byDate = {};
  for (const s of sessions) {
    const k = (s.date || "").slice(0, 10);
    (byDate[k] = byDate[k] || []).push(s);
  }

  return (
    <div className="bg-white border border-[#E5E4DE] rounded-[8px] overflow-hidden" data-testid="planning-calendar">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5E4DE]">
        <h3 className="text-lg font-medium text-[#2C2C2C]" style={{ fontFamily: "Work Sans" }}>{MOIS_FR[month]} {year}</h3>
        <div className="flex items-center gap-1">
          <button onClick={() => setCursor(new Date(year, month - 1, 1))} data-testid="cal-prev"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[#5C5C5C] hover:bg-[#F0EFEA] transition-colors"><ChevronLeft className="h-4 w-4" /></button>
          <button onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))} data-testid="cal-today"
            className="px-3 h-8 rounded-lg text-xs font-medium text-[#2D4A22] hover:bg-[#E8F0E9] transition-colors">Aujourd'hui</button>
          <button onClick={() => setCursor(new Date(year, month + 1, 1))} data-testid="cal-next"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[#5C5C5C] hover:bg-[#F0EFEA] transition-colors"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-[#E5E4DE]">
        {JOURS_FR.map((j) => (
          <div key={j} className="px-2 py-2 text-[11px] uppercase tracking-wide font-semibold text-[#A0A0A0] text-center">{j}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d, idx) => {
          const iso = isoDate(d);
          const inMonth = d.getMonth() === month;
          const closed = estFerme(d);
          const isToday = iso === todayIso;
          const dayS = byDate[iso] || [];
          return (
            <button key={idx} onClick={() => onDayClick && onDayClick(iso)}
              data-testid={`cal-day-${iso}`}
              className={`min-h-[92px] text-left border-b border-r border-[#F0EFEA] p-1.5 align-top transition-colors ${inMonth ? "bg-white hover:bg-[#FCFCFB]" : "bg-[#FAFAF8]"} ${closed && inMonth ? "bg-[repeating-linear-gradient(45deg,#F9F6F0,#F9F6F0_6px,#F4EFE5_6px,#F4EFE5_12px)]" : ""}`}>
              <div className="flex items-center justify-between mb-1">
                <span className={`text-xs ${isToday ? "h-5 w-5 rounded-full bg-[#2D4A22] text-white flex items-center justify-center font-semibold" : inMonth ? "text-[#2C2C2C]" : "text-[#C4C2B6]"}`}>{d.getDate()}</span>
                {closed && inMonth && <span className="text-[8px] uppercase text-[#B45309] font-semibold">Fermé</span>}
              </div>
              <div className="space-y-1">
                {dayS.slice(0, 3).map((s) => (
                  <div key={s.id} onClick={(e) => { e.stopPropagation(); onSessionClick && onSessionClick(s); }}
                    data-testid={`cal-session-${s.id}`}
                    className="truncate rounded px-1.5 py-0.5 text-[10px] font-medium text-white cursor-pointer"
                    style={{ backgroundColor: TYPE_COLOR[s.type] || "#2D4A22" }}
                    title={s.titre}>
                    {s.heure_debut ? `${s.heure_debut} ` : ""}{s.titre}
                  </div>
                ))}
                {dayS.length > 3 && <div className="text-[10px] text-[#7C7C7C] pl-1">+{dayS.length - 3} autre(s)</div>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
