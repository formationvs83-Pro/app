import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LayoutDashboard, Users, GraduationCap, CalendarDays, BookOpen, Leaf } from "lucide-react";

const nav = [
  { to: "/", label: "Tableau de bord", icon: LayoutDashboard, testid: "nav-dashboard", end: true },
  { to: "/apprenants", label: "Apprenants", icon: Users, testid: "nav-apprenants" },
  { to: "/formations", label: "Formations & Référentiels", icon: GraduationCap, testid: "nav-formations" },
  { to: "/planning", label: "Planning", icon: CalendarDays, testid: "nav-planning" },
  { to: "/ressources", label: "Ressources", icon: BookOpen, testid: "nav-ressources" },
];

export default function Layout() {
  const location = useLocation();
  return (
    <div className="min-h-screen flex bg-[#F9F8F6] text-[#2C2C2C]">
      <aside className="w-64 shrink-0 border-r border-[#E5E4DE] bg-white hidden md:flex flex-col fixed h-screen">
        <div className="px-6 py-7 border-b border-[#E5E4DE]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-[#2D4A22] flex items-center justify-center">
              <Leaf className="h-5 w-5 text-white" strokeWidth={2} />
            </div>
            <div>
              <div className="font-semibold text-[15px] leading-tight" style={{ fontFamily: "Work Sans" }}>Atelier</div>
              <div className="text-[11px] text-[#7C7C7C] tracking-wide">Pilotage de formation</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-5 space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-testid={item.testid}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-200 ${
                    isActive
                      ? "bg-[#E8F0E9] text-[#2D4A22] font-medium"
                      : "text-[#5C5C5C] hover:bg-[#F0EFEA] hover:text-[#2C2C2C]"
                  }`
                }
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <div className="px-6 py-5 border-t border-[#E5E4DE] text-[11px] text-[#A0A0A0]">
          Entrées permanentes · SAMA · SA · SC
        </div>
      </aside>

      <div className="flex-1 md:ml-64 min-w-0">
        {/* Mobile top nav */}
        <div className="md:hidden flex items-center gap-1 overflow-x-auto border-b border-[#E5E4DE] bg-white px-3 py-2 sticky top-0 z-20">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-1.5 text-xs ${
                  isActive ? "bg-[#E8F0E9] text-[#2D4A22] font-medium" : "text-[#5C5C5C]"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
        <main key={location.pathname} className="animate-fade-in-up p-6 md:p-8 max-w-[1400px] mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
