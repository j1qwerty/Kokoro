/** Mobile bottom navigation (hidden on desktop). */

import { Icon } from "./ui";

export type MobileTab = "create" | "stream" | "library";

const TABS: { id: MobileTab; label: string; icon: string }[] = [
  { id: "create", label: "Create", icon: "tuning" },
  { id: "stream", label: "Stream", icon: "wave" },
  { id: "library", label: "Library", icon: "book" },
];

export default function BottomNav({ active, onChange }: { active: MobileTab; onChange: (tab: MobileTab) => void }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-md xl:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 0px)" }}
      role="tablist"
    >
      <div className="mx-auto flex max-w-md">
        {TABS.map(({ id, label, icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              role="tab"
              aria-selected={isActive}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 transition-colors duration-200 ${
                isActive ? "text-golddeep" : "text-dim hover:text-muted"
              }`}
            >
              <span className="relative">
                <Icon name={icon} className={`h-5 w-5 ${isActive ? "text-gold" : ""}`} />
                {isActive ? <span className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-gold" /> : null}
              </span>
              <span className="text-[10px] font-medium tracking-[0.16em] uppercase">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
