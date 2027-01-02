import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { synthesizeSpeech } from "./tts.functions";
import { toast } from "sonner";

import { decodeVoice, voiceChunk, recording } from "./voice-wav";

export const mayek = /[ꯀ-ꯚꫠ-ꫪ]/u;
let cancelPrevious: (() => void) | undefined;

export function useMayekVoice(onUpgradeRequired?: () => void, onRemaining?: (count: number | null) => void) {
  const request = useServerFn(synthesizeSpeech);
  const active = useRef<AudioContext | null>(null);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState({done:0,total:0,started:0,seconds:0});
  const [saved, setSaved] = useState({ wav: "", speed: 1 });
  const { wav } = saved;
  const generation = useRef(0);
  useEffect(() => () => { if (wav) URL.revokeObjectURL(wav); }, [wav]);
  function stop() {
    const ctx = active.current;
    active.current = null;
    if (ctx) void ctx.close();
    if (ctx) cancelPrevious = undefined;
    setStatus("");
    setProgress(p=>p.done === p.total ? p : {...p,total:0,done:0});
  }
  useEffect(() => () => { generation.current++; if (active.current) stop(); }, []);

  async function play(text: string, gender: "male" | "female" = "male", steps: 8 | 16 | 32 = 32, download = false, speed = 1, studioTrial = false) {
    // A whole trial script is one request, even with punctuation or several sentences.
    const chunks = studioTrial ? [text] : text.replace(/```[\s\S]*?```/g, "").replace(/[*_#`>]/g, "")
      .split(/(?<=[꯫।.!?])|[\r\n]+/u)
      .flatMap(line => line.trim().match(/.{1,140}(?:\s|$)|.{1,140}/gu) ?? [])
      .filter(part => mayek.test(part));
    if (!chunks.length) return void toast.error("Enter text in Meitei Mayek.");
    cancelPrevious?.();
    const id = ++generation.current;
    let ctx: AudioContext;
    try {
      ctx = new AudioContext();
    } catch {
      toast.error("Audio playback is unavailable. Please try another browser.");
      return;
    }
    const started = performance.now();
    if (download) setProgress({done:0,total:chunks.length,started,seconds:0});
    active.current = ctx;
    cancelPrevious = stop;
    const parts: Uint8Array[] = [];
    let next = 0;
    try {
      setStatus("Preparing audio…");
      await ctx.resume();
      for (const [i, part] of chunks.entries()) {
        if (active.current !== ctx) return;
        setStatus("Generating " + (i+1) + " of " + chunks.length);
        const result = await request({ data: { text: part, gender, steps, studioTrial } });
        if (id !== generation.current) return;
        // A trial may finish after Stop. Keep its download without starting playback.
        const stopped = active.current !== ctx;
        if (stopped && !studioTrial) return;
        if (result.fallback && result.reason === "free_plan") {
          if (studioTrial) onRemaining?.(0);
          if (stopped) return;
          if (!onUpgradeRequired) throw new Error("Manipuri voice requires a Pro or Max plan.");
          stop();
          onUpgradeRequired();
          return;
        }
        if (!result.audio) throw new Error("Voice generation unavailable. Please try again.");
        if (studioTrial) {
          onRemaining?.("remaining" in result && typeof result.remaining === "number" ? result.remaining : null);
        }
        const bytes = voiceChunk(decodeVoice(result.audio), speed);
        if (download) {
          parts.push(bytes);
          if (i === chunks.length - 1) {
            setSaved({ wav: URL.createObjectURL(recording(parts)), speed });
          }
        }
        if (stopped) return;
        const buffer = await ctx.decodeAudioData(download ? bytes.slice().buffer : bytes.buffer as ArrayBuffer);
        if (active.current !== ctx) return;
        if (download) setProgress({done:i+1,total:chunks.length,started,seconds:(performance.now()-started)/1000});
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        next = Math.max(ctx.currentTime, next);
        if (i === chunks.length - 1) {
          source.onended = () => { if (active.current === ctx) stop(); };
          setStatus("Playing");
        }
        source.start(next);
        next += buffer.duration + 0.12;
      }
      return true;
    } catch (error) {
      if (active.current !== ctx) return;
      stop();
      toast.error(error instanceof Error ? error.message : "Voice generation failed");
    }
  }
  return { play, stop, status, wav, savedSpeed: saved.speed, progress };
}
