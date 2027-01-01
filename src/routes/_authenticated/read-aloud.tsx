import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AuthedShell } from "@/components/AuthedShell";
import { useMayekVoice, mayek } from "@/lib/use-mayek-voice";

export const Route = createFileRoute("/_authenticated/read-aloud")({
  component: Studio,
});

function Studio() {
  const [text, setText] = useState("");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [steps, setSteps] = useState<8 | 16 | 32>(32);
  const { play, stop, status, wav } = useMayekVoice();
  const field = "mt-2 block w-full rounded-xl border bg-background p-3 text-foreground";
  return <AuthedShell>
    <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6 py-6">
        <h1 className="text-3xl font-semibold tracking-tight">Manipuri AI TTS Studio</h1>
        <section className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6">
          <label className="block">Manipuri script · Meitei Mayek
            <textarea className={field+" min-h-64 text-xl leading-loose"} maxLength={12000}
              value={text} onChange={e=>setText(e.target.value)} disabled={!!status}
              placeholder="Paste your Meitei Mayek script here…" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>Voice<select className={field} disabled={!!status} value={gender}
              onChange={e=>setGender(e.target.value === "female" ? "female" : "male")}>
              <option value="male">Male</option><option value="female">Female</option>
            </select></label>
            <label>Voice quality<select className={field} disabled={!!status} value={steps}
              onChange={e=>setSteps(Number(e.target.value) as 8 | 16 | 32)}>
              <option value={32}>Full quality — 32 steps</option>
              <option value={16}>Balanced — 16 steps</option>
              <option value={8}>Fast — 8 steps</option>
            </select></label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="rounded-xl bg-emerald-300 px-5 py-3 font-semibold text-black disabled:opacity-50"
              disabled={!!status || !mayek.test(text)} onClick={()=>play(text,gender,steps,true)}>Generate speech</button>
            <button className="rounded-xl border px-5 py-3 disabled:opacity-50" disabled={!status} onClick={stop}>Stop</button>
            {wav && <a href={wav} download="manipuri.wav" className="underline">Download WAV</a>}
          </div>
          <p role="status" className="text-sm text-muted-foreground">{status || (wav ? "Last recording ready" : "Voice generation is available on Pro and Max.")}</p>
        </section>
      </div>
    </main>
  </AuthedShell>;
}
