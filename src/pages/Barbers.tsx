import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LoaderCircle, MapPin, Scissors, Search, Sparkles } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { repPhoto, useBarberDirectory, type DirectoryBarber } from "@/lib/booking";
import { DEFAULT_SETTINGS, formatMoney, usePlatformSettings } from "@/lib/shop";
import { errMessage } from "@/lib/errors";

const FILTERS = ["all", "cut", "color", "perm", "beard"] as const;
type Filter = (typeof FILTERS)[number];

function matches(barber: DirectoryBarber, filter: Filter, query: string) {
  if (filter !== "all" && !barber.services.some((s) => s.category === filter)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [barber.name, barber.address ?? "", barber.intro ?? ""]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

/** /barbers — public marketplace grid of every barber, with search + category filter. */
export default function Barbers() {
  usePageMeta(
    "Find a barber — Barberly",
    "Browse every barber on Barberly, see their work, and book a time.",
  );
  const { data: barbers, isPending, error } = useBarberDirectory();
  const { data: settings = DEFAULT_SETTINGS } = usePlatformSettings();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const shown = useMemo(
    () => (barbers ?? []).filter((b) => matches(b, filter, query)),
    [barbers, filter, query],
  );

  return (
    <AppShell>
      <main className="market fade-in">
        <div className="market-intro">
          <span className="eyebrow">Find a barber</span>
          <h1>Every chair, one place.</h1>
          <p>See each barber’s work, pick a service, and book the time that suits you.</p>
        </div>
        <div className="market-tools">
          <label className="search-form market-search">
            <Search size={16} className="text-muted-foreground" />
            <input
              aria-label="Search barbers by name or address"
              placeholder="Search by name or address"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="filter-row" aria-label="Filter by service">
            {FILTERS.map((value) => (
              <Button
                key={value}
                variant={filter === value ? "selected" : "chip"}
                className="h-7 px-3 text-[10px]"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
              >
                {value === "all" && <Sparkles className="size-3" />}
                {value === "all" ? "All" : value}
              </Button>
            ))}
          </div>
        </div>

        {isPending && <LoaderCircle className="mx-auto animate-spin" />}
        {error && <p className="dash-error text-center">{errMessage(error)}</p>}

        <div className="barber-grid market-grid">
          {shown.map((barber) => {
            const image = repPhoto(barber.barber_photos);
            const categories = [...new Set(barber.services.map((s) => s.category))];
            const from = barber.services.length
              ? Math.min(...barber.services.map((s) => s.price))
              : null;
            return (
              <Link
                key={barber.id}
                to={`/barbers/${barber.id}`}
                className="barber-card"
                aria-label={`View ${barber.name}`}
              >
                <div className="card-image-wrap">
                  {image ? (
                    <img className="barber-image" src={image} alt={`Work by ${barber.name}`} />
                  ) : (
                    <div className="barber-image market-placeholder">
                      <Scissors size={36} strokeWidth={1.2} />
                    </div>
                  )}
                </div>
                <div className="barber-content">
                  <h3 className="barber-name">{barber.name}</h3>
                  {barber.address && (
                    <span className="barber-location">
                      <MapPin size={10} />
                      {barber.address}
                    </span>
                  )}
                  {barber.intro && <p className="market-intro-line">{barber.intro}</p>}
                  <div className="service-tags">
                    {categories.map((c) => (
                      <span className="service-tag" key={c}>
                        {c}
                      </span>
                    ))}
                  </div>
                  <div className="card-bottom">
                    <span className="text-muted-foreground">
                      {barber.services.length} service{barber.services.length === 1 ? "" : "s"}
                    </span>
                    {from !== null && (
                      <span className="card-price">
                        <span className="text-muted-foreground">from </span>
                        <strong>{formatMoney(from, settings)}</strong>
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        {barbers && shown.length === 0 && (
          <div className="py-14 text-center text-sm text-muted-foreground">
            {barbers.length === 0 ? "No barbers have opened yet." : "No barbers match your search."}
            {barbers.length > 0 && (
              <Button
                variant="link"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        )}
      </main>
    </AppShell>
  );
}
