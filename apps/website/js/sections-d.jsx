/* ============================================================
   Wii Event Wireframe — Sections D
   Featured Setups (08) · Trust (09)
   Final CTA (11) · Footer
   ============================================================ */

/* ---------------- 08 · FEATURED SETUPS ---------------- */
function FeaturedSetups() {
  useLucide();
  const feats = [
    { t: "Festival Stage Setup", tag: "Production", img: "assets/event-festival-stage.webp", span: "big", pos: "center" },
    { t: "Corporate Launch", tag: "Corporate", img: "assets/event-corporate.webp", pos: "left" },
    { t: "Private Luxury Party", tag: "Private", img: "assets/event-private.webp", pos: "right" },
    { t: "Wedding Setup", tag: "Wedding", img: "assets/event-private.webp", pos: "left" },
    { t: "Outdoor Branded Experience", tag: "Activation", img: "assets/event-festival-aerial.webp", span: "wide", pos: "center" },
  ];
  return (
    <section id="featured" className="wf-section wf-light-alt">
      <div className="wf-wrap">
        <Reveal style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap", marginBottom: 36 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 620 }}>
            <SectionIndex n="08" label="Featured Setups" />
            <h2 className="wf-title" style={{ fontSize: "var(--fs-h1)" }}>Built by Wii Event.</h2>
            <p className="wf-sub">From festival mainstages to private luxury setups — a look at real productions delivered end to end.</p>
          </div>
          <a href="#cta"><Button variant="secondary" iconRight={<Icon name="arrow-right" size={16} />}>View all setups</Button></a>
        </Reveal>

        <div className="wf-featured-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gridAutoRows: 240, gap: 18 }}>
          {feats.map((f, i) => (
            <Reveal key={f.t} delay={i * 70}
              style={{ gridColumn: f.span === "big" ? "span 2" : f.span === "wide" ? "span 2" : "span 1", gridRow: f.span === "big" ? "span 2" : "span 1" }}
              className={`wf-feat ${f.span || ""}`}>
              <a href="#cta" style={{ display: "block", height: "100%" }}>
                <CinematicMedia height="100%" image={f.img} alt={f.t} pos={f.pos || "center"} radius="var(--radius-xl)" fade="strong" reel reelLabel="Event film">
                  <span style={{ position: "absolute", left: 18, top: 18 }}><Badge tone="neutral" appearance="solid" style={{ background: "rgba(11,11,13,0.6)", color: "#fff", backdropFilter: "blur(6px)" }}>{f.tag}</Badge></span>
                  <span style={{ position: "absolute", left: 18, right: 18, bottom: 16, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 10 }}>
                    <span style={{ fontFamily: "var(--font-display)", fontWeight: 900, fontSize: f.span === "big" ? 30 : 19, textTransform: "uppercase", letterSpacing: "-0.02em", color: "#fff", lineHeight: 0.98 }}>{f.t}</span>
                    <span style={{ width: 36, height: 36, borderRadius: 999, background: "rgba(255,255,255,0.16)", backdropFilter: "blur(6px)", display: "grid", placeItems: "center", color: "#fff", flex: "none" }}><Icon name="arrow-up-right" size={17} /></span>
                  </span>
                </CinematicMedia>
              </a>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- 09 · TRUST / WHY WII EVENT ---------------- */
function Trust() {
  useLucide();
  const reasons = [
    { icon: "badge-check", t: "Checked equipment", d: "Maintained and tested by our team before every event." },
    { icon: "wrench", t: "Installation support", d: "We deliver, build, and run it on-site." },
    { icon: "layout-grid", t: "Wide equipment catalog", d: "Lighting, LED, stages, sound, tents, décor." },
    { icon: "drama", t: "Production expertise", d: "From private dinners to full festivals." },
    { icon: "monitor-smartphone", t: "Digital planning", d: "Plan, compare, and book in one place." },
    { icon: "receipt-text", t: "Clear quotes", d: "Itemized prices in TND, no surprises." },
    { icon: "route", t: "End-to-end coordination", d: "One team from concept to teardown." },
    { icon: "shield-check", t: "Reliable logistics", d: "On-time delivery, every event." },
  ];
  return (
    <section id="trust" className="wf-section wf-dark">
      <ArtBg variant="shapes" style={{ opacity: 0.5 }} />
      <div className="wf-wrap">
        <Reveal style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 44, maxWidth: 700 }}>
          <SectionIndex n="09" label="Why Wii Event" />
          <h2 className="wf-title">One platform.<br /><span className="wf-kicker">Total trust.</span></h2>
          <Diamonds items={["Verified", "Insured", "On-time", "End-to-end"]} style={{ color: "rgba(255,255,255,0.7)" }} />
        </Reveal>
        <div className="wf-grid wf-cols-4">
          {reasons.map((r, i) => (
            <Reveal key={r.t} delay={i * 55}>
              <div className="wf-card-dark" style={{ padding: 22, height: "100%", display: "flex", flexDirection: "column", gap: 12 }}>
                <span style={{ width: 46, height: 46, borderRadius: 12, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", display: "grid", placeItems: "center", color: "var(--wf-accent)" }}><Icon name={r.icon} size={21} /></span>
                <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, textTransform: "uppercase", letterSpacing: "-0.01em", color: "#fff" }}>{r.t}</h3>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: "rgba(255,255,255,0.62)" }}>{r.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- 11 · FINAL CTA ---------------- */
function FinalCTA() {
  useLucide();
  return (
    <section id="cta" className="wf-dark" style={{ position: "relative", padding: "clamp(64px,8vw,112px) clamp(20px,5vw,80px)", overflow: "hidden", textAlign: "center" }}>
      <div className="hero-media" style={{ zIndex: 0 }}><img className="kb" src="assets/event-festival-aerial.webp" alt="Festival aerial" /></div>
      <div className="hero-grade g-spot" />
      <div className="hero-grade g-tint" />
      <div className="hero-grade g-base" style={{ background: "radial-gradient(120% 120% at 50% 50%, rgba(11,11,13,0.5) 0%, rgba(11,11,13,0.86) 70%)" }} />
      <ArtBg variant="beams" beams={4} style={{ zIndex: 1, opacity: 0.55 }} />
      <Spotlight />
      <div className="wf-grain" style={{ zIndex: 2 }} />
      <div className="wf-wrap" style={{ position: "relative", zIndex: 3, display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
        <span className="wf-eyebrow" style={{ color: "var(--wf-accent)" }}>— Let's build it</span>
        <h2 className="wf-title" style={{ color: "#fff", fontSize: "clamp(2.1rem,4.2vw,3.6rem)" }}>Ready to build<br />your next event?</h2>
        <p className="wf-sub" style={{ color: "rgba(255,255,255,0.8)", textAlign: "center", maxWidth: "52ch" }}>Choose your setup, tell us about your venue, and let the right team handle the rest.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, justifyContent: "center", marginTop: 6 }}>
          <a href="#cta" data-open-brief className="wf-btn wf-btn--accent">Plan Your Event <Icon name="arrow-right" size={18} /></a>
          <a href="#marketplace" className="wf-btn wf-btn--ghost-light">Explore Equipment</a>
        </div>
      </div>
    </section>
  );
}

/* ---------------- FOOTER ---------------- */
const CONTACT = {
  address: "Montplaisir, Tunis, Tunisia",
  phone: "+216 28 663 001",
  phoneHref: "tel:+21628663001",
  instagram: "https://www.instagram.com/wiievent/",
};

/* Instagram glyph (the icon set has no brand logos). */
function InstagramIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function Footer() {
  useLucide();
  const cols = [
    ["Services", [["Equipment rental", "#marketplace"], ["Event services", "#services"], ["How it works", "#how"], ["Plan your event", "#cta"]]],
    ["Company", [["Why Wii Event", "#trust"], ["Featured setups", "#featured"], ["WII GROUP", "https://wiigroup.co"]]],
  ];
  const link = { fontSize: 14, color: "rgba(255,255,255,0.78)", transition: "color var(--dur-fast)" };
  const hover = { onMouseEnter: (e) => (e.currentTarget.style.color = "#fff"), onMouseLeave: (e) => (e.currentTarget.style.color = "rgba(255,255,255,0.78)") };
  return (
    <footer id="contact" className="wf-dark-700" style={{ borderTop: "1px solid rgba(255,255,255,0.08)", padding: "64px clamp(20px,5vw,80px) 36px" }}>
      <div className="wf-wrap">
        <div className="wf-footer-grid" style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 1.2fr", gap: 40, paddingBottom: 40, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 320 }}>
            <img src="assets/wii-logo-white.png" alt="Wii Event" style={{ height: 34, width: "auto", objectFit: "contain", objectPosition: "left" }} />
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "rgba(255,255,255,0.6)" }}>
              Event equipment rental and production in Tunisia. Part of <a href="https://wiigroup.co" target="_blank" rel="noopener" style={{ color: "#fff", textDecoration: "underline", textUnderlineOffset: 3 }}>WII GROUP</a>.
            </p>
            <Diamonds items={["Rent", "Design", "Preview", "Produce"]} style={{ color: "rgba(255,255,255,0.5)" }} />
          </div>
          {cols.map(([h, links]) => (
            <div key={h} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <span className="wf-eyebrow" style={{ color: "rgba(255,255,255,0.45)" }}>{h}</span>
              {links.map(([l, href]) => (
                <a key={l} href={href} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})} style={link} {...hover}>{l}</a>
              ))}
            </div>
          ))}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <span className="wf-eyebrow" style={{ color: "rgba(255,255,255,0.45)" }}>Contact</span>
            <span style={{ ...link, display: "flex", gap: 8, alignItems: "flex-start" }}><Icon name="map-pin" size={16} style={{ marginTop: 2, flexShrink: 0 }} />{CONTACT.address}</span>
            <a href={CONTACT.phoneHref} style={{ ...link, display: "flex", gap: 8, alignItems: "center" }} {...hover}><Icon name="phone" size={16} />{CONTACT.phone}</a>
            <a href={CONTACT.instagram} target="_blank" rel="noopener" style={{ ...link, display: "flex", gap: 8, alignItems: "center" }} {...hover}><InstagramIcon size={16} />@wiievent</a>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", paddingTop: 24 }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.06em", color: "rgba(255,255,255,0.4)" }}>© {new Date().getFullYear()} WII EVENT · A WII GROUP COMPANY</span>
          <a href={CONTACT.instagram} target="_blank" rel="noopener" aria-label="Wii Event on Instagram" style={{ height: 36, padding: "0 14px", borderRadius: 999, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", display: "flex", alignItems: "center", gap: 8, color: "rgba(255,255,255,0.8)", fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.08em" }}>
            <InstagramIcon size={15} /> INSTAGRAM
          </a>
        </div>
      </div>
    </footer>
  );
}

Object.assign(window, { FeaturedSetups, Trust, FinalCTA, Footer });
