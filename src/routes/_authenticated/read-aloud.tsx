import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getVoiceAllowance } from "@/lib/tts.functions";
import { FREE_VOICE_CHARACTERS, voiceLength } from "@/lib/voice-trial";
import { Download, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useState, useEffect, useRef, useCallback } from "react";
import { AuthedShell } from "@/components/AuthedShell";
import { useMayekVoice, mayek } from "@/lib/use-mayek-voice";

export const Route = createFileRoute("/_authenticated/read-aloud")({
  component: Studio,
});

const examples = [
  "ꯈꯨꯔꯨꯝꯖꯔꯤ꯫",
  "ꯅꯍꯥꯛ ꯀꯔꯝꯅꯥ ꯂꯩꯔꯤꯕꯅꯣ?",
  "ꯊꯥꯒꯠꯆꯔꯤ꯫",
];

function Studio() {
  const [draft, setDraft] = useState("");
  const [example, setExample] = useState<string | null>(null);
  const text = example ?? draft;
  const [gender, setGender] = useState<"male" | "female">("male");
  const [steps, setSteps] = useState<8 | 16 | 32>(32);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const checkAllowance = useServerFn(getVoiceAllowance);
  // undefined while checking, null for paid plans, a count for Free.
  const [remaining, setRemaining] = useState<number | null>();
  const [checkFailed, setCheckFailed] = useState(false);
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++revision.current;
    setCheckFailed(false);
    try {
      const result = await checkAllowance();
      if (revision.current === id) setRemaining(result.remaining);
    } catch {
      if (revision.current === id) {
        setRemaining(undefined);
        setCheckFailed(true);
      }
    }
  }, [checkAllowance]);
  useEffect(() => {
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => {
      revision.current++;
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);
  const free = typeof remaining === "number";
  const count = free ? voiceLength(text) : 0;
  const overLimit = free && remaining > 0 && count > FREE_VOICE_CHARACTERS;
  const { play, stop, status, wav, savedSpeed, progress } = useMayekVoice(
    () => { setUpgradeOpen(true); void refresh(); },
    (value) => {
      revision.current++;
      setCheckFailed(false);
      setRemaining(value);
    }
  );
  const [speed,setSpeed] = useState(1);
  const [elapsed,setElapsed] = useState(0);
  const player = useRef<HTMLAudioElement>(null);
  const working = progress.total > progress.done;
  const percent = progress.total ? Math.floor(100*progress.done/progress.total) : 0;
  useEffect(() => {
    if (!working) return;
    const tick = () => setElapsed((performance.now()-progress.started)/1000);
    tick();
    const id = window.setInterval(tick,250);
    return () => window.clearInterval(id);
  },[working,progress.started]);
  function generate() {
    if (remaining === undefined || overLimit) return;
    if (remaining === 0) {
      setUpgradeOpen(true);
      return;
    }
    player.current?.pause();
    setElapsed(0);
    void play(text, gender, steps, true, speed, free);
  }
  const field = "mt-2 block w-full rounded-xl border bg-background p-3 text-foreground";
  return <AuthedShell>
    <main className="h-full min-h-0 overflow-y-auto overscroll-y-contain p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-4 pt-1 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:space-y-6 sm:py-6">
        <h1 className="text-2xl font-semibold sm:text-3xl tracking-tight">Manipuri AI TTS Studio</h1>
        <section className="space-y-3 rounded-2xl border bg-card p-3 sm:space-y-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="studio-script" className="text-sm sm:text-base">Manipuri script · Meitei Mayek</label>
              <select aria-label="Voice" className="h-11 shrink-0 rounded-xl border bg-background px-2 text-base text-foreground" disabled={!!status} value={gender}
                onChange={e=>setGender(e.target.value === "female" ? "female" : "male")}>
                <option value="male">Male</option><option value="female">Female</option>
              </select>
            </div>
            <textarea id="studio-script" aria-invalid={overLimit} aria-describedby={free ? "trial-count" : undefined} className={field+" h-28 text-lg leading-relaxed sm:min-h-64 sm:text-xl sm:leading-loose"} maxLength={12000}
              value={text} onChange={e=>example === null ? setDraft(e.target.value) : setExample(e.target.value)} disabled={!!status}
              placeholder="Type a script or choose an example below…" />
            {free && (
              <div id="trial-count" role="status" className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs">
                <span className="text-gold">{remaining} of 2 free uses left · No reset</span>
                {remaining > 0 && <span className={overLimit ? "text-red-400" : "text-muted-foreground"}>
                  {count}/{FREE_VOICE_CHARACTERS} characters
                </span>}
                {overLimit && <span className="w-full text-red-400">Shorten your script to 20 characters or fewer.</span>}
              </div>
            )}
            {checkFailed && (
              <p role="alert" className="mt-2 text-sm">Couldn’t check your plan.{" "}
                <button className="underline" onClick={() => void refresh()}>Try again</button>
              </p>
            )}
          </div>
          <fieldset disabled={!!status} className="min-w-0 space-y-2">
            <legend className="sr-only">Try an example</legend>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span aria-hidden="true" className="font-medium text-muted-foreground">Try an example</span>
              {example !== null && (
                <button type="button" onClick={() => setExample(null)}
                  className="text-sm underline underline-offset-4 disabled:opacity-50">
                  {draft ? "Restore my script" : "Clear example"}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {examples.map(sentence => (
                <button key={sentence} type="button" aria-pressed={example === sentence}
                  onClick={() => setExample(sentence)}
                  className="max-w-full rounded-xl border px-3 py-2 text-left text-base leading-relaxed hover:bg-accent focus-visible:outline focus-visible:outline-2 aria-pressed:border-emerald-500 aria-pressed:bg-emerald-500/10 disabled:opacity-50">
                  {sentence}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-base">Voice quality
              <select className="h-11 min-w-0 max-w-full rounded-xl border bg-background px-2 text-base text-foreground" disabled={!!status} value={steps}
              onChange={e=>setSteps(Number(e.target.value) as 8 | 16 | 32)}>
              <option value={32}>Full quality — 32 steps</option>
              <option value={16}>Balanced — 16 steps</option>
              <option value={8}>Fast — 8 steps</option>
            </select></label>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="voice-speed">Voice speed</label>
              <button disabled={!!status} onClick={()=>setSpeed(1)} className="text-sm text-muted-foreground hover:underline">Reset</button>
              <output htmlFor="voice-speed" className="font-semibold tabular-nums">{speed.toFixed(2)}×</output>
            </div>
            <input id="voice-speed" type="range" min="0.75" max="1.5" step="0.05" value={speed}
              disabled={!!status} onChange={e=>setSpeed(e.target.valueAsNumber)}
              className="block w-full cursor-pointer accent-emerald-400 disabled:cursor-default" />
            <div className="flex justify-between text-xs text-muted-foreground"><span>Slower · 0.75×</span><span>Faster · 1.50×</span></div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="rounded-xl bg-emerald-300 px-5 py-3 font-semibold text-black disabled:opacity-50"
              disabled={!!status || remaining === undefined || overLimit || (remaining !== 0 && !mayek.test(text))} onClick={generate}>{working ? "Generating…" : "Generate speech"}</button>
            <button className="rounded-xl border px-5 py-3 disabled:opacity-50" disabled={!status} onClick={stop}>Stop</button>
            <a href={working ? undefined : wav || undefined} download={"manipuri-"+savedSpeed.toFixed(2)+"x.wav"} aria-disabled={working || !wav}
              className={"inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-medium "+(wav && !working ? "border-emerald-400 bg-emerald-400/10 hover:underline" : "pointer-events-none opacity-40")}>
              <Download aria-hidden="true" className="size-4 shrink-0" />
              Download Audio
            </a>
          </div>
          {progress.total > 0 && <div className="space-y-2">
            <div className="flex flex-wrap justify-between gap-2 text-sm tabular-nums">
              <span role="status">{working ? status : status || "Recording ready"}</span>
              <span>{percent}% · {(working ? elapsed : progress.seconds).toFixed(1)} s</span>
            </div>
            <div role="progressbar" aria-label="Sections generated" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}
              className="h-2 overflow-hidden rounded-full bg-muted">
              <div style={{width:percent+"%"}} className="h-full rounded-full bg-emerald-400 transition-all"/>
            </div>
            {working && <div className="h-1 animate-pulse rounded-full bg-emerald-400/30 motion-reduce:animate-none" />}
          </div>}
          {wav && !status && <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Last recording · {savedSpeed.toFixed(2)}×</p>
            <audio ref={player} controls preload="metadata" className="w-full" src={wav} />
          </div>}
          {free && <Link to="/plans" className="block text-sm text-muted-foreground underline underline-offset-4">
            Upgrade to Pro or Max for longer scripts
          </Link>}
        </section>
      </div>
    </main>
    <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-3rem)] max-w-md gap-0 overflow-y-auto rounded-2xl border-white/10 bg-neutral-950 p-6 text-center text-white sm:rounded-2xl sm:p-8">
        <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-primary/20 text-primary">
          <Lock aria-hidden="true" className="size-6" />
        </div>
        <DialogTitle className="mb-2 font-display text-2xl font-bold">Unlock voice generation</DialogTitle>
        <DialogDescription className="mb-6 text-sm text-white/70">
          Your two free generations are used up. Upgrade to Pro or Max to generate more audio.
        </DialogDescription>
        <Button asChild className="h-11 w-full gap-2">
          <Link to="/plans"><Sparkles aria-hidden="true" className="size-4" /> Upgrade to Pro</Link>
        </Button>
        <DialogClose asChild>
          <Button variant="ghost" className="mt-2 h-11 w-full text-white/70 hover:bg-white/10 hover:text-white">
            Back to Studio
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  </AuthedShell>;
}
