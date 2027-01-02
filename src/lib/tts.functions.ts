import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { hasPaidVoice } from "./security-policy";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getVoiceAllowance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("get_effective_plan", { _user_id: context.userId });
    const plan = (Array.isArray(data) ? data[0] : data)?.plan;
    if (error || !plan) throw new Error("Could not verify your plan.");
    if (hasPaidVoice(plan)) return { remaining: null };
    if (plan !== "free") throw new Error("Unknown plan.");
    const { availableTrials } = await import("./voice-trial.server");
    return { remaining: await availableTrials(context.userId) };
  });

export const synthesizeSpeech = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({
      voiceMode: z.boolean().optional(),
      studioTrial: z.boolean().optional(),
      text: z.string().min(1).max(4000),
      steps: z.union([z.literal(8), z.literal(16), z.literal(32)]).optional(),
      gender: z.enum(["male", "female"]).optional(),
    }).parse(data)
  )
  .handler(async ({ data, context }) => {
    // Only a short Studio request may use a Free slot. Chat retains its existing fallback.
    // The effective plan downgrades an expired subscription, so paid voice
    // stops when the subscription does. Lookup failures never grant access.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error: planError } = await supabaseAdmin.rpc("get_effective_plan", { _user_id: context.userId });
    const row = Array.isArray(rows) ? rows[0] : rows;
    // A failed lookup must not prompt a paying Studio user to upgrade.
    if (data.steps && (planError || !row?.plan)) {
      throw new Error("Could not verify your plan. Please try again.");
    }
    const isTrial = !planError && row?.plan === "free" && data.studioTrial === true &&
      !!data.steps && /[ꯀ-ꯚꫠ-ꫪ]/u.test(data.text);
    if (!hasPaidVoice(row?.plan) && !isTrial) {
      return { audio: null, mime: null, fallback: true as const, reason: "free_plan" };
    }

    if (data.steps && /[ꯀ-ꯚꫠ-ꫪ]/u.test(data.text)) {
      const url = process.env.MEITEILON_TTS_URL;
      const token = process.env.MEITEILON_TTS_TOKEN;
      if (!url?.startsWith("https://") || !token) throw new Error("Manipuri voice server is not configured.");
      const synthesize = async () => {
        const response = await fetch(url, {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(90000),
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ text: data.text, speaker: data.gender === "female" ? "F" : "M", steps: data.steps ?? 32 }),
        });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/wav"))
          throw new Error("Manipuri voice server unavailable. Try again.");
        return Buffer.from(await response.arrayBuffer());
      };
      if (isTrial) {
        const { generateTrial } = await import("./voice-trial.server");
        const result = await generateTrial(context.userId, data.text, synthesize);
        if (!result) return { audio: null, mime: null, fallback: true as const, reason: "free_plan" };
        return { ...result, mime: "audio/wav", fallback: false as const };
      }
      return { audio: (await synthesize()).toString("base64"), mime: "audio/wav", fallback: false as const };
    }

    // Only the Meiteilon server above may synthesize a Voice Mode reply.
    if (data.voiceMode) return { audio: null, mime: null, fallback: true as const, reason: "device_voice" };
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) {
      // No key on this deployment — tell the client to use its browser speechSynthesis.
      return { audio: null, mime: null, fallback: true as const, reason: "no_api_key" };
    }

    const voice = data.gender === "male" ? "onyx" : data.gender === "female" ? "shimmer" : "alloy";

    const res = await fetch("https://ai.gateway.lovable.dev/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini-tts",
        input: data.text,
        voice,
        response_format: "mp3",
        instructions:
          "You are a native Meiteilon (Manipuri) speaker from Imphal, Manipur. Read the text as spontaneous, conversational Manipuri — the way a friendly local would actually talk, NOT a news-reader or robot. " +
          "Pronunciation: treat the text as Manipuri written in Latin letters. Pronounce every syllable phonetically as written; 'ng' is a soft nasal (as in 'sing'), 'kh/ph/th/chh' are lightly aspirated, 'ei' = 'ay', 'ou' = 'oh', vowels are short and clean. Never anglicise or translate. " +
          "Prosody: warm, gentle, slightly soft-spoken with a natural Manipuri sing-song lilt — subtle rising tone on questions, gentle falling tone at sentence ends. Moderate-slow pace, small natural pauses at commas and between clauses, light breaths between sentences. Do not sound flat, dramatic, or overly cheerful. " +
          "Voice character: friendly, humble, respectful — like a caring elder sibling or a soft-spoken teacher from Manipur. Keep the register calm and human, with subtle warmth. English words inside Manipuri sentences should be pronounced with a light Manipuri accent, not a heavy American one.",
      }),
    });

    if (!res.ok) {
      const err = await res.text().catch(() => "");
      // Credit/billing/rate-limit failures — degrade gracefully so the client
      // can fall back to browser speechSynthesis instead of crashing.
      if (res.status === 402 || res.status === 429 || res.status >= 500) {
        const reason = res.status === 402 ? "credits_exhausted" : res.status === 429 ? "rate_limited" : "upstream_error";
        return { audio: null, mime: null, fallback: true as const, reason };
      }
      throw new Error(`TTS failed: ${res.status} ${err}`);
    }

    const buf = await res.arrayBuffer();
    const base64 = Buffer.from(buf).toString("base64");
    return { audio: base64, mime: "audio/mpeg", fallback: false as const };
  });
