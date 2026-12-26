import { useCallback, useEffect, useRef, useState } from "react";

type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

const RecognitionCtor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
export const speechRecognitionSupported = () => !!RecognitionCtor();
export const speechSynthesisSupported = () => "speechSynthesis" in window;

/** Browser speech recognition (Web Speech API). Availability varies by browser and language. */
export function useSpeechRecognition(lang: string) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  const finalRef = useRef("");

  const start = useCallback(
    (onFinal: (text: string) => void) => {
      const Ctor = RecognitionCtor();
      if (!Ctor) {
        setError("unsupported");
        return;
      }
      const r = new Ctor();
      r.lang = lang;
      r.interimResults = true;
      r.continuous = false;
      finalRef.current = "";
      r.onresult = (e) => {
        let text = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalRef.current += res[0].transcript;
          else text += res[0].transcript;
        }
        setInterim(finalRef.current + text);
      };
      r.onerror = (e) => setError(e.error === "not-allowed" ? "permission" : e.error);
      r.onend = () => {
        setListening(false);
        const text = finalRef.current.trim();
        setInterim("");
        if (text) onFinal(text);
      };
      setError(null);
      rec.current = r;
      try {
        r.start();
        setListening(true);
      } catch {
        setError("start-failed");
      }
    },
    [lang],
  );
  const stop = useCallback(() => rec.current?.stop(), []);
  const abort = useCallback(() => {
    rec.current?.abort();
    setListening(false);
    setInterim("");
  }, []);
  useEffect(() => () => rec.current?.abort(), []);
  return { listening, interim, error, start, stop, abort, setError };
}

export function speak(text: string, lang: string, rate: number, handlers: { onStart?: () => void; onEnd?: () => void; onBoundary?: () => void } = {}) {
  if (!speechSynthesisSupported()) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
  if (voice) u.voice = voice;
  u.onstart = () => handlers.onStart?.();
  u.onend = () => handlers.onEnd?.();
  u.onerror = () => handlers.onEnd?.();
  u.onboundary = () => handlers.onBoundary?.();
  window.speechSynthesis.speak(u);
  return true;
}

/** Live microphone level (0..1) for the audio-reactive orb. */
export function useMicLevel(active: boolean) {
  const level = useRef(0);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (!active || !navigator.mediaDevices?.getUserMedia) return;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        ctx = new AudioContext();
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        ctx.createMediaStreamSource(s).connect(an);
        const buf = new Uint8Array(an.frequencyBinCount);
        const tick = () => {
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) sum += ((v - 128) / 128) ** 2;
          level.current = Math.min(1, Math.sqrt(sum / buf.length) * 4);
          raf = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => setDenied(true));
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close();
      level.current = 0;
    };
  }, [active]);
  return { level, denied };
}
