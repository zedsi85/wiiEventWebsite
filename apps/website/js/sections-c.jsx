/* ============================================================
   Wii Event Wireframe — Sections C
   How It Works (07)
   ============================================================ */

/* ---------------- 07 · HOW IT WORKS ---------------- */
function HowItWorks() {
  useLucide();
  const steps = [
    { icon: "calendar-check", t: "Choose your event type", d: "Tell us what you're planning." },
    { icon: "list-checks", t: "Select equipment or a package", d: "Rent only, rent + install, or full production." },
    { icon: "map-pin", t: "Share your venue", d: "Photos or a site visit — our team plans the layout." },
    { icon: "receipt-text", t: "Receive a quote", d: "Transparent, itemized, fast." },
    { icon: "party-popper", t: "Confirm — we handle setup", d: "Delivery, install, run, and teardown." },
  ];
  return (
    <section id="how" className="wf-section wf-light">
      <div className="wf-wrap">
        <Reveal style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 48, maxWidth: 680 }}>
          <SectionIndex n="07" label="How It Works" />
          <h2 className="wf-title" style={{ fontSize: "var(--fs-h1)" }}>Five steps,<br />vision to reality.</h2>
        </Reveal>
        <div style={{ position: "relative" }}>
          <div style={{ position: "absolute", top: 28, left: "8%", right: "8%", height: 2, background: "repeating-linear-gradient(90deg, var(--border-subtle) 0 8px, transparent 8px 16px)", zIndex: 0 }} className="wf-how-line" />
          <div className="wf-grid" style={{ gridTemplateColumns: "repeat(5, 1fr)", position: "relative", zIndex: 1 }}>
            {steps.map((s, i) => (
              <Reveal key={s.t} delay={i * 90} style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start" }}>
                <span style={{ width: 56, height: 56, borderRadius: 16, background: "var(--ink-900)", color: "#fff", display: "grid", placeItems: "center", position: "relative" }}>
                  <Icon name={s.icon} size={24} />
                  <span style={{ position: "absolute", top: -8, right: -8, width: 24, height: 24, borderRadius: 999, background: "var(--wf-accent)", color: "#fff", display: "grid", placeItems: "center", fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 12 }}>{i + 1}</span>
                </span>
                <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, lineHeight: 1.12, textTransform: "uppercase", letterSpacing: "-0.01em", color: "var(--text-strong)" }}>{s.t}</h3>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: "var(--text-muted)" }}>{s.d}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

Object.assign(window, { HowItWorks });
