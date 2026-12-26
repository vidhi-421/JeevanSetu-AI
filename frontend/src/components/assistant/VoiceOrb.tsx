import { useEffect, useRef, type MutableRefObject } from "react";
import { prefersReducedMotion } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export type OrbState = "IDLE" | "LISTENING" | "PROCESSING" | "SPEAKING" | "PAUSED" | "MUTED" | "ERROR" | "OFFLINE";

const PARAMS: Record<OrbState, { speed: number; amp: number; glow: number; rings: number; sat: number }> = {
  IDLE: { speed: 0.6, amp: 0.25, glow: 0.45, rings: 0.35, sat: 1 },
  LISTENING: { speed: 1.1, amp: 0.55, glow: 0.75, rings: 1, sat: 1 },
  PROCESSING: { speed: 2.2, amp: 0.4, glow: 0.6, rings: 0.5, sat: 1 },
  SPEAKING: { speed: 1.4, amp: 0.7, glow: 0.8, rings: 0.7, sat: 1 },
  PAUSED: { speed: 0.15, amp: 0.15, glow: 0.3, rings: 0.15, sat: 0.85 },
  MUTED: { speed: 0.3, amp: 0.1, glow: 0.2, rings: 0, sat: 0.45 },
  ERROR: { speed: 0.4, amp: 0.2, glow: 0.35, rings: 0.2, sat: 0.6 },
  OFFLINE: { speed: 0.15, amp: 0.08, glow: 0.15, rings: 0, sat: 0.35 },
};

/** Lightweight Canvas 2D ocean-teal sphere with flowing internal waves and translucent rings. */
export function VoiceOrb({ state, level, size = 300, className }: { state: OrbState; level?: MutableRefObject<number>; size?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr;
    c.height = size * dpr;
    ctx.scale(dpr, dpr);
    const reduced = prefersReducedMotion();
    let raf = 0;
    let t = 0;
    let amp = 0.3;
    let glow = 0.4;
    let ring = 0.3;
    let sat = 1;
    let last = performance.now();
    const cx = size / 2;
    const cy = size / 2;
    const R = size * 0.3;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = PARAMS[stateRef.current];
      const audio = level?.current ?? 0;
      const targetAmp = p.amp + (stateRef.current === "LISTENING" || stateRef.current === "SPEAKING" ? audio * 0.9 : 0);
      amp += (targetAmp - amp) * 0.08;
      glow += (p.glow - glow) * 0.05;
      ring += (p.rings - ring) * 0.05;
      sat += (p.sat - sat) * 0.05;
      t += dt * (reduced ? 0.1 : p.speed);

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.filter = sat < 0.99 ? `saturate(${sat})` : "none";

      // Ambient glow
      const g = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.65);
      g.addColorStop(0, `rgba(111,168,173,${0.35 * glow})`);
      g.addColorStop(1, "rgba(111,168,173,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);

      // Translucent outer rings
      for (let i = 0; i < 3; i++) {
        const phase = (t * 0.35 + i / 3) % 1;
        const rr = R * (1.08 + phase * 0.5 * (0.4 + ring));
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(111,168,173,${(1 - phase) * 0.35 * ring})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.06, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(111,168,173,0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Breathing radius
      const breathe = 1 + Math.sin(t * 1.6) * 0.012 * (1 + amp);
      const r = R * breathe;

      // Sphere body
      const body = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      body.addColorStop(0, "#6FA8AD");
      body.addColorStop(0.38, "#285C63");
      body.addColorStop(0.75, "#1D444E");
      body.addColorStop(1, "#142D38");
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = body;
      ctx.shadowColor = "rgba(20,45,56,0.45)";
      ctx.shadowBlur = 30;
      ctx.shadowOffsetY = 12;
      ctx.fill();
      ctx.shadowColor = "transparent";

      // Internal flowing waves clipped to the sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalCompositeOperation = "screen";
      for (let k = 0; k < 4; k++) {
        const yBase = cy + (k - 1.5) * r * 0.32;
        const a = r * (0.05 + amp * 0.16) * (1 - k * 0.12);
        ctx.beginPath();
        ctx.moveTo(cx - r, yBase);
        for (let x = -r; x <= r; x += 4) {
          const y = yBase + Math.sin(x / (r * 0.32) + t * (1.4 + k * 0.35) + k) * a + Math.sin(x / (r * 0.17) - t * 0.9) * a * 0.35;
          ctx.lineTo(cx + x, y);
        }
        ctx.lineTo(cx + r, cy + r);
        ctx.lineTo(cx - r, cy + r);
        ctx.closePath();
        const wg = ctx.createLinearGradient(0, yBase - a, 0, yBase + r * 0.5);
        wg.addColorStop(0, `rgba(111,168,173,${0.2 - k * 0.035})`);
        wg.addColorStop(1, "rgba(40,92,99,0)");
        ctx.fillStyle = wg;
        ctx.fill();
      }
      // Processing: rotating inner swirl
      if (stateRef.current === "PROCESSING") {
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.ellipse(cx, cy, r * 0.75, r * 0.28, t * 1.2 + i * Math.PI / 2, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(111,168,173,0.25)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      ctx.restore();

      // Glass rim and specular highlight
      ctx.beginPath();
      ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(241,245,249,0.18)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const hl = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.48, 0, cx - r * 0.38, cy - r * 0.48, r * 0.55);
      hl.addColorStop(0, "rgba(255,255,255,0.38)");
      hl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = hl;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, level]);

  return <canvas ref={canvas} style={{ width: size, height: size }} className={cn("select-none", className)} role="img" aria-label={`Voice assistant orb — ${state.toLowerCase()}`} />;
}
