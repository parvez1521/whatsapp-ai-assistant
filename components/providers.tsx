"use client";

import { Toaster } from "sonner";
import { SessionProvider } from "next-auth/react";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      {children}
      <Toaster
        position="top-right"
        richColors
        toastOptions={{
          classNames: {
            toast: "border border-border bg-card text-card-foreground shadow-lg",
          },
        }}
      />
    </SessionProvider>
  );
}
