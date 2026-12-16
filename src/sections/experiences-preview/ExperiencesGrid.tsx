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

const MIXED_ROW_SIZE = 10;

const vivabox = boxes.find((box) => box.slug === "vivabox") ?? boxes[0];
const MODAL_CTA = {
  href: `/cajas/${vivabox.slug}`,
  label: `Regalar una Vivabox · $${vivabox.price.toLocaleString("es-CO")}`,
};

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

function ExperienceCard({
  exp,
  position,
  onOpen,
}: {
  exp: Experience;
  /** "3 / 16", only in an opened category. */
  position?: string;
  onOpen: () => void;
}) {
  const city = formatCity(exp.city);
  const people = compactPeople(exp.format);
  const large = !!position;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group relative flex flex-col shrink-0 overflow-hidden rounded-[20px] bg-white text-left text-[#18140F] shadow-[0_8px_22px_rgba(24,20,15,0.08)] cursor-pointer transition-transform duration-300 hover:-translate-y-[2px] ${
        large ? "w-[250px] lg:w-[300px]" : "w-[210px] lg:w-[260px]"
      }`}
    >
      <span className={`relative block w-full overflow-hidden ${large ? "h-[185px] lg:h-[215px]" : "h-[140px] lg:h-[170px]"}`}>
        <Image
          src={exp.image || "/images/box-includes/vivabox-caja-regalo.webp"}
          alt={city ? `${exp.title} en ${city}` : exp.title}
          fill
          sizes={large ? "(min-width: 1024px) 300px, 250px" : "(min-width: 1024px) 260px, 210px"}
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
        {position && (
          <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-white px-2.5 py-[5px] text-[11.5px] font-bold">
            {position}
          </span>
        )}
      </span>

      <span className="flex flex-col gap-1.5 px-3 pt-2.5 pb-3">
        <span className="text-sm font-semibold leading-tight">{exp.title}</span>
        {(city || people) && (
          <span className="flex items-center gap-3 text-xs text-[#6B6358]">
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
  opened,
  onOpen,
}: {
  items: Experience[];
  opened?: boolean;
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
        {items.map((exp, i) => (
          <ExperienceCard
            key={`${exp.category}|${exp.title}|${exp.city}|${exp.format}`}
            exp={exp}
            position={opened ? `${i + 1} / ${items.length}` : undefined}
            onOpen={() => onOpen(exp)}
          />
        ))}
      </div>
    </div>
  );
}

function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div role="status" className="mx-5 lg:mx-6 my-4 rounded-[20px] bg-white p-[22px] text-center text-sm leading-normal">
      <p>Por ahora no tenemos ejemplos con esa combinación.</p>
      <button
        type="button"
        onClick={onReset}
        className="mt-2.5 min-h-[44px] rounded-full border border-[#18140F] bg-white px-4 text-[13px] font-bold text-[#18140F] cursor-pointer"
      >
        Quitar filtros
      </button>
    </div>
  );
}

function OptionGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="mt-1.5">
      <legend className="mb-2.5 text-[12.5px] font-bold text-[#5E574D]">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={`min-h-[44px] rounded-full border px-[15px] text-[13.5px] font-semibold cursor-pointer ${
              o.value === value
                ? "border-[#18140F] bg-[#18140F] text-white"
                : "border-[#E2D9CC] bg-white text-[#18140F]"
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
  count,
  onChange,
  onClose,
}: {
  filters: Filters;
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
      className="vb-light fixed inset-0 z-[60] flex flex-col justify-end bg-[#18140F]/40 lg:items-center lg:justify-center"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="filtrar-experiencias"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] flex-col gap-2.5 overflow-y-auto rounded-t-[28px] bg-white px-5 pt-3 pb-[calc(26px+env(safe-area-inset-bottom))] text-[#18140F] lg:w-[420px] lg:rounded-[28px] lg:pt-6"
      >
        <span aria-hidden="true" className="h-1 w-10 self-center rounded-full bg-[#E2D9CC] lg:hidden" />
        <h3 id="filtrar-experiencias" className="mt-1 text-[19px] font-extrabold">Filtrar</h3>
        <OptionGroup label="Personas" options={PEOPLE_OPTIONS} value={filters.people} onChange={(people) => onChange({ ...filters, people })} />
        <OptionGroup label="Lugar" options={PLACE_OPTIONS} value={filters.place} onChange={(place) => onChange({ ...filters, place })} />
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

export default function ExperiencesGrid({ experiences }: { experiences: Experience[] }) {
  const [tab, setTab] = useState("all");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [expanded, setExpanded] = useState(false);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState<Experience | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const closeFilters = useCallback(() => setFilterOpen(false), []);

  const list = applyFilters(experiences, filters);
  const of = (key: string) => list.filter((exp) => exp.category === key);

  const visibleCategories =
    tab !== "all" ? CATEGORIES.filter((c) => c.key === tab) : expanded ? CATEGORIES : [];
  // An empty category disappears, except the opened one: it keeps its title and
  // shows the empty state instead of vanishing under the visitor.
  const sections = visibleCategories
    .map((c) => ({ ...c, items: of(c.key), opened: openCategory === c.key }))
    .filter((s) => s.items.length > 0 || s.opened);
  const mixed = tab === "all" && !expanded ? list.slice(0, MIXED_ROW_SIZE) : [];
  const empty = sections.length === 0 && mixed.length === 0;

  const count = openCategory ? of(openCategory).length : tab === "all" ? list.length : of(tab).length;
  const filtered = filters.people !== "all" || filters.place !== "all";
  const reset = () => setFilters(NO_FILTERS);
  // Remounts the rows when the filters change, so they start from the first card.
  const rowKey = `${filters.people}|${filters.place}`;

  const toggle = () => {
    if (expanded) {
      const section = rootRef.current?.closest("section");
      if (section && section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: "start" });
    }
    setExpanded(!expanded);
    setOpenCategory(null);
  };

  const tabs = [{ key: "all", label: "Todas" }, ...CATEGORIES];

  return (
    <div ref={rootRef}>
      <div className="flex items-center gap-1.5 pl-5 pr-3.5 lg:px-6">
        <div className="flex min-w-0 flex-1 gap-[18px] overflow-x-auto no-scrollbar lg:gap-7">
          {tabs.map((t) => {
            const on = t.key === tab;
            const line = t.key === "all" ? "bg-[#18140F]" : (CATEGORY_COLORS[t.key] ?? DEFAULT_CATEGORY_COLOR).dot;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setTab(t.key);
                  setOpenCategory(null);
                }}
                className={`relative min-h-[44px] shrink-0 text-sm cursor-pointer ${
                  on ? "font-bold text-[#18140F]" : "font-medium text-[#6B6358]"
                }`}
              >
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
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#18140F] shadow-[0_4px_14px_rgba(24,20,15,0.1)] cursor-pointer"
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          {filtered && <span aria-hidden="true" className="absolute top-[9px] right-[9px] h-2 w-2 rounded-full bg-primary" />}
        </button>
      </div>

      {empty && <EmptyState onReset={reset} />}

      {mixed.length > 0 && (
        <div className="mt-2">
          <ExperienceRow key={rowKey} items={mixed} onOpen={setSelected} />
        </div>
      )}

      {sections.map((s) => (
        <div key={s.key}>
          <div className="flex min-h-[44px] items-center gap-2.5 pt-2 pl-5 pr-4 lg:px-6">
            <span aria-hidden="true" className={`h-[22px] w-1.5 shrink-0 rounded ${(CATEGORY_COLORS[s.key] ?? DEFAULT_CATEGORY_COLOR).dot}`} />
            <h3 className="min-w-0 flex-1 text-[17px] font-bold text-[#18140F]">
              {s.label}
              {s.opened && ` · ${s.items.length}`}
            </h3>
            {s.opened ? (
              <button type="button" onClick={() => setOpenCategory(null)} className="min-h-[44px] shrink-0 pl-2.5 pr-1 text-[13px] font-bold text-[#3D3730] cursor-pointer">
                Cerrar
              </button>
            ) : (
              <button type="button" onClick={() => setOpenCategory(s.key)} className="flex min-h-[44px] shrink-0 items-center gap-0.5 pl-2.5 pr-1 text-[13px] font-bold text-[#3D3730] cursor-pointer">
                Ver todas {s.items.length}
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          {s.items.length === 0 ? (
            <EmptyState onReset={reset} />
          ) : (
            <>
              <ExperienceRow key={`${rowKey}|${s.opened}`} items={s.items} opened={s.opened} onOpen={setSelected} />
              {s.opened && (
                <p className="px-5 pb-2.5 text-[12.5px] text-[#6B6358] lg:px-6">
                  Desliza para ver {s.items.length === 1 ? "la experiencia" : `las ${s.items.length} experiencias`} →
                </p>
              )}
            </>
          )}
        </div>
      ))}

      {tab === "all" && list.length > 0 && (
        <div className="flex justify-center px-5 pt-1.5">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            className="min-h-[44px] rounded-full bg-white px-5 text-[13.5px] font-bold text-[#18140F] shadow-[0_4px_14px_rgba(24,20,15,0.08)] cursor-pointer"
          >
            {expanded ? "Ver menos" : "Ver más experiencias"}
          </button>
        </div>
      )}

      {filterOpen && (
        <FilterSheet filters={filters} count={count} onChange={setFilters} onClose={closeFilters} />
      )}

      <ExperienceModal experience={selected} onClose={() => setSelected(null)} cta={MODAL_CTA} />
    </div>
  );
}
