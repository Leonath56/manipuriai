import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { synthesizeSpeech } from "./tts.functions";
import { toast } from "sonner";

export const mayek = /[ꯀ-ꯚꫠ-ꫪ]/u;
let cancelPrevious: (() => void) | undefined;

export function useMayekVoice() {
  const request = useServerFn(synthesizeSpeech);
  const active = useRef<AudioContext | null>(null);
  const [status, setStatus] = useState("");
  const [wav, setWav] = useState("");
  useEffect(() => () => { if (wav) URL.revokeObjectURL(wav); }, [wav]);
  function stop() {
    const ctx = active.current;
    active.current = null;
    if (ctx) void ctx.close();
    if (ctx) cancelPrevious = undefined;
    setStatus("");
  }
  useEffect(() => () => { if (active.current) stop(); }, []);

  async function play(text: string, gender: "male" | "female" = "male", steps: 8 | 16 | 32 = 32, download = false) {
    const chunks = text.replace(/```[\s\S]*?```/g, "").replace(/[*_#`>]/g, "")
      .split(/(?<=[꯫।.!?])|[\r\n]+/u)
      .flatMap(line => line.trim().match(/.{1,140}(?:\s|$)|.{1,140}/gu) ?? [])
      .filter(part => mayek.test(part));
    if (!chunks.length) return void toast.error("Enter text in Meitei Mayek.");
    cancelPrevious?.();
    setWav("");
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
        const result = await request({ data: { text: part, gender, steps } });
        if (active.current !== ctx) return;
        if (!result.audio) throw new Error("Manipuri voice requires Pro or Max.");
        const bytes = Uint8Array.from(atob(result.audio), c => c.charCodeAt(0));
        if (download) parts.push(bytes);
        const buffer = await ctx.decodeAudioData(bytes.slice().buffer);
        if (active.current !== ctx) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        next = Math.max(ctx.currentTime, next);
        if (i === chunks.length - 1) {
          source.onended = () => { if (active.current === ctx) stop(); };
          setStatus("Playing");
          if (download) {
            const header = parts[0].slice(0,44);
            const view = new DataView(header.buffer);
            const size = parts.reduce((n,p) => n + p.length - 44,0);
            view.setUint32(4,size+36,true);
            view.setUint32(40,size,true);
            setWav(URL.createObjectURL(new Blob([header,...parts.map(p=>p.slice(44))],{type:"audio/wav"})));
          }
        }
        source.start(next);
        next += buffer.duration + 0.12;
      }
    } catch (error) {
      if (active.current !== ctx) return;
      stop();
      toast.error(error instanceof Error ? error.message : "Voice generation failed");
    }
  }
  return { play, stop, status, wav };
}
