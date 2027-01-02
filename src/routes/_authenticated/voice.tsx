import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { X, Lock, Sparkles, Volume2, VolumeX, Mic, MicOff } from "lucide-react";
import { streamChat } from "@/lib/chat-stream";
import { useServerFn } from "@tanstack/react-start";
import { synthesizeSpeech } from "@/lib/tts.functions";
import { romanSpeech } from "@/lib/roman-speech";
import { preprocessAudio } from "@/lib/audio-preprocess";
import { toast } from "sonner";
import { usePlan } from "@/components/PaidFeatureGate";
import { VoicePageSkeleton } from "@/components/skeletons";

export const Route = createFileRoute("/_authenticated/voice")({
  head: () => ({ meta: [{ title: "Voice — Manipuri AI" }, { name: "description", content: "Talk to Manipuri AI out loud in Meiteilon or English with real-time speech recognition and natural voice replies." }, { name: "robots", content: "noindex, nofollow" }] }),
  pendingComponent: () => <VoicePageSkeleton />,
  pendingMs: 60,
  pendingMinMs: 220,
  component: VoiceMode,
});

type Status = "idle" | "listening" | "thinking" | "speaking";
type Lang = "auto" | "mni" | "mni-mtei" | "en";

// Strip markdown/images for TTS
function cleanForTts(s: string): string {
  return s
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>_~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 3500);
}

function VoiceMode() {
  const navigate = useNavigate();
  const { data: plan, isLoading: planLoading } = usePlan();
  const tts = useServerFn(synthesizeSpeech);

  const [status, setStatus] = useState<Status>("idle");
  const [lang, setLang] = useState<Lang>("auto");
  const [gender, setGender] = useState<"male" | "female">(() => {
    if (typeof window === "undefined") return "female";
    return (localStorage.getItem("voice-gender") as "male" | "female") || "female";
  });
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState("");
  const [level, setLevel] = useState(0); // 0..1 for orb pulse
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("voice-muted") === "true";
  });
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isHardwareMuted, setIsHardwareMuted] = useState(false); // New: Track actual track state
  useEffect(() => { localStorage.setItem("voice-gender", gender); }, [gender]);
  useEffect(() => { localStorage.setItem("voice-muted", String(isMuted)); }, [isMuted]);

  const chatIdRef = useRef<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const spokeRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const turnIdRef = useRef(0);
  const options = useRef({ gender, isMuted, isMicMuted });
  options.current = { gender, isMuted, isMicMuted };
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const langRef = useRef<Lang>("auto");
  useEffect(() => { langRef.current = lang; }, [lang]);

  const cleanupMic = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try { recorderRef.current.stop(); } catch { /* ignore */ }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    streamRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    analyserRef.current = null;
    setLevel(0);
    setIsHardwareMuted(false); // Reset on cleanup
  }, []);

  const stopSpeaking = useCallback(() => {
    if (utterance.current) {
      utterance.current.onend = utterance.current.onerror = null;
      utterance.current = null;
      window.speechSynthesis.cancel();
    }
    const el = audioElRef.current;
    audioElRef.current = null;
    if (el) {
      // Detach handlers BEFORE mutating src so pause/clear doesn't trigger
      // onerror/onended → which would re-enter startListening and overlap.
      el.onended = null;
      el.onerror = null;
      el.onpause = null;
      try { el.pause(); } catch { /* ignore */ }
      try { el.removeAttribute("src"); el.load(); } catch { /* ignore */ }
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const startListening = useCallback(async () => {
    if (stoppedRef.current) return;
    setError(null);
    setTranscript("");
    setReply("");
    stopSpeaking();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (stoppedRef.current || streamRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      
      // Apply the latest mute setting to each new recording.
      stream.getAudioTracks().forEach(track => { 
        track.enabled = !options.current.isMicMuted;
      });
      setIsHardwareMuted(options.current.isMicMuted);

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Pick a supported mime
      const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/mpeg"];
      const mime = candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) || "";
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        if (stoppedRef.current || recorderRef.current !== rec) return;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        chunksRef.current = [];
        cleanupMic();
        
        // If mic is muted, we don't process the audio
        if (options.current.isMicMuted) {
          // Reset spokeRef and start fresh
          spokeRef.current = false;
          if (!stoppedRef.current) startListening();
          return;
        }

        if (!spokeRef.current || blob.size < 2048) {
          if (!stoppedRef.current) startListening();
          return;
        }
        await handleAudio(blob);
      };
      rec.start();
      setStatus("listening");
      spokeRef.current = false;
      silenceStartRef.current = null;

      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        setLevel(Math.min(1, rms * 4));

        const SPEAK_THRESHOLD = 0.025;
        const SILENCE_MS = 2800;
        const now = performance.now();
        if (rms > SPEAK_THRESHOLD && !options.current.isMicMuted) {
          spokeRef.current = true;
          silenceStartRef.current = performance.now(); // reset silence start when speaking
        } else if (spokeRef.current) {
          if (silenceStartRef.current === null) silenceStartRef.current = now;
          else if (now - silenceStartRef.current > SILENCE_MS) {
            if (recorderRef.current && recorderRef.current.state === "recording") {
              recorderRef.current.stop();
              return;
            }
          }
        } else if (options.current.isMicMuted) {
          // If muted and hasn't spoken yet, just keep the timer at null
          silenceStartRef.current = null;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Microphone error";
      setError(msg);
      setStatus("idle");
      cleanupMic();
    }
  }, [cleanupMic, stopSpeaking]);

  const handleAudio = useCallback(async (blob: Blob) => {
    const myTurn = ++turnIdRef.current;
    setStatus("thinking");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Not signed in");

      // Preprocess: mono, 16kHz, high-pass, peak-normalize → WAV
      const processed = await preprocessAudio(blob);
      const fd = new FormData();
      const ext = processed.type.includes("wav") ? "wav"
        : (blob.type.includes("mp4") ? "mp4" : blob.type.includes("mpeg") ? "mp3" : "webm");
      fd.append("file", processed, `recording.${ext}`);
      fd.append("language", langRef.current);
      if (stoppedRef.current || myTurn !== turnIdRef.current) return;
      fd.append("source", "voice");
      const controller = new AbortController();
      abortRef.current = controller;
      const tRes = await fetch("/api/transcribe", {
        method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd, signal: controller.signal,
      });
      const tJson = await tRes.json().catch(() => ({}));
      if (stoppedRef.current || myTurn !== turnIdRef.current) return;
      if (!tRes.ok) throw new Error(tJson.error || `Transcribe failed (${tRes.status})`);
      const userText: string = (tJson.text ?? "").trim();
      if (!userText) {
        // nothing heard, listen again
        if (!stoppedRef.current) startListening();
        return;
      }
      setTranscript(userText);

      let acc = "";
      const { reply: full, aborted } = await streamChat({
        chatId: chatIdRef.current,
        message: userText,
        language: langRef.current,
        mode: "instant",
        source: "voice",
        signal: controller.signal,
        onMeta: (m) => { chatIdRef.current = m.chatId; },
        onChunk: (d) => { acc += d; setReply(acc); },
      });
      // A stop no longer throws — it returns whatever streamed so far. Don't
      // speak a reply the user just interrupted.
      if (aborted || stoppedRef.current || myTurn !== turnIdRef.current) return;
      const speak = cleanForTts(full || acc);
      if (!speak) {
        if (!stoppedRef.current) startListening();
        return;
      }
      setStatus("speaking");
      stopSpeaking();
      const finish = () => {
        if (stoppedRef.current || myTurn !== turnIdRef.current) return;
        stopSpeaking();
        setStatus("idle");
        void startListening();
      };
      if (options.current.isMuted) return finish();

      const mayekText = /[ꯀ-ꯚꫠ-ꫪ]/u.test(speak) ? speak : romanSpeech(speak);
      const audio = mayekText && /[ꯀ-ꯚꫠ-ꫪ]/u.test(mayekText)
        ? await tts({ data: { text: mayekText, gender: options.current.gender, steps: 8, voiceMode: true } })
        : null;
      if (stoppedRef.current || myTurn !== turnIdRef.current) return;
      if (options.current.isMuted) return finish();

      if (!audio?.audio || !audio.mime) {
        if (!("speechSynthesis" in window)) throw new Error("Device speech is unavailable.");
        const utter = new SpeechSynthesisUtterance(speak);
        utterance.current = utter;
        utter.lang = langRef.current === "en" || !mayekText ? "en-IN" : "mni-IN";
        utter.rate = 0.95;
        utter.pitch = options.current.gender === "male" ? 0.9 : 1.1;
        utter.onend = utter.onerror = finish;
        window.speechSynthesis.speak(utter);
        return;
      }

      const bytes = Uint8Array.from(atob(audio.audio), (c) => c.charCodeAt(0));
      const b = new Blob([bytes], { type: audio.mime });
      const url = URL.createObjectURL(b);
      audioUrlRef.current = url;
      const el = new Audio(url);
      audioElRef.current = el;
      el.onended = el.onerror = finish;
      await el.play();
    } catch (e) {
      if (stoppedRef.current || myTurn !== turnIdRef.current) return;
      stopSpeaking();
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setError(msg);
      toast.error(msg);
      setStatus("idle");
      // Auto-recover: try to listen again after a small delay
      setTimeout(() => { if (!stoppedRef.current && myTurn === turnIdRef.current) startListening(); }, 800);
    }
  }, [startListening, stopSpeaking, tts]);

  // Do not open the microphone behind the upgrade screen.
  const allowed = !planLoading && (plan === "pro" || plan === "max");
  useEffect(() => {
    if (!allowed) return;
    stoppedRef.current = false;
    startListening();
    return () => {
      stoppedRef.current = true;
      turnIdRef.current++;
      abortRef.current?.abort();
      cleanupMic();
      stopSpeaking();
    };
  }, [allowed, startListening, cleanupMic, stopSpeaking]);

  const onOrbTap = () => {
    if (status === "speaking") {
      // Interrupt AI and start listening again — invalidate any pending turn
      turnIdRef.current++;
      abortRef.current?.abort();
      stopSpeaking();
      startListening();
    } else if (status === "listening") {
      // Force submit whatever we have
      if (recorderRef.current && recorderRef.current.state === "recording") {
        spokeRef.current = true; // force submit
        recorderRef.current.stop();
      }
    } else if (status === "thinking") {
      // Cancel generation and invalidate turn so any late tts/audio is ignored
      turnIdRef.current++;
      abortRef.current?.abort();
      stopSpeaking();
      setStatus("idle");
      setTimeout(() => { if (!stoppedRef.current) startListening(); }, 100);
    } else {
      startListening();
    }
  };

  const exit = () => {
    stoppedRef.current = true;
    turnIdRef.current++;
    abortRef.current?.abort();
    stopSpeaking();
    cleanupMic();
    if (chatIdRef.current) navigate({ to: "/chat/$chatId", params: { chatId: chatIdRef.current } });
    else navigate({ to: "/chat" });
  };

  const statusLabel =
    status === "listening" ? "Listening… (tap to cancel)" :
    status === "thinking" ? "Thinking… (tap to cancel)" :
    status === "speaking" ? "Speaking… (tap to interrupt)" :
    "Tap to start";

  const scale = 1 + (status === "listening" ? level * 0.6 : status === "speaking" ? 0.15 : 0);

  if (planLoading) return <VoicePageSkeleton />;
  if (!allowed) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-gradient-to-b from-neutral-950 to-black p-6 text-white">
        <div className="max-w-md rounded-2xl border border-white/10 bg-white/5 p-8 text-center backdrop-blur">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-primary/20 text-primary">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mb-2 font-display text-2xl font-bold">Voice Mode is a Pro feature</h1>
          <p className="mb-6 text-sm text-white/70">
            Talk to Manipuri AI hands-free in Manipuri and English. Upgrade to Pro or Max to unlock Voice Mode.
          </p>
          <div className="flex flex-col gap-2">
            <Link to="/plans">
              <Button className="w-full gap-2">
                <Sparkles className="h-4 w-4" /> Upgrade to Pro
              </Button>
            </Link>
            <Button variant="ghost" className="w-full text-white/70 hover:bg-white/10 hover:text-white" onClick={() => navigate({ to: "/chat" })}>
              Back to chat
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gradient-to-b from-neutral-950 to-black text-white">
      <div className="flex items-center justify-between p-4">
        <Select value={lang} onValueChange={(v) => setLang(v as Lang)}>
          <SelectTrigger className="h-9 w-auto gap-1.5 border-white/20 bg-white/5 px-3 text-xs text-white hover:bg-white/10">
            <span>
              {lang === "auto" ? "Auto" : lang === "mni" ? "Manipuri" : lang === "mni-mtei" ? "Mayek ꯃ" : "English"}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Auto-detect</SelectItem>
            <SelectItem value="mni">Manipuri (Latin)</SelectItem>
            <SelectItem value="mni-mtei">Manipuri (Meitei Mayek)</SelectItem>
            <SelectItem value="en">English</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              const newState = !isMicMuted;
              setIsMicMuted(newState);
              if (streamRef.current) {
                streamRef.current.getAudioTracks().forEach(track => {
                  track.enabled = !newState;
                  setIsHardwareMuted(!track.enabled);
                });
              }
            }}
            className={`text-white hover:bg-white/10 ${isMicMuted ? "bg-red-500/20 text-red-400 hover:bg-red-500/30" : ""}`}
            aria-label={isMicMuted ? "Unmute microphone" : "Mute microphone"}
            title={isMicMuted ? "Unmute microphone" : "Mute microphone"}
          >
            {isMicMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </Button>
          <Select value={gender} onValueChange={(v) => setGender(v as "male" | "female")}>
            <SelectTrigger className="h-9 w-auto gap-1.5 border-white/20 bg-white/5 px-3 text-xs text-white hover:bg-white/10">
              <span>{gender === "male" ? "♂ Male" : "♀ Female"}</span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="female">♀ Female voice</SelectItem>
              <SelectItem value="male">♂ Male voice</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setIsMuted(!isMuted);
              if (!isMuted && status === "speaking") onOrbTap();
            }}
            className="text-white hover:bg-white/10"
            aria-label={isMuted ? "Unmute voice" : "Mute voice"}
            title={isMuted ? "Unmute voice" : "Mute voice"}
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={exit} className="text-white hover:bg-white/10" aria-label="Exit voice mode">
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6">
        <button
          type="button"
          onClick={onOrbTap}
          className="relative flex h-56 w-56 items-center justify-center rounded-full outline-none focus:ring-2 focus:ring-white/40"
          aria-label="Voice orb"
        >
          <span
            className="absolute inset-0 rounded-full bg-gradient-to-br from-emerald-300 via-emerald-500 to-emerald-700 opacity-70 blur-2xl transition-transform duration-150"
            style={{ transform: `scale(${scale})` }}
          />
          <span
            className="absolute inset-6 rounded-full bg-gradient-to-br from-white/90 to-emerald-200 shadow-2xl transition-transform duration-150"
            style={{ transform: `scale(${scale * 0.95})` }}
          />
          <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-black/80 text-white">
            {status === "thinking" ? (
              <>
                {/* ChatGPT-style breathing orb: soft pulsing white core + concentric ripples */}
                <span
                  className="absolute inset-0 rounded-full bg-white/90 blur-md"
                  style={{ animation: "voiceBreath 1.6s ease-in-out infinite" }}
                />
                <span
                  className="absolute inset-0 rounded-full border border-white/40"
                  style={{ animation: "voiceRipple 1.8s ease-out infinite" }}
                />
                <span
                  className="absolute inset-0 rounded-full border border-white/30"
                  style={{ animation: "voiceRipple 1.8s ease-out 0.6s infinite" }}
                />
                <span
                  className="absolute inset-0 rounded-full border border-white/20"
                  style={{ animation: "voiceRipple 1.8s ease-out 1.2s infinite" }}
                />
                <span className="relative h-3 w-3 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.9)]" />
              </>
            ) : (
              <span
                className="font-serif text-5xl leading-none text-emerald-100"
                style={{
                  textShadow:
                    "0 0 12px rgba(16,185,129,0.9), 0 0 28px rgba(16,185,129,0.7), 0 0 48px rgba(52,211,153,0.5)",
                }}
                aria-hidden
              >
                ꯃ
              </span>
            )}
          </span>
          {status === "listening" && (
            <span className="absolute inset-0 animate-ping rounded-full border border-white/30" />
          )}
        </button>

        <div className="min-h-[3rem] text-center">
          <p className="text-sm uppercase tracking-widest text-white/70">{statusLabel}</p>
          {transcript && (
            <p className="mt-3 max-w-md text-base text-white/90">“{transcript}”</p>
          )}
          {reply && status !== "listening" && (
            <p className="mt-2 max-w-xl text-sm text-white/60 line-clamp-3">{reply}</p>
          )}
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </div>

        {/* Floating mic status indicator */}
        <div 
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-all duration-300 ${
            isHardwareMuted 
              ? "bg-red-500/20 text-red-400 ring-1 ring-red-500/40 shadow-[0_0_15px_rgba(239,68,68,0.2)]" 
              : status === "listening" 
                ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                : "bg-white/5 text-white/40 ring-1 ring-white/10"
          }`}
        >
          {isHardwareMuted ? (
            <>
              <MicOff className="h-4 w-4 animate-pulse" />
              <span>Microphone Muted</span>
            </>
          ) : status === "listening" ? (
            <>
              <div className="flex gap-0.5">
                {[1, 2, 3].map(i => (
                  <div 
                    key={i} 
                    className="h-3 w-1 rounded-full bg-emerald-400" 
                    style={{ 
                      animation: `voiceRipple 1s ease-in-out ${i * 0.2}s infinite`,
                      height: `${Math.max(4, level * 20)}px` 
                    }}
                  />
                ))}
              </div>
              <span>Mic Active</span>
            </>
          ) : (
            <>
              <Mic className="h-4 w-4" />
              <span>Mic Ready</span>
            </>
          )}
        </div>
      </div>

      <p className="pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-center text-[10px] text-white/40">
        Manipuri AI Voice · Tap orb to interrupt · DEVELOPED BY LEONATH
      </p>
    </div>
  );
}
