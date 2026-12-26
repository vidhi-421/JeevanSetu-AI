import * as D from "@radix-ui/react-dialog";
import * as T from "@radix-ui/react-tooltip";
import * as Tabs from "@radix-ui/react-tabs";
import * as Sw from "@radix-ui/react-switch";
import * as DM from "@radix-ui/react-dropdown-menu";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Dialog({ open, onOpenChange, title, description, children, footer, size = "md" }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[1000] bg-ocean-900/40 backdrop-blur-[2px] data-[state=open]:animate-[fadeIn_.15s]" />
        <D.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-[1001] -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] flex flex-col",
            "rounded-[14px] bg-white shadow-pop border border-line focus:outline-none",
            { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-line">
            <div>
              <D.Title className="font-heading text-lg font-semibold">{title}</D.Title>
              {description ? <D.Description className="text-sm text-muted mt-0.5">{description}</D.Description> : <D.Description className="sr-only">{String(title)}</D.Description>}
            </div>
            <D.Close className="rounded-md p-1.5 text-muted hover:bg-canvas" aria-label="Close"><X className="size-4" /></D.Close>
          </div>
          <div className="px-5 py-4 overflow-y-auto scrollbar-thin">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 px-5 py-3 border-t border-line bg-canvas/60 rounded-b-[14px]">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function Drawer({ open, onOpenChange, title, subtitle, children, footer, width = "max-w-xl" }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: string }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[1000] bg-ocean-900/30" />
        <D.Content className={cn("fixed right-0 top-0 z-[1001] h-dvh w-full bg-white shadow-pop border-l border-line flex flex-col focus:outline-none", width)}>
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
            <div className="min-w-0">
              <D.Title className="font-heading text-lg font-semibold truncate">{title}</D.Title>
              <D.Description className={subtitle ? "text-sm text-muted" : "sr-only"}>{subtitle ?? String(title)}</D.Description>
            </div>
            <D.Close className="rounded-md p-1.5 text-muted hover:bg-canvas" aria-label="Close"><X className="size-4" /></D.Close>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 px-5 py-3 border-t border-line bg-canvas/60">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function Tip({ content, children, side = "top" }: { content: ReactNode; children: ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="z-[1100] rounded-md bg-ocean-900 px-2 py-1 text-xs text-white shadow-pop">
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}

export function TabsRoot(props: Tabs.TabsProps) {
  return <Tabs.Root {...props} />;
}
export function TabsList({ tabs, className }: { tabs: { value: string; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <Tabs.List className={cn("flex gap-1 border-b border-line overflow-x-auto scrollbar-thin", className)}>
      {tabs.map((t) => (
        <Tabs.Trigger
          key={t.value}
          value={t.value}
          className="relative -mb-px h-10 px-3 text-[13px] font-medium text-muted whitespace-nowrap border-b-2 border-transparent hover:text-ink data-[state=active]:text-ink data-[state=active]:border-ocean-800"
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded-full bg-canvas px-1.5 text-[11px] tabular text-muted">{t.count}</span>}
        </Tabs.Trigger>
      ))}
    </Tabs.List>
  );
}
export const TabsContent = Tabs.Content;

export function Switch({ checked, onCheckedChange, label, description, id }: { checked: boolean; onCheckedChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; id: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div className="text-sm font-medium text-ink">{label}</div>
        {description && <div className="text-xs text-muted mt-0.5">{description}</div>}
      </label>
      <Sw.Root id={id} checked={checked} onCheckedChange={onCheckedChange} className="relative h-6 w-10 shrink-0 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-ocean-800">
        <Sw.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
      </Sw.Root>
    </div>
  );
}

export const Menu = DM.Root;
export const MenuTrigger = DM.Trigger;
export function MenuContent({ children, align = "end", className }: { children: ReactNode; align?: "start" | "end" | "center"; className?: string }) {
  return (
    <DM.Portal>
      <DM.Content align={align} sideOffset={6} className={cn("z-[1100] min-w-48 rounded-[12px] border border-line bg-white p-1 shadow-pop", className)}>
        {children}
      </DM.Content>
    </DM.Portal>
  );
}
export function MenuItem({ children, onSelect, danger }: { children: ReactNode; onSelect?: () => void; danger?: boolean }) {
  return (
    <DM.Item onSelect={onSelect} className={cn("flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] outline-none cursor-pointer data-[highlighted]:bg-canvas", danger && "text-critical")}>
      {children}
    </DM.Item>
  );
}
export const MenuSeparator = () => <DM.Separator className="my-1 h-px bg-line" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => <DM.Label className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{children}</DM.Label>;
