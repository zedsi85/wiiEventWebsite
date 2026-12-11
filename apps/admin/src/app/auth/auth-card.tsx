import Image from "next/image";
import type { ReactNode } from "react";

/** Centered card used by the link-confirmation and forgot-password pages. */
export function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <Image src="/brand/logo.jpg" alt="Wii Event" width={40} height={40} className="h-10 w-10 rounded-[10px]" />
          <span className="eyebrow">Operations platform</span>
        </div>
        <h1 className="text-2xl font-bold text-strong">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
