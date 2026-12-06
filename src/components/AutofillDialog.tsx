import { useEffect, useState } from "react";
import { Check, LoaderCircle, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { AutofillDraft } from "@/lib/autofill";
import { errorMessage, photoUrl, type BarberPhoto } from "@/lib/shop";

/**
 * Shows an AI draft for one barber. The shop edits it; only 套用 writes, with the shop's own
 * session through the M1.1 RLS policies (shops_update_own, photos_write_own).
 */
export function AutofillDialog({
  barberId,
  barberName,
  draft,
  photos,
  onClose,
  onApplied,
}: {
  barberId: string;
  barberName: string;
  draft: AutofillDraft | null;
  photos: BarberPhoto[];
  onClose: () => void;
  onApplied: () => Promise<void>;
}) {
  const [intro, setIntro] = useState("");
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!draft) return;
    setIntro(draft.intro);
    setCaptions(Object.fromEntries(draft.photo_captions.map((c) => [c.photo_id, c.caption])));
    setError("");
  }, [draft]);

  const photoById = new Map(photos.map((p) => [p.id, p]));
  const rows = (draft?.photo_captions ?? []).filter((c) => photoById.has(c.photo_id));

  async function apply() {
    setBusy(true);
    setError("");
    try {
      const updated = await supabase
        .from("barbers")
        .update({ intro: intro.trim() || null })
        .eq("id", barberId);
      if (updated.error) throw updated.error;
      for (const row of rows) {
        const caption = (captions[row.photo_id] ?? "").trim();
        if (!caption) continue;
        const result = await supabase
          .from("barber_photos")
          .update({ caption })
          .eq("id", row.photo_id);
        if (result.error) throw result.error;
      }
      await onApplied();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="book-dialog ai-dialog">
        <DialogHeader>
          <DialogTitle className="book-title">AI 草稿 · {barberName}</DialogTitle>
          <DialogDescription>
            這只是草稿，還沒有存檔。你可以修改任何文字，按「套用」才會寫入。
          </DialogDescription>
        </DialogHeader>

        <section className="book-step">
          <h4>自我介紹</h4>
          <div className="field">
            <textarea rows={5} value={intro} onChange={(e) => setIntro(e.target.value)} />
          </div>
        </section>

        <section className="book-step">
          <h4>作品照說明</h4>
          <div className="ai-rows">
            {rows.map((row) => {
              const photo = photoById.get(row.photo_id)!;
              return (
                <div key={row.photo_id} className="ai-row">
                  <img src={photoUrl(photo.storage_path)} alt="" />
                  <div>
                    <input
                      className="ai-caption"
                      value={captions[row.photo_id] ?? ""}
                      onChange={(e) =>
                        setCaptions((prev) => ({ ...prev, [row.photo_id]: e.target.value }))
                      }
                    />
                    {row.refs.length > 0 && (
                      <div className="ai-refs">
                        <span>參考：</span>
                        {row.refs.map((ref) => (
                          <Badge key={ref.id} variant="secondary">
                            {ref.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {draft && draft.refs.length > 0 && (
          <p className="book-fineprint ai-used">
            <Sparkles size={12} /> AI 參考了這些髮型範本：{draft.refs.map((r) => r.name).join("、")}
          </p>
        )}

        {error && (
          <p role="alert" className="dash-error">
            {error}
          </p>
        )}

        <DialogFooter className="book-footer">
          <Button variant="chip" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button variant="pill" onClick={apply} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
            套用
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
