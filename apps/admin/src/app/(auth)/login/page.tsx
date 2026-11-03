import Image from "next/image";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams;
  return (
    <main className="min-h-screen grid lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden lg:flex flex-col justify-between p-12 bg-ink-900 text-neutral-100 overflow-hidden">
        <div className="absolute inset-0 opacity-70" style={{ background: "var(--grad-spotlight, radial-gradient(120% 120% at 50% 0%, rgba(84,102,255,0.35) 0%, rgba(11,11,13,0) 60%))" }} />
        <div className="relative flex items-center gap-3">
          <Image src="/brand/wii-logo-white.png" alt="Wii Event" width={120} height={36} priority className="h-9 w-auto" />
          <span className="eyebrow text-neutral-400">Operations platform</span>
        </div>
        <div className="relative max-w-xl">
          <p className="eyebrow mb-4 text-voltage-400">— The Event Specialists</p>
          <h1 className="display text-5xl leading-[0.98] text-white">
            One backend.<br />Rental &amp; production.<br /><span className="text-voltage-500">In control.</span>
          </h1>
          <p className="mt-6 text-neutral-400 text-base max-w-md">
            Inventory, bookings, proposals, crews, logistics and finance for Wii Event — shared by both divisions.
          </p>
          <p className="mt-10 font-mono text-[11px] tracking-[0.18em] uppercase text-neutral-500">
            Rent <span className="text-voltage-500">◆</span> Design <span className="text-voltage-500">◆</span> Preview <span className="text-voltage-500">◆</span> Produce
          </p>
        </div>
        <p className="relative font-mono text-[11px] tracking-[0.1em] text-neutral-500">© {new Date().getFullYear()} WII EVENT · TUNIS</p>
      </section>
      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-8 flex items-center gap-3">
            <Image src="/brand/logo.jpg" alt="Wii Event" width={40} height={40} className="h-10 w-10 rounded-[10px]" />
            <span className="eyebrow">Operations platform</span>
          </div>
          <h2 className="text-2xl font-bold text-strong">Sign in</h2>
          <p className="mt-1 text-sm text-muted">Use your Wii Event staff account.</p>
          <div className="mt-8">
            <LoginForm next={params.next} initialError={params.error} />
          </div>
        </div>
      </section>
    </main>
  );
}
