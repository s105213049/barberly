import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, LoaderCircle, Wallet } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { DISPLAY_TZ, dayKey, formatDateTime } from "@/lib/booking";
import { errMessage } from "@/lib/errors";
import { usePageMeta } from "@/lib/page-meta";
import {
  EMPTY_FILTER,
  PAYOUT_STATUS_LABEL,
  filterOwed,
  monthKey,
  shopMonthIds,
  sumOwed,
  type OwedFilter,
  type OwedRow,
  type Payout,
} from "@/lib/payouts";
import { DEFAULT_SETTINGS, formatMoney, usePlatformSettings } from "@/lib/shop";

type ShopBank = {
  display_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
};
type LedgerRow = Payout & { shop: ShopBank | null };

const OWED_KEY = ["admin_owed"] as const;
const LEDGER_KEY = ["admin_payouts"] as const;

/**
 * /admin/payouts — the admin settles what the platform owes each shop.
 * Part 1: the live owed pool (paid bookings not in a payout) → pick one shop's bookings → build.
 * Part 2: the payout ledger → record the bank transfer, or cancel a batch built by mistake.
 * No money moves here: the transfer happens in the admin's own online banking.
 */
export default function AdminPayouts() {
  usePageMeta("Payouts — Barberly", "Settle shop earnings.", { noindex: true });
  const queryClient = useQueryClient();
  const { data: settings = DEFAULT_SETTINGS } = usePlatformSettings();
  const money = (n: number) => formatMoney(n, settings);

  const owed = useQuery({
    queryKey: OWED_KEY,
    queryFn: async (): Promise<OwedRow[]> => {
      const { data, error } = await supabase
        .from("owed_bookings")
        .select("*")
        .order("paid_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const customerIds = useMemo(
    () => [...new Set((owed.data ?? []).map((r) => r.customer_id).filter(Boolean))] as string[],
    [owed.data],
  );
  const customers = useQuery({
    queryKey: ["admin_customers", customerIds],
    enabled: customerIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, email")
        .in("id", customerIds);
      if (error) throw error;
      return new Map(data.map((p) => [p.id, p.display_name?.trim() || p.email || "Customer"]));
    },
  });
  const customerLabel = (id: string | null) =>
    (id && customers.data?.get(id)) || (id ? `${id.slice(0, 8)}…` : "—");

  const ledger = useQuery({
    queryKey: LEDGER_KEY,
    queryFn: async (): Promise<LedgerRow[]> => {
      const { data, error } = await supabase
        .from("payouts")
        .select(
          "*, shop:profiles!payouts_shop_id_fkey(display_name, bank_account_name, bank_account_number)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as LedgerRow[];
    },
  });

  const [filter, setFilter] = useState<OwedFilter>(EMPTY_FILTER);
  const [month, setMonth] = useState(() => monthKey(new Date().toISOString()));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [building, setBuilding] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [refs, setRefs] = useState<Record<string, string>>({});

  const rows = useMemo(() => owed.data ?? [], [owed.data]);
  const shops = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) if (r.shop_id) map.set(r.shop_id, r.shop_name?.trim() || "Unnamed shop");
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const visible = filterOwed(rows, filter, customerLabel);
  const picked = rows.filter((r) => r.booking_id && selected.has(r.booking_id));
  const pickedShop = picked[0]?.shop_id ?? null;
  const totals = sumOwed(picked);
  const pickedOk = picked.length > 0 && picked.every((r) => r.shop_id === pickedShop);

  function toggle(row: OwedRow) {
    if (!row.booking_id) return;
    const next = new Set(selected);
    if (next.has(row.booking_id)) next.delete(row.booking_id);
    else next.add(row.booking_id);
    setSelected(next);
  }

  function selectShopMonth() {
    if (!filter.shopId) {
      toast.error("Choose a shop in the filter first.");
      return;
    }
    const ids = shopMonthIds(rows, filter.shopId, month);
    if (ids.length === 0) {
      toast.message("This shop has nothing owed for that month.");
      return;
    }
    setSelected(new Set(ids));
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: OWED_KEY }),
      queryClient.invalidateQueries({ queryKey: LEDGER_KEY }),
    ]);
  }

  async function build() {
    if (!pickedOk) return;
    setBuilding(true);
    const { error } = await supabase.rpc("build_payout", {
      p_booking_ids: picked.map((r) => r.booking_id!),
      p_note: note.trim(), // blank → NULL in the RPC
    });
    setBuilding(false);
    if (error) {
      toast.error(errMessage(error, "Could not build the payout."));
      return;
    }
    toast.success(
      `Payout built for ${picked[0]?.shop_name ?? "the shop"}: ${money(totals.shopCut)}.`,
    );
    setSelected(new Set());
    setNote("");
    await refresh();
  }

  async function markTransferred(id: string) {
    setActing(id);
    const { error } = await supabase.rpc("mark_payout_transferred", {
      p_payout_id: id,
      p_bank_reference: refs[id]?.trim() ?? "", // blank keeps it empty
    });
    setActing(null);
    if (error) {
      toast.error(errMessage(error, "Could not mark the payout as transferred."));
      return;
    }
    toast.success("Marked as transferred.");
    await refresh();
  }

  async function cancel(id: string) {
    setActing(id);
    const { error } = await supabase.rpc("cancel_payout", { p_payout_id: id });
    setActing(null);
    setConfirmCancel(null);
    if (error) {
      toast.error(errMessage(error, "Could not cancel the payout."));
      return;
    }
    toast.success("Payout cancelled. Its bookings are owed again.");
    await refresh();
  }

  const setF = (patch: Partial<OwedFilter>) => setFilter((f) => ({ ...f, ...patch }));

  return (
    <AppShell>
      <main className="dash fade-in">
        <div className="dash-intro">
          <span className="eyebrow">Admin</span>
          <h1>Payouts</h1>
          <p>
            Pick one shop’s paid bookings, build a payout, transfer the shop cut from your own bank,
            then record it here. Times are shown in {DISPLAY_TZ}.
          </p>
        </div>

        <section className="dash-card">
          <div className="dash-card-head">
            <div>
              <h2>Owed to shops</h2>
              <p>Paid bookings that are not in any payout yet. The split uses the rate in force.</p>
            </div>
            <span className="dash-pill">
              {rows.length} owed · {money(sumOwed(rows).shopCut)}
            </span>
          </div>

          <div className="payout-filters dash-form">
            <label className="field">
              <span>Shop</span>
              <select value={filter.shopId} onChange={(e) => setF({ shopId: e.target.value })}>
                <option value="">All shops</option>
                {shops.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Customer</span>
              <input
                value={filter.customer}
                placeholder="Name or email"
                onChange={(e) => setF({ customer: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Paid from</span>
              <input
                type="date"
                value={filter.from}
                onChange={(e) => setF({ from: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Paid to</span>
              <input type="date" value={filter.to} onChange={(e) => setF({ to: e.target.value })} />
            </label>
          </div>
          <div className="payout-helper">
            <input
              type="month"
              value={month}
              aria-label="Month"
              onChange={(e) => setMonth(e.target.value)}
            />
            <Button variant="chip" className="h-8 px-3 text-[10px]" onClick={selectShopMonth}>
              Select all owed for this shop this month
            </Button>
            {selected.size > 0 && (
              <Button
                variant="chip"
                className="h-8 px-3 text-[10px]"
                onClick={() => setSelected(new Set())}
              >
                Clear selection
              </Button>
            )}
          </div>

          {owed.isPending && <LoaderCircle className="mx-auto mt-6 animate-spin" />}
          {owed.error && <p className="dash-error">{errMessage(owed.error)}</p>}
          {owed.data && visible.length === 0 && (
            <p className="dash-note">Nothing owed{rows.length ? " matches these filters" : ""}.</p>
          )}
          {visible.length > 0 && (
            <div className="payout-table" role="table" aria-label="Owed bookings">
              <div className="payout-row payout-row-head" role="row">
                <span />
                <span>Shop · barber</span>
                <span>Customer</span>
                <span>Paid</span>
                <span className="num">Price</span>
                <span className="num">Platform</span>
                <span className="num">Shop cut</span>
              </div>
              {visible.map((r) => {
                const id = r.booking_id ?? "";
                const otherShop = pickedShop !== null && r.shop_id !== pickedShop;
                return (
                  <label
                    key={id}
                    className={`payout-row${selected.has(id) ? " is-picked" : ""}${otherShop ? " is-locked" : ""}`}
                    role="row"
                    title={
                      otherShop ? "A payout covers one shop. Clear the selection to switch." : ""
                    }
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(id)}
                      disabled={otherShop}
                      onChange={() => toggle(r)}
                      aria-label={`Select booking ${id.slice(0, 8)}`}
                    />
                    <span>
                      <strong>{r.shop_name || "Unnamed shop"}</strong>
                      <small className="dash-meta"> · {r.barber_name}</small>
                    </span>
                    <span className="break-all">{customerLabel(r.customer_id)}</span>
                    <span>{r.paid_at ? formatDateTime(r.paid_at) : "—"}</span>
                    <span className="num">{money(r.price ?? 0)}</span>
                    <span className="num">{money(r.platform_cut ?? 0)}</span>
                    <span className="num">
                      <strong>{money(r.shop_cut ?? 0)}</strong>
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="payout-build">
            <div className="payout-totals">
              <span>{totals.count} selected</span>
              <span>Gross {money(totals.gross)}</span>
              <span>Platform {money(totals.platformCut)}</span>
              <strong>Shop cut {money(totals.shopCut)}</strong>
            </div>
            <div className="payout-build-actions">
              <input
                className="payout-note"
                value={note}
                placeholder="Note (optional), e.g. December payout"
                onChange={(e) => setNote(e.target.value)}
              />
              <Button variant="pill" onClick={build} disabled={!pickedOk || building}>
                {building ? <LoaderCircle className="animate-spin" /> : <Wallet />}
                Build payout
              </Button>
            </div>
          </div>
        </section>

        <section className="dash-card">
          <div className="dash-card-head">
            <div>
              <h2>Payout ledger</h2>
              <p>
                One payout is one bank transfer to one shop. Transfer the shop cut to the account
                shown, then mark it transferred. Only a pending payout can be cancelled.
              </p>
            </div>
          </div>
          {ledger.isPending && <LoaderCircle className="mx-auto mt-6 animate-spin" />}
          {ledger.error && <p className="dash-error">{errMessage(ledger.error)}</p>}
          {ledger.data && ledger.data.length === 0 && <p className="dash-note">No payouts yet.</p>}
          <div className="payout-ledger">
            {ledger.data?.map((p) => {
              const pending = p.status === "pending_transfer";
              const busy = acting === p.id;
              return (
                <article key={p.id} className={`payout-card status-${p.status}`}>
                  <div className="payout-card-main">
                    <span className={`dash-tag payout-status-${p.status}`}>
                      {PAYOUT_STATUS_LABEL[p.status] ?? p.status}
                      {p.status === "transferred" && p.marked_transferred_at
                        ? ` · ${dayKey(p.marked_transferred_at)}`
                        : ""}
                    </span>
                    <h3>{p.shop_name || "Unnamed shop"}</h3>
                    <p className="dash-meta">
                      Built {formatDateTime(p.created_at)} · {p.bookings_count} booking
                      {p.bookings_count === 1 ? "" : "s"} · gross {money(p.gross)} · platform{" "}
                      {money(p.platform_cut)} ({Math.round(p.platform_pct * 100)}%)
                      {p.note ? ` · ${p.note}` : ""}
                    </p>
                    {pending && (
                      <p className="dash-meta">
                        Bank: {p.shop?.bank_account_name || "—"} ·{" "}
                        <span className="font-mono">{p.shop?.bank_account_number || "—"}</span>
                      </p>
                    )}
                    {p.bank_reference && (
                      <p className="dash-meta">Transfer reference: {p.bank_reference}</p>
                    )}
                  </div>
                  <div className="my-booking-side">
                    <strong>{money(p.shop_cut)}</strong>
                    {pending && (
                      <>
                        <input
                          className="payout-ref"
                          value={refs[p.id] ?? ""}
                          placeholder="Transfer reference (optional)"
                          onChange={(e) => setRefs({ ...refs, [p.id]: e.target.value })}
                        />
                        <div className="flex gap-2">
                          <Button
                            variant="pill"
                            className="h-8 px-3 text-[10px]"
                            onClick={() => markTransferred(p.id)}
                            disabled={acting !== null}
                          >
                            {busy && confirmCancel !== p.id ? (
                              <LoaderCircle className="animate-spin" />
                            ) : (
                              <CheckCircle2 />
                            )}
                            Mark as transferred
                          </Button>
                          {confirmCancel === p.id ? (
                            <Button
                              variant="chip"
                              className="h-8 px-3 text-[10px] text-destructive"
                              onClick={() => cancel(p.id)}
                              disabled={acting !== null}
                            >
                              {busy ? <LoaderCircle className="animate-spin" /> : <Ban />}
                              Confirm cancel
                            </Button>
                          ) : (
                            <Button
                              variant="chip"
                              className="h-8 px-3 text-[10px]"
                              onClick={() => setConfirmCancel(p.id)}
                              disabled={acting !== null}
                            >
                              <Ban />
                              Cancel
                            </Button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
