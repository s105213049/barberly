import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  Search,
  ArrowUpRight,
  BadgeCheck,
  CalendarCheck,
  ShieldCheck,
  Star,
  MapPin,
  Scissors,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuth } from "@/components/AuthProvider";
import { barbers, filterBarbers, services, type ServiceFilter } from "@/lib/barbers";
import man from "@/assets/man.jpg.asset.json";
import woman from "@/assets/woman.jpg.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Barberly — Style with Confident Hair" },
      {
        name: "description",
        content:
          "Discover talented barbers and hairstylists. Find your perfect cut, color, perm or beard service with Barberly.",
      },
      { property: "og:title", content: "Barberly — Style with Confident Hair" },
      {
        property: "og:description",
        content: "Your next favorite stylist is right here. Explore the Barberly marketplace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});
function Home() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<ServiceFilter>("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<(typeof barbers)[number] | null>(null);
  const featured = filterBarbers(filter, query);
  function search(event: FormEvent) {
    event.preventDefault();
    document.getElementById("popular")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  return (
    <div className="page-width">
      <header className="site-header">
        <Link to="/" className="wordmark" aria-label="Barberly home">
          Barberly<span className="text-star">.</span>
        </Link>
        <form className="header-search" onSubmit={search}>
          <Search size={15} />
          <input
            aria-label="Search barbers"
            placeholder="Search for your next good hair day"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        <Button variant="pill" className="h-10 px-6 text-xs" asChild>
          <Link to={user ? "/barbers" : "/login"}>
            {user ? "My account" : "Login"}
            <ArrowUpRight size={14} />
          </Link>
        </Button>
      </header>
      <main>
        <section className="hero fade-in">
          <div>
            <img
              src={man.url}
              alt="Sculpted wavy hairstyle with a clean tapered cut"
              className="hero-photo hero-photo-left"
            />
            <p className="photo-caption">A fresh cut. A fresh perspective.</p>
          </div>
          <div className="hero-center">
            <span className="eyebrow">New Look</span>
            <h1>
              Style with
              <br />
              <em>Confident</em> Hair
            </h1>
            <p className="hero-copy">
              Great hair starts with the right hands.
              <br />
              Find the stylist who gets you.
            </p>
            <form className="search-form" onSubmit={search}>
              <Search size={16} className="text-muted-foreground" />
              <input
                aria-label="Find your stylist or search a style"
                placeholder="Find your stylist or search a style"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button
                variant="pill"
                size="icon"
                type="submit"
                aria-label="Search featured barbers"
                className="size-9"
              >
                <ArrowUpRight />
              </Button>
            </form>
            <div className="filter-row" aria-label="Filter by service">
              {services.map((service) => (
                <Button
                  key={service}
                  variant={filter === service ? "selected" : "chip"}
                  className="h-7 px-3 text-[10px]"
                  onClick={() => setFilter(service)}
                  aria-pressed={filter === service}
                >
                  {service === "All" && <Sparkles className="size-3" />}
                  {service}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <img
              src={woman.url}
              alt="Soft chestnut waves styled by a professional hairstylist"
              className="hero-photo hero-photo-right"
            />
            <p className="photo-caption">Your hair. Your kind of beautiful.</p>
          </div>
        </section>
        <section className="trust-strip" aria-label="Partner brands">
          <span className="trust-label">
            GOOD HAIR, IN
            <br />
            GOOD COMPANY
          </span>
          <span className="partner">L’Oréal Professionnel</span>
          <span className="partner partner-wide">WELLA</span>
          <span className="partner">Kérastase</span>
          <span className="partner partner-wide">REDKEN</span>
          <span className="partner">Davines</span>
        </section>
        <section className="feature-section">
          <h2 className="section-heading">Best booking experience</h2>
          <div className="features">
            {[
              { Icon: BadgeCheck, label: "Verified Barbers" },
              { Icon: CalendarCheck, label: "Instant Booking" },
              { Icon: ShieldCheck, label: "Secure Payment" },
              { Icon: Star, label: "Top-Rated Styles" },
            ].map(({ Icon, label }) => (
              <div className="feature" key={label}>
                <span className="feature-icon">
                  <Icon size={20} strokeWidth={1.4} />
                </span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="popular-section" id="popular">
          <div className="popular-heading">
            <h2 className="section-heading">
              Popular<span className="text-star">.</span>
            </h2>
            <span className="section-note">Good people. Even better hair.</span>
          </div>
          <div className="barber-grid">
            {featured.map((barber) => (
              <Button
                key={barber.name}
                variant="card"
                onClick={() => setSelected(barber)}
                aria-label={`View ${barber.name}`}
              >
                <div className="card-image-wrap">
                  <img
                    className="barber-image"
                    src={barber.image}
                    alt={`${barber.name}, hairstylist at ${barber.shop}`}
                  />
                  <span className="popular-badge">Popular</span>
                </div>
                <div className="barber-content">
                  <h3 className="barber-name">{barber.name}</h3>
                  <span className="barber-location">
                    <MapPin size={10} />
                    {barber.shop} · {barber.location.split(",")[0]}
                  </span>
                  <div className="service-tags">
                    {barber.services.map((service) => (
                      <span className="service-tag" key={service}>
                        {service}
                      </span>
                    ))}
                  </div>
                  <div className="card-bottom">
                    <span className="flex items-center gap-1">
                      <Star className="text-star fill-star size-3" />
                      {barber.rating}
                      <span className="text-muted-foreground">({barber.reviews})</span>
                    </span>
                    <span className="card-price">
                      <span className="text-muted-foreground">from </span>
                      <strong>${barber.price}</strong>
                    </span>
                  </div>
                </div>
              </Button>
            ))}
          </div>
          {featured.length === 0 && (
            <div className="py-14 text-center text-sm text-muted-foreground">
              No stylists match your search.
              <Button
                variant="link"
                onClick={() => {
                  setQuery("");
                  setFilter("All");
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
        </section>
      </main>
      <footer className="site-footer">
        <span className="wordmark">Barberly.</span>
        <span>© 2026 Barberly</span>
        <span className="hidden sm:block">A little confidence, a great haircut.</span>
      </footer>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-3xl">{selected?.name}</DialogTitle>
            <DialogDescription>
              {selected?.shop} · {selected?.location}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3 py-4">
            <Scissors className="text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Barber profiles and booking are coming soon.
            </p>
          </div>
          <Button variant="pill" onClick={() => setSelected(null)}>
            Back to discovering
            <ChevronRight />
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
