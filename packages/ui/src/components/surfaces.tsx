import { cn } from "../cn";

export function Panel({ className, children, as: Tag = "section" }: { className?: string; children: React.ReactNode; as?: "section" | "div" | "article" }) {
  return <Tag className={cn("bg-card border border-line rounded-[20px] shadow-[var(--shadow-xs)]", className)}>{children}</Tag>;
}

export function PanelHeader({ title, description, actions, eyebrow, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
        <h2 className="text-[15px] font-bold text-strong leading-snug">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function PanelBody({ className, children, flush }: { className?: string; children: React.ReactNode; flush?: boolean }) {
  return <div className={cn(flush ? "" : "px-5 pb-5", className)}>{children}</div>;
}

export interface Crumb { label: string; href?: string }

export function PageHeader({ title, description, eyebrow, actions, crumbs, meta }: { title: React.ReactNode; description?: React.ReactNode; eyebrow?: React.ReactNode; actions?: React.ReactNode; crumbs?: Crumb[]; meta?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {crumbs?.length ? (
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {c.href ? <a href={c.href} className="hover:text-strong">{c.label}</a> : <span>{c.label}</span>}
                {i < crumbs.length - 1 ? <span aria-hidden>/</span> : null}
              </span>
            ))}
          </nav>
        ) : null}
        {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
        <h1 className="font-display text-[26px] font-extrabold uppercase tracking-[-0.02em] leading-none text-strong">{title}</h1>
        {description ? <p className="mt-2 text-sm text-muted max-w-2xl">{description}</p> : null}
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-[20px] border border-dashed border-line px-6 py-14 text-center", className)}>
      {icon ? <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-sunken text-neutral-500">{icon}</div> : null}
      <p className="text-[15px] font-bold text-strong">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint, trend, className }: { label: React.ReactNode; value: React.ReactNode; hint?: React.ReactNode; trend?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("bg-card border border-line rounded-[20px] px-5 py-4", className)}>
      <p className="eyebrow">{label}</p>
      <p className="num mt-2 text-[26px] font-extrabold leading-none tracking-[-0.02em] text-strong">{value}</p>
      {(hint || trend) ? <p className="mt-2 flex items-center gap-2 text-xs text-muted">{trend}{hint}</p> : null}
    </div>
  );
}

export function DescriptionList({ items, className, columns = 2 }: { items: { label: React.ReactNode; value: React.ReactNode }[]; className?: string; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3", columns === 1 ? "grid-cols-1" : columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3", className)}>
      {items.map((it, i) => (
        <div key={i} className="min-w-0">
          <dt className="eyebrow">{it.label}</dt>
          <dd className="mt-0.5 text-sm text-strong break-words">{it.value ?? <span className="text-neutral-400">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[10px] bg-neutral-150", className)} aria-hidden />;
}
