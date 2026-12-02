import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import "../../../css/admin-PSB-css/admin-opportunities.css";
import { defaultContent } from "../../data/PSB-data/Opportunitiesdata";

/* built-in pictures (the same files the public page uses) so the sample library has real images */
import renderExterior from "../../images/innovation/render-exterior.jpg";
import renderHangar from "../../images/innovation/render-hangar.jpg";
import siteAerial from "../../images/innovation/site-aerial.jpg";
import corridorDam from "../../images/innovation/corridor-dam.jpg";
import corridorLangkawi from "../../images/innovation/corridor-langkawi.jpg";

/* ====================================================================
   PSB ADMIN → OPPORTUNITIES EDITOR           /admin/psb/opportunities

   HOW IT WORKS
   • Left: simple forms. Right: the REAL public page (/opportunities) in a frame.
   • Click any box on the left and the real page scrolls to that exact spot and
     highlights it. Click any text on the real page and the matching box opens.
   • The real page receives your unsaved edits through postMessage, so the preview
     is always what visitors would see after Publish.

   WIRING (Laravel + Inertia)
   Route::get('/admin/psb/opportunities', fn () =>
       Inertia::render('admin-PSB/AdminPSBOpportunities', [
           'opportunities' => [
               'content' => [...],   // same shape as defaultContent (Opportunitiesdata.js)
               'meta'    => ['status','publishedAt','scheduledAt','hasUnpublishedChanges','updatedBy','updatedAt'],
               'catalog' => ['media' => [ ['id','name','type','url','alt','size'] ]],
               'history' => [...],   // audit_logs rows
               'liveUrl' => '/opportunities',
           ],
       ]));
   And in the PUBLIC controller pass the published content:
       Inertia::render('PSB/Opportunities', ['content' => $publishedContent]);

   Without the `opportunities` prop the editor runs on sample data (nothing is stored).
==================================================================== */

const BASE = "/admin/psb";
const ENDPOINTS = {
    save: `${BASE}/opportunities`,            // PUT   { content }
    publish: `${BASE}/opportunities/publish`, // POST  { content }
    schedule: `${BASE}/opportunities/schedule`, // POST { content, at }
    unpublish: `${BASE}/opportunities/unpublish`, // POST
    upload: `${BASE}/media-library/upload`,   // POST multipart { file }
};
const DEFAULT_LIVE_URL = "/opportunities";
const LIMITS = { ways: 6, areas: 8, phases: 6, programmes: 30, steps: 8, groups: 8, stats: 6, places: 12, blocks: 20 };

const SECTIONS = [
    { key: "hero", label: "Top of the page", hint: "The first big screen: title, background picture or video, numbers and moving words." },
    { key: "ways", label: "Ways to take part", hint: "The three cards that explain how people can join." },
    { key: "areas", label: "Testing areas", hint: "The tabs that describe what can be tested." },
    { key: "programmes", label: "Programmes and calls", hint: "The time-line of programmes, grouped by phase." },
    { key: "how", label: "How to apply", hint: "The step-by-step path and the checklist." },
    { key: "benefits", label: "Benefits", hint: "What people get, partners and pictures of the site." },
    { key: "closing", label: "Bottom, buttons and links", hint: "Closing message, button names, links and menu names." },
];

/* which editor tab owns each top-level piece of content */
const ROOT_TO_SECTION = {
    hero: "hero", heroStats: "hero", ticker: "hero",
    ways: "ways", areas: "areas", programmes: "programmes", how: "how", benefits: "benefits",
    closing: "closing", links: "closing", ui: "closing", sections: "closing",
};

const STATUS_OPTIONS = [
    { value: "open", label: "Open now (people can register)", short: "Open now" },
    { value: "planned", label: "Planned (coming later)", short: "Planned" },
    { value: "closed", label: "Closed", short: "Closed" },
];
const STATUS_LABEL = { open: "Register interest", planned: "Planned", closed: "Closed" };

const BLOCK_TYPES = [
    { value: "paragraph", label: "Paragraph of text" },
    { value: "heading", label: "Small heading" },
    { value: "image", label: "Picture" },
    { value: "video", label: "Video" },
    { value: "quote", label: "Quote" },
    { value: "list", label: "List" },
    { value: "button", label: "Button" },
    { value: "callout", label: "Highlight box" },
    { value: "divider", label: "Divider line" },
];

const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();
let counter = 0;
const uid = () => `n${Date.now().toString(36)}${(counter += 1)}`;

/* ------------------------------ sample data ------------------------------ */

const sampleMedia = [
    { id: 1, name: "site-aerial.jpg", type: "image", url: siteAerial, alt: "Aerial view of the Sungai Batu Pahat site", size: "built-in" },
    { id: 2, name: "render-hangar.jpg", type: "image", url: renderHangar, alt: "Hangar and maintenance bay", size: "built-in" },
    { id: 3, name: "render-exterior.jpg", type: "image", url: renderExterior, alt: "Main building", size: "built-in" },
    { id: 4, name: "corridor-dam.jpg", type: "image", url: corridorDam, alt: "Corridor to Timah Tasoh Dam", size: "built-in" },
    { id: 5, name: "corridor-langkawi.jpg", type: "image", url: corridorLangkawi, alt: "Corridor towards Langkawi", size: "built-in" },
];

const sampleMeta = {
    status: "published", publishedAt: minsAgo(60 * 30), scheduledAt: null,
    hasUnpublishedChanges: false, updatedBy: "Aiman Hakim", updatedAt: minsAgo(60 * 30),
};

const sampleHistory = [
    { id: 2, user: "Aiman Hakim", action: "PUBLISH", label: "Opportunities page", at: minsAgo(60 * 30), changes: [{ field: "Programmes and calls", from: "Previous version", to: "Updated" }] },
    { id: 1, user: "Super Administrator", action: "CREATE", label: "Opportunities page", at: minsAgo(60 * 24 * 9), changes: [] },
];

/* ------------------------------ helpers ------------------------------ */

const clone = (v) => JSON.parse(JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isLink = (v) => /^(https?:\/\/|\/|#|mailto:)/i.test((v || "").trim());
const getIn = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
const setIn = (o, p, v) => { const ks = p.split("."); let t = o; ks.slice(0, -1).forEach((k) => { t = t[k]; }); t[ks[ks.length - 1]] = v; };
const withDefaults = (c) => ({ ...clone(defaultContent), ...clone(c || {}), ui: { ...defaultContent.ui, ...(c?.ui || {}) }, links: { ...defaultContent.links, ...(c?.links || {}) } });

function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}
function timeAgo(iso) {
    const minutes = Math.round((Date.now() - new Date(iso).getTime()) / MIN);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;
    const days = Math.round(hours / 24);
    return `${days} day${days === 1 ? "" : "s"} ago`;
}
const initialsOf = (name) => (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

function thumbOf(item) {
    if (item?.url && item.type === "image") return item.url;
    const label = (item?.name || "file").replace(/[<>&"]/g, "");
    const art = item?.type === "video"
        ? '<circle cx="160" cy="84" r="26" fill="#fff" fill-opacity=".92"/><path d="M152 70v28l24-14z" fill="#0b1a28"/>'
        : '<circle cx="160" cy="84" r="9" fill="#fff"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="#1d3a54"/><path d="M-10 170L120 110 330 70V110L130 150 -10 200Z" fill="#facc15" fill-opacity=".9"/>${art}<text x="14" y="186" fill="#fff" font-family="Arial,sans-serif" font-size="13" font-weight="700">${label}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* ------------------------------ checks before publishing ------------------------------ */

function validate(f) {
    const e = {};
    const need = (k, label, max) => {
        const v = String(getIn(f, k) ?? "").trim();
        if (!v) e[k] = `Please fill in: ${label}.`;
        else if (max && v.length > max) e[k] = `Too long. Please use ${max} letters or fewer.`;
    };
    const link = (k) => {
        const v = String(getIn(f, k) || "").trim();
        if (!v) e[k] = "Please add a link.";
        else if (!isLink(v)) e[k] = "A link should start with /, # or https://";
    };

    need("hero.eyebrow", "the small line above the title", 100);
    f.hero.titleLines.forEach((_, i) => need(`hero.titleLines.${i}`, `title line ${i + 1}`, 60));
    need("hero.lede", "the introduction text", 500);
    need("hero.primaryButton", "the main button text", 40);
    link("hero.primaryUrl");
    need("hero.secondaryButton", "the second button text", 40);
    link("hero.secondaryTarget");
    if (f.hero.bgType === "video" && !f.hero.videoUrl) e["hero.videoUrl"] = "Choose a video, or switch the background back to Picture.";
    f.heroStats.forEach((_, i) => need(`heroStats.${i}.label`, "the number's label", 60));

    ["ways", "areas", "programmes", "how", "benefits", "closing"].forEach((k) => need(`${k}.heading`, "the big heading", 80));
    f.ways.items.forEach((_, i) => { need(`ways.items.${i}.who`, "the card title", 80); need(`ways.items.${i}.text`, "the card text", 300); });
    f.areas.items.forEach((_, i) => { need(`areas.items.${i}.title`, "the area name", 80); need(`areas.items.${i}.summary`, "the summary", 300); });
    f.programmes.phases.forEach((_, i) => { need(`programmes.phases.${i}.when`, "the dates", 60); need(`programmes.phases.${i}.name`, "the phase name", 100); });
    f.programmes.items.forEach((p, i) => {
        need(`programmes.items.${i}.title`, "the programme title", 100);
        need(`programmes.items.${i}.summary`, "the summary", 300);
        if (!f.programmes.phases.some((ph) => ph.n === p.phase)) e[`programmes.items.${i}.phase`] = "Choose which phase this belongs to, or it will not show.";
    });
    f.how.steps.forEach((_, i) => {
        ["title", "you", "we", "out"].forEach((x) => need(`how.steps.${i}.${x}`, "this box", 300));
    });
    f.benefits.groups.forEach((_, i) => { need(`benefits.groups.${i}.title`, "the benefit title", 80); need(`benefits.groups.${i}.text`, "the benefit text", 200); });
    f.benefits.places.forEach((_, i) => need(`benefits.places.${i}.caption`, "the picture caption", 120));
    ["apply", "services", "contact"].forEach((k) => link(`links.${k}`));
    need("seo.title", "the page title", 70);
    if ((f.seo.description || "").length > 160) e["seo.description"] = "Too long. Please use 160 letters or fewer.";
    return e;
}

/* ------------------------------ shared state ------------------------------ */

const Ctx = createContext(null);
const useEd = () => useContext(Ctx);

/* ------------------------------ icons ------------------------------ */

function Icon({ name, size = 18 }) {
    const icons = {
        save: (<><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>),
        upload: (<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 20h16" /></>),
        clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
        more: (<><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>),
        up: <path d="m6 15 6-6 6 6" />,
        down: <path d="m6 9 6 6 6-6" />,
        trash: (<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>),
        plus: <path d="M12 5v14M5 12h14" />,
        close: <path d="M6 6l12 12M18 6 6 18" />,
        check: <path d="m5 12 5 5 9-10" />,
        alert: (<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4M12 17.2v.1" /></>),
        search: (<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>),
        image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>),
        video: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m10 9 5 3-5 3z" /></>),
        external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
        unlink: (<><path d="M9 15 15 9" /><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.7 11.7M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.3 12.3" /><path d="M3 3l18 18" /></>),
        refresh: (<><path d="M21 12a9 9 0 1 1-3-6.7" /><polyline points="21 3 21 9 15 9" /></>),
        panel: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M14 4v16" /></>),
        cursor: <path d="m5 3 14 7-6 2-2 6z" />,
        bulb: (<><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" /></>),
    };
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[name]}
        </svg>
    );
}

/* ====================================================================
   FORM PIECES  (every one tells the live preview where you are)
==================================================================== */

function Field({ k, label, help, max, rows, type = "text", placeholder, at }) {
    const { form, set, errors, focus } = useEd();
    const value = getIn(form, k) ?? "";
    const err = errors[k];
    const id = `f-${k}`;
    const common = {
        id,
        className: `po-input${rows ? " po-textarea" : ""}`,
        value,
        placeholder,
        onFocus: () => focus(at || k, label),
        onChange: (e) => set(k, type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value),
    };
    return (
        <div className={`po-field ${err ? "has-error" : ""}`} data-field={k}>
            <div className="po-field-top">
                <label htmlFor={id}>{label}</label>
                {max && <span className={`po-count ${String(value).length > max ? "is-over" : ""}`}>{String(value).length}/{max}</span>}
            </div>
            {rows ? <textarea rows={rows} {...common} /> : <input type={type} {...common} />}
            {help && !err && <p className="po-hint">{help}</p>}
            {err && <p className="po-error" role="alert"><Icon name="alert" size={13} /> {err}</p>}
        </div>
    );
}

function Pick({ k, label, help, options, at, placeholder, onChangeValue }) {
    const { form, set, errors, focus } = useEd();
    const value = getIn(form, k);
    const err = errors[k];
    return (
        <div className={`po-field ${err ? "has-error" : ""}`} data-field={k}>
            <div className="po-field-top"><label htmlFor={`f-${k}`}>{label}</label></div>
            <select
                id={`f-${k}`}
                className="po-input po-select"
                value={value ?? ""}
                onFocus={() => focus(at || k, label)}
                onChange={(e) => {
                    const o = options.find((x) => String(x.value) === e.target.value);
                    const v = o ? o.value : e.target.value;
                    if (onChangeValue) onChangeValue(v); else set(k, v);
                }}
            >
                {placeholder && <option value="">{placeholder}</option>}
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {help && !err && <p className="po-hint">{help}</p>}
            {err && <p className="po-error" role="alert"><Icon name="alert" size={13} /> {err}</p>}
        </div>
    );
}

function Switch({ k, label, on = "Shown on the website", off = "Hidden from the website", at }) {
    const { form, set, focus } = useEd();
    const v = getIn(form, k) !== false;
    return (
        <div className="po-switch" data-field={k}>
            <div><strong>{label}</strong><small>{v ? on : off}</small></div>
            <button type="button" role="switch" aria-checked={v} aria-label={label} className={`po-toggle ${v ? "is-on" : ""}`} onClick={() => { focus(at || k, label); set(k, !v); }}><span /></button>
        </div>
    );
}

function Seg({ k, label, options, at, help }) {
    const { form, set, focus } = useEd();
    const v = getIn(form, k);
    return (
        <div className="po-field" data-field={k}>
            <div className="po-field-top"><span className="po-label">{label}</span></div>
            <div className="po-seg is-wide" role="radiogroup" aria-label={label}>
                {options.map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={v === o.value} className={v === o.value ? "is-on" : ""} onClick={() => { focus(at || k, label); set(k, o.value); }}>{o.label}</button>
                ))}
            </div>
            {help && <p className="po-hint">{help}</p>}
        </div>
    );
}

function Range({ k, label, help, at }) {
    const { form, set, focus } = useEd();
    const v = Number(getIn(form, k) ?? 0);
    return (
        <div className="po-field" data-field={k}>
            <div className="po-field-top"><label htmlFor={`f-${k}`}>{label}</label><span className="po-count">{v}%</span></div>
            <input id={`f-${k}`} type="range" min="0" max="90" step="5" value={v} className="po-range" onFocus={() => focus(at || k, label)} onChange={(e) => set(k, Number(e.target.value))} />
            {help && <p className="po-hint">{help}</p>}
        </div>
    );
}

/* a list of short lines (bullets, chips, ticker...) */
function Lines({ k, label, help, max = 160, at, addLabel = "Add a line", min = 0 }) {
    const { form, edit, focus } = useEd();
    const list = getIn(form, k) || [];
    const move = (i, j) => edit((d) => { const a = getIn(d, k); if (j < 0 || j >= a.length) return; const [x] = a.splice(i, 1); a.splice(j, 0, x); });
    return (
        <div className="po-field" data-field={k}>
            <div className="po-field-top"><span className="po-label">{label}</span><span className="po-count">{list.length} {list.length === 1 ? "line" : "lines"}</span></div>
            <div className="po-lines">
                {list.map((v, i) => (
                    <div className="po-line" key={i}>
                        <span className="po-line-no">{i + 1}</span>
                        <input
                            className="po-input"
                            value={v}
                            maxLength={max}
                            aria-label={`${label} ${i + 1}`}
                            onFocus={() => focus(at || k, label)}
                            onChange={(e) => edit((d) => { getIn(d, k)[i] = e.target.value; })}
                        />
                        <button type="button" className="po-iconbtn" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}><Icon name="up" size={14} /></button>
                        <button type="button" className="po-iconbtn" aria-label="Move down" title="Move down" disabled={i === list.length - 1} onClick={() => move(i, i + 1)}><Icon name="down" size={14} /></button>
                        <button type="button" className="po-iconbtn is-danger" aria-label="Remove this line" title="Remove" disabled={list.length <= min} onClick={() => edit((d) => { getIn(d, k).splice(i, 1); })}><Icon name="trash" size={14} /></button>
                    </div>
                ))}
            </div>
            <button type="button" className="po-add is-small" onClick={() => { focus(at || k, label); edit((d) => { getIn(d, k).push(""); }); setTimeout(() => document.querySelector(`[data-field="${k}"] .po-line:last-child input`)?.focus(), 40); }}>
                <Icon name="plus" size={14} /> {addLabel}
            </button>
            {help && <p className="po-hint">{help}</p>}
        </div>
    );
}

function Checks({ k, label, options, help, at }) {
    const { form, edit, focus } = useEd();
    const cur = getIn(form, k) || [];
    return (
        <div className="po-field" data-field={k}>
            <div className="po-field-top"><span className="po-label">{label}</span></div>
            <div className="po-checks">
                {options.map((o) => (
                    <label key={o.value} className={cur.includes(o.value) ? "is-on" : ""}>
                        <input type="checkbox" checked={cur.includes(o.value)} onFocus={() => focus(at || k, label)} onChange={() => edit((d) => { const a = getIn(d, k) || []; setIn(d, k, a.includes(o.value) ? a.filter((x) => x !== o.value) : [...a, o.value]); })} />
                        {o.label}
                    </label>
                ))}
            </div>
            {help && <p className="po-hint">{help}</p>}
        </div>
    );
}

/* picture / video chooser. Saves `${base}.${prefix}Id/Url/Name` */
function MediaSlot({ base, prefix = "media", accept = "image", label, help, at, builtIn }) {
    const { form, edit, pickMedia, focus, errors } = useEd();
    const url = getIn(form, `${base}.${prefix}Url`);
    const name = getIn(form, `${base}.${prefix}Name`);
    const err = errors[`${base}.${prefix}Url`];
    const key = `${base}.${prefix}`;
    const set = (id, u, n) => edit((d) => { setIn(d, `${base}.${prefix}Id`, id); setIn(d, `${base}.${prefix}Url`, u); setIn(d, `${base}.${prefix}Name`, n); });
    const has = Boolean(url);
    return (
        <div className={`po-field ${err ? "has-error" : ""}`} data-field={key}>
            <div className="po-field-top"><span className="po-label">{label}</span></div>
            <div className="po-slot">
                <span className="po-slot-thumb">
                    {has && accept === "image" ? <img src={url} alt="" /> : <Icon name={accept === "video" ? "video" : "image"} size={22} />}
                </span>
                <div className="po-slot-text">
                    <strong>{has ? (name || url) : builtIn ? "Using the built-in picture" : accept === "video" ? "No video chosen" : "No picture chosen"}</strong>
                    <small>{has ? "From the Media Library" : builtIn ? "Choose a picture to replace it" : "Choose a file from the Media Library"}</small>
                </div>
                <div className="po-slot-actions">
                    <button type="button" className="po-btn-small" onClick={() => { focus(at || key, label); pickMedia({ accept, selected: getIn(form, `${base}.${prefix}Id`), onPick: (a) => set(a.id, a.url || "", a.name) }); }}>{has ? "Change" : "Choose"}</button>
                    {has && <button type="button" className="po-btn-small is-quiet" onClick={() => set(null, "", "")}>Remove</button>}
                </div>
            </div>
            {help && !err && <p className="po-hint">{help}</p>}
            {err && <p className="po-error" role="alert"><Icon name="alert" size={13} /> {err}</p>}
        </div>
    );
}

/* a list of cards (steps, ways, programmes...) with add / move / delete */
function Cards({ k, noun, titleOf, badgeOf, blank, max = 12, min = 0, render, collapsed = false, extraOf, afterRemove, addLabel, at }) {
    const { form, edit, askDelete, errors, focus } = useEd();
    const list = getIn(form, k) || [];
    const move = (i, j) => edit((d) => { const a = getIn(d, k); if (j < 0 || j >= a.length) return; const [x] = a.splice(i, 1); a.splice(j, 0, x); });
    const remove = (i) => edit((d) => { const [gone] = getIn(d, k).splice(i, 1); if (afterRemove) afterRemove(d, gone); });
    const hasErr = (p) => Object.keys(errors).some((e) => e.startsWith(`${p}.`));
    const add = () => {
        const n = list.length;
        edit((d) => { const a = getIn(d, k); a.push(clone(typeof blank === "function" ? blank(a) : blank)); });
        setTimeout(() => {
            const el = document.querySelector(`.po-editor [data-field="${k}.${n}"]`);
            if (el) { el.open = true; el.scrollIntoView({ behavior: "smooth", block: "center" }); focus(`${k}.${n}`, `New ${noun}`); }
        }, 60);
    };
    return (
        <div className="po-cards" data-field={k}>
            {list.length === 0 && <p className="po-empty">Nothing here yet. Press the button below to add the first {noun}.</p>}
            {list.map((item, i) => {
                const p = `${k}.${i}`;
                const title = titleOf(item, i);
                return (
                    <details className="po-ci" key={i} data-field={p} {...(collapsed ? {} : { open: true })}>
                        <summary onClick={() => focus(at ? `${at}.${i}` : p, title || noun)}>
                            <span className="po-ci-no">{i + 1}</span>
                            <span className="po-ci-title">{title || `New ${noun}`}</span>
                            {badgeOf && badgeOf(item)}
                            {hasErr(p) && <span className="po-badge-error" title="Needs attention">!</span>}
                            <span className="po-ci-tools" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
                                <button type="button" className="po-iconbtn" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}><Icon name="up" size={14} /></button>
                                <button type="button" className="po-iconbtn" aria-label="Move down" title="Move down" disabled={i === list.length - 1} onClick={() => move(i, i + 1)}><Icon name="down" size={14} /></button>
                                <button type="button" className="po-iconbtn is-danger" aria-label={`Delete ${title || noun}`} title="Delete" disabled={list.length <= min} onClick={() => askDelete({ what: title || noun, extra: extraOf ? extraOf(item) : "", onConfirm: () => remove(i) })}><Icon name="trash" size={14} /></button>
                            </span>
                            <span className="po-ci-caret" aria-hidden="true" />
                        </summary>
                        <div className="po-ci-body">{render(p, item, i)}</div>
                    </details>
                );
            })}
            <button type="button" className="po-add" disabled={list.length >= max} onClick={add}>
                <Icon name="plus" size={15} /> {addLabel || `Add a ${noun}`}
            </button>
        </div>
    );
}

function Group({ title, text, children, aside }) {
    return (
        <div className="po-block">
            <div className="po-block-head">
                <div><h3>{title}</h3>{text && <p>{text}</p>}</div>
                {aside}
            </div>
            <div className="po-stack">{children}</div>
        </div>
    );
}

function Part({ sectionKey, children }) {
    const i = SECTIONS.findIndex((s) => s.key === sectionKey);
    const s = SECTIONS[i];
    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">Part {i + 1} of {SECTIONS.length}</span>
                    <h2>{s.label}</h2>
                    <p>{s.hint}</p>
                </div>
            </header>
            {children}
        </section>
    );
}

/* show / hide + heading + intro, the same for every part of the page */
function SectionTop({ k }) {
    return (
        <Group title="Heading and introduction" text="The text at the top of this part of the page.">
            <Switch k={`${k}.visible`} label="Show this part on the website" at={k} off="Visitors will not see this part, and it leaves the menu." />
            <Field k={`${k}.heading`} label="Big heading" max={80} />
            <Field k={`${k}.lede`} label="Short text under the heading" rows={3} max={300} />
        </Group>
    );
}

/* optional extra content: text, pictures, videos... */
function BlocksEditor({ k }) {
    return (
        <Group title="Extra content (optional)" text="Add your own paragraph, picture, video, quote or button under the heading. Leave empty if you do not need it.">
            <Cards
                k={`${k}.blocks`}
                noun="block"
                collapsed
                max={LIMITS.blocks}
                addLabel="Add extra content"
                titleOf={(b) => (BLOCK_TYPES.find((t) => t.value === b.type)?.label || "Block") + (b.text ? `: ${b.text.slice(0, 32)}` : "")}
                badgeOf={(b) => (b.enabled === false ? <span className="po-pill is-off">Hidden</span> : null)}
                blank={() => ({ id: uid(), type: "paragraph", enabled: true, text: "", title: "", caption: "", alt: "", mediaId: null, mediaUrl: "", mediaName: "", videoId: null, videoUrl: "", videoName: "", url: "", label: "", items: [], tone: "info", ordered: false })}
                render={(p, b) => (
                    <div className="po-stack">
                        <Pick k={`${p}.type`} label="What is it?" options={BLOCK_TYPES} />
                        <Switch k={`${p}.enabled`} label="Show this on the website" />
                        {["heading", "paragraph", "quote", "callout"].includes(b.type) && <Field k={`${p}.text`} label={b.type === "heading" ? "Heading text" : b.type === "quote" ? "Quote" : "Text"} rows={b.type === "heading" ? undefined : 3} />}
                        {b.type === "callout" && <Field k={`${p}.title`} label="Box title (optional)" />}
                        {b.type === "quote" && <Field k={`${p}.caption`} label="Who said it (optional)" />}
                        {b.type === "image" && <>
                            <MediaSlot base={p} label="Picture" />
                            <Field k={`${p}.alt`} label="Describe the picture (for people who cannot see it)" max={140} />
                            <Field k={`${p}.caption`} label="Caption (optional)" />
                        </>}
                        {b.type === "video" && <>
                            <MediaSlot base={p} prefix="video" accept="video" label="Video file" at={p} />
                            <Field k={`${p}.videoUrl`} label="Or paste a video link" placeholder="https://..." help="A direct .mp4 link or a YouTube / Vimeo embed link." />
                            <Field k={`${p}.caption`} label="Caption (optional)" />
                        </>}
                        {b.type === "list" && <>
                            <Seg k={`${p}.ordered`} label="List style" options={[{ value: false, label: "Bullets" }, { value: true, label: "Numbers" }]} />
                            <Lines k={`${p}.items`} label="List items" />
                        </>}
                        {b.type === "button" && <>
                            <Field k={`${p}.label`} label="Button text" max={40} />
                            <Field k={`${p}.url`} label="Where it goes" placeholder="/contact or https://..." />
                        </>}
                    </div>
                )}
            />
        </Group>
    );
}

/* ====================================================================
   THE SEVEN EDITORS
==================================================================== */

function HeroEditor() {
    const { form } = useEd();
    const lines = form.hero.titleLines.map((l) => ({ value: l, label: l || "(empty line)" }));
    return (
        <Part sectionKey="hero">
            <div className="po-block">
                <Switch k="hero.visible" label="Show the top of the page" at="hero" off="The big first screen is hidden." />
            </div>

            <Group title="Words" text="The first thing visitors read.">
                <Field k="hero.eyebrow" label="Small line above the title" max={100} />
                <Lines k="hero.titleLines" label="Big title (one line per row)" max={60} at="hero.titleLines" min={1} addLabel="Add a title line" help="Keep it short. Each row is a new line on the page." />
                <Pick k="hero.highlight" label="Which line gets the yellow colour?" options={lines} placeholder="None" />
                <Field k="hero.lede" label="Introduction" rows={4} max={500} />
            </Group>

            <Group title="Background picture or video" text="Pick what sits behind the title.">
                <Seg k="hero.bgType" label="Background type" at="hero.media" options={[{ value: "image", label: "Picture" }, { value: "video", label: "Video" }]} />
                <MediaSlot base="hero" label={form.hero.bgType === "video" ? "Cover picture (shown while the video loads)" : "Background picture"} at="hero.media" builtIn help="Wide pictures (at least 1600 px) look best." />
                {form.hero.bgType === "video" && <>
                    <MediaSlot base="hero" prefix="video" accept="video" label="Background video" at="hero.media" help="Short loops (10 to 30 seconds, MP4) work best. The video plays without sound." />
                    <Field k="hero.videoUrl" label="Or paste a video link" at="hero.media" placeholder="https://.../video.mp4" help="Use a direct link that ends in .mp4 or .webm." />
                </>}
                <Range k="hero.overlay" label="Darkness over the background" at="hero.media" help="Slide right if the title is hard to read." />
            </Group>

            <Group title="Buttons" text="The two buttons under the introduction.">
                <div className="po-grid-2">
                    <Field k="hero.primaryButton" label="Main button text" max={40} />
                    <Field k="hero.primaryUrl" label="Main button goes to" placeholder="/apply" />
                    <Field k="hero.secondaryButton" label="Second button text" max={40} />
                    <Field k="hero.secondaryTarget" label="Second button goes to" placeholder="#ways" help="#ways scrolls to a part of this page. Or type a page address." />
                </div>
            </Group>

            <Group title="Photo caption" text="The line above the numbers.">
                <div className="po-grid-2">
                    <Field k="hero.captionPlace" label="Place" />
                    <Field k="hero.captionNote" label="Short note" />
                </div>
                <Field k="ui.atAGlance" label="Small title above the numbers" />
            </Group>

            <Group title="Numbers" text="The big numbers under the hero. They count up when visitors scroll.">
                <Cards
                    k="heroStats"
                    noun="number"
                    max={LIMITS.stats}
                    min={1}
                    titleOf={(s) => `${s.prefix || ""}${s.value}${s.suffix || ""} ${s.label || ""}`.trim()}
                    blank={{ value: 0, label: "", note: "", prefix: "", suffix: "" }}
                    render={(p) => (
                        <div className="po-stack">
                            <div className="po-grid-3">
                                <Field k={`${p}.value`} label="Number" type="number" />
                                <Field k={`${p}.prefix`} label="Before it (like RM)" max={6} />
                                <Field k={`${p}.suffix`} label="After it (like +)" max={6} />
                            </div>
                            <Field k={`${p}.label`} label="What it counts" max={60} />
                            <Field k={`${p}.note`} label="Small note below (optional)" max={100} />
                        </div>
                    )}
                />
            </Group>

            <Group title="Moving words" text="The words that slide across under the hero.">
                <Lines k="ticker" label="Words" max={60} addLabel="Add a word or phrase" />
            </Group>
        </Part>
    );
}

function WaysEditor() {
    return (
        <Part sectionKey="ways">
            <SectionTop k="ways" />
            <BlocksEditor k="ways" />
            <Group title="The cards" text="One card for each way to take part.">
                <Cards
                    k="ways.items"
                    noun="way"
                    max={LIMITS.ways}
                    min={1}
                    titleOf={(w) => w.who}
                    blank={{ kind: "", who: "", text: "", points: [""], outcome: "", cta: "Apply" }}
                    render={(p) => (
                        <div className="po-stack">
                            <Field k={`${p}.kind`} label="Who it is for" max={60} help="Example: For companies and startups" />
                            <Field k={`${p}.who`} label="Title" max={80} />
                            <Field k={`${p}.text`} label="Short explanation" rows={3} max={300} />
                            <Lines k={`${p}.points`} label="What they can do" max={100} addLabel="Add a point" />
                            <Field k={`${p}.outcome`} label="What they get at the end" max={80} />
                            <Field k={`${p}.cta`} label="Link text at the bottom of the card" max={30} />
                        </div>
                    )}
                />
            </Group>
        </Part>
    );
}

function AreasEditor() {
    const removeArea = (d, gone) => d.programmes.items.forEach((p) => { p.areas = (p.areas || []).filter((x) => x !== gone.id); });
    return (
        <Part sectionKey="areas">
            <SectionTop k="areas" />
            <BlocksEditor k="areas" />
            <Group title="The areas" text="Each area is a tab on the page.">
                <Cards
                    k="areas.items"
                    noun="area"
                    max={LIMITS.areas}
                    min={1}
                    titleOf={(a) => a.title}
                    afterRemove={removeArea}
                    extraOf={() => "Programmes linked to this area will be unlinked from it."}
                    blank={() => ({ id: uid(), title: "", summary: "", scenarios: [""], facilities: [""], outputs: [""], fact: "" })}
                    render={(p) => (
                        <div className="po-stack">
                            <Field k={`${p}.title`} label="Area name" max={80} />
                            <Field k={`${p}.summary`} label="Short summary" rows={2} max={300} />
                            <Field k={`${p}.fact`} label="Did you know? (optional)" rows={3} help="A fact or statistic with its source. Leave empty to hide it." />
                            <Lines k={`${p}.scenarios`} label="What you can test" max={100} />
                            <Lines k={`${p}.outputs`} label="What you take away" max={100} />
                            <Lines k={`${p}.facilities`} label="Facilities you would use" max={100} />
                        </div>
                    )}
                />
            </Group>
            <Group title="Small headings in each tab" text="The three titles above the lists inside every area.">
                <div className="po-grid-3">
                    <Field k="areas.labels.scenarios" label="First list" />
                    <Field k="areas.labels.outputs" label="Second list" />
                    <Field k="areas.labels.facilities" label="Third list" />
                </div>
            </Group>
        </Part>
    );
}

function ProgrammesEditor() {
    const { form, edit } = useEd();
    const phaseOptions = form.programmes.phases.map((ph) => ({ value: ph.n, label: `Phase ${ph.n}: ${ph.when || "dates not set"}` }));
    const areaOptions = form.areas.items.map((a) => ({ value: a.id, label: a.title || "Untitled area" }));
    const usedBy = (ph) => form.programmes.items.filter((p) => p.phase === ph.n).length;
    return (
        <Part sectionKey="programmes">
            <SectionTop k="programmes" />
            <BlocksEditor k="programmes" />

            <Group title="Phases" text="A phase is a block of time. Programmes are grouped under their phase.">
                <Cards
                    k="programmes.phases"
                    noun="phase"
                    max={LIMITS.phases}
                    min={1}
                    titleOf={(ph) => `Phase ${ph.n}: ${ph.when || ""}`}
                    extraOf={(ph) => (usedBy(ph) ? `${usedBy(ph)} programme(s) use this phase. They will not show until you give them another phase.` : "")}
                    blank={(a) => ({ n: Math.max(0, ...a.map((x) => x.n)) + 1, when: "", name: "" })}
                    render={(p) => (
                        <div className="po-stack">
                            <Field k={`${p}.when`} label="Dates" max={60} placeholder="Mid 2026 to early 2027" />
                            <Field k={`${p}.name`} label="Phase name" max={100} />
                        </div>
                    )}
                />
            </Group>

            <Group title="Programmes and calls" text="Each one is a card on the page. Open a card to edit it.">
                <Cards
                    k="programmes.items"
                    noun="programme"
                    max={LIMITS.programmes}
                    collapsed
                    titleOf={(p) => p.title}
                    badgeOf={(p) => <span className={`po-pill is-${p.status?.key === "open" ? "ok" : p.status?.key === "closed" ? "off" : "warn"}`}>{STATUS_OPTIONS.find((s) => s.value === p.status?.key)?.short || "Planned"}</span>}
                    blank={(a) => ({ id: uid(), phase: form.programmes.phases[0]?.n ?? 1, areas: [], title: "", window: "", status: { key: "planned", label: "Planned" }, summary: "", scope: [""], provided: [""], who: "" })}
                    render={(p, item) => (
                        <div className="po-stack">
                            <Field k={`${p}.title`} label="Programme title" max={100} />
                            <div className="po-grid-2">
                                <Pick
                                    k={`${p}.status.key`}
                                    label="Is it open?"
                                    options={STATUS_OPTIONS}
                                    at={p}
                                    help="Open programmes are highlighted on the page."
                                    onChangeValue={(v) => edit((d) => { setIn(d, `${p}.status`, { key: v, label: STATUS_LABEL[v] }); })}
                                />
                                <Pick k={`${p}.phase`} label="Which phase?" options={phaseOptions} placeholder="Choose a phase" at={p} />
                            </div>
                            <Field k={`${p}.window`} label="When" max={60} placeholder="Mid 2027 to 2028" />
                            <Field k={`${p}.summary`} label="Short summary" rows={2} max={300} />
                            <Checks k={`${p}.areas`} label="Testing areas it belongs to" options={areaOptions} help="Used by the filter buttons on the page." at={p} />
                            <Lines k={`${p}.scope`} label="Scope (what is covered)" max={100} />
                            <Lines k={`${p}.provided`} label="What the sandbox provides" max={100} />
                            <Field k={`${p}.who`} label="Who it suits" max={160} />
                        </div>
                    )}
                />
            </Group>

            <Group title="Small texts" text="Titles and notes around the programmes.">
                <Field k="programmes.note" label="Note under the list" rows={2} />
                <div className="po-grid-3">
                    <Field k="programmes.labels.scope" label="Scope title" />
                    <Field k="programmes.labels.provided" label="Provided title" />
                    <Field k="programmes.labels.who" label="Who it suits title" />
                </div>
                <div className="po-grid-3">
                    <Field k="ui.filterLabel" label="Filter label" />
                    <Field k="ui.filterAll" label="“All” button" />
                    <Field k="ui.openOnly" label="Open-only switch" />
                </div>
                <div className="po-grid-2">
                    <Field k="ui.registerInterest" label="Card button" />
                    <Field k="ui.requestBrief" label="Card link" />
                </div>
            </Group>
        </Part>
    );
}

function HowEditor() {
    return (
        <Part sectionKey="how">
            <SectionTop k="how" />
            <BlocksEditor k="how" />
            <Group title="The steps" text="Shown in order. Step numbers follow the order of this list.">
                <Cards
                    k="how.steps"
                    noun="step"
                    max={LIMITS.steps}
                    min={1}
                    titleOf={(s) => s.title}
                    blank={{ title: "", when: "", you: "", we: "", out: "" }}
                    render={(p) => (
                        <div className="po-stack">
                            <div className="po-grid-2">
                                <Field k={`${p}.title`} label="Step name" max={60} />
                                <Field k={`${p}.when`} label="Small word above it" max={30} help="Example: Start here, Plan, Fly" />
                            </div>
                            <Field k={`${p}.you`} label="What the visitor does" rows={2} max={300} />
                            <Field k={`${p}.we`} label="What we do" rows={2} max={300} />
                            <Field k={`${p}.out`} label="What the visitor gets" rows={2} max={300} />
                        </div>
                    )}
                />
                <div className="po-grid-3">
                    <Field k="how.labels.you" label="First box title" />
                    <Field k="how.labels.we" label="Second box title" />
                    <Field k="how.labels.out" label="Third box title" />
                </div>
                <div className="po-grid-2">
                    <Field k="ui.previous" label="Back button" />
                    <Field k="ui.next" label="Next button" />
                </div>
            </Group>
            <Group title="Checklist before applying" text="Visitors tick these off. A ring shows their progress.">
                <Field k="how.prepTitle" label="Checklist title" max={80} />
                <Field k="how.prepNote" label="Short note" rows={2} />
                <Lines k="how.prep" label="Checklist items" max={100} addLabel="Add a checklist item" />
                <Field k="ui.prepDone" label="Message when everything is ticked" />
            </Group>
        </Part>
    );
}

function BenefitsEditor() {
    return (
        <Part sectionKey="benefits">
            <SectionTop k="benefits" />
            <BlocksEditor k="benefits" />
            <Group title="Benefit cards" text="One card for each kind of benefit.">
                <Cards
                    k="benefits.groups"
                    noun="benefit"
                    max={LIMITS.groups}
                    min={1}
                    titleOf={(g) => g.title}
                    blank={{ title: "", text: "", points: [""] }}
                    render={(p) => (
                        <div className="po-stack">
                            <Field k={`${p}.title`} label="Title" max={80} />
                            <Field k={`${p}.text`} label="Short explanation" rows={2} max={200} />
                            <Lines k={`${p}.points`} label="Points" max={100} addLabel="Add a point" />
                        </div>
                    )}
                />
            </Group>
            <Group title="Partners" text="Names of organisations shown as small tags.">
                <Field k="benefits.partnersTitle" label="Title above the tags" />
                <Lines k="benefits.partners" label="Organisation names" max={40} addLabel="Add an organisation" />
            </Group>
            <Group title="Pictures of the site" text="The photo gallery at the bottom of this part.">
                <Field k="benefits.placesTitle" label="Gallery title" />
                <Cards
                    k="benefits.places"
                    noun="picture"
                    max={LIMITS.places}
                    titleOf={(pl) => pl.caption}
                    blank={{ image: "", caption: "", mediaId: null, mediaUrl: "", mediaName: "" }}
                    render={(p, item) => (
                        <div className="po-stack">
                            <Field k={`${p}.caption`} label="Caption" max={120} help="Also read aloud by screen readers." />
                            <MediaSlot base={p} label="Picture" builtIn={Boolean(item.image)} />
                        </div>
                    )}
                />
            </Group>
        </Part>
    );
}

function ClosingEditor() {
    return (
        <Part sectionKey="closing">
            <Group title="Closing message" text="The dark band at the very bottom of the page.">
                <Switch k="closing.visible" label="Show the closing message" at="closing" />
                <Field k="closing.heading" label="Big heading" max={80} />
                <Field k="closing.text" label="Short text" rows={3} max={300} />
            </Group>
            <Group title="Button names" text="Used in the closing message, the floating button and the steps.">
                <div className="po-grid-3">
                    <Field k="ui.apply" label="Apply button" max={40} />
                    <Field k="ui.services" label="Services button" max={40} />
                    <Field k="ui.contact" label="Contact button" max={40} />
                </div>
            </Group>
            <Group title="Where the buttons go" text="Page addresses start with / (like /apply) or https:// for other websites.">
                <div className="po-grid-3">
                    <Field k="links.apply" label="Apply page" at="ui.apply" />
                    <Field k="links.services" label="Services page" at="ui.services" />
                    <Field k="links.contact" label="Contact page" at="ui.contact" />
                </div>
            </Group>
            <Group title="Menu names" text="The names in the sticky menu. They are also the small labels above each heading.">
                <div className="po-grid-2">
                    {[0, 1, 2, 3, 4].map((i) => <Field key={i} k={`sections.${i}.label`} label={`Menu item ${i + 1}`} max={60} />)}
                </div>
            </Group>
        </Part>
    );
}

const EDITORS = { hero: HeroEditor, ways: WaysEditor, areas: AreasEditor, programmes: ProgrammesEditor, how: HowEditor, benefits: BenefitsEditor, closing: ClosingEditor };

/* ====================================================================
   SEARCH AND SHARING + HISTORY
==================================================================== */

function SeoPanel({ meta }) {
    const { form } = useEd();
    const s = form.seo;
    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">Page settings</span>
                    <h2>Search and sharing</h2>
                    <p>How the page looks on Google and when someone shares the link.</p>
                </div>
            </header>
            <Group title="Words and picture">
                <Field k="seo.title" label="Page title" max={70} help="Shown in the browser tab and on Google." />
                <Field k="seo.description" label="Short description" rows={3} max={160} />
                <MediaSlot base="seo" label="Share picture" help="Shown when the link is shared on social media or chat." />
            </Group>
            <Group title="Preview on Google">
                <div className="po-serp">
                    <span>perlis-sandbox.my › opportunities</span>
                    <strong>{s.title || "Page title"}</strong>
                    <p>{s.description || "Short description"}</p>
                </div>
            </Group>
            <Group title="Publishing">
                <dl className="po-facts">
                    <div><dt>Status</dt><dd>{meta.status === "published" ? "Published" : meta.status === "scheduled" ? "Scheduled" : "Draft"}</dd></div>
                    <div><dt>Published</dt><dd>{meta.publishedAt ? formatDate(meta.publishedAt) : "Not yet"}</dd></div>
                    <div><dt>Scheduled for</dt><dd>{meta.scheduledAt ? formatDate(meta.scheduledAt) : "None"}</dd></div>
                    <div><dt>Last edited</dt><dd>{meta.updatedAt ? `${formatDate(meta.updatedAt)} by ${meta.updatedBy}` : "Never"}</dd></div>
                </dl>
            </Group>
        </section>
    );
}

const ACTION_PILL = { CREATE: "warn", UPDATE: "info", PUBLISH: "ok", UNPUBLISH: "off", DELETE: "danger", RESTORE: "ok" };
const ACTION_LABEL = { CREATE: "Created", UPDATE: "Updated", PUBLISH: "Published", UNPUBLISH: "Unpublished", DELETE: "Deleted", RESTORE: "Restored" };

function HistoryPanel({ history }) {
    const [open, setOpen] = useState(null);
    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">History</span>
                    <h2>Who changed this page</h2>
                    <p>Every save, publish and delete is recorded. Entries cannot be edited.</p>
                </div>
            </header>
            {history.length === 0 ? <p className="po-empty">No history yet.</p> : (
                <ul className="po-history">
                    {history.map((h) => {
                        const isOpen = open === h.id;
                        return (
                            <li key={h.id}>
                                <button type="button" className="po-hist-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.id)} disabled={!h.changes?.length}>
                                    <span className="po-avatar">{initialsOf(h.user)}</span>
                                    <span className="po-hist-text"><strong>{h.user}</strong><small>{ACTION_LABEL[h.action] || h.action} <b>{h.label}</b></small></span>
                                    <span className={`po-pill is-${ACTION_PILL[h.action] || "info"}`}>{ACTION_LABEL[h.action] || h.action}</span>
                                    <span className="po-hist-time" title={formatDate(h.at)}>{timeAgo(h.at)}</span>
                                </button>
                                {isOpen && h.changes?.length > 0 && (
                                    <div className="po-diff">{h.changes.map((c, i) => <div key={i}><span>{c.field}</span><del>{c.from}</del><ins>{c.to}</ins></div>)}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

/* ====================================================================
   MEDIA PICKER
==================================================================== */

function MediaPicker({ state, media, onClose, onUpload }) {
    const [query, setQuery] = useState("");
    const [type, setType] = useState(state.accept === "video" ? "video" : "image");
    const fileRef = useRef(null);

    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const list = media.filter((m) => {
        if (type !== "all" && m.type !== type) return false;
        const q = query.trim().toLowerCase();
        return !q || m.name.toLowerCase().includes(q) || (m.alt || "").toLowerCase().includes(q);
    });

    return (
        <div className="po-overlay is-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="po-dialog po-picker" role="dialog" aria-modal="true" aria-labelledby="po-picker-title">
                <header className="po-dialog-head">
                    <div>
                        <h2 id="po-picker-title">Choose a {state.accept === "video" ? "video" : "picture"}</h2>
                        <p>Pick one from the Media Library, or upload a new file.</p>
                    </div>
                    <button type="button" className="po-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
                </header>
                <div className="po-picker-tools">
                    <label className="po-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name" aria-label="Search media" />
                    </label>
                    <select className="po-input po-select" value={type} onChange={(e) => setType(e.target.value)} aria-label="File type">
                        <option value="image">Pictures</option>
                        <option value="video">Videos</option>
                        <option value="all">All files</option>
                    </select>
                    <button type="button" className="po-btn-small" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> Upload new</button>
                    <input ref={fileRef} type="file" hidden accept={state.accept === "video" ? "video/*" : "image/*"} onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f, (asset) => { state.onPick(asset); onClose(); }); e.target.value = ""; }} />
                </div>
                <div className="po-media-grid">
                    {list.length === 0 && <p className="po-empty">No files match. Try another search or upload a new file.</p>}
                    {list.map((m) => (
                        <button key={m.id} type="button" className={`po-media-card ${state.selected === m.id ? "is-selected" : ""}`} onClick={() => { state.onPick(m); onClose(); }}>
                            <img src={thumbOf(m)} alt="" />
                            <span className="po-media-card-text"><strong>{m.name}</strong><small>{m.type === "video" ? "Video" : "Picture"} · {m.size}</small></span>
                            {state.selected === m.id && <span className="po-media-check"><Icon name="check" size={14} /></span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/* ====================================================================
   LIVE PREVIEW: the real public page in a frame
==================================================================== */

function LivePanel({ form, liveUrl, view, setView, focusMsg, reloadKey, onReload, onClose, status, onPreviewClick }) {
    const [device, setDevice] = useState("desktop");
    const [ready, setReady] = useState(false);
    const [slow, setSlow] = useState(false);
    const [box, setBox] = useState({ w: 600, h: 600 });
    const frameRef = useRef(null);
    const boxRef = useRef(null);
    const formRef = useRef(form);
    const focusRef = useRef(focusMsg);
    const clickRef = useRef(onPreviewClick);
    formRef.current = form;
    focusRef.current = focusMsg;
    clickRef.current = onPreviewClick;

    const post = (msg) => frameRef.current?.contentWindow?.postMessage(msg, window.location.origin);
    const draftSrc = `${liveUrl}${liveUrl.includes("?") ? "&" : "?"}psb-preview=1`;

    useEffect(() => {
        const el = boxRef.current;
        if (!el) return undefined;
        const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    /* messages from the real page */
    useEffect(() => {
        const onMsg = (e) => {
            if (e.source !== frameRef.current?.contentWindow) return;
            if (e.data?.type === "psb-ready") {
                setReady(true);
                post({ type: "psb-content", content: formRef.current });
                if (focusRef.current) setTimeout(() => post({ type: "psb-focus", key: focusRef.current.key }), 250);
            }
            if (e.data?.type === "psb-click") clickRef.current(e.data.key);
        };
        window.addEventListener("message", onMsg);
        return () => window.removeEventListener("message", onMsg);
    }, []);

    useEffect(() => { setReady(false); setSlow(false); }, [view, reloadKey]);
    useEffect(() => {
        if (view !== "draft" || ready) return undefined;
        const t = setTimeout(() => setSlow(true), 5000);
        return () => clearTimeout(t);
    }, [view, ready, reloadKey]);

    /* send every edit to the real page (and keep the highlight) */
    useEffect(() => {
        if (view !== "draft" || !ready) return undefined;
        const t = setTimeout(() => {
            post({ type: "psb-content", content: form });
            if (focusRef.current) setTimeout(() => post({ type: "psb-focus", key: focusRef.current.key }), 220);
        }, 160);
        return () => clearTimeout(t);
    }, [form, ready, view]);

    /* scroll and highlight whatever the admin clicked */
    useEffect(() => {
        if (view === "draft" && ready && focusMsg) post({ type: "psb-focus", key: focusMsg.key });
    }, [focusMsg, ready, view]);

    const W = device === "desktop" ? 1280 : 390;
    const scale = Math.min(1, box.w / W);
    const stage = { width: W * scale, height: box.h };
    const frame = { width: W, height: box.h / scale, transform: `scale(${scale})`, transformOrigin: "top left" };

    return (
        <aside className="po-preview" aria-label="Live preview of the real website">
            <header className="po-preview-head">
                <div className="po-seg" role="tablist" aria-label="Preview type">
                    <button type="button" role="tab" aria-selected={view === "draft"} className={view === "draft" ? "is-on" : ""} onClick={() => setView("draft")}>With my changes</button>
                    <button type="button" role="tab" aria-selected={view === "live"} className={view === "live" ? "is-on" : ""} onClick={() => setView("live")}>Published site</button>
                </div>
                <div className="po-preview-tools">
                    <div className="po-seg is-small" role="group" aria-label="Screen size">
                        <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>Computer</button>
                        <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}>Phone</button>
                    </div>
                    <button type="button" className="po-iconbtn" aria-label="Reload preview" title="Reload preview" onClick={onReload}><Icon name="refresh" size={16} /></button>
                    <a className="po-iconbtn" href={liveUrl} target="_blank" rel="noreferrer" aria-label="Open the real page in a new tab" title="Open the real page in a new tab"><Icon name="external" size={16} /></a>
                    <button type="button" className="po-iconbtn" aria-label="Hide preview" title="Hide preview" onClick={onClose}><Icon name="close" size={16} /></button>
                </div>
            </header>

            <p className="po-preview-note">
                {view === "draft"
                    ? <><Icon name="cursor" size={13} /> This is the real website with your changes. Click a box on the left and it jumps here. Click any text here and its box opens.</>
                    : status === "published" ? "The real website as visitors see it now. It updates after you publish." : "The real website. It will not show your changes until you publish."}
            </p>
            {view === "draft" && focusMsg && <p className="po-focuschip"><i /> Showing: <b>{focusMsg.label}</b></p>}

            <div className="po-preview-frame" ref={boxRef}>
                <div className="po-stage" style={stage}>
                    <iframe key={`${view}-${reloadKey}`} ref={frameRef} className="po-iframe" style={frame} src={view === "draft" ? draftSrc : liveUrl} title="Opportunities page preview" />
                </div>
                {view === "draft" && slow && !ready && (
                    <p className="po-preview-warn"><Icon name="alert" size={14} /> The preview is not answering. Check that the page <b>{liveUrl}</b> opens in this website, then press reload.</p>
                )}
            </div>
        </aside>
    );
}

/* ====================================================================
   PAGE
==================================================================== */

export default function AdminPSBOpportunities() {
    const { props } = usePage();
    const live = Boolean(props.opportunities?.content);
    const liveUrl = props.opportunities?.liveUrl || DEFAULT_LIVE_URL;

    const seed = useRef(
        live
            ? { content: withDefaults(props.opportunities.content), meta: props.opportunities.meta, media: props.opportunities.catalog?.media || [], history: props.opportunities.history || [] }
            : { content: withDefaults(defaultContent), meta: sampleMeta, media: sampleMedia, history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [form, setForm] = useState(() => clone(seed.content));
    const [meta, setMeta] = useState(seed.meta);
    const [localHistory, setLocalHistory] = useState(seed.history);
    const [mediaList, setMediaList] = useState(seed.media);

    const media = live ? [...mediaList, ...(props.opportunities.catalog?.media || []).filter((m) => !mediaList.some((x) => x.id === m.id))] : mediaList;
    const history = live ? props.opportunities.history || [] : localHistory;

    const [tab, setTab] = useState("content");
    const [active, setActive] = useState(0);
    const [showPreview, setShowPreview] = useState(true);
    const [view, setView] = useState("draft");
    const [focusMsg, setFocusMsg] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [picker, setPicker] = useState(null);
    const [menu, setMenu] = useState(false);
    const [toast, setToast] = useState(null);
    const [tips, setTips] = useState(true);
    const [scheduleAt, setScheduleAt] = useState("");
    const busyRef = useRef(false);
    const menuRef = useRef(null);

    useEffect(() => { if (live) setMeta(props.opportunities.meta); }, [live, props.opportunities?.meta]);

    const dirty = useMemo(() => !sameJson(form, saved), [form, saved]);
    const allErrors = useMemo(() => validate(form), [form]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const sectionOf = (key) => (key.startsWith("seo") ? "seo" : ROOT_TO_SECTION[key.split(".")[0]]);
    const errorCountFor = (sec) => Object.keys(errors).filter((k) => sectionOf(k) === sec).length;
    const totalErrors = Object.keys(allErrors).length;

    const changedLabels = useMemo(() => {
        const out = new Set();
        [...Object.keys(ROOT_TO_SECTION), "seo"].forEach((root) => {
            if (!sameJson(form[root], saved[root])) out.add(root === "seo" ? "Search and sharing" : SECTIONS.find((s) => s.key === ROOT_TO_SECTION[root]).label);
        });
        return [...out];
    }, [form, saved]);
    const unpublished = dirty || meta.hasUnpublishedChanges;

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

    useEffect(() => {
        const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", beforeUnload);
        const off = router.on("before", () => {
            if (dirty && !busyRef.current && !window.confirm("You have changes that are not saved. Leave this page and lose them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    const edit = useCallback((fn) => setForm((f) => { const copy = clone(f); fn(copy); return copy; }), []);
    const set = useCallback((k, v) => edit((d) => setIn(d, k, v)), [edit]);
    const focus = useCallback((key, label) => { setFocusMsg({ key, label: label || key, n: Date.now() }); setView("draft"); }, []);
    const askDelete = (info) => setDialog({ type: "delete", ...info });
    const pickMedia = (opts) => setPicker(opts);

    /* click on text in the real page → open the matching box on the left */
    const onPreviewClick = useCallback((key) => {
        const root = key.split(".")[0];
        const sec = ROOT_TO_SECTION[root];
        if (!sec) return;
        setTab("content");
        setActive(SECTIONS.findIndex((s) => s.key === sec));
        setTimeout(() => {
            const box = document.querySelector(".po-editor");
            if (!box) return;
            let k = key; let el = null;
            while (k) {
                el = box.querySelector(`[data-field="${k}"]`);
                if (el) break;
                k = k.includes(".") ? k.slice(0, k.lastIndexOf(".")) : "";
            }
            if (!el) return;
            let d = el.closest("details");
            while (d) { d.open = true; d = d.parentElement ? d.parentElement.closest("details") : null; }
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            el.classList.add("is-pulse");
            setTimeout(() => el.classList.remove("is-pulse"), 2000);
            const input = el.matches("input,textarea,select") ? el : el.querySelector("input,textarea,select");
            if (input) input.focus({ preventScroll: true });
        }, 140);
    }, []);

    const addHistory = (action, label, changes = []) =>
        setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);
    const diffs = () => changedLabels.map((l) => ({ field: l, from: "Previous version", to: "Updated" }));
    const finishBusy = () => { setBusy(false); busyRef.current = false; };

    const jumpToFirstError = () => {
        const first = Object.keys(allErrors)[0];
        if (!first) return;
        const sec = sectionOf(first);
        if (sec === "seo") { setTab("seo"); return; }
        setTab("content");
        setActive(SECTIONS.findIndex((s) => s.key === sec));
        setTimeout(() => {
            const el = document.querySelector(".po-editor .po-field.has-error");
            if (!el) return;
            let d = el.closest("details");
            while (d) { d.open = true; d = d.parentElement ? d.parentElement.closest("details") : null; }
            el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
    };

    const saveDraft = () => {
        if (!dirty || busy) return;
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(form));
            setMeta((m) => ({ ...m, hasUnpublishedChanges: m.status === "published" ? true : m.hasUnpublishedChanges, updatedBy: "You", updatedAt: new Date().toISOString() }));
            if (!live) addHistory("UPDATE", changedLabels.join(", ") || "Opportunities page", diffs());
            setToast({ tone: "ok", text: "Saved. Visitors still see the published version until you press Publish." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: form }, { preserveScroll: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server did not accept some values. Check the red boxes." }); } });
        else setTimeout(done, 350);
    };

    const startAction = (type) => {
        setMenu(false);
        if (type !== "unpublish") {
            setSubmitted(true);
            if (totalErrors) { setToast({ tone: "error", text: `Fix ${totalErrors} box${totalErrors === 1 ? "" : "es"} marked in red before publishing.` }); jumpToFirstError(); return; }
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
            setMeta((m) => ({ ...m, status: type === "unpublish" ? "draft" : type === "schedule" ? "scheduled" : "published", publishedAt: type === "publish" ? now : m.publishedAt, scheduledAt: type === "schedule" ? at : null, hasUnpublishedChanges: false, updatedBy: "You", updatedAt: now }));
            if (!live) addHistory(type === "unpublish" ? "UNPUBLISH" : "PUBLISH", "Opportunities page", type === "unpublish" ? [] : diffs());
            setDialog(null);
            setSubmitted(false);
            setReloadKey((k) => k + 1);
            setToast({ tone: "ok", text: type === "publish" ? "Published. Visitors now see these changes." : type === "schedule" ? `Scheduled for ${formatDate(at)}.` : "Unpublished. The page is no longer public." });
            finishBusy();
        };
        const fail = () => { finishBusy(); setDialog(null); setToast({ tone: "error", text: "Something went wrong. Nothing was changed." }); };
        if (live) router.post(type === "publish" ? ENDPOINTS.publish : type === "schedule" ? ENDPOINTS.schedule : ENDPOINTS.unpublish, type === "unpublish" ? {} : { content: form, at }, { preserveScroll: true, onSuccess: done, onError: fail });
        else setTimeout(done, 400);
    };

    const confirmDelete = () => {
        dialog.onConfirm();
        if (!live) addHistory("DELETE", dialog.what, [{ field: "Removed", from: dialog.what, to: "(deleted)" }]);
        setToast({ tone: "ok", text: `“${dialog.what}” removed. Press Discard to undo, or Publish to make it final.` });
        setDialog(null);
    };

    /* upload: sample mode keeps the file in this browser tab only */
    const uploadMedia = (file, done) => {
        const type = file.type.startsWith("video") ? "video" : "image";
        const local = { id: Date.now(), name: file.name, type, alt: "", size: `${(file.size / 1048576).toFixed(1)} MB`, url: URL.createObjectURL(file) };
        if (live) {
            router.post(ENDPOINTS.upload, { file }, { forceFormData: true, preserveScroll: true, onSuccess: () => setToast({ tone: "ok", text: `${file.name} uploaded. Choose it from the list.` }), onError: () => setToast({ tone: "error", text: "The file could not be uploaded." }) });
        } else {
            setMediaList((m) => [local, ...m]);
            setToast({ tone: "ok", text: `${file.name} added (sample mode: kept in this tab only).` });
            if (done) done(local);
        }
    };

    useEffect(() => {
        const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { form, edit, set, errors, media, askDelete, pickMedia, focus };
    const Editor = EDITORS[SECTIONS[active].key];
    const statusTone = meta.status === "published" ? "ok" : meta.status === "scheduled" ? "warn" : "off";
    const statusText = meta.status === "published" ? "Published" : meta.status === "scheduled" ? `Scheduled · ${formatDate(meta.scheduledAt)}` : "Draft (not public)";

    return (
        <Ctx.Provider value={ctx}>
            <div className="po">
                <div className="po-heading">
                    <div>
                        <h1>Opportunities page</h1>
                        <p>Change the words, pictures and buttons of the Opportunities page. The website on the right updates as you type.</p>
                        <div className="po-status">
                            <span className={`po-pill is-${statusTone}`}>{statusText}</span>
                            {unpublished && meta.status !== "draft" && <span className="po-pill is-warn">{dirty ? "Not saved yet" : "Saved, not published yet"}</span>}
                            {meta.updatedAt && <small>Last edited {timeAgo(meta.updatedAt)} by {meta.updatedBy}</small>}
                        </div>
                    </div>
                    <div className="po-actions">
                        <button type="button" className={`po-btn-outline ${showPreview ? "is-on" : ""}`} onClick={() => setShowPreview((v) => !v)} aria-pressed={showPreview}><Icon name="panel" size={16} /> {showPreview ? "Hide preview" : "Show preview"}</button>
                        <button type="button" className="po-btn-outline" onClick={saveDraft} disabled={!dirty || busy}><Icon name="save" size={16} /> {busy && !dialog ? "Saving..." : "Save"}</button>
                        <button type="button" className="po-btn-yellow" onClick={() => startAction("publish")} disabled={busy || (!unpublished && meta.status === "published")}><Icon name="upload" size={16} /> Publish</button>
                        <div className="po-more" ref={menuRef}>
                            <button type="button" className="po-iconbtn is-round" aria-label="More options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="more" size={18} /></button>
                            {menu && (
                                <div className="po-menu" role="menu">
                                    <button type="button" role="menuitem" onClick={() => startAction("schedule")}><Icon name="clock" size={16} /> Publish at a later time</button>
                                    <button type="button" role="menuitem" disabled={meta.status === "draft"} onClick={() => startAction("unpublish")}><Icon name="unlink" size={16} /> Take the page offline</button>
                                    <a role="menuitem" href={liveUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} /> Open the real page</a>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {!live && <p className="po-note"><Icon name="alert" size={16} /><span>Sample mode. Everything works, but nothing is stored until your controller sends the <b>opportunities</b> prop.</span></p>}

                {tips && tab === "content" && (
                    <div className="po-tips" role="note">
                        <span className="po-tips-icon"><Icon name="bulb" size={18} /></span>
                        <ol>
                            <li><b>Pick a part</b> of the page from the numbered buttons.</li>
                            <li><b>Click a box</b> and the website on the right jumps to that spot and highlights it.</li>
                            <li>Press <b>Save</b>, then <b>Publish</b> when you are happy.</li>
                        </ol>
                        <button type="button" className="po-iconbtn" aria-label="Hide tips" onClick={() => setTips(false)}><Icon name="close" size={15} /></button>
                    </div>
                )}

                <div className="po-tabs" role="tablist" aria-label="Opportunities editor">
                    {[["content", "Page content"], ["seo", "Search and sharing"], ["history", "History"]].map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                            {label}
                            {key === "seo" && errorCountFor("seo") > 0 && <span className="po-badge-error">{errorCountFor("seo")}</span>}
                            {key === "history" && <span className="po-badge">{history.length}</span>}
                        </button>
                    ))}
                </div>

                {tab === "content" && (
                    <>
                        <nav className="po-sections" aria-label="Parts of the page">
                            {SECTIONS.map((s, i) => {
                                const errs = errorCountFor(s.key);
                                const hidden = s.key !== "closing" && form[s.key]?.visible === false;
                                return (
                                    <button key={s.key} type="button" className={`po-section-pill ${active === i ? "is-active" : ""}`} aria-current={active === i ? "true" : undefined} onClick={() => { setActive(i); focus(s.key, s.label); }}>
                                        <span className="po-section-no">{i + 1}</span>
                                        <span className="po-section-text"><strong>{s.label}</strong>{hidden && <small>Hidden</small>}</span>
                                        {errs > 0 && <span className="po-badge-error" title={`${errs} to fix`}>{errs}</span>}
                                    </button>
                                );
                            })}
                        </nav>

                        <div className={`po-split ${showPreview ? "has-preview" : ""}`}>
                            <div className="po-editor"><Editor /></div>
                            {showPreview && (
                                <LivePanel form={form} liveUrl={liveUrl} view={view} setView={setView} focusMsg={focusMsg} reloadKey={reloadKey} onReload={() => setReloadKey((k) => k + 1)} onClose={() => setShowPreview(false)} status={meta.status} onPreviewClick={onPreviewClick} />
                            )}
                        </div>
                    </>
                )}
                {tab === "seo" && <SeoPanel meta={meta} />}
                {tab === "history" && <HistoryPanel history={history} />}

                {dirty && (
                    <div className="po-savebar" role="region" aria-label="Unsaved changes">
                        <span className="po-savebar-text"><i /> {changedLabels.length} part{changedLabels.length === 1 ? "" : "s"} changed, not saved</span>
                        <div>
                            <button type="button" className="po-btn-ghost" onClick={() => { setForm(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Changes discarded." }); }} disabled={busy}>Discard</button>
                            <button type="button" className="po-btn-yellow" onClick={saveDraft} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
                        </div>
                    </div>
                )}

                {dialog?.type === "delete" && (
                    <div className="po-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="po-dialog po-small" role="alertdialog" aria-modal="true" aria-labelledby="po-del-title">
                            <span className="po-dialog-icon is-danger"><Icon name="trash" size={22} /></span>
                            <h2 id="po-del-title">Delete “{dialog.what}”?</h2>
                            <p>It is removed from your draft. Visitors only stop seeing it after you publish, and Discard brings it back before you save.</p>
                            {dialog.extra && <p className="po-warn"><Icon name="alert" size={15} /> {dialog.extra}</p>}
                            <div className="po-dialog-actions">
                                <button type="button" className="po-btn-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="po-btn-danger" onClick={confirmDelete}><Icon name="trash" size={15} /> Delete</button>
                            </div>
                        </div>
                    </div>
                )}

                {["publish", "schedule", "unpublish"].includes(dialog?.type) && (
                    <div className="po-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                        <div className="po-dialog po-small" role="alertdialog" aria-modal="true" aria-labelledby="po-act-title">
                            <span className={`po-dialog-icon ${dialog.type === "unpublish" ? "is-danger" : ""}`}><Icon name={dialog.type === "schedule" ? "clock" : dialog.type === "unpublish" ? "unlink" : "upload"} size={22} /></span>
                            <h2 id="po-act-title">{dialog.type === "publish" ? "Publish the Opportunities page?" : dialog.type === "schedule" ? "Publish at a later time" : "Take the page offline?"}</h2>
                            {dialog.type === "unpublish" ? (
                                <p>Visitors will not see the Opportunities page until you publish it again. Nothing is deleted.</p>
                            ) : (
                                <>
                                    <p>{dialog.type === "publish" ? "Visitors will see your changes straight away." : "Your changes go live by themselves at the time you choose."}</p>
                                    {changedLabels.length > 0
                                        ? <ul className="po-dialog-list">{changedLabels.map((l) => <li key={l}><Icon name="check" size={14} /> {l}</li>)}</ul>
                                        : <p className="po-hint">No new changes. This publishes the last saved version.</p>}
                                </>
                            )}
                            {dialog.type === "schedule" && (
                                <label className="po-field">
                                    <span className="po-field-top"><span className="po-label">Publish on</span></span>
                                    <input type="datetime-local" className="po-input" value={scheduleAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * MIN).toISOString().slice(0, 16)} onChange={(e) => setScheduleAt(e.target.value)} />
                                </label>
                            )}
                            <div className="po-dialog-actions">
                                <button type="button" className="po-btn-outline" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                                <button type="button" className={dialog.type === "unpublish" ? "po-btn-danger" : "po-btn-yellow"} onClick={confirmAction} disabled={busy}>
                                    {busy ? "Working..." : dialog.type === "publish" ? "Publish now" : dialog.type === "schedule" ? "Schedule" : "Take offline"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {picker && <MediaPicker state={picker} media={media} onClose={() => setPicker(null)} onUpload={uploadMedia} />}

                {toast && (
                    <div className={`po-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </div>
        </Ctx.Provider>
    );
}
