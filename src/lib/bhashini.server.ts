// Server-only Bhashini Dhruva inference. No client credentials or speech content logging.
const ENDPOINT = "https://dhruva-api.bhashini.gov.in/services/inference/pipeline";
const ASR_SERVICE = "bhashini/ai4bharat/conformer-multilingual-asr";
const TTS_SERVICE = "ai4bharat/indic-tts-coqui-misc-gpu--t4";
const MAYEK = /[\uABC0-\uABEF]/u;
export const MAX_NATIVE_WAV_BYTES = 44 + 16000 * 2 * 30;

type SpeechConfig = { apiKey: string; asrService: string; ttsService: string };

export function getBhashiniConfig(env = process.env): SpeechConfig | null {
  const apiKey = env.BHASHINI_INFERENCE_API_KEY?.trim();
  if (env.BHASHINI_VOICE_ENABLED !== "true" || !apiKey) return null;
  return {
    apiKey,
    asrService: env.BHASHINI_ASR_SERVICE_ID?.trim() || ASR_SERVICE,
    ttsService: env.BHASHINI_TTS_SERVICE_ID?.trim() || TTS_SERVICE,
  };
}

export function containsMayek(text: string): boolean {
  return MAYEK.test(text);
}

function isWav(bytes: Uint8Array): boolean {
  return bytes.length > 44 && Buffer.from(bytes.subarray(0, 4)).toString() === "RIFF"
    && Buffer.from(bytes.subarray(8, 12)).toString() === "WAVE";
}

// The browser preprocessing code produces a canonical mono PCM16 WAV header.
// Reject unknown formats rather than claiming they are 16kHz PCM to the provider.
export function isNativeVoiceWav(bytes: Uint8Array): boolean {
  if (bytes.length > MAX_NATIVE_WAV_BYTES || !isWav(bytes)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Buffer.from(bytes.subarray(12, 16)).toString() === "fmt "
    && view.getUint32(16, true) === 16 && view.getUint16(20, true) === 1
    && view.getUint16(22, true) === 1 && view.getUint32(24, true) === 16000
    && view.getUint16(34, true) === 16
    && Buffer.from(bytes.subarray(36, 40)).toString() === "data"
    && view.getUint32(40, true) === bytes.length - 44
    && view.getUint32(4, true) === bytes.length - 8
    && (bytes.length - 44) % 2 === 0;
}

async function requestPipeline(config: SpeechConfig, task: "asr" | "tts", taskConfig: object,
  inputData: object, fetcher: typeof fetch, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(8000);
  const res = await fetcher(ENDPOINT, {
    method: "POST",
    headers: { Authorization: config.apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ pipelineTasks: [{ taskType: task, config: taskConfig }], inputData }),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    redirect: "error",
  });
  if (!res.ok) throw new Error(`Bhashini ${task} HTTP ${res.status}`);
  const json = await res.json();
  const rows = json?.pipelineResponse;
  if (!Array.isArray(rows)) throw new Error("Invalid Bhashini response");
  const row = rows.find((item) => item?.taskType === task);
  if (!row) throw new Error("Missing Bhashini task response");
  return row;
}

export async function transcribeNative(config: SpeechConfig, bytes: Uint8Array,
  fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<string> {
  if (!isNativeVoiceWav(bytes)) throw new Error("Unsupported native ASR audio");
  const row = await requestPipeline(config, "asr", {
    language: { sourceLanguage: "mni" }, serviceId: config.asrService,
    audioFormat: "wav", samplingRate: 16000,
  }, { audio: [{ audioContent: Buffer.from(bytes).toString("base64") }] }, fetcher, signal);
  const text = row.output?.[0]?.source;
  if (typeof text !== "string") throw new Error("Invalid ASR transcript");
  const clean = text.trim().normalize("NFC");
  if (clean && !containsMayek(clean)) throw new Error("ASR did not return Meitei Mayek");
  return clean;
}

export async function synthesizeNative(config: SpeechConfig, text: string, gender: "male" | "female",
  fetcher: typeof fetch = fetch): Promise<{ audio: string; mime: string }> {
  if (!containsMayek(text) || text.length > 4000) throw new Error("Unsupported native TTS text");
  const row = await requestPipeline(config, "tts", {
    language: { sourceLanguage: "mni" }, serviceId: config.ttsService, gender,
    audioFormat: "wav",
  }, { input: [{ source: text }] }, fetcher);
  const audio = row.audio?.[0]?.audioContent;
  if (typeof audio !== "string" || audio.length > 24_000_000 || !isWav(Buffer.from(audio, "base64"))) {
    throw new Error("Invalid native TTS audio");
  }
  return { audio, mime: "audio/wav" };
}
