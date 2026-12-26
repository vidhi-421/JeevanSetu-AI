import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, ShieldCheck, Siren, Truck } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/layout/Brand";
import { Button, Card, ErrorState, Field, Input } from "@/components/ui";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api";
import { homeFor } from "@/components/layout/nav";
import type { Role } from "@/data/types";

function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-[calc(100dvh-64px)] place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Brand light={false} /></div>
        <Card className="p-6">
          <h1 className="font-heading text-xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </Card>
      </div>
    </div>
  );
}

function PasswordInput({ id, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { id: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} className="pr-10" {...props} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
    </div>
  );
}

const signInSchema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Password is required") });

export function SignIn() {
  const { signIn, demoSignIn, backendStatus } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState<Role | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof signInSchema>>({ resolver: zodResolver(signInSchema) });
  const go = (role: Role) => navigate(params.get("next") ?? homeFor(role));

  return (
    <AuthShell title="Sign in" subtitle="Access the command center, citizen portal or rescue team portal.">
      {error && <div className="mb-3"><ErrorState message={error} /></div>}
      <form className="space-y-3" noValidate onSubmit={handleSubmit(async (v) => {
        setError(null);
        try { const s = await signIn(v.email, v.password); toast.success(`Welcome, ${s.name}`); go(s.role); }
        catch (e) { setError(e instanceof ApiError && e.status === 0 ? "Backend unreachable. Use a demonstration role below." : (e as Error).message); }
      })}>
        <Field label="Email" htmlFor="si-e" error={errors.email?.message}><Input id="si-e" type="email" autoComplete="email" {...register("email")} aria-invalid={!!errors.email} /></Field>
        <Field label="Password" htmlFor="si-p" error={errors.password?.message}><PasswordInput id="si-p" autoComplete="current-password" {...register("password")} aria-invalid={!!errors.password} /></Field>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-xs text-ocean-700 hover:underline">Forgot password?</Link></div>
        <Button type="submit" className="w-full" loading={isSubmitting}>Sign in</Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />Demonstration roles<span className="h-px flex-1 bg-line" /></div>
      <div className="grid gap-2">
        {([["ADMIN", ShieldCheck, "Administrator — Rescue Command Center"], ["CITIZEN", Siren, "Citizen — Emergency Portal"], ["RESCUE_TEAM", Truck, "Rescue Team — Field Portal"]] as const).map(([role, Icon, label]) => (
          <Button key={role} variant="secondary" className="justify-start" loading={demoBusy === role} onClick={async () => { setDemoBusy(role); const s = await demoSignIn(role); setDemoBusy(null); toast(s.backend ? "Signed in with a seeded demo account" : "Backend unavailable — local demo session (no server authority)"); go(role); }}>
            <Icon className="size-4" />{label}
          </Button>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">Backend: {backendStatus}. Demo accounts are fictional and only exist in development.</p>
      <p className="mt-4 text-center text-sm">New here? <Link to="/sign-up" className="text-ocean-700 hover:underline">Create a citizen account</Link></p>
    </AuthShell>
  );
}

const signUpSchema = z.object({
  full_name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().max(32).optional(),
  password: z.string().min(8, "At least 8 characters").regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number"),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export function SignUp() {
  const { signUp } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof signUpSchema>>({ resolver: zodResolver(signUpSchema) });
  return (
    <AuthShell title="Create a citizen account" subtitle="Rescue team and administrator accounts are provisioned by administrators.">
      {error && <div className="mb-3"><ErrorState message={error} /></div>}
      <form className="space-y-3" noValidate onSubmit={handleSubmit(async (v) => {
        setError(null);
        try { await signUp({ full_name: v.full_name, email: v.email, password: v.password, phone: v.phone || undefined, preferred_language: "en" }); toast.success("Account created"); navigate("/citizen?onboarding=1"); }
        catch (e) { setError(e instanceof ApiError && e.status === 0 ? "Backend unreachable — sign-up requires the server." : (e as Error).message); }
      })}>
        <Field label="Full name" htmlFor="su-n" error={errors.full_name?.message}><Input id="su-n" autoComplete="name" {...register("full_name")} /></Field>
        <Field label="Email" htmlFor="su-e" error={errors.email?.message}><Input id="su-e" type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Phone (optional)" htmlFor="su-p"><Input id="su-p" type="tel" autoComplete="tel" {...register("phone")} /></Field>
        <Field label="Password" htmlFor="su-pw" error={errors.password?.message} hint="8+ characters with a letter and a number"><PasswordInput id="su-pw" autoComplete="new-password" {...register("password")} /></Field>
        <Field label="Confirm password" htmlFor="su-c" error={errors.confirm?.message}><PasswordInput id="su-c" autoComplete="new-password" {...register("confirm")} /></Field>
        <Button type="submit" className="w-full" loading={isSubmitting}>Create account</Button>
      </form>
      <p className="mt-4 text-center text-sm">Already registered? <Link to="/sign-in" className="text-ocean-700 hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  return (
    <AuthShell title="Forgot password" subtitle="We'll send a reset link if an account exists.">
      {sent ? (
        <div className="space-y-3 text-sm">
          <p>If an account exists for <strong>{email}</strong>, a reset link would be emailed.</p>
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">Integration pending: no email provider is configured, so no email was sent. The reset endpoint contract is documented in the README.</p>
          <Link to="/reset-password" className="text-ocean-700 hover:underline">Preview the reset password screen →</Link>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (/\S+@\S+\.\S+/.test(email)) setSent(true); }}>
          <Field label="Email" htmlFor="fp-e"><Input id="fp-e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" className="w-full" disabled={!/\S+@\S+\.\S+/.test(email)}>Send reset link</Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm"><Link to="/sign-in" className="text-ocean-700 hover:underline">Back to sign in</Link></p>
    </AuthShell>
  );
}

const resetSchema = z.object({ password: z.string().min(8, "At least 8 characters"), confirm: z.string() }).refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });
export function ResetPassword() {
  const [done, setDone] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });
  return (
    <AuthShell title="Reset password">
      {done ? <p className="text-sm">Validated. <span className="text-muted">Integration pending — a signed reset token from the email link is required for the backend to apply the change.</span></p> : (
        <form className="space-y-3" noValidate onSubmit={handleSubmit(() => setDone(true))}>
          <Field label="New password" htmlFor="rp-p" error={errors.password?.message}><PasswordInput id="rp-p" autoComplete="new-password" {...register("password")} /></Field>
          <Field label="Confirm password" htmlFor="rp-c" error={errors.confirm?.message}><PasswordInput id="rp-c" autoComplete="new-password" {...register("confirm")} /></Field>
          <Button type="submit" className="w-full">Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}
