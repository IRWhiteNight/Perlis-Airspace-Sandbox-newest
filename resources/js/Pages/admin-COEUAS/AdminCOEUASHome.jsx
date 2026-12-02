import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Head, router, usePage } from "@inertiajs/react";
import NavigationBar from "../../Components/Admin-COEUAS-Components/NavigationBar";
import { COEUAS_BASE } from "../../Components/Admin-COEUAS-Components/COEUASRoutes";
import "../../../css/admin-COEUAS-css/admin-home.css";

/* ==========================================================================
   COE-UAS · HOME PAGE   (/admin/coeuas/home)
   Edits exactly what the public Home.jsx draws from homeContent.js:
     Banner · Capabilities · Featured research · Members · Highlights ·
     News · Partners · Join us        (+ order and visibility of these sections)
   Admin CMS document: Site map 1.3 Home Page · Use case 2.3 Manage Home Banner
   and Sections · ERD-2 pages / page_sections.

   LIVE DRAFT PREVIEW (right side)
   <HomeLivePreview> redraws the page from the DRAFT state on every keystroke,
   so the admin sees unsaved edits before saving or publishing. It shows the
   scene being edited or the whole page in the saved page order, at desktop or
   mobile width, and can be expanded or hidden.

   DATA   The controller sends  props.home :
            { layout:   { items: [{ id, label, visible }], updated_at, updated_by },
              sections: { hero, capabilities, featured, members,
                          highlights, news, partners, cta } }
          Every section = { status: "published" | "draft", updated_at, updated_by,
                            ...fields, lists: { [listKey]: [{ id, ...item }] } }
          Field names are the ones in homeContent.js (headline, lead, primary,
          media, stats, upcoming ...). Differences from the file:
            - media slot  = { type: "image" | "video", src, alt, poster, note }
            - text lists (ticker, chips) arrive as [{ id, text }]
              (map to plain strings when you build homeContent)
          Without props.home the page shows SAMPLE data and works in the browser
          only (tagged "Sample data").

   SAVE   PUT {BASE}/layout          body: { items }
          PUT {BASE}/{sectionKey}    body: { status, ...fields, lists }
          Lists are sent in display order (sort_order = array index).
   ========================================================================== */

const BASE = `${COEUAS_BASE}/home`;

// URL slug ↔ section key (slugs live in COEUASRoutes.js and the Laravel route
// /admin/coeuas/home/{section})
const SLUG = { layout: "layout", hero: "banner", capabilities: "capabilities", featured: "featured", members: "members", highlights: "highlights", news: "news", partners: "partners", cta: "join-us" };
const KEY_OF = Object.fromEntries(Object.entries(SLUG).map(([k, v]) => [v, k]));
const uid = () => Math.random().toString(36).slice(2, 9);
const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString();
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ------------------------------------------------------------------ */
/* SECTION SETUP: edit labels, fields and limits here                  */
/* field types: text | area | select | number | link | media           */
/* ------------------------------------------------------------------ */
const LINK = (k, label, extra = {}) => ({ k, label, type: "link", ...extra });
const MEDIA = (k, label, hint) => ({ k, label, type: "media", hint });
const LINKHINT = "Internal links start with / (the /coeuas prefix is added for you).";

const SECTIONS = [
    {
        key: "hero", menu: "Banner", title: "Main banner", short: "Banner",
        hint: "The first screen: headline, two buttons, a strip of photos and the scrolling ticker.",
        fields: [
            { k: "eyebrow", label: "Small line above the headline" },
            { k: "headline", label: "Headline", type: "area", required: true, hint: "New line = Enter. Put *stars* around the words to highlight. With no stars, the last word is highlighted." },
            { k: "lead", label: "Lead text", type: "area" },
            LINK("primary", "Main button", { hint: LINKHINT }),
            LINK("secondary", "Second button", { noHref: true, hint: "This button scrolls to the next section, so it only needs a label." }),
            MEDIA("background", "Background video", "Looping footage, about 10 to 20 seconds, 1920x1080, under 8 MB."),
        ],
        lists: [
            { key: "gallery", title: "Photo strip", noun: "photo", max: 3, fields: [MEDIA("media", "Photo", "16:10")] },
            { key: "ticker", title: "Ticker lines", noun: "line", max: 10, fields: [{ k: "text", label: "Text", required: true }] },
        ],
    },
    {
        key: "capabilities", menu: "Capabilities", title: "Capabilities", short: "Capabilities",
        hint: "Cards about what the Centre can do. One image or video per card.",
        fields: [{ k: "title", label: "Section heading", type: "area", required: true, hint: "New line = Enter. *Stars* highlight words." }],
        lists: [{
            key: "items", title: "Capability cards", noun: "capability", max: 8,
            fields: [
                { k: "title", label: "Title", required: true },
                { k: "text", label: "Short description", type: "area" },
                LINK("href", "Link", { onlyHref: true }),
                MEDIA("media", "Image or video", "4:3"),
            ],
        }],
    },
    {
        key: "featured", menu: "Featured research", title: "Featured research", short: "Featured",
        hint: "One programme in the spotlight, with a main visual and supporting photos.",
        fields: [
            { k: "eyebrow", label: "Small label" },
            { k: "title", label: "Programme name", required: true },
            { k: "text", label: "Description", type: "area" },
            LINK("cta", "Button", { hint: LINKHINT }),
            MEDIA("media", "Main video or image", "16:10, 1920x1200."),
        ],
        lists: [
            { key: "chips", title: "Tags", noun: "tag", max: 6, fields: [{ k: "text", label: "Tag", required: true }] },
            { key: "gallery", title: "Supporting photos", noun: "photo", max: 3, fields: [MEDIA("media", "Photo", "4:3")] },
        ],
    },
    {
        key: "members", menu: "Members", title: "Members", short: "Members",
        hint: "Portraits of featured members. The order here is the order on Home.",
        fields: [
            { k: "title", label: "Section heading", type: "area", required: true },
            LINK("cta", "Button", { hint: LINKHINT }),
        ],
        lists: [{
            key: "items", title: "Featured members", noun: "member", max: 8,
            fields: [
                { k: "name", label: "Name", required: true },
                { k: "role", label: "Role", type: "select", options: ["Leadership", "Research Fellow", "Industry Advisory Fellow", "Postdoctoral Researcher", "Academic staff", "Researcher", "Postgraduate"] },
                MEDIA("media", "Portrait", "4:5"),
            ],
        }],
    },
    {
        key: "highlights", menu: "Highlights", title: "Highlights", short: "Highlights",
        hint: "Animated numbers and achievement photos on a blue scene.",
        fields: [
            { k: "title", label: "Section heading", type: "area", required: true },
            LINK("cta", "Button", { hint: LINKHINT }),
            MEDIA("background", "Background loop (optional)", "Dark, ambient loop behind the numbers."),
        ],
        lists: [
            {
                key: "stats", title: "Numbers", noun: "number", max: 6,
                fields: [
                    { k: "value", label: "Value", type: "number", required: true },
                    { k: "suffix", label: "Suffix", placeholder: "+" },
                    { k: "label", label: "Label", required: true },
                ],
            },
            { key: "gallery", title: "Achievement photos", noun: "photo", max: 3, fields: [MEDIA("media", "Photo", "16:10")] },
        ],
    },
    {
        key: "news", menu: "News", title: "News", short: "News",
        hint: "The first item is shown large. Upcoming items appear in the side panel.",
        fields: [
            { k: "title", label: "Section heading", type: "area", required: true },
            { k: "upcomingTitle", label: "Side panel title" },
        ],
        lists: [
            {
                key: "items", title: "News items", noun: "news item", max: 6,
                fields: [
                    { k: "title", label: "Headline", required: true },
                    { k: "category", label: "Category", placeholder: "Project update" },
                    { k: "date", label: "Date shown", placeholder: "Nov 2026" },
                    MEDIA("media", "Cover photo", "16:9 for the first item, 4:3 for the rest."),
                ],
            },
            {
                key: "upcoming", title: "Coming up", noun: "upcoming item", max: 6,
                fields: [{ k: "text", label: "Text", required: true }, LINK("href", "Link", { onlyHref: true })],
            },
        ],
    },
    {
        key: "partners", menu: "Partners", title: "Partners", short: "Partners",
        hint: "A moving strip of partner logos. The card shows the name until a logo exists.",
        fields: [
            { k: "title", label: "Section heading", type: "area", required: true },
            { k: "text", label: "Intro text", type: "area" },
        ],
        lists: [{
            key: "items", title: "Partners", noun: "partner", max: 12,
            fields: [{ k: "name", label: "Partner name", required: true }, MEDIA("media", "Logo", "Transparent PNG or SVG.")],
        }],
    },
    {
        key: "cta", menu: "Join us", title: "Join us", short: "Join us",
        hint: "The last scene: three big cards that send visitors where they want to go.",
        fields: [
            { k: "title", label: "Section heading", type: "area", required: true },
            MEDIA("background", "Wide background (optional)", "21:9."),
        ],
        lists: [{
            key: "items", title: "Cards", noun: "card", max: 4,
            fields: [
                { k: "title", label: "Title", required: true },
                { k: "text", label: "Short description", type: "area" },
                LINK("href", "Link", { onlyHref: true }),
                MEDIA("media", "Image", "16:9"),
            ],
        }],
    },
];
const LAYOUT_SPEC = { key: "layout", title: "Page order and visibility", short: "Page order", hint: "Reorder the Home page scenes, rename them in the side dots, or hide one without deleting it." };
const specOf = (key) => (key === "layout" ? LAYOUT_SPEC : SECTIONS.find((s) => s.key === key));

/* ------------------------------------------------------------------ */
/* SAMPLE DATA (shown only when no props.home)                         */
/* ------------------------------------------------------------------ */
const M = (note, type = "image") => ({ type, src: "", alt: "", poster: "", note });
const L = (arr) => arr.map((o) => ({ id: uid(), ...o }));
const pub = (d) => ({ status: "published", updated_at: daysAgo(d), updated_by: "Sample Admin" });

const SAMPLE = {
    layout: { updated_at: daysAgo(6), updated_by: "Sample Admin", items: SECTIONS.map((s) => ({ id: s.key, label: s.menu, visible: true })) },
    sections: {
        hero: {
            ...pub(2),
            eyebrow: "Centre of Excellence for Unmanned Aerial Systems",
            headline: "Engineering the future of unmanned flight.",
            lead: "The Centre brings research, engineering and industry together to make aerial technology useful.",
            primary: { label: "Explore research", href: "/research" }, secondary: { label: "See what we do" },
            background: M("Looping aerial footage, 1920x1080, under 8 MB", "video"),
            lists: {
                gallery: L([{ media: M("Drone in flight, 16:10") }, { media: M("Engineers at work, 16:10") }, { media: M("Test site, 16:10") }]),
                ticker: L([{ text: "Research" }, { text: "Engineering" }, { text: "Training" }]),
            },
        },
        capabilities: {
            ...pub(9),
            title: "One platform.\nSix ways to put it to work.",
            lists: {
                items: L([
                    { title: "Surveying and mapping", text: "Photogrammetry and stockpile measurement from the air.", href: "/facilities/solutions", media: M("Aerial survey, 4:3") },
                    { title: "Agriculture", text: "Crop monitoring and precision spraying.", href: "/facilities/solutions", media: M("Spraying drone, 4:3") },
                    { title: "Security and monitoring", text: "Surveillance and inspection without risk to people.", href: "/facilities/solutions", media: M("Inspection flight, 4:3") },
                ]),
            },
        },
        featured: {
            status: "draft", updated_at: daysAgo(1), updated_by: "Sample Admin",
            eyebrow: "Featured programme", title: "Perlis Airspace Sandbox",
            text: "A dedicated airspace for testing unmanned aircraft under real conditions.",
            cta: { label: "View the programme", href: "/research/programmes/perlis-airspace-sandbox" },
            media: M("Programme overview video, 16:10", "video"),
            lists: {
                chips: L([{ text: "Technologies and prototypes" }, { text: "Patents and designs" }, { text: "Technology transfer" }]),
                gallery: L([{ media: M("Flight test, 4:3") }, { media: M("Control station, 4:3") }]),
            },
        },
        members: {
            ...pub(14),
            title: "The people behind the flights.", cta: { label: "Meet our people", href: "/people" },
            lists: {
                items: L([
                    { name: "Sample Member A", role: "Leadership", media: M("Portrait, 4:5") },
                    { name: "Sample Member B", role: "Research Fellow", media: M("Portrait, 4:5") },
                ]),
            },
        },
        highlights: {
            ...pub(14),
            title: "Thirteen years of measurable progress.", cta: { label: "See publications and impact", href: "/publications/highlights" },
            background: M("Optional dark ambient loop", "video"),
            lists: {
                stats: L([
                    { value: 13, suffix: "", label: "years of research, 2013 to 2026" },
                    { value: 250, suffix: "+", label: "publications" },
                    { value: 60, suffix: "+", label: "research grants" },
                    { value: 40, suffix: "+", label: "partners and collaborators" },
                ]),
                gallery: L([{ media: M("Award or ceremony, 16:10") }]),
            },
        },
        news: {
            ...pub(3),
            title: "Latest from the Centre.", upcomingTitle: "Coming up",
            lists: {
                items: L([
                    { title: "Perlis Airspace Sandbox enters its next phase", category: "Project update", date: "Nov 2026", media: M("News cover, 16:9") },
                    { title: "Delegation tours the flight test facilities", category: "Official visit", date: "Oct 2026", media: M("News photo, 4:3") },
                ]),
                upcoming: L([{ text: "Drone operation course: see training calendar", href: "/facilities/training/calendar" }]),
            },
        },
        partners: {
            ...pub(20),
            title: "Built with partners.", text: "Universities, agencies and industry teams work with us on research, trials and training.",
            lists: { items: L([{ name: "University networks", media: M("Logo") }, { name: "Government agencies", media: M("Logo") }]) },
        },
        cta: {
            ...pub(20),
            title: "Where do you want to start?", background: M("Optional wide background, 21:9"),
            lists: {
                items: L([
                    { title: "Explore research", text: "Projects, grants and innovation.", href: "/research", media: M("Research image, 16:9") },
                    { title: "Meet our people", text: "Researchers, fellows and students.", href: "/people", media: M("Team photo, 16:9") },
                    { title: "Collaborate with us", text: "Research, industry and training enquiries.", href: "/engagement/collaborate", media: M("Partnership photo, 16:9") },
                ]),
            },
        },
    },
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */
const initial = (h) => clone({ layout: h.layout, ...h.sections });
const fmtWhen = (iso) => {
    if (!iso) return "Not saved yet";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const blankOf = (f) => (f.type === "select" ? f.options[0] : f.type === "media" ? { type: "image", src: "", alt: "", poster: "", note: "" } : f.type === "link" ? (f.noHref ? { label: "" } : { label: "", href: "" }) : "");
const countItems = (spec, data) => (spec.lists ? spec.lists.reduce((n, l) => n + (data?.lists?.[l.key]?.length ?? 0), 0) : 0);
const summary = (it, i, spec) => {
    const v = it.title || it.name || it.text || it.label;
    return v ? String(v) : `${spec.noun[0].toUpperCase()}${spec.noun.slice(1)} ${i + 1}`;
};

// Required fields. Returns a message or "".
function validate(spec, data) {
    for (const f of spec.fields ?? []) if (f.required && !String(data[f.k] ?? "").trim()) return `Add the ${f.label.toLowerCase()} first.`;
    for (const l of spec.lists ?? []) {
        for (const [i, it] of (data.lists?.[l.key] ?? []).entries()) {
            for (const f of l.fields.filter((x) => x.required)) if (!String(it[f.k] ?? "").trim()) return `${l.title}: item ${i + 1} needs ${f.label.toLowerCase()}.`;
        }
    }
    return "";
}
// Numbers become real numbers before saving.
function tidy(spec, data) {
    const out = clone(data);
    for (const l of spec.lists ?? []) {
        const nums = l.fields.filter((f) => f.type === "number");
        (out.lists?.[l.key] ?? []).forEach((it) => nums.forEach((f) => { it[f.k] = Number(it[f.k]) || 0; }));
    }
    return out;
}

/* ------------------------------------------------------------------ */
/* ICON                                                                */
/* ------------------------------------------------------------------ */
const PATHS = {
    up: "m6 15 6-6 6 6", down: "m6 9 6 6 6-6", plus: "M12 5v14M5 12h14", trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    eyeoff: "M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6.5 6.9C3.8 8.7 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1",
    ext: "M14 4h6v6M20 4l-9 9M18 14v5H5V6h5", img: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M9 9a1 1 0 1 0 0 .01",
    video: "M3 6h13v12H3zM16 10l5-3v10l-5-3",
    check: "m5 12 5 5 9-10", save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
    layers: "m12 3 9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5 12 22l9-4.5",
};
const Icon = ({ name, size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

/* ------------------------------------------------------------------ */
/* FIELDS                                                              */
/* ------------------------------------------------------------------ */
function TextField({ f, value, onChange, id }) {
    const common = { id, value: value ?? "", onChange: (e) => onChange(e.target.value) };
    return (
        <label className={`cuh-field ${f.type === "area" ? "is-wide" : ""}`} htmlFor={id}>
            <span>{f.label}{f.required && <i> *</i>}</span>
            {f.type === "area" ? <textarea rows={3} {...common} />
                : f.type === "select" ? <select {...common}>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>
                : <input type={f.type === "number" ? "number" : "text"} inputMode={f.type === "number" ? "numeric" : undefined} placeholder={f.placeholder ?? ""} {...common} />}
            {f.hint && <small className="cuh-hint">{f.hint}</small>}
        </label>
    );
}

function LinkField({ f, value, onChange, id }) {
    const v = { label: "", href: "", ...(value ?? {}) };
    return (
        <fieldset className="cuh-link is-wide">
            <legend>{f.label}</legend>
            <div className="cuh-link-row">
                {!f.onlyHref && (
                    <label htmlFor={`${id}-l`}><span>Label</span><input id={`${id}-l`} type="text" value={v.label} onChange={(e) => onChange({ ...v, label: e.target.value })} /></label>
                )}
                {!f.noHref && (
                    <label htmlFor={`${id}-h`}><span>{f.onlyHref ? "Link" : "Goes to"}</span><input id={`${id}-h`} type="text" inputMode="url" placeholder="/page or https://…" value={v.href} onChange={(e) => onChange({ ...v, href: e.target.value })} /></label>
                )}
            </div>
            {f.hint && <small className="cuh-hint">{f.hint}</small>}
        </fieldset>
    );
}

function MediaField({ f, value, onChange, id }) {
    const m = { type: "image", src: "", alt: "", poster: "", note: "", ...(value ?? {}) };
    const [bad, setBad] = useState(false);
    const thumb = m.type === "video" ? m.poster : m.src;
    useEffect(() => setBad(false), [thumb]);
    const set = (p) => onChange({ ...m, ...p });
    return (
        <div className="cuh-media is-wide">
            <div className="cuh-media-top">
                <span className="cuh-lbl">{f.label}</span>
                <div className="cuh-seg" role="group" aria-label={`${f.label}: media type`}>
                    {["image", "video"].map((t) => (
                        <button key={t} type="button" className={m.type === t ? "is-on" : ""} aria-pressed={m.type === t} onClick={() => set({ type: t })}>{t === "image" ? "Image" : "Video"}</button>
                    ))}
                </div>
            </div>
            <div className="cuh-media-row">
                <div className={`cuh-thumb ${thumb && !bad ? "is-live" : ""}`}>
                    {thumb && !bad
                        ? <img src={thumb} alt="" onError={() => setBad(true)} />
                        : <span><Icon name={m.type === "video" ? "video" : "img"} size={22} />{m.type === "video" ? "Video" : "No image"}</span>}
                </div>
                <div className="cuh-media-f">
                    <label htmlFor={`${id}-s`}><span>{m.type === "video" ? "Video file URL" : "Image URL"} <em>(from the Media Library)</em></span>
                        <input id={`${id}-s`} type="text" inputMode="url" placeholder="/images/coe-uas/… or https://…" value={m.src} onChange={(e) => set({ src: e.target.value })} /></label>
                    {m.type === "video"
                        ? <label htmlFor={`${id}-p`}><span>Poster image URL</span><input id={`${id}-p`} type="text" inputMode="url" value={m.poster} onChange={(e) => set({ poster: e.target.value })} /></label>
                        : <label htmlFor={`${id}-a`}><span>Alt text</span><input id={`${id}-a`} type="text" placeholder="Describe the picture" value={m.alt} onChange={(e) => set({ alt: e.target.value })} /></label>}
                    <label htmlFor={`${id}-n`}><span>Note for the team <em>(shown inside an empty slot)</em></span>
                        <input id={`${id}-n`} type="text" value={m.note} onChange={(e) => set({ note: e.target.value })} /></label>
                </div>
            </div>
            {f.hint && <small className="cuh-hint">{f.hint}</small>}
        </div>
    );
}

const Fld = ({ f, ...rest }) => (f.type === "media" ? <MediaField f={f} {...rest} /> : f.type === "link" ? <LinkField f={f} {...rest} /> : <TextField f={f} {...rest} />);

/* ------------------------------------------------------------------ */
/* LIST EDITOR: add, edit, reorder, remove                             */
/* ------------------------------------------------------------------ */
function ListEditor({ spec, items, onChange }) {
    const set = (i, patch) => onChange(items.map((x, n) => (n === i ? { ...x, ...patch } : x)));
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= items.length) return; const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; onChange(next); };
    const add = () => onChange([...items, { id: uid(), ...Object.fromEntries(spec.fields.map((f) => [f.k, blankOf(f)])) }]);
    return (
        <section className="cuh-list" aria-label={spec.title}>
            <header>
                <h3>{spec.title} <b>{items.length}</b></h3>
                <small>up to {spec.max}</small>
            </header>
            {items.length === 0 && <p className="cuh-none">Nothing here yet. Add the first {spec.noun}.</p>}
            <ol>
                {items.map((it, i) => (
                    <li key={it.id}>
                        <div className="cuh-rowtop">
                            <span className="cuh-no">{i + 1}</span>
                            <b className="cuh-sum">{summary(it, i, spec)}</b>
                            <div className="cuh-rowbtn">
                                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><Icon name="up" /></button>
                                <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down"><Icon name="down" /></button>
                                <button type="button" className="is-danger" onClick={() => onChange(items.filter((_, n) => n !== i))} aria-label={`Remove ${spec.noun} ${i + 1}`}><Icon name="trash" /></button>
                            </div>
                        </div>
                        <div className="cuh-fields">
                            {spec.fields.map((f) => <Fld key={f.k} f={f} id={`${spec.key}-${it.id}-${f.k}`} value={it[f.k]} onChange={(v) => set(i, { [f.k]: v })} />)}
                        </div>
                    </li>
                ))}
            </ol>
            <button type="button" className="cuh-add" onClick={add} disabled={items.length >= spec.max}>
                <Icon name="plus" /> Add {spec.noun}{items.length >= spec.max ? ` (limit ${spec.max})` : ""}
            </button>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/* PAGE ORDER                                                          */
/* ------------------------------------------------------------------ */
function LayoutEditor({ items, onChange }) {
    const set = (i, patch) => onChange(items.map((x, n) => (n === i ? { ...x, ...patch } : x)));
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= items.length) return; const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; onChange(next); };
    return (
        <section className="cuh-list cuh-layout" aria-label="Page order">
            <header><h3>Scenes on the Home page <b>{items.filter((x) => x.visible).length}/{items.length} shown</b></h3></header>
            <ol>
                {items.map((it, i) => (
                    <li key={it.id} className={it.visible ? "" : "is-off"}>
                        <div className="cuh-rowtop">
                            <span className="cuh-no">{i + 1}</span>
                            <div className="cuh-lay-name">
                                <b>{specOf(it.id)?.title ?? it.id}</b>
                                <small>{it.visible ? "Shown on Home" : "Hidden from Home"}</small>
                            </div>
                            <label className="cuh-field cuh-lay-label" htmlFor={`lay-${it.id}`}>
                                <span>Name in the side dots</span>
                                <input id={`lay-${it.id}`} type="text" value={it.label} onChange={(e) => set(i, { label: e.target.value })} />
                            </label>
                            <label className="cuh-switch cuh-switch--sm">
                                <input type="checkbox" checked={it.visible} onChange={(e) => set(i, { visible: e.target.checked })} />
                                <i aria-hidden="true" />
                                <span><b>{it.visible ? "Shown" : "Hidden"}</b></span>
                            </label>
                            <div className="cuh-rowbtn">
                                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><Icon name="up" /></button>
                                <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down"><Icon name="down" /></button>
                            </div>
                        </div>
                    </li>
                ))}
            </ol>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/* ==========================================================================
   LIVE DRAFT PREVIEW (right-hand panel)
   Draws the DRAFT data (what is typed in the form right now, saved or not)
   with the same scenes, colours and order as the public Home.jsx.
   - "This scene"  = only the section being edited
   - "Full page"   = every visible section in the saved page order, with the
                     section being edited outlined and scrolled into view
   - Desktop / Mobile = design width 1040px or 390px, scaled to fit the panel
   - Expand        = big overlay for reading the preview at full size
   It is layout only: videos are shown as poster / first frame, no motion.
   Keep THEME in sync with THEME in Home.jsx. Styles: .cuh-pv* and .pv-* in admin-home.css.
   ========================================================================== */

const THEME = { hero: "dark", capabilities: "light", featured: "dark", members: "light", highlights: "blue", news: "dark", partners: "light", cta: "blue" };
const NAMES = { hero: "Main banner", capabilities: "Capabilities", featured: "Featured research", members: "Members", highlights: "Highlights", news: "News", partners: "Partners", cta: "Join us" };
const pad = (n) => String(n).padStart(2, "0");
const ls = (d, k) => d?.lists?.[k] ?? [];

/* *word* = highlighted, "\n" = new line, no stars = last word highlighted (same rule as the public page) */
function Hl({ text }) {
    const t = String(text || "");
    const rows = t.split("\n");
    const stars = t.includes("*");
    return rows.map((row, r) => {
        const words = [];
        row.split("*").forEach((part, k) => part.split(" ").filter(Boolean).forEach((w) => words.push({ w, hl: k % 2 === 1 })));
        if (!stars && r === rows.length - 1 && words.length) words[words.length - 1].hl = true;
        return (
            <span className="pv-row" key={r}>
                {words.map((x, i) => <span key={i} className={x.hl ? "hl" : ""}>{x.w} </span>)}
            </span>
        );
    });
}

/* one image / video slot */
function Media({ m, className = "", label }) {
    const [bad, setBad] = useState(false);
    const isVideo = m?.type === "video";
    const src = m?.src;
    const poster = m?.poster;
    useEffect(() => setBad(false), [src, poster]);
    let inner = null;
    if (isVideo && src && !bad) inner = <video src={src} poster={poster || undefined} muted playsInline preload="metadata" onError={() => setBad(true)} />;
    else if (isVideo && poster) inner = <img src={poster} alt="" onError={() => setBad(true)} />;
    else if (!isVideo && src && !bad) inner = <img src={src} alt={m.alt || ""} onError={() => setBad(true)} />;
    return (
        <div className={`pv-media ${className} ${inner ? "is-live" : "is-empty"}`}>
            {inner || (
                <span className="pv-ph">
                    <b>{label || (isVideo ? "Video slot" : "Image slot")}</b>
                    {m?.note && <em>{m.note}</em>}
                </span>
            )}
        </div>
    );
}

const Btn = ({ children, ghost }) => <span className={`pv-btn${ghost ? " ghost" : ""}`}><i>→</i>{children}</span>;

function PvHead({ n, total, kicker, title }) {
    return (
        <header className="pv-head">
            <div className="pv-eyebrow"><i />{kicker}<em>{pad(n)}<s>/{pad(total)}</s></em></div>
            <h2><Hl text={title} /></h2>
        </header>
    );
}

/* ---------- one scene ---------- */
function Scene({ id, d, n, total, label }) {
    const theme = THEME[id] || "dark";
    const head = (title, kicker) => <PvHead n={n} total={total} kicker={kicker || label} title={title} />;
    const wrap = (children) => <section className={`pv-sec pv-${id} s-${theme}`}><div className="pv-wrap">{children}</div></section>;

    switch (id) {
        case "hero": {
            const ticker = ls(d, "ticker");
            const gallery = ls(d, "gallery");
            return (
                <>
                    <section className="pv-sec pv-hero s-dark">
                        <div className="pv-hbg"><Media m={d.background} className="pv-fill" label="Background video" /><i className="pv-shade" /></div>
                        <div className="pv-wrap">
                            {d.eyebrow && <span className="pv-pill">{d.eyebrow}</span>}
                            <h1>{d.headline ? <Hl text={d.headline} /> : <span className="pv-empty">Your headline appears here</span>}</h1>
                            {d.lead && <p className="pv-lead">{d.lead}</p>}
                            <div className="pv-ctas">
                                {d.primary?.label && <Btn>{d.primary.label}</Btn>}
                                {d.secondary?.label && <Btn ghost>{d.secondary.label}</Btn>}
                            </div>
                            {gallery.length > 0 && <div className="pv-strip">{gallery.map((g) => <Media key={g.id} m={g.media} className="pv-shot" />)}</div>}
                        </div>
                    </section>
                    {ticker.length > 0 && (
                        <div className="pv-ticker">{[0, 1, 2].map((g) => ticker.map((t) => <span key={`${g}-${t.id}`}>{t.text}<i>✦</i></span>))}</div>
                    )}
                </>
            );
        }
        case "capabilities":
            return wrap(<>
                {head(d.title)}
                <div className="pv-bento">
                    {ls(d, "items").map((it, i) => (
                        <div className="pv-panel" key={it.id}>
                            <span className="pv-bign">{pad(i + 1)}</span>
                            <Media m={it.media} className="pv-fill" />
                            <div className="pv-cap"><h3>{it.title}</h3><p>{it.text}</p></div>
                        </div>
                    ))}
                </div>
            </>);
        case "featured":
            return wrap(<div className="pv-split">
                <div>
                    {head(d.title, d.eyebrow)}
                    {d.text && <p className="pv-lead">{d.text}</p>}
                    <ul className="pv-chips">{ls(d, "chips").map((c) => <li key={c.id}>{c.text}</li>)}</ul>
                    {d.cta?.label && <div className="pv-ctas"><Btn>{d.cta.label}</Btn></div>}
                </div>
                <div>
                    <Media m={d.media} className="pv-mainmedia" />
                    <div className="pv-thumbs">{ls(d, "gallery").map((g) => <Media key={g.id} m={g.media} className="pv-thumb" />)}</div>
                </div>
            </div>);
        case "members":
            return wrap(<>
                {head(d.title)}
                <div className="pv-cards">
                    {ls(d, "items").map((m) => (
                        <div className="pv-card" key={m.id}>
                            <Media m={m.media} className="pv-portrait" />
                            <h3>{m.name}</h3><p>{m.role}</p>
                        </div>
                    ))}
                </div>
                {d.cta?.label && <div className="pv-ctas"><Btn>{d.cta.label}</Btn></div>}
            </>);
        case "highlights":
            return wrap(<>
                {head(d.title)}
                <div className="pv-stats">
                    {ls(d, "stats").map((s) => <div className="pv-stat" key={s.id}><strong>{s.value}{s.suffix}</strong><span>{s.label}</span></div>)}
                </div>
                <div className="pv-gallery">{ls(d, "gallery").map((g) => <Media key={g.id} m={g.media} className="pv-wide" />)}</div>
                {d.cta?.label && <div className="pv-ctas"><Btn>{d.cta.label}</Btn></div>}
            </>);
        case "news":
            return wrap(<>
                {head(d.title)}
                <div className="pv-news">
                    <div className="pv-feed">
                        {ls(d, "items").map((it, i) => (
                            <div className={`pv-item ${i === 0 ? "big" : ""}`} key={it.id}>
                                <Media m={it.media} className="pv-nthumb" />
                                <div><small>{[it.category, it.date].filter(Boolean).join(", ")}</small><h3>{it.title}</h3></div>
                            </div>
                        ))}
                    </div>
                    <aside className="pv-up">
                        <h3>{d.upcomingTitle}</h3>
                        <ul>{ls(d, "upcoming").map((u) => <li key={u.id}>{u.text}</li>)}</ul>
                    </aside>
                </div>
            </>);
        case "partners":
            return wrap(<>
                {head(d.title)}
                {d.text && <p className="pv-lead">{d.text}</p>}
                <div className="pv-logos">
                    {ls(d, "items").map((p) => <div className="pv-logo" key={p.id}><Media m={p.media} label={p.name} className="pv-logoslot" /></div>)}
                </div>
            </>);
        case "cta":
            return wrap(<>
                {head(d.title)}
                <div className="pv-ctacards">
                    {ls(d, "items").map((it) => (
                        <div className="pv-big" key={it.id}>
                            <Media m={it.media} className="pv-bigmedia" />
                            <div className="pv-bigtext"><h3>{it.title}</h3><p>{it.text}</p></div>
                        </div>
                    ))}
                </div>
            </>);
        default:
            return null;
    }
}

/* ---------- the panel ---------- */
function HomeLivePreview({ draft, active, dirty, status, onHide }) {
    const [mode, setMode] = useState("scene"); // scene | page
    const [device, setDevice] = useState("desktop"); // desktop | mobile
    const [big, setBig] = useState(false);
    const view = useRef(null);
    const stage = useRef(null);
    const [avail, setAvail] = useState(440);
    const [h, setH] = useState(900);

    const mobile = device === "mobile";
    const isLayout = active === "layout";
    const effMode = isLayout ? "page" : mode;
    const W = mobile ? 390 : 1040;
    const k = Math.max(0.2, Math.min(1, (avail - 2) / W));

    const items = draft.layout?.items ?? [];
    const visible = items.filter((x) => x.visible);
    const labelOf = (id) => items.find((x) => x.id === id)?.label || NAMES[id] || id;

    useLayoutEffect(() => {
        const v = view.current, s = stage.current;
        if (!v || !s) return undefined;
        const a = new ResizeObserver(() => setAvail(v.clientWidth));
        const b = new ResizeObserver(() => setH(s.offsetHeight));
        a.observe(v); b.observe(s);
        setAvail(v.clientWidth); setH(s.offsetHeight);
        return () => { a.disconnect(); b.disconnect(); };
    }, [big, effMode]);

    /* in full-page mode, bring the section being edited into view */
    useEffect(() => {
        if (effMode !== "page" || isLayout) return;
        const v = view.current, el = stage.current?.querySelector(`[data-id="${active}"]`);
        if (v && el) v.scrollTo({ top: Math.max(0, el.offsetTop * k - 6), behavior: "smooth" });
    }, [active, effMode, isLayout, k, device, big]);

    useEffect(() => {
        if (!big) return undefined;
        const esc = (e) => e.key === "Escape" && setBig(false);
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, [big]);

    const renderPage = () => items.map((it) => {
        if (!it.visible) return <div key={it.id} className="pv-hidden">Hidden section: {labelOf(it.id)}</div>;
        const n = visible.findIndex((x) => x.id === it.id) + 1;
        return (
            <div key={it.id} data-id={it.id} className={`pv-scene ${it.id === active ? "is-active" : ""}`}>
                <Scene id={it.id} d={draft[it.id] ?? {}} n={n} total={visible.length} label={labelOf(it.id)} />
            </div>
        );
    });

    const renderScene = () => {
        const n = Math.max(1, visible.findIndex((x) => x.id === active) + 1);
        return (
            <div data-id={active} className="pv-scene">
                <Scene id={active} d={draft[active] ?? {}} n={n} total={Math.max(1, visible.length)} label={labelOf(active)} />
            </div>
        );
    };

    return (
        <aside className={`cuh-pv ${big ? "is-big" : ""}`} aria-label="Live draft preview">
            {big && <button type="button" className="cuh-pv-back" aria-label="Close expanded preview" onClick={() => setBig(false)} />}
            <div className="cuh-pv-card">
                <header className="cuh-pv-top">
                    <div>
                        <h3>Live draft preview</h3>
                        <small>{isLayout ? "Whole page, in the order set here" : `${NAMES[active] ?? active} · ${dirty ? "showing your unsaved edits" : status === "live" ? "same as the live page" : `saved as ${status}`}`}</small>
                    </div>
                    <div className="cuh-pv-act">
                        <span className={`cuh-pv-pill ${dirty ? "is-dirty" : ""}`}>{dirty ? "Unsaved" : "In sync"}</span>
                        <button type="button" onClick={() => setBig((b) => !b)} aria-label={big ? "Close expanded preview" : "Expand preview"} title={big ? "Close (Esc)" : "Expand"}>{big ? "✕" : "⤢"}</button>
                        {!big && <button type="button" onClick={onHide} aria-label="Hide preview" title="Hide preview">⇥</button>}
                    </div>
                </header>

                <div className="cuh-pv-tools">
                    <div className="cuh-seg" role="group" aria-label="What to preview">
                        <button type="button" className={effMode === "scene" ? "is-on" : ""} aria-pressed={effMode === "scene"} disabled={isLayout} onClick={() => setMode("scene")}>This scene</button>
                        <button type="button" className={effMode === "page" ? "is-on" : ""} aria-pressed={effMode === "page"} onClick={() => setMode("page")}>Full page</button>
                    </div>
                    <div className="cuh-seg" role="group" aria-label="Device size">
                        <button type="button" className={!mobile ? "is-on" : ""} aria-pressed={!mobile} onClick={() => setDevice("desktop")}>Desktop</button>
                        <button type="button" className={mobile ? "is-on" : ""} aria-pressed={mobile} onClick={() => setDevice("mobile")}>Mobile</button>
                    </div>
                </div>

                <div className="cuh-pv-view" ref={view}>
                    <div className="cuh-pv-size" style={{ width: W * k, height: h * k }}>
                        <div ref={stage} className={`cuh-pv-stage ${mobile ? "is-mobile" : ""}`} style={{ width: W, transform: `scale(${k})` }}>
                            {effMode === "page" ? renderPage() : renderScene()}
                        </div>
                    </div>
                </div>

                <footer className="cuh-pv-foot">Layout preview only. Videos show their poster, motion and animated numbers play on the public page.</footer>
            </div>
        </aside>
    );
}

/* ------------------------------------------------------------------ */
/* PAGE                                                                */
/* ------------------------------------------------------------------ */
export default function AdminCOEUASHome() {
    const { props } = usePage();
    const isSample = !props.home;
    const source = props.home ?? SAMPLE;

    const [saved, setSaved] = useState(() => initial(source));
    const [draft, setDraft] = useState(() => initial(source));
    const [active, setActive] = useState(KEY_OF[props.section] ?? "hero");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const [toast, setToast] = useState("");
    const [showPv, setShowPv] = useState(true);
    const toastTimer = useRef(null);

    // when the server sends fresh props after a save, take them in
    useEffect(() => {
        if (props.home?.sections) { setSaved(initial(props.home)); setDraft(initial(props.home)); }
    }, [props.home]);
    useEffect(() => () => clearTimeout(toastTimer.current), []);
    const say = (m) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(""), 3800); };

    const isLayout = active === "layout";
    const spec = specOf(active);
    const data = draft[active] ?? {};
    const dirtyOf = (k) => JSON.stringify(draft[k]) !== JSON.stringify(saved[k]);
    const dirty = dirtyOf(active);
    const anyDirty = ["layout", ...SECTIONS.map((s) => s.key)].some(dirtyOf);

    const savedItem = (k) => saved.layout?.items?.find((x) => x.id === k);
    const statusOf = (k) => (saved[k]?.status === "published" ? (savedItem(k)?.visible === false ? "hidden" : "live") : "draft");
    const liveCount = SECTIONS.filter((s) => statusOf(s.key) === "live").length;
    const railKeys = ["layout", ...(draft.layout?.items ?? []).map((x) => x.id)];

    const patch = (p) => { setErr(""); setDraft((d) => ({ ...d, [active]: { ...d[active], ...p } })); };
    const setList = (lk, items) => patch({ lists: { ...(data.lists ?? {}), [lk]: items } });

    // leave-page guard
    useEffect(() => {
        const h = (e) => { if (anyDirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", h);
        return () => window.removeEventListener("beforeunload", h);
    }, [anyDirty]);

    // sidebar sub-links change props.section → follow it
    useEffect(() => { if (KEY_OF[props.section]) { setActive(KEY_OF[props.section]); setErr(""); } }, [props.section]);

    // rail click: switch at once, and move the URL so the sidebar highlights the same item.
    // Partial reload ("only") keeps your unsaved edits.
    const pickSection = (k) => {
        setActive(k); setErr("");
        if (props.section !== undefined) router.get(`${BASE}/${SLUG[k]}`, {}, { only: ["section"], preserveState: true, preserveScroll: true, replace: false });
    };

    const save = (status) => {
        const problem = !isLayout && status === "published" ? validate(spec, data) : "";
        if (problem) { setErr(problem); return; }
        const stamped = { ...data, updated_at: new Date().toISOString(), updated_by: data.updated_by ?? "You" };
        const clean = isLayout ? stamped : { ...tidy(spec, stamped), status };
        const done = () => {
            setSaved((s) => ({ ...s, [active]: clean }));
            setDraft((d) => ({ ...d, [active]: clean }));
            if (isLayout) say("Page order saved. Visitors see it on the next page load.");
            else if (status === "published") say(`${spec.short} is live on the public Home page${savedItem(active)?.visible === false ? " (but it is hidden in Page order)" : ""}.`);
            else say(`${spec.short} saved as draft. Visitors still see the last published version.`);
        };
        if (isSample) { done(); return; }
        setBusy(true);
        router.put(`${BASE}/${active}`, clean, {
            preserveScroll: true, preserveState: true,
            onSuccess: done,
            onError: (e) => setErr(Object.values(e)[0] ?? "Could not save. Please try again."),
            onFinish: () => setBusy(false),
        });
    };

    const discard = () => { setDraft((d) => ({ ...d, [active]: clone(saved[active]) })); setErr(""); say("Changes discarded."); };

    return (
        <>
            <Head title="COE-UAS · Home Page" />
            <section className="cuh">
                <header className="cuh-header">
                    <div>
                        <h1>Home Page</h1>
                        <p>
                            Manage what visitors see on the COE-UAS Home page. {liveCount} of {SECTIONS.length} scenes are live.
                            {isSample && <span className="cuh-sample">Sample data</span>}
                        </p>
                    </div>
                    <div className="cuh-header-act">
                        <button type="button" className="cuh-btn" onClick={() => setShowPv((v) => !v)} aria-pressed={showPv}><Icon name={showPv ? "eyeoff" : "eye"} /> {showPv ? "Hide preview" : "Show live preview"}</button>
                        <a className="cuh-btn" href="/coeuas" target="_blank" rel="noreferrer"><Icon name="ext" /> View public Home</a>
                    </div>
                </header>

                <div className={`cuh-grid ${showPv ? "has-pv" : ""}`}>
                    <nav className="cuh-rail" aria-label="Home page sections">
                        {railKeys.map((k, i) => {
                            const s = specOf(k);
                            if (!s) return null;
                            const lay = k === "layout";
                            const st = statusOf(k);
                            const n = lay ? null : countItems(s, draft[k]);
                            return (
                                <button key={k} type="button" className={`${active === k ? "is-on" : ""} ${lay ? "is-layout" : ""}`} aria-current={active === k ? "true" : undefined} onClick={() => pickSection(k)}>
                                    <span className="cuh-rail-n">{lay ? <Icon name="layers" size={15} /> : i}</span>
                                    <span className="cuh-rail-t">
                                        <b>{s.title}</b>
                                        <small>{lay ? "Order and visibility" : n ? `${n} item${n === 1 ? "" : "s"}` : "1 block"}</small>
                                    </span>
                                    {!lay && <span className={`cuh-dot is-${st}`} title={st} />}
                                    {dirtyOf(k) && <i className="cuh-unsaved" title="Unsaved changes" />}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="cuh-main">
                        <div className="cuh-head">
                            <div>
                                <small>{isLayout ? "Whole page" : `Scene ${Math.max(1, railKeys.indexOf(active))} of ${SECTIONS.length}`}</small>
                                <h2>{spec.title}</h2>
                                <p>{spec.hint}</p>
                            </div>
                            <div className="cuh-meta">
                                {isLayout ? <span className="cuh-pill is-live">applies at once</span> : <span className={`cuh-pill is-${statusOf(active)}`}>{statusOf(active)}</span>}
                                <small>Updated {fmtWhen(saved[active]?.updated_at)}{saved[active]?.updated_by ? ` by ${saved[active].updated_by}` : ""}</small>
                            </div>
                        </div>

                        {isLayout && <LayoutEditor items={data.items ?? []} onChange={(items) => patch({ items })} />}

                        {!isLayout && (
                            <>
                                {spec.fields?.length > 0 && (
                                    <div className="cuh-block">
                                        <h3 className="cuh-bt">Content</h3>
                                        <div className="cuh-fields">
                                            {spec.fields.map((f) => <Fld key={f.k} f={f} id={`${active}-${f.k}`} value={data[f.k]} onChange={(v) => patch({ [f.k]: v })} />)}
                                        </div>
                                    </div>
                                )}
                                {spec.lists?.map((l) => (
                                    <ListEditor key={`${active}-${l.key}`} spec={l} items={data.lists?.[l.key] ?? []} onChange={(items) => setList(l.key, items)} />
                                ))}
                            </>
                        )}

                        {err && <p className="cuh-err" role="alert">{err}</p>}

                        <footer className="cuh-bar">
                            <span className={dirty ? "is-dirty" : ""}>{dirty ? "You have unsaved changes" : "All changes saved"}</span>
                            <div>
                                <button type="button" className="cuh-btn" onClick={discard} disabled={!dirty || busy}>Discard</button>
                                {isLayout ? (
                                    <button type="button" className="cuh-btn is-primary" onClick={() => save("published")} disabled={busy || !dirty}><Icon name="check" /> {busy ? "Saving…" : "Save page order"}</button>
                                ) : (
                                    <>
                                        <button type="button" className="cuh-btn" onClick={() => save("draft")} disabled={busy || !dirty}><Icon name="save" /> Save as draft</button>
                                        <button type="button" className="cuh-btn is-primary" onClick={() => save("published")} disabled={busy || (!dirty && saved[active]?.status === "published")}><Icon name="check" /> {busy ? "Saving…" : "Publish"}</button>
                                    </>
                                )}
                            </div>
                        </footer>
                    </div>

                    {showPv && (
                        <HomeLivePreview
                            draft={draft}
                            active={active}
                            dirty={dirty}
                            status={isLayout ? "live" : statusOf(active)}
                            onHide={() => setShowPv(false)}
                        />
                    )}
                </div>

                {toast && <div className="cuh-toast" role="status">{toast}</div>}
            </section>
        </>
    );
}

// Inertia persistent layout: sidebar + topbar stay mounted between pages.
// Remove this line if your app already applies the COE-UAS layout somewhere else.
AdminCOEUASHome.layout = (page) => <NavigationBar>{page}</NavigationBar>;
