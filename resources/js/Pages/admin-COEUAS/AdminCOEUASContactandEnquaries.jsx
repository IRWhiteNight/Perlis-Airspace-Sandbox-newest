import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import { defaultContactContent } from "../../data/COEUAS-data/contactContent";
import "../../../css/admin-COEUAS-css/admin-contact.css";

/* ====================================================================
   COE-UAS ADMIN → CONTACT AND ENQUIRIES            /admin/coeuas/contact/*
   Place at: resources/js/Pages/admin-COEUAS/AdminCOEUASContactandEnquaries.jsx
   CSS at:   resources/css/admin-COEUAS-css/admin-contact.css

   ONE component, three tabs:
     Page content   edit every part of the public Contact page. The LIVE DRAFT PREVIEW is on
                    the right and changes as you type. Click a part in the preview to edit it.
     Enquiry inbox  messages sent from the Contact page (change status, assign, reply, export)
     History        audit log

   The editor works on the same data shape as
   resources/js/data/COEUAS-data/contactContent.js (defaultContactContent), so the public
   page can read exactly what is saved here.

   SAMPLE MODE (no props): every control works, changes stay on screen only.
   LIVE MODE: return an Inertia prop named `contact`:

   Inertia::render('admin-COEUAS/AdminCOEUASContactandEnquaries', [
       'view' => 'details',            // optional: details | enquiries (which tab opens first)
       'contact' => [
           'content'    => [...],      // only the parts that differ from contactContent.js
           'enquiries'  => [...],      // rows of contact_enquiries (shape of `sampleEnquiries`)
           'catalog'    => ['users' => [['id' => 1, 'name' => '...']]],
           'history'    => [...],      // audit_logs rows
           'previewUrl' => 'https://...',
       ],
   ]);

   Save sends only what changed:  PUT /admin/coeuas/contact { content?, enquiries? }
   Export (live):  GET /admin/coeuas/contact/enquiries/export?type=&status=&assignee=&q=
   The controller must scope every query to the COEUAS site_id and write audit_logs.
   Enquiry "type" is the id of an enquiry type (general, research, training, or a new one).
==================================================================== */

const BASE = "/admin/coeuas"; // keep in sync with coeuasRoutes.js
const ENDPOINTS = { save: `${BASE}/contact`, export: `${BASE}/contact/enquiries/export` };
const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();
let counter = 0;
const uid = (p = "n") => `${p}-${Date.now().toString(36)}${(counter += 1)}`;

/* ------------------------------ plain words ------------------------------ */

const SEC_NAME = { hero: "Top banner", routes: "Enquiry types", form: "Message form", details: "Contact details", locations: "Location", faq: "Questions and answers" };
const TARGETS = ["form", "details", "routes", "locations", "faq"].map((v) => ({ value: v, label: SEC_NAME[v] }));
const TONES = [{ value: "light", label: "Light (white)" }, { value: "dark", label: "Dark (black)" }, { value: "navy", label: "Navy" }, { value: "blue", label: "Bright blue" }];
const KINDS = [{ value: "email", label: "Email address" }, { value: "phone", label: "Phone number" }, { value: "link", label: "Website link" }, { value: "text", label: "Plain text" }];
const STAT_SRC = [{ value: "routes", label: "Number of enquiry types" }, { value: "locations", label: "Number of places" }, { value: "channels", label: "Number of contact details" }, { value: "text", label: "My own text" }];
const ENQ_STATUS = [{ value: "new", label: "New" }, { value: "in_progress", label: "In progress" }, { value: "replied", label: "Replied" }, { value: "closed", label: "Closed" }];
const STATUS_TONE = { new: "is-new", in_progress: "is-warn", replied: "is-ok", closed: "is-off" };
const LABEL_NAMES = {
    type: "“Type of enquiry” title", name: "Name box", email: "Email box", phone: "Phone box", organisation: "Organisation box", subject: "Subject box", message: "Message box",
    submit: "Send button", sending: "Button while sending", another: "“Send another” button", replyLabel: "“Typical reply” label", teamLabel: "“Team email” label",
};

/* ------------------------------ sample data ------------------------------ */

const sampleEnquiries = [
    { id: 1, enquiryType: "research", senderName: "Dr. Aiko Tanaka", senderEmail: "aiko.tanaka@univ.example.jp", organisation: "Partner university, Japan", subject: "Joint proposal on detect-and-avoid", message: "We are preparing a joint grant proposal and would like to discuss a shared flight trial in 2027.\n\nCould we arrange a call next week?", status: "new", assignedTo: null, handledAt: "", createdAt: minsAgo(35) },
    { id: 2, enquiryType: "training", senderName: "Syed Imran", senderEmail: "imran@survey.example.com", organisation: "Northern Survey Sdn Bhd", subject: "Remote pilot course for 6 staff", message: "Do you run the pilot certificate course on request for a group? We would need dates in January.", status: "in_progress", assignedTo: 2, handledAt: "", createdAt: minsAgo(60 * 26) },
    { id: 3, enquiryType: "general", senderName: "Nur Farhana", senderEmail: "farhana@school.example.edu.my", organisation: "SMK Arau", subject: "School visit", message: "Can a class of 30 students visit the centre this term?", status: "replied", assignedTo: 1, handledAt: minsAgo(60 * 20), createdAt: minsAgo(60 * 48) },
    { id: 4, enquiryType: "general", senderName: "Marketing Team", senderEmail: "promo@spam.example.com", organisation: "", subject: "Boost your website traffic", message: "We can double your traffic in 30 days.", status: "closed", assignedTo: null, handledAt: minsAgo(60 * 70), createdAt: minsAgo(60 * 72) },
    { id: 5, enquiryType: "research", senderName: "Lim Wei Jian", senderEmail: "wj.lim@aero.example.com", organisation: "Aero Industries", subject: "Payload testing partnership", message: "We have a sensor payload that needs 20 test hours on a fixed-wing platform.", status: "new", assignedTo: null, handledAt: "", createdAt: minsAgo(60 * 5) },
];
const sampleCatalog = { users: [{ id: 1, name: "Aisyah Rahman" }, { id: 2, name: "Hafiz Roslan" }] };
const sampleHistory = [
    { id: 2, user: "Aisyah Rahman", action: "UPDATE", label: "Enquiries", at: minsAgo(60 * 20), changes: [{ field: "Status", from: "in_progress", to: "replied" }] },
    { id: 1, user: "Hafiz Roslan", action: "UPDATE", label: "Page content", at: minsAgo(60 * 24 * 8), changes: [{ field: "Contact details", from: "Previous version", to: "Updated" }] },
];

/* ------------------------------- helpers -------------------------------- */

const clone = (v) => JSON.parse(JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const idEq = (a, b) => String(a) === String(b);
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^[+\d][\d\s()-]{5,}$/.test(v);
const isUrl = (v) => /^https:\/\/[^\s]+\.[^\s]+$/i.test(v);
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
const hasData = (c) => ({ hero: true, routes: c.enquiryTypes.length > 0, form: true, details: true, locations: c.locations.items.length > 0, faq: c.faq.items.length > 0 });

/* same one-level merge as useContactContent() on the public page */
const merge = (base, patch) => {
    const out = { ...base };
    Object.keys(patch || {}).forEach((k) => {
        const b = base[k], p = patch[k];
        out[k] = b && p && typeof b === "object" && typeof p === "object" && !Array.isArray(b) && !Array.isArray(p) ? { ...b, ...p } : p;
    });
    return out;
};

function timeAgo(iso) {
    if (!iso) return "";
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / MIN));
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    const days = Math.round(hrs / 24);
    return `${days} day${days === 1 ? "" : "s"} ago`;
}

/* a pasted Google Maps <iframe ...> code becomes just its link */
const cleanEmbed = (v) => { const m = /src\s*=\s*["']([^"']+)["']/i.exec(v); return m ? m[1] : v; };

/* friendly checks. Shown only after the first Save attempt, then update live. */
function validate(c) {
    const e = {};
    const add = (k, sec, msg) => { e[k] = { sec, msg }; };
    if (!(c.hero.headline || []).some((l) => l.trim())) add("hero.headline", "hero", "Write at least one line for the headline.");
    c.enquiryTypes.forEach((t) => {
        if (!t.title.trim()) add(`t.${t.id}.title`, "routes", "Give this enquiry type a title.");
        if (!t.cta.trim()) add(`t.${t.id}.cta`, "routes", "Write the text for the button.");
        if (t.email && !isEmail(t.email)) add(`t.${t.id}.email`, "routes", "This email does not look right. Example: name@unimap.edu.my");
    });
    c.form.steps.forEach((s, i) => { if (!s.title.trim()) add(`step.${i}.title`, "form", "Give this step a title."); });
    c.details.channels.forEach((ch) => {
        if (!ch.value) return;
        if (!ch.label.trim()) add(`ch.${ch.id}.label`, "details", "Name this contact detail.");
        if (ch.kind === "email" && !isEmail(ch.value)) add(`ch.${ch.id}.value`, "details", "This email does not look right. Example: name@unimap.edu.my");
        if (ch.kind === "phone" && !isPhone(ch.value)) add(`ch.${ch.id}.value`, "details", "Use numbers only, for example +60 4-979 8000");
        if (ch.kind === "link" && !isUrl(ch.value)) add(`ch.${ch.id}.value`, "details", "A link must start with https://");
    });
    c.details.hours.forEach((h, i) => { if (!h.day.trim() || !h.time.trim()) add(`h.${i}`, "details", "Fill in both the days and the time."); });
    c.locations.items.forEach((l) => {
        if (!l.name.trim()) add(`loc.${l.id}.name`, "locations", "Give this place a name.");
        if (l.embed && !isUrl(l.embed)) add(`loc.${l.id}.embed`, "locations", "Paste the Google Maps embed code or a link that starts with https://");
        if (l.directions && !isUrl(l.directions)) add(`loc.${l.id}.directions`, "locations", "A link must start with https://");
    });
    c.faq.items.forEach((f) => {
        if (!f.q.trim()) add(`faq.${f.id}.q`, "faq", "Write the question.");
        if (!f.a.trim()) add(`faq.${f.id}.a`, "faq", "Write the answer.");
    });
    c.sections.forEach((s) => { if (!s.label.trim()) add(`sec.${s.id}.label`, "layout", "Write the menu name."); });
    return e;
}

/* things still empty, so the admin knows what to fill in next */
function todoList(c) {
    const t = [];
    c.details.channels.forEach((ch) => { if (!ch.value) t.push({ sec: "details", text: `Fill in: ${ch.label}` }); });
    if (!c.details.hours.length) t.push({ sec: "details", text: "Add your office hours" });
    c.locations.items.forEach((l) => { if (!l.embed && !l.directions) t.push({ sec: "locations", text: `Add a map for ${l.name || "a place"}` }); });
    c.hero.stats.forEach((s) => { if (!s.count && !s.text) t.push({ sec: "hero", text: `Fill in “${s.label}” in the top banner` }); });
    if (!c.enquiryTypes.length) t.push({ sec: "routes", text: "Add at least one enquiry type" });
    return t;
}

/* -------------------------------- icons ---------------------------------- */

function Icon({ name, size = 18 }) {
    const p = {
        plus: <path d="M12 5v14M5 12h14" />,
        trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
        up: <path d="m6 14 6-6 6 6" />,
        down: <path d="m6 10 6 6 6-6" />,
        chev: <path d="m6 9 6 6 6-6" />,
        eye: (<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
        pen: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
        save: (<><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8M8 21v-7h8v7" /></>),
        download: <path d="M12 4v12m0 0-4-4m4 4 4-4M4 20h16" />,
        mail: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>),
        phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
        pin: (<><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>),
        help: (<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" /></>),
        banner: (<><rect x="3" y="4" width="18" height="10" rx="2" /><path d="M3 18h12M3 21h8" /></>),
        list: <path d="M4 6h16M4 12h16M4 18h10" />,
        sliders: (<><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>),
        alert: (<><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17h.01" /></>),
        check: <path d="m5 12 5 5 9-10" />,
        close: <path d="M18 6 6 18M6 6l12 12" />,
        search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
    }[name];
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>;
}

/* ------------------------------ shared parts ------------------------------ */

const Ctx = createContext(null);
const useCtx = () => useContext(Ctx);

function Field({ label, help, value, onChange, textarea, rows = 3, placeholder, errorKey, opts, wide, type = "text" }) {
    const { errs } = useCtx();
    const errId = useId();
    const error = errorKey ? errs[errorKey]?.msg : null;
    const cls = `cnt-field ${error ? "has-error" : ""} ${wide ? "is-wide" : ""}`;
    if (opts) {
        return (
            <label className={cls}>
                <span className="cnt-label">{label}</span>
                <select className="cnt-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                {help && <em className="cnt-hint">{help}</em>}
            </label>
        );
    }
    const Tag = textarea ? "textarea" : "input";
    return (
        <label className={cls}>
            <span className="cnt-label">{label}</span>
            <Tag className="cnt-input" type={textarea ? undefined : type} rows={textarea ? rows : undefined} value={value ?? ""} placeholder={placeholder}
                aria-invalid={error ? "true" : undefined} aria-describedby={error ? errId : undefined} onChange={(e) => onChange(e.target.value)} />
            {help && !error && <em className="cnt-hint">{help}</em>}
            {error && <em className="cnt-error" id={errId}><Icon name="alert" size={13} /> {error}</em>}
        </label>
    );
}

function Switch({ checked, onChange, label }) {
    return (
        <label className="cnt-switch">
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
            <i aria-hidden="true" />
            <span>{label}</span>
        </label>
    );
}

/* a list of short lines (bullets, tips, headline lines) */
function Lines({ label, help, values, onChange, placeholder, addLabel = "Add a line", errorKey }) {
    const { errs } = useCtx();
    const error = errorKey ? errs[errorKey]?.msg : null;
    const list = values || [];
    return (
        <div className={`cnt-field is-wide ${error ? "has-error" : ""}`}>
            <span className="cnt-label">{label}</span>
            {help && !error && <em className="cnt-hint">{help}</em>}
            {error && <em className="cnt-error"><Icon name="alert" size={13} /> {error}</em>}
            <div className="cnt-lines">
                {list.map((v, i) => (
                    <div className="cnt-line" key={i}>
                        <input className="cnt-input" value={v} placeholder={placeholder} aria-label={`${label} ${i + 1}`} onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))} />
                        <button type="button" className="cnt-iconbtn is-danger" aria-label={`Remove line ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
                    </div>
                ))}
                <button type="button" className="cnt-add is-small" onClick={() => onChange([...list, ""])}><Icon name="plus" size={14} /> {addLabel}</button>
            </div>
        </div>
    );
}

/* a list of things you can add, edit, move and remove */
function Items({ items, onChange, make, title, sub, noun, addLabel, render }) {
    const { ask } = useCtx();
    const [open, setOpen] = useState(null);
    const patch = (i, p) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
    const move = (i, to) => {
        if (to < 0 || to >= items.length) return;
        const a = [...items]; const [x] = a.splice(i, 1); a.splice(to, 0, x);
        onChange(a);
        if (open === i) setOpen(to);
    };
    return (
        <div className="cnt-items-wrap">
            {items.length === 0 && <p className="cnt-empty">Nothing here yet. Press “{addLabel}” to start.</p>}
            <ol className="cnt-items">
                {items.map((it, i) => (
                    <li key={it.id ?? i} className={`cnt-item ${open === i ? "is-open" : ""}`}>
                        <div className="cnt-item-head">
                            <button type="button" className="cnt-item-toggle" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                                <span className="cnt-item-n">{i + 1}</span>
                                <span className="cnt-item-text"><strong>{title(it) || `New ${noun}`}</strong>{sub && <small>{sub(it)}</small>}</span>
                                <span className="cnt-item-edit">{open === i ? "Close" : "Edit"}</span>
                            </button>
                            <span className="cnt-mover">
                                <button type="button" className="cnt-iconbtn" disabled={i === 0} aria-label="Move up" onClick={() => move(i, i - 1)}><Icon name="up" size={15} /></button>
                                <button type="button" className="cnt-iconbtn" disabled={i === items.length - 1} aria-label="Move down" onClick={() => move(i, i + 1)}><Icon name="down" size={15} /></button>
                                <button type="button" className="cnt-iconbtn is-danger" aria-label={`Remove ${title(it) || noun}`}
                                    onClick={() => ask({ title: `Remove “${title(it) || `this ${noun}`}”?`, body: "It disappears from the page after you press Save changes. Press Discard to bring it back.", confirm: "Remove", onConfirm: () => { onChange(items.filter((_, j) => j !== i)); setOpen(null); } })}><Icon name="trash" size={15} /></button>
                            </span>
                        </div>
                        {open === i && <div className="cnt-item-body">{render(it, (p) => patch(i, p), i)}</div>}
                    </li>
                ))}
            </ol>
            <button type="button" className="cnt-add" onClick={() => { onChange([...items, make()]); setOpen(items.length); }}><Icon name="plus" size={16} /> {addLabel}</button>
        </div>
    );
}

/* one collapsible part of the page */
function Part({ id, title, help, icon, state, children }) {
    const { openId, setOpenId, errs } = useCtx();
    const bad = Object.values(errs).filter((x) => x.sec === id).length;
    const open = openId === id;
    return (
        <section className={`cnt-part ${open ? "is-open" : ""}`} id={`part-${id}`}>
            <button type="button" className="cnt-part-head" aria-expanded={open} onClick={() => setOpenId(open ? null : id)}>
                <span className="cnt-part-icon"><Icon name={icon} /></span>
                <span className="cnt-part-text"><strong>{title}</strong><small>{help}</small></span>
                {state === "hidden" && <span className="cnt-pill is-off">Hidden on page</span>}
                {state === "empty" && <span className="cnt-pill is-warn">Nothing to show yet</span>}
                {bad > 0 && <span className="cnt-badge-error" title="Things to fix">{bad}</span>}
                <span className="cnt-chev"><Icon name="chev" /></span>
            </button>
            {open && <div className="cnt-part-body">{children}</div>}
        </section>
    );
}

const Heading3 = ({ children }) => <h3 className="cnt-h3">{children}</h3>;

/* ----------------------------- the six editors ----------------------------- */

/* eyebrow / title / text shared by most sections */
function Intro({ sec, titleHelp }) {
    const { c, put } = useCtx();
    const s = c[sec];
    return (
        <div className="cnt-grid">
            <Field label="Small label above the title" value={s.eyebrow} onChange={(v) => put(sec, { eyebrow: v })} />
            <Field label="Title" help={titleHelp} value={s.title} onChange={(v) => put(sec, { title: v })} />
            <Field label="Short sentence under the title" textarea rows={2} wide value={s.text} onChange={(v) => put(sec, { text: v })} />
        </div>
    );
}

function HeroEditor() {
    const { c, put } = useCtx();
    const h = c.hero;
    const setHeadline = (next) => {
        const old = h.headline || [];
        let hl = h.highlight;
        old.forEach((l, i) => { if (l === h.highlight && next[i] !== undefined && next[i] !== l) hl = next[i]; });
        if (!next.includes(hl)) hl = "";
        put("hero", { headline: next, highlight: hl });
    };
    return (
        <>
            <div className="cnt-grid">
                <Field label="Small label above the headline" value={h.eyebrow} onChange={(v) => put("hero", { eyebrow: v })} />
                <Field label="Which line is blue?" opts={[{ value: "", label: "None" }, ...(h.headline || []).filter(Boolean).map((l) => ({ value: l, label: l }))]} value={h.highlight} onChange={(v) => put("hero", { highlight: v })} />
                <Lines label="Headline" help="Each line shows on its own line." values={h.headline} onChange={setHeadline} errorKey="hero.headline" placeholder="e.g. Let's talk about" />
                <Field label="Short introduction" textarea rows={4} wide value={h.lead} onChange={(v) => put("hero", { lead: v })} />
            </div>
            <Heading3>Two buttons</Heading3>
            <div className="cnt-grid">
                <Field label="First button text" value={h.primary.label} onChange={(v) => put("hero", { primary: { ...h.primary, label: v } })} />
                <Field label="First button goes to" opts={TARGETS} value={h.primary.target} onChange={(v) => put("hero", { primary: { ...h.primary, target: v } })} />
                <Field label="Second button text" value={h.secondary.label} onChange={(v) => put("hero", { secondary: { ...h.secondary, label: v } })} />
                <Field label="Second button goes to" opts={TARGETS} value={h.secondary.target} onChange={(v) => put("hero", { secondary: { ...h.secondary, target: v } })} />
            </div>
            <Heading3>Name tag in the “At a glance” bar</Heading3>
            <div className="cnt-grid">
                <Field label="Short name" value={h.caption.place} onChange={(v) => put("hero", { caption: { ...h.caption, place: v } })} />
                <Field label="Full name" value={h.caption.note} onChange={(v) => put("hero", { caption: { ...h.caption, note: v } })} />
            </div>
            <Heading3>“At a glance” numbers</Heading3>
            <p className="cnt-hint">A number with nothing to show is hidden automatically.</p>
            <Items items={h.stats} noun="number" addLabel="Add a number" onChange={(v) => put("hero", { stats: v })} make={() => ({ count: "", text: "", label: "", note: "" })}
                title={(s) => s.label} sub={(s) => (s.count ? `Counts automatically: ${STAT_SRC.find((o) => o.value === s.count)?.label.toLowerCase()}` : s.text || "Your own text (empty, so hidden)")}
                render={(s, p) => (
                    <div className="cnt-grid">
                        <Field label="Name of the number" value={s.label} placeholder="e.g. typical reply time" onChange={(v) => p({ label: v })} />
                        <Field label="What should it show?" opts={STAT_SRC} value={s.count || "text"} onChange={(v) => p({ count: v === "text" ? "" : v })} />
                        {!s.count && <Field label="Your text" placeholder="e.g. 2 working days" value={s.text} onChange={(v) => p({ text: v })} />}
                        <Field label="Small note under it" wide value={s.note} onChange={(v) => p({ note: v })} />
                    </div>
                )} />
        </>
    );
}

function RoutesEditor() {
    const { c, setTop } = useCtx();
    return (
        <>
            <Heading3>Heading of this part</Heading3>
            <Intro sec="routes" />
            <Heading3>The enquiry types</Heading3>
            <p className="cnt-hint">These become the cards here and the buttons to choose from in the message form.</p>
            <Items items={c.enquiryTypes} noun="enquiry type" addLabel="Add an enquiry type" onChange={(v) => setTop("enquiryTypes", v)}
                make={() => { const id = uid("type"); return { id, anchor: `${id}-enquiry`, title: "", short: "", text: "", includes: [], reply: "", email: "", cta: "Send a message" }; }}
                title={(t) => t.title} sub={(t) => t.text}
                render={(t, p) => (
                    <div className="cnt-grid">
                        <Field label="Title" errorKey={`t.${t.id}.title`} value={t.title} onChange={(v) => p({ title: v })} />
                        <Field label="Short name for the choice button" help="Shown in the message form." value={t.short} onChange={(v) => p({ short: v })} />
                        <Field label="Description" textarea rows={2} wide value={t.text} onChange={(v) => p({ text: v })} />
                        <Lines label="What it covers" help="Shown as bullet points." values={t.includes} onChange={(v) => p({ includes: v })} addLabel="Add a bullet" />
                        <Field label="Button text" errorKey={`t.${t.id}.cta`} value={t.cta} onChange={(v) => p({ cta: v })} />
                        <Field label="Typical reply time (optional)" placeholder="e.g. Within 2 working days" value={t.reply} onChange={(v) => p({ reply: v })} />
                        <Field label="Team email (optional)" errorKey={`t.${t.id}.email`} value={t.email} onChange={(v) => p({ email: v })} />
                    </div>
                )} />
        </>
    );
}

function FormEditor() {
    const { c, put } = useCtx();
    const f = c.form;
    return (
        <>
            <Heading3>Heading of this part</Heading3>
            <Intro sec="form" />
            <div className="cnt-grid">
                <Field label="Which enquiry type is chosen first?" opts={c.enquiryTypes.map((t) => ({ value: t.id, label: t.title || t.id }))} value={f.defaultType} onChange={(v) => put("form", { defaultType: v })} />
                <Field label="Privacy note under the steps" help="Leave empty to hide it." textarea rows={2} wide value={f.note} onChange={(v) => put("form", { note: v })} />
            </div>
            <Heading3>“What happens next” steps</Heading3>
            <div className="cnt-grid"><Field label="Steps title" value={f.stepsTitle} onChange={(v) => put("form", { stepsTitle: v })} /></div>
            <Items items={f.steps} noun="step" addLabel="Add a step" onChange={(v) => put("form", { steps: v })} make={() => ({ title: "", text: "" })} title={(s) => s.title} sub={(s) => s.text}
                render={(s, p, i) => (
                    <div className="cnt-grid">
                        <Field label="Step title" errorKey={`step.${i}.title`} value={s.title} onChange={(v) => p({ title: v })} />
                        <Field label="Step text" textarea rows={2} wide value={s.text} onChange={(v) => p({ text: v })} />
                    </div>
                )} />
            <Heading3>Link to contact details</Heading3>
            <div className="cnt-grid">
                <Field label="Words before the link" value={f.directLabel} onChange={(v) => put("form", { directLabel: v })} />
                <Field label="Link text" value={f.directCta} onChange={(v) => put("form", { directCta: v })} />
            </div>
            <Heading3>After the visitor sends</Heading3>
            <div className="cnt-grid">
                <Field label="“Message sent” title" value={f.successTitle} onChange={(v) => put("form", { successTitle: v })} />
                <Field label="“Message sent” text" textarea rows={2} value={f.successText} onChange={(v) => put("form", { successText: v })} />
                <Field label="If something goes wrong" textarea rows={2} wide value={f.errorText} onChange={(v) => put("form", { errorText: v })} />
            </div>
            <details className="cnt-adv">
                <summary>Names of the form boxes and buttons</summary>
                <div className="cnt-grid">
                    {Object.keys(LABEL_NAMES).map((k) => <Field key={k} label={LABEL_NAMES[k]} value={f.labels[k]} onChange={(v) => put("form", { labels: { ...f.labels, [k]: v } })} />)}
                </div>
            </details>
            <details className="cnt-adv">
                <summary>For the developer</summary>
                <div className="cnt-grid">
                    <Field label="Where messages are sent (Laravel route)" wide placeholder="/coeuas/contact" help="Leave empty to only show the success message (preview mode)." value={c.settings.formEndpoint} onChange={(v) => put("settings", { formEndpoint: v })} />
                </div>
            </details>
        </>
    );
}

function DetailsEditor() {
    const { c, put } = useCtx();
    const d = c.details;
    return (
        <>
            <Heading3>Heading of this part</Heading3>
            <Intro sec="details" />
            <div className="cnt-grid"><Field label="Full name of the centre" wide value={d.organisation} onChange={(v) => put("details", { organisation: v })} /></div>
            <Heading3>Ways to reach you</Heading3>
            <p className="cnt-hint">A row with no value is hidden from the page, so you can fill it in later.</p>
            <Items items={d.channels} noun="contact detail" addLabel="Add a contact detail" onChange={(v) => put("details", { channels: v })} make={() => ({ id: uid("ch"), label: "", kind: "email", value: "", hint: "" })}
                title={(ch) => ch.label} sub={(ch) => ch.value || "Empty, so hidden"}
                render={(ch, p) => (
                    <div className="cnt-grid">
                        <Field label="Name" errorKey={`ch.${ch.id}.label`} placeholder="e.g. General enquiries" value={ch.label} onChange={(v) => p({ label: v })} />
                        <Field label="What kind is it?" opts={KINDS} value={ch.kind} onChange={(v) => p({ kind: v })} />
                        <Field label={ch.kind === "email" ? "Email address" : ch.kind === "phone" ? "Phone number" : ch.kind === "link" ? "Website link" : "Text"} errorKey={`ch.${ch.id}.value`}
                            placeholder={{ email: "name@unimap.edu.my", phone: "+60 4-979 8000", link: "https://", text: "" }[ch.kind]} value={ch.value} onChange={(v) => p({ value: v })} />
                        <Field label="Small note (optional)" value={ch.hint} onChange={(v) => p({ hint: v })} />
                    </div>
                )} />
            <Heading3>Office hours</Heading3>
            <div className="cnt-grid"><Field label="Title of the hours box" value={d.hoursTitle} onChange={(v) => put("details", { hoursTitle: v })} /></div>
            <Items items={d.hours} noun="time" addLabel="Add opening hours" onChange={(v) => put("details", { hours: v })} make={() => ({ day: "", time: "" })} title={(x) => x.day} sub={(x) => x.time}
                render={(x, p, i) => (
                    <div className="cnt-grid">
                        <Field label="Days" placeholder="Monday to Thursday" errorKey={`h.${i}`} value={x.day} onChange={(v) => p({ day: v })} />
                        <Field label="Time" placeholder="8:00 am to 5:00 pm" value={x.time} onChange={(v) => p({ time: v })} />
                    </div>
                )} />
            <details className="cnt-adv">
                <summary>Words used on this part</summary>
                <div className="cnt-grid">
                    <Field label="Message when no details are filled in" textarea rows={2} wide value={d.fallback} onChange={(v) => put("details", { fallback: v })} />
                    <Field label="“Copy” button" value={d.copyLabel} onChange={(v) => put("details", { copyLabel: v })} />
                    <Field label="After copying" value={d.copiedLabel} onChange={(v) => put("details", { copiedLabel: v })} />
                    <Field label="Email button" value={d.openLabels.email} onChange={(v) => put("details", { openLabels: { ...d.openLabels, email: v } })} />
                    <Field label="Phone button" value={d.openLabels.phone} onChange={(v) => put("details", { openLabels: { ...d.openLabels, phone: v } })} />
                    <Field label="Link button" value={d.openLabels.link} onChange={(v) => put("details", { openLabels: { ...d.openLabels, link: v } })} />
                </div>
            </details>
        </>
    );
}

function LocationsEditor() {
    const { c, put } = useCtx();
    const l = c.locations;
    return (
        <>
            <Heading3>Heading of this part</Heading3>
            <Intro sec="locations" />
            <div className="cnt-grid">
                <Field label="Note for visitors (optional)" help="For example: Please bring photo ID to the guard house." textarea rows={2} wide value={l.visitNote} onChange={(v) => put("locations", { visitNote: v })} />
                <Field label="Directions button text" value={l.directionsLabel} onChange={(v) => put("locations", { directionsLabel: v })} />
                <Field label="Title of the tips list" value={l.tipsTitle} onChange={(v) => put("locations", { tipsTitle: v })} />
            </div>
            <Heading3>The places</Heading3>
            <Items items={l.items} noun="place" addLabel="Add a place" onChange={(v) => put("locations", { items: v })} make={() => ({ id: uid("loc"), name: "", role: "", lines: [""], tips: [], embed: "", directions: "" })}
                title={(x) => x.name} sub={(x) => x.role}
                render={(x, p) => (
                    <div className="cnt-grid">
                        <Field label="Name of the place" errorKey={`loc.${x.id}.name`} value={x.name} onChange={(v) => p({ name: v })} />
                        <Field label="What is it?" value={x.role} onChange={(v) => p({ role: v })} />
                        <Lines label="Address" help="One line per row." values={x.lines} onChange={(v) => p({ lines: v })} addLabel="Add an address line" />
                        <Lines label="Good to know (optional)" help="For example: Visitor parking at Block A." values={x.tips} onChange={(v) => p({ tips: v })} addLabel="Add a tip" />
                        <Field label="Map picture" wide errorKey={`loc.${x.id}.embed`} placeholder="Paste the Google Maps embed code here"
                            help="Google Maps → Share → Embed a map → Copy HTML → paste it here. Empty shows a simple marker." value={x.embed} onChange={(v) => p({ embed: cleanEmbed(v) })} />
                        <Field label="Directions link" wide errorKey={`loc.${x.id}.directions`} placeholder="https://maps.app.goo.gl/..." help="Google Maps → Share → Copy link. Empty hides the button." value={x.directions} onChange={(v) => p({ directions: v })} />
                    </div>
                )} />
        </>
    );
}

function FaqEditor() {
    const { c, put } = useCtx();
    return (
        <>
            <Heading3>Heading of this part</Heading3>
            <Intro sec="faq" />
            <Heading3>Questions</Heading3>
            <Items items={c.faq.items} noun="question" addLabel="Add a question" onChange={(v) => put("faq", { items: v })} make={() => ({ id: uid("q"), q: "", a: "" })} title={(x) => x.q} sub={(x) => x.a}
                render={(x, p) => (
                    <div className="cnt-grid">
                        <Field label="Question" wide errorKey={`faq.${x.id}.q`} value={x.q} onChange={(v) => p({ q: v })} />
                        <Field label="Answer" textarea rows={3} wide errorKey={`faq.${x.id}.a`} value={x.a} onChange={(v) => p({ a: v })} />
                    </div>
                )} />
        </>
    );
}

function LayoutEditor() {
    const { c, setTop, ask } = useCtx();
    const list = c.sections;
    const patch = (i, p) => setTop("sections", list.map((x, j) => (j === i ? { ...x, ...p } : x)));
    const move = (i, to) => {
        if (to < 1 || to >= list.length || i === 0) return;
        const a = [...list]; const [x] = a.splice(i, 1); a.splice(to, 0, x);
        setTop("sections", a);
    };
    return (
        <>
            <p className="cnt-hint">Turn parts on or off, change their order, their colour and their name in the menu. A part with nothing in it hides itself.</p>
            <ol className="cnt-items">
                {list.map((s, i) => (
                    <li key={s.id} className="cnt-item is-open">
                        <div className="cnt-item-head">
                            <span className="cnt-item-toggle is-static">
                                <span className="cnt-item-n">{i + 1}</span>
                                <span className="cnt-item-text"><strong>{SEC_NAME[s.id] || s.id}</strong><small>{i === 0 ? "Always first" : s.visible ? "Shown on the page" : "Hidden"}</small></span>
                            </span>
                            <Switch checked={s.visible} label={s.visible ? "Shown" : "Hidden"} onChange={(v) => patch(i, { visible: v })} />
                            {i > 0 && (
                                <span className="cnt-mover">
                                    <button type="button" className="cnt-iconbtn" disabled={i === 1} aria-label="Move up" onClick={() => move(i, i - 1)}><Icon name="up" size={15} /></button>
                                    <button type="button" className="cnt-iconbtn" disabled={i === list.length - 1} aria-label="Move down" onClick={() => move(i, i + 1)}><Icon name="down" size={15} /></button>
                                </span>
                            )}
                        </div>
                        {i > 0 && (
                            <div className="cnt-item-body cnt-grid">
                                <Field label="Name in the menu" errorKey={`sec.${s.id}.label`} value={s.label} onChange={(v) => patch(i, { label: v })} />
                                <Field label="Background colour" opts={TONES} value={s.tone || "dark"} onChange={(v) => patch(i, { tone: v })} />
                                <div className="cnt-field is-wide"><Switch checked={s.nav !== false} label="Show this part in the menu under the banner" onChange={(v) => patch(i, { nav: v })} /></div>
                            </div>
                        )}
                    </li>
                ))}
            </ol>
            <button type="button" className="cnt-add is-small" onClick={() => ask({ title: "Put all the page text back to the start?", body: "Everything you changed on this page returns to the original text. You can still press Discard before saving to undo it.", confirm: "Put back", onConfirm: () => setTop("__reset", null) })}>Put everything back to the starting text</button>
        </>
    );
}

/* ------------------------- live draft preview (right) ------------------------- */

function Preview({ c, device, openKey, onPick }) {
    const [tab, setTab] = useState(0);
    const types = c.enquiryTypes || [];
    const channels = (c.details.channels || []).filter((x) => x.value);
    const hours = c.details.hours || [];
    const locs = c.locations.items || [];
    const faqs = c.faq.items || [];
    const L = c.form.labels;
    const has = hasData(c);
    const list = c.sections.filter((s) => s.visible && has[s.id]);
    const heroSec = list.find((s) => s.id === "hero");
    const rest = list.filter((s) => s.id !== "hero");
    const navList = rest.filter((s) => s.nav !== false);
    const h = c.hero;
    const lines = (Array.isArray(h.headline) ? h.headline : [h.headline]).filter(Boolean);
    const counts = { routes: types.length, locations: locs.length, channels: channels.length };
    const stats = (h.stats || []).map((s) => (s.count ? { ...s, n: counts[s.count] || 0 } : s)).filter((s) => (s.count ? s.n > 0 : !!s.text));
    const loc = locs[Math.min(tab, Math.max(0, locs.length - 1))];
    const current = types.find((t) => t.id === c.form.defaultType) || types[0];
    const mark = (id) => ({ "data-sec": id, "data-tag": openKey === id ? "Editing this part" : "Click to edit", onClick: () => onPick(id) });
    const Head = ({ s }) => (
        <header className="cnp-head">
            {(s.eyebrow || s.title) && <p className="cnp-kicker">{s.eyebrow || s.title}</p>}
            <h2>{s.title}</h2>
            {s.text && <p className="cnp-lede">{s.text}</p>}
        </header>
    );
    const body = {
        routes: () => (
            <>
                <Head s={c.routes} />
                <div className="cnp-cards">
                    {types.map((t) => (
                        <article className="cnp-card" key={t.id}>
                            <h3>{t.title || "Untitled"}</h3>
                            <p>{t.text}</p>
                            {t.includes?.filter(Boolean).length > 0 && <ul>{t.includes.filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>}
                            {(t.reply || t.email) && <dl>{t.reply && <div><dt>{L.replyLabel}</dt><dd>{t.reply}</dd></div>}{t.email && <div><dt>{L.teamLabel}</dt><dd>{t.email}</dd></div>}</dl>}
                            <span className="cnp-btn">{t.cta}</span>
                        </article>
                    ))}
                </div>
            </>
        ),
        form: () => (
            <>
                <Head s={c.form} />
                <div className="cnp-formgrid">
                    <aside>
                        {c.form.steps.length > 0 && <><h3>{c.form.stepsTitle}</h3><ol>{c.form.steps.map((s, i) => <li key={i}><b>{s.title}</b><span>{s.text}</span></li>)}</ol></>}
                        {c.form.note && <p className="cnp-note">{c.form.note}</p>}
                        <p className="cnp-note">{c.form.directLabel} <u>{c.form.directCta}</u></p>
                    </aside>
                    <div className="cnp-card cnp-formcard">
                        <p className="cnp-legend">{L.type}</p>
                        <div className="cnp-pills">{types.map((t) => <span key={t.id} className={current && t.id === current.id ? "is-on" : ""}>{t.short || t.title}</span>)}</div>
                        {current && <div className="cnp-hint"><b>{current.title}</b> {current.text}{current.reply && <em> {L.replyLabel}: {current.reply}</em>}</div>}
                        <div className="cnp-two">{[L.name, L.email, L.phone, L.organisation].map((x) => <label key={x}><span>{x}</span><input readOnly tabIndex={-1} /></label>)}</div>
                        <label><span>{L.subject}</span><input readOnly tabIndex={-1} /></label>
                        <label><span>{L.message}</span><textarea readOnly tabIndex={-1} rows="3" /></label>
                        <span className="cnp-btn">{L.submit}</span>
                    </div>
                </div>
            </>
        ),
        details: () => (
            <>
                <Head s={c.details} />
                {c.details.organisation && <p className="cnp-org">{c.details.organisation}</p>}
                <div className={`cnp-details ${hours.length ? "has-hours" : ""}`}>
                    {channels.length === 0 ? <p className="cnp-empty">{c.details.fallback}</p> : (
                        <ul className="cnp-chan">
                            {channels.map((ch) => (
                                <li key={ch.id || ch.label}>
                                    <small>{ch.label}</small><strong>{ch.value}</strong>{ch.hint && <p>{ch.hint}</p>}
                                    {(ch.kind === "email" || ch.kind === "phone" || ch.kind === "link") && <span className="cnp-chips"><i>{c.details.openLabels?.[ch.kind]}</i>{ch.kind !== "link" && <i>{c.details.copyLabel}</i>}</span>}
                                </li>
                            ))}
                        </ul>
                    )}
                    {hours.length > 0 && <aside className="cnp-card"><h3>{c.details.hoursTitle}</h3><dl>{hours.map((x, i) => <div key={i}><dt>{x.day}</dt><dd>{x.time}</dd></div>)}</dl></aside>}
                </div>
            </>
        ),
        locations: () => (
            <>
                <Head s={c.locations} />
                {locs.length > 1 && <div className="cnp-tabs">{locs.map((x, i) => <span key={x.id} className={tab === i ? "is-on" : ""} onClick={(e) => { e.stopPropagation(); setTab(i); }}>{x.name || "Place"}</span>)}</div>}
                {loc && (
                    <div className="cnp-locgrid">
                        <div className="cnp-card">
                            <h3>{loc.name}</h3>
                            {loc.role && <p className="cnp-role">{loc.role}</p>}
                            {(loc.lines || []).filter(Boolean).map((x, i) => <p key={i}>{x}</p>)}
                            {loc.tips?.filter(Boolean).length > 0 && <div><b>{c.locations.tipsTitle}</b><ul>{loc.tips.filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                            {c.locations.visitNote && <p className="cnp-note">{c.locations.visitNote}</p>}
                            {loc.directions && <span className="cnp-btn">{c.locations.directionsLabel}</span>}
                        </div>
                        <div className="cnp-map">{loc.embed && isUrl(loc.embed) ? <iframe title={loc.name} src={loc.embed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /> : <div className="cnp-pin"><i /><span>{loc.name}</span></div>}</div>
                    </div>
                )}
            </>
        ),
        faq: () => (
            <>
                <Head s={c.faq} />
                <div className="cnp-faq">{faqs.map((f) => <div key={f.id}><b>{f.q}</b><p>{f.a}</p></div>)}</div>
            </>
        ),
    };

    return (
        <div className={`cnp-frame is-${device}`}>
            <div className="cnp">
                {heroSec && (
                    <section className={`cnp-hero ${openKey === "hero" ? "is-edit" : ""}`} {...mark("hero")}>
                        <div className="cnp-wrap">
                            {h.eyebrow && <p className="cnp-eyebrow">{h.eyebrow}</p>}
                            <h1>{lines.map((l, i) => <span key={i} className={l === h.highlight ? "cnp-hl" : ""}>{l}</span>)}</h1>
                            <p className="cnp-herolede">{h.lead}</p>
                            <div className="cnp-herocta"><span className="cnp-btn">{h.primary.label}</span><span className="cnp-btn is-ghost">{h.secondary.label}</span></div>
                            {stats.length > 0 && (
                                <div className="cnp-glance">
                                    <p><span>At a glance</span>{h.caption && <span><b>{h.caption.place}</b> · {h.caption.note}</span>}</p>
                                    <div>{stats.map((s, i) => <div key={i}><strong>{s.count ? s.n : s.text}</strong><span>{s.label}</span>{s.note && <small>{s.note}</small>}</div>)}</div>
                                </div>
                            )}
                        </div>
                    </section>
                )}
                {navList.length > 0 && <nav className="cnp-nav">{navList.map((s) => <span key={s.id} className={openKey === s.id ? "is-on" : ""}>{s.label}</span>)}</nav>}
                {rest.map((s) => body[s.id] && (
                    <section key={s.id} className={`cnp-sec cnp-${s.tone || "dark"} ${openKey === s.id ? "is-edit" : ""}`} {...mark(s.id)}>
                        <div className="cnp-wrap">{body[s.id]()}</div>
                    </section>
                ))}
            </div>
        </div>
    );
}

/* ----------------------------- enquiry inbox ----------------------------- */

function Inbox({ onExport }) {
    const { c, enquiries, setEnquiries, ask, catalog } = useCtx();
    const [type, setType] = useState("all");
    const [q, setQ] = useState("");
    const [status, setStatus] = useState("all");
    const [assignee, setAssignee] = useState("all");
    const [sort, setSort] = useState("newest");
    const [openId, setOpenId] = useState(null);

    const typeOpts = c.enquiryTypes.map((t) => ({ value: t.id, label: t.short || t.title || t.id }));
    const typeName = (id) => typeOpts.find((o) => o.value === id)?.label || id;
    const userName = (id) => catalog.users.find((u) => idEq(u.id, id))?.name || "Unassigned";
    const term = q.trim().toLowerCase();
    const filterOf = (t) => (x) =>
        (t === "all" || x.enquiryType === t) && (status === "all" || x.status === status) &&
        (assignee === "all" || (assignee === "none" ? !x.assignedTo : idEq(x.assignedTo, assignee))) &&
        (!term || `${x.senderName} ${x.senderEmail} ${x.organisation} ${x.subject} ${x.message}`.toLowerCase().includes(term));
    const list = useMemo(() => enquiries.filter(filterOf(type)).sort((a, b) => (sort === "newest" ? -1 : 1) * a.createdAt.localeCompare(b.createdAt)), [enquiries, type, q, status, assignee, sort]); // eslint-disable-line react-hooks/exhaustive-deps
    const counts = { all: enquiries.filter(filterOf("all")).length, ...Object.fromEntries(typeOpts.map((t) => [t.value, enquiries.filter(filterOf(t.value)).length])) };
    const open = enquiries.find((x) => idEq(x.id, openId)) || list[0] || null;

    const change = (id, fn) => setEnquiries((l) => l.map((x) => (idEq(x.id, id) ? fn({ ...x }) : x)));
    const setStatusOf = (id, v) => change(id, (t) => { t.status = v; t.handledAt = v === "replied" || v === "closed" ? t.handledAt || new Date().toISOString() : ""; return t; });
    const assign = (id, v) => change(id, (t) => { t.assignedTo = v === "" ? null : Number(v) || v; if (t.assignedTo && t.status === "new") t.status = "in_progress"; return t; });
    const newCount = enquiries.filter((x) => x.status === "new").length;

    return (
        <div className="cnt-panel">
            <div className="cnt-panel-head">
                <div><h2>Enquiry inbox</h2><p>{newCount} new of {enquiries.length}. You cannot change what the visitor wrote. You choose the status and who looks after it.</p></div>
                <button type="button" className="cnt-btn-small" onClick={() => onExport({ type, status, assignee, q: term, rows: list })}><Icon name="download" size={15} /> Download {list.length} as CSV</button>
            </div>
            <div className="cnt-chips" role="tablist" aria-label="Enquiry type">
                {[{ value: "all", label: "All" }, ...typeOpts].map((t) => <button key={t.value} type="button" role="tab" aria-selected={type === t.value} className={type === t.value ? "is-active" : ""} onClick={() => setType(t.value)}>{t.label} ({counts[t.value] ?? 0})</button>)}
            </div>
            <div className="cnt-toolbar">
                <label className="cnt-search"><Icon name="search" size={16} /><input type="search" value={q} placeholder="Search name, organisation or subject" aria-label="Search enquiries" onChange={(e) => setQ(e.target.value)} /></label>
                <select className="cnt-input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Any status</option>{ENQ_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
                <select className="cnt-input" aria-label="Looked after by" value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="all">Anyone</option><option value="none">Nobody yet</option>{catalog.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                <select className="cnt-input" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
            </div>
            {list.length === 0 ? <p className="cnt-empty">{enquiries.length ? "No enquiries match. Try clearing a filter." : "No enquiries yet. They appear here when someone uses the Contact page."}</p> : (
                <div className="cnt-inbox">
                    <ul className="cnt-rows">
                        {list.map((x) => (
                            <li key={x.id}>
                                <button type="button" className={`cnt-row ${x.status === "new" ? "is-new" : ""} ${open && idEq(open.id, x.id) ? "is-open" : ""}`} onClick={() => setOpenId(x.id)} aria-current={open && idEq(open.id, x.id) ? "true" : undefined}>
                                    <span className="cnt-row-top"><strong>{x.senderName}</strong><small>{timeAgo(x.createdAt)}</small></span>
                                    <span className="cnt-row-sub">{x.subject}</span>
                                    <span className="cnt-row-meta"><span className={`cnt-pill ${STATUS_TONE[x.status]}`}>{ENQ_STATUS.find((s) => s.value === x.status)?.label}</span><span className="cnt-pill is-info">{typeName(x.enquiryType)}</span>{x.assignedTo && <small>{userName(x.assignedTo)}</small>}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    {open && (
                        <article className="cnt-detail" key={open.id}>
                            <div className="cnt-office-top">
                                <span className={`cnt-pill ${STATUS_TONE[open.status]}`}>{ENQ_STATUS.find((s) => s.value === open.status)?.label}</span>
                                <span className="cnt-pill is-info">{typeName(open.enquiryType)}</span>
                                <button type="button" className="cnt-iconbtn is-danger" style={{ marginLeft: "auto" }} aria-label="Delete enquiry"
                                    onClick={() => ask({ title: `Delete “${open.subject}”?`, body: "It moves to Deleted content, where only the Super Admin can restore it.", confirm: "Move to Trash", onConfirm: () => setEnquiries((l) => l.filter((x) => !idEq(x.id, open.id))) })}><Icon name="trash" size={16} /></button>
                            </div>
                            <h3>{open.subject}</h3>
                            <div className="cnt-from">
                                <span><b>{open.senderName}</b>{open.organisation ? `, ${open.organisation}` : ""}</span>
                                <span>{open.senderEmail}</span>
                                <small>Received {when(open.createdAt)}{open.handledAt ? ` · Handled ${when(open.handledAt)}` : ""}</small>
                            </div>
                            <p className="cnt-message">{open.message}</p>
                            <div className="cnt-grid">
                                <Field label="Status" opts={ENQ_STATUS} value={open.status} onChange={(v) => setStatusOf(open.id, v)} />
                                <Field label="Looked after by" opts={[{ value: "", label: "Nobody yet" }, ...catalog.users.map((u) => ({ value: u.id, label: u.name }))]} value={open.assignedTo ?? ""} onChange={(v) => assign(open.id, v)} />
                            </div>
                            <div className="cnt-detail-actions">
                                <a className="cnt-btn-small is-main" href={`mailto:${open.senderEmail}?subject=${encodeURIComponent(`Re: ${open.subject}`)}`} onClick={() => open.status === "new" && setStatusOf(open.id, "in_progress")}><Icon name="mail" size={15} /> Reply by email</a>
                                {open.status !== "replied" && open.status !== "closed" && <button type="button" className="cnt-btn-small" onClick={() => setStatusOf(open.id, "replied")}><Icon name="check" size={15} /> I have replied</button>}
                                {open.status !== "closed" && <button type="button" className="cnt-btn-small" onClick={() => setStatusOf(open.id, "closed")}>Close</button>}
                                {open.status === "closed" && <button type="button" className="cnt-btn-small" onClick={() => setStatusOf(open.id, "in_progress")}>Open again</button>}
                            </div>
                        </article>
                    )}
                </div>
            )}
        </div>
    );
}

const ACTION_TONE = { CREATE: "is-new", UPDATE: "is-info", PUBLISH: "is-ok", DELETE: "is-danger", RESTORE: "is-ok", EXPORT: "is-info" };

function HistoryPanel({ history }) {
    return (
        <div className="cnt-panel">
            <div className="cnt-panel-head"><div><h2>History</h2><p>Every change in Contact and Enquiries, from the audit log.</p></div></div>
            {history.length === 0 && <p className="cnt-empty">Nothing recorded yet.</p>}
            <ol className="cnt-history">
                {history.map((x) => (
                    <li key={x.id}>
                        <span className={`cnt-pill ${ACTION_TONE[x.action] || "is-info"}`}>{x.action}</span>
                        <div><strong>{x.label}</strong><small>{x.user} · {timeAgo(x.at)}</small>
                            {x.changes?.length > 0 && <ul>{x.changes.map((ch, k) => <li key={k}>{ch.field}: {ch.from} → {ch.to}</li>)}</ul>}</div>
                    </li>
                ))}
            </ol>
        </div>
    );
}

/* -------------------------------- the page -------------------------------- */

const PARTS = [
    { id: "hero", title: "Top banner", help: "The big headline, introduction, two buttons and numbers.", icon: "banner", Editor: HeroEditor },
    { id: "routes", title: "Enquiry types", help: "The cards visitors pick from: general, research, training.", icon: "list", Editor: RoutesEditor },
    { id: "form", title: "Message form", help: "The form and the words around it.", icon: "pen", Editor: FormEditor },
    { id: "details", title: "Contact details", help: "Emails, phone numbers and office hours.", icon: "phone", Editor: DetailsEditor },
    { id: "locations", title: "Location", help: "Where to find you, with a map.", icon: "pin", Editor: LocationsEditor },
    { id: "faq", title: "Questions and answers", help: "Short answers to common questions.", icon: "help", Editor: FaqEditor },
    { id: "layout", title: "Page order and colours", help: "Show, hide and reorder the parts.", icon: "sliders", Editor: LayoutEditor },
];

export default function AdminCOEUASContactandEnquaries() {
    const { props, url } = usePage();
    const live = Boolean(props.contact);
    const dialogTitleId = useId();
    const seed = useRef({
        content: merge(defaultContactContent, live ? props.contact.content : {}),
        enquiries: live ? props.contact.enquiries || [] : sampleEnquiries,
        history: live ? props.contact.history || [] : sampleHistory,
    }).current;

    const [saved, setSaved] = useState(() => clone({ content: seed.content, enquiries: seed.enquiries }));
    const [draft, setDraft] = useState(() => clone({ content: seed.content, enquiries: seed.enquiries }));
    const [localHistory, setLocalHistory] = useState(seed.history);
    const history = live ? props.contact.history || [] : localHistory;
    const catalog = { users: [], ...(live ? props.contact.catalog : sampleCatalog) };

    const startTab = props.view === "enquiries" || (url || "").includes("/contact/enquiries") ? "inbox" : "page";
    const [tab, setTab] = useState(startTab);
    const [openId, setOpenId] = useState("hero");
    const [pane, setPane] = useState("edit");
    const [device, setDevice] = useState("wide");
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [toast, setToast] = useState(null);
    const busyRef = useRef(false);
    const stageRef = useRef(null);

    const c = draft.content;
    const contentChanged = !sameJson(draft.content, saved.content);
    const enqChanged = !sameJson(draft.enquiries, saved.enquiries);
    const dirty = contentChanged || enqChanged;
    const all = useMemo(() => validate(c), [c]);
    const errs = submitted ? all : {};
    const totalErrors = Object.keys(all).length;
    const todo = useMemo(() => todoList(c), [c]);
    const has = hasData(c);
    const newCount = draft.enquiries.filter((x) => x.status === "new").length;
    const secState = (id) => { const s = c.sections.find((x) => x.id === id); if (!s) return null; if (!s.visible) return "hidden"; return has[id] ? null : "empty"; };

    useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

    /* keep the preview scrolled to the part being edited */
    useEffect(() => {
        const st = stageRef.current;
        if (!st || tab !== "page") return;
        const el = st.querySelector(`[data-sec="${openId}"]`);
        if (!el) return;
        const top = el.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop;
        st.scrollTo({ top: openId === "hero" ? 0 : Math.max(0, top - 6), behavior: reduced() ? "auto" : "smooth" });
    }, [openId, tab]);

    /* warn before leaving with unsaved changes */
    useEffect(() => {
        const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", beforeUnload);
        const off = router.on("before", (event) => {
            const target = event?.detail?.visit?.url?.pathname || "";
            if (target.startsWith(`${BASE}/contact`)) return undefined;
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and lose them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    const setC = (fn) => setDraft((d) => ({ ...d, content: fn(d.content) }));
    const put = (sec, patch) => setC((x) => ({ ...x, [sec]: { ...x[sec], ...patch } }));
    const setTop = (key, value) => setC((x) => (key === "__reset" ? clone(defaultContactContent) : { ...x, [key]: value }));
    const setEnquiries = (fn) => setDraft((d) => ({ ...d, enquiries: fn(d.enquiries) }));
    const ask = (info) => setDialog(info);
    const finishBusy = () => { setBusy(false); busyRef.current = false; };
    const addHistory = (action, label, changes = []) => setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);

    const pick = (id) => {
        setOpenId(id); setPane("edit");
        setTimeout(() => document.getElementById(`part-${id}`)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }), 80);
    };

    const jumpToFirstError = () => {
        const first = Object.values(all)[0];
        if (!first) return;
        setTab("page"); setPane("edit"); setOpenId(first.sec);
        setTimeout(() => document.querySelector(".cnt-field.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
    };

    const save = () => {
        if (!dirty || busy) return;
        if (contentChanged && totalErrors) {
            setSubmitted(true);
            setToast({ tone: "error", text: `Fix ${totalErrors} thing${totalErrors === 1 ? "" : "s"} first, then press Save again.` });
            jumpToFirstError();
            return;
        }
        setBusy(true); busyRef.current = true;
        const payload = {};
        if (contentChanged) payload.content = draft.content;
        if (enqChanged) payload.enquiries = draft.enquiries;
        const done = () => {
            setSaved(clone(draft)); setSubmitted(false);
            if (!live) addHistory("UPDATE", [contentChanged && "Page content", enqChanged && "Enquiries"].filter(Boolean).join(", "), [{ field: "Saved", from: "Previous version", to: "Updated" }]);
            setToast({ tone: "ok", text: contentChanged ? "Saved. The Contact page is now updated on the website." : "Saved. Your enquiry changes are stored." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, payload, { preserveScroll: true, preserveState: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server did not accept some values. Check the red fields." }); } });
        else setTimeout(done, 350);
    };

    const exportCsv = ({ type, status, assignee, q, rows }) => {
        const a = document.createElement("a");
        if (live) {
            a.href = `${ENDPOINTS.export}?${new URLSearchParams({ type, status, assignee, q })}`;
        } else {
            const names = Object.fromEntries(sampleCatalog.users.map((u) => [u.id, u.name]));
            const typeName = (id) => c.enquiryTypes.find((t) => t.id === id)?.title || id;
            const head = ["Reference", "Received", "Type", "Name", "Email", "Organisation", "Subject", "Status", "Looked after by", "Handled", "Message"];
            const body = rows.map((x) => [x.id, x.createdAt, typeName(x.enquiryType), x.senderName, x.senderEmail, x.organisation, x.subject, ENQ_STATUS.find((s) => s.value === x.status)?.label, names[x.assignedTo] || "", x.handledAt, x.message]);
            a.href = URL.createObjectURL(new Blob([[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
            a.download = `coeuas-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
            addHistory("EXPORT", "Enquiries", [{ field: "Rows", from: "", to: String(rows.length) }]);
        }
        document.body.appendChild(a); a.click(); a.remove();
        setToast({ tone: "ok", text: `Downloading ${rows.length} enquir${rows.length === 1 ? "y" : "ies"}.` });
    };

    useEffect(() => {
        const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { c, put, setTop, errs, ask, openId, setOpenId, enquiries: draft.enquiries, setEnquiries, catalog };
    const changedLabels = [contentChanged && "Page content", enqChanged && "Enquiries"].filter(Boolean);
    const openState = secState(openId);
    const tabs = [["page", "Page content"], ["inbox", "Enquiry inbox"], ["history", "History"]];

    return (
        <Ctx.Provider value={ctx}>
            <div className="coeuas-contact">
                <div className="cnt-heading">
                    <div>
                        <h1>Contact and Enquiries</h1>
                        <p>Edit the Contact page and read the messages people send. The preview on the right shows your changes as you type.</p>
                        <div className="cnt-status">
                            <span className={`cnt-pill ${newCount ? "is-new" : "is-ok"}`}>{newCount} new enquir{newCount === 1 ? "y" : "ies"}</span>
                            {dirty ? <span className="cnt-pill is-warn">Not saved yet</span> : <span className="cnt-pill is-ok">All changes saved</span>}
                            {submitted && totalErrors > 0 && contentChanged && <span className="cnt-pill is-danger">{totalErrors} to fix</span>}
                        </div>
                    </div>
                    <div className="cnt-actions">
                        {live && props.contact.previewUrl && <a className="cnt-btn-outline" href={props.contact.previewUrl} target="_blank" rel="noreferrer"><Icon name="eye" size={16} /> Open saved page</a>}
                        <button type="button" className="cnt-btn-dark" onClick={save} disabled={!dirty || busy}><span className="cnt-btn-icon"><Icon name="save" size={16} /></span> {busy ? "Saving..." : "Save changes"}</button>
                    </div>
                </div>

                {!live && <p className="cnt-note"><Icon name="alert" size={16} /><span>Practice mode. Everything works, but nothing is stored until your controller sends the <b>contact</b> prop.</span></p>}

                <div className="cnt-tabs" role="tablist" aria-label="Contact and Enquiries">
                    {tabs.map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                            {label}
                            {key === "inbox" && newCount > 0 && <span className="cnt-badge">{newCount}</span>}
                            {key === "history" && <span className="cnt-badge">{history.length}</span>}
                            {key === "page" && submitted && contentChanged && totalErrors > 0 && <span className="cnt-badge-error">!</span>}
                        </button>
                    ))}
                </div>

                {tab === "page" && (
                    <div className="cnt-split" data-pane={pane}>
                        <div className="cnt-pane-switch" role="tablist" aria-label="Edit or preview">
                            <button type="button" role="tab" aria-selected={pane === "edit"} className={pane === "edit" ? "is-on" : ""} onClick={() => setPane("edit")}><Icon name="pen" size={15} /> Edit</button>
                            <button type="button" role="tab" aria-selected={pane === "preview"} className={pane === "preview" ? "is-on" : ""} onClick={() => setPane("preview")}><Icon name="eye" size={15} /> Preview</button>
                        </div>

                        <div className="cnt-edit">
                            <ol className="cnt-how" aria-label="How to use this page">
                                <li><b>1</b> Open a part below, or click it in the preview.</li>
                                <li><b>2</b> Type your change. The preview updates at once.</li>
                                <li><b>3</b> Press <i>Save changes</i> to put it on the website.</li>
                            </ol>

                            <div className={`cnt-todo ${todo.length ? "" : "is-done"}`}>
                                {todo.length === 0 ? <p><Icon name="check" size={16} /> Everything on the page is filled in.</p> : (
                                    <>
                                        <p><b>Still to fill in ({todo.length})</b> Empty items are hidden from visitors.</p>
                                        <ul>{todo.slice(0, 5).map((t, i) => <li key={i}><button type="button" onClick={() => pick(t.sec)}>{t.text}</button></li>)}</ul>
                                        {todo.length > 5 && <small>and {todo.length - 5} more</small>}
                                    </>
                                )}
                            </div>

                            {PARTS.map(({ id, title, help, icon, Editor }) => (
                                <Part key={id} id={id} title={title} help={help} icon={icon} state={secState(id)}><Editor /></Part>
                            ))}
                        </div>

                        <aside className="cnt-pv" aria-label="Live draft preview">
                            <div className="cnt-pv-bar">
                                <span className="cnt-live"><i /> Live draft preview</span>
                                <div className="cnt-devices" role="tablist" aria-label="Screen size">
                                    <button type="button" role="tab" aria-selected={device === "wide"} className={device === "wide" ? "is-on" : ""} onClick={() => setDevice("wide")}>Computer</button>
                                    <button type="button" role="tab" aria-selected={device === "phone"} className={device === "phone" ? "is-on" : ""} onClick={() => setDevice("phone")}>Phone</button>
                                </div>
                            </div>
                            {openState && <p className="cnt-pv-note"><Icon name="alert" size={14} /> {openState === "hidden" ? `“${SEC_NAME[openId]}” is hidden, so it is not in the preview. Turn it on in Page order and colours.` : `“${SEC_NAME[openId]}” has nothing in it yet, so it is hidden automatically.`}</p>}
                            <div className="cnt-pv-stage" ref={stageRef}>
                                <Preview c={c} device={device} openKey={openId} onPick={pick} />
                            </div>
                            <p className="cnt-pv-foot">Your draft, not the live website. Press Save changes to publish it.</p>
                        </aside>
                    </div>
                )}

                {tab === "inbox" && <Inbox onExport={exportCsv} />}
                {tab === "history" && <HistoryPanel history={history} />}

                {dirty && (
                    <div className="cnt-savebar" role="region" aria-label="Unsaved changes">
                        <span className="cnt-savebar-text"><i /> {changedLabels.join(" and ")} changed, not saved</span>
                        <div>
                            <button type="button" className="cnt-btn-ghost" disabled={busy} onClick={() => { setDraft(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Your changes were discarded." }); }}>Discard</button>
                            <button type="button" className="cnt-btn-accent" disabled={busy} onClick={save}>{busy ? "Saving..." : "Save changes"}</button>
                        </div>
                    </div>
                )}

                {dialog && (
                    <div className="cnt-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="cnt-dialog cnt-small" role="alertdialog" aria-modal="true" aria-labelledby={dialogTitleId}>
                            <span className="cnt-dialog-icon"><Icon name="alert" size={22} /></span>
                            <h2 id={dialogTitleId}>{dialog.title}</h2>
                            <p>{dialog.body}</p>
                            <div className="cnt-dialog-actions">
                                <button type="button" className="cnt-btn-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="cnt-btn-danger" onClick={() => { dialog.onConfirm(); setDialog(null); }}>{dialog.confirm}</button>
                            </div>
                        </div>
                    </div>
                )}

                {toast && (
                    <div className={`cnt-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} /><span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </div>
        </Ctx.Provider>
    );
}
