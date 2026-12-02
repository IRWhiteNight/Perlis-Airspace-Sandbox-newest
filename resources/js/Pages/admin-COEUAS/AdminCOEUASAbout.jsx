import { createContext, useContext, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import defaultAboutContent from "../../data/COEUAS-data/aboutContent";
import PublicAbout from "../COE-UAS/About";
import "../../../css/admin-COEUAS-css/admin-about.css";

/* ====================================================================
   COE-UAS ADMIN → ABOUT EDITOR                         /admin/coeuas/about
   Place at: resources/js/Pages/admin-COEUAS/AdminCOEUASAbout.jsx
   CSS at:   resources/css/admin-COEUAS-css/admin-about.css

   Layout: [ parts rail ] [ editor forms ] [ LIVE DRAFT PREVIEW (right) ]

   The editor works on EXACTLY the same content object as the public About
   page (resources/js/data/COEUAS-data/aboutContent.js):

     hero      eyebrow, titleLines, highlight, lede, primary, secondary, file,
               caption, stats (at a glance)
     ticker    scrolling words under the menu
     sections  id, nav, eyebrow, title, lede, tone, visible, blocks[]
               blocks: split · stats · cards · tabs · timeline · org · tags ·
               people · gallery · cta   (each with its own fields and items)
     footer, mediaBase, showSlotHints

   Live preview (right side):
     - renders the REAL public About page with your current, unsaved edits
     - updates as you type (deferred, so typing never lags)
     - follows what you edit: pick a section on the left and the preview
       scrolls to it (switch "Follow" off to scroll freely)
     - Desktop / Tablet / Mobile widths, scaled to fit the pane
     - links are switched off inside it
     - below 1100px wide it becomes a full-screen overlay

   What an admin can do:
     Add      sections, blocks and items
     Update   every text, link and image file name
     Hide     any section, block or item (visible: false), kept in the data
     Delete   sections, blocks and items (moved to Trash on the server)
     Reorder  sections, blocks, items and list lines with the arrow buttons

   SAMPLE MODE: without props the page loads aboutContent.js and keeps changes
   on screen only. Return an Inertia prop named `about` for LIVE mode:

   Inertia::render('admin-COEUAS/AdminCOEUASAbout', [
       'section' => 'history',            // optional: a section id to open first
       'about' => [
           'content' => [...],            // same shape as aboutContent.js
           'meta'    => [...],            // status, publishedAt, scheduledAt,
                                          // hasUnpublishedChanges, updatedBy, updatedAt
           'files'   => ['hero.jpg'],     // optional: file names for suggestions
           'history' => [...],            // audit_logs rows for this page
           'previewUrl' => 'https://...', // optional signed preview link
       ],
       'uploaded' => null,                // after an upload: the stored file name
   ]);

   Upload: save the file in public/images/coe-uas/about/ and flash the stored
   name back as the `uploaded` prop. LIVE requests are in ENDPOINTS. The
   controller must write audit_logs and soft-delete removed records.
==================================================================== */

const BASE = "/admin/coeuas"; // keep in sync with coeuasRoutes.js
const ENDPOINTS = {
    save: `${BASE}/about`, // PUT   { content }        save as draft
    publish: `${BASE}/about/publish`, // POST  { content }        save + publish now
    schedule: `${BASE}/about/schedule`, // POST  { content, at }    save + publish later
    unpublish: `${BASE}/about/unpublish`, // POST
    upload: `${BASE}/media/upload`, // POST  multipart { file }
};

const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();
let counter = 0;
const uid = () => `n${Date.now().toString(36)}${(counter += 1)}`;

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const LINK = /^(\/|https?:|mailto:|tel:|#)/;
const LINK_MSG = "Start with / for a page, # for a section, or https:// for a website.";

const TONES = [
    { value: "light", label: "Light (white)" },
    { value: "dark", label: "Dark (black)" },
    { value: "navy", label: "Navy" },
    { value: "blue", label: "Blue" },
];

const DEVICES = [
    { key: "desktop", label: "Desktop", w: 1280 },
    { key: "tablet", label: "Tablet", w: 820 },
    { key: "mobile", label: "Mobile", w: 390 },
];

/* ------------------------------ helpers -------------------------------- */

const clone = (v) => JSON.parse(JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = (t = "") => String(t).replace(/\*/g, "");
const toNum = (v) => (v === "" || v === null || v === undefined ? "" : Number(v));

const getIn = (obj, path) => path.reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
function setIn(obj, path, value) {
    let o = obj;
    for (let i = 0; i < path.length - 1; i += 1) {
        if (o[path[i]] === null || o[path[i]] === undefined || typeof o[path[i]] !== "object") o[path[i]] = {};
        o = o[path[i]];
    }
    o[path[path.length - 1]] = value;
}

const move = (list, from, to) => {
    if (!Array.isArray(list) || to < 0 || to >= list.length) return;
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

function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/* same merge the public page does, so the form always holds the full shape */
function normalize(content) {
    const c = clone(content || {});
    const d = clone(defaultAboutContent);
    const out = { ...d, ...c, hero: { ...d.hero, ...(c.hero || {}) } };
    out.hero.titleLines = Array.isArray(out.hero.titleLines) ? out.hero.titleLines : [];
    out.hero.stats = Array.isArray(out.hero.stats) ? out.hero.stats : [];
    out.ticker = Array.isArray(out.ticker) ? out.ticker : [];
    out.sections = (Array.isArray(out.sections) ? out.sections : []).map((s) => ({ ...s, blocks: Array.isArray(s.blocks) ? s.blocks : [] }));
    return out;
}

function collectFiles(node, found = new Set()) {
    if (Array.isArray(node)) node.forEach((x) => collectFiles(x, found));
    else if (node && typeof node === "object") {
        Object.entries(node).forEach(([k, v]) => {
            if (k === "file" && typeof v === "string" && v && !/^(https?:|\/)/.test(v)) found.add(v);
            else collectFiles(v, found);
        });
    }
    return found;
}

/* ------------------------- field and block specs -------------------------
   One small description per block type. The forms are drawn from these, so
   adding a block type in About.jsx = adding one entry here.
   field: { key, label, type: text|textarea|number|select|bool|list|file,
            req, link, wide, drop, rows, options, number, noun, multiline }
   list : { key, label, noun, summary(item), fields[], make(), max? }       */

const text = (key, label, o = {}) => ({ key, label, type: "text", ...o });
const area = (key, label, o = {}) => ({ key, label, type: "textarea", ...o });
const lines = (key, label, noun, o = {}) => ({ key, label, type: "list", noun, ...o });

const BLOCKS = {
    split: {
        label: "Text and image",
        help: "Paragraphs on one side, a photo on the other. Clear the image file to show text only.",
        fields: [
            text("title", "Heading (optional)", { wide: true }),
            lines("paragraphs", "Paragraphs", "paragraph", { multiline: true }),
            lines("points", "Highlights (small chips)", "highlight"),
            { key: "file", label: "Image file", type: "file", drop: true },
            text("alt", "Image description"),
            { key: "reverse", label: "Put the image on the left", type: "bool" },
        ],
        lists: [],
        make: () => ({ paragraphs: [""], points: [], alt: "" }),
    },
    stats: {
        label: "Numbers",
        help: "A row of figures. Turn on “as written” for years so they do not count up.",
        fields: [],
        lists: [{
            key: "items", label: "Numbers", noun: "number", summary: (it) => `${it.n ?? ""}${it.suffix || ""} ${it.label || ""}`.trim(),
            fields: [text("label", "Label", { req: true }), { key: "n", label: "Number", type: "number", req: true }, text("suffix", "After the number (for example +)"), text("unit", "Unit"), { key: "plain", label: "Show as written (no count-up)", type: "bool" }],
            make: () => ({ id: uid(), label: "", n: "", suffix: "", unit: "" }),
        }],
        make: () => ({ items: [{ id: uid(), label: "", n: "", suffix: "", unit: "" }] }),
    },
    cards: {
        label: "Cards",
        help: "A row of cards. A card with a link becomes clickable.",
        fields: [{ key: "cols", label: "Cards per row", type: "select", number: true, options: [1, 2, 3, 4].map((n) => ({ value: n, label: String(n) })) }],
        lists: [{
            key: "items", label: "Cards", noun: "card", summary: (it) => it.title,
            fields: [
                text("tag", "Small label"), text("title", "Title", { req: true }),
                area("text", "Text", { rows: 2 }), lines("list", "Bullet list (optional)", "bullet"),
                text("href", "Link (optional)", { link: true }), text("linkLabel", "Link text"), { key: "file", label: "Image file (optional)", type: "file" },
            ],
            make: () => ({ id: uid(), tag: "", title: "", text: "" }),
        }],
        make: () => ({ cols: 3, items: [{ id: uid(), tag: "", title: "", text: "" }] }),
    },
    tabs: {
        label: "Tabs",
        help: "One tab per topic. Each tab has a title, text, bullet points and an optional link.",
        fields: [],
        lists: [{
            key: "items", label: "Tabs", noun: "tab", summary: (it) => it.tab,
            fields: [
                text("tab", "Tab name", { req: true }), text("title", "Title", { req: true }),
                area("text", "Text", { rows: 2 }), lines("points", "Bullet points", "point"),
                text("href", "Link (optional)", { link: true }), text("linkLabel", "Link text"),
            ],
            make: () => ({ id: uid(), tab: "", title: "", text: "", points: [] }),
        }],
        make: () => ({ items: [{ id: uid(), tab: "", title: "", text: "", points: [] }] }),
    },
    timeline: {
        label: "Timeline",
        help: "Milestones in order, oldest first. Mark the one happening now.",
        fields: [],
        lists: [{
            key: "items", label: "Milestones", noun: "milestone", summary: (it) => `${it.year || ""} ${it.title || ""}`.trim(),
            fields: [text("year", "Year or label", { req: true }), text("title", "Title", { req: true }), area("text", "Text", { rows: 2 }), { key: "current", label: "Happening now", type: "bool" }],
            make: () => ({ id: uid(), year: "", title: "", text: "" }),
        }],
        make: () => ({ items: [{ id: uid(), year: "", title: "", text: "" }] }),
    },
    org: {
        label: "Organisation chart",
        help: "A top box with groups underneath, plus buttons to related pages.",
        fields: [text("rootLabel", "Small label"), text("root", "Top box title", { req: true }), area("rootText", "Top box text", { rows: 2 }), text("note", "Note under the top box", { wide: true })],
        lists: [
            {
                key: "nodes", label: "Groups", noun: "group", summary: (it) => it.title,
                fields: [text("title", "Title", { req: true }), area("text", "Text", { rows: 2 })],
                make: () => ({ id: uid(), title: "", text: "" }),
            },
            {
                key: "links", label: "Buttons", noun: "button", summary: (it) => it.label,
                fields: [text("label", "Button text", { req: true }), text("href", "Link", { req: true, link: true })],
                make: () => ({ id: uid(), label: "", href: "" }),
            },
        ],
        make: () => ({ root: "", rootLabel: "", rootText: "", nodes: [{ id: uid(), title: "", text: "" }], links: [] }),
    },
    tags: {
        label: "Tags",
        help: "A row of short words.",
        fields: [text("title", "Heading (optional)", { wide: true }), lines("items", "Tags", "tag", { req: true })],
        lists: [],
        make: () => ({ title: "", items: [""] }),
    },
    people: {
        label: "People",
        help: "Photo cards for people. Add a link to open a profile.",
        fields: [text("title", "Heading (optional)", { wide: true })],
        lists: [{
            key: "items", label: "People", noun: "person", summary: (it) => it.name,
            fields: [text("name", "Name", { req: true }), text("role", "Role"), { key: "file", label: "Photo file", type: "file" }, text("href", "Profile link (optional)", { link: true })],
            make: () => ({ id: uid(), name: "", role: "", file: "" }),
        }],
        make: () => ({ title: "", items: [{ id: uid(), name: "", role: "", file: "" }] }),
    },
    gallery: {
        label: "Photo gallery",
        help: "A grid of photos.",
        fields: [],
        lists: [{
            key: "items", label: "Photos", noun: "photo", summary: (it) => it.alt || it.file,
            fields: [{ key: "file", label: "Image file", type: "file", req: true }, text("alt", "Image description")],
            make: () => ({ id: uid(), file: "", alt: "" }),
        }],
        make: () => ({ items: [{ id: uid(), file: "", alt: "" }] }),
    },
    cta: {
        label: "Call to action bar",
        help: "One sentence and one button.",
        fields: [area("text", "Sentence", { req: true, rows: 2 }), text("label", "Button text", { req: true }), text("href", "Button link", { req: true, link: true })],
        lists: [],
        make: () => ({ text: "", label: "", href: "" }),
    },
};

const blockHint = (b) => {
    const t = b.title || b.root || b.text || (b.paragraphs || [])[0] || "";
    const n = ["items", "nodes"].map((k) => (Array.isArray(b[k]) ? b[k].length : 0)).find(Boolean) || 0;
    return [t && String(t).slice(0, 70), n ? `${n} item${n === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
};

const HERO_STATS = {
    key: "stats", label: "At a glance (numbers under the hero)", noun: "number", max: 6,
    summary: (it) => `${it.n ?? ""} ${it.label || ""}`.trim(),
    fields: [text("label", "Label", { req: true }), { key: "n", label: "Number", type: "number", req: true }, text("note", "Short note", { wide: true }), { key: "plain", label: "Show as written (no count-up), good for years", type: "bool" }],
    make: () => ({ id: uid(), label: "", n: "", note: "" }),
};

/* ------------------------------ validation ------------------------------- */

function checkFields(e, fields, obj, base) {
    fields.forEach((f) => {
        const v = obj ? obj[f.key] : undefined;
        const k = `${base}.${f.key}`;
        if (f.type === "list") {
            const arr = Array.isArray(v) ? v : [];
            if (f.req && !arr.some((x) => String(x).trim())) e[k] = "Add at least one.";
            else if (arr.some((x) => !String(x).trim())) e[k] = "Fill in or remove the empty lines.";
            return;
        }
        if (f.type === "bool" || f.type === "select") return;
        const s = String(v ?? "").trim();
        if (f.req && !s) e[k] = "Fill this in.";
        else if (f.link && s && !LINK.test(s)) e[k] = LINK_MSG;
    });
}

function validate(f) {
    const e = {};
    const h = f.hero || {};
    const titleLines = (h.titleLines || []).filter((l) => String(l).trim());
    const ids = f.sections.map((s) => s.id);

    if (!titleLines.length) e["hero.titleLines"] = "Add at least one title line.";
    else if ((h.titleLines || []).some((l) => !String(l).trim())) e["hero.titleLines"] = "Fill in or remove the empty lines.";
    if (h.highlight && !(h.titleLines || []).includes(h.highlight)) e["hero.highlight"] = "Choose one of the title lines, or none.";
    if (h.primary) {
        if (!String(h.primary.label || "").trim()) e["hero.primary.label"] = "Add the button text.";
        if (!ids.includes(h.primary.target)) e["hero.primary.target"] = "Choose a section that exists.";
    }
    if (h.secondary) {
        if (!String(h.secondary.label || "").trim()) e["hero.secondary.label"] = "Add the button text.";
        if (!LINK.test(String(h.secondary.href || "").trim())) e["hero.secondary.href"] = LINK_MSG;
    }
    (h.stats || []).forEach((s, i) => checkFields(e, HERO_STATS.fields, s, `hero.stats.${s.id ?? i}`));
    if ((f.ticker || []).some((t) => !String(t).trim())) e.ticker = "Fill in or remove the empty lines.";
    if (f.mediaBase && !String(f.mediaBase).endsWith("/")) e["footer.mediaBase"] = "End the folder with a slash, for example /images/coe-uas/about/.";

    const seen = new Set();
    f.sections.forEach((s) => {
        const b = `sec.${s.id}`;
        if (!SLUG.test(s.id)) e[`${b}.id`] = "Use lowercase letters, numbers and hyphens only.";
        else if (seen.has(s.id)) e[`${b}.id`] = "Another section already uses this id.";
        seen.add(s.id);
        if (!String(s.title || "").trim()) e[`${b}.title`] = "Give the section a title.";
        s.blocks.forEach((blk, bi) => {
            const spec = BLOCKS[blk.type];
            if (!spec) return;
            const base = `${b}.${blk.id ?? `blk-${bi}`}`;
            checkFields(e, spec.fields, blk, base);
            spec.lists.forEach((l) => (blk[l.key] || []).forEach((it, ii) => checkFields(e, l.fields, it, `${base}.${l.key}.${it.id ?? ii}`)));
        });
    });
    return e;
}

/* -------------------------------- icons ---------------------------------- */

function Icon({ name, size = 18 }) {
    const p = {
        plus: <path d="M12 5v14M5 12h14" />,
        trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
        up: <path d="m6 14 6-6 6 6" />,
        down: <path d="m6 10 6 6 6-6" />,
        eye: (<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
        eyeoff: (<><path d="M2 12s4-7 10-7c2 0 3.8.7 5.3 1.7M22 12s-4 7-10 7c-2 0-3.8-.7-5.3-1.7" /><path d="M4 4l16 16" /></>),
        save: (<><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8M8 21v-7h8v7" /></>),
        upload: <path d="M12 16V4m0 0-4 4m4-4 4 4M4 20h16" />,
        clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
        unlink: <path d="m9 15 6-6M7 13l-2 2a4 4 0 0 0 6 6l2-2M17 11l2-2a4 4 0 0 0-6-6l-2 2M4 4l16 16" />,
        more: (<><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>),
        alert: (<><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17h.01" /></>),
        check: <path d="m5 12 5 5 9-10" />,
        close: <path d="M18 6 6 18M6 6l12 12" />,
        image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>),
        external: (<><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><path d="M15 3h6v6M10 14 21 3" /></>),
        desktop: (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>),
        tablet: (<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M11 18h2" /></>),
        mobile: (<><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>),
        target: (<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>),
    }[name];
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>
    );
}

/* ------------------------------ small parts ------------------------------ */

const Ctx = createContext(null);
const useCtx = () => useContext(Ctx);

function Toggle({ checked, onChange, label }) {
    return (
        <label className="ca-switch">
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
            <i aria-hidden="true" />
            <span>{label}</span>
        </label>
    );
}

function Mover({ index, count, onMove, onDelete, deleteLabel }) {
    return (
        <div className="ca-mover">
            <button type="button" className="ca-iconbtn" disabled={index === 0} onClick={() => onMove(index - 1)} aria-label="Move up"><Icon name="up" size={16} /></button>
            <button type="button" className="ca-iconbtn" disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label="Move down"><Icon name="down" size={16} /></button>
            <button type="button" className="ca-iconbtn is-danger" onClick={onDelete} aria-label={deleteLabel}><Icon name="trash" size={16} /></button>
        </div>
    );
}

function PanelHead({ title, text: sub, children }) {
    return (
        <div className="ca-panel-head">
            <div><h2>{title}</h2><p>{sub}</p></div>
            {children}
        </div>
    );
}

const Err = ({ id, error }) => (error ? <em className="ca-error" id={id}><Icon name="alert" size={13} /> {error}</em> : null);

/* a list of plain lines (paragraphs, bullets, tags, ticker words) */
function StringList({ spec, path, error }) {
    const { form, edit, put } = useCtx();
    const items = getIn(form, path) || [];
    const noun = spec.noun || "line";
    const add = () => edit((d) => { const a = getIn(d, path); if (Array.isArray(a)) a.push(""); else setIn(d, path, [""]); });
    return (
        <div className={`ca-field ca-strings ${error ? "has-error" : ""}`}>
            <span className="ca-field-top">
                <span>{spec.label}{spec.req && <b className="ca-req"> *</b>}</span>
                <button type="button" className="ca-btn-small" onClick={add}><Icon name="plus" size={14} /> Add {noun}</button>
            </span>
            {items.length === 0 && <p className="ca-empty is-small">{spec.emptyText || `No ${noun}s yet.`}</p>}
            <ol className="ca-strlist">
                {items.map((t, i) => (
                    <li key={i}>
                        <span className="ca-no is-sm">{i + 1}</span>
                        {spec.multiline
                            ? <textarea className="ca-input" rows={3} aria-label={`${noun} ${i + 1}`} value={t} onChange={(e) => put([...path, i], e.target.value)} />
                            : <input className="ca-input" aria-label={`${noun} ${i + 1}`} value={t} onChange={(e) => put([...path, i], e.target.value)} />}
                        <Mover index={i} count={items.length} deleteLabel={`Delete ${noun} ${i + 1}`}
                            onMove={(to) => edit((d) => move(getIn(d, path), i, to))}
                            onDelete={() => edit((d) => { getIn(d, path).splice(i, 1); })} />
                    </li>
                ))}
            </ol>
            <Err error={error} />
        </div>
    );
}

/* an image file name, with suggestions, a thumbnail and an upload button */
function FileField({ spec, path, error }) {
    const { form, put, upload } = useCtx();
    const value = getIn(form, path) || "";
    const ref = useRef(null);
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [value]);
    const src = value ? (/^(https?:|\/)/.test(value) ? value : `${form.mediaBase || "/"}${value}`) : "";
    const show = src && !bad;
    return (
        <div className={`ca-field ${error ? "has-error" : ""}`}>
            <span className="ca-field-top"><span>{spec.label}{spec.req && <b className="ca-req"> *</b>}</span></span>
            <div className="ca-file">
                <span className={`ca-thumb ${show ? "has-item" : ""}`}>{show ? <img src={src} alt="" onError={() => setBad(true)} /> : <Icon name="image" size={18} />}</span>
                <input className="ca-input" list="ca-files" value={value} placeholder="photo.jpg" onChange={(e) => put(path, e.target.value.trim(), spec.drop)} />
                <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files[0]; if (file) upload(file, (name) => put(path, name, spec.drop)); e.target.value = ""; }} />
                <button type="button" className="ca-btn-small" onClick={() => ref.current?.click()}><Icon name="upload" size={14} /> Upload</button>
            </div>
            {!error && value && bad && <em className="ca-hint">No file with this name in {form.mediaBase || "the images folder"}. The page shows a placeholder.</em>}
            <Err error={error} />
        </div>
    );
}

/* one field, drawn from its spec and bound to a path in the content */
function Input({ spec, path, errKey }) {
    const { form, put, errors } = useCtx();
    const errId = useId();
    const value = getIn(form, path);
    const error = errKey ? errors[errKey] : null;

    if (spec.type === "bool") return <div className="ca-field-end"><Toggle checked={!!value} onChange={(v) => put(path, v)} label={spec.label} /></div>;
    if (spec.type === "list") return <StringList spec={spec} path={path} error={error} />;
    if (spec.type === "file") return <FileField spec={spec} path={path} error={error} />;

    const onChange = (raw) => {
        if (spec.type === "number") put(path, toNum(raw));
        else if (spec.type === "select" && spec.number) put(path, Number(raw));
        else put(path, raw, spec.drop);
    };
    const common = { className: "ca-input", value: value ?? "", "aria-invalid": error ? "true" : undefined, "aria-describedby": error ? errId : undefined, onChange: (e) => onChange(e.target.value) };
    return (
        <label className={`ca-field ${error ? "has-error" : ""}`}>
            <span className="ca-field-top"><span>{spec.label}{spec.req && <b className="ca-req"> *</b>}</span></span>
            {spec.type === "textarea" && <textarea {...common} rows={spec.rows || 3} />}
            {spec.type === "select" && <select {...common}>{spec.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
            {(spec.type === "text" || spec.type === "number") && <input {...common} type={spec.type} />}
            {spec.hint && !error && <em className="ca-hint">{spec.hint}</em>}
            <Err id={errId} error={error} />
        </label>
    );
}

/* lay a set of fields out in a responsive grid */
function Fields({ fields, base, errBase }) {
    return (
        <div className="ca-fields">
            {fields.map((f) => {
                const wide = f.wide ?? ["textarea", "list"].includes(f.type);
                return (
                    <div key={f.key} className={wide ? "is-wide" : undefined}>
                        <Input spec={f} path={[...base, f.key]} errKey={`${errBase}.${f.key}`} />
                    </div>
                );
            })}
        </div>
    );
}

/* a list of items (cards, tabs, milestones...) */
function Collection({ spec, path, errBase }) {
    const { form, edit, askDelete } = useCtx();
    const items = getIn(form, path) || [];
    const atMax = spec.max && items.length >= spec.max;
    const add = () => edit((d) => { const a = getIn(d, path); const n = spec.make(); if (Array.isArray(a)) a.push(n); else setIn(d, path, [n]); });
    return (
        <div className="ca-block">
            <div className="ca-block-head">
                <div><h3>{spec.label}</h3><small>{items.length} in total{spec.max ? `, up to ${spec.max}` : ""}</small></div>
                <button type="button" className="ca-btn-small" disabled={atMax} onClick={add}><Icon name="plus" size={15} /> Add {spec.noun}</button>
            </div>
            {items.length === 0 && <p className="ca-empty">Nothing here yet. This part of the page stays empty.</p>}
            <ol className="ca-list">
                {items.map((it, i) => {
                    const name = spec.summary(it);
                    const hidden = it.visible === false;
                    return (
                        <li key={it.id ?? i} className={`ca-card ${hidden ? "is-hidden" : ""}`}>
                            <div className="ca-card-top">
                                <span className="ca-no">{i + 1}</span>
                                <strong>{name || `New ${spec.noun}`}</strong>
                                {hidden && <span className="ca-pill is-off">Hidden</span>}
                                <Toggle checked={!hidden} onChange={(on) => edit((d) => { const t = getIn(d, [...path, i]); if (on) delete t.visible; else t.visible = false; })} label={hidden ? "Hidden" : "Shown"} />
                                <Mover index={i} count={items.length} deleteLabel={`Delete ${name || spec.noun}`}
                                    onMove={(to) => edit((d) => move(getIn(d, path), i, to))}
                                    onDelete={() => askDelete({ what: name || `this ${spec.noun}`, onConfirm: () => edit((d) => { getIn(d, path).splice(i, 1); }) })} />
                            </div>
                            <Fields fields={spec.fields} base={[...path, i]} errBase={`${errBase}.${it.id ?? i}`} />
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

/* ------------------------------- editors --------------------------------- */

function HeroButton({ k, title }) {
    const { form, edit } = useCtx();
    const b = form.hero[k];
    const primary = k === "primary";
    const targets = form.sections.map((s) => ({ value: s.id, label: plain(s.title) || s.id }));
    return (
        <div className="ca-subcard">
            <Toggle checked={!!b} label={title} onChange={(on) => edit((d) => {
                if (!on) d.hero[k] = null; // null hides it; a missing key would bring back the default
                else d.hero[k] = primary ? { label: "", target: (d.sections[0] && d.sections[0].id) || "" } : { label: "", href: "/" };
            })} />
            {b && (
                <div className="ca-grid-2">
                    <Input spec={text("label", "Button text", { req: true })} path={["hero", k, "label"]} errKey={`hero.${k}.label`} />
                    {primary
                        ? <Input spec={{ key: "target", label: "Scrolls to section", type: "select", options: targets }} path={["hero", k, "target"]} errKey="hero.primary.target" />
                        : <Input spec={text("href", "Opens page", { req: true, link: true })} path={["hero", k, "href"]} errKey="hero.secondary.href" />}
                </div>
            )}
        </div>
    );
}

function HeroEditor() {
    const { form } = useCtx();
    const lineOptions = [{ value: "", label: "None" }, ...form.hero.titleLines.filter((l) => l.trim()).map((l) => ({ value: l, label: l }))];
    return (
        <>
            <PanelHead title="Hero and at a glance" text="The first screen of the About page: title, intro, two buttons, a photo and the numbers underneath." />
            <div className="ca-stack">
                <Input spec={text("eyebrow", "Small heading above the title")} path={["hero", "eyebrow"]} />
                <Input spec={lines("titleLines", "Title lines", "line", { req: true })} path={["hero", "titleLines"]} errKey="hero.titleLines" />
                <Input spec={{ key: "highlight", label: "Line with the blue accent", type: "select", options: lineOptions }} path={["hero", "highlight"]} errKey="hero.highlight" />
                <Input spec={area("lede", "Intro text")} path={["hero", "lede"]} />
            </div>

            <div className="ca-block">
                <div className="ca-block-head"><div><h3>Buttons</h3><small>Switch one off to hide it</small></div></div>
                <HeroButton k="primary" title="Main button (scrolls down the page)" />
                <HeroButton k="secondary" title="Second button (opens another page)" />
            </div>

            <div className="ca-block">
                <div className="ca-block-head"><div><h3>Photo and caption</h3><small>Leave the file empty for the dark background</small></div></div>
                <div className="ca-fields">
                    <div className="is-wide"><Input spec={{ key: "file", label: "Hero photo file", type: "file" }} path={["hero", "file"]} /></div>
                    <Input spec={text("place", "Caption: place")} path={["hero", "caption", "place"]} />
                    <Input spec={text("note", "Caption: note")} path={["hero", "caption", "note"]} />
                </div>
            </div>

            <Collection spec={HERO_STATS} path={["hero", "stats"]} errBase="hero.stats" />
        </>
    );
}

function TickerEditor() {
    return (
        <>
            <PanelHead title="Ticker" text="The scrolling band of words under the menu. Remove every word to hide the band." />
            <Input spec={lines("ticker", "Words", "word", { emptyText: "No words. The band is hidden." })} path={["ticker"]} errKey="ticker" />
        </>
    );
}

function FooterEditor() {
    return (
        <>
            <PanelHead title="Footer and images" text="The line at the bottom of the page, and where image files are found." />
            <div className="ca-stack">
                <Input spec={text("footer", "Footer text")} path={["footer"]} />
                <Input spec={text("mediaBase", "Image folder", { hint: "Image file names on this page are read from this folder inside public/." })} path={["mediaBase"]} errKey="footer.mediaBase" />
                <Input spec={{ key: "showSlotHints", label: "Show “Add image” hints where a photo is missing", type: "bool" }} path={["showSlotHints"]} />
            </div>
        </>
    );
}

function BlockCard({ si, bi, count }) {
    const { form, edit, askDelete, openBlocks, toggleBlock } = useCtx();
    const s = form.sections[si];
    const b = s.blocks[bi];
    const id = b.id ?? `blk-${bi}`;
    const spec = BLOCKS[b.type];
    const open = !!openBlocks[id];
    const hidden = b.visible === false;
    const base = ["sections", si, "blocks", bi];
    const errBase = `sec.${s.id}.${id}`;
    const bodyId = useId();
    return (
        <li className={`ca-card ca-blk ${hidden ? "is-hidden" : ""}`}>
            <div className="ca-card-top">
                <button type="button" className="ca-blk-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => toggleBlock(id)}>
                    <span className={`ca-chev ${open ? "is-open" : ""}`}><Icon name="down" size={16} /></span>
                    <span className="ca-blk-name"><strong>{spec ? spec.label : `Unknown block (${b.type})`}</strong><small>{blockHint(b) || "Empty"}</small></span>
                </button>
                {hidden && <span className="ca-pill is-off">Hidden</span>}
                <Toggle checked={!hidden} onChange={(on) => edit((d) => { const t = d.sections[si].blocks[bi]; if (on) delete t.visible; else t.visible = false; })} label={hidden ? "Hidden" : "Shown"} />
                <Mover index={bi} count={count} deleteLabel={`Delete ${spec ? spec.label : "block"}`}
                    onMove={(to) => edit((d) => move(d.sections[si].blocks, bi, to))}
                    onDelete={() => askDelete({ what: spec ? spec.label : "this block", onConfirm: () => edit((d) => { d.sections[si].blocks.splice(bi, 1); }) })} />
            </div>
            {open && (
                <div className="ca-blk-body" id={bodyId}>
                    {!spec && <p className="ca-empty">The public page does not know this block type, so it is skipped there. You can hide or delete it.</p>}
                    {spec && <p className="ca-hint">{spec.help}</p>}
                    {spec && spec.fields.length > 0 && <Fields fields={spec.fields} base={base} errBase={errBase} />}
                    {spec && spec.lists.map((l) => <Collection key={l.key} spec={l} path={[...base, l.key]} errBase={`${errBase}.${l.key}`} />)}
                </div>
            )}
        </li>
    );
}

function SectionEditor({ si }) {
    const { form, saved, errors, edit, askDelete, setActive, toggleBlock } = useCtx();
    const s = form.sections[si];
    const [newType, setNewType] = useState("split");
    const isNew = !saved.sections.some((x) => x.id === s.id);
    const base = `sec.${s.id}`;
    const idError = errors[`${base}.id`];

    const rename = (raw) => {
        const v = raw.toLowerCase().replace(/\s+/g, "-");
        edit((d) => {
            const sec = d.sections[si];
            if (d.hero && d.hero.primary && d.hero.primary.target === sec.id) d.hero.primary.target = v;
            sec.id = v;
        });
        setActive(`sec:${v}`);
    };

    const addBlock = () => {
        const blk = { type: newType, id: uid(), ...BLOCKS[newType].make() };
        edit((d) => { d.sections[si].blocks.push(blk); });
        toggleBlock(blk.id, true);
    };

    return (
        <>
            <PanelHead title={plain(s.title) || "New section"} text={`Anchor: #${s.id}. ${s.nav ? `Shown in the menu as “${s.nav}”.` : "Not in the menu."}`}>
                <div className="ca-actions">
                    <Toggle checked={s.visible !== false} onChange={(on) => edit((d) => { if (on) delete d.sections[si].visible; else d.sections[si].visible = false; })} label={s.visible === false ? "Hidden from the page" : "Shown on the page"} />
                    <Mover index={si} count={form.sections.length} deleteLabel={`Delete section ${plain(s.title)}`}
                        onMove={(to) => edit((d) => move(d.sections, si, to))}
                        onDelete={() => askDelete({ what: plain(s.title) || "this section", note: "All its blocks go with it.", onConfirm: () => { edit((d) => { d.sections.splice(si, 1); }); setActive("hero"); } })} />
                </div>
            </PanelHead>

            <div className="ca-fields">
                <label className={`ca-field ${isNew ? "" : "is-locked"} ${idError ? "has-error" : ""}`}>
                    <span className="ca-field-top"><span>Section id</span></span>
                    <input className="ca-input" value={s.id} readOnly={!isNew} onChange={(e) => rename(e.target.value)} />
                    {idError
                        ? <Err error={idError} />
                        : <em className="ca-hint">{isNew ? "Used in the link (#id). Set it before you save." : "Locked: saved links point to it."}</em>}
                </label>
                <Input spec={{ key: "tone", label: "Background", type: "select", options: TONES }} path={["sections", si, "tone"]} />
                <Input spec={text("nav", "Menu label", { hint: "Leave empty to keep this section out of the sticky menu." })} path={["sections", si, "nav"]} />
                <Input spec={text("eyebrow", "Small heading")} path={["sections", si, "eyebrow"]} />
                <div className="is-wide"><Input spec={text("title", "Title", { req: true, hint: "Put *stars* around the words that should get the blue accent." })} path={["sections", si, "title"]} errKey={`${base}.title`} /></div>
                <div className="is-wide"><Input spec={area("lede", "Intro text", { rows: 2 })} path={["sections", si, "lede"]} /></div>
            </div>

            <div className="ca-block">
                <div className="ca-block-head">
                    <div><h3>Blocks</h3><small>{s.blocks.length} in this section, shown top to bottom</small></div>
                    <div className="ca-actions">
                        <select className="ca-input ca-select-sm" aria-label="Block type" value={newType} onChange={(e) => setNewType(e.target.value)}>
                            {Object.entries(BLOCKS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                        <button type="button" className="ca-btn-small" onClick={addBlock}><Icon name="plus" size={15} /> Add block</button>
                    </div>
                </div>
                {s.blocks.length === 0 && <p className="ca-empty">No blocks yet. A section with nothing inside is skipped on the page.</p>}
                <ol className="ca-list">
                    {s.blocks.map((b, bi) => <BlockCard key={b.id ?? bi} si={si} bi={bi} count={s.blocks.length} />)}
                </ol>
            </div>
        </>
    );
}

/* --------------------------- other tabs / modals -------------------------- */

const ACTION_TONE = { CREATE: "is-new", UPDATE: "is-info", PUBLISH: "is-ok", UNPUBLISH: "is-warn", DELETE: "is-danger", RESTORE: "is-ok" };

function HistoryPanel({ history }) {
    return (
        <div className="ca-panel">
            <PanelHead title="History" text="Every change to this page, from the audit log." />
            {history.length === 0 && <p className="ca-empty">Nothing recorded yet.</p>}
            <ol className="ca-history">
                {history.map((h) => (
                    <li key={h.id}>
                        <span className={`ca-pill ${ACTION_TONE[h.action] || "is-info"}`}>{h.action}</span>
                        <div>
                            <strong>{h.label}</strong>
                            <small>{h.user} · {timeAgo(h.at)}</small>
                            {h.changes?.length > 0 && <ul>{h.changes.map((c, i) => <li key={i}>{c.field}: {c.from} → {c.to}</li>)}</ul>}
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    );
}

/* ---------------------------- LIVE DRAFT PREVIEW --------------------------
   The real public About page, fed with the current (unsaved) edits, drawn at a
   fixed device width and scaled down to fit the pane. `focus` is what the
   editor is working on: "__top", "__ticker", "__bottom" or a section id. */

function LivePreview({ content, focus, dirty, previewUrl, onClose }) {
    const [device, setDevice] = useState("desktop");
    const [follow, setFollow] = useState(true);
    const [scale, setScale] = useState(0.5);
    const [innerH, setInnerH] = useState(0);
    const boxRef = useRef(null);
    const innerRef = useRef(null);
    const width = DEVICES.find((d) => d.key === device).w;

    /* typing stays instant; the heavy page re-renders a beat later */
    const deferred = useDeferredValue(content);
    const updating = deferred !== content;

    /* fit the device width into the pane */
    useLayoutEffect(() => {
        const box = boxRef.current;
        if (!box) return undefined;
        const fit = () => setScale(Math.min(1, box.clientWidth / width) || 0.5);
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(box);
        return () => ro.disconnect();
    }, [width]);

    /* the scaled page does not take its scaled height in layout, so measure it */
    useEffect(() => {
        const el = innerRef.current;
        if (!el) return undefined;
        const measure = () => setInnerH(el.offsetHeight);
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [device]);

    /* follow what is being edited */
    useEffect(() => {
        if (!follow) return undefined;
        const t = setTimeout(() => {
            const box = boxRef.current;
            if (!box) return;
            if (focus === "__top") { box.scrollTo({ top: 0, behavior: "smooth" }); return; }
            if (focus === "__bottom") { box.scrollTo({ top: box.scrollHeight, behavior: "smooth" }); return; }
            const target = focus === "__ticker" ? box.querySelector(".ab-ticker") : box.querySelector(`section[id="${focus}"]`);
            if (!target) return;
            const offset = target.getBoundingClientRect().top - box.getBoundingClientRect().top;
            box.scrollTo({ top: Math.max(0, box.scrollTop + offset - 52 * scale), behavior: "smooth" });
        }, 160);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [focus, follow, device]);

    /* links inside the preview must not leave the editor; #section links still scroll */
    const stop = (e) => {
        const a = e.target.closest && e.target.closest("a");
        if (a && !(a.getAttribute("href") || "").startsWith("#")) e.preventDefault();
    };

    return (
        <aside className="ca-preview" aria-label="Live draft preview">
            <div className="ca-pv-bar">
                <div className="ca-pv-title">
                    <span className={`ca-live ${updating ? "is-busy" : ""}`}><i /> Live draft</span>
                    <small>{updating ? "Updating…" : dirty ? "Showing your unsaved edits" : "Matches the saved draft"}</small>
                </div>
                <div className="ca-pv-tools">
                    <div className="ca-seg" role="group" aria-label="Preview width">
                        {DEVICES.map((d) => (
                            <button key={d.key} type="button" className={device === d.key ? "is-on" : ""} aria-pressed={device === d.key} title={`${d.label} (${d.w}px)`} onClick={() => setDevice(d.key)}>
                                <Icon name={d.key} size={16} /><span>{d.label}</span>
                            </button>
                        ))}
                    </div>
                    <button type="button" className={`ca-iconbtn ${follow ? "is-on" : ""}`} aria-pressed={follow} title={follow ? "Following what you edit" : "Follow what you edit"} onClick={() => setFollow((v) => !v)}><Icon name="target" size={16} /></button>
                    {previewUrl && <a className="ca-iconbtn" href={previewUrl} target="_blank" rel="noreferrer" title="Open saved preview" aria-label="Open saved preview"><Icon name="external" size={16} /></a>}
                    <button type="button" className="ca-iconbtn ca-pv-close" onClick={onClose} aria-label="Close preview"><Icon name="close" size={16} /></button>
                </div>
            </div>

            <div className="ca-pv-box" ref={boxRef} onClickCapture={stop}>
                <div className="ca-pv-sizer" style={{ width: width * scale, height: innerH ? innerH * scale : undefined }}>
                    <div className="ca-pv-page" ref={innerRef} style={{ width, transform: `scale(${scale})` }}>
                        <PublicAbout content={deferred} />
                    </div>
                </div>
            </div>

            <div className="ca-pv-foot">
                <span>{width}px wide · {Math.round(scale * 100)}%</span>
                <span>Links are switched off here</span>
            </div>
        </aside>
    );
}

/* -------------------------------- sample data ----------------------------- */

const sampleMeta = {
    status: "published",
    publishedAt: minsAgo(60 * 26),
    scheduledAt: null,
    hasUnpublishedChanges: false,
    updatedBy: "Aisyah Rahman",
    updatedAt: minsAgo(60 * 26),
};

const sampleHistory = [
    { id: 3, user: "Aisyah Rahman", action: "PUBLISH", label: "About page", at: minsAgo(60 * 26), changes: [{ field: "History and milestones", from: "Previous version", to: "Updated" }] },
    { id: 2, user: "Aisyah Rahman", action: "UPDATE", label: "History and milestones", at: minsAgo(60 * 27), changes: [] },
    { id: 1, user: "Hafiz Roslan", action: "CREATE", label: "Awards and recognition", at: minsAgo(60 * 24 * 6), changes: [] },
];

/* -------------------------------- the page -------------------------------- */

export default function AdminCOEUASAbout() {
    const { props } = usePage();
    const live = Boolean(props.about?.content);
    const dialogTitleId = useId();

    const seed = useRef(
        live
            ? { content: normalize(props.about.content), meta: props.about.meta || sampleMeta, history: props.about.history || [] }
            : { content: normalize(defaultAboutContent), meta: sampleMeta, history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [form, setForm] = useState(() => clone(seed.content));
    const [meta, setMeta] = useState(seed.meta);
    const [localHistory, setLocalHistory] = useState(seed.history);
    const history = live ? props.about.history || [] : localHistory;

    const [tab, setTab] = useState("content");
    const [active, setActive] = useState(() => (props.section && seed.content.sections.some((s) => s.id === props.section) ? `sec:${props.section}` : "hero"));
    const [openBlocks, setOpenBlocks] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null); // { type: publish | schedule | unpublish | delete, ... }
    const [showPreview, setShowPreview] = useState(() => typeof window === "undefined" || window.innerWidth >= 1100);
    const [menu, setMenu] = useState(false);
    const [toast, setToast] = useState(null);
    const [scheduleAt, setScheduleAt] = useState("");
    const busyRef = useRef(false);
    const menuRef = useRef(null);

    useEffect(() => { if (live) setMeta(props.about.meta); }, [live, props.about?.meta]);

    const dirty = useMemo(() => !sameJson(form, saved), [form, saved]);
    const allErrors = useMemo(() => validate(form), [form]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const errorCount = (prefix) => Object.keys(errors).filter((k) => k === prefix || k.startsWith(`${prefix}.`)).length;
    const totalErrors = Object.keys(allErrors).length;

    /* what changed since the last save: drives the dots, the save bar and the publish dialog */
    const changes = useMemo(() => {
        const out = [];
        if (!sameJson(form.hero, saved.hero)) out.push({ key: "hero", label: "Hero and at a glance" });
        if (!sameJson(form.ticker, saved.ticker)) out.push({ key: "ticker", label: "Ticker" });
        if (form.footer !== saved.footer || form.mediaBase !== saved.mediaBase || !!form.showSlotHints !== !!saved.showSlotHints) out.push({ key: "footer", label: "Footer and images" });
        form.sections.forEach((s) => {
            const o = saved.sections.find((x) => x.id === s.id);
            if (!o || !sameJson(s, o)) out.push({ key: `sec:${s.id}`, label: `${plain(s.title) || s.id}${o ? "" : " (new)"}` });
        });
        saved.sections.forEach((o) => { if (!form.sections.some((s) => s.id === o.id)) out.push({ key: `del:${o.id}`, label: `${plain(o.title) || o.id} (removed)` }); });
        const common = (arr, other) => arr.filter((s) => other.some((x) => x.id === s.id)).map((s) => s.id).join();
        if (common(form.sections, saved.sections) !== common(saved.sections, form.sections)) out.push({ key: "order", label: "Section order" });
        return out;
    }, [form, saved]);
    const changedLabels = changes.map((c) => c.label);
    const changedKeys = changes.map((c) => c.key);
    const unpublished = dirty || meta.hasUnpublishedChanges;

    const files = useMemo(() => [...new Set([...collectFiles(form), ...(props.about?.files || [])])].sort(), [form, props.about?.files]);

    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 5000);
        return () => clearTimeout(t);
    }, [toast]);

    useEffect(() => {
        const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);

    /* warn before leaving with unsaved changes */
    useEffect(() => {
        const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", beforeUnload);
        const off = router.on("before", (event) => {
            const target = event?.detail?.visit?.url?.pathname || "";
            if (target.startsWith(`${BASE}/about`)) return undefined;
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and discard them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    /* Esc closes the full-screen preview on small screens */
    useEffect(() => {
        if (!showPreview) return undefined;
        const onKey = (e) => { if (e.key === "Escape" && window.innerWidth < 1100 && !dialog) setShowPreview(false); };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [showPreview, dialog]);

    const edit = (fn) => setForm((f) => { const copy = clone(f); fn(copy); return copy; });
    const put = (path, value, drop) => edit((d) => {
        setIn(d, path, value);
        if (drop && value === "") delete getIn(d, path.slice(0, -1))[path[path.length - 1]];
    });
    const askDelete = (info) => setDialog({ type: "delete", ...info });
    const toggleBlock = (id, force) => setOpenBlocks((o) => ({ ...o, [id]: force === undefined ? !o[id] : force }));
    const finishBusy = () => { setBusy(false); busyRef.current = false; };

    const addHistory = (action, label, list = []) =>
        setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes: list }, ...h]);
    const diffs = () => changedLabels.map((l) => ({ field: l, from: "Previous version", to: "Updated" }));

    const addSection = () => {
        const id = uid();
        edit((d) => { d.sections.push({ id, nav: "", eyebrow: "", title: "New *section*", lede: "", tone: "light", blocks: [] }); });
        setActive(`sec:${id}`);
        setTab("content");
    };

    const jumpToFirstError = () => {
        const first = Object.keys(allErrors)[0];
        if (!first) return;
        const [head, id, blockId] = first.split(".");
        setTab("content");
        if (head === "sec") {
            setActive(`sec:${id}`);
            if (blockId && blockId !== "id" && blockId !== "title") toggleBlock(blockId, true);
        } else setActive(head);
        setTimeout(() => document.querySelector(".ca-field.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    };

    /* ---- actions ---- */
    const saveDraft = () => {
        if (!dirty || busy) return;
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(form));
            setMeta((m) => ({ ...m, hasUnpublishedChanges: m.status === "published" ? true : m.hasUnpublishedChanges, updatedBy: "You", updatedAt: new Date().toISOString() }));
            if (!live) addHistory("UPDATE", changedLabels.join(", ") || "About page", diffs());
            setToast({ tone: "ok", text: totalErrors ? `Draft saved. ${totalErrors} field${totalErrors === 1 ? "" : "s"} still need attention before you can publish.` : "Draft saved. Visitors still see the published version." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: form }, { preserveScroll: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server rejected some values. Check the highlighted fields." }); } });
        else setTimeout(done, 350);
    };

    const startAction = (type) => {
        setMenu(false);
        if (type !== "unpublish") {
            setSubmitted(true);
            if (totalErrors) { setToast({ tone: "error", text: `Fix ${totalErrors} field${totalErrors === 1 ? "" : "s"} before publishing.` }); jumpToFirstError(); return; }
        }
        if (type === "schedule") setScheduleAt("");
        setDialog({ type });
    };

    const confirmAction = () => {
        const type = dialog.type;
        if (type === "schedule" && (!scheduleAt || new Date(scheduleAt).getTime() <= Date.now())) { setToast({ tone: "error", text: "Choose a date and time in the future." }); return; }
        setBusy(true); busyRef.current = true;
        const at = type === "schedule" ? new Date(scheduleAt).toISOString() : null;

        const done = () => {
            const now = new Date().toISOString();
            setSaved(clone(form));
            setMeta((m) => ({
                ...m,
                status: type === "unpublish" ? "draft" : type === "schedule" ? "scheduled" : "published",
                publishedAt: type === "publish" ? now : m.publishedAt,
                scheduledAt: type === "schedule" ? at : null,
                hasUnpublishedChanges: false,
                updatedBy: "You",
                updatedAt: now,
            }));
            if (!live) addHistory(type === "unpublish" ? "UNPUBLISH" : "PUBLISH", "About page", type === "unpublish" ? [] : diffs());
            setDialog(null);
            setSubmitted(false);
            setToast({ tone: "ok", text: type === "publish" ? "Published. Visitors now see these changes." : type === "schedule" ? `Scheduled for ${formatDate(at)}.` : "Unpublished. The About page is no longer public." });
            finishBusy();
        };
        const fail = () => { finishBusy(); setDialog(null); setToast({ tone: "error", text: "Something went wrong. Nothing was changed." }); };

        if (live) {
            const target = type === "publish" ? ENDPOINTS.publish : type === "schedule" ? ENDPOINTS.schedule : ENDPOINTS.unpublish;
            router.post(target, type === "unpublish" ? {} : { content: form, at }, { preserveScroll: true, onSuccess: done, onError: fail });
        } else setTimeout(done, 400);
    };

    const confirmDelete = () => {
        dialog.onConfirm();
        if (!live) addHistory("DELETE", dialog.what, [{ field: "Moved to Trash", from: dialog.what, to: "(deleted)" }]);
        setToast({ tone: "ok", text: `“${dialog.what}” moved to Trash. It leaves the About page when you publish.` });
        setDialog(null);
    };

    const upload = (file, done) => {
        if (live) {
            router.post(ENDPOINTS.upload, { file }, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: (page) => { done(page?.props?.uploaded || file.name); setToast({ tone: "ok", text: `${file.name} uploaded.` }); },
                onError: () => setToast({ tone: "error", text: "The upload failed. Try a smaller image." }),
            });
        } else {
            done(file.name);
            setToast({ tone: "ok", text: `${file.name} chosen (sample data, not stored).` });
        }
    };

    /* Ctrl / Cmd + S saves the draft */
    useEffect(() => {
        const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { form, saved, edit, put, errors, askDelete, openBlocks, toggleBlock, setActive, upload };

    const si = active.startsWith("sec:") ? form.sections.findIndex((s) => `sec:${s.id}` === active) : -1;
    let panel;
    if (active === "ticker") panel = <TickerEditor />;
    else if (active === "footer") panel = <FooterEditor />;
    else if (si >= 0) panel = <SectionEditor si={si} />;
    else panel = <HeroEditor />;

    /* what the preview should scroll to */
    const focus = active === "ticker" ? "__ticker" : active === "footer" ? "__bottom" : si >= 0 ? form.sections[si].id : "__top";

    const railItem = (key, no, label, hint, errs) => (
        <li key={key}>
            <button type="button" className={`ca-rail-item ${active === key ? "is-active" : ""}`} aria-current={active === key ? "true" : undefined} onClick={() => setActive(key)}>
                <span className="ca-rail-no">{no}</span>
                <span className="ca-rail-text"><strong>{label}</strong><small>{hint}</small></span>
                {errs > 0 ? <span className="ca-badge-error" title={`${errs} to fix`}>{errs}</span> : changedKeys.includes(key) ? <span className="ca-dot" title="Edited" /> : null}
            </button>
        </li>
    );

    const statusTone = meta.status === "published" ? "ok" : meta.status === "scheduled" ? "warn" : "off";
    const statusText = meta.status === "published" ? "Published" : meta.status === "scheduled" ? `Scheduled · ${formatDate(meta.scheduledAt)}` : "Draft";
    const previewOn = showPreview && tab === "content";

    return (
        <Ctx.Provider value={ctx}>
            <div className="coeuas-about">
                <datalist id="ca-files">{files.map((f) => <option key={f} value={f} />)}</datalist>

                <div className="ca-heading">
                    <div>
                        <h1>About COE-UAS</h1>
                        <p>Create, update, hide and remove everything visitors read on the About page. The live draft on the right shows each edit as you make it.</p>
                        <div className="ca-status">
                            <span className={`ca-pill is-${statusTone}`}>{statusText}</span>
                            {unpublished && meta.status !== "draft" && <span className="ca-pill is-warn">{dirty ? "Unsaved changes" : "Changes not published yet"}</span>}
                            {meta.updatedAt && <small>Last edited {timeAgo(meta.updatedAt)} by {meta.updatedBy}</small>}
                        </div>
                    </div>

                    <div className="ca-actions">
                        <button type="button" className={`ca-btn-outline ${previewOn ? "is-on" : ""}`} aria-pressed={previewOn} onClick={() => { setTab("content"); setShowPreview((v) => (tab === "content" ? !v : true)); }}>
                            <Icon name={previewOn ? "eyeoff" : "eye"} size={16} /> {previewOn ? "Hide preview" : "Show preview"}
                        </button>
                        <button type="button" className="ca-btn-outline" onClick={saveDraft} disabled={!dirty || busy}><Icon name="save" size={16} /> {busy && !dialog ? "Saving..." : "Save draft"}</button>
                        <button type="button" className="ca-btn-dark" onClick={() => startAction("publish")} disabled={busy || (!unpublished && meta.status === "published")}>
                            <span className="ca-btn-icon"><Icon name="upload" size={16} /></span> Publish
                        </button>
                        <div className="ca-more" ref={menuRef}>
                            <button type="button" className="ca-iconbtn is-round" aria-label="More publishing options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="more" size={18} /></button>
                            {menu && (
                                <div className="ca-menu" role="menu">
                                    <button type="button" role="menuitem" onClick={() => startAction("schedule")}><Icon name="clock" size={16} /> Schedule publication</button>
                                    <button type="button" role="menuitem" disabled={meta.status === "draft"} onClick={() => startAction("unpublish")}><Icon name="unlink" size={16} /> Unpublish page</button>
                                    {props.about?.previewUrl && <a role="menuitem" href={props.about.previewUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} /> Open saved preview</a>}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {!live && (
                    <p className="ca-note"><Icon name="alert" size={16} /><span>Sample data from <b>aboutContent.js</b>. Every control works, but nothing is stored until your controller sends the <b>about</b> prop.</span></p>
                )}

                <div className="ca-tabs" role="tablist" aria-label="About page editor">
                    {[["content", "Content"], ["history", "History"]].map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                            {label}
                            {key === "history" && <span className="ca-badge">{history.length}</span>}
                        </button>
                    ))}
                </div>

                {tab === "content" && (
                    <div className={`ca-layout ${previewOn ? "has-preview" : ""}`}>
                        <nav className="ca-rail" aria-label="About page parts">
                            <ol>
                                <li className="ca-rail-group">Top of the page</li>
                                {railItem("hero", "H", "Hero and at a glance", "Title, buttons, photo, numbers", errorCount("hero"))}
                                {railItem("ticker", "T", "Ticker", form.ticker.length ? `${form.ticker.length} words` : "Hidden", errorCount("ticker"))}
                                <li className="ca-rail-group">Sections</li>
                                {form.sections.map((s, i) => railItem(`sec:${s.id}`, i + 1, s.nav || plain(s.title) || "Untitled", s.visible === false ? "Hidden from the page" : s.nav ? "In the menu" : "Not in the menu", errorCount(`sec.${s.id}`)))}
                                <li className="ca-rail-add"><button type="button" className="ca-btn-small" onClick={addSection}><Icon name="plus" size={15} /> Add section</button></li>
                                <li className="ca-rail-group">Bottom of the page</li>
                                {railItem("footer", "F", "Footer and images", "Footer text, image folder", errorCount("footer"))}
                            </ol>
                        </nav>

                        <div className="ca-panel" key={active}>{panel}</div>

                        {previewOn && (
                            <LivePreview
                                content={form}
                                focus={focus}
                                dirty={dirty}
                                previewUrl={props.about?.previewUrl}
                                onClose={() => setShowPreview(false)}
                            />
                        )}
                    </div>
                )}
                {tab === "history" && <HistoryPanel history={history} />}

                {dirty && (
                    <div className="ca-savebar" role="region" aria-label="Unsaved changes">
                        <span className="ca-savebar-text"><i /> {changes.length} part{changes.length === 1 ? "" : "s"} edited, not saved</span>
                        <div>
                            <button type="button" className="ca-btn-ghost" onClick={() => { setForm(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Changes discarded." }); }} disabled={busy}>Discard</button>
                            <button type="button" className="ca-btn-accent" onClick={saveDraft} disabled={busy}>{busy ? "Saving..." : "Save draft"}</button>
                        </div>
                    </div>
                )}

                {dialog?.type === "delete" && (
                    <div className="ca-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="ca-dialog ca-small" role="alertdialog" aria-modal="true" aria-labelledby={dialogTitleId}>
                            <span className="ca-dialog-icon is-danger"><Icon name="trash" size={22} /></span>
                            <h2 id={dialogTitleId}>Delete “{dialog.what}”?</h2>
                            <p>{dialog.note ? `${dialog.note} ` : ""}It moves to Deleted content, where only the Super Admin can restore or purge it. It disappears from the About page when you publish. To keep it but hide it, use the Shown switch instead.</p>
                            <div className="ca-dialog-actions">
                                <button type="button" className="ca-btn-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="ca-btn-danger" onClick={confirmDelete}><Icon name="trash" size={15} /> Move to Trash</button>
                            </div>
                        </div>
                    </div>
                )}

                {["publish", "schedule", "unpublish"].includes(dialog?.type) && (
                    <div className="ca-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                        <div className="ca-dialog ca-small" role="alertdialog" aria-modal="true" aria-labelledby={dialogTitleId}>
                            <span className={`ca-dialog-icon ${dialog.type === "unpublish" ? "is-danger" : ""}`}><Icon name={dialog.type === "schedule" ? "clock" : dialog.type === "unpublish" ? "unlink" : "upload"} size={22} /></span>
                            <h2 id={dialogTitleId}>{dialog.type === "publish" ? "Publish the About page?" : dialog.type === "schedule" ? "Schedule publication" : "Unpublish the About page?"}</h2>
                            {dialog.type === "unpublish" ? (
                                <p>Visitors will no longer see the About page until you publish it again. Nothing is deleted.</p>
                            ) : (
                                <>
                                    <p>{dialog.type === "publish" ? "Visitors will see your changes straight away." : "Your changes go live automatically at the time you choose."}</p>
                                    {changedLabels.length > 0 ? (
                                        <ul className="ca-dialog-list">{changedLabels.map((l) => <li key={l}><Icon name="check" size={14} /> {l}</li>)}</ul>
                                    ) : (
                                        <p className="ca-hint">No new edits. This publishes the last saved draft.</p>
                                    )}
                                </>
                            )}
                            {dialog.type === "schedule" && (
                                <label className="ca-field">
                                    <span className="ca-field-top"><span>Publish on</span></span>
                                    <input type="datetime-local" className="ca-input" value={scheduleAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * MIN).toISOString().slice(0, 16)} onChange={(e) => setScheduleAt(e.target.value)} />
                                </label>
                            )}
                            <div className="ca-dialog-actions">
                                <button type="button" className="ca-btn-outline" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                                <button type="button" className={dialog.type === "unpublish" ? "ca-btn-danger" : "ca-btn-dark"} onClick={confirmAction} disabled={busy}>
                                    {busy ? "Working..." : dialog.type === "publish" ? "Publish now" : dialog.type === "schedule" ? "Schedule" : "Unpublish"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {toast && (
                    <div className={`ca-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </div>
        </Ctx.Provider>
    );
}
