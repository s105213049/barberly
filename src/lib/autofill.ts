import { supabase } from "@/integrations/supabase/client";

// The draft /api/ai/autofill returns. Nothing in it is saved until the shop presses 套用.
export type AutofillRef = { id: string; name: string };
export type AutofillDraft = {
  intro: string;
  photo_captions: { photo_id: string; caption: string; refs: AutofillRef[] }[];
  refs: (AutofillRef & { similarity: number })[];
};

/**
 * Ask our server to draft an intro + captions for one of my barbers from the photos I ticked.
 * The browser never talks to OpenAI; it only sends ids and my session token.
 * Throws with a message ready to show the shop.
 */
export async function requestAutofill(
  barberId: string,
  photoIds: string[],
): Promise<AutofillDraft> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("請重新登入後再試一次。");
  const response = await fetch("/api/ai/autofill", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ barber_id: barberId, photo_ids: photoIds }),
  });
  const body = (await response.json().catch(() => ({}))) as Partial<AutofillDraft> & {
    error?: string;
  };
  if (response.status === 401) throw new Error("請重新登入後再試一次。");
  if (response.status === 403) throw new Error("這不是你的理髮師。");
  if (response.status === 400) throw new Error("請先勾選要讓 AI 撰寫的照片。");
  if (!response.ok || typeof body.intro !== "string") {
    throw new Error("AI 服務暫時無法使用，請稍後再試。");
  }
  return {
    intro: body.intro,
    photo_captions: body.photo_captions ?? [],
    refs: body.refs ?? [],
  };
}
