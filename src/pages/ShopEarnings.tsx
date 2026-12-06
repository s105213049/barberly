import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useSignedInUser } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { DISPLAY_TZ, dayKey, formatDateTime } from "@/lib/booking";
import { errMessage } from "@/lib/errors";
import { usePageMeta } from "@/lib/page-meta";
import {
  PAYOUT_STATUS_LABEL,
  monthKey,
  splitPrice,
  type OwedRow,
  type Payout,
  type Totals,
} from "@/lib/payouts";
import { DEFAULT_SETTINGS, formatMoney, usePlatformSettings } from "@/lib/shop";

type PaidOutBooking = {
  id: string;
  price: number;
  paid_at: string | null;
  payout_id: string | null;
  services: { name: string; barbers: { name: string } | null } | null;
};

type EarningLine = { paidAt: string | null; price: number; platformCut: number; shopCut: number };

function totalsOf(lines: EarningLine[]): Totals {
  return lines.reduce<Totals>(
    (t, l) => ({
      count: t.count + 1,
      gross: t.gross + l.price,
      platformCut: t.platformCut + l.platformCut,
      shopCut: t.shopCut + l.shopCut,
    }),
    { count: 0, gross: 0, platformCut: 0, shopCut: 0 },
  );
}

/**
 * /shop/earnings — read-only mirror of the shop's own settlement state, all barbers combined.
 * Owed = paid bookings not in a payout; in a payout = grouped by batch with its status.
 * Cancelled payouts are hidden: their bookings are back in the owed list.
 */
export default function ShopEarnings() {
  usePageMeta("Earnings — Barberly", "Your shop earnings.", { noindex: true });
  const user = useSignedInUser();
  const { data: settings = DEFAULT_SETTINGS } = usePlatformSettings();
  const money = (n: number) => formatMoney(n, settings);

  const owed = useQuery({
    queryKey: ["shop_owed", user.id],
    queryFn: async (): Promise<OwedRow[]> => {
      const { data, error } = await supabase
        .from("owed_bookings")
        .select("*")
        .eq("shop_id", user.id)
        .order("paid_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const payouts = useQuery({
    queryKey: ["shop_payouts", user.id],
    queryFn: async () => {
      const { data: batches, error } = await supabase
        .from("payouts")
        .select("*")
        .eq("shop_id", user.id)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const ids = batches.map((p) => p.id);
      let bookings: PaidOutBooking[] = [];
      if (ids.length) {
        const { data, error: failure } = await supabase
          .from("bookings")
          .select("id, price, paid_at, payout_id, services(name, barbers(name))")
          .in("payout_id", ids)
          .order("paid_at", { ascending: false });
        if (failure) throw failure;
        bookings = data as PaidOutBooking[];
      }
      return { batches: batches as Payout[], bookings };
    },
  });

  const owedLines: EarningLine[] = (owed.data ?? []).map((r) => ({
    paidAt: r.paid_at,
    price: r.price ?? 0,
    platformCut: r.platform_cut ?? 0,
    shopCut: r.shop_cut ?? 0,
  }));
  const pctOf = new Map((payouts.data?.batches ?? []).map((p) => [p.id, p.platform_pct]));
  const paidOutLines: EarningLine[] = (payouts.data?.bookings ?? []).map((b) => ({
    paidAt: b.paid_at,
    price: b.price,
    ...splitPrice(b.price, pctOf.get(b.payout_id ?? "") ?? 0),
  }));
  const all = [...owedLines, ...paidOutLines];
  const thisMonth = monthKey(new Date().toISOString());
  const month = totalsOf(all.filter((l) => l.paidAt && monthKey(l.paidAt) === thisMonth));
  const lifetime = totalsOf(all);
  const owedTotal = totalsOf(owedLines);

  const loading = owed.isPending || payouts.isPending;
  const error = owed.error ?? payouts.error;

  return (
    <AppShell>
      <main className="dash fade-in">
        <div className="dash-intro">
          <span className="eyebrow">Your shop</span>
          <h1>Earnings</h1>
          <p>
            We settle and pay out your earnings in batches to the bank account in your shop setup.
            Times are shown in {DISPLAY_TZ}.
          </p>
        </div>

        {loading && <LoaderCircle className="mx-auto animate-spin" />}
        {error && <p className="dash-error">{errMessage(error)}</p>}

        {!loading && !error && (
          <>
            <section className="dash-card">
              <div className="earn-summary">
                {[
                  ["This month", month],
                  ["All time", lifetime],
                ].map(([label, t]) => {
                  const totals = t as Totals;
                  return (
                    <div key={label as string} className="earn-box">
                      <h4>{label as string}</h4>
                      <p className="dash-meta">
                        {totals.count} paid booking{totals.count === 1 ? "" : "s"} · gross{" "}
                        {money(totals.gross)} · platform {money(totals.platformCut)}
                      </p>
                      <strong>Your earnings {money(totals.shopCut)}</strong>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="dash-card">
              <div className="dash-card-head">
                <div>
                  <h2>Owed to you</h2>
                  <p>Paid bookings not in a payout yet.</p>
                </div>
                <span className="dash-pill">{money(owedTotal.shopCut)}</span>
              </div>
              {owedLines.length === 0 ? (
                <p className="dash-note">Nothing owed right now.</p>
              ) : (
                <div className="my-bookings">
                  {owed.data!.map((r) => (
                    <article key={r.booking_id} className="my-booking">
                      <div className="my-booking-main">
                        <span className="dash-tag">Owed</span>
                        <h3>{r.barber_name}</h3>
                        <p className="dash-meta">
                          Paid {r.paid_at ? formatDateTime(r.paid_at) : "—"} · price{" "}
                          {money(r.price ?? 0)} · platform {money(r.platform_cut ?? 0)}
                        </p>
                      </div>
                      <div className="my-booking-side">
                        <strong>{money(r.shop_cut ?? 0)}</strong>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="dash-card">
              <div className="dash-card-head">
                <div>
                  <h2>In a payout</h2>
                  <p>Batches the platform has built for you, and whether the transfer is done.</p>
                </div>
              </div>
              {payouts.data!.batches.length === 0 ? (
                <p className="dash-note">No payouts yet.</p>
              ) : (
                <div className="payout-ledger">
                  {payouts.data!.batches.map((p) => {
                    const items = payouts.data!.bookings.filter((b) => b.payout_id === p.id);
                    return (
                      <article key={p.id} className="payout-card">
                        <div className="payout-card-main">
                          <span className={`dash-tag payout-status-${p.status}`}>
                            {PAYOUT_STATUS_LABEL[p.status] ?? p.status}
                            {p.status === "transferred" && p.marked_transferred_at
                              ? ` · ${dayKey(p.marked_transferred_at)}`
                              : ""}
                          </span>
                          <h3>
                            {p.bookings_count} booking{p.bookings_count === 1 ? "" : "s"} · gross{" "}
                            {money(p.gross)}
                          </h3>
                          <p className="dash-meta">
                            Built {formatDateTime(p.created_at)} · platform {money(p.platform_cut)}{" "}
                            ({Math.round(p.platform_pct * 100)}%)
                            {p.note ? ` · ${p.note}` : ""}
                          </p>
                          <ul className="earn-items">
                            {items.map((b) => (
                              <li key={b.id} className="dash-meta">
                                {b.services?.barbers?.name ?? "Barber"} ·{" "}
                                {b.services?.name ?? "Service"} ·{" "}
                                {b.paid_at ? formatDateTime(b.paid_at) : "—"} · {money(b.price)}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="my-booking-side">
                          <strong>{money(p.shop_cut)}</strong>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
