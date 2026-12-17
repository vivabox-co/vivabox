"use client";

import Image from "next/image";
import { useState, useRef, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight, MapPin, Users, SlidersHorizontal } from "lucide-react";
import ExperienceModal from "@/components/ExperienceModal";
import { boxes } from "@/data/boxes";
import type { Experience } from "@/types/experience";
import { CATEGORY_COLORS, DEFAULT_CATEGORY_COLOR, formatCity } from "@/data/categories";
import {
  CATEGORIES,
  NO_FILTERS,
  applyFilters,
  compactPeople,
  examplesLabel,
  type Filters,
  type People,
  type Place,
} from "./filters";

const vivabox = boxes.find((box) => box.slug === "vivabox") ?? boxes[0];
const MODAL_CTA = {
  href: `/cajas/${vivabox.slug}`,
  label: `Regalar una Vivabox · $${vivabox.price.toLocaleString("es-CO")}`,
};

type Tone = "light" | "dark";

// The homepage renders the light tone, the product page the dark one.
const TONES = {
  light: {
    card: "bg-white text-[#18140F] shadow-[0_8px_22px_rgba(24,20,15,0.08)]",
    meta: "text-[#6B6358]",
    tabOn: "text-[#18140F]",
    tabOff: "text-[#5E574D]",
    allLine: "bg-[#18140F]",
    filterButton: "bg-white text-[#18140F] shadow-[0_4px_14px_rgba(24,20,15,0.1)]",
    empty: "bg-white",
    emptyButton: "border-[#18140F] bg-white text-[#18140F]",
    overlay: "vb-light bg-[#18140F]/40",
    sheet: "bg-white text-[#18140F]",
    handle: "bg-[#E2D9CC]",
    legend: "text-[#5E574D]",
    optionOn: "border-[#18140F] bg-[#18140F] text-white",
    optionOff: "border-[#E2D9CC] bg-white text-[#18140F]",
  },
  dark: {
    card: "bg-[#241E17] text-[#F5F0E8] ring-1 ring-inset ring-white/10 shadow-[0_8px_22px_rgba(0,0,0,0.45)]",
    meta: "text-[#F5F0E8]/65",
    tabOn: "text-[#F5F0E8]",
    tabOff: "text-[#F5F0E8]/65",
    allLine: "bg-[#F5F0E8]",
    filterButton: "bg-[#241E17] text-[#F5F0E8] ring-1 ring-inset ring-white/15 shadow-[0_4px_14px_rgba(0,0,0,0.45)]",
    empty: "bg-[#241E17] text-[#F5F0E8]",
    emptyButton: "border-[#F5F0E8]/60 bg-transparent text-[#F5F0E8]",
    overlay: "bg-black/60",
    sheet: "bg-[#241E17] text-[#F5F0E8] ring-1 ring-inset ring-white/10",
    handle: "bg-white/20",
    legend: "text-[#F5F0E8]/65",
    optionOn: "border-[#F5F0E8] bg-[#F5F0E8] text-[#18140F]",
    optionOff: "border-white/15 bg-transparent text-[#F5F0E8]",
  },
} satisfies Record<Tone, Record<string, string>>;

const PEOPLE_OPTIONS: { value: People; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "1", label: "1 persona" },
  { value: "2", label: "2 personas" },
];

const PLACE_OPTIONS: { value: Place; label: string }[] = [
  { value: "all", label: "Donde sea" },
  { value: "bogota", label: "En Bogotá" },
  { value: "fuera", label: "Fuera de la ciudad" },
];

function ExperienceCard({ exp, tone, showCategory, onOpen }: { exp: Experience; tone: Tone; showCategory: boolean; onOpen: () => void }) {
  const city = formatCity(exp.city);
  const people = compactPeople(exp.format);
  const color = CATEGORY_COLORS[exp.category] ?? DEFAULT_CATEGORY_COLOR;
  const label = CATEGORIES.find((c) => c.key === exp.category)?.label;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group relative flex w-[210px] shrink-0 flex-col overflow-hidden rounded-[20px] text-left cursor-pointer transition-transform duration-300 hover:-translate-y-[2px] lg:w-[260px] ${TONES[tone].card}`}
    >
      <span className="relative block h-[140px] w-full overflow-hidden lg:h-[170px]">
        <Image
          src={exp.image || "/images/box-includes/vivabox-caja-regalo.webp"}
          alt={city ? `${exp.title} en ${city}` : exp.title}
          fill
          sizes="(min-width: 1024px) 260px, 210px"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
        <span aria-hidden="true" className={`absolute inset-y-0 left-0 z-10 w-1.5 ${color.dot}`} />
        {showCategory && label && (
          <span
            className={`absolute top-2.5 left-4 z-10 rounded-full px-2.5 py-1.5 text-[11.5px] font-semibold leading-none text-white ${color.bg}`}
          >
            {label}
          </span>
        )}
      </span>

      <span className="flex flex-col gap-1.5 py-2.5 pl-4 pr-3 pb-3">
        <span className="text-sm font-semibold leading-tight">{exp.title}</span>
        {(city || people) && (
          <span className={`flex items-center gap-3 text-xs ${TONES[tone].meta}`}>
            {city && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin size={13} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{city}</span>
              </span>
            )}
            {people && (
              <span className="flex shrink-0 items-center gap-1">
                <Users size={13} aria-hidden="true" />
                <span>{people}</span>
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}

function ExperienceRow({
  items,
  tone,
  showCategory,
  onOpen,
}: {
  items: Experience[];
  tone: Tone;
  showCategory: boolean;
  onOpen: (exp: Experience) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, items]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = scrollRef.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.75, behavior: "smooth" });
  };

  // Horizontal scroll has no discoverable affordance with a mouse.
  const arrowClass = (visible: boolean) =>
    `vb-icon-btn hidden lg:flex absolute top-1/2 -translate-y-1/2 z-20 w-10 h-10 transition-opacity duration-200 ${
      visible ? "opacity-100" : "opacity-0 pointer-events-none"
    }`;

  return (
    <div className="relative">
      <button type="button" onClick={() => scrollByPage(-1)} aria-label="Ver experiencias anteriores" className={`${arrowClass(canScrollLeft)} left-1`}>
        <ChevronLeft size={20} className="text-primary" />
      </button>
      <button type="button" onClick={() => scrollByPage(1)} aria-label="Ver experiencias siguientes" className={`${arrowClass(canScrollRight)} right-1`}>
        <ChevronRight size={20} className="text-primary" />
      </button>

      <div ref={scrollRef} className="flex gap-3 lg:gap-4 overflow-x-auto no-scrollbar px-5 lg:px-6 pt-1.5 pb-4">
        {items.map((exp) => (
          <ExperienceCard
            key={`${exp.category}|${exp.title}|${exp.city}|${exp.format}`}
            exp={exp}
            tone={tone}
            showCategory={showCategory}
            onOpen={() => onOpen(exp)}
          />
        ))}
      </div>
    </div>
  );
}

function EmptyState({ tone, onReset }: { tone: Tone; onReset: () => void }) {
  return (
    <div role="status" className={`mx-5 lg:mx-6 my-4 rounded-[20px] p-[22px] text-center text-sm leading-normal ${TONES[tone].empty}`}>
      <p>Por ahora no tenemos ejemplos con esa combinación.</p>
      <button
        type="button"
        onClick={onReset}
        className={`mt-2.5 min-h-[44px] rounded-full border px-4 text-[13px] font-bold cursor-pointer ${TONES[tone].emptyButton}`}
      >
        Quitar filtros
      </button>
    </div>
  );
}

function OptionGroup<T extends string>({
  label,
  tone,
  options,
  value,
  onChange,
}: {
  label: string;
  tone: Tone;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="mt-1.5">
      <legend className={`mb-2.5 text-[12.5px] font-bold ${TONES[tone].legend}`}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={`min-h-[44px] rounded-full border px-[15px] text-[13.5px] font-semibold cursor-pointer ${
              o.value === value ? TONES[tone].optionOn : TONES[tone].optionOff
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function FilterSheet({
  filters,
  tone,
  count,
  onChange,
  onClose,
}: {
  filters: Filters;
  tone: Tone;
  count: number;
  onChange: (filters: Filters) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-[60] flex flex-col justify-end lg:items-center lg:justify-center ${TONES[tone].overlay}`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="filtrar-experiencias"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90dvh] flex-col gap-2.5 overflow-y-auto rounded-t-[28px] px-5 pt-3 pb-[calc(26px+env(safe-area-inset-bottom))] lg:w-[420px] lg:rounded-[28px] lg:pt-6 ${TONES[tone].sheet}`}
      >
        <span aria-hidden="true" className={`h-1 w-10 self-center rounded-full lg:hidden ${TONES[tone].handle}`} />
        <h3 id="filtrar-experiencias" className="mt-1 text-[19px] font-extrabold">Filtrar</h3>
        <OptionGroup tone={tone} label="Personas" options={PEOPLE_OPTIONS} value={filters.people} onChange={(people) => onChange({ ...filters, people })} />
        <OptionGroup tone={tone} label="Lugar" options={PLACE_OPTIONS} value={filters.place} onChange={(place) => onChange({ ...filters, place })} />
        <button
          type="button"
          onClick={onClose}
          className="mt-2.5 min-h-[50px] rounded-[18px] bg-primary text-[15px] font-extrabold text-[#18140F] cursor-pointer"
        >
          Ver {examplesLabel(count)}
        </button>
      </div>
    </div>
  );
}

export default function ExperiencesGrid({
  experiences,
  tone = "light",
  cta = MODAL_CTA,
}: {
  experiences: Experience[];
  tone?: Tone;
  /** Buy button of the experience modal. */
  cta?: { href: string; label: string };
}) {
  const [tab, setTab] = useState("all");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState<Experience | null>(null);

  const closeFilters = useCallback(() => setFilterOpen(false), []);

  const list = applyFilters(experiences, filters);
  const items = tab === "all" ? list : list.filter((exp) => exp.category === tab);
  const filtered = filters.people !== "all" || filters.place !== "all";

  const tabs = [{ key: "all", label: "Todas" }, ...CATEGORIES];

  return (
    <div>
      <div className="flex items-center gap-1.5 pl-5 pr-3.5 lg:px-6">
        <div className="flex min-w-0 flex-1 gap-[18px] overflow-x-auto no-scrollbar lg:gap-7">
          {tabs.map((t) => {
            const on = t.key === tab;
            const line = t.key === "all" ? TONES[tone].allLine : (CATEGORY_COLORS[t.key] ?? DEFAULT_CATEGORY_COLOR).dot;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => setTab(t.key)}
                className={`relative flex min-h-[44px] shrink-0 items-center gap-1.5 text-sm cursor-pointer ${
                  on ? `font-bold ${TONES[tone].tabOn}` : `font-medium ${TONES[tone].tabOff}`
                }`}
              >
                {t.key !== "all" && <span aria-hidden="true" className={`h-[9px] w-[9px] shrink-0 rounded-full ${line}`} />}
                {t.label}
                {on && <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-[3px] ${line}`} />}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label={filtered ? "Filtrar por personas y lugar (filtros activos)" : "Filtrar por personas y lugar"}
          className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full cursor-pointer ${TONES[tone].filterButton}`}
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          {filtered && <span aria-hidden="true" className="absolute top-[9px] right-[9px] h-2 w-2 rounded-full bg-primary" />}
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState tone={tone} onReset={() => setFilters(NO_FILTERS)} />
      ) : (
        <div className="mt-2">
          {/* The key sends the row back to its first card when the tab or the filters change. */}
          <ExperienceRow key={`${tab}|${filters.people}|${filters.place}`} items={items} tone={tone} showCategory={tab === "all"} onOpen={setSelected} />
        </div>
      )}

      {filterOpen && (
        <FilterSheet tone={tone} filters={filters} count={items.length} onChange={setFilters} onClose={closeFilters} />
      )}

      <ExperienceModal experience={selected} onClose={() => setSelected(null)} cta={cta} />
    </div>
  );
}
