import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Phone, Siren } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { homeFor } from "@/components/layout/nav";
import { PublicLayout } from "@/pages/public/PublicLayout";
import { Button, Card, Skeleton } from "@/components/ui";
import { useSession } from "@/lib/session";
import type { Role } from "@/data/types";

const Overview = lazy(() => import("@/pages/admin/Overview"));
const LiveMap = lazy(() => import("@/pages/admin/LiveMap"));
const Incidents = lazy(() => import("@/pages/admin/Incidents"));
const Teams = lazy(() => import("@/pages/admin/Teams"));
const Resources = lazy(() => import("@/pages/admin/Resources"));
const CallingAgent = lazy(() => import("@/pages/admin/CallingAgent"));
const Fusion = lazy(() => import("@/pages/admin/Fusion"));
const ImageAnalysis = lazy(() => import("@/pages/admin/ImageAnalysis"));
const Analytics = lazy(() => import("@/pages/admin/Analytics"));
const ResponsibleAI = lazy(() => import("@/pages/admin/ResponsibleAI"));
const Settings = lazy(() => import("@/pages/admin/Settings"));
const Assistant = lazy(() => import("@/pages/admin/Assistant"));
const Voice = lazy(() => import("@/pages/admin/Voice"));
const Report = lazy(() => import("@/pages/citizen/Report"));
const C = {
  Dashboard: lazy(() => import("@/pages/citizen/CitizenPages").then((m) => ({ default: m.CitizenDashboard }))),
  MyReports: lazy(() => import("@/pages/citizen/CitizenPages").then((m) => ({ default: m.MyReports }))),
  ReportDetail: lazy(() => import("@/pages/citizen/CitizenPages").then((m) => ({ default: m.ReportDetail }))),
  Shelters: lazy(() => import("@/pages/citizen/CitizenPages").then((m) => ({ default: m.Shelters }))),
  Safety: lazy(() => import("@/pages/citizen/CitizenPages").then((m) => ({ default: m.SafetyGuidelines }))),
  Drafts: lazy(() => import("@/pages/citizen/CitizenPages").then((m) => ({ default: m.Drafts }))),
};
const R = {
  Dashboard: lazy(() => import("@/pages/rescue/RescuePages").then((m) => ({ default: m.RescueDashboard }))),
  Missions: lazy(() => import("@/pages/rescue/RescuePages").then((m) => ({ default: m.Missions }))),
  MissionDetail: lazy(() => import("@/pages/rescue/RescuePages").then((m) => ({ default: m.MissionDetail }))),
  Map: lazy(() => import("@/pages/rescue/RescuePages").then((m) => ({ default: m.RescueMap }))),
  Requests: lazy(() => import("@/pages/rescue/RescuePages").then((m) => ({ default: m.Requests }))),
  History: lazy(() => import("@/pages/rescue/RescuePages").then((m) => ({ default: m.History }))),
};
const P = {
  Home: lazy(() => import("@/pages/public/PublicPages").then((m) => ({ default: m.Home }))),
  About: lazy(() => import("@/pages/public/PublicPages").then((m) => ({ default: m.About }))),
  How: lazy(() => import("@/pages/public/PublicPages").then((m) => ({ default: m.HowItWorks }))),
  Features: lazy(() => import("@/pages/public/PublicPages").then((m) => ({ default: m.Features }))),
  Safety: lazy(() => import("@/pages/public/PublicPages").then((m) => ({ default: m.PublicSafety }))),
  Contact: lazy(() => import("@/pages/public/PublicPages").then((m) => ({ default: m.Contact }))),
  SignIn: lazy(() => import("@/pages/public/Auth").then((m) => ({ default: m.SignIn }))),
  SignUp: lazy(() => import("@/pages/public/Auth").then((m) => ({ default: m.SignUp }))),
  Forgot: lazy(() => import("@/pages/public/Auth").then((m) => ({ default: m.ForgotPassword }))),
  Reset: lazy(() => import("@/pages/public/Auth").then((m) => ({ default: m.ResetPassword }))),
};

function PageFallback() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-1" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-72" />
      <div className="grid gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-28" />)}</div>
      <Skeleton className="h-80" />
    </div>
  );
}

/** Client-side route guard for UX only — the backend enforces authorization on every API call. */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { session } = useSession();
  const loc = useLocation();
  if (!session) return <Navigate to={`/sign-in?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (session.role !== role) return <Navigate to={homeFor(session.role)} replace />;
  return <>{children}</>;
}

function QuickReport() {
  const { session, demoSignIn } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    if (session?.role === "CITIZEN") navigate("/citizen/report", { replace: true });
  }, [session, navigate]);
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <Card className="p-6 text-center">
        <Siren className="mx-auto size-10 text-critical" />
        <h1 className="mt-3 font-heading text-xl font-semibold">Report a flood emergency</h1>
        <p className="mt-2 text-sm text-muted">If anyone is in immediate danger, call 112 first.</p>
        <a href="tel:112" className="mt-4 flex h-14 items-center justify-center gap-2 rounded-[12px] bg-critical font-heading text-lg font-semibold text-white"><Phone className="size-5" />Call 112</a>
        <div className="mt-3 grid gap-2">
          <Button size="lg" variant="secondary" onClick={async () => { await demoSignIn("CITIZEN"); navigate("/citizen/report"); }}>Continue to report form (demo citizen)</Button>
          <Button size="lg" variant="ghost" onClick={() => navigate("/sign-in?next=/citizen/report")}>Sign in with my account</Button>
        </div>
      </Card>
    </div>
  );
}

export default function App() {
  const S = (el: ReactNode) => <Suspense fallback={<PageFallback />}>{el}</Suspense>;
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={S(<P.Home />)} />
          <Route path="about" element={S(<P.About />)} />
          <Route path="how-it-works" element={S(<P.How />)} />
          <Route path="features" element={S(<P.Features />)} />
          <Route path="safety" element={S(<P.Safety />)} />
          <Route path="contact" element={S(<P.Contact />)} />
          <Route path="sign-in" element={S(<P.SignIn />)} />
          <Route path="sign-up" element={S(<P.SignUp />)} />
          <Route path="forgot-password" element={S(<P.Forgot />)} />
          <Route path="reset-password" element={S(<P.Reset />)} />
          <Route path="report" element={<QuickReport />} />
        </Route>
        <Route path="admin" element={<RequireRole role="ADMIN"><AppShell /></RequireRole>}>
          <Route index element={S(<Overview />)} />
          <Route path="map" element={S(<LiveMap />)} />
          <Route path="incidents" element={S(<Incidents />)} />
          <Route path="teams" element={S(<Teams />)} />
          <Route path="resources" element={S(<Resources />)} />
          <Route path="calling-agent" element={S(<CallingAgent />)} />
          <Route path="fusion" element={S(<Fusion />)} />
          <Route path="image-analysis" element={S(<ImageAnalysis />)} />
          <Route path="analytics" element={S(<Analytics />)} />
          <Route path="responsible-ai" element={S(<ResponsibleAI />)} />
          <Route path="settings" element={S(<Settings />)} />
          <Route path="assistant" element={S(<Assistant />)} />
          <Route path="voice" element={S(<Voice />)} />
        </Route>
        <Route path="citizen" element={<RequireRole role="CITIZEN"><AppShell /></RequireRole>}>
          <Route index element={S(<C.Dashboard />)} />
          <Route path="report" element={S(<Report />)} />
          <Route path="reports" element={S(<C.MyReports />)} />
          <Route path="reports/:id" element={S(<C.ReportDetail />)} />
          <Route path="shelters" element={S(<C.Shelters />)} />
          <Route path="safety" element={S(<C.Safety />)} />
          <Route path="drafts" element={S(<C.Drafts />)} />
          <Route path="assistant" element={S(<Assistant />)} />
          <Route path="voice" element={S(<Voice />)} />
          <Route path="profile" element={S(<Settings />)} />
        </Route>
        <Route path="rescue" element={<RequireRole role="RESCUE_TEAM"><AppShell /></RequireRole>}>
          <Route index element={S(<R.Dashboard />)} />
          <Route path="missions" element={S(<R.Missions />)} />
          <Route path="missions/:id" element={S(<R.MissionDetail />)} />
          <Route path="map" element={S(<R.Map />)} />
          <Route path="requests" element={S(<R.Requests />)} />
          <Route path="history" element={S(<R.History />)} />
          <Route path="assistant" element={S(<Assistant />)} />
          <Route path="voice" element={S(<Voice />)} />
          <Route path="profile" element={S(<Settings />)} />
        </Route>
        <Route path="*" element={<PublicLayout />}>
          <Route path="*" element={<div className="mx-auto max-w-md py-24 text-center"><h1 className="font-heading text-2xl font-semibold">Page not found</h1><a href="/" className="mt-4 inline-block text-ocean-700 underline">Go home</a></div>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
