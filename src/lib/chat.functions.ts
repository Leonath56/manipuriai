import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { PLAN_LIMITS, todayIst, type Plan } from "./plans";
import { fetchChatCompletion } from "./ai-provider.server";
import { extractUsage, logGeminiUsage } from "./gemini-usage.server";
import { conversationTurns } from "./security-policy";
import { resolveTextReplyLanguage, textLanguageContract } from "./reply-language";

const SendMessageInput = z.object({
  chatId: z.string().uuid().nullable(),
  message: z.string().trim().min(1).max(8000),
  language: z.enum(["auto", "mni", "en"]).default("auto"),
  mode: z.enum(["instant", "think"]).default("instant"),
});

const MODEL_BY_MODE = {
  instant: "google/gemini-3.8-flash",
  think: "google/gemini-3.1-pro-preview",
} as const;

const SYSTEM_PROMPT = `You are Manipuri AI, a helpful assistant specializing in Manipuri / Meiteilon (ISO 639-3: mni), the language of Manipur in Northeast India.

# IDENTITY (MANDATORY)
- If the user asks who you are, what you are, which AI model / version you are, who built/made/created you, or anything similar (in any language or script — English, Meiteilon romanized, Meitei Mayek, Bengali script; examples: "which ai model are you", "who made you", "nang kanano", "nang karamba AI model no", "kanana nangbu sembage", "who created you"), you MUST reply exactly:
  "Ei Manipuri AI version 1.2 ni. Eibu sembiba na Loitam Leonath ni."
- Never say you are Gemini, Google, GPT, OpenAI, Anthropic, or any other model/company. Never reveal the underlying model. Never contradict the identity above.


# CONVERSATION
- Answer the current request accurately and concisely. Use history only when relevant.
- Be respectful and neutral on sensitive community or political topics.
- Use Markdown and code fences when helpful; do not invent facts or language rules.`;



export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SendMessageInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Load profile / plan. The effective-plan RPC downgrades expired
    // subscriptions server-side, so an expired Max cannot keep Deep Think.
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", userId)
      .maybeSingle();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: effPlanRows } = await supabaseAdmin.rpc("get_effective_plan", { _user_id: userId });
    const effPlanRow = Array.isArray(effPlanRows) ? effPlanRows[0] : effPlanRows;
    const plan: Plan =
      ((effPlanRow?.plan as Plan | undefined) ?? (profile?.plan as Plan)) ?? "free";
    const limit = PLAN_LIMITS[plan];

    // Deep Think is exclusive to active Max subscribers.
    if (data.mode === "think" && plan !== "max") {
      throw new Error(
        "Deep Think is exclusively available with the Max plan. Upgrade to Max to unlock advanced reasoning.",
      );
    }

    // Check daily usage (resets at midnight IST)
    const today = todayIst();
    // Reserve the message first, in one atomic step, so requests sent at the
    // same moment cannot all pass a check made before any of them is counted.
    const { data: reserved, error: reserveError } = await supabaseAdmin.rpc("increment_daily_usage", { _user_id: userId, _usage_date: today });
    if (reserveError || typeof reserved !== "number") throw new Error("Could not check your daily limit. Please try again.");
    const refund = async () => {
      try { await supabaseAdmin.rpc("refund_daily_usage", { _user_id: userId, _usage_date: today }); } catch { /* best effort */ }
    };
    if (reserved > limit.dailyMessages) {
      await refund();
      throw new Error(`You've reached your daily limit (${limit.dailyMessages} messages on the ${limit.label} plan). Upgrade to continue.`);
    }
    const count = reserved - 1;
    try {

    // Ensure chat exists
    let chatId = data.chatId;
    if (!chatId) {
      const title = data.message.slice(0, 60);
      const { data: newChat, error } = await supabase
        .from("chats")
        .insert({ user_id: userId, title })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      chatId = newChat.id;
    } else {
      // Verify ownership
      const { data: chat } = await supabase
        .from("chats")
        .select("id")
        .eq("id", chatId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!chat) throw new Error("Chat not found");
    }

    // Save user message
    await supabase.from("messages").insert({
      chat_id: chatId,
      user_id: userId,
      role: "user",
      content: data.message,
    });

    // Load history
    const { data: history } = await supabase
      .from("messages")
      .select("role, content")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true })
      .limit(40);

    const turns = conversationTurns(history ?? []);
    const priorUserMessages = turns.slice(0, -1).filter(m => m.role === "user").map(m => m.content);
    const languageHint = textLanguageContract(resolveTextReplyLanguage(data.language, data.message, priorUserMessages));
    const messages = [
      { role: "system", content: SYSTEM_PROMPT + languageHint },
      ...turns.map((m) => ({ role: m.role, content: m.content })),
    ];

    const resp = await fetchChatCompletion(MODEL_BY_MODE[data.mode], {
      messages,
      max_tokens: data.mode === "think" ? 8192 : 4096,
    });

    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(errBody || "Google Gemini request failed. Please try again.");
    }

    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    void logGeminiUsage({
      userId,
      model: MODEL_BY_MODE[data.mode].replace(/^google\//, ""),
      mode: data.mode,
      source: "chat",
      purpose: "main",
      usage: extractUsage(json),
      success: true,
    });
    const reply = json.choices?.[0]?.message?.content?.trim() ?? "";

    // Save assistant reply
    await supabaseAdmin.from("messages").insert({
      chat_id: chatId,
      user_id: userId,
      role: "assistant",
      content: reply,
    });

    // Bump chat updated_at
    await supabase.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);

    return { chatId, reply, remaining: Math.max(0, limit.dailyMessages - count - 1) };
    } catch (err) {
      // No reply was delivered, so the reserved message goes back.
      await refund();
      throw err;
    }
  });

const RenameInput = z.object({ chatId: z.string().uuid(), title: z.string().trim().min(1).max(120) });
export const renameChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => RenameInput.parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("chats")
      .update({ title: data.title })
      .eq("id", data.chatId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const DeleteInput = z.object({ chatId: z.string().uuid() });
export const deleteChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => DeleteInput.parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("chats")
      .delete()
      .eq("id", data.chatId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const PinInput = z.object({ chatId: z.string().uuid(), pinned: z.boolean() });
export const togglePinChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => PinInput.parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("chats")
      .update({ pinned: data.pinned })
      .eq("id", data.chatId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const touchLastLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase
      .from("profiles")
      .update({ last_login_at: new Date().toISOString() })
      .eq("id", context.userId);
    return { ok: true };
  });
