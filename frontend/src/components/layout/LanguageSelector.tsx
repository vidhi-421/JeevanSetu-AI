import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Languages, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LANGUAGES, languageByCode, type Language } from "@/i18n/languages";
import { getRecentLanguages, setLanguage } from "@/i18n";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const COVERAGE = {
  complete: { label: "UI complete", cls: "bg-green-50 text-success border-green-200" },
  partial: { label: "UI partial", cls: "bg-amber-50 text-warning border-amber-200" },
  planned: { label: "UI planned", cls: "bg-slate-50 text-slate-500 border-slate-200" },
};

export function CapabilityChips({ lang }: { lang: Language }) {
  const chip = "rounded border px-1 text-[9.5px] font-semibold leading-4";
  return (
    <span className="flex flex-wrap gap-1">
      <span className={cn(chip, COVERAGE[lang.ui].cls)}>{COVERAGE[lang.ui].label}</span>
      <span className={cn(chip, lang.chat === "demo" ? "bg-accent-50 text-ocean-700 border-accent-100" : "bg-slate-50 text-slate-500 border-slate-200")}>
        Chat {lang.chat === "demo" ? "demo" : "fallback"}
      </span>
      <span className={cn(chip, lang.speech ? "bg-accent-50 text-ocean-700 border-accent-100" : "bg-slate-50 text-slate-500 border-slate-200")}>
        Speech {lang.speech ? "browser" : "n/a"}
      </span>
    </span>
  );
}

export function LanguageSelector({ compact, variant = "header", onChange }: { compact?: boolean; variant?: "header" | "dark" | "inline"; onChange?: (code: string) => void }) {
  const { i18n } = useTranslation();
  const { syncLanguagePreference } = useSession();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const current = languageByCode(i18n.language);
  const recent = getRecentLanguages().map(languageByCode).filter((l) => l.code !== current.code);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return LANGUAGES.filter((l) => !s || l.english.toLowerCase().includes(s) || l.native.toLowerCase().includes(s) || l.code.includes(s));
  }, [q]);
  const groups = useMemo(() => {
    const m = new Map<string, Language[]>();
    filtered.forEach((l) => m.set(l.group, [...(m.get(l.group) ?? []), l]));
    return [...m.entries()];
  }, [filtered]);

  const choose = (code: string) => {
    setLanguage(code);
    syncLanguagePreference(code);
    onChange?.(code);
    setOpen(false);
    setQ("");
  };

  const Row = ({ l }: { l: Language }) => (
    <button
      type="button"
      role="option"
      aria-selected={l.code === current.code}
      onClick={() => choose(l.code)}
      className={cn("flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-canvas", l.code === current.code && "bg-accent-50")}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="font-medium text-[13.5px]" lang={l.code}>{l.native}</span>
          <span className="text-xs text-muted">{l.english}</span>
        </span>
        <CapabilityChips lang={l} />
      </span>
      {l.code === current.code && <Check className="size-4 text-ocean-700 mt-0.5" />}
    </button>
  );

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Language: ${current.english}`}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[10px] font-medium",
            variant === "header" && "h-10 border border-line bg-white px-3 text-[13px] hover:bg-canvas",
            variant === "dark" && "h-9 border border-white/20 bg-white/10 px-3 text-[13px] text-white hover:bg-white/15",
            variant === "inline" && "h-9 border border-line bg-white px-2.5 text-[13px]",
          )}
        >
          {compact ? <Languages className="size-4" /> : <span className="uppercase tracking-wide">{current.code === "hinglish" ? "HI-EN" : current.code}</span>}
          {!compact && <span className="text-muted">/</span>}
          {!compact && <span lang={current.code}>{current.native}</span>}
          <ChevronDown className="size-3.5 opacity-60" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="z-[1100] w-[340px] rounded-[12px] border border-line bg-white shadow-pop">
          <div className="p-2 border-b border-line">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search 38 languages…"
                aria-label="Search languages"
                className="h-9 w-full rounded-md border border-line pl-8 pr-2 text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          <div role="listbox" aria-label="Languages" className="max-h-[400px] overflow-y-auto scrollbar-thin p-1.5">
            {!q && recent.length > 0 && (
              <>
                <div className="px-2 pt-1 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">Recently selected</div>
                {recent.map((l) => <Row key={`r-${l.code}`} l={l} />)}
              </>
            )}
            {groups.map(([g, list]) => (
              <div key={g}>
                <div className="px-2 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-muted">{g === "Priority" ? "Frequently used" : g}</div>
                {list.map((l) => <Row key={l.code} l={l} />)}
              </div>
            ))}
            {!filtered.length && <p className="p-4 text-center text-sm text-muted">No language matches “{q}”.</p>}
          </div>
          <p className="border-t border-line px-3 py-2 text-[11px] text-muted">Interface, chatbot and speech support are tracked separately. Untranslated text falls back to English.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
