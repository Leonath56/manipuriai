import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { synthesizeSpeech } from "./tts.functions";
import { toast } from "sonner";

import { voiceChunk, recording } from "./voice-wav";

export const mayek = /[ꯀ-ꯚꫠ-ꫪ]/u;
let cancelPrevious: (() => void) | undefined;

export function useMayekVoice(onUpgradeRequired?: () => void) {
  const request = useServerFn(synthesizeSpeech);
  const active = useRef<AudioContext | null>(null);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState({done:0,total:0,started:0,seconds:0});
  const [wav, setWav] = useState("");
  useEffect(() => () => { if (wav) URL.revokeObjectURL(wav); }, [wav]);
  function stop() {
    const ctx = active.current;
    active.current = null;
    if (ctx) void ctx.close();
    if (ctx) cancelPrevious = undefined;
    setStatus("");
    setProgress(p=>p.done === p.total ? p : {...p,total:0,done:0});
  }
  useEffect(() => () => { if (active.current) stop(); }, []);

  async function play(text: string, gender: "male" | "female" = "male", steps: 8 | 16 | 32 = 32, download = false, speed = 1, studioTrial = false) {
    // A whole trial script is one request, even with punctuation or several sentences.
    const chunks = studioTrial ? [text] : text.replace(/```[\s\S]*?```/g, "").replace(/[*_#`>]/g, "")
      .split(/(?<=[꯫।.!?])|[\r\n]+/u)
      .flatMap(line => line.trim().match(/.{1,140}(?:\s|$)|.{1,140}/gu) ?? [])
      .filter(part => mayek.test(part));
    if (!chunks.length) return void toast.error("Enter text in Meitei Mayek.");
    cancelPrevious?.();
    if (!studioTrial) setWav("");
    const started = performance.now();
    if (download) setProgress({done:0,total:chunks.length,started,seconds:0});
    const ctx = new AudioContext();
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
        if (active.current !== ctx) return;
        if (result.fallback && result.reason === "free_plan") {
          if (!onUpgradeRequired) throw new Error("Manipuri voice requires a Pro or Max plan.");
          stop();
          onUpgradeRequired();
          return;
        }
        if (!result.audio) throw new Error("Voice generation unavailable. Please try again.");
        const bytes = voiceChunk(Uint8Array.from(atob(result.audio), c => c.charCodeAt(0)), speed);
        if (download) parts.push(bytes);
        const buffer = await ctx.decodeAudioData(bytes.slice().buffer);
        if (active.current !== ctx) return;
        if (download) setProgress({done:i+1,total:chunks.length,started,seconds:(performance.now()-started)/1000});
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        next = Math.max(ctx.currentTime, next);
        if (i === chunks.length - 1) {
          source.onended = () => { if (active.current === ctx) stop(); };
          setStatus("Playing");
          if (download) {
            setWav(URL.createObjectURL(recording(parts)));
          }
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
  return { play, stop, status, wav, progress };
}
