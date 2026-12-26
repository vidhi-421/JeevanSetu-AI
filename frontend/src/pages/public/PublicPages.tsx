import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { ArrowRight, BrainCircuit, ClipboardCheck, CloudOff, Languages, LifeBuoy, Map, MessageSquareText, Mic, Radar, Scale, Send, ShieldCheck, Siren, Truck, Users, Workflow, Boxes } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import hero from "@/assets/hero.webp";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SAFETY_FALLBACK } from "./safetyContent";

const FLOW = [
  { icon: Send, t: "Report", d: "Citizens report by app, chat, voice or call — in their own language, even offline." },
  { icon: BrainCircuit, t: "Analyze", d: "Structured details are extracted and duplicates detected, with every step explained." },
  { icon: Radar, t: "Prioritize", d: "Transparent, rule-based urgency scoring flags trapped, injured and vulnerable people." },
  { icon: Workflow, t: "Coordinate", d: "Command centers verify reports and match the nearest available team and resources." },
  { icon: Truck, t: "Rescue", d: "Rescue teams receive missions, routes and resource support on their portal." },
  { icon: ClipboardCheck, t: "Verify", d: "Outcomes are confirmed by humans and recorded in a complete audit trail." },
];

export function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <>
      <section className="relative overflow-hidden sidebar-gradient text-white">
        <img src={hero} alt="Rescue team guiding a boat through a flooded Indian neighbourhood" className="absolute inset-0 h-full w-full object-cover opacity-35 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#142D38] via-[#142D38]/85 to-[#142D38]/30" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 py-20 md:px-6 md:py-28">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-2xl">
            <p className="mb-4 inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs tracking-wide text-accent">India-first flood intelligence & rescue coordination</p>
            <h1 className="font-heading text-[38px] font-semibold leading-[1.08] tracking-[-0.02em] md:text-[56px]">{t("public.heroTitle")}</h1>
            <p className="mt-5 max-w-xl text-lg text-sidebar-text/80">{t("public.heroSubtitle")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="danger" onClick={() => navigate("/report")}><Siren className="size-5" />{t("nav.report")}</Button>
              <Button size="lg" variant="secondary" className="bg-white/10 text-white border-white/20 hover:bg-white/15" onClick={() => navigate("/sign-in")}>{t("public.explore")}<ArrowRight className="size-4" /></Button>
            </div>
            <p className="mt-6 text-sm text-sidebar-text/60">{t("common.notEmergencyService")}</p>
          </motion.div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <h2 className="font-heading text-2xl font-semibold md:text-3xl">From a single report to a verified rescue</h2>
        <p className="mt-2 max-w-2xl text-muted">Report → Analyze → Prioritize → Coordinate → Rescue → Verify. AI assists; people decide.</p>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {FLOW.map((f, k) => (
            <li key={f.t} className="relative rounded-[14px] border border-line bg-white p-4 shadow-card">
              <span className="text-[11px] font-semibold text-muted tabular">0{k + 1}</span>
              <f.icon className="mt-2 size-6 text-ocean-700" />
              <div className="mt-3 font-heading font-semibold">{f.t}</div>
              <p className="mt-1 text-[13px] text-muted">{f.d}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="bg-white border-y border-line">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-16 md:grid-cols-3 md:px-6">
          {[
            [Languages, "38 language options", "All 22 scheduled Indian languages plus Hinglish and regional languages, with honest coverage indicators."],
            [Map, "Real geographical intelligence", "OpenStreetMap-based maps across India with incident, team and shelter layers."],
            [Scale, "Responsible AI", "Explainable priorities, uncertainty indicators and mandatory human sign-off."],
            [Users, "Rescue coordination", "Dispatch tables, mission tracking and team portals connected in real time."],
            [Boxes, "Resource management", "Inventory, allocations and shelter capacity, with over-allocation prevented."],
            [CloudOff, "Works offline", "Installable app with encrypted offline drafts that sync when you reconnect."],
          ].map(([Icon, title, d]) => {
            const I = Icon as typeof Map;
            return <div key={title as string}><I className="size-6 text-ocean-700" /><h3 className="mt-3 font-heading font-semibold">{title as string}</h3><p className="mt-1 text-sm text-muted">{d as string}</p></div>;
          })}
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <Card className="flex flex-col items-start gap-4 p-6 sidebar-gradient text-white md:flex-row md:items-center md:justify-between md:p-8">
          <div><h2 className="font-heading text-xl font-semibold">Talk or type in your language</h2><p className="text-sidebar-text/75 mt-1">“मेरे घर में पानी भर गया है, मुझे मदद चाहिए।” — the assistant helps you prepare a report you review before sending.</p></div>
          <div className="flex gap-2"><Button variant="subtle" onClick={() => navigate("/sign-in?next=/citizen/voice")}><Mic className="size-4" />Voice assistant</Button><Button variant="subtle" onClick={() => navigate("/sign-in?next=/citizen/assistant")}><MessageSquareText className="size-4" />Chatbot</Button></div>
        </Card>
      </section>
    </>
  );
}

const Section = ({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) => (
  <section className="mx-auto max-w-5xl px-4 py-14 md:px-6">
    <h1 className="font-heading text-3xl font-semibold">{title}</h1>
    {subtitle && <p className="mt-2 max-w-2xl text-muted">{subtitle}</p>}
    <div className="mt-8">{children}</div>
  </section>
);

export function About() {
  return (
    <Section title="About JeevanSetu AI" subtitle="JeevanSetu (“bridge of life”) is a human-centric platform connecting citizens, command centers and rescue teams during floods.">
      <div className="grid gap-4 md:grid-cols-3">
        {[["Our purpose", "Help responders see who needs help first — especially people who are trapped, injured, elderly or cannot read English — and coordinate scarce resources fairly."], ["Our principles", "Humans make consequential decisions. AI outputs are explained and reversible. Personal emergency information is protected."], ["What we are not", "We do not replace 112 or official disaster authorities, and we are not affiliated with any government agency. Data shown in demonstrations is simulated."]].map(([h, p]) => <Card key={h} className="p-5"><h2 className="font-heading font-semibold">{h}</h2><p className="mt-2 text-sm text-muted">{p}</p></Card>)}
      </div>
    </Section>
  );
}

export function HowItWorks() {
  return (
    <Section title="How it works" subtitle="Six steps with a human in control at every consequential point.">
      <ol className="space-y-3">
        {FLOW.map((f, k) => <li key={f.t} className="flex gap-4 rounded-[14px] border border-line bg-white p-5"><span className="grid size-10 shrink-0 place-items-center rounded-full sidebar-gradient font-heading text-white">{k + 1}</span><div><h2 className="font-heading font-semibold">{f.t}</h2><p className="text-sm text-muted">{f.d}</p></div></li>)}
      </ol>
    </Section>
  );
}

export function Features() {
  const items = [
    [Siren, "Citizen emergency portal", "Large accessible controls, GPS or map location, photos, voice notes and report tracking."],
    [Map, "Live intelligence map", "Incidents, rescue teams, relief shelters and flood-zone overlays on real maps."],
    [Workflow, "Incident fusion", "Detects likely duplicate reports and supports human merge decisions while preserving evidence."],
    [ShieldCheck, "Responsible AI", "Explainable prioritisation with approval, rejection and override recorded in audit logs."],
    [MessageSquareText, "Multilingual chatbot", "Flood safety guidance and report preparation in Hindi, English and more."],
    [Mic, "Voice assistant", "A calm spherical voice interface for people who prefer speaking to typing."],
    [LifeBuoy, "Shelters & resources", "Shelter capacity, inventory and allocations kept in sync with missions."],
    [CloudOff, "Progressive Web App", "Installable, works offline, encrypted drafts with automatic synchronisation."],
  ] as const;
  return (
    <Section title="Features">
      <div className="grid gap-4 sm:grid-cols-2">{items.map(([I, h, p]) => <Card key={h} className="flex gap-4 p-5"><I className="size-6 shrink-0 text-ocean-700" /><div><h2 className="font-heading font-semibold">{h}</h2><p className="mt-1 text-sm text-muted">{p}</p></div></Card>)}</div>
    </Section>
  );
}

export function PublicSafety() {
  return (
    <Section title="Flood safety guidelines" subtitle="Verified guidance. Available offline after your first visit.">
      <div className="space-y-3">{SAFETY_FALLBACK.map((s) => <Card key={s.id} className="p-5"><h2 className="font-heading font-semibold">{s.title}</h2><p className="mt-1 text-[15px]">{s.content}</p></Card>)}</div>
    </Section>
  );
}

export function Contact() {
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", topic: "partnership", message: "" });
  const valid = form.name.length > 1 && /\S+@\S+\.\S+/.test(form.email) && form.message.length > 9;
  return (
    <Section title="Contact" subtitle="For partnerships, feedback or research. This form is not monitored for emergencies — call 112.">
      <Card className="max-w-xl p-5">
        {sent ? <p className="text-success">Thank you. Your message was recorded locally in this demonstration (no email service is connected).</p> : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) { setSent(true); toast.success("Message recorded"); } }}>
            <Field label="Name" htmlFor="c-n" required><Input id="c-n" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email" htmlFor="c-e" required><Input id="c-e" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Topic" htmlFor="c-t"><Select id="c-t" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}><option value="partnership">Partnership</option><option value="feedback">Feedback</option><option value="research">Research</option></Select></Field>
            <Field label="Message" htmlFor="c-m" required hint="At least 10 characters"><Textarea id="c-m" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
            <Button type="submit" disabled={!valid}>Send message</Button>
          </form>
        )}
      </Card>
      <p className="mt-4 text-sm"><Link to="/" className="text-ocean-700 hover:underline">← Back to home</Link></p>
    </Section>
  );
}
