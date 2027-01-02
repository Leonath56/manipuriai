// Use Gemini's native audio request so recorder MIME types are preserved.
export async function transcribeVoice(file: File, prompt: string, signal: AbortSignal) {
  const fail = (error: string, status: number) => Response.json({ error }, { status });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("Voice transcription is not configured.", 503);
  const mime = file.type.split(";")[0].trim().toLowerCase();
  const mimeType = ["audio/wave", "audio/x-wav"].includes(mime) ? "audio/wav" : mime;
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const model = "gemini-flash-latest";
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType, data } }] }],
    }),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    console.warn("[voice] transcription rejected", { status: response.status, model, mimeType });
    if (response.status === 429) return fail("Voice transcription is busy. Please try again later.", 429);
    if (response.status === 400) return fail("Google rejected this recording. Tap to record again.", 400);
    return fail("Voice transcription is unavailable. Please try again later.", 502);
  }
  const json = await response.json();
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return fail("No transcript returned. Tap to record again.", 502);
  const text = parts.filter(part => !part.thought && typeof part.text === "string")
    .map(part => part.text).join("").trim().replace(/^["']|["']$/g, "");
  return Response.json({ text });
}
