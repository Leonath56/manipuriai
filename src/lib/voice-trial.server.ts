import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { validateTrialText } from "./voice-trial";
import { voiceChunk } from "./voice-wav";

async function slot(userId: string, action: "status" | "reserve" | "complete" | "release", id: string) {
  const { data, error } = await supabaseAdmin.rpc("voice_trial", {
    _user_id: userId, _action: action, _reservation: id,
  });
  if (error || typeof data !== "number" || !Number.isInteger(data) || data < -1 || data > 2) {
    throw new Error("Unable to check free voice generations. Please try again.");
  }
  return data;
}

export async function availableTrials(userId: string) {
  const count = await slot(userId, "status", crypto.randomUUID());
  if (count < 0) throw new Error("Could not check voice allowance.");
  return count;
}

export async function generateTrial(userId: string, text: string, synthesize: () => Promise<Buffer>) {
  validateTrialText(text);
  const id = crypto.randomUUID();
  if (await slot(userId, "reserve", id) < 0) return null;
  try {
    const wav = await synthesize();
    // Validate the same mono PCM format used by the Studio before spending a slot.
    voiceChunk(wav, 1);
    if (wav.toString("ascii", 8, 12) !== "WAVE" || wav.readUInt32LE(40) !== wav.length - 44) {
      throw new Error("Incomplete voice recording. Please try again.");
    }
    const audio = wav.toString("base64");
    const remaining = await slot(userId, "complete", id);
    if (remaining < 0) throw new Error("Voice reservation expired. Please try again.");
    return { audio, remaining };
  } catch (error) {
    // A release can only remove this pending reservation. Abandoned holds also expire.
    await slot(userId, "release", id).catch(() => undefined);
    throw error;
  }
}
