import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { Toaster } from "sonner";
import "./styles.css";
import "./i18n";
import App from "./App";
import { StoreProvider } from "./data/store";
import { SessionProvider } from "./lib/session";
import { ConversationProvider } from "./components/assistant/ConversationContext";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <StoreProvider>
        <SessionProvider>
          <ConversationProvider>
            <TooltipProvider>
              <App />
              <Toaster position="top-right" richColors closeButton toastOptions={{ style: { fontFamily: "var(--font-sans)" } }} />
            </TooltipProvider>
          </ConversationProvider>
        </SessionProvider>
      </StoreProvider>
    </QueryClientProvider>
  </StrictMode>,
);
