/* ============================================================
   Wii Event — Live booking (Babel, zero-build)
   LiveMarketplace (03) fed by GET /api/v1/public/catalog, with the
   static Marketplace as fallback · EquipmentModal · BookingDrawer
   (cart persisted in localStorage, availability + live quote,
   BOOKING / QUOTATION request form).
   Exposes on window: LiveMarketplace, BookingRoot, WiiBooking, WiiUI.
   ============================================================ */
(function () {
  const { useState, useEffect, useRef, useCallback } = React;
  const DS = window.WiiEventDesignSystem_37bcec;
  const { Button, Badge, Input, EquipmentCard, CategoryCard } = DS;
  const api = window.WiiApi;

  /* ---------------- shared UI primitives (also used by brief.jsx) ---------------- */

  /** Lucide glyph React never has to reconcile (lucide swaps the <i> for an <svg>). */
  function Glyph({ name, size = 18, style }) {
    useEffect(() => { window.lucide && window.lucide.createIcons(); });
    const css = `width:${size}px;height:${size}px`;
    return <span className="wb-glyph" style={style} dangerouslySetInnerHTML={{ __html: `<i data-lucide="${name}" style="${css}"></i>` }} />;
  }

  function Overlay({ kind = "modal", narrow = false, onClose, labelledBy, children, testId }) {
    const ref = useRef(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
      const onKey = (e) => { if (e.key === "Escape") closeRef.current && closeRef.current(); };
      document.addEventListener("keydown", onKey);
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const active = document.activeElement;
      ref.current && ref.current.focus();
      return () => {
        document.removeEventListener("keydown", onKey);
        document.body.style.overflow = prev;
        active && active.focus && active.focus();
      };
    }, []);
    const cls = kind === "drawer" ? "wb-drawer" : `wb-modal${narrow ? " wb-modal--narrow" : ""}`;
    return ReactDOM.createPortal(
      <React.Fragment>
        <div className="wb-backdrop" onClick={() => closeRef.current && closeRef.current()} />
        <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy} className={cls} data-testid={testId} style={{ outline: "none" }}>
          {children}
        </div>
      </React.Fragment>,
      document.body,
    );
  }

  function PanelHead({ eyebrow, title, id, onClose }) {
    return (
      <div className="wb-panel-head">
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
          {eyebrow && <span className="wb-eyebrow">{eyebrow}</span>}
          <h2 id={id} className="wb-h" style={{ fontSize: 24 }}>{title}</h2>
        </div>
        <button type="button" className="wb-close" aria-label="Close" onClick={onClose}><Glyph name="x" size={18} /></button>
      </div>
    );
  }

  function Field({ id, label, error, hint, children }) {
    return (
      <div className="wb-field">
        <label className="wb-label" htmlFor={id}>{label}</label>
        {children}
        {error ? <span className="wb-error" role="alert">{error}</span> : hint ? <span className="wb-hint">{hint}</span> : null}
      </div>
    );
  }

  function SelectField({ id, label, value, onChange, options, error, hint, placeholder }) {
    return (
      <Field id={id} label={label} error={error} hint={hint}>
        <select id={id} className="wb-control" value={value} aria-invalid={error ? "true" : undefined} onChange={(e) => onChange(e.target.value)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </Field>
    );
  }

  function TextAreaField({ id, label, value, onChange, error, hint, rows = 3, placeholder }) {
    return (
      <Field id={id} label={label} error={error} hint={hint}>
        <textarea id={id} className="wb-control" rows={rows} value={value} placeholder={placeholder} aria-invalid={error ? "true" : undefined} onChange={(e) => onChange(e.target.value)} />
      </Field>
    );
  }

  function Alert({ tone = "error", children }) {
    const icon = tone === "error" ? "circle-alert" : tone === "warn" ? "triangle-alert" : "info";
    return <div className={`wb-alert wb-alert--${tone}`} role={tone === "error" ? "alert" : "status"}><Glyph name={icon} size={16} /> <div>{children}</div></div>;
  }

  /** Hidden honeypot input: people never see it, bots fill it, the API rejects it. */
  function Honeypot({ value, onChange }) {
    return (
      <div className="wb-hp" aria-hidden="true">
        <label htmlFor="wb-website">Website</label>
        <input id="wb-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  }

  const CUSTOMER_TYPES = [
    { value: "INDIVIDUAL", label: "Individual" }, { value: "COMPANY", label: "Company" }, { value: "AGENCY", label: "Agency" },
    { value: "VENUE", label: "Venue" }, { value: "GOVERNMENT", label: "Public institution" }, { value: "OTHER", label: "Other" },
  ];

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const PHONE_RE = /^[+0-9 ()./-]{6,32}$/;

  function validateContact(c, consent) {
    const e = {};
    if (!c.name || c.name.trim().length < 2) e["contact.name"] = "Please enter your name.";
    if (!EMAIL_RE.test((c.email || "").trim())) e["contact.email"] = "Please enter a valid e-mail address.";
    if (!PHONE_RE.test((c.phone || "").trim())) e["contact.phone"] = "Please enter a valid phone number.";
    if (!consent) e.consent = "Please accept to be contacted about your request.";
    return e;
  }

  function contactPayload(c) {
    return { name: c.name.trim(), email: c.email.trim(), phone: c.phone.trim(), company: c.company.trim() || undefined, customerType: c.customerType || undefined };
  }

  function ContactFields({ value, onChange, errors, idPrefix }) {
    const set = (k) => (e) => onChange({ ...value, [k]: e && e.target ? e.target.value : e });
    return (
      <React.Fragment>
        <div className="wb-grid2">
          <Input id={`${idPrefix}-name`} label="Full name" autoComplete="name" value={value.name} onChange={set("name")} error={errors["contact.name"]} required />
          <Input id={`${idPrefix}-company`} label="Company (optional)" autoComplete="organization" value={value.company} onChange={set("company")} error={errors["contact.company"]} />
        </div>
        <div className="wb-grid2">
          <Input id={`${idPrefix}-email`} label="E-mail" type="email" autoComplete="email" value={value.email} onChange={set("email")} error={errors["contact.email"]} required />
          <Input id={`${idPrefix}-phone`} label="Phone" type="tel" autoComplete="tel" placeholder="+216 …" value={value.phone} onChange={set("phone")} error={errors["contact.phone"]} required />
        </div>
        <SelectField id={`${idPrefix}-ctype`} label="You are" value={value.customerType} onChange={set("customerType")} options={CUSTOMER_TYPES} placeholder="Select…" error={errors["contact.customerType"]} />
      </React.Fragment>
    );
  }

  const emptyContact = () => ({ name: "", email: "", phone: "", company: "", customerType: "" });

  /* ---------------- dates (Tunisia is UTC+01:00 all year) ---------------- */

  const PICKUP_TIME = "09:00";
  const RETURN_TIME = "18:00";
  function tunisToday() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  const tunisIso = (date, time) => `${date}T${time}:00+01:00`;
  function periodOf(cart) {
    if (!cart.startDate || !cart.endDate) return null;
    if (cart.endDate < cart.startDate || cart.startDate < tunisToday()) return null;
    return { startsAt: tunisIso(cart.startDate, PICKUP_TIME), endsAt: tunisIso(cart.endDate, RETURN_TIME) };
  }
  function fmtDate(d) {
    try { return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z")); } catch (e) { return d; }
  }

  /* ---------------- cart store (localStorage) ---------------- */

  const CART_KEY = "wiievent.booking.v1";
  const listeners = new Set();
  const blankCart = () => ({ items: [], startDate: "", endDate: "" });
  let cart = (function load() {
    try {
      const v = JSON.parse(window.localStorage.getItem(CART_KEY) || "null");
      if (v && Array.isArray(v.items)) return { ...blankCart(), ...v, items: v.items.filter((i) => i && i.equipmentId && i.quantity > 0) };
    } catch (e) { /* storage unavailable */ }
    return blankCart();
  })();
  function setCart(update) {
    cart = typeof update === "function" ? update(cart) : update;
    try { window.localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { /* ignore */ }
    listeners.forEach((l) => l(cart));
  }
  function useCart() {
    const [c, setC] = useState(cart);
    useEffect(() => { listeners.add(setC); setC(cart); return () => { listeners.delete(setC); }; }, []);
    return c;
  }
  function addToCart(eq, quantity) {
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    setCart((c) => {
      const existing = c.items.find((i) => i.equipmentId === eq.id);
      const items = existing
        ? c.items.map((i) => (i.equipmentId === eq.id ? { ...i, quantity: i.quantity + qty } : i))
        : [...c.items, {
            equipmentId: eq.id, slug: eq.slug, name: eq.name, category: eq.category ? eq.category.name : "",
            daily: eq.pricing ? eq.pricing.daily : null, image: imageFor(eq), unit: eq.unit, minRentalDays: eq.minRentalDays || 1, quantity: qty,
          }];
      return { ...c, items };
    });
  }
  const openBooking = () => window.dispatchEvent(new CustomEvent("wii:booking-open"));

  /* ---------------- imagery fallback (catalog without photos yet) ---------------- */

  const CATEGORY_ART = {
    "sound-systems": "assets/event-festival-stage.webp", "speakers-amplifiers": "assets/event-festival-stage.webp", lighting: "assets/event-festival-stage.webp",
    "led-screens": "assets/event-corporate.webp", video: "assets/event-corporate.webp", "stages-trusses": "assets/event-festival-aerial.webp",
    "tents-structures": "assets/event-festival-aerial.webp", furniture: "assets/event-private.webp", "tables-chairs": "assets/event-private.webp",
    decoration: "assets/event-private.webp", "cables-accessories": "assets/event-corporate.webp",
  };
  const categoryArt = (slug) => CATEGORY_ART[slug] || "assets/event-corporate.webp";
  function imageFor(eq) {
    if (eq.image && eq.image.url) return eq.image.url;
    return categoryArt(eq.category && eq.category.slug);
  }
  const perDay = (eq) => (eq.pricing ? api.formatTnd(eq.pricing.daily, { compact: true }) : "On request");

  /* ---------------- 03 · LIVE MARKETPLACE ---------------- */

  const PAGE_SIZE = 8;

  function LiveMarketplace() {
    useLucide();
    const cartState = useCart();
    const [status, setStatus] = useState("loading"); // loading | live | fallback
    const [data, setData] = useState({ items: [], categories: [], total: 0, page: 1 });
    const [busy, setBusy] = useState(false);
    const [category, setCategory] = useState("");
    const [q, setQ] = useState("");
    const [draft, setDraft] = useState("");
    const [detail, setDetail] = useState(null);
    const reqId = useRef(0);

    const load = useCallback((page, append) => {
      const id = ++reqId.current;
      setBusy(true);
      return api.catalog({ category, q, page, pageSize: PAGE_SIZE })
        .then((res) => {
          if (id !== reqId.current) return;
          setData((prev) => ({ items: append ? prev.items.concat(res.data) : res.data, categories: res.categories || prev.categories, total: res.total, page }));
          setStatus("live");
        })
        .catch(() => { if (id === reqId.current) setStatus((s) => (s === "live" ? "live" : "fallback")); })
        .then(() => { if (id === reqId.current) setBusy(false); });
    }, [category, q]);

    useEffect(() => { load(1, false); }, [load]);

    if (status === "fallback") return window.Marketplace ? <window.Marketplace /> : null;

    const cats = data.categories.filter((c) => c.count > 0);
    const cartCount = cartState.items.reduce((n, i) => n + i.quantity, 0);
    const activeCat = cats.find((c) => c.slug === category);

    return (
      <section id="marketplace" className="wf-section wf-light-alt" data-live-catalog={status === "live" ? "true" : "loading"}>
        <div className="wf-wrap">
          <Reveal style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap", marginBottom: 36 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 640 }}>
              <SectionIndex n="03" label="Equipment Marketplace" />
              <h2 className="wf-title" style={{ fontSize: "var(--fs-h1)" }}>Rent anything<br />your event needs.</h2>
              <p className="wf-sub">Our own stock, priced in Tunisian dinars — pick your dates, check availability live and send a booking or a quotation request in minutes.</p>
            </div>
            <Button variant="secondary" onClick={openBooking} iconLeft={<Glyph name="shopping-bag" size={16} />}>
              {cartCount ? `Your booking · ${cartCount}` : "Your booking"}
            </Button>
          </Reveal>

          <form role="search" onSubmit={(e) => { e.preventDefault(); setQ(draft.trim()); }} style={{ display: "flex", gap: 10, alignItems: "flex-end", marginBottom: 30, maxWidth: 760 }}>
            <Input id="wb-catalog-search" label="Search the catalog" placeholder="Search lighting, LED, stages, chairs…" value={draft} onChange={(e) => setDraft(e.target.value)} icon={<Glyph name="search" size={18} />} style={{ flex: 1 }} />
            <Button type="submit" variant="primary">Search</Button>
          </form>

          {cats.length > 0 && (
            <div className="wf-grid wf-cols-4" style={{ marginBottom: 20 }}>
              {cats.slice(0, 8).map((c) => (
                <div key={c.id} className={c.slug === category ? "wb-cat-active" : undefined}>
                  <CategoryCard href="#marketplace" image={categoryArt(c.slug)} label={c.name} count={c.count} icon={<Glyph name={c.icon || "package"} size={20} />} height={170}
                    onClick={(e) => { e.preventDefault(); setCategory(c.slug === category ? "" : c.slug); }} aria-pressed={c.slug === category} />
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "26px 0 18px", flexWrap: "wrap" }}>
            <span className="wf-eyebrow">{activeCat ? activeCat.name : q ? `Results for "${q}"` : "Live catalog"}</span>
            {(category || q) && (
              <button type="button" className="wb-chip" onClick={() => { setCategory(""); setQ(""); setDraft(""); }}><Glyph name="x" size={14} /> Clear filters</button>
            )}
            <span style={{ flex: 1, height: 1, background: "var(--border-subtle)" }} />
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.08em", color: "var(--text-muted)" }}>{status === "live" ? `${data.total} ITEMS · TUNIS · TND` : "LOADING…"}</span>
          </div>

          {status === "loading" ? (
            <div className="wf-grid wf-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="wb-skeleton" />)}</div>
          ) : data.items.length === 0 ? (
            <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
              <h3 className="wb-h" style={{ fontSize: 22 }}>Nothing matches yet</h3>
              <p className="wb-muted">Try another word, or tell us what you need — we source equipment on request.</p>
              <Button variant="secondary" onClick={() => window.WiiBrief && window.WiiBrief.open()}>Send us your brief</Button>
            </div>
          ) : (
            <div className="wf-grid wf-cols-4" data-testid="catalog-grid">
              {data.items.map((eq) => (
                <div key={eq.id} className="wb-card-wrap" data-testid="catalog-item" data-slug={eq.slug}>
                  <EquipmentCard image={imageFor(eq)} title={eq.name} category={eq.category.name} supplier="Wii Event" verified
                    price={perDay(eq)} unit={eq.pricing ? "/ day" : ""} availability="available" location="Tunis"
                    onClick={() => setDetail(eq.slug)} role="button" tabIndex={0} aria-label={`${eq.name} — details`}
                    onKeyDown={(e) => { if (e.key === "Enter") setDetail(eq.slug); }} />
                  {eq.pricing && (
                    <div className="wb-card-media">
                      <button type="button" className="wb-card-add" aria-label={`Add ${eq.name} to booking`}
                        onClick={(e) => { e.stopPropagation(); addToCart(eq, 1); openBooking(); }}>
                        <Glyph name="plus" size={14} /> Add
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {status === "live" && data.items.length < data.total && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 30 }}>
              <Button variant="secondary" disabled={busy} onClick={() => load(data.page + 1, true)}>{busy ? "Loading…" : "Show more equipment"}</Button>
            </div>
          )}
        </div>
        {detail && <EquipmentModal slug={detail} onClose={() => setDetail(null)} />}
      </section>
    );
  }

  /* ---------------- equipment detail ---------------- */

  function EquipmentModal({ slug, onClose }) {
    const [eq, setEq] = useState(null);
    const [error, setError] = useState(null);
    const [img, setImg] = useState(0);
    const [qty, setQty] = useState(1);
    useEffect(() => {
      let live = true;
      api.equipment(slug).then((d) => { if (live) setEq(d); }).catch((e) => { if (live) setError(e.message); });
      return () => { live = false; };
    }, [slug]);
    const images = eq ? (eq.images.filter((i) => i.url).length ? eq.images.filter((i) => i.url).map((i) => i.url) : [imageFor(eq)]) : [];
    return (
      <Overlay onClose={onClose} labelledBy="wb-eq-title" testId="equipment-modal">
        <PanelHead eyebrow={eq ? `${eq.category.name} ◆ ${eq.unit}` : "Equipment"} title={eq ? eq.name : error ? "Unavailable" : "Loading…"} id="wb-eq-title" onClose={onClose} />
        <div className="wb-panel-body">
          {error && <Alert>{error}</Alert>}
          {!eq && !error && <div className="wb-skeleton" style={{ minHeight: 260 }} />}
          {eq && (
            <div className="wb-detail">
              <div>
                <img className="wb-detail-img" src={images[img] || images[0]} alt={eq.name} />
                {images.length > 1 && (
                  <div className="wb-thumbs">
                    {images.map((u, i) => <button type="button" key={u} aria-current={i === img} onClick={() => setImg(i)}><img src={u} alt="" /></button>)}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Badge tone="voltage" appearance="soft">{eq.trackingType === "SERIALIZED" ? "Individually tracked" : "In stock"}</Badge>
                  {eq.requiresOperator && <Badge tone="gold" appearance="soft" dot>Operator included on request</Badge>}
                  {eq.minRentalDays > 1 && <Badge tone="neutral" appearance="soft">Min. {eq.minRentalDays} days</Badge>}
                </div>
                {(eq.description || eq.shortDescription) && <p style={{ margin: 0, lineHeight: 1.6 }}>{eq.description || eq.shortDescription}</p>}
                {eq.pricing ? (
                  <div className="wb-price-grid">
                    <div className="wb-price"><span className="wb-eyebrow">Per day</span><b className="wb-num">{api.formatTnd(eq.pricing.daily)}</b></div>
                    {eq.pricing.weekend && <div className="wb-price"><span className="wb-eyebrow">Weekend</span><b className="wb-num">{api.formatTnd(eq.pricing.weekend)}</b></div>}
                    {eq.pricing.weekly && <div className="wb-price"><span className="wb-eyebrow">Per week</span><b className="wb-num">{api.formatTnd(eq.pricing.weekly)}</b></div>}
                    <div className="wb-price"><span className="wb-eyebrow">Deposit / unit</span><b className="wb-num">{api.formatTnd(eq.pricing.deposit)}</b></div>
                  </div>
                ) : <Alert tone="info">Price on request — send a quotation request and we will get back to you.</Alert>}
                {(eq.attributes.length > 0 || eq.brand || eq.model) && (
                  <dl className="wb-attrs">
                    {eq.brand && <React.Fragment><dt>Brand</dt><dd>{eq.brand}</dd></React.Fragment>}
                    {eq.model && <React.Fragment><dt>Model</dt><dd>{eq.model}</dd></React.Fragment>}
                    {eq.attributes.map((a) => <React.Fragment key={a.name}><dt>{a.name}</dt><dd>{a.value}{a.unit ? ` ${a.unit}` : ""}</dd></React.Fragment>)}
                  </dl>
                )}
                {eq.pricing && (
                  <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
                    <Stepper value={qty} onChange={setQty} label={`Quantity of ${eq.name}`} />
                    <Button variant="accent" onClick={() => { addToCart(eq, qty); onClose(); openBooking(); }} iconRight={<Glyph name="arrow-right" size={16} />}>Add to booking</Button>
                  </div>
                )}
                <p className="wb-muted" style={{ margin: 0 }}>Prices exclude VAT (19 %). Final price confirmed after availability check.</p>
              </div>
            </div>
          )}
        </div>
      </Overlay>
    );
  }

  function Stepper({ value, onChange, label, min = 1 }) {
    return (
      <span className="wb-stepper" role="group" aria-label={label}>
        <button type="button" aria-label="Decrease" onClick={() => onChange(Math.max(min, value - 1))}><Glyph name="minus" size={14} /></button>
        <input type="number" inputMode="numeric" min={min} value={value} aria-label={label}
          onChange={(e) => { const n = Math.floor(Number(e.target.value)); onChange(Number.isFinite(n) && n >= min ? Math.min(n, 10000) : min); }} />
        <button type="button" aria-label="Increase" onClick={() => onChange(Math.min(10000, value + 1))}><Glyph name="plus" size={14} /></button>
      </span>
    );
  }

  /* ---------------- booking drawer ---------------- */

  const EVENT_KINDS = ["Wedding", "Corporate event", "Conference", "Concert / festival", "Private party", "Brand activation", "Exhibition", "Other"].map((v) => ({ value: v, label: v }));

  function BookingRoot() {
    const c = useCart();
    const [open, setOpen] = useState(false);
    useEffect(() => {
      const onOpen = () => setOpen(true);
      window.addEventListener("wii:booking-open", onOpen);
      return () => window.removeEventListener("wii:booking-open", onOpen);
    }, []);
    const count = c.items.reduce((n, i) => n + i.quantity, 0);
    return (
      <React.Fragment>
        {count > 0 && !open && (
          <button type="button" className="wb-fab" onClick={() => setOpen(true)} data-testid="booking-fab">
            <Glyph name="shopping-bag" size={18} /> Your booking <span className="wb-count">{count}</span>
          </button>
        )}
        {open && <BookingDrawer onClose={() => setOpen(false)} />}
      </React.Fragment>
    );
  }

  function BookingDrawer({ onClose }) {
    const c = useCart();
    const [step, setStep] = useState("cart"); // cart | details | done
    const [pricing, setPricing] = useState({ loading: false, error: null, availability: null, quote: null, key: "" });
    const [contact, setContact] = useState(emptyContact);
    const [form, setForm] = useState({ deliveryRequired: false, line1: "", city: "", postalCode: "", venueName: "", eventType: "", notes: "" });
    const [consent, setConsent] = useState(false);
    const [hp, setHp] = useState("");
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState(null);
    const [submitting, setSubmitting] = useState(null);
    const [done, setDone] = useState(null);
    const keyRef = useRef(api.uuid());
    const latest = useRef("");

    const period = periodOf(c);
    const today = tunisToday();
    const body = period && c.items.length ? { ...period, items: c.items.map((i) => ({ equipmentId: i.equipmentId, quantity: i.quantity })) } : null;
    const bodyKey = body ? JSON.stringify(body) : "";

    useEffect(() => {
      latest.current = bodyKey;
      if (!body) { setPricing({ loading: false, error: null, availability: null, quote: null, key: "" }); return; }
      setPricing((p) => ({ ...p, loading: true, error: null }));
      const t = setTimeout(() => {
        Promise.all([api.availability(body), api.quote(body)])
          .then(([availability, quote]) => { if (latest.current === bodyKey) setPricing({ loading: false, error: null, availability, quote, key: bodyKey }); })
          .catch((e) => { if (latest.current === bodyKey) setPricing({ loading: false, error: e.message, availability: null, quote: null, key: "" }); });
      }, 350);
      return () => clearTimeout(t);
    }, [bodyKey]);

    const avById = {};
    if (pricing.availability) pricing.availability.items.forEach((a) => { avById[a.equipmentId] = a; });
    const lineById = {};
    if (pricing.quote) pricing.quote.lines.forEach((l) => { lineById[l.equipmentId] = l; });
    const shortItems = pricing.quote ? pricing.quote.lines.filter((l) => !l.meetsMinimum) : [];
    const unavailable = pricing.availability ? pricing.availability.items.filter((a) => !a.available) : [];
    const ready = Boolean(body && pricing.quote && pricing.key === bodyKey && !pricing.loading && shortItems.length === 0);

    const setQty = (id, q) => setCart((s) => ({ ...s, items: s.items.map((i) => (i.equipmentId === id ? { ...i, quantity: q } : i)) }));
    const remove = (id) => setCart((s) => ({ ...s, items: s.items.filter((i) => i.equipmentId !== id) }));
    const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e && e.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e }));

    function submit(kind) {
      const errs = validateContact(contact, consent);
      if (form.deliveryRequired) {
        if (form.line1.trim().length < 3) errs["deliveryAddress.line1"] = "Please enter the delivery address.";
        if (form.city.trim().length < 2) errs["deliveryAddress.city"] = "Please enter the city.";
      }
      setErrors(errs);
      setFormError(null);
      if (Object.keys(errs).length || !body) { setFormError("Please complete the highlighted fields."); return; }
      const payload = {
        kind, contact: contactPayload(contact), startsAt: body.startsAt, endsAt: body.endsAt,
        deliveryRequired: form.deliveryRequired,
        deliveryAddress: form.deliveryRequired ? { line1: form.line1.trim(), city: form.city.trim(), postalCode: form.postalCode.trim() || undefined, country: "TN" } : undefined,
        venueName: form.venueName.trim() || undefined, eventType: form.eventType || undefined, notes: form.notes.trim() || undefined,
        items: body.items, idempotencyKey: keyRef.current, website: hp, consent: true,
      };
      setSubmitting(kind);
      api.submitRentalRequest(payload)
        .then((res) => {
          setDone({ ...res, startDate: c.startDate, endDate: c.endDate });
          setStep("done");
          keyRef.current = api.uuid();
          setCart((s) => ({ ...s, items: [] }));
        })
        .catch((e) => {
          // A server answer means nothing was stored under this key: allow a corrected retry with a fresh key.
          if (e.status > 0) keyRef.current = api.uuid();
          const f = {};
          Object.keys(e.fields || {}).forEach((k) => { f[k] = e.fields[k]; });
          setErrors(f);
          setFormError(e.code === "VALIDATION_ERROR" && Array.isArray(e.details) && e.details.length && !Object.keys(f).some((k) => k.startsWith("contact") || k.startsWith("delivery") || k === "consent")
            ? `${e.message} ${e.details.map((d) => d.message || d.name).filter(Boolean).join(" · ")}` : e.message);
        })
        .then(() => setSubmitting(null));
    }

    return (
      <Overlay kind="drawer" onClose={onClose} labelledBy="wb-booking-title" testId="booking-drawer">
        <PanelHead eyebrow={step === "done" ? "Request sent" : step === "details" ? "Step 2 / 2 ◆ Your details" : "Step 1 / 2 ◆ Dates & equipment"}
          title={step === "done" ? "Thank you" : "Your booking"} id="wb-booking-title" onClose={onClose} />

        {step === "done" && done && (
          <div className="wb-panel-body">
            <div className="wb-success" data-testid="booking-success">
              <Badge tone="success" appearance="soft" dot>{done.kind === "QUOTATION" ? "Quotation requested" : "Booking requested"}</Badge>
              <span className="wb-eyebrow">Your reference</span>
              <span className="ref" data-testid="request-number">{done.requestNumber}</span>
              <p style={{ margin: 0, lineHeight: 1.6 }}>
                We received your request for <b>{fmtDate(done.startDate)}</b> → <b>{fmtDate(done.endDate)}</b>. Estimated total{" "}
                <b className="wb-num">{api.formatTnd(done.estimatedTotal)}</b> incl. VAT. Our team confirms availability and sends you a quotation shortly — a confirmation e-mail is on its way.
              </p>
              <Button variant="primary" onClick={onClose}>Done</Button>
            </div>
          </div>
        )}

        {step === "cart" && (
          <React.Fragment>
            <div className="wb-panel-body">
              <div className="wb-grid2">
                <Input id="wb-start" label="Pickup / delivery date" type="date" min={today} value={c.startDate}
                  onChange={(e) => { const v = e.target.value; setCart((s) => ({ ...s, startDate: v, endDate: s.endDate && s.endDate < v ? v : s.endDate })); }} />
                <Input id="wb-end" label="Return date" type="date" min={c.startDate || today} value={c.endDate}
                  onChange={(e) => { const v = e.target.value; setCart((s) => ({ ...s, endDate: v })); }} />
              </div>
              <span className="wb-hint">From {PICKUP_TIME} on the first day to {RETURN_TIME} on the last day, Tunis time. Billed per started day.</span>
              {c.startDate && c.startDate < today && <Alert tone="warn">The pickup date is in the past.</Alert>}

              {c.items.length === 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start", padding: "10px 0" }}>
                  <p className="wb-muted" style={{ margin: 0 }}>Your booking is empty. Add equipment from the catalog.</p>
                  <a href="#marketplace" onClick={onClose}><Button variant="secondary">Browse equipment</Button></a>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }} data-testid="booking-lines">
                  {c.items.map((it) => {
                    const av = avById[it.equipmentId];
                    const line = lineById[it.equipmentId];
                    return (
                      <div className="wb-line" key={it.equipmentId}>
                        <img src={it.image} alt="" />
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                          <span className="wb-line-title">{it.name}</span>
                          <span className="wb-muted wb-num">{it.daily ? `${api.formatTnd(it.daily, { compact: true })} / day` : "Price on request"}{line ? ` ◆ ${line.days} day${line.days > 1 ? "s" : ""}` : ""}</span>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                            <Stepper value={it.quantity} onChange={(q) => setQty(it.equipmentId, q)} label={`Quantity of ${it.name}`} />
                            <button type="button" className="wb-link" onClick={() => remove(it.equipmentId)}>Remove</button>
                          </div>
                          {av && (av.available
                            ? <Badge tone="success" appearance="soft" dot style={{ alignSelf: "flex-start" }}>Available</Badge>
                            : <Badge tone="warning" appearance="soft" dot style={{ alignSelf: "flex-start" }}>{av.maxQuantity > 0 ? `Only ${av.maxQuantity} available` : "Unavailable for these dates"}</Badge>)}
                          {line && !line.meetsMinimum && <span className="wb-error">Minimum rental: {line.minRentalDays} days.</span>}
                        </div>
                        <span className="wb-num" style={{ fontWeight: 800, color: "var(--ink-900)", fontSize: 14, alignSelf: "start" }}>{line ? api.formatTnd(line.lineTotal) : ""}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {pricing.error && <Alert>{pricing.error}</Alert>}
              {!period && c.items.length > 0 && <Alert tone="info">Choose your dates to see availability and a live price.</Alert>}
              {pricing.quote && pricing.key === bodyKey && (
                <div className="wb-totals" data-testid="booking-quote" aria-busy={pricing.loading}>
                  <div className="wb-row"><span>Subtotal ({pricing.quote.days} day{pricing.quote.days > 1 ? "s" : ""})</span><span className="wb-num">{api.formatTnd(pricing.quote.subtotal)}</span></div>
                  <div className="wb-row"><span>VAT {Number(pricing.quote.vatRatePercent)} %</span><span className="wb-num">{api.formatTnd(pricing.quote.vatAmount)}</span></div>
                  <div className="wb-row wb-row--total"><span>Estimated total</span><span className="wb-num" data-testid="quote-total">{api.formatTnd(pricing.quote.total)}</span></div>
                  <div className="wb-row wb-muted"><span>Refundable deposit</span><span className="wb-num">{api.formatTnd(pricing.quote.depositTotal)}</span></div>
                </div>
              )}
              {pricing.loading && <span className="wb-hint">Checking availability and prices…</span>}
              {unavailable.length > 0 && <Alert tone="warn">Some items are short for these dates. You can still send a quotation request — we can often arrange extra units.</Alert>}
            </div>
            <div className="wb-panel-foot">
              <Button variant="accent" full disabled={!ready} onClick={() => setStep("details")} iconRight={<Glyph name="arrow-right" size={16} />}>Continue</Button>
            </div>
          </React.Fragment>
        )}

        {step === "details" && (
          <React.Fragment>
            <form className="wb-panel-body" noValidate onSubmit={(e) => { e.preventDefault(); submit("BOOKING"); }} id="wb-booking-form">
              <span className="wb-muted wb-num">
                {fmtDate(c.startDate)} → {fmtDate(c.endDate)}<span className="wb-diamond">◆</span>{c.items.length} item{c.items.length > 1 ? "s" : ""}
                {pricing.quote && <React.Fragment><span className="wb-diamond">◆</span>{api.formatTnd(pricing.quote.total)} incl. VAT</React.Fragment>}
                {" "}<button type="button" className="wb-link" onClick={() => setStep("cart")}>Edit</button>
              </span>
              <ContactFields value={contact} onChange={setContact} errors={errors} idPrefix="wb-bk" />
              <label className="wb-check"><input type="checkbox" checked={form.deliveryRequired} onChange={setF("deliveryRequired")} /> Deliver and collect the equipment (otherwise pickup at our Tunis warehouse)</label>
              {form.deliveryRequired && (
                <React.Fragment>
                  <Input id="wb-addr" label="Delivery address" autoComplete="street-address" value={form.line1} onChange={setF("line1")} error={errors["deliveryAddress.line1"]} />
                  <div className="wb-grid2">
                    <Input id="wb-city" label="City" autoComplete="address-level2" value={form.city} onChange={setF("city")} error={errors["deliveryAddress.city"]} />
                    <Input id="wb-postal" label="Postal code (optional)" autoComplete="postal-code" value={form.postalCode} onChange={setF("postalCode")} />
                  </div>
                </React.Fragment>
              )}
              <div className="wb-grid2">
                <Input id="wb-venue" label="Venue (optional)" value={form.venueName} onChange={setF("venueName")} error={errors.venueName} />
                <SelectField id="wb-etype" label="Event type (optional)" value={form.eventType} onChange={setF("eventType")} options={EVENT_KINDS} placeholder="Select…" />
              </div>
              <TextAreaField id="wb-notes" label="Notes (optional)" value={form.notes} onChange={setF("notes")} placeholder="Setup time, access constraints, extra needs…" error={errors.notes} />
              <Honeypot value={hp} onChange={setHp} />
              <label className="wb-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="booking-consent" />
                <span>I agree that Wii Event uses these details to process my request and contact me about it.</span></label>
              {errors.consent && <span className="wb-error">{errors.consent}</span>}
              {formError && <Alert>{formError}</Alert>}
            </form>
            <div className="wb-panel-foot">
              <Button variant="accent" full type="submit" form="wb-booking-form" disabled={Boolean(submitting) || unavailable.length > 0}
                title={unavailable.length ? "Some items are not available — request a quotation instead" : undefined}>
                {submitting === "BOOKING" ? "Sending…" : "Request booking"}
              </Button>
              <Button variant="secondary" full disabled={Boolean(submitting)} onClick={() => submit("QUOTATION")}>{submitting === "QUOTATION" ? "Sending…" : "Request a quotation"}</Button>
              <span className="wb-hint" style={{ textAlign: "center" }}>No payment now. We confirm availability and send a formal quotation.</span>
            </div>
          </React.Fragment>
        )}
      </Overlay>
    );
  }

  window.WiiUI = { Glyph, Overlay, PanelHead, Field, SelectField, TextAreaField, Alert, Honeypot, ContactFields, validateContact, contactPayload, emptyContact, CUSTOMER_TYPES, tunisToday };
  window.WiiBooking = { add: addToCart, open: openBooking, clear: () => setCart(blankCart()) };
  Object.assign(window, { LiveMarketplace, BookingRoot });
})();
