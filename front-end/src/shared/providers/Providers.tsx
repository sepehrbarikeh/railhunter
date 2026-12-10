"use client";
import { SWRConfig } from "swr";
import { Toaster } from "sonner";
import { ConfirmProvider } from "@/shared/ui/ConfirmDialog";

/** Global client providers: SWR defaults, toast host, promise-based confirm dialog. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={{ revalidateOnFocus: true, revalidateOnReconnect: true, dedupingInterval: 2000, errorRetryCount: 3, shouldRetryOnError: true }}>
      <ConfirmProvider>
        {children}
        <Toaster dir="rtl" theme="dark" position="top-center" closeButton toastOptions={{ style: { fontFamily: "var(--font-sans)", borderRadius: 16 } }} />
      </ConfirmProvider>
    </SWRConfig>
  );
}
