import { Link } from "@tanstack/react-router";
import { AudioLines, ArrowRight } from "lucide-react";

export function VoiceBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span aria-hidden={compact || undefined} className={
      "pointer-events-none shrink-0 rounded-full bg-emerald-300 font-bold uppercase leading-none text-emerald-950 " +
      (compact
        ? "absolute -top-1.5 left-1/2 -translate-x-1/2 px-1 py-0.5 text-[9px]"
        : "px-2 py-1 text-[10px] tracking-wider")
    }>New</span>
  );
}

export function VoiceIntro({ signedIn = false }: { signedIn?: boolean }) {
  const style = "group mx-auto mt-5 flex w-full max-w-xl items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-3 text-left transition-colors hover:border-emerald-400/70 hover:bg-emerald-400/10 focus-visible:outline-2 focus-visible:outline-emerald-400 sm:p-4";
  const body = (
    <>
      <span className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-emerald-300 text-emerald-950 sm:flex">
        <AudioLines aria-hidden="true" className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
          <VoiceBadge /> Manipuri voice generation
        </span>
        <span className="mt-1 block text-sm leading-5 text-muted-foreground">
          {signedIn
            ? "Tap the speaker to hear replies, or turn Meitei Mayek text into audio in TTS Studio."
            : "Hear chat replies in Manipuri. In TTS Studio, turn Meitei Mayek text into speech, choose a voice, adjust the speed and download the audio."}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-x-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-foreground group-hover:underline">
            {signedIn ? "Open TTS Studio" : "Sign in to TTS Studio"}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </span>
          <span className="text-muted-foreground">Pro &amp; Max</span>
        </span>
      </span>
    </>
  );
  return signedIn
    ? <Link to="/read-aloud" className={style}>{body}</Link>
    : <Link to="/auth" search={{ next: "/read-aloud" }} className={style}>{body}</Link>;
}
