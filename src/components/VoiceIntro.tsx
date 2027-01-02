import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

export function VoiceIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} width="24" height="24" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="7.5" r="4" />
      <path d="M1.5 21v-1a6.5 5.5 0 0 1 13 0v1" />
      <path d="M15.5 6a5 5 0 0 1 0 7M19 3a9.5 9.5 0 0 1 0 13" />
    </svg>
  );
}

export function VoiceBadge() {
  return (
    <span className="shrink-0 rounded-full bg-gold/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase leading-3 tracking-wide text-gold">
      New
    </span>
  );
}

export function VoiceIntro({ signedIn = false }: { signedIn?: boolean }) {
  const style = "group mx-auto mt-5 flex w-fit max-w-full items-center gap-2.5 rounded-2xl border border-gold/20 bg-gold/5 px-3 py-2.5 text-left transition-colors hover:border-gold/50 hover:bg-gold/10 focus-visible:outline-2 focus-visible:outline-gold sm:gap-3 sm:px-4";
  const body = (
    <>
      <VoiceIcon className="size-7 shrink-0 text-gold" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-5 text-foreground sm:text-base">Natural Meiteilon voice</span>
        <span className="block text-xs leading-5 text-muted-foreground">Downloadable audio{!signedIn && " · 2 free tries"}</span>
      </span>
      <VoiceBadge />
      <ChevronRight aria-hidden="true" className="hidden size-4 shrink-0 text-gold sm:block" />
      <span className="sr-only">{signedIn ? "Open TTS Studio" : "Sign in to TTS Studio"}</span>
    </>
  );
  return signedIn
    ? <Link to="/read-aloud" className={style}>{body}</Link>
    : <Link to="/auth" search={{ next: "/read-aloud" }} className={style}>{body}</Link>;
}
