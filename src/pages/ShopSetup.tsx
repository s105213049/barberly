import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  ImagePlus,
  LoaderCircle,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { useSignedInUser } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { AutofillDialog } from "@/components/AutofillDialog";
import { requestAutofill, type AutofillDraft } from "@/lib/autofill";
import { payoutComplete, useProfile, useRefreshProfile, type Profile } from "@/lib/profile";
import {
  errorMessage,
  PHOTO_BUCKET,
  photoPath,
  photoUrl,
  type Barber,
  useMyBarbers,
  type BarberPhoto,
} from "@/lib/shop";

export default function ShopSetup() {
  usePageMeta("Shop setup — Barberly", "Set up your shop, barbers and portfolio.", {
    noindex: true,
  });
  const { data: profile } = useProfile();
  const ready = payoutComplete(profile);
  return (
    <AppShell>
      <main className="dash fade-in">
        <div className="dash-intro">
          <span className="eyebrow">Shop onboarding</span>
          <h1>Set up your shop</h1>
          <p>
            Add your shop name and payout account first, then list one or more barbers with their
            best work.
          </p>
          <span className={ready ? "dash-status dash-status-done" : "dash-status"}>
            {ready ? <Check size={14} /> : null}
            {ready ? "Shop signup complete" : "Step 1 of 2: payout settings"}
          </span>
        </div>
        <PayoutSettings profile={profile} />
        <BarbersManager ready={ready} />
      </main>
    </AppShell>
  );
}

function PayoutSettings({ profile }: { profile: Profile | null | undefined }) {
  const refreshProfile = useRefreshProfile();
  const [shopName, setShopName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setShopName(profile.display_name ?? "");
    setAccountName(profile.bank_account_name ?? "");
    setAccountNumber(profile.bank_account_number ?? "");
  }, [profile]);

  const filled = Boolean(shopName.trim() && accountName.trim() && accountNumber.trim());

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!profile || !filled) return;
    setBusy(true);
    setError("");
    setSaved(false);
    const { error: failure } = await supabase
      .from("profiles")
      .update({
        display_name: shopName.trim(),
        bank_account_name: accountName.trim(),
        bank_account_number: accountNumber.trim(),
      })
      .eq("id", profile.id);
    setBusy(false);
    if (failure) {
      setError(errorMessage(failure));
      return;
    }
    setSaved(true);
    await refreshProfile();
  }

  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <div>
          <h2>Payout settings</h2>
          <p>The bank account where your shop gets paid. Use test data first.</p>
        </div>
        <span className="dash-pill">Private · only you and admins</span>
      </div>
      <form onSubmit={save} className="dash-form">
        <label className="field">
          Shop name *
          <input
            required
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="e.g. Downtown Cuts"
          />
          <small>Your shop's name, shown on payout records. Not a barber's name.</small>
        </label>
        <div className="dash-grid-2">
          <label className="field">
            Bank account name *
            <input
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Account holder"
            />
          </label>
          <label className="field">
            Bank account number *
            <input
              required
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="e.g. 012-345678901"
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="dash-error">
            {error}
          </p>
        )}
        <div className="dash-actions">
          {saved && <span className="dash-saved">Saved</span>}
          <Button type="submit" variant="pill" disabled={!filled || busy || !profile}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
            Save payout settings
          </Button>
        </div>
      </form>
    </section>
  );
}

function BarbersManager({ ready }: { ready: boolean }) {
  const user = useSignedInUser();
  const queryClient = useQueryClient();
  const { data: barbers, isPending, error: loadError } = useMyBarbers(user.id);
  const [adding, setAdding] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["barbers", user.id] });

  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <div>
          <h2>My barbers</h2>
          <p>A shop can list as many barbers as it runs. Each has a profile and a portfolio.</p>
        </div>
        {barbers && barbers.length > 0 && (
          <Button asChild variant="chip">
            <Link to="/shop/bookings">
              <CalendarClock />
              Services & slots
            </Link>
          </Button>
        )}
      </div>
      {!ready && (
        <p className="dash-note">Save your payout settings above to start adding barbers.</p>
      )}
      {loadError && <p className="dash-error">{errorMessage(loadError)}</p>}
      {isPending && <LoaderCircle className="mx-auto animate-spin" />}
      <div className="dash-stack">
        {barbers?.map((barber) => (
          <BarberCard key={barber.id} barber={barber} onChange={refresh} />
        ))}
      </div>
      {ready &&
        (adding ? (
          <BarberForm
            submitLabel="Add barber"
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              const { error } = await supabase
                .from("barbers")
                .insert({ ...values, shop_id: user.id });
              if (error) return errorMessage(error);
              setAdding(false);
              await refresh();
              return null;
            }}
          />
        ) : (
          <Button variant="pill" className="mt-6" onClick={() => setAdding(true)}>
            <Plus />
            {barbers && barbers.length > 0 ? "Add another barber" : "Add a barber"}
          </Button>
        ))}
    </section>
  );
}

type BarberValues = { name: string; intro: string | null; address: string | null };

function BarberForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Barber;
  submitLabel: string;
  onSubmit: (values: BarberValues) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [intro, setIntro] = useState(initial?.intro ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    const failure = await onSubmit({
      name: name.trim(),
      intro: intro.trim() || null,
      address: address.trim() || null,
    });
    setBusy(false);
    if (failure) setError(failure);
  }

  return (
    <form onSubmit={submit} className="dash-form dash-subcard">
      <label className="field">
        Barber name *
        <input required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        Intro
        <textarea
          rows={3}
          value={intro}
          onChange={(e) => setIntro(e.target.value)}
          placeholder="A short bio"
        />
      </label>
      <label className="field">
        Address
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Where customers find this barber"
        />
      </label>
      {error && (
        <p role="alert" className="dash-error">
          {error}
        </p>
      )}
      <div className="dash-actions">
        <Button type="button" variant="chip" onClick={onCancel}>
          <X />
          Cancel
        </Button>
        <Button type="submit" variant="pill" disabled={busy || !name.trim()}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function useBarberPhotos(barberId: string) {
  return useQuery({
    queryKey: ["barber_photos", barberId],
    queryFn: async (): Promise<BarberPhoto[]> => {
      const { data, error } = await supabase
        .from("barber_photos")
        .select("*")
        .eq("barber_id", barberId)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
}

function BarberCard({ barber, onChange }: { barber: Barber; onChange: () => Promise<void> }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data: photos = [] } = useBarberPhotos(barber.id);
  // Which photos the AI should look at this time. Screen-only: never stored, cleared on reload.
  const [aiSelected, setAiSelected] = useState<Set<string>>(() => new Set());
  const aiPhotoIds = photos.filter((p) => aiSelected.has(p.id)).map((p) => p.id);
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState<AutofillDraft | null>(null);
  const [aiError, setAiError] = useState("");
  const [applied, setApplied] = useState(false);

  async function autofill() {
    setDrafting(true);
    setAiError("");
    setApplied(false);
    try {
      setDraft(await requestAutofill(barber.id, aiPhotoIds));
    } catch (failure) {
      setAiError(errorMessage(failure));
    } finally {
      setDrafting(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${barber.name}? Their services, slots and photos go too.`)) return;
    setBusy(true);
    setError("");
    // Remove the barber's photo files first; the rows cascade with the barber.
    const { data: files } = await supabase.storage.from(PHOTO_BUCKET).list(barber.id);
    if (files && files.length > 0) {
      await supabase.storage.from(PHOTO_BUCKET).remove(files.map((f) => `${barber.id}/${f.name}`));
    }
    const { error: failure } = await supabase.from("barbers").delete().eq("id", barber.id);
    setBusy(false);
    if (failure) {
      setError(errorMessage(failure));
      return;
    }
    await onChange();
  }

  if (editing) {
    return (
      <BarberForm
        initial={barber}
        submitLabel="Save barber"
        onCancel={() => setEditing(false)}
        onSubmit={async (values) => {
          const { error: failure } = await supabase
            .from("barbers")
            .update(values)
            .eq("id", barber.id);
          if (failure) return errorMessage(failure);
          setEditing(false);
          await onChange();
          return null;
        }}
      />
    );
  }

  return (
    <article className="dash-subcard">
      <div className="dash-card-head">
        <div>
          <h3>{barber.name}</h3>
          {barber.address && <p className="dash-meta">{barber.address}</p>}
          {barber.intro && <p className="dash-body">{barber.intro}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="chip" size="sm" onClick={() => setEditing(true)}>
            <Pencil />
            Edit
          </Button>
          <Button variant="chip" size="sm" onClick={remove} disabled={busy}>
            <Trash2 />
            Remove
          </Button>
        </div>
      </div>
      {error && <p className="dash-error">{error}</p>}
      <PhotoManager barberId={barber.id} selected={aiSelected} onSelectedChange={setAiSelected} />
      <div className="dash-ai-bar">
        <Button
          variant="pill"
          size="sm"
          onClick={() => void autofill()}
          disabled={drafting || aiPhotoIds.length === 0}
        >
          {drafting ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
          {drafting ? "AI 撰寫中…" : "AI 自動填寫"}
        </Button>
        <span className="dash-meta">
          {photos.length === 0
            ? "先上傳作品照，AI 才能幫你寫"
            : aiPhotoIds.length === 0
              ? "勾選照片的 AI，再按「AI 自動填寫」"
              : `AI 會為勾選的 ${aiPhotoIds.length} 張照片撰寫說明`}
        </span>
        {applied && <span className="dash-saved">已套用</span>}
      </div>
      {aiError && (
        <p role="alert" className="dash-error">
          {aiError}
        </p>
      )}
      <AutofillDialog
        barberId={barber.id}
        barberName={barber.name}
        draft={draft}
        photos={photos}
        onClose={() => setDraft(null)}
        onApplied={async () => {
          setDraft(null);
          setApplied(true);
          await Promise.all([
            onChange(),
            queryClient.invalidateQueries({ queryKey: ["barber_photos", barber.id] }),
          ]);
        }}
      />
    </article>
  );
}

function PhotoManager({
  barberId,
  selected,
  onSelectedChange,
}: {
  barberId: string;
  selected: Set<string>;
  onSelectedChange: (next: Set<string>) => void;
}) {
  const queryClient = useQueryClient();
  const key = ["barber_photos", barberId];
  const { data: photos } = useBarberPhotos(barberId);
  const allSelected = Boolean(photos?.length) && photos!.every((p) => selected.has(p.id));

  function toggleAi(photoId: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(photoId);
    else next.delete(photoId);
    onSelectedChange(next);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  async function run(task: () => Promise<{ error: unknown }>) {
    setBusy(true);
    setError("");
    try {
      const result = await task();
      if (result.error) setError(errorMessage(result.error));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const start = photos?.length ? Math.max(...photos.map((p) => p.sort_order)) + 1 : 0;
    await run(async () => {
      for (const [index, file] of Array.from(files).entries()) {
        if (!file.type.startsWith("image/")) continue;
        const path = photoPath(barberId, file);
        const uploaded = await supabase.storage
          .from(PHOTO_BUCKET)
          .upload(path, file, { contentType: file.type });
        if (uploaded.error) return { error: uploaded.error };
        const inserted = await supabase
          .from("barber_photos")
          .insert({ barber_id: barberId, storage_path: path, sort_order: start + index });
        if (inserted.error) {
          await supabase.storage.from(PHOTO_BUCKET).remove([path]);
          return { error: inserted.error };
        }
      }
      return { error: null };
    });
  }

  // Swap two neighbours, then renumber 0..n-1 so the order stays unambiguous.
  async function move(from: number, to: number) {
    if (!photos) return;
    const ordered = [...photos];
    [ordered[from], ordered[to]] = [ordered[to]!, ordered[from]!];
    await run(async () => {
      for (const [index, photo] of ordered.entries()) {
        if (photo.sort_order === index) continue;
        const result = await supabase
          .from("barber_photos")
          .update({ sort_order: index })
          .eq("id", photo.id);
        if (result.error) return result;
      }
      return { error: null };
    });
  }

  async function remove(photo: BarberPhoto) {
    await run(async () => {
      const removed = await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
      if (removed.error) return removed;
      return supabase.from("barber_photos").delete().eq("id", photo.id);
    });
  }

  return (
    <div className="dash-photos">
      <div className="dash-photos-head">
        <h4>Sample hairstyle photos</h4>
        <div className="dash-photos-actions">
          {photos && photos.length > 0 && (
            <button
              type="button"
              className="dash-upload"
              onClick={() =>
                onSelectedChange(allSelected ? new Set() : new Set(photos.map((p) => p.id)))
              }
            >
              {allSelected ? "取消全選 / Clear" : "全部選取 / Select all"}
            </button>
          )}
          <label className={`dash-upload ${busy ? "opacity-50" : ""}`}>
            {busy ? <LoaderCircle size={14} className="animate-spin" /> : <ImagePlus size={14} />}
            Upload photos
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={busy}
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      {error && <p className="dash-error">{error}</p>}
      {photos && photos.length === 0 && (
        <p className="dash-note">No photos yet. Show off this barber's past work.</p>
      )}
      <div className="dash-photo-grid">
        {photos?.map((photo, index) => (
          <figure key={photo.id} className={photo.is_featured ? "is-featured" : undefined}>
            <img src={photoUrl(photo.storage_path)} alt={photo.caption ?? "Hairstyle sample"} />
            <input
              key={`${photo.id}:${photo.caption ?? ""}`}
              className="dash-caption"
              defaultValue={photo.caption ?? ""}
              placeholder="Caption"
              onBlur={(e) => {
                const caption = e.target.value.trim() || null;
                if (caption === photo.caption) return;
                void run(async () =>
                  supabase.from("barber_photos").update({ caption }).eq("id", photo.id),
                );
              }}
            />
            <div className="dash-photo-tools">
              <button
                type="button"
                title={photo.is_featured ? "Unmark featured" : "Mark as featured"}
                aria-pressed={photo.is_featured}
                disabled={busy}
                onClick={() =>
                  void run(async () =>
                    supabase
                      .from("barber_photos")
                      .update({ is_featured: !photo.is_featured })
                      .eq("id", photo.id),
                  )
                }
              >
                <Star size={14} fill={photo.is_featured ? "currentColor" : "none"} />
              </button>
              <label className="dash-ai-pick" title="Let AI write this photo's caption">
                <input
                  type="checkbox"
                  checked={selected.has(photo.id)}
                  onChange={(e) => toggleAi(photo.id, e.target.checked)}
                />
                AI
              </label>
              <button
                type="button"
                title="Move earlier"
                disabled={busy || index === 0}
                onClick={() => void move(index, index - 1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                title="Move later"
                disabled={busy || index === photos.length - 1}
                onClick={() => void move(index, index + 1)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                title="Delete photo"
                disabled={busy}
                onClick={() => void remove(photo)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
