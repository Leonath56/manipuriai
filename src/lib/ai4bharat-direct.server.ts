// The model host is configured by the server administrator, never by a caller.
import { containsMayek, isNativeVoiceWav } from "./bhashini.server.ts";

type DirectConfig = { asrUrl: string; ttsUrl: string; token: string };

function endpoint(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return null;
    // TLS for any hosted machine; plain HTTP only for a same-machine test.
    if (url.protocol !== "https:" &&
        !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return null;
    return url.toString();
  } catch { return null; }
}

export function getDirectSpeechConfig(env = process.env): DirectConfig | null {
  const token = env.AI4BHARAT_VOICE_TOKEN?.trim();
  const asrUrl = endpoint(env.AI4BHARAT_ASR_URL);
  const ttsUrl = endpoint(env.AI4BHARAT_TTS_URL);
  if (env.AI4BHARAT_VOICE_ENABLED !== "true" || !token || token.length < 32 || !asrUrl || !ttsUrl) return null;
  return { asrUrl, ttsUrl, token };
}

async function request(config: DirectConfig, url: string, body: object, fetcher: typeof fetch, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(12000);
  const result = await fetcher(url, {
    method: "POST", redirect: "error",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!result.ok) throw new Error(`Native speech HTTP ${result.status}`);
  return result;
}

export async function transcribeDirect(config: DirectConfig, bytes: Uint8Array, fetcher: typeof fetch = fetch,
  signal?: AbortSignal): Promise<string> {
  if (!isNativeVoiceWav(bytes)) throw new Error("Invalid native WAV");
  const result = await request(config, config.asrUrl, {
    language: "mni", audio: Buffer.from(bytes).toString("base64"),
  }, fetcher, signal);
  const json = await result.json();
  if (typeof json.text !== "string") throw new Error("Malformed ASR response");
  const text = json.text.trim().normalize("NFC");
  if (text.length > 4000 || (text && !containsMayek(text))) throw new Error("Unexpected ASR script");
  return text;
}

export async function synthesizeDirect(config: DirectConfig, text: string, gender: "male" | "female",
  fetcher: typeof fetch = fetch): Promise<{ audio: string; mime: string }> {
  if (!containsMayek(text) || text.length > 4000) throw new Error("Unsupported native TTS text");
  const result = await request(config, config.ttsUrl, { language: "mni", text, gender }, fetcher);
  if (result.headers.get("content-type")?.split(";")[0] !== "audio/wav") throw new Error("Unexpected TTS content type");
  const bytes = Buffer.from(await result.arrayBuffer());
  if (bytes.length <= 44 || bytes.length > 18_000_000 || bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WAVE") throw new Error("Invalid TTS audio");
  return { audio: bytes.toString("base64"), mime: "audio/wav" };
}
