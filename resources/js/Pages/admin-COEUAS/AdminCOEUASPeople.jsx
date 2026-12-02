import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import { defaultPeopleContent, photoUrl, IMG } from "../../data/COEUAS-data/peopleContent";
import "../../../css/admin-COEUAS-css/admin-people.css";

/* ====================================================================
   COE-UAS ADMIN → PEOPLE PAGE EDITOR              /admin/coeuas/people

   Editor on the left, LIVE DRAFT PREVIEW on the right.
   Every keystroke updates the preview. The preview follows what you edit:
   open a person and it scrolls to their card, switch tab or click into a
   section and it scrolls to that part of the page.

   The public People page is driven by one object (peopleContent.js →
   defaultPeopleContent), so this editor reads and writes that same object:

     settings     showSlotHints
     sections     order, visible, tone, nav, label
     hero         eyebrow, headline lines, highlight, lead, image, buttons, caption, stats
     ticker       scrolling words
     groups       id, tab, label, tag
     people       ONE list: id, group, name, role, area, bio, topic, tag, photo, supervisor
     supervision  { supervisorGroups: ["fellow"], studentGroups: ["postgrad"] }
     leadership / directory / early / cta   section copy

   Tabs: People · Groups · Hero · Sections · Join us and ticker · History

   SAMPLE MODE (default): starts from defaultPeopleContent, every control works,
   nothing is stored. LIVE MODE: return an Inertia prop named `people`:

   Inertia::render('admin-COEUAS/AdminCOEUASPeople', [
       'people' => [
           'content'    => [...],   // same shape as defaultPeopleContent (send the whole object)
           'history'    => [...],   // audit_logs rows: id, user, action, label, at, changes[]
           'previewUrl' => 'https://...',
       ],
   ]);

   Save:   PUT  /admin/coeuas/people   { content }
   Upload: POST /admin/coeuas/media/upload   (multipart "file"; the controller should
           store it under public/images/coe-uas/people/ and flash back the path)
   Arrays are replaced whole by the public page's merge(), so always send full arrays.
==================================================================== */

const BASE = "/admin/coeuas"; // keep in sync with coeuasRoutes.js
const ENDPOINTS = { save: `${BASE}/people`, upload: `${BASE}/media/upload` };

const TABS = [
    { key: "people", label: "People" },
    { key: "groups", label: "Categories" },
    { key: "hero", label: "Top of page" },
    { key: "sections", label: "Page layout" },
    { key: "join", label: "Bottom of page" },
    { key: "history", label: "History" },
];

/* which part of the public page each tab edits (the preview scrolls there) */
const TAB_SEC = { people: "directory", groups: "directory", hero: "hero", sections: "leadership", join: "cta" };

const TONES = [
    { value: "dark", label: "Dark" },
    { value: "navy", label: "Navy" },
    { value: "light", label: "Light" },
    { value: "blue", label: "Blue" },
];
const STAT_KINDS = [
    { value: "all", label: "Count everyone" },
    { value: "group", label: "Count one group" },
    { value: "value", label: "Fixed number" },
];

const LIMITS = { page: 10, ticker: 14, headline: 3 };
const DRAFT_KEY = "coeuas-people-draft";
const HELP_KEY = "coeuas-people-help";
const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();
let counter = 0;
const uid = (p = "n") => `${p}${Date.now().toString(36)}${(counter += 1)}`;

const sampleHistory = [
    { id: 2, user: "Aisyah Rahman", action: "UPDATE", label: "Hero", at: minsAgo(60 * 6), changes: [{ field: "Headline", from: "Previous", to: "Updated" }] },
    { id: 1, user: "Hafiz Roslan", action: "CREATE", label: "People page", at: minsAgo(60 * 24 * 7), changes: [] },
];

/* ------------------------------- helpers -------------------------------- */

const clone = (v) => JSON.parse(JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const slugify = (s = "") => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const initialsOf = (name = "") => name.split(" ").filter((w) => /^[A-Za-z]/.test(w) && !/\.$/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const isPath = (v) => /^(\/|https?:\/\/|data:|blob:)/.test(v) || /^[\w\-./]+\.(jpe?g|png|webp|avif|gif|svg)$/i.test(v);
const isHref = (v) => /^(\/|https?:\/\/|mailto:|#)/.test(v);
const move = (list, from, to) => {
    if (to < 0 || to >= list.length) return;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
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

function useMedia(query) {
    const [match, setMatch] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
    useEffect(() => {
        const mq = window.matchMedia(query);
        const on = () => setMatch(mq.matches);
        on();
        mq.addEventListener("change", on);
        return () => mq.removeEventListener("change", on);
    }, [query]);
    return match;
}

/* the sections a visitor can jump to from the hero button */
const NAV_TARGETS = ["leadership", "directory", "early", "cta"];

const blankPerson = (name, group) => ({ id: uid("p"), group, name, role: "", area: "", bio: "", topic: "", tag: "", photo: "" });

/* who supervises whom: groups of supervisors (research fellows) and groups of students (postgraduates) */
const DEFAULT_SUP = { supervisorGroups: ["fellow"], studentGroups: ["postgrad"] };
const supOf = (c) => ({ ...DEFAULT_SUP, ...(c.supervision || {}) });

/* adds the supervision settings; in sample mode it also hands out example supervisors */
const prepare = (content, demo) => {
    const x = clone(content);
    x.supervision = supOf(x);
    if (demo && !x.people.some((p) => p.supervisor)) {
        const fellows = x.people.filter((p) => x.supervision.supervisorGroups.includes(p.group));
        x.people.filter((p) => x.supervision.studentGroups.includes(p.group)).forEach((p, k) => { if (fellows.length) p.supervisor = fellows[k % fellows.length].id; });
    }
    return x;
};

/* ------------------------------ validation ------------------------------- */
/* Keys: g.<id>.<field>, p.<id>.<field>, hero.<field>, hero.stat.<i>.<field>, s.<id>.<field>, cta.<field>, cta.<id>.<field>, lead.group, early.groups */

function validate(c) {
    const e = {};
    const need = (key, value, msg) => { if (!String(value ?? "").trim()) e[key] = msg; };

    const gIds = new Set();
    c.groups.forEach((g) => {
        need(`g.${g.id}.id`, g.id, "Give the group an id.");
        if (gIds.has(g.id)) e[`g.${g.id}.id`] = "Another group already uses this id.";
        gIds.add(g.id);
        need(`g.${g.id}.tab`, g.tab, "Write the filter button label.");
        need(`g.${g.id}.label`, g.label, "Write the full title.");
    });

    const pIds = new Set();
    c.people.forEach((p) => {
        const k = (f) => `p.${p.id}.${f}`;
        need(k("name"), p.name, "Write the person's name.");
        need(k("role"), p.role, "Write the role shown on the card.");
        need(k("id"), p.id, "Add an id for the profile link.");
        if (p.id && pIds.has(p.id)) e[k("id")] = "Another person already uses this id.";
        pIds.add(p.id);
        if (!gIds.has(p.group)) e[k("group")] = "Choose a category from the list.";
        if (p.photo && !isPath(p.photo)) e[k("photo")] = "Use a file name like leadership/1.jpg, a path or a full link.";
    });

    const sup = supOf(c);
    if ([...sup.supervisorGroups, ...sup.studentGroups].some((g) => !gIds.has(g))) e["sup.groups"] = "One of the supervision groups no longer exists.";
    else if (sup.supervisorGroups.some((g) => sup.studentGroups.includes(g))) e["sup.groups"] = "A group cannot be both supervisors and students.";
    c.people.forEach((p) => {
        if (p.supervisor && sup.studentGroups.includes(p.group)) {
            const sv = c.people.find((x) => x.id === p.supervisor);
            if (!sv || !sup.supervisorGroups.includes(sv.group)) e[`p.${p.id}.supervisor`] = "Choose a supervisor from the list.";
        }
    });

    need("hero.headline", c.hero.headline.filter((l) => l.trim()).join(""), "Add at least one headline line.");
    if (c.hero.highlight && !c.hero.headline.includes(c.hero.highlight)) e["hero.highlight"] = "The highlight must match one headline line exactly.";
    need("hero.lead", c.hero.lead, "Write the short intro under the headline.");
    need("hero.primary.label", c.hero.primary.label, "Write the button label.");
    need("hero.secondary.label", c.hero.secondary.label, "Write the button label.");
    if (!isHref(c.hero.secondary.href || "")) e["hero.secondary.href"] = "Start with / or https://";
    if (c.hero.image && !isPath(c.hero.image)) e["hero.image"] = "Use a file name, a path or a full link.";
    c.hero.stats.forEach((s, i) => {
        need(`hero.stat.${i}.label`, s.label, "Write the label.");
        if (s.group && !gIds.has(s.group)) e[`hero.stat.${i}.group`] = "Choose a category from the list.";
        if (!s.all && !s.group && (s.value === "" || s.value === undefined || Number.isNaN(Number(s.value)) || Number(s.value) < 0)) e[`hero.stat.${i}.value`] = "Enter a number from 0 up.";
    });

    if (!gIds.has(c.leadership.group)) e["lead.group"] = "Choose a category from the list.";
    need("lead.title", c.leadership.title, "Write the section title.");
    need("dir.title", c.directory.title, "Write the section title.");
    need("early.title", c.early.title, "Write the section title.");
    if (c.early.groups.some((g) => !gIds.has(g))) e["early.groups"] = "One of the selected groups no longer exists.";

    c.sections.forEach((s) => need(`s.${s.id}.label`, s.label, "Write the menu label."));

    need("cta.title", c.cta.title, "Write the title.");
    c.cta.items.forEach((it) => {
        need(`cta.${it.id}.title`, it.title, "Write the title.");
        if (!isHref(it.href || "")) e[`cta.${it.id}.href`] = "Start with / or https://";
    });
    if (c.ticker.length > LIMITS.ticker) e.ticker = `Keep the ticker to ${LIMITS.ticker} words or fewer.`;
    return e;
}

/* plain-words place of a problem, for the "things to fix" list */
const whereOf = (k, c) => {
    const [a, id] = k.split(".");
    if (a === "p") return `Person: ${c.people.find((x) => x.id === id)?.name || "New person"}`;
    if (a === "g") return `Category: ${c.groups.find((x) => x.id === id)?.label || "New category"}`;
    if (a === "hero") return "Top of page";
    if (a === "cta") return "Bottom of page";
    if (a === "ticker") return "Scrolling words";
    if (a === "sup") return "Who supervises whom";
    return "Page layout";
};

const TAB_OF_KEY = (k) => {
    const p = k.split(".")[0];
    if (p === "p") return "people";
    if (p === "g" || p === "sup") return "groups";
    if (p === "hero") return "hero";
    if (p === "lead" || p === "dir" || p === "early" || p === "s") return "sections";
    return "join";
};

/* -------------------------------- icons ---------------------------------- */

function Icon({ name, size = 18 }) {
    const p = {
        plus: <path d="M12 5v14M5 12h14" />,
        trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
        up: <path d="m6 14 6-6 6 6" />,
        down: <path d="m6 10 6 6 6-6" />,
        eye: (<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
        eyeoff: (<><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.5 6.5A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4-.9" /></>),
        save: (<><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8M8 21v-7h8v7" /></>),
        upload: <path d="M12 16V4m0 0-4 4m4-4 4 4M4 20h16" />,
        alert: (<><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17h.01" /></>),
        check: <path d="m5 12 5 5 9-10" />,
        close: <path d="M18 6 6 18M6 6l12 12" />,
        image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>),
        search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
        reset: <path d="M4 4v6h6M4.5 10A8 8 0 1 1 6 17" />,
        external: <path d="M14 4h6v6M20 4 10 14M18 14v6H4V6h6" />,
        undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
        redo: <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />,
        help: (<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" /></>),
    }[name];
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {p}
        </svg>
    );
}

/* ------------------------------ small parts ------------------------------ */

const Ctx = createContext(null);
const useCtx = () => useContext(Ctx);

function Field({ label, errorKey, value, onChange, textarea, hint, placeholder, type = "text", rows = 3, min, readOnly }) {
    const { errors } = useCtx();
    const errId = useId();
    const error = errorKey ? errors[errorKey] : null;
    const Tag = textarea ? "textarea" : "input";
    return (
        <label className={`cp-field ${error ? "has-error" : ""}`}>
            <span className="cp-field-top"><span>{label}</span></span>
            <Tag
                className="cp-input"
                type={textarea ? undefined : type}
                rows={textarea ? rows : undefined}
                min={type === "number" ? min : undefined}
                value={value ?? ""}
                placeholder={placeholder}
                readOnly={readOnly}
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? errId : undefined}
                onChange={(e) => onChange(e.target.value)}
            />
            {hint && !error && <em className="cp-hint">{hint}</em>}
            {error && <em className="cp-error" id={errId}><Icon name="alert" size={13} /> {error}</em>}
        </label>
    );
}

function Select({ label, value, options, onChange, errorKey, empty, hint }) {
    const { errors } = useCtx();
    const error = errorKey ? errors[errorKey] : null;
    return (
        <label className={`cp-field ${error ? "has-error" : ""}`}>
            <span className="cp-field-top"><span>{label}</span></span>
            <select className="cp-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
                {empty && <option value="">{empty}</option>}
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {hint && !error && <em className="cp-hint">{hint}</em>}
            {error && <em className="cp-error"><Icon name="alert" size={13} /> {error}</em>}
        </label>
    );
}

function Switch({ checked, onChange, label, disabled, title }) {
    return (
        <label className={`cp-switch ${disabled ? "is-disabled" : ""}`} title={title}>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
            <i aria-hidden="true" />
            {label && <span>{label}</span>}
        </label>
    );
}

function Mover({ index, count, onMove, onDelete, deleteLabel, noMove, noDelete, deleteDisabled, deleteTitle }) {
    return (
        <div className="cp-mover">
            {!noMove && <button type="button" className="cp-iconbtn" disabled={index === 0} onClick={() => onMove(index - 1)} aria-label="Move up"><Icon name="up" size={16} /></button>}
            {!noMove && <button type="button" className="cp-iconbtn" disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label="Move down"><Icon name="down" size={16} /></button>}
            {!noDelete && <button type="button" className="cp-iconbtn is-danger" disabled={deleteDisabled} title={deleteTitle} onClick={onDelete} aria-label={deleteLabel}><Icon name="trash" size={16} /></button>}
        </div>
    );
}

function SearchBox({ value, onChange, placeholder }) {
    return (
        <label className="cp-search">
            <Icon name="search" size={16} />
            <input type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
        </label>
    );
}

function PanelHead({ title, text, children }) {
    return (
        <div className="cp-panel-head">
            <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
            {children}
        </div>
    );
}

/* focusSec: when you click into this block, the live preview scrolls to that part of the page */
function Block({ title, text, children, action, focusSec }) {
    const { setFocus } = useCtx();
    return (
        <section className="cp-block" data-block={focusSec} onFocusCapture={focusSec ? () => setFocus({ sec: focusSec }) : undefined}>
            <div className="cp-block-head">
                <div><h3>{title}</h3>{text && <p className="cp-block-text">{text}</p>}</div>
                {action}
            </div>
            {children}
        </section>
    );
}

/* a small thumbnail for a photo path */
function Thumb({ photo, name, big }) {
    const src = photoUrl({ photo });
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [src]);
    return (
        <span className={`cp-avatar ${big ? "is-big" : ""}`}>
            {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : initialsOf(name)}
        </span>
    );
}

/* photo: drag and drop, or press a button */
function PhotoField({ value, onChange, name, errorKey }) {
    const { errors, upload } = useCtx();
    const ref = useRef(null);
    const [over, setOver] = useState(false);
    const error = errors[errorKey];
    const pick = (f) => { if (f && f.type.startsWith("image/")) upload(f, onChange); };
    return (
        <div className={`cp-field ${error ? "has-error" : ""}`}>
            <span className="cp-field-top"><span>Photo</span></span>
            <div
                className={`cp-drop ${over ? "is-over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
            >
                <Thumb photo={value} name={name} big />
                <div className="cp-drop-text">
                    <strong>{value ? "Photo added" : "No photo yet"}</strong>
                    <small>Drag a photo here, or press the button. A square photo of the face works best.</small>
                </div>
                <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
                <button type="button" className="cp-btn-small" onClick={() => ref.current?.click()}><Icon name="upload" size={14} /> {value ? "Change photo" : "Choose photo"}</button>
                {value && <button type="button" className="cp-btn-small" onClick={() => onChange("")}><Icon name="close" size={14} /> Remove</button>}
            </div>
            <details className="cp-adv">
                <summary>Advanced: type a file name instead</summary>
                <input className="cp-input" value={value || ""} placeholder="leadership/1.jpg" aria-label="Photo file name" onChange={(e) => onChange(e.target.value.trim())} />
                <em className="cp-hint">Photos are kept in {IMG}</em>
            </details>
            {error && <em className="cp-error"><Icon name="alert" size={13} /> {error}</em>}
        </div>
    );
}

/* ------------------------------ 1. people ------------------------------ */

/* a research fellow's own postgraduate students */
function SupervisedList({ p }) {
    const { c, edit } = useCtx();
    const sup = supOf(c);
    const [pick, setPick] = useState("");
    const nameOf = (id) => c.people.find((x) => x.id === id)?.name;
    const mine = c.people.filter((x) => x.supervisor === p.id);
    const free = c.people.filter((x) => sup.studentGroups.includes(x.group) && x.supervisor !== p.id);
    const assign = (id, to) => edit((d) => {
        const s = d.people.find((x) => x.id === id);
        if (!s) return;
        if (to) s.supervisor = to; else delete s.supervisor;
    });
    return (
        <div className="cp-sup">
            <div className="cp-block-head">
                <div>
                    <h3>Postgraduate students ({mine.length})</h3>
                    <p className="cp-block-text">Students supervised by {p.name || "this person"}. Each student has one supervisor, so adding one here moves them from their current supervisor.</p>
                </div>
            </div>
            <div className="cp-sup-add">
                <label className="cp-field">
                    <span className="cp-field-top"><span>Add a student</span></span>
                    <select className="cp-input" value={pick} onChange={(e) => setPick(e.target.value)} disabled={free.length === 0}>
                        <option value="">{free.length ? "Choose a student…" : "No other students to add"}</option>
                        {free.map((x) => <option key={x.id} value={x.id}>{x.name || "Unnamed"}{x.supervisor ? ` (now with ${nameOf(x.supervisor) || "another supervisor"})` : " (no supervisor)"}</option>)}
                    </select>
                </label>
                <button type="button" className="cp-btn-small" disabled={!pick} onClick={() => { assign(pick, p.id); setPick(""); }}><Icon name="plus" size={15} /> Add</button>
            </div>
            {mine.length === 0 && <p className="cp-empty">No postgraduate students. That is fine, not every researcher has one.</p>}
            <ul className="cp-list">
                {mine.map((s) => (
                    <li key={s.id} className="cp-suprow">
                        <Thumb photo={s.photo} name={s.name} />
                        <span className="cp-suprow-text"><strong>{s.name || "Unnamed"}</strong><small>{s.role}{s.topic ? ` · ${s.topic}` : s.area ? ` · ${s.area}` : ""}</small></span>
                        <button type="button" className="cp-iconbtn is-danger" aria-label={`Remove ${s.name || "student"} from this supervisor`} onClick={() => assign(s.id, "")}><Icon name="close" size={15} /></button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function PeopleTab() {
    const { c, edit, errors, askDelete, openNew, setFocus, openId, setOpenId } = useCtx();
    const [q, setQ] = useState("");
    const [group, setGroup] = useState("all");
    const [shown, setShown] = useState(LIMITS.page);

    const counts = useMemo(() => {
        const m = { all: c.people.length };
        c.people.forEach((p) => { m[p.group] = (m[p.group] || 0) + 1; });
        return m;
    }, [c.people]);

    const term = q.trim().toLowerCase();
    const rows = c.people.map((p, i) => ({ p, i })).filter(({ p }) => (group === "all" || p.group === group) && (!term || `${p.name} ${p.role} ${p.area}`.toLowerCase().includes(term)));
    const groupOptions = c.groups.map((g) => ({ value: g.id, label: g.label }));
    /* a card opened from the preview or the "fix it" list must be visible and in view */
    useEffect(() => {
        if (!openId) return undefined;
        if (!rows.some(({ p }) => p.id === openId)) { setQ(""); setGroup("all"); setShown(Math.max(LIMITS.page, c.people.length)); }
        const t = setTimeout(() => document.querySelector(`[data-person="${CSS.escape(openId)}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 160);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openId]);
    const errorsOf = (id) => Object.keys(errors).filter((k) => k.startsWith(`p.${id}.`)).length;
    const isLeader = (p) => p.group === c.leadership.group;
    const isEarly = (p) => c.early.groups.includes(p.group);
    const sup = supOf(c);
    const isSup = (p) => sup.supervisorGroups.includes(p.group);
    const isStu = (p) => sup.studentGroups.includes(p.group);
    const supOptions = c.people.filter(isSup).map((x) => ({ value: x.id, label: x.name || "Unnamed" }));
    const nameById = (id) => c.people.find((x) => x.id === id)?.name;
    const studentsOf = (id) => c.people.filter((x) => x.supervisor === id);

    return (
        <div className="cp-panel">
            <PanelHead title="People" text={`${c.people.length} people. Press a name to open it and change anything. To add someone new, press “Add a person”.`}>
                <button type="button" className="cp-btn-big" onClick={openNew} disabled={c.groups.length === 0}><Icon name="plus" size={18} /> Add a person</button>
            </PanelHead>
            {c.groups.length === 0 && <p className="cp-empty">Add a category first (Categories tab).</p>}

            <div className="cp-toolbar is-two">
                <SearchBox value={q} onChange={(v) => { setQ(v); setShown(LIMITS.page); }} placeholder="Search name, role or area" />
                <select className="cp-input" aria-label="Category" value={group} onChange={(e) => { setGroup(e.target.value); setShown(LIMITS.page); }}>
                    <option value="all">All categories ({counts.all})</option>
                    {c.groups.map((g) => <option key={g.id} value={g.id}>{g.label} ({counts[g.id] || 0})</option>)}
                </select>
            </div>

            {rows.length === 0 && <p className="cp-empty">No one matches these filters.</p>}
            <ol className="cp-list">
                {rows.slice(0, shown).map(({ p, i }) => {
                    const open = openId === p.id;
                    const bad = errorsOf(p.id);
                    const upd = (patch) => edit((d) => { Object.assign(d.people[i], patch); });
                    const changeGroup = (v) => edit((d) => {
                        const me = d.people[i];
                        const wasSup = sup.supervisorGroups.includes(me.group);
                        me.group = v;
                        if (!sup.studentGroups.includes(v)) delete me.supervisor;
                        if (wasSup && !sup.supervisorGroups.includes(v)) d.people.forEach((x) => { if (x.supervisor === me.id) delete x.supervisor; });
                    });
                    const changeId = (v) => {
                        const next = slugify(v);
                        edit((d) => { const old = d.people[i].id; d.people[i].id = next; d.people.forEach((x) => { if (x.supervisor === old) x.supervisor = next; }); });
                        setOpenId(next);
                        setFocus({ sec: "directory", person: next });
                    };
                    return (
                        <li key={p.id} className="cp-card" data-person={p.id} onFocusCapture={() => open && setFocus({ sec: "directory", person: p.id })}>
                            <div className="cp-card-top">
                                <button type="button" className="cp-toggle" aria-expanded={open} onClick={() => { setOpenId(open ? null : p.id); if (!open) setFocus({ sec: "directory", person: p.id }); }}>
                                    <Thumb photo={p.photo} name={p.name} />
                                    <span className="cp-toggle-text"><strong>{p.name || "New person"}</strong><small>{p.role || "No role yet"}{p.area ? ` · ${p.area}` : ""}</small></span>
                                    <Icon name={open ? "up" : "down"} size={17} />
                                </button>
                                {bad > 0 && <span className="cp-badge-error">{bad}</span>}
                                <span className="cp-pill is-info">{c.groups.find((g) => g.id === p.group)?.tab || "No group"}</span>
                                {isLeader(p) && <span className="cp-pill is-new">Big card</span>}
                                {isSup(p) && <span className={`cp-pill ${studentsOf(p.id).length ? "is-ok" : "is-off"}`}>{studentsOf(p.id).length ? `${studentsOf(p.id).length} student${studentsOf(p.id).length === 1 ? "" : "s"}` : "No students"}</span>}
                                {isStu(p) && <span className={`cp-pill ${p.supervisor ? "is-off" : "is-warn"}`}>{p.supervisor ? `Supervisor: ${nameById(p.supervisor) || "?"}` : "No supervisor"}</span>}
                                <Mover index={i} count={c.people.length} deleteLabel={`Delete ${p.name || "person"}`}
                                    onMove={(to) => edit((d) => move(d.people, i, to))}
                                    onDelete={() => askDelete({ what: p.name || "this person", note: isSup(p) && studentsOf(p.id).length ? "Their students will be left without a supervisor." : undefined, onConfirm: () => edit((d) => { const gone = d.people[i].id; d.people.splice(i, 1); d.people.forEach((x) => { if (x.supervisor === gone) delete x.supervisor; }); }) })} />
                            </div>
                            {open && (
                                <div className="cp-card-body">
                                    <div className="cp-grid-2">
                                        <Field label="Name" errorKey={`p.${p.id}.name`} value={p.name} onChange={(v) => upd({ name: v })} />
                                        <Select label="Category" value={p.group} errorKey={`p.${p.id}.group`} empty="Choose a category" options={groupOptions} onChange={changeGroup} />
                                    </div>
                                    <div className="cp-grid-2">
                                        <Field label="Role" errorKey={`p.${p.id}.role`} value={p.role} hint="Shown under the name" onChange={(v) => upd({ role: v })} />
                                        <Field label="Research area" value={p.area} hint="Shown as a small label on cards" onChange={(v) => upd({ area: v })} />
                                    </div>
                                    {isLeader(p) && <Field label="Short bio" textarea rows={3} value={p.bio} hint="Shown on the big leadership card" onChange={(v) => upd({ bio: v })} />}
                                    {isEarly(p) && (
                                        <div className="cp-grid-2">
                                            <Field label="Topic" value={p.topic} hint="Shown on the Next generation rail. Falls back to the area." onChange={(v) => upd({ topic: v })} />
                                            <Field label="Chip text" value={p.tag} hint="For example PhD or Master's. Falls back to the group tag." onChange={(v) => upd({ tag: v })} />
                                        </div>
                                    )}
                                    {isStu(p) && <Select label="Supervisor" value={p.supervisor} errorKey={`p.${p.id}.supervisor`} empty="No supervisor yet" options={supOptions} hint="The research fellow who supervises this student." onChange={(v) => upd({ supervisor: v })} />}
                                    {isSup(p) && <SupervisedList p={p} />}
                                    <PhotoField value={p.photo} name={p.name} errorKey={`p.${p.id}.photo`} onChange={(v) => upd({ photo: v })} />
                                    <div className="cp-grid-2">
                                        <details className="cp-adv"><summary>Advanced: profile link (most people never need this)</summary><Field label="Profile id" errorKey={`p.${p.id}.id`} value={p.id} hint={`Profile link: /people/member/${p.id || "…"}. Changing it breaks old links.`} onChange={changeId} /></details>
                                    </div>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ol>
            {rows.length > shown && <button type="button" className="cp-btn-outline cp-more" onClick={() => setShown((n) => n + LIMITS.page)}>Show more ({rows.length - shown} left)</button>}
        </div>
    );
}

/* ------------------------------ 2. groups ------------------------------ */

function GroupsTab() {
    const { c, edit, askDelete, errors } = useCtx();
    const sup = supOf(c);
    const countOf = (id) => c.people.filter((p) => p.group === id).length;

    const rename = (i, next) => edit((d) => {
        const old = d.groups[i].id;
        d.groups[i].id = next;
        d.people.forEach((p) => { if (p.group === old) p.group = next; });
        if (d.leadership.group === old) d.leadership.group = next;
        d.early.groups = d.early.groups.map((g) => (g === old ? next : g));
        const sp = supOf(d);
        d.supervision = { ...sp, supervisorGroups: sp.supervisorGroups.map((g) => (g === old ? next : g)), studentGroups: sp.studentGroups.map((g) => (g === old ? next : g)) };
        d.hero.stats.forEach((s) => { if (s.group === old) s.group = next; });
    });

    return (
        <div className="cp-panel">
            <PanelHead title="Categories" text="A category is the group a person belongs to, like Research Fellow or Postgraduate Student. Categories become the filter buttons on the page. A category that still has people in it cannot be deleted, so move the people first.">
                <button type="button" className="cp-btn-small" onClick={() => edit((d) => { d.groups.push({ id: uid("g"), tab: "", label: "", tag: "" }); })}><Icon name="plus" size={15} /> Add category</button>
            </PanelHead>
            {c.groups.length === 0 && <p className="cp-empty">No categories yet.</p>}
            <ol className="cp-list">
                {c.groups.map((g, i) => {
                    const n = countOf(g.id);
                    return (
                        <li key={g.id} className="cp-card">
                            <div className="cp-card-top">
                                <span className="cp-no">{i + 1}</span>
                                <strong>{g.label || "New category"}</strong>
                                <span className="cp-pill">{n} {n === 1 ? "person" : "people"}</span>
                                <Mover index={i} count={c.groups.length} deleteLabel={`Delete ${g.label || "group"}`} deleteDisabled={n > 0} deleteTitle={n > 0 ? "Move its people first" : undefined}
                                    onMove={(to) => edit((d) => move(d.groups, i, to))}
                                    onDelete={() => askDelete({ what: g.label || "this category", note: c.leadership.group === g.id || c.early.groups.includes(g.id) ? "It is also used by a section; that section will need a new group." : undefined, onConfirm: () => edit((d) => { d.groups.splice(i, 1); d.early.groups = d.early.groups.filter((x) => x !== g.id); const sp = supOf(d); d.supervision = { ...sp, supervisorGroups: sp.supervisorGroups.filter((x) => x !== g.id), studentGroups: sp.studentGroups.filter((x) => x !== g.id) }; }) })} />
                            </div>
                            <div className="cp-grid-2">
                                <Field label="Filter button label" errorKey={`g.${g.id}.tab`} value={g.tab} hint="Short, for example Research Fellows" onChange={(v) => edit((d) => { d.groups[i].tab = v; })} />
                                <Field label="Full title" errorKey={`g.${g.id}.label`} value={g.label} hint="For example Research Fellow" onChange={(v) => edit((d) => { d.groups[i].label = v; })} />
                            </div>
                            <div className="cp-grid-2">
                                <Field label="Rail chip" value={g.tag} hint="Tiny label on the Next generation rail" onChange={(v) => edit((d) => { d.groups[i].tag = v; })} />
                                <details className="cp-adv"><summary>Advanced: category id (most people never need this)</summary><Field label="Category id" errorKey={`g.${g.id}.id`} value={g.id} hint="Used inside the website. People and sections follow if you change it." onChange={(v) => rename(i, slugify(v))} /></details>
                            </div>
                        </li>
                    );
                })}
            </ol>

            <Block title="Who supervises whom?" focusSec="directory" text="Each research fellow has their own postgraduate students, and some have none. Tick the categories that supervise and the categories that are supervised. Then open a person on the People tab to pick their supervisor or see their students.">
                <div className="cp-grid-2">
                    {[["supervisorGroups", "Categories that supervise"], ["studentGroups", "Categories that are supervised"]].map(([key, label]) => (
                        <fieldset key={key} className={`cp-fieldset ${errors["sup.groups"] ? "has-error" : ""}`}>
                            <legend>{label}</legend>
                            <div className="cp-checks">
                                {c.groups.map((g) => (
                                    <label key={g.id} className="cp-check">
                                        <input type="checkbox" checked={sup[key].includes(g.id)} onChange={(e) => edit((d) => { const sp = supOf(d); d.supervision = { ...sp, [key]: e.target.checked ? [...sp[key], g.id] : sp[key].filter((x) => x !== g.id) }; })} />
                                        <span>{g.label}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    ))}
                </div>
                {errors["sup.groups"] && <em className="cp-error"><Icon name="alert" size={13} /> {errors["sup.groups"]}</em>}
            </Block>
        </div>
    );
}

/* ------------------------------- 3. hero ------------------------------- */

function HeroTab() {
    const { c, edit } = useCtx();
    const h = c.hero;
    const set = (patch) => edit((d) => { Object.assign(d.hero, patch); });
    const stats = h.stats.map((s, i) => ({ s, i }));
    const groupOptions = c.groups.map((g) => ({ value: g.id, label: g.label }));
    const targets = NAV_TARGETS.map((id) => ({ value: id, label: c.sections.find((s) => s.id === id)?.label || id }));

    const kindOf = (s) => (s.all ? "all" : s.group ? "group" : "value");
    const setKind = (i, kind) => edit((d) => {
        const s = d.hero.stats[i];
        const base = { label: s.label, note: s.note, suffix: s.suffix || "" };
        d.hero.stats[i] = kind === "all" ? { ...base, all: true } : kind === "group" ? { ...base, group: d.groups[0]?.id || "" } : { ...base, value: 0 };
    });
    const countFor = (s) => (s.all ? c.people.length : s.group ? c.people.filter((p) => p.group === s.group).length : Number(s.value) || 0);

    return (
        <div className="cp-panel">
            <PanelHead title="Hero" text="The big opening block at the top of the People page." />

            <Block title="Headline" focusSec="hero" text="Each line sits on its own row. One line can be highlighted in colour.">
                <div className="cp-stack">
                    <Field label="Small label above the headline" value={h.eyebrow} onChange={(v) => set({ eyebrow: v })} />
                    <ol className="cp-list">
                        {h.headline.map((l, k) => (
                            <li key={k} className="cp-row">
                                <span className="cp-no">{k + 1}</span>
                                <div className="cp-row-main">
                                    <Field label={`Line ${k + 1}`} value={l} onChange={(v) => edit((d) => { const was = d.hero.headline[k]; d.hero.headline[k] = v; if (d.hero.highlight === was) d.hero.highlight = v; })} />
                                </div>
                                <Mover index={k} count={h.headline.length} deleteLabel={`Delete line ${k + 1}`} deleteDisabled={h.headline.length <= 1}
                                    onMove={(to) => edit((d) => move(d.hero.headline, k, to))}
                                    onDelete={() => edit((d) => { const [gone] = d.hero.headline.splice(k, 1); if (d.hero.highlight === gone) d.hero.highlight = ""; })} />
                            </li>
                        ))}
                    </ol>
                    <div className="cp-inline">
                        <button type="button" className="cp-btn-small" disabled={h.headline.length >= LIMITS.headline} onClick={() => edit((d) => { d.hero.headline.push(""); })}><Icon name="plus" size={15} /> Add line</button>
                        <Select label="Highlighted line" value={h.highlight} errorKey="hero.highlight" empty="None" options={h.headline.filter((l) => l.trim()).map((l) => ({ value: l, label: l }))} onChange={(v) => set({ highlight: v })} />
                    </div>
                    <Field label="Intro text" textarea rows={3} errorKey="hero.lead" value={h.lead} onChange={(v) => set({ lead: v })} />
                    <PhotoField value={h.image} name="Hero" errorKey="hero.image" onChange={(v) => set({ image: v })} />
                </div>
            </Block>

            <Block title="Buttons" focusSec="hero">
                <div className="cp-grid-2">
                    <div className="cp-stack">
                        <Field label="Main button label" errorKey="hero.primary.label" value={h.primary.label} onChange={(v) => edit((d) => { d.hero.primary.label = v; })} />
                        <Select label="Main button scrolls to" value={h.primary.target} options={targets} onChange={(v) => edit((d) => { d.hero.primary.target = v; })} />
                    </div>
                    <div className="cp-stack">
                        <Field label="Second button label" errorKey="hero.secondary.label" value={h.secondary.label} onChange={(v) => edit((d) => { d.hero.secondary.label = v; })} />
                        <Field label="Second button link" errorKey="hero.secondary.href" value={h.secondary.href} hint="For example /research/opportunities" onChange={(v) => edit((d) => { d.hero.secondary.href = v; })} />
                    </div>
                </div>
            </Block>

            <Block title="“At a glance” bar" focusSec="hero">
                <div className="cp-grid-2">
                    <Field label="Bar title" value={h.caption?.place} onChange={(v) => edit((d) => { d.hero.caption = { ...(d.hero.caption || {}), place: v }; })} />
                    <Field label="Bar note" value={h.caption?.note} onChange={(v) => edit((d) => { d.hero.caption = { ...(d.hero.caption || {}), note: v }; })} />
                </div>
            </Block>

            <Block title="Numbers" focusSec="hero" text="Counted numbers update by themselves when people are added or removed."
                action={<button type="button" className="cp-btn-small" onClick={() => edit((d) => { d.hero.stats.push({ all: true, suffix: "", label: "", note: "" }); })}><Icon name="plus" size={15} /> Add number</button>}>
                {stats.length === 0 && <p className="cp-empty">No numbers yet.</p>}
                <ol className="cp-list">
                    {stats.map(({ s, i }) => {
                        const kind = kindOf(s);
                        return (
                            <li key={i} className="cp-card">
                                <div className="cp-card-top">
                                    <span className="cp-no">{i + 1}</span>
                                    <strong>{s.label || "New number"}</strong>
                                    <span className="cp-pill is-info">Shows {countFor(s)}{s.suffix || ""}</span>
                                    <Mover index={i} count={stats.length} deleteLabel={`Delete ${s.label || "number"}`}
                                        onMove={(to) => edit((d) => move(d.hero.stats, i, to))}
                                        onDelete={() => edit((d) => { d.hero.stats.splice(i, 1); })} />
                                </div>
                                <div className="cp-grid-2">
                                    <Field label="Label" errorKey={`hero.stat.${i}.label`} value={s.label} onChange={(v) => edit((d) => { d.hero.stats[i].label = v; })} />
                                    <Field label="Small note" value={s.note} onChange={(v) => edit((d) => { d.hero.stats[i].note = v; })} />
                                </div>
                                <div className="cp-grid-3 is-even">
                                    <Select label="Where the number comes from" value={kind} options={STAT_KINDS} onChange={(v) => setKind(i, v)} />
                                    {kind === "group" && <Select label="Category" value={s.group} errorKey={`hero.stat.${i}.group`} options={groupOptions} empty="Choose a category" onChange={(v) => edit((d) => { d.hero.stats[i].group = v; })} />}
                                    {kind === "value" && <Field label="Number" type="number" min={0} errorKey={`hero.stat.${i}.value`} value={s.value} onChange={(v) => edit((d) => { d.hero.stats[i].value = v === "" ? "" : Number(v); })} />}
                                    <Field label="After the number" value={s.suffix} hint="For example + or %" onChange={(v) => edit((d) => { d.hero.stats[i].suffix = v; })} />
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </Block>
        </div>
    );
}

/* ----------------------------- 4. sections ----------------------------- */

function SectionsTab() {
    const { c, edit, errors } = useCtx();
    const groupOptions = c.groups.map((g) => ({ value: g.id, label: g.label }));

    return (
        <div className="cp-panel">
            <PanelHead title="Sections" text="Order, visibility and look of each block on the People page, plus the words inside them." />

            <Block title="Order and visibility" text="The hero always stays first. Turn “In menu” off to keep a section out of the sticky menu.">
                <ol className="cp-list">
                    {c.sections.map((s, i) => {
                        const isHero = s.id === "hero";
                        return (
                            <li key={s.id} className="cp-card">
                                <div className="cp-card-top">
                                    <span className="cp-no">{i + 1}</span>
                                    <strong>{s.label}</strong>
                                    <span className={`cp-pill ${s.visible ? "is-ok" : "is-off"}`}>{s.visible ? "Visible" : "Hidden"}</span>
                                    {isHero ? <Mover noMove noDelete /> : (
                                        <div className="cp-mover">
                                            <button type="button" className="cp-iconbtn" disabled={i <= 1} onClick={() => edit((d) => move(d.sections, i, i - 1))} aria-label="Move up"><Icon name="up" size={16} /></button>
                                            <button type="button" className="cp-iconbtn" disabled={i === c.sections.length - 1} onClick={() => edit((d) => move(d.sections, i, i + 1))} aria-label="Move down"><Icon name="down" size={16} /></button>
                                        </div>
                                    )}
                                </div>
                                <div className="cp-grid-3 is-even">
                                    <Field label="Menu label" errorKey={`s.${s.id}.label`} value={s.label} onChange={(v) => edit((d) => { d.sections[i].label = v; })} />
                                    {!isHero && <Select label="Background" value={s.tone || "dark"} options={TONES} onChange={(v) => edit((d) => { d.sections[i].tone = v; })} />}
                                    <div className="cp-switches">
                                        <Switch checked={s.visible} label="Show on the page" onChange={(v) => edit((d) => { d.sections[i].visible = v; })} />
                                        {!isHero && <Switch checked={s.nav !== false} label="In the sticky menu" onChange={(v) => edit((d) => { d.sections[i].nav = v; })} />}
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </Block>

            <Block title="Leadership" focusSec="leadership" text="Big cards for one group.">
                <div className="cp-stack">
                    <div className="cp-grid-2">
                        <Field label="Small label" value={c.leadership.eyebrow} onChange={(v) => edit((d) => { d.leadership.eyebrow = v; })} />
                        <Field label="Title" errorKey="lead.title" value={c.leadership.title} onChange={(v) => edit((d) => { d.leadership.title = v; })} />
                    </div>
                    <Field label="Text" textarea rows={2} value={c.leadership.text} onChange={(v) => edit((d) => { d.leadership.text = v; })} />
                    <div className="cp-grid-2">
                        <Select label="Category shown as big cards" value={c.leadership.group} errorKey="lead.group" empty="Choose a category" options={groupOptions} onChange={(v) => edit((d) => { d.leadership.group = v; })} />
                        <Field label="Card link text" value={c.leadership.cardLink} onChange={(v) => edit((d) => { d.leadership.cardLink = v; })} />
                    </div>
                </div>
            </Block>

            <Block title="Directory" focusSec="directory" text="The filterable list of everyone.">
                <div className="cp-stack">
                    <div className="cp-grid-2">
                        <Field label="Small label" value={c.directory.eyebrow} onChange={(v) => edit((d) => { d.directory.eyebrow = v; })} />
                        <Field label="Title" errorKey="dir.title" value={c.directory.title} onChange={(v) => edit((d) => { d.directory.title = v; })} />
                    </div>
                    <Field label="Text" textarea rows={2} value={c.directory.text} onChange={(v) => edit((d) => { d.directory.text = v; })} />
                    <div className="cp-grid-2">
                        <Field label="“Everyone” button" value={c.directory.allLabel} onChange={(v) => edit((d) => { d.directory.allLabel = v; })} />
                        <Field label="Search placeholder" value={c.directory.searchPlaceholder} onChange={(v) => edit((d) => { d.directory.searchPlaceholder = v; })} />
                    </div>
                    <div className="cp-grid-2">
                        <Field label="No results message" value={c.directory.empty} onChange={(v) => edit((d) => { d.directory.empty = v; })} />
                        <Field label="Clear filters button" value={c.directory.clear} onChange={(v) => edit((d) => { d.directory.clear = v; })} />
                    </div>
                </div>
            </Block>

            <Block title="Next generation" focusSec="early" text="The scrolling rail.">
                <div className="cp-stack">
                    <div className="cp-grid-2">
                        <Field label="Small label" value={c.early.eyebrow} onChange={(v) => edit((d) => { d.early.eyebrow = v; })} />
                        <Field label="Title" errorKey="early.title" value={c.early.title} onChange={(v) => edit((d) => { d.early.title = v; })} />
                    </div>
                    <Field label="Text" textarea rows={2} value={c.early.text} onChange={(v) => edit((d) => { d.early.text = v; })} />
                    <fieldset className={`cp-fieldset ${errors["early.groups"] ? "has-error" : ""}`}>
                        <legend>Categories shown in the rail</legend>
                        <div className="cp-checks">
                            {c.groups.map((g) => (
                                <label key={g.id} className="cp-check">
                                    <input type="checkbox" checked={c.early.groups.includes(g.id)} onChange={(e) => edit((d) => { d.early.groups = e.target.checked ? [...d.early.groups, g.id] : d.early.groups.filter((x) => x !== g.id); })} />
                                    <span>{g.label}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                </div>
            </Block>
        </div>
    );
}

/* -------------------------- 5. join us and ticker -------------------------- */

function JoinTab() {
    const { c, edit, errors } = useCtx();
    return (
        <div className="cp-panel">
            <PanelHead title="Join us and ticker" text="The closing call to action, the scrolling word strip and page-wide settings." />

            <Block title="Call to action" focusSec="cta">
                <div className="cp-stack">
                    <Field label="Title" errorKey="cta.title" value={c.cta.title} onChange={(v) => edit((d) => { d.cta.title = v; })} />
                    <Field label="Text" textarea rows={2} value={c.cta.text} onChange={(v) => edit((d) => { d.cta.text = v; })} />
                    <Field label="Footer line" value={c.cta.footer} onChange={(v) => edit((d) => { d.cta.footer = v; })} />
                </div>
            </Block>

            <Block title="Links" focusSec="cta" text="The numbered link cards on the right."
                action={<button type="button" className="cp-btn-small" onClick={() => edit((d) => { d.cta.items.push({ id: uid("c"), title: "", text: "", href: "/" }); })}><Icon name="plus" size={15} /> Add link</button>}>
                {c.cta.items.length === 0 && <p className="cp-empty">No links yet.</p>}
                <ol className="cp-list">
                    {c.cta.items.map((it, i) => (
                        <li key={it.id} className="cp-card">
                            <div className="cp-card-top">
                                <span className="cp-no">{i + 1}</span>
                                <strong>{it.title || "New link"}</strong>
                                <Mover index={i} count={c.cta.items.length} deleteLabel={`Delete ${it.title || "link"}`}
                                    onMove={(to) => edit((d) => move(d.cta.items, i, to))}
                                    onDelete={() => edit((d) => { d.cta.items.splice(i, 1); })} />
                            </div>
                            <div className="cp-grid-2">
                                <Field label="Title" errorKey={`cta.${it.id}.title`} value={it.title} onChange={(v) => edit((d) => { d.cta.items[i].title = v; })} />
                                <Field label="Link" errorKey={`cta.${it.id}.href`} value={it.href} onChange={(v) => edit((d) => { d.cta.items[i].href = v; })} />
                            </div>
                            <Field label="Small text" value={it.text} onChange={(v) => edit((d) => { d.cta.items[i].text = v; })} />
                        </li>
                    ))}
                </ol>
            </Block>

            <Block title="Ticker words" focusSec="ticker" text={`The strip of words that scrolls under the menu. Up to ${LIMITS.ticker}.`}
                action={<button type="button" className="cp-btn-small" disabled={c.ticker.length >= LIMITS.ticker} onClick={() => edit((d) => { d.ticker.push(""); })}><Icon name="plus" size={15} /> Add word</button>}>
                {errors.ticker && <em className="cp-error"><Icon name="alert" size={13} /> {errors.ticker}</em>}
                {c.ticker.length === 0 && <p className="cp-empty">No ticker. The strip is hidden.</p>}
                <ol className="cp-list is-compact">
                    {c.ticker.map((t, i) => (
                        <li key={i} className="cp-row is-center">
                            <span className="cp-no is-flat">{i + 1}</span>
                            <input className="cp-input" aria-label={`Word ${i + 1}`} value={t} onChange={(e) => edit((d) => { d.ticker[i] = e.target.value; })} />
                            <Mover index={i} count={c.ticker.length} deleteLabel={`Delete ${t || "word"}`}
                                onMove={(to) => edit((d) => move(d.ticker, i, to))}
                                onDelete={() => edit((d) => { d.ticker.splice(i, 1); })} />
                        </li>
                    ))}
                </ol>
            </Block>

            <Block title="Page settings">
                <div className="cp-switches">
                    <Switch checked={c.settings?.showSlotHints !== false} label="Show “Photo slot” hints on empty photos" onChange={(v) => edit((d) => { d.settings = { ...(d.settings || {}), showSlotHints: v }; })} />
                    <small>Turn this off before launch so visitors only see a quiet placeholder.</small>
                </div>
            </Block>
        </div>
    );
}

/* ------------------------------- history ------------------------------- */

const ACTION_TONE = { CREATE: "is-new", UPDATE: "is-info", PUBLISH: "is-ok", UNPUBLISH: "is-warn", DELETE: "is-danger", RESTORE: "is-ok" };

function HistoryPanel({ history }) {
    return (
        <div className="cp-panel">
            <PanelHead title="History" text="Every change to the People page, from the audit log." />
            {history.length === 0 && <p className="cp-empty">Nothing recorded yet.</p>}
            <ol className="cp-history">
                {history.map((h) => (
                    <li key={h.id}>
                        <span className={`cp-pill ${ACTION_TONE[h.action] || "is-info"}`}>{h.action}</span>
                        <div>
                            <strong>{h.label}</strong>
                            <small>{h.user} · {timeAgo(h.at)}</small>
                            {h.changes?.length > 0 && <ul>{h.changes.map((x, k) => <li key={k}>{x.field}: {x.from} → {x.to}</li>)}</ul>}
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    );
}

/* ------------------------- live draft preview (right) ------------------------- */
/* Draws the public People page from the draft in `c`. The frame renders at a real
   device width (1280 / 820 / 390) and is zoomed to fit the pane, so the layout you
   see is the layout visitors get. It scrolls to whatever you are editing. */

const SITE_NAV = ["Home", "About", "People", "Research and Innovation", "Publications", "Facilities", "Engagement", "Contact"];
const DEVICES = [
    { key: "desktop", label: "Desktop", width: 1280 },
    { key: "tablet", label: "Tablet", width: 820 },
    { key: "mobile", label: "Mobile", width: 390 },
];

function Face({ p, hints }) {
    const src = photoUrl(p);
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [src]);
    return <span className="cpv-face">{src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : hints ? "Photo" : initialsOf(p.name)}</span>;
}

function LivePreview({ c, dirty, changedLabels, previewUrl, focus, overlay, onHide, onPick = () => {} }) {
    const [device, setDevice] = useState("desktop");
    const [filter, setFilter] = useState("all");
    const [stageW, setStageW] = useState(0);
    const stageRef = useRef(null);
    const px = DEVICES.find((d) => d.key === device).width;
    const zoom = stageW ? Math.min(1, stageW / px) : 1;
    const hints = c.settings?.showSlotHints !== false;

    useEffect(() => {
        const el = stageRef.current;
        if (!el) return undefined;
        const ro = new ResizeObserver(([e]) => setStageW(e.contentRect.width));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    /* full-screen overlay (narrow screens): Esc closes, page behind does not scroll */
    useEffect(() => {
        if (!overlay) return undefined;
        const onKey = (e) => e.key === "Escape" && onHide();
        document.addEventListener("keydown", onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
    }, [overlay, onHide]);

    /* follow the editor: scroll to the person or section being edited */
    useEffect(() => {
        const stage = stageRef.current;
        if (!stage || !focus) return undefined;
        if (focus.person) setFilter("all");
        const t = setTimeout(() => {
            const byPerson = focus.person ? stage.querySelector(`[data-pid="${CSS.escape(focus.person)}"]`) : null;
            const el = byPerson || (focus.sec ? stage.querySelector(`#cpv-${focus.sec}`) : null);
            if (!el) return;
            const s = stage.getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const off = byPerson ? Math.max(12, s.height / 2 - r.height / 2) : 8;
            stage.scrollBy({ top: r.top - s.top - off, behavior: "smooth" });
        }, 90);
        return () => clearTimeout(t);
    }, [focus, device]);

    const countOf = (s) => (s.all ? c.people.length : s.group ? c.people.filter((p) => p.group === s.group).length : Number(s.value) || 0);
    const lines = c.hero.headline;
    const heroSec = c.sections.find((s) => s.id === "hero");
    const rest = c.sections.filter((s) => s.visible && s.id !== "hero");
    const navList = rest.filter((s) => s.nav !== false);
    const hiddenCount = c.sections.filter((s) => !s.visible).length;
    const leaders = c.people.filter((p) => p.group === c.leadership.group);
    const early = c.people.filter((p) => c.early.groups.includes(p.group));
    const dir = c.people.filter((p) => filter === "all" || p.group === filter);
    const heroImg = photoUrl({ photo: c.hero.image });

    const supG = supOf(c);
    const nameById = (id) => c.people.find((x) => x.id === id)?.name;
    const note = (p) => {
        if (supG.studentGroups.includes(p.group) && p.supervisor) return `Supervisor: ${nameById(p.supervisor) || "?"}`;
        if (supG.supervisorGroups.includes(p.group)) { const n = c.people.filter((x) => x.supervisor === p.id).length; return n ? `${n} postgraduate student${n === 1 ? "" : "s"}` : "No postgraduate students"; }
        return "";
    };
    const cls = (p) => `cpv-card ${focus?.person === p.id ? "is-focus" : ""}`;

    const sections = {
        leadership: () => (
            <>
                <h2>{c.leadership.title}</h2><p className="cpv-sub">{c.leadership.text}</p>
                <ul className="cpv-grid is-big">{leaders.map((p) => (
                    <li key={p.id} data-pid={p.id} data-edit={`person:${p.id}`} className={cls(p)}><Face p={p} hints={hints} /><b>{p.name}</b><span>{p.role}</span>{p.bio && <small>{p.bio}</small>}{p.area && <em>{p.area}</em>}</li>
                ))}</ul>
            </>
        ),
        directory: () => (
            <>
                <h2>{c.directory.title}</h2><p className="cpv-sub">{c.directory.text}</p>
                <div className="cpv-tabs">
                    <button type="button" className={filter === "all" ? "is-on" : ""} onClick={() => setFilter("all")}>{c.directory.allLabel || "Everyone"} <sup>{c.people.length}</sup></button>
                    {c.groups.map((g) => <button key={g.id} type="button" className={filter === g.id ? "is-on" : ""} onClick={() => setFilter(g.id)}>{g.tab || g.label} <sup>{c.people.filter((p) => p.group === g.id).length}</sup></button>)}
                </div>
                <ul className="cpv-grid">{dir.map((p) => (
                    <li key={p.id} data-pid={p.id} data-edit={`person:${p.id}`} className={cls(p)}><Face p={p} hints={hints} /><b>{p.name}</b><span>{p.role}</span>{note(p) && <small>{note(p)}</small>}{p.area && <em>{p.area}</em>}</li>
                ))}</ul>
                {dir.length === 0 && <p className="cpv-sub">{c.directory.empty}</p>}
            </>
        ),
        early: () => (
            <>
                <h2>{c.early.title}</h2><p className="cpv-sub">{c.early.text}</p>
                <ul className="cpv-rail">{early.map((p) => (
                    <li key={p.id} data-pid={p.id} data-edit={`person:${p.id}`} className={cls(p)}><Face p={p} hints={hints} /><em>{p.tag || c.groups.find((g) => g.id === p.group)?.tag || p.role}</em><b>{p.name}</b><span>{p.topic || p.area}</span>{note(p) && <small>{note(p)}</small>}</li>
                ))}</ul>
            </>
        ),
        cta: () => (
            <div className="cpv-cta-grid">
                <div><h2>{c.cta.title}</h2><p className="cpv-sub">{c.cta.text}</p>{c.cta.footer && <small>{c.cta.footer}</small>}</div>
                <ul>{c.cta.items.map((it, i) => <li key={it.id}><i>{String(i + 1).padStart(2, "0")}</i><span><b>{it.title}</b><small>{it.text}</small></span></li>)}</ul>
            </div>
        ),
    };

    return (
        <>
            <div className="cpv-head">
                <div className="cpv-head-top">
                    <span className="cpv-live"><i /> Live draft</span>
                    <span className={`cpv-state ${dirty ? "is-dirty" : ""}`}>
                        {dirty ? `Unsaved: ${changedLabels.join(", ")}` : "Same as the saved page"}
                    </span>
                    <div className="cpv-head-actions">
                        {previewUrl && <a className="cpv-icon" href={previewUrl} target="_blank" rel="noreferrer" aria-label="Open saved preview in a new tab" title="Open saved preview"><Icon name="external" size={15} /></a>}
                        <button type="button" className="cpv-icon" onClick={onHide} aria-label={overlay ? "Close preview" : "Hide preview"} title={overlay ? "Close (Esc)" : "Hide preview"}><Icon name="close" size={15} /></button>
                    </div>
                </div>
                <p className="cpv-tip">Tip: click anything in the preview to edit it.</p>
                <div className="cpv-head-row">
                    <div className="cpv-devices" role="tablist" aria-label="Screen size">
                        {DEVICES.map((d) => <button key={d.key} type="button" role="tab" aria-selected={device === d.key} className={device === d.key ? "is-on" : ""} onClick={() => setDevice(d.key)}>{d.label}</button>)}
                    </div>
                    <small>{px}px{zoom < 1 ? ` · ${Math.round(zoom * 100)}%` : ""}{hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ""}</small>
                </div>
            </div>

            <div className="cpv-stage" ref={stageRef} onClick={(e) => { if (e.target.closest(".cpv-tabs")) return; const t = e.target.closest("[data-edit]"); if (t) onPick(t.getAttribute("data-edit")); }}>
                <div className="cpv-frame" style={{ width: px, zoom }}>
                    <div className="cpv">
                        <header className="cpv-nav">
                            <b className="cpv-brand"><i />COE-UAS</b>
                            <nav aria-label="Site (preview)">{SITE_NAV.map((n) => <span key={n} className={n === "People" ? "is-on" : ""}>{n}</span>)}</nav>
                            <span className="cpv-cta">Contact us</span>
                        </header>

                        {heroSec?.visible && (
                            <section className="cpv-hero" id="cpv-hero" data-edit="hero">
                                {heroImg && <img className="cpv-hero-img" src={heroImg} alt="" />}
                                <div className="cpv-wrap">
                                    {c.hero.eyebrow && <p className="cpv-eyebrow">{c.hero.eyebrow}</p>}
                                    <h1>{lines.map((l, i) => <span key={i} className={l === c.hero.highlight ? "is-hl" : ""}>{l}</span>)}</h1>
                                    <p className="cpv-lead">{c.hero.lead}</p>
                                    <div className="cpv-btns"><span className="cpv-btn">{c.hero.primary.label}</span><span className="cpv-btn is-ghost">{c.hero.secondary.label}</span></div>
                                    {c.hero.caption && <p className="cpv-glance"><b>At a glance</b><span>{c.hero.caption.place} · {c.hero.caption.note}</span></p>}
                                    <ul className="cpv-stats">{c.hero.stats.map((s, i) => <li key={i}><b>{countOf(s)}{s.suffix}</b><span>{s.label}</span>{s.note && <small>{s.note}</small>}</li>)}</ul>
                                </div>
                            </section>
                        )}

                        {navList.length > 0 && (
                            <div className="cpv-subnav" data-edit="layout">{navList.map((s, i) => <span key={s.id} className={i === 0 ? "is-on" : ""}>{s.label}</span>)}</div>
                        )}
                        {c.ticker.filter(Boolean).length > 0 && <div className="cpv-ticker" id="cpv-ticker" data-edit="ticker">{c.ticker.filter(Boolean).join("  ·  ")}</div>}

                        {rest.map((s) => sections[s.id] && (
                            <section key={s.id} id={`cpv-${s.id}`} data-edit={`sec:${s.id}`} className={`cpv-sec is-${s.tone || "dark"}`}><div className="cpv-wrap">{sections[s.id]()}</div></section>
                        ))}
                        {!heroSec?.visible && rest.length === 0 && <p className="cpv-sub cpv-blank">Every section is hidden.</p>}
                    </div>
                </div>
            </div>
        </>
    );
}

/* -------------------------------- the page -------------------------------- */

const AREAS = { settings: "Settings", sections: "Sections", hero: "Hero", ticker: "Ticker", groups: "Groups", supervision: "Supervision", people: "People", leadership: "Leadership", directory: "Directory", early: "Next generation", cta: "Join us" };

export default function AdminCOEUASPeople() {
    const { props } = usePage();
    const live = Boolean(props.people?.content);
    const dialogTitleId = useId();

    const seed = useRef(
        live
            ? { content: prepare({ ...clone(defaultPeopleContent), ...clone(props.people.content) }, false), history: props.people.history || [] }
            : { content: prepare(defaultPeopleContent, true), history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [c, setC] = useState(() => clone(seed.content));
    const [localHistory, setLocalHistory] = useState(seed.history);
    const history = live ? props.people.history || [] : localHistory;

    const [tab, setTab] = useState("people");
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [creating, setCreating] = useState(null);
    const [toast, setToast] = useState(null);
    const busyRef = useRef(false);
    const [openId, setOpenId] = useState(null);
    const [problems, setProblems] = useState(false);
    const [help, setHelp] = useState(() => { try { return localStorage.getItem(HELP_KEY) !== "off"; } catch { return true; } });
    const [restore, setRestore] = useState(() => {
        if (typeof window === "undefined") return null;
        try { const raw = localStorage.getItem(DRAFT_KEY); const d = raw ? JSON.parse(raw) : null; return d && !sameJson(d, seed.content) ? d : null; } catch { return null; }
    });
    const undoRef = useRef([]);
    const redoRef = useRef([]);
    const lastEdit = useRef(0);

    /* live preview: shown beside the editor on wide screens, as a full-screen layer on narrow ones */
    const wide = useMedia("(min-width: 1100px)");
    const [previewWide, setPreviewWide] = useState(true);
    const [previewNarrow, setPreviewNarrow] = useState(false);
    const previewOpen = wide ? previewWide : previewNarrow;
    const togglePreview = () => (wide ? setPreviewWide((v) => !v) : setPreviewNarrow((v) => !v));
    const hidePreview = useCallback(() => (wide ? setPreviewWide(false) : setPreviewNarrow(false)), [wide]);

    /* what the preview should scroll to: { sec, person?, n } */
    const [focus, setFocusRaw] = useState(null);
    const setFocus = useCallback((f) => setFocusRaw((o) => (o && !f.person && !o.person && f.sec === o.sec ? o : { ...f, n: (o?.n || 0) + 1 })), []);
    const changeTab = (k) => { setTab(k); if (TAB_SEC[k]) setFocus({ sec: TAB_SEC[k] }); };

    const dirty = useMemo(() => !sameJson(c, saved), [c, saved]);
    const allErrors = useMemo(() => validate(c), [c]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const totalErrors = Object.keys(allErrors).length;

    const changedKeys = useMemo(() => Object.keys(AREAS).filter((k) => !sameJson(c[k], saved[k])), [c, saved]);
    const changedLabels = changedKeys.map((k) => AREAS[k]);

    const errCountOf = (key) => Object.keys(errors).filter((k) => TAB_OF_KEY(k) === key).length;

    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 5000);
        return () => clearTimeout(t);
    }, [toast]);

    /* warn before leaving with unsaved changes */
    useEffect(() => {
        const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", beforeUnload);
        const off = router.on("before", (event) => {
            const target = event?.detail?.visit?.url?.pathname || "";
            if (target.startsWith(`${BASE}/people`)) return undefined;
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and discard them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    /* every change goes through commit, so Undo and Redo work everywhere (quick typing counts as one step) */
    const commit = (next, merge) => {
        const now = Date.now();
        if (!(merge && now - lastEdit.current < 900)) undoRef.current = [...undoRef.current.slice(-59), c];
        lastEdit.current = merge ? now : 0;
        redoRef.current = [];
        setC(next);
    };
    const edit = (fn) => { const copy = clone(c); fn(copy); commit(copy, true); };
    const undo = () => { const st = undoRef.current; if (!st.length) return; redoRef.current = [...redoRef.current, c]; setC(st[st.length - 1]); undoRef.current = st.slice(0, -1); lastEdit.current = 0; };
    const redo = () => { const st = redoRef.current; if (!st.length) return; undoRef.current = [...undoRef.current, c]; setC(st[st.length - 1]); redoRef.current = st.slice(0, -1); lastEdit.current = 0; };
    const canUndo = undoRef.current.length > 0;
    const canRedo = redoRef.current.length > 0;

    /* keep unsaved work in the browser, so a closed tab or a crash loses nothing */
    useEffect(() => {
        if (restore) return;
        try { if (dirty) localStorage.setItem(DRAFT_KEY, JSON.stringify(c)); else localStorage.removeItem(DRAFT_KEY); } catch { /* storage not available */ }
    }, [c, dirty, restore]);
    const restoreDraft = () => { commit(clone(restore), false); setRestore(null); };
    const throwAway = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } setRestore(null); };
    const setHelpOn = (on) => { setHelp(on); try { localStorage.setItem(HELP_KEY, on ? "on" : "off"); } catch { /* ignore */ } };
    const askDelete = (info) => setDialog({ type: "delete", ...info });
    const finishBusy = () => { setBusy(false); busyRef.current = false; };
    const addHistory = (action, label, changes = []) => setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);

    /* the "things to fix" list: take the person to the exact box */
    const goFix = (key) => {
        setProblems(false);
        setTab(TAB_OF_KEY(key));
        if (key.startsWith("p.")) setOpenId(key.split(".")[1]);
        setTimeout(() => document.querySelector(".cp-field.has-error, .cp-fieldset.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 220);
    };

    /* click something in the preview: open the matching editor and scroll to it */
    const scrollBlock = (b) => setTimeout(() => document.querySelector(`[data-block="${b}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
    const pickFromPreview = (t) => {
        if (!wide) setPreviewNarrow(false);
        if (t.startsWith("person:")) { const id = t.slice(7); setTab("people"); setOpenId(id); setFocus({ sec: "directory", person: id }); return; }
        if (t === "hero") { changeTab("hero"); scrollBlock("hero"); return; }
        if (t === "ticker") { changeTab("join"); scrollBlock("ticker"); return; }
        if (t === "layout") { changeTab("sections"); return; }
        if (t.startsWith("sec:")) {
            const id = t.slice(4);
            if (id === "cta") { changeTab("join"); scrollBlock("cta"); } else { changeTab("sections"); scrollBlock(id); }
        }
    };

    const save = () => {
        if (!dirty || busy) return;
        if (totalErrors) {
            setSubmitted(true);
            setProblems(true);
            return;
        }
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(c));
            setSubmitted(false);
            if (!live) addHistory("UPDATE", changedLabels.join(", "), changedLabels.map((l) => ({ field: l, from: "Previous version", to: "Updated" })));
            setToast({ tone: "ok", text: "Saved. The People page now shows these changes." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: c }, { preserveScroll: true, preserveState: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server rejected some values. Check the highlighted fields." }); } });
        else setTimeout(done, 350);
    };

    const confirmDelete = () => {
        dialog.onConfirm();
        if (!live) addHistory("DELETE", `${TABS.find((t) => t.key === tab).label}: ${dialog.what}`, [{ field: "Removed", from: dialog.what, to: "(deleted)" }]);
        setToast({ tone: "ok", text: `“${dialog.what}” removed. It leaves the website when you save.` });
        setDialog(null);
    };

    const discard = () => { commit(clone(saved), false); setSubmitted(false); setToast({ tone: "info", text: "Changes discarded." }); };
    const resetToDefault = () => askDelete({ what: "all People page content", note: "This restores the built-in sample content.", confirmText: "Reset", onConfirm: () => commit(prepare(defaultPeopleContent, true), false) });

    const openNew = () => setCreating({ name: "", group: c.groups[0]?.id ?? "", role: "", supervisor: "", error: "" });
    const createPerson = () => {
        if (!creating.name.trim()) { setCreating({ ...creating, error: "Please type the person's name." }); return; }
        if (!creating.group) { setCreating({ ...creating, error: "Please pick a category." }); return; }
        const g = c.groups.find((x) => x.id === creating.group);
        const taken = new Set(c.people.map((x) => x.id));
        const base = slugify(creating.name) || uid("p");
        let id = base;
        let n = 2;
        while (taken.has(id)) { id = `${base}-${n}`; n += 1; }
        const p = { ...blankPerson(creating.name.trim(), creating.group), id, role: creating.role.trim() || g?.label || "" };
        if (creating.supervisor && supOf(c).studentGroups.includes(creating.group)) p.supervisor = creating.supervisor;
        edit((d) => { d.people.push(p); });
        setCreating(null);
        setTab("people");
        setOpenId(p.id);
        setFocus({ sec: "directory", person: p.id });
        setToast({ tone: "ok", text: `${p.name} added. Add a photo and details below, then press Save changes.` });
    };

    /* upload a photo; onDone receives the stored file name */
    const upload = (file, onDone) => {
        if (live) {
            router.post(ENDPOINTS.upload, { file }, {
                forceFormData: true, preserveScroll: true, preserveState: true,
                onSuccess: (page) => {
                    const path = page?.props?.flash?.path || page?.props?.uploaded?.path;
                    if (path) onDone(String(path).replace(IMG, ""));
                    setToast({ tone: "ok", text: path ? `${file.name} uploaded.` : `${file.name} uploaded. Type its file name in the photo field.` });
                },
                onError: () => setToast({ tone: "error", text: "The upload failed. Try a smaller image." }),
            });
        } else {
            onDone(URL.createObjectURL(file));
            setToast({ tone: "ok", text: `${file.name} added (sample data, not stored).` });
        }
    };

    /* Ctrl / Cmd + S saves */
    useEffect(() => {
        const onKey = (e) => {
            if (!(e.metaKey || e.ctrlKey)) return;
            const k = e.key.toLowerCase();
            if (k === "s") { e.preventDefault(); save(); return; }
            if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; /* typing boxes keep their own undo */
            if (k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); } else if (k === "y") { e.preventDefault(); redo(); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { c, edit, errors, askDelete, openNew, upload, setFocus, openId, setOpenId };
    const visibleSections = c.sections.filter((s) => s.visible && s.id !== "hero").length;

    return (
        <Ctx.Provider value={ctx}>
            <div className="coeuas-people">
                <div className="cp-heading">
                    <div>
                        <h1>People page</h1>
                        <p>Edit everything on the public People page. The preview on the right shows your draft as you type.</p>
                        <div className="cp-status">
                            <span className="cp-pill is-ok">{c.people.length} people in {c.groups.length} categories</span>
                            <span className="cp-pill">{visibleSections} sections visible</span>
                            {dirty && <span className="cp-pill is-warn">Unsaved: {changedLabels.join(", ")}</span>}
                            {totalErrors > 0 && submitted && <span className="cp-pill is-danger">{totalErrors} to fix</span>}
                        </div>
                    </div>
                    <div className="cp-actions">
                        <button type="button" className="cp-btn-outline" onClick={undo} disabled={!canUndo} title="Undo your last change (Ctrl+Z)"><Icon name="undo" size={16} /> Undo</button>
                        <button type="button" className="cp-btn-outline" onClick={redo} disabled={!canRedo} title="Put the change back (Ctrl+Y)"><Icon name="redo" size={16} /> Redo</button>
                        {!help && <button type="button" className="cp-btn-outline" onClick={() => setHelpOn(true)}><Icon name="help" size={16} /> Help</button>}
                        <button type="button" className="cp-btn-outline" onClick={resetToDefault}><Icon name="reset" size={16} /> Reset</button>
                        <button type="button" className="cp-btn-outline" aria-pressed={previewOpen} onClick={togglePreview}><Icon name={previewOpen ? "eyeoff" : "eye"} size={16} /> {previewOpen ? "Hide preview" : "Show preview"}</button>
                        <button type="button" className="cp-btn-dark" onClick={save} disabled={!dirty || busy}>
                            <span className="cp-btn-icon"><Icon name="save" size={16} /></span> {busy ? "Saving..." : "Save changes"}
                        </button>
                    </div>
                </div>

                {restore && (
                    <div className="cp-restore" role="alert">
                        <span><b>Welcome back!</b> We kept your unsaved work from last time. Do you want it back?</span>
                        <div><button type="button" className="cp-btn-small" onClick={restoreDraft}>Yes, bring it back</button><button type="button" className="cp-btn-small" onClick={throwAway}>No, start fresh</button></div>
                    </div>
                )}

                {help && (
                    <div className="cp-help">
                        <ol>
                            <li><b>1</b><span>Pick what to change. Use the tabs, or <em>click it in the preview</em>.</span></li>
                            <li><b>2</b><span>Type your change. The preview on the right updates right away.</span></li>
                            <li><b>3</b><span>Press <em>Save changes</em>. Made a mistake? Press <em>Undo</em>.</span></li>
                        </ol>
                        <button type="button" className="cp-help-x" aria-label="Hide tips" onClick={() => setHelpOn(false)}><Icon name="close" size={14} /></button>
                    </div>
                )}

                {!live && <p className="cp-note"><Icon name="alert" size={16} /><span>Sample data. Every control works, but nothing is stored until your controller sends the <b>people.content</b> prop.</span></p>}

                <div className={`cp-split ${previewOpen && wide ? "has-preview" : ""}`}>
                    <div className="cp-main">
                        <div className="cp-tabs" role="tablist" aria-label="People page editor">
                            {TABS.map((t) => (
                                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "is-active" : ""} onClick={() => changeTab(t.key)}>
                                    {t.label}
                                    {t.key === "history" && <span className="cp-badge">{history.length}</span>}
                                    {t.key === "people" && <span className="cp-badge">{c.people.length}</span>}
                                    {t.key !== "history" && errCountOf(t.key) > 0 && <span className="cp-badge-error">{errCountOf(t.key)}</span>}
                                </button>
                            ))}
                        </div>

                        {tab === "people" && <PeopleTab />}
                        {tab === "groups" && <GroupsTab />}
                        {tab === "hero" && <HeroTab />}
                        {tab === "sections" && <SectionsTab />}
                        {tab === "join" && <JoinTab />}
                        {tab === "history" && <HistoryPanel history={history} />}
                    </div>

                    {previewOpen && (
                        <aside className={`cp-prev ${wide ? "" : "is-overlay"}`} aria-label="Live draft preview">
                            <LivePreview c={c} dirty={dirty} changedLabels={changedLabels} previewUrl={props.people?.previewUrl} focus={focus} overlay={!wide} onHide={hidePreview} onPick={pickFromPreview} />
                        </aside>
                    )}
                </div>

                {!previewOpen && !wide && (
                    <button type="button" className="cp-fab" onClick={togglePreview}><Icon name="eye" size={16} /> Live preview</button>
                )}

                {dirty && (
                    <div className="cp-savebar" role="region" aria-label="Unsaved changes">
                        <span className="cp-savebar-text"><i /> {changedLabels.length} area{changedLabels.length === 1 ? "" : "s"} edited, not saved</span>
                        <div>
                            <button type="button" className="cp-btn-ghost" onClick={discard} disabled={busy}>Discard</button>
                            <button type="button" className="cp-btn-accent" onClick={save} disabled={busy}>{busy ? "Saving..." : "Save changes"}</button>
                        </div>
                    </div>
                )}

                {dialog?.type === "delete" && (
                    <div className="cp-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="cp-dialog cp-small" role="alertdialog" aria-modal="true" aria-labelledby={dialogTitleId}>
                            <span className="cp-dialog-icon is-danger"><Icon name="trash" size={22} /></span>
                            <h2 id={dialogTitleId}>{dialog.confirmText || "Remove"} “{dialog.what}”?</h2>
                            <p>{dialog.note ? `${dialog.note} ` : ""}Nothing changes on the website until you save, and Discard brings it back.</p>
                            <div className="cp-dialog-actions">
                                <button type="button" className="cp-btn-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="cp-btn-danger" onClick={confirmDelete}><Icon name="trash" size={15} /> {dialog.confirmText || "Remove"}</button>
                            </div>
                        </div>
                    </div>
                )}

                {problems && (
                    <div className="cp-overlay" onMouseDown={(e) => e.target === e.currentTarget && setProblems(false)}>
                        <div className="cp-dialog" role="alertdialog" aria-modal="true" aria-labelledby={dialogTitleId}>
                            <span className="cp-dialog-icon is-danger"><Icon name="alert" size={22} /></span>
                            <h2 id={dialogTitleId}>Almost there! {totalErrors} thing{totalErrors === 1 ? "" : "s"} to fix first</h2>
                            <p>Press “Go fix it” and we will take you to the exact box. Nothing is lost.</p>
                            <ul className="cp-problems">
                                {Object.entries(allErrors).map(([k, msg]) => (
                                    <li key={k}>
                                        <span><b>{whereOf(k, c)}</b><small>{msg}</small></span>
                                        <button type="button" className="cp-btn-small" onClick={() => goFix(k)}>Go fix it</button>
                                    </li>
                                ))}
                            </ul>
                            <div className="cp-dialog-actions"><button type="button" className="cp-btn-outline" onClick={() => setProblems(false)}>Close</button></div>
                        </div>
                    </div>
                )}

                {creating && (() => {
                    const sp = supOf(c);
                    const isStu = sp.studentGroups.includes(creating.group);
                    const g = c.groups.find((x) => x.id === creating.group);
                    const fellows = c.people.filter((x) => sp.supervisorGroups.includes(x.group));
                    return (
                        <div className="cp-overlay" onMouseDown={(e) => e.target === e.currentTarget && setCreating(null)}>
                            <div className="cp-dialog cp-small" role="dialog" aria-modal="true" aria-labelledby={dialogTitleId}>
                                <span className="cp-dialog-icon"><Icon name="plus" size={22} /></span>
                                <h2 id={dialogTitleId}>Add a person</h2>
                                <p>Answer these questions. You add the photo and the rest on the next screen.</p>
                                <label className={`cp-field ${creating.error && !creating.name.trim() ? "has-error" : ""}`}>
                                    <span className="cp-field-top"><span>1. What is their name?</span></span>
                                    <input className="cp-input" value={creating.name} autoFocus placeholder="For example Dr. Aisyah Rahman" onChange={(e) => setCreating({ ...creating, name: e.target.value, error: "" })} onKeyDown={(e) => e.key === "Enter" && createPerson()} />
                                </label>
                                <fieldset className="cp-fieldset">
                                    <legend>2. Which category are they in?</legend>
                                    <div className="cp-radios">
                                        {c.groups.map((x) => (
                                            <button key={x.id} type="button" aria-pressed={creating.group === x.id} className={`cp-radio ${creating.group === x.id ? "is-on" : ""}`} onClick={() => setCreating({ ...creating, group: x.id, supervisor: "", error: "" })}>{x.label}</button>
                                        ))}
                                    </div>
                                </fieldset>
                                <label className="cp-field">
                                    <span className="cp-field-top"><span>3. Job title (you can skip this)</span></span>
                                    <input className="cp-input" value={creating.role} placeholder={g?.label || "For example Research Fellow"} onChange={(e) => setCreating({ ...creating, role: e.target.value })} onKeyDown={(e) => e.key === "Enter" && createPerson()} />
                                    <em className="cp-hint">If you leave it empty we use the category name.</em>
                                </label>
                                {isStu && (
                                    <label className="cp-field">
                                        <span className="cp-field-top"><span>4. Who supervises them? (you can skip this)</span></span>
                                        <select className="cp-input" value={creating.supervisor} onChange={(e) => setCreating({ ...creating, supervisor: e.target.value })}>
                                            <option value="">Not decided yet</option>
                                            {fellows.map((x) => <option key={x.id} value={x.id}>{x.name || "Unnamed"}</option>)}
                                        </select>
                                    </label>
                                )}
                                {creating.error && <em className="cp-error"><Icon name="alert" size={13} /> {creating.error}</em>}
                                <div className="cp-dialog-actions">
                                    <button type="button" className="cp-btn-outline" onClick={() => setCreating(null)}>Cancel</button>
                                    <button type="button" className="cp-btn-dark" onClick={createPerson}>Add person</button>
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {toast && (
                    <div className={`cp-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </div>
        </Ctx.Provider>
    );
}
