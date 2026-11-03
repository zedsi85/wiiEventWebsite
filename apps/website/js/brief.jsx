/* ============================================================
   Wii Event — "Request a proposal" brief (Babel, zero-build)
   Three steps: event basics → requirements → budget & contact,
   posted to POST /api/v1/public/event-briefs.
   Open with window.WiiBrief.open() or any [data-open-brief] element.
   Exposes on window: BriefRoot, WiiBrief.
   ============================================================ */
(function () {
  const { useState, useEffect, useRef } = React;
  const { Button, Badge, Input } = window.WiiEventDesignSystem_37bcec;
  const api = window.WiiApi;
  const UI = window.WiiUI;
  const { Glyph, Overlay, PanelHead, SelectField, TextAreaField, Alert, Honeypot, ContactFields } = UI;

  const EVENT_TYPES = [
    ["CORPORATE", "Corporate event"], ["CONFERENCE", "Conference"], ["PRODUCT_LAUNCH", "Product launch"], ["BRAND_ACTIVATION", "Brand activation"],
    ["WEDDING", "Wedding"], ["PRIVATE_PARTY", "Private party"], ["CONCERT", "Concert"], ["FESTIVAL", "Festival"], ["EXHIBITION", "Exhibition"], ["OTHER", "Other"],
  ].map(([value, label]) => ({ value, label }));

  /** Requirement areas → API field names. */
  const AREAS = [
    { key: "soundRequirements", label: "Sound", icon: "speaker" },
    { key: "lightingRequirements", label: "Lighting", icon: "lightbulb" },
    { key: "ledRequirements", label: "LED screens", icon: "monitor-play" },
    { key: "stageRequirements", label: "Stage & structures", icon: "drama" },
    { key: "furnitureRequirements", label: "Furniture & decor", icon: "armchair" },
    { key: "cateringRequirements", label: "Catering", icon: "utensils" },
    { key: "entertainmentRequirements", label: "Entertainment", icon: "music" },
  ];

  const STEPS = ["Event basics", "Requirements", "Budget & contact"];

  const blank = () => ({
    title: "", eventType: "CORPORATE", eventDate: "", eventEndDate: "", startTime: "", durationHours: "", city: "", locationName: "", venueNeeded: false, expectedAttendees: "",
    objectives: "", creativeDirection: "", technicalRequirements: "", areas: {}, estimatedBudget: "", notes: "",
  });

  function BriefRoot() {
    const [open, setOpen] = useState(false);
    useEffect(() => {
      const onOpen = () => setOpen(true);
      const onClick = (e) => {
        const el = e.target && e.target.closest ? e.target.closest("[data-open-brief]") : null;
        if (el) { e.preventDefault(); setOpen(true); }
      };
      window.addEventListener("wii:brief-open", onOpen);
      document.addEventListener("click", onClick);
      return () => { window.removeEventListener("wii:brief-open", onOpen); document.removeEventListener("click", onClick); };
    }, []);
    return open ? <BriefModal onClose={() => setOpen(false)} /> : null;
  }

  function BriefModal({ onClose }) {
    const [step, setStep] = useState(0);
    const [f, setF] = useState(blank);
    const [contact, setContact] = useState(UI.emptyContact);
    const [consent, setConsent] = useState(false);
    const [hp, setHp] = useState("");
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState(null);
    const [sending, setSending] = useState(false);
    const [done, setDone] = useState(null);
    const keyRef = useRef(api.uuid());
    const today = UI.tunisToday();

    const set = (k) => (e) => { const v = e && e.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e; setF((s) => ({ ...s, [k]: v })); };
    const toggleArea = (k) => setF((s) => { const areas = { ...s.areas }; if (k in areas) delete areas[k]; else areas[k] = ""; return { ...s, areas }; });

    function validateStep(i) {
      const e = {};
      if (i === 0) {
        if (f.title.trim().length < 3) e.title = "Give your event a short title.";
        if (f.eventDate && f.eventDate < today) e.eventDate = "The event date is in the past.";
        if (f.eventEndDate && !f.eventDate) e.eventDate = "Set the event date first.";
        if (f.eventEndDate && f.eventDate && f.eventEndDate < f.eventDate) e.eventEndDate = "The end date must be on or after the event date.";
        if (f.expectedAttendees && !(Number(f.expectedAttendees) >= 1)) e.expectedAttendees = "Enter a number of guests.";
        if (f.durationHours && !(Number(f.durationHours) >= 0.5)) e.durationHours = "Enter a duration in hours.";
      }
      if (i === 2) {
        Object.assign(e, UI.validateContact(contact, consent));
        if (f.estimatedBudget && !/^\d{1,12}(\.\d{1,3})?$/.test(f.estimatedBudget.trim())) e.estimatedBudget = "Enter an amount in TND, e.g. 25000.";
      }
      return e;
    }

    function next() {
      const e = validateStep(step);
      setErrors(e);
      if (!Object.keys(e).length) setStep(step + 1);
    }

    const STEP_OF = { title: 0, eventType: 0, eventDate: 0, eventEndDate: 0, startTime: 0, durationHours: 0, city: 0, locationName: 0, expectedAttendees: 0 };

    function submit() {
      const e = validateStep(2);
      setErrors(e);
      setFormError(null);
      if (Object.keys(e).length) { setFormError("Please complete the highlighted fields."); return; }
      const opt = (v) => (typeof v === "string" ? v.trim() || undefined : v);
      const payload = {
        contact: UI.contactPayload(contact),
        title: f.title.trim(), eventType: f.eventType, eventDate: opt(f.eventDate), eventEndDate: opt(f.eventEndDate), startTime: opt(f.startTime),
        durationHours: f.durationHours ? Number(f.durationHours) : undefined, city: opt(f.city), locationName: opt(f.locationName), venueNeeded: f.venueNeeded,
        expectedAttendees: f.expectedAttendees ? Number(f.expectedAttendees) : undefined,
        objectives: opt(f.objectives), creativeDirection: opt(f.creativeDirection), technicalRequirements: opt(f.technicalRequirements),
        estimatedBudget: opt(f.estimatedBudget), notes: opt(f.notes),
        idempotencyKey: keyRef.current, website: hp, consent: true,
      };
      AREAS.forEach((a) => { if (a.key in f.areas) payload[a.key] = f.areas[a.key].trim() || `${a.label} needed`; });
      setSending(true);
      api.submitEventBrief(payload)
        .then((res) => { setDone(res); keyRef.current = api.uuid(); })
        .catch((err) => {
          if (err.status > 0) keyRef.current = api.uuid();
          const fe = err.fields || {};
          setErrors(fe);
          setFormError(err.message);
          const back = Object.keys(fe).map((k) => STEP_OF[k]).filter((s) => s !== undefined);
          if (back.length) setStep(Math.min.apply(null, back));
        })
        .then(() => setSending(false));
    }

    return (
      <Overlay onClose={onClose} narrow labelledBy="wb-brief-title" testId="brief-modal">
        <PanelHead eyebrow={done ? "Brief received" : `Request a proposal ◆ ${step + 1} / 3`} title={done ? "Thank you" : "Plan your event"} id="wb-brief-title" onClose={onClose} />
        {done ? (
          <div className="wb-panel-body">
            <div className="wb-success" data-testid="brief-success">
              <Badge tone="success" appearance="soft" dot>Inquiry received</Badge>
              <span className="wb-eyebrow">Your reference</span>
              <span className="ref" data-testid="brief-number">{done.briefNumber}</span>
              <p style={{ margin: 0, lineHeight: 1.6 }}>A producer will contact you to refine the brief and prepare a tailored proposal. A confirmation e-mail is on its way.</p>
              <Button type="button" variant="primary" onClick={onClose}>Done</Button>
            </div>
          </div>
        ) : (
          <React.Fragment>
            <div className="wb-panel-body">
              <div className="wb-steps" aria-label="Progress">
                {STEPS.map((s, i) => (
                  <React.Fragment key={s}>
                    {i > 0 && <span className="wb-diamond" style={{ margin: 0 }}>◆</span>}
                    <span className="wb-step" data-state={i === step ? "current" : i < step ? "done" : "todo"}><span className="dot">{i + 1}</span>{s}</span>
                  </React.Fragment>
                ))}
              </div>

              {step === 0 && (
                <React.Fragment>
                  <Input id="wb-br-title" label="Event name" placeholder="e.g. Annual gala 2027" value={f.title} onChange={set("title")} error={errors.title} />
                  <div className="wb-grid2">
                    <SelectField id="wb-br-type" label="Event type" value={f.eventType} onChange={set("eventType")} options={EVENT_TYPES} error={errors.eventType} />
                    <Input id="wb-br-guests" label="Expected guests" type="number" min="1" inputMode="numeric" value={f.expectedAttendees} onChange={set("expectedAttendees")} error={errors.expectedAttendees} />
                  </div>
                  <div className="wb-grid3">
                    <Input id="wb-br-date" label="Event date" type="date" min={today} value={f.eventDate} onChange={set("eventDate")} error={errors.eventDate} />
                    <Input id="wb-br-end" label="End date (optional)" type="date" min={f.eventDate || today} value={f.eventEndDate} onChange={set("eventEndDate")} error={errors.eventEndDate} />
                    <Input id="wb-br-time" label="Start time" type="time" value={f.startTime} onChange={set("startTime")} error={errors.startTime} />
                  </div>
                  <div className="wb-grid3">
                    <Input id="wb-br-duration" label="Duration (hours)" type="number" min="0.5" step="0.5" value={f.durationHours} onChange={set("durationHours")} error={errors.durationHours} />
                    <Input id="wb-br-city" label="City" placeholder="Tunis" value={f.city} onChange={set("city")} error={errors.city} />
                    <Input id="wb-br-venue" label="Venue (if known)" value={f.locationName} onChange={set("locationName")} error={errors.locationName} />
                  </div>
                  <label className="wb-check"><input type="checkbox" checked={f.venueNeeded} onChange={set("venueNeeded")} /> We still need a venue — help us find one</label>
                </React.Fragment>
              )}

              {step === 1 && (
                <React.Fragment>
                  <TextAreaField id="wb-br-objectives" label="What should this event achieve?" value={f.objectives} onChange={set("objectives")} placeholder="Audience, key moments, the feeling you want guests to leave with…" error={errors.objectives} />
                  <div className="wb-field">
                    <span className="wb-label">What do you need from us?</span>
                    <div className="wb-toggles">
                      {AREAS.map((a) => (
                        <button type="button" key={a.key} className="wb-toggle" aria-pressed={a.key in f.areas} onClick={() => toggleArea(a.key)}>
                          <Glyph name={a.icon} size={16} /> {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {AREAS.filter((a) => a.key in f.areas).map((a) => (
                    <TextAreaField key={a.key} id={`wb-br-${a.key}`} label={`${a.label} — details (optional)`} rows={2} value={f.areas[a.key]}
                      onChange={(v) => setF((s) => ({ ...s, areas: { ...s.areas, [a.key]: v } }))} error={errors[a.key]} />
                  ))}
                  <TextAreaField id="wb-br-creative" label="Creative direction (optional)" rows={2} value={f.creativeDirection} onChange={set("creativeDirection")} placeholder="Theme, colours, references…" />
                  <TextAreaField id="wb-br-tech" label="Other technical needs (optional)" rows={2} value={f.technicalRequirements} onChange={set("technicalRequirements")} placeholder="Power, rigging points, streaming…" />
                </React.Fragment>
              )}

              {step === 2 && (
                <React.Fragment>
                  <Input id="wb-br-budget" label="Estimated budget (TND, optional)" inputMode="decimal" placeholder="25000" value={f.estimatedBudget} onChange={set("estimatedBudget")} error={errors.estimatedBudget} />
                  <ContactFields value={contact} onChange={setContact} errors={errors} idPrefix="wb-br" />
                  <TextAreaField id="wb-br-notes" label="Anything else? (optional)" rows={2} value={f.notes} onChange={set("notes")} error={errors.notes} />
                  <Honeypot value={hp} onChange={setHp} />
                  <label className="wb-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="brief-consent" />
                    <span>I agree that Wii Event uses these details to prepare a proposal and contact me about it.</span></label>
                  {errors.consent && <span className="wb-error">{errors.consent}</span>}
                </React.Fragment>
              )}
              {formError && <Alert>{formError}</Alert>}
            </div>
            <div className="wb-panel-foot" style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              {step > 0 ? <Button type="button" variant="ghost" onClick={() => { setErrors({}); setStep(step - 1); }} iconLeft={<Glyph name="arrow-left" size={16} />}>Back</Button> : <span />}
              {step < 2
                ? <Button type="button" variant="primary" onClick={next} iconRight={<Glyph name="arrow-right" size={16} />}>Next</Button>
                : <Button type="button" variant="accent" disabled={sending} onClick={submit}>{sending ? "Sending…" : "Send my brief"}</Button>}
            </div>
          </React.Fragment>
        )}
      </Overlay>
    );
  }

  window.WiiBrief = { open: () => window.dispatchEvent(new CustomEvent("wii:brief-open")) };
  Object.assign(window, { BriefRoot });
})();
