"use client";

/* ══════════════════════════════════════════════════════════════
   eKagajSetu app wrapper — mounts the React Query provider around
   the preserved Arena frontend so screens can hydrate from the
   /api/v1 worker. No visual changes; purely infrastructure.
   ══════════════════════════════════════════════════════════════ */
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "@/arena/App";

export default function KagazApp() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  );
}
