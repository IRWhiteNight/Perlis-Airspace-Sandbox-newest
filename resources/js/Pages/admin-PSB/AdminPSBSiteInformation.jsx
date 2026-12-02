import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import "../../../css/admin-PSB-css/admin-site-information.css";
import defaults from "../../data/PSB-data/siteInfoData";

/* ====================================================================
   PSB ADMIN → SITE INFORMATION EDITOR            /admin/psb/site-information

   Edits exactly what the public page (SiteInfo.jsx) shows:

     Top banner (hero)   small label, headline, intro, note, background VIDEO / PHOTO / plain, "at a glance" numbers
     5 sections          heading, intro, menu name, background colour, show/hide, order
                         + the content of each: Location · Facilities · Airspace · Weather · Guidelines
     Bottom banner       heading, apply button, back-to-home button
     Search & sharing    browser title, search description, share image

   LIVE PREVIEW (right side)
     The preview is the REAL public page in a frame (siteInfoData.js → useSiteInfoSync).
     - It shows your edits instantly, even before you save.
     - When you click any box on the left, the preview scrolls to that exact spot and
       highlights it in yellow with a label "Editing: ...".

   SAMPLE MODE works today with siteInfoData.js. Return an Inertia prop named `siteInfo` for LIVE mode:

   Inertia::render('admin-PSB/AdminPSBSiteInformation', [
       'siteInfo' => [
           'content' => [...],   // same shape as the default export of siteInfoData.js
           'meta'    => [...],   // status, publishedAt, scheduledAt, hasUnpublishedChanges, updatedBy, updatedAt
           'catalog' => ['media' => [['path' => '/images/about/x.jpg', 'type' => 'image', 'size' => '1 MB', 'url' => null]]],
           'history' => [...],   // audit_logs rows
           'liveUrl' => '/site-information',
       ],
   ]);
==================================================================== */

const BASE = "/admin/psb"; // keep in sync with psbRoutes.js
const ENDPOINTS = {
    save: `${BASE}/site-information`, // PUT   { content }
    publish: `${BASE}/site-information/publish`, // POST  { content }
    schedule: `${BASE}/site-information/schedule`, // POST  { content, at }
    unpublish: `${BASE}/site-information/unpublish`, // POST
    upload: `${BASE}/media-library/upload`, // POST  multipart { file }
};
const DEFAULT_LIVE_URL = "/siteinfo"; /* matches Route::get('/siteinfo', ...) in web.php */
const UPLOAD_DIR = { image: "/images/about/", video: "/videos/", document: "/downloads/" };

const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();

const sampleMeta = { status: "published", publishedAt: minsAgo(60 * 30), scheduledAt: null, hasUnpublishedChanges: false, updatedBy: "Aisyah Rahman", updatedAt: minsAgo(60 * 30) };
const sampleHistory = [
    { id: 3, user: "Aisyah Rahman", action: "PUBLISH", label: "Site Information", at: minsAgo(60 * 30), changes: [{ field: "Facilities", from: "Previous version", to: "Updated" }] },
    { id: 2, user: "Aisyah Rahman", action: "UPDATE", label: "Facilities", at: minsAgo(60 * 31), changes: [] },
    { id: 1, user: "Hafiz Roslan", action: "CREATE", label: "Guidelines", at: minsAgo(60 * 24 * 6), changes: [] },
];

/* ------------------------------- helpers -------------------------------- */

const clone = (v) => JSON.parse(JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pathGet = (root, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), root);
const plain = (t) => String(t || "").replace(/\*/g, "");
const isLink = (v) => /^(https?:\/\/[^\s.]+\.[^\s]{2,}|\/[^\s]*|#[^\s]+|mailto:[^\s]+)$/i.test(v);
const initialsOf = (name) => (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
const moveIn = (list, from, to) => {
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
};

const VIDEO_RE = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;
const DOC_RE = /\.(pdf|docx?|xlsx?|pptx?|zip)(\?.*)?$/i;
const kindOf = (f) => (VIDEO_RE.test(f || "") ? "video" : DOC_RE.test(f || "") ? "document" : "image");
const baseName = (p) => String(p || "").split("?")[0].split("/").filter(Boolean).pop() || String(p || "");
const isPathLike = (v) => /^(\/|https?:\/\/|blob:|data:)/i.test(v || "");
const sizeLabel = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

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

function formatDate(iso, withTime = true) {
    if (!iso) return "";
    const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
    if (Number.isNaN(d.getTime())) return "";
    const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    return withTime && iso.length > 10 ? `${date}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : date;
}

/* Drop empty strings and null before saving. Lists are kept as they are (the public page maps over them). */
function prune(v) {
    if (Array.isArray(v)) return v.map(prune);
    if (v && typeof v === "object") {
        const out = {};
        Object.entries(v).forEach(([k, x]) => {
            const p = prune(x);
            if (p === "" || p === undefined || p === null) return;
            out[k] = p;
        });
        return out;
    }
    return v;
}

/* make sure every key the editor touches exists */
function normalize(c = {}) {
    const fac = c.facilities || {};
    return {
        page: { brand: "", homeHref: "/", applyHref: "", applyLabel: "", ...(c.page || {}) },
        hero: { video: "", image: "", eyebrow: "", title: "", titleEm: "", text: "", note: "", stats: [], ...(c.hero || {}) },
        sections: clone(c.sections || []).map((s) => ({ blocks: [], body: s.id, ...s })),
        location: { address: [], coordinates: "", postcode: "", mapQuery: "", mapLink: "", facts: [], access: [], nearby: [], gallery: [], ...(c.location || {}) },
        facilities: { items: [], renders: [], planTitle: "", legend: [], ...fac, plan: { src: "", caption: "", ...(fac.plan || {}) }, provided: { title: "", items: [], ...(fac.provided || {}) }, phase1: { title: "", note: "", items: [], ...(fac.phase1 || {}) } },
        airspace: { overview: [], areas: [], corridors: [], glance: [], ...(c.airspace || {}) },
        weather: { label: "", lat: "", lon: "", note: "", links: [], ...(c.weather || {}) },
        guidelines: { stepsTitle: "", steps: [], groups: [], downloadsTitle: "", downloads: [], ...(c.guidelines || {}) },
        closing: { heading: "", em: "", ...(c.closing || {}) },
        seo: { title: "", description: "", image: "", ...(c.seo || {}) },
    };
}

/* every media path used anywhere in the content */
const MEDIA_KEYS = new Set(["src", "file", "video", "image", "poster"]);
function referenced(node, out = new Set()) {
    if (Array.isArray(node)) node.forEach((x) => referenced(x, out));
    else if (node && typeof node === "object") {
        Object.entries(node).forEach(([k, v]) => {
            if (typeof v === "string" && v && (MEDIA_KEYS.has(k) || (k === "href" && DOC_RE.test(v)))) out.add(v);
            else referenced(v, out);
        });
    }
    return out;
}

function buildMedia(remote, local, form) {
    const map = new Map();
    const put = (m) => { const prev = map.get(m.path); map.set(m.path, { ...prev, ...m, url: m.url || prev?.url || (isPathLike(m.path) ? m.path : null) }); };
    [...referenced(form)].forEach((path) => put({ path, type: kindOf(path), url: null }));
    remote.forEach((r) => put({ ...r, path: r.path || r.name, type: r.type || kindOf(r.path || r.name) }));
    local.forEach(put);
    return [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
}

/* files uploaded in this session only exist as blob: links; give those to the preview frame */
function forPreview(node, urlOf) {
    if (Array.isArray(node)) return node.map((x) => forPreview(x, urlOf));
    if (node && typeof node === "object") {
        const out = {};
        Object.entries(node).forEach(([k, v]) => { out[k] = typeof v === "string" && MEDIA_KEYS.has(k) ? urlOf[v] || v : forPreview(v, urlOf); });
        return out;
    }
    return node;
}

/* drawn stand-in for a file that has no preview */
function placeholderOf(name, type) {
    const label = baseName(name || "media").replace(/[<>&"]/g, "");
    const mark = type === "video" ? '<path d="M138 70l50 30-50 30z" fill="#fff"/>'
        : type === "document" ? '<path d="M132 44h40l22 22v62H132z" fill="#fff"/><path d="M144 86h38M144 100h38M144 114h26" stroke="#1c1c1c" stroke-width="4" stroke-linecap="round"/>'
            : '<circle cx="160" cy="84" r="9" fill="#fff"/><path d="M130 54l60 60M190 54l-60 60" stroke="#fff" stroke-width="4" stroke-linecap="round"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><rect width="320" height="200" fill="#1c1c1c"/><path d="M-10 170L120 110 330 70V110L130 150 -10 200Z" fill="#facc15" fill-opacity=".9"/>${mark}<text x="14" y="186" fill="#fff" font-family="Arial,sans-serif" font-size="13" font-weight="700">${label}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* "selector"  |  "selector@@click-this-first"  |  "~selector" (highlight only, do not scroll) */
function parseAt(at) {
    let s = at;
    let noScroll = false;
    if (s.startsWith("~")) { noScroll = true; s = s.slice(1); }
    const [target, click] = s.split("@@");
    return { target, click, noScroll };
}

/* ------------------------------ shared state ------------------------------ */

const Ctx = createContext(null);
const useEd = () => useContext(Ctx);
const ScopeCtx = createContext(""); /* the spot in the preview that the fields inside belong to */

/* -------------------------------- icons ---------------------------------- */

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
        file: (<><path d="M6 3h8l5 5v13H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>),
        external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
        unlink: (<><path d="M9 15 15 9" /><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.7 11.7M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.3 12.3" /><path d="M3 3l18 18" /></>),
        refresh: (<><path d="M21 12a9 9 0 1 1-3-6.7" /><polyline points="21 3 21 9 15 9" /></>),
        panel: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M14 4v16" /></>),
        copy: (<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>),
        eye: (<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
        pin: (<><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>),
    };
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[name]}
        </svg>
    );
}

/* ====================================================================
   SCHEMA: how every part of the page is edited
   Field kinds: text · area · number · select · media · strings · list · group · herobg
   `at` = the spot in the preview to scroll to and highlight (a CSS selector inside the public page).
          On a list, `at` is a function (row number) → selector.
==================================================================== */

const t = (key, label, o = {}) => ({ kind: "text", key, label, ...o });
const a = (key, label, o = {}) => ({ kind: "area", key, label, rows: 2, ...o });
const n = (key, label, o = {}) => ({ kind: "number", key, label, ...o });
const s = (key, label, options, o = {}) => ({ kind: "select", key, label, options, ...o });
const m = (key, label, o = {}) => ({ kind: "media", key, label, accept: "image", ...o });
const S = (key, label, o = {}) => ({ kind: "strings", key, label, ...o });
const L = (key, label, fields, o = {}) => ({ kind: "list", key, label, fields, ...o });
const G = (key, label, fields, o = {}) => ({ kind: "group", key, label, fields, ...o });
const half = { w: "half" };
const nth = (base, i) => `${base}:nth-child(${i + 1})`;

const TONES = [
    { value: "light", label: "White" },
    { value: "dark", label: "Black" },
    { value: "graphite", label: "Soft black" },
    { value: "yellow", label: "Yellow" },
];

/* ---------------- the content of each section (key = section id) ---------------- */

const LOC_ADDRESS = "#location .si-loc-cards .si-card:nth-child(1)";
const FAC_INFO = "#facilities .si-fac-info > div";

const MODULES = {
    location: {
        label: "Location & access",
        hint: "Address, map, big numbers, how to get in, places nearby and photos.",
        fields: [
            S("address", "Address lines", { min: 1, add: "Add an address line", at: LOC_ADDRESS }),
            t("coordinates", "Coordinates", { placeholder: "TBC", hint: "Write TBC if you do not know yet.", at: LOC_ADDRESS, ...half }),
            t("postcode", "Postcode", { placeholder: "TBC", at: LOC_ADDRESS, ...half }),
            t("mapQuery", "What the map should show", { at: "#location .si-map", hint: "Type a place name, or exact coordinates like 6.50,100.20." }),
            t("mapLink", "“Open in Google Maps” link", { url: true, at: LOC_ADDRESS, hint: "Starts with https://" }),
            L("facts", "Big counting numbers", [n("to", "Number", { req: true, step: "any", ...half }), n("dec", "Digits after the point (0, 1 or 2)", { min: 0, max: 3, ...half }), t("unit", "Unit", { placeholder: " ha", hint: "Keep a space before it, like “ ha”.", ...half }), t("label", "What the number means", { req: true })], {
                collapse: true, min: 1, add: "Add a number", at: (i) => nth("#location .si-facts .si-fact", i),
                title: (i) => `${i.to ?? ""}${i.unit || ""} ${i.label || ""}`.trim() || "Number", blank: () => ({ to: 0, dec: 0, unit: "", label: "" }),
            }),
            L("access", "Getting there and getting in (cards)", [t("title", "Title", { req: true }), a("text", "Text", { req: true })], {
                collapse: true, min: 1, add: "Add a card", at: (i) => nth("#location .si-cards .si-card", i), title: (i) => i.title || "Card", blank: () => ({ title: "", text: "" }),
            }),
            S("nearby", "Places around the site", { add: "Add a place", at: "#location .si-loc-cards .si-card:nth-child(2)" }),
            L("gallery", "Photos or videos", [m("src", "Photo or video", { accept: "any", req: true }), t("caption", "Caption", { req: true })], {
                collapse: true, add: "Add a photo", at: (i) => nth("#location .si-mosaic figure", i), title: (i) => i.caption || baseName(i.src) || "Photo", blank: () => ({ src: "", caption: "" }),
            }),
        ],
    },
    facilities: {
        label: "Facilities & infrastructure",
        hint: "The big slideshow, what participants get, the Phase 1 plan, site plan and renders.",
        fields: [
            L("items", "Slideshow (facilities)", [t("name", "Name", { req: true }), t("tag", "Small tag", { req: true, ...half }), m("src", "Photo or video", { accept: "any", ...half }), a("text", "Text", { req: true })], {
                collapse: true, min: 1, add: "Add a facility", at: (i) => `#facilities .si-stage@@${nth("#facilities .si-idx li", i)} button`, title: (i) => i.name || "Facility", blank: () => ({ name: "", tag: "", src: "", text: "" }),
            }),
            G("provided", "Available to participants", [t("title", "Heading", { req: true, at: `${FAC_INFO}:nth-child(1) .si-sub` }), S("items", "Points", { add: "Add a point", at: (i) => nth("#facilities .si-tiles li", i) })], { at: `${FAC_INFO}:nth-child(1)` }),
            G("phase1", "Phase 1 build-out", [t("title", "Heading", { req: true, at: `${FAC_INFO}:nth-child(2) .si-sub`, ...half }), t("note", "Date note", { placeholder: "Mid 2026 – Early 2027", at: `${FAC_INFO}:nth-child(2) .si-pill`, ...half }), S("items", "Steps", { add: "Add a step", at: (i) => nth("#facilities .si-road li", i) })], { at: `${FAC_INFO}:nth-child(2)` }),
            t("planTitle", "Site plan heading", { at: "#facilities .si-wrap > .si-sub" }),
            G("plan", "Site plan picture", [m("src", "Picture", { accept: "image", at: "#facilities .si-plan2 > figure" }), t("caption", "Caption", { at: "#facilities .si-plan2 > figure" })], { at: "#facilities .si-plan2 > figure" }),
            S("legend", "Site plan legend (numbered list)", { add: "Add an item", at: (i) => nth("#facilities .si-legend li", i) }),
            L("renders", "Architect pictures", [m("src", "Photo or video", { accept: "any", req: true }), t("caption", "Caption", { req: true })], {
                collapse: true, add: "Add a picture", at: (i) => nth("#facilities .si-rend figure", i), title: (i) => i.caption || baseName(i.src) || "Picture", blank: () => ({ src: "", caption: "" }),
            }),
        ],
    },
    airspace: {
        label: "Airspace & operations",
        hint: "Overview cards, the layered operating areas, flight corridors and the quick facts table.",
        fields: [
            L("overview", "Public airspace overview (cards)", [t("title", "Title", { req: true }), a("text", "Text", { req: true })], {
                collapse: true, min: 1, add: "Add a card", at: (i) => nth("#airspace .si-cards .si-card", i), title: (i) => i.title || "Card", blank: () => ({ title: "", text: "" }),
            }),
            L("areas", "Operating areas (the stacked plates)", [t("name", "Name", { req: true }), t("text", "Short text", { req: true })], {
                collapse: true, min: 1, add: "Add an area", at: (i) => `#airspace .si-lay@@${nth("#airspace .si-lay-list li", i)} button`, title: (i) => i.name || "Area", blank: () => ({ name: "", text: "" }),
            }),
            L("corridors", "Flight corridors", [m("src", "Photo or video", { accept: "any" }), t("title", "Title", { req: true }), a("text", "Text", { req: true })], {
                collapse: true, add: "Add a corridor", at: (i) => nth("#airspace .si-cols .si-corr", i), title: (i) => i.title || "Corridor", blank: () => ({ src: "", title: "", text: "" }),
            }),
            L("glance", "At a glance (table)", [t("k", "Label", { req: true, ...half }), t("v", "Value", { req: true, hint: "Write TBC if you do not know yet.", ...half })], {
                min: 1, add: "Add a row", at: (i) => nth("#airspace .si-glance-list > div", i), title: (i) => i.k || "Row", blank: () => ({ k: "", v: "" }),
            }),
        ],
    },
    weather: {
        label: "Weather information",
        hint: "Where the live forecast comes from, and the links to official weather sources.",
        fields: [
            t("label", "Name of the forecast place", { req: true, at: "#weather .si-wxcard" }),
            n("lat", "Latitude", { req: true, step: "any", min: -90, max: 90, at: "#weather .si-wxcard", hint: "Example: 6.4414", ...half }),
            n("lon", "Longitude", { req: true, step: "any", min: -180, max: 180, at: "#weather .si-wxcard", hint: "Example: 100.1986. Reload the preview to see a new forecast place.", ...half }),
            a("note", "Note under the forecast", { at: "#weather .si-note" }),
            L("links", "Official sources (links)", [t("title", "Title", { req: true, ...half }), t("href", "Link", { req: true, url: true, placeholder: "https://", ...half }), a("text", "Short text")], {
                collapse: true, add: "Add a link", at: (i) => `#weather .si-wxlinks a:nth-of-type(${i + 1})`, title: (i) => i.title || "Link", blank: () => ({ title: "", text: "", href: "" }),
            }),
        ],
    },
    guidelines: {
        label: "Guidelines & downloads",
        hint: "How to take part, groups of information and documents to download.",
        fields: [
            t("stepsTitle", "Steps heading", { at: "#guidelines .si-wrap > .si-sub:not(.si-sub--gap)" }),
            L("steps", "Steps", [t("title", "Title", { req: true }), a("text", "Text", { req: true })], {
                collapse: true, min: 1, add: "Add a step", at: (i) => nth("#guidelines .si-step", i), title: (i) => i.title || "Step", blank: () => ({ title: "", text: "" }),
            }),
            L("groups", "Information boxes", [t("title", "Box title", { req: true }), S("list", "Points", { min: 1, add: "Add a point" })], {
                collapse: true, add: "Add a box", at: (i) => nth("#guidelines .si-info .si-card", i), title: (g) => g.title || "Box", blank: () => ({ title: "", list: [""] }),
            }),
            t("downloadsTitle", "Downloads heading", { at: "#guidelines .si-sub--gap" }),
            L("downloads", "Downloads", [t("title", "Title", { req: true }), t("type", "File type", { placeholder: "PDF", ...half }), m("href", "File (leave empty to show “Coming soon”)", { accept: "document", optional: true, ...half })], {
                collapse: true, add: "Add a download", at: (i) => `#guidelines .si-files > *:nth-child(${i + 1})`, title: (i) => i.title || "Download", blank: () => ({ title: "", type: "PDF", href: "" }),
            }),
        ],
    },
};

/* ---------------- top banner, sections, bottom banner, search ---------------- */

const HERO_FIELDS = [
    t("eyebrow", "Small label above the headline", { at: ".si-eyebrow", hint: "Example: Site information", ...half }),
    t("note", "Small note in the “At a glance” bar", { at: ".si-glance-bar", ...half }),
    t("title", "Headline", { req: true, at: ".si-title", ...half }),
    t("titleEm", "Highlighted words (shown in yellow)", { at: ".si-title", ...half }),
    a("text", "Intro text", { req: true, rows: 3, at: ".si-hero-lede" }),
    { kind: "herobg", key: "background", label: "Background", at: ".si-hero" },
    L("stats", "“At a glance” numbers", [n("to", "Number", { req: true, step: "any", ...half }), n("dec", "Digits after the point (0, 1 or 2)", { min: 0, max: 3, ...half }), t("unit", "Unit", { placeholder: " ha", hint: "Keep a space before it, like “ ha”.", ...half }), t("label", "Label", { req: true, ...half }), t("text", "Small note under it")], {
        collapse: true, min: 1, add: "Add a number", at: (i) => nth(".si-glance-grid .si-gl", i), title: (i) => `${i.to ?? ""}${i.unit || ""} ${i.label || ""}`.trim() || "Number", blank: () => ({ to: 0, unit: "", label: "", text: "" }),
    }),
];

const sectionFields = (id) => [
    t("title", "Heading", { req: true, at: `#${id} .si-h`, ...half }),
    t("em", "Highlighted words (shown in yellow)", { at: `#${id} .si-h`, hint: "Example: & access.", ...half }),
    a("intro", "Short intro under the heading", { rows: 3, at: `#${id} .si-lede` }),
    t("label", "Name in the top menu", { req: true, at: `~.si-subnav a[href="#${id}"]`, ...half }),
    t("n", "Number label", { placeholder: "01", at: `#${id} .si-kicker`, ...half }),
    s("tone", "Background colour", TONES, { at: `#${id}`, hint: "Tip: alternate light and dark sections so they look good." }),
];

const PAGE_FIELDS = [
    t("applyLabel", "Apply button text", { req: true, at: ".si-hero-cta .si-btn:first-child", ...half }),
    t("applyHref", "Apply button goes to", { req: true, url: true, placeholder: "/#join", at: ".si-hero-cta .si-btn:first-child", hint: "Example: /#join", ...half }),
    t("homeHref", "“Back to home” button goes to", { url: true, at: "#cta .si-btn--ghost", hint: "Example: /" }),
];
const CLOSING_FIELDS = [t("heading", "Big heading", { req: true, at: "#cta .si-h", ...half }), t("em", "Highlighted words (shown in yellow)", { at: "#cta .si-h", ...half })];
const SEO_FIELDS = [
    t("title", "Page title", { req: true, max: 70, hint: "Shown in the browser tab and in Google." }),
    a("description", "Search description", { rows: 3, max: 160, hint: "One or two sentences about the page." }),
    m("image", "Share image", { optional: true, hint: "Shown when the link is shared on social media or chat." }),
];

/* ------------------------------ validation ------------------------------- */

function validate(f) {
    const e = {};
    const need = (k, v, msg) => { if (!String(v ?? "").trim()) e[k] = msg; };

    const walk = (specs, data, path) => specs.forEach((sp) => {
        const val = data?.[sp.key];
        const key = [...path, sp.key].join(".");
        if (sp.kind === "list") {
            const arr = val || [];
            if (sp.min && arr.length < sp.min) e[key] = `Add at least ${sp.min}.`;
            arr.forEach((item, i) => walk(sp.fields, item, [...path, sp.key, i]));
        } else if (sp.kind === "strings") {
            const arr = val || [];
            if (sp.min && arr.length < sp.min) e[key] = `Add at least ${sp.min}.`;
            arr.forEach((x, i) => need(`${key}.${i}`, x, "Write something or remove this line."));
        } else if (sp.kind === "group") {
            walk(sp.fields, val || {}, [...path, sp.key]);
        } else if (sp.kind !== "herobg") {
            if (sp.req) need(key, val, `${sp.label.replace(/ \(.*\)$/, "")} is required.`);
            if (sp.url && val && !isLink(val)) e[key] = "Use a full link (https://...), a path like /apply, or #section.";
            if (sp.max && String(val || "").length > sp.max) e[key] = `Keep it under ${sp.max} characters.`;
            if (sp.kind === "number" && val !== "" && val != null) {
                if (sp.min != null && val < sp.min) e[key] = `Use ${sp.min} or more.`;
                if (sp.max != null && val > sp.max) e[key] = `Use ${sp.max} or less.`;
            }
        }
    });

    walk(HERO_FIELDS, f.hero, ["hero"]);
    walk(PAGE_FIELDS, f.page, ["page"]);
    walk(CLOSING_FIELDS, f.closing, ["closing"]);
    walk(SEO_FIELDS, f.seo, ["seo"]);
    f.sections.forEach((sec, i) => {
        walk(sectionFields(sec.id), sec, ["sections", i]);
        if (MODULES[sec.id]) walk(MODULES[sec.id].fields, f[sec.id], [sec.id]);
    });
    return e;
}

/* ------------------------------ form pieces ------------------------------ */

function Toggle({ checked, onChange, label }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`sx-toggle ${checked ? "is-on" : ""}`} onClick={() => onChange(!checked)}>
            <span />
        </button>
    );
}

function ErrorText({ error }) {
    return error ? <p className="sx-error" role="alert"><Icon name="alert" size={13} /> {error}</p> : null;
}

/* up / down / duplicate / delete (each only when given) */
function Tools({ i, count, onMove, onDup, onDelete, label }) {
    return (
        <div className="sx-tools">
            <button type="button" className="sx-iconbtn" aria-label={`Move ${label} up`} title="Move up" disabled={i === 0} onClick={() => onMove(i - 1)}><Icon name="up" size={15} /></button>
            <button type="button" className="sx-iconbtn" aria-label={`Move ${label} down`} title="Move down" disabled={i === count - 1} onClick={() => onMove(i + 1)}><Icon name="down" size={15} /></button>
            {onDup && <button type="button" className="sx-iconbtn" aria-label={`Copy ${label}`} title="Make a copy" onClick={onDup}><Icon name="copy" size={15} /></button>}
            {onDelete && <button type="button" className="sx-iconbtn is-danger" aria-label={`Delete ${label}`} title="Delete" onClick={onDelete}><Icon name="trash" size={15} /></button>}
        </div>
    );
}

/* open the row that contains the first error after "Publish" is pressed */
function useRevealError(path, count, setOpen) {
    const { errors, jumpTick } = useEd();
    useEffect(() => {
        if (!jumpTick) return;
        const p = `${path.join(".")}.`;
        for (let i = 0; i < count; i += 1) {
            if (Object.keys(errors).some((k) => k.startsWith(`${p}${i}.`) || k === `${p}${i}`)) { setOpen(i); return; }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [jumpTick]);
}

/* Thumbnail for a path: real image or video when it loads, a drawn stand-in otherwise */
function Thumb({ file, className = "" }) {
    const { media } = useEd();
    const asset = media.find((x) => x.path === file);
    const url = asset?.url || (isPathLike(file) ? file : null);
    const type = asset?.type || kindOf(file);
    const [bad, setBad] = useState(false);
    useEffect(() => { setBad(false); }, [url]);
    if (!url || bad || type === "document") return <img className={className} src={placeholderOf(file, type)} alt="" />;
    if (type === "video") return <video className={className} src={url} muted playsInline preload="metadata" onError={() => setBad(true)} />;
    return <img className={className} src={url} alt="" onError={() => setBad(true)} />;
}

function MediaField({ spec, value, onChange, error, at }) {
    const { media, pickMedia, focusPreview } = useEd();
    const asset = media.find((x) => x.path === value);
    const commit = (v) => onChange(v === "" && spec.optional ? undefined : v);
    const go = () => focusPreview(at, spec.label);
    const noun = spec.accept === "video" ? "video" : spec.accept === "document" ? "file" : spec.accept === "any" ? "photo or video" : "photo";
    const type = value ? asset?.type || kindOf(value) : spec.accept;

    return (
        <div className={`sx-field ${error ? "has-error" : ""}`} onFocusCapture={go} onClick={go}>
            <div className="sx-field-top"><span className="sx-label">{spec.label}</span></div>
            <div className="sx-media">
                <span className="sx-media-thumb">{value ? <Thumb file={value} /> : <Icon name={spec.accept === "video" ? "video" : spec.accept === "document" ? "file" : "image"} size={22} />}</span>
                <div className="sx-media-text">
                    <strong>{value ? baseName(value) : `No ${noun} chosen`}</strong>
                    {value && !asset?.url && !isPathLike(value) && <small className="sx-media-warn"><Icon name="alert" size={12} /> Not in the Media Library. The page shows a placeholder.</small>}
                    {value && (asset?.url || isPathLike(value)) && <small>{type === "video" ? "Video" : type === "document" ? "Document" : "Photo"}{asset?.size ? ` · ${asset.size}` : ""}</small>}
                    <details className="sx-adv">
                        <summary>Type a file path instead</summary>
                        <input className="sx-input is-compact" value={value || ""} placeholder={spec.accept === "document" ? "/downloads/file.pdf" : spec.accept === "video" ? "/videos/clip.mp4" : "/images/about/photo.jpg"} aria-label={`${spec.label} path`} onChange={(e) => commit(e.target.value)} />
                    </details>
                </div>
                <div className="sx-media-actions">
                    <button type="button" className="sx-btn is-small" onClick={() => pickMedia({ accept: spec.accept, selected: value, onPick: commit })}>{value ? `Change ${noun}` : `Choose ${noun}`}</button>
                    {value && <button type="button" className="sx-btn is-small is-quiet" onClick={() => commit("")}>Remove</button>}
                </div>
            </div>
            {spec.hint && !error && <p className="sx-hint">{spec.hint}</p>}
            <ErrorText error={error} />
        </div>
    );
}

function Fld({ spec, value, onChange, error, at }) {
    const id = `sx-${useId()}`;
    const { focusPreview } = useEd();
    const k = spec.kind;
    if (k === "media") return <MediaField spec={spec} value={value} onChange={onChange} error={error} at={at} />;
    const go = () => focusPreview(at, spec.label);
    const len = String(value ?? "").length;
    let control;
    if (k === "area") {
        control = <textarea id={id} className="sx-input sx-textarea" rows={spec.rows || 3} value={value ?? ""} placeholder={spec.placeholder} onChange={(e) => onChange(e.target.value)} />;
    } else if (k === "select") {
        control = (
            <select id={id} className="sx-input sx-select" value={value ?? spec.options[0].value} onChange={(e) => onChange(e.target.value)}>
                {spec.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
        );
    } else if (k === "number") {
        control = <input id={id} type="number" className="sx-input" min={spec.min} max={spec.max} step={spec.step} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />;
    } else {
        control = <input id={id} type="text" className="sx-input" value={value ?? ""} placeholder={spec.placeholder} onChange={(e) => onChange(e.target.value)} />;
    }
    return (
        <div className={`sx-field ${error ? "has-error" : ""}`} onFocusCapture={go} onClick={go}>
            <div className="sx-field-top">
                <label htmlFor={id}>{spec.label}</label>
                {spec.max && <span className={`sx-count ${len > spec.max ? "is-over" : ""}`}>{len}/{spec.max}</span>}
            </div>
            {control}
            {spec.hint && !error && <p className="sx-hint">{spec.hint}</p>}
            <ErrorText error={error} />
        </div>
    );
}

/* list of plain strings (address lines, bullet points, tags...) */
function StringList({ spec, items, parent }) {
    const { mut, errors, focusPreview } = useEd();
    const scope = useContext(ScopeCtx);
    const key = spec.key;
    const op = (fn) => mut(parent, (p) => { p[key] = p[key] || []; fn(p[key]); });
    const base = [...parent, key].join(".");
    const spot = (i) => (typeof spec.at === "function" ? spec.at(i) : spec.at || scope);

    return (
        <div className="sx-list-wrap">
            <div className="sx-list-head"><span className="sx-label">{spec.label}</span><span className="sx-count">{items.length}</span></div>
            {items.length === 0 && <p className="sx-empty">Nothing here yet.</p>}
            <ul className="sx-list">
                {items.map((x, i) => (
                    <li key={i} className="sx-row is-flat" onFocusCapture={() => focusPreview(spot(i), `${spec.label} ${i + 1}`)} onClick={() => focusPreview(spot(i), `${spec.label} ${i + 1}`)}>
                        <span className="sx-no">{i + 1}</span>
                        <div className="sx-row-body">
                            <div className={`sx-field ${errors[`${base}.${i}`] ? "has-error" : ""}`}>
                                {spec.multiline
                                    ? <textarea className="sx-input sx-textarea" rows={3} value={x} aria-label={`${spec.label} ${i + 1}`} onChange={(e) => op((arr) => { arr[i] = e.target.value; })} />
                                    : <input className="sx-input" value={x} aria-label={`${spec.label} ${i + 1}`} onChange={(e) => op((arr) => { arr[i] = e.target.value; })} />}
                                <ErrorText error={errors[`${base}.${i}`]} />
                            </div>
                        </div>
                        <Tools i={i} count={items.length} label={x || "line"}
                            onMove={(to) => op((arr) => { const [v] = arr.splice(i, 1); arr.splice(to, 0, v); })}
                            onDelete={() => op((arr) => { arr.splice(i, 1); })} />
                    </li>
                ))}
            </ul>
            <ErrorText error={errors[base]} />
            {spec.hint && <p className="sx-hint">{spec.hint}</p>}
            <button type="button" className="sx-add" onClick={() => op((arr) => { arr.push(""); })}><Icon name="plus" size={15} /> {spec.add || "Add"}</button>
        </div>
    );
}

/* list of objects with their own fields */
function ListEditor({ spec, items, parent }) {
    const { mut, errors, ask, focusPreview } = useEd();
    const scope = useContext(ScopeCtx);
    const key = spec.key;
    const path = [...parent, key];
    const collapse = Boolean(spec.collapse);
    const [open, setOpen] = useState(-1);
    useRevealError(path, items.length, setOpen);
    const op = (fn) => mut(parent, (p) => { p[key] = p[key] || []; fn(p[key]); });
    const label = (it, i) => (spec.title ? spec.title(it, i) : `Item ${i + 1}`);
    const spot = (i) => (typeof spec.at === "function" ? spec.at(i) : spec.at || scope);

    const add = () => { op((arr) => { arr.push(spec.blank()); }); if (collapse) setOpen(items.length); focusPreview(spot(items.length), spec.label); };
    const move = (i, to) => { if (to < 0 || to >= items.length) return; op((arr) => { const [v] = arr.splice(i, 1); arr.splice(to, 0, v); }); if (open === i) setOpen(to); focusPreview(spot(to), label(items[i], i)); };
    const dup = (i) => { op((arr) => { arr.splice(i + 1, 0, JSON.parse(JSON.stringify(arr[i]))); }); if (collapse) setOpen(i + 1); focusPreview(spot(i + 1), spec.label); };
    const del = (i) => ask({
        title: `Delete “${label(items[i], i) || `item ${i + 1}`}”?`,
        text: "It disappears from the page when you publish. You can use “Discard” in the bottom bar before saving to bring it back.",
        confirm: "Delete", danger: true,
        onConfirm: () => { op((arr) => { arr.splice(i, 1); }); setOpen(-1); },
    });

    return (
        <div className="sx-list-wrap">
            <div className="sx-list-head"><span className="sx-label">{spec.label}</span><span className="sx-count">{items.length}</span></div>
            {items.length === 0 && <p className="sx-empty">Nothing here yet.</p>}
            <ul className="sx-list">
                {items.map((it, i) => {
                    const isOpen = !collapse || open === i;
                    const hasError = Object.keys(errors).some((k) => k.startsWith(`${path.join(".")}.${i}.`));
                    const tools = <Tools i={i} count={items.length} label={label(it, i)} onMove={(to) => move(i, to)} onDup={() => dup(i)} onDelete={() => del(i)} />;
                    const body = <ScopeCtx.Provider value={spot(i)}><Fields specs={spec.fields} data={it} path={[...path, i]} /></ScopeCtx.Provider>;
                    if (!collapse) {
                        return (
                            <li key={i} className="sx-row is-flat">
                                <span className="sx-no">{i + 1}</span>
                                <div className="sx-row-body">{body}</div>
                                {tools}
                            </li>
                        );
                    }
                    return (
                        <li key={i} className={`sx-row ${isOpen ? "is-open" : ""} ${hasError ? "has-error" : ""}`}>
                            <div className="sx-row-head">
                                <button type="button" className="sx-row-toggle" aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? -1 : i); focusPreview(spot(i), label(it, i)); }}>
                                    <span className="sx-no">{i + 1}</span>
                                    <strong>{label(it, i)}</strong>
                                    <Icon name={isOpen ? "up" : "down"} size={16} />
                                </button>
                                {tools}
                            </div>
                            {isOpen && <div className="sx-row-body">{body}</div>}
                        </li>
                    );
                })}
            </ul>
            <ErrorText error={errors[path.join(".")]} />
            <button type="button" className="sx-add" onClick={add}><Icon name="plus" size={15} /> {spec.add || "Add"}</button>
        </div>
    );
}

/* Hero background: video, photo or nothing, one clear choice */
function HeroBackground({ spec }) {
    const { form, mut } = useEd();
    const h = form.hero;
    const [mode, setMode] = useState(h.video ? "video" : h.image ? "image" : "none");
    const stash = useRef({ video: h.video || "", image: h.image || "" });
    useEffect(() => { if (h.video) setMode("video"); else if (h.image) setMode("image"); }, [h.video, h.image]);

    const choose = (next) => {
        if (mode === "video") stash.current.video = h.video || "";
        if (mode === "image") stash.current.image = h.image || "";
        setMode(next);
        mut(["hero"], (x) => { x.video = next === "video" ? stash.current.video : ""; x.image = next === "image" ? stash.current.image : ""; });
    };
    const choices = [
        { v: "video", t: "Video", d: "Plays silently in a loop" },
        { v: "image", t: "Photo", d: "One still picture" },
        { v: "none", t: "Plain dark", d: "No picture or video" },
    ];
    return (
        <div className="sx-bg">
            <span className="sx-label">{spec.label} of the top banner</span>
            <div className="sx-choices" role="radiogroup" aria-label="Background type">
                {choices.map((c) => (
                    <button key={c.v} type="button" role="radio" aria-checked={mode === c.v} className={`sx-choice ${mode === c.v ? "is-on" : ""}`} onClick={() => choose(c.v)}>
                        <strong>{c.t}</strong><small>{c.d}</small>
                    </button>
                ))}
            </div>
            {mode !== "none" && (
                <MediaField
                    spec={{ label: mode === "video" ? "Background video (.mp4 or .webm)" : "Background photo", accept: mode, optional: true, hint: mode === "video" ? "Short, silent clips under 15 MB load fastest." : "A wide photo, at least 1600 pixels across, looks best." }}
                    value={h[mode]} at={spec.at}
                    onChange={(v) => mut(["hero"], (x) => { x[mode] = v || ""; })}
                />
            )}
        </div>
    );
}

/* renders any list of field specs for the object at `path` */
function Fields({ specs, data, path }) {
    const { mut, errors } = useEd();
    const scope = useContext(ScopeCtx);
    const set = (k, v) => mut(path, (target) => { if (v === undefined) delete target[k]; else target[k] = v; });

    return (
        <div className="sx-fields">
            {specs.map((sp) => {
                const val = data?.[sp.key];
                if (sp.kind === "list") return <div className="sx-cell is-full" key={sp.key}><ListEditor spec={sp} items={val || []} parent={path} /></div>;
                if (sp.kind === "strings") return <div className="sx-cell is-full" key={sp.key}><StringList spec={sp} items={val || []} parent={path} /></div>;
                if (sp.kind === "herobg") return <div className="sx-cell is-full" key={sp.key}><HeroBackground spec={sp} /></div>;
                if (sp.kind === "group") {
                    return (
                        <div className="sx-cell is-full sx-group" key={sp.key}>
                            <span className="sx-label">{sp.label}</span>
                            <ScopeCtx.Provider value={sp.at || scope}><Fields specs={sp.fields} data={val || {}} path={[...path, sp.key]} /></ScopeCtx.Provider>
                        </div>
                    );
                }
                return (
                    <div className={`sx-cell is-${sp.w || "full"}`} key={sp.key}>
                        <Fld spec={sp} value={val} onChange={(v) => set(sp.key, v)} error={errors[[...path, sp.key].join(".")]} at={sp.at || scope} />
                    </div>
                );
            })}
        </div>
    );
}

/* ------------------------------ media picker ------------------------------ */

function MediaPicker({ state, media, onClose, onUpload }) {
    const [query, setQuery] = useState("");
    const fileRef = useRef(null);
    const accept = state.accept || "image";

    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const allowed = (type) => (accept === "any" ? type !== "document" : type === accept);
    const list = media.filter((x) => {
        if (!allowed(x.type)) return false;
        const q = query.trim().toLowerCase();
        return !q || x.path.toLowerCase().includes(q);
    });
    const word = accept === "video" ? "a video" : accept === "document" ? "a document" : accept === "any" ? "a photo or video" : "a photo";
    const fileAccept = accept === "video" ? "video/mp4,video/webm" : accept === "document" ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip" : accept === "any" ? "image/*,video/mp4,video/webm" : "image/*";

    return (
        <div className="sx-overlay is-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="sx-dialog is-picker" role="dialog" aria-modal="true" aria-labelledby="sx-picker-title">
                <header className="sx-dialog-head">
                    <div>
                        <h2 id="sx-picker-title">Media Library</h2>
                        <p>Click {word} to use it, or upload a new one.</p>
                    </div>
                    <button type="button" className="sx-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
                </header>
                <div className="sx-picker-tools">
                    <label className="sx-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name" aria-label="Search media" />
                    </label>
                    <button type="button" className="sx-btn is-small" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> Upload new</button>
                    <input ref={fileRef} type="file" hidden accept={fileAccept} onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
                </div>
                <div className="sx-media-grid">
                    {list.length === 0 && <p className="sx-empty">No files match. Try another search or upload a new file.</p>}
                    {list.map((x) => (
                        <button key={x.path} type="button" className={`sx-media-card ${state.selected === x.path ? "is-selected" : ""}`} onClick={() => { state.onPick(x.path); onClose(); }}>
                            <Thumb file={x.path} />
                            <span className="sx-media-card-text"><strong>{baseName(x.path)}</strong><small>{x.type === "video" ? "Video" : x.type === "document" ? "Document" : "Photo"}{x.size ? ` · ${x.size}` : ""}</small></span>
                            {x.type === "video" && <span className="sx-media-kind"><Icon name="video" size={13} /></span>}
                            {state.selected === x.path && <span className="sx-media-check"><Icon name="check" size={14} /></span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/* ====================================================================
   EDITORS: hero, sections, bottom banner, search
==================================================================== */

function CardHead({ no, title, text, aside }) {
    return (
        <header className="sx-card-head">
            <div>
                <span className="sx-card-no">{no}</span>
                <h2>{title}</h2>
                {text && <p>{text}</p>}
            </div>
            {aside}
        </header>
    );
}

function BlockHead({ title, text }) {
    return <div className="sx-block-head"><div><h3 className="sx-block-title">{title}</h3>{text && <p>{text}</p>}</div></div>;
}

function ShowMe({ at, label }) {
    const { focusPreview } = useEd();
    return <button type="button" className="sx-btn is-show" onClick={() => focusPreview(at, label)}><Icon name="pin" size={15} /> Show me on the page</button>;
}

function HeroEditor() {
    const { form, editRoot, ask } = useEd();
    const startOver = () => ask({
        title: "Start over with the original top banner?",
        text: "Your changes to the top banner are replaced with the original text and background. Other parts are not touched.",
        confirm: "Start over", danger: true,
        onConfirm: () => editRoot((f) => { f.hero = clone(normalize(defaults).hero); }),
    });
    return (
        <section className="sx-card">
            <CardHead no="Top of the page" title="Top banner (hero)" text="The first thing visitors see: the headline, the background video or photo, the buttons and the “at a glance” numbers."
                aside={<div className="sx-card-tools"><ShowMe at="~.si-hero" label="Top banner" /><button type="button" className="sx-btn is-small" onClick={startOver}><Icon name="refresh" size={14} /> Start over</button></div>} />
            <div className="sx-block"><Fields specs={HERO_FIELDS} data={form.hero} path={["hero"]} /></div>
        </section>
    );
}

function SectionEditor({ si }) {
    const { form, mut, editRoot, ask, select, focusPreview } = useEd();
    const sec = form.sections[si];
    const count = form.sections.length;
    const def = MODULES[sec.id];

    const move = (to) => { if (to < 0 || to >= count) return; editRoot((f) => { f.sections = moveIn(f.sections, si, to); }); select(to); };
    const startOver = () => ask({
        title: `Start over with the original “${plain(sec.title)}” section?`,
        text: "The heading, intro and all content of this section are replaced with the original text. Other sections are not touched.",
        confirm: "Start over", danger: true,
        onConfirm: () => editRoot((f) => {
            const orig = normalize(defaults);
            const o = orig.sections.find((x) => x.id === sec.id);
            if (o) f.sections[si] = o;
            if (def) f[sec.id] = orig[sec.id];
        }),
    });

    return (
        <section className="sx-card">
            <CardHead no={`Section ${si + 1} of ${count}`} title={plain(`${sec.title || ""} ${sec.em || ""}`).trim() || "Untitled section"}
                text="Change the heading first, then the content below. Click any box and the preview jumps to that spot."
                aside={(
                    <div className="sx-card-tools">
                        <ShowMe at={`~#${sec.id}`} label={plain(sec.title)} />
                        <label className="sx-visible">
                            <span>{sec.visible === false ? "Hidden from page" : "Shown on page"}</span>
                            <Toggle checked={sec.visible !== false} label={`Show ${plain(sec.title)} on the Site Information page`} onChange={(v) => mut(["sections", si], (x) => { if (v) delete x.visible; else x.visible = false; })} />
                        </label>
                        <Tools i={si} count={count} label="section" onMove={move} />
                        <button type="button" className="sx-btn is-small" onClick={startOver}><Icon name="refresh" size={14} /> Start over</button>
                    </div>
                )} />

            {sec.visible === false && <p className="sx-info"><Icon name="alert" size={15} /> This section is hidden. Visitors will not see it and it is removed from the top menu.</p>}

            <div className="sx-block">
                <BlockHead title="Heading and look" text="The title, intro and colour at the top of this section." />
                <Fields specs={sectionFields(sec.id)} data={sec} path={["sections", si]} />
            </div>

            {def ? (
                <div className="sx-block is-module">
                    <BlockHead title={def.label} text={def.hint} />
                    <Fields specs={def.fields} data={form[sec.id]} path={[sec.id]} />
                </div>
            ) : <p className="sx-info"><Icon name="alert" size={15} /> The public page has no content for “{sec.id}”, so this section is not shown.</p>}
            <button type="button" className="sx-btn is-outline" onClick={() => focusPreview(`~#${sec.id}`, plain(sec.title))} style={{ justifySelf: "start" }}><Icon name="pin" size={15} /> Show this section in the preview</button>
        </section>
    );
}

function PageEditor() {
    const { form } = useEd();
    return (
        <section className="sx-card">
            <CardHead no="Bottom of the page" title="Buttons & bottom banner" text="The apply button is used at the top, in the floating button and in the bottom banner." aside={<ShowMe at="~#cta" label="Bottom banner" />} />
            <div className="sx-block">
                <BlockHead title="Buttons" text="Where the visitor goes when they click." />
                <Fields specs={PAGE_FIELDS} data={form.page} path={["page"]} />
            </div>
            <div className="sx-block">
                <BlockHead title="Bottom banner heading" text="The big call-to-action at the very end of the page." />
                <Fields specs={CLOSING_FIELDS} data={form.closing} path={["closing"]} />
            </div>
        </section>
    );
}

function SeoEditor({ meta }) {
    const { form } = useEd();
    return (
        <section className="sx-card">
            <CardHead no="Behind the scenes" title="Search & sharing" text="How the page looks in Google and when someone shares the link. Visitors do not see this on the page itself." />
            <div className="sx-block">
                <Fields specs={SEO_FIELDS} data={form.seo} path={["seo"]} />
                <div className="sx-serp"><span>perlis-sandbox.my › site-information</span><strong>{form.seo.title || "Page title"}</strong><p>{form.seo.description || "Search description"}</p></div>
            </div>
            <div className="sx-block">
                <BlockHead title="Publishing" />
                <dl className="sx-facts">
                    <div><dt>Status</dt><dd>{meta.status === "published" ? "Published" : meta.status === "scheduled" ? "Scheduled" : "Draft"}</dd></div>
                    <div><dt>Published</dt><dd>{meta.publishedAt ? formatDate(meta.publishedAt) : "Not yet"}</dd></div>
                    <div><dt>Scheduled for</dt><dd>{meta.scheduledAt ? formatDate(meta.scheduledAt) : "None"}</dd></div>
                    <div><dt>Last edited</dt><dd>{meta.updatedAt ? `${formatDate(meta.updatedAt)} by ${meta.updatedBy}` : "Never"}</dd></div>
                </dl>
            </div>
        </section>
    );
}

/* ====================================================================
   HISTORY
==================================================================== */

const ACTION_PILL = { CREATE: "warn", UPDATE: "info", PUBLISH: "ok", UNPUBLISH: "off", DELETE: "danger", RESTORE: "ok" };
const ACTION_LABEL = { CREATE: "Created", UPDATE: "Updated", PUBLISH: "Published", UNPUBLISH: "Unpublished", DELETE: "Deleted", RESTORE: "Restored" };

function HistoryPanel({ history }) {
    const [open, setOpen] = useState(null);
    return (
        <section className="sx-card">
            <CardHead no="History" title="Who changed the Site Information page" text="Every update, publish and delete is recorded. Entries cannot be edited." />
            {history.length === 0 ? <p className="sx-empty">No history yet.</p> : (
                <ul className="sx-history">
                    {history.map((h) => {
                        const isOpen = open === h.id;
                        return (
                            <li key={h.id}>
                                <button type="button" className="sx-hist-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.id)} disabled={!h.changes?.length}>
                                    <span className="sx-avatar">{initialsOf(h.user)}</span>
                                    <span className="sx-hist-text"><strong>{h.user}</strong><small>{ACTION_LABEL[h.action] || h.action} <b>{h.label}</b></small></span>
                                    <span className={`sx-pill is-${ACTION_PILL[h.action] || "info"}`}>{ACTION_LABEL[h.action] || h.action}</span>
                                    <span className="sx-hist-time" title={formatDate(h.at)}>{timeAgo(h.at)}</span>
                                </button>
                                {isOpen && h.changes?.length > 0 && <div className="sx-diff">{h.changes.map((x, i) => <div key={i}><span>{x.field}</span><del>{x.from}</del><ins>{x.to}</ins></div>)}</div>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

/* ====================================================================
   LIVE PREVIEW: the real public page in a frame
   - sends the draft content to the frame (so unsaved edits show)
   - sends "scroll to and highlight this spot" when a box is clicked
==================================================================== */

function Preview({ content, request, liveUrl, status, onClose }) {
    const frameRef = useRef(null);
    const stageRef = useRef(null);
    const [view, setView] = useState("draft");
    const [device, setDevice] = useState("desktop");
    const [box, setBox] = useState({ w: 600, h: 700 });
    const [ready, setReady] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [slow, setSlow] = useState(false);
    const [key, setKey] = useState(0);
    const src = view === "draft" ? `${liveUrl}?sxpreview=1` : liveUrl;
    const post = (msg) => frameRef.current?.contentWindow?.postMessage({ sx: true, ...msg }, window.location.origin);

    useEffect(() => {
        setReady(false); setLoaded(false); setSlow(false);
        const id = setTimeout(() => setSlow(true), 5000);
        return () => clearTimeout(id);
    }, [src, key]);

    useEffect(() => {
        const on = (e) => {
            if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
            if (e.data?.sx && e.data.type === "ready") { setReady(true); setSlow(false); }
        };
        window.addEventListener("message", on);
        return () => window.removeEventListener("message", on);
    }, []);

    /* draft content */
    useEffect(() => {
        if (!ready || view !== "draft") return undefined;
        const id = setTimeout(() => post({ type: "content", content }), 120);
        return () => clearTimeout(id);
    }, [ready, view, content]);

    /* scroll + highlight */
    useEffect(() => {
        if (!ready || !request || view !== "draft") return undefined;
        const id = setTimeout(() => post({ type: "focus", ...request }), 200);
        return () => clearTimeout(id);
    }, [request, ready, view]);

    useEffect(() => {
        const el = stageRef.current;
        if (!el || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver(([e]) => setBox({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const W = device === "mobile" ? 390 : Math.max(1280, box.w);
    const scale = Math.min(1, box.w / W) || 1;
    const showLoad = !loaded && !ready;
    const notConnected = view === "draft" && loaded && !ready && slow;

    return (
        <aside className="sx-preview" aria-label="Live preview">
            <header className="sx-preview-head">
                <div className="sx-seg" role="tablist" aria-label="Preview type">
                    <button type="button" role="tab" aria-selected={view === "draft"} className={view === "draft" ? "is-on" : ""} onClick={() => setView("draft")}>With my changes</button>
                    <button type="button" role="tab" aria-selected={view === "live"} className={view === "live" ? "is-on" : ""} onClick={() => setView("live")}>Published site</button>
                </div>
                <div className="sx-preview-tools">
                    <div className="sx-seg is-small" role="group" aria-label="Device">
                        <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>Computer</button>
                        <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}>Phone</button>
                    </div>
                    <button type="button" className="sx-iconbtn" aria-label="Reload preview" title="Reload preview" onClick={() => setKey((k) => k + 1)}><Icon name="refresh" size={16} /></button>
                    <a className="sx-iconbtn" href={liveUrl} target="_blank" rel="noreferrer" aria-label="Open the published page in a new tab" title="Open the published page in a new tab"><Icon name="external" size={16} /></a>
                    <button type="button" className="sx-iconbtn" aria-label="Hide preview" title="Hide preview" onClick={onClose}><Icon name="close" size={16} /></button>
                </div>
            </header>
            <p className="sx-preview-note">
                {view === "draft" ? "This is your real website. Your edits show up here straight away, and clicking a box on the left jumps to that spot."
                    : status === "published" ? "The page exactly as visitors see it now. It updates after you publish." : "The page visitors see now. It will not show your changes until you publish."}
            </p>
            <div className="sx-pv-stage" ref={stageRef}>
                <div className="sx-pv-slot" style={{ width: W * scale }}>
                    <iframe key={`${src}-${key}`} ref={frameRef} className="sx-pv-frame" src={src} title="Site Information page preview" onLoad={() => setLoaded(true)} style={{ width: W, height: box.h / scale, transform: `scale(${scale})` }} />
                </div>
                {notConnected && (
                    <div className="sx-pv-warn" role="alert">
                        <strong>The page loaded, but it is not connected to the editor.</strong>
                        <span>Add <code>useSiteInfoSync();</code> at the top of SiteInfo.jsx and import it from siteInfoData.js. Until then you see the published page and edits will not show here.</span>
                    </div>
                )}
                {showLoad && (
                    <div className="sx-pv-loading" role="status">
                        <span className="sx-spin" />
                        <p>{slow ? "The preview is taking long. Check that the page address is right, then press reload." : "Loading your website..."}</p>
                        {slow && <button type="button" className="sx-btn is-yellow is-small" onClick={() => setKey((k) => k + 1)}>Reload preview</button>}
                    </div>
                )}
            </div>
        </aside>
    );
}

/* ====================================================================
   PAGE
==================================================================== */

export default function AdminPSBSiteInformation() {
    const { props } = usePage();
    const live = Boolean(props.siteInfo?.content);
    const liveUrl = props.siteInfo?.liveUrl || DEFAULT_LIVE_URL;

    const seed = useRef(
        live
            ? { content: normalize(props.siteInfo.content), meta: props.siteInfo.meta, history: props.siteInfo.history || [] }
            : { content: normalize(defaults), meta: sampleMeta, history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [form, setForm] = useState(() => clone(seed.content));
    const [meta, setMeta] = useState(seed.meta);
    const [localHistory, setLocalHistory] = useState(seed.history);
    const [localMedia, setLocalMedia] = useState([]);

    const media = useMemo(() => buildMedia(live ? props.siteInfo.catalog?.media || [] : [], localMedia, form), [live, props.siteInfo?.catalog, localMedia, form]);
    const history = live ? props.siteInfo.history || [] : localHistory;

    /* what the preview frame receives: the form, with files uploaded this session swapped for browser links */
    const previewContent = useMemo(() => {
        const urlOf = {};
        media.forEach((x) => { if (x.url && x.url.startsWith("blob:")) urlOf[x.path] = x.url; });
        return forPreview(form, urlOf);
    }, [form, media]);

    const [tab, setTab] = useState("content");
    const [active, setActive] = useState(() => {
        const i = form.sections.findIndex((x) => x.id === props.section);
        return i >= 0 ? i : "hero";
    });
    const [showPreview, setShowPreview] = useState(true);
    const [showTips, setShowTips] = useState(true);
    const [request, setRequest] = useState(null);
    const [submitted, setSubmitted] = useState(false);
    const [jumpTick, setJumpTick] = useState(0);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [picker, setPicker] = useState(null);
    const [menu, setMenu] = useState(false);
    const [toast, setToast] = useState(null);
    const [scheduleAt, setScheduleAt] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const busyRef = useRef(false);
    const menuRef = useRef(null);

    useEffect(() => { if (live) setMeta(props.siteInfo.meta); }, [live, props.siteInfo?.meta]);

    const dirty = useMemo(() => !sameJson(form, saved), [form, saved]);
    const allErrors = useMemo(() => validate(form), [form]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const totalErrors = Object.keys(allErrors).length;
    const errorsIn = (...prefixes) => Object.keys(errors).filter((k) => prefixes.some((p) => k === p || k.startsWith(`${p}.`))).length;

    const secData = (f, i) => ({ sec: f.sections[i], mod: f[f.sections[i]?.id] });
    const changedLabels = useMemo(() => {
        const out = [];
        if (!sameJson(form.hero, saved.hero)) out.push("Top banner");
        if (!sameJson(form.sections.map((x) => x.id), saved.sections.map((x) => x.id))) out.push("Section order");
        form.sections.forEach((sec, i) => { if (saved.sections[i] && saved.sections[i].id === sec.id && !sameJson(secData(form, i), secData(saved, i))) out.push(plain(sec.title) || `Section ${i + 1}`); });
        if (!sameJson([form.page, form.closing], [saved.page, saved.closing])) out.push("Buttons & bottom banner");
        if (!sameJson(form.seo, saved.seo)) out.push("Search & sharing");
        return out;
    }, [form, saved]);
    const unpublished = dirty || meta.hasUnpublishedChanges;
    const current = typeof active === "number" && !form.sections[active] ? "hero" : active;

    useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(null), 5000); return () => clearTimeout(id); }, [toast]);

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
            if (target.startsWith(`${BASE}/site-information`)) return undefined;
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and discard them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    /* ---- editing helpers shared through context ---- */
    const mut = (path, fn) => setForm((f) => { const copy = clone(f); const target = pathGet(copy, path); if (target !== undefined) fn(target, copy); return copy; });
    const editRoot = (fn) => setForm((f) => { const copy = clone(f); fn(copy); return copy; });
    const ask = (info) => setDialog({ type: "confirm", ...info });
    const pickMedia = (opts) => setPicker(opts);
    const finishBusy = () => { setBusy(false); busyRef.current = false; };
    const focusPreview = useCallback((at, label) => { if (at) setRequest({ ...parseAt(at), label, id: Date.now() }); }, []);

    /* picking a part on the left scrolls the preview to the start of that part */
    useEffect(() => {
        const sel = current === "hero" ? "#top" : typeof current === "number" ? `#${form.sections[current]?.id}` : current === "closing" ? "#cta" : null;
        if (sel) setRequest({ target: sel, top: true, id: Date.now() });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current]);

    const addHistory = (action, label, changes = []) => setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);
    const diffs = () => changedLabels.map((l) => ({ field: l, from: "Previous version", to: "Updated" }));

    const jumpToFirstError = () => {
        const first = Object.keys(allErrors)[0];
        if (!first) return;
        const [head, idx] = first.split(".");
        let target = head;
        if (head === "sections") target = Number(idx);
        else if (MODULES[head]) { const at = form.sections.findIndex((x) => x.id === head); target = at >= 0 ? at : "hero"; }
        else if (["page", "closing"].includes(head)) target = "closing";
        setTab("content");
        setActive(target);
        setJumpTick((x) => x + 1);
        setTimeout(() => document.querySelector(".sx-editor .sx-field.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
    };

    /* ---- actions ---- */
    const saveDraft = () => {
        if (!dirty || busy) return;
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(form));
            setMeta((x) => ({ ...x, hasUnpublishedChanges: x.status === "published" ? true : x.hasUnpublishedChanges, updatedBy: "You", updatedAt: new Date().toISOString() }));
            if (!live) addHistory("UPDATE", changedLabels.join(", ") || "Site Information", diffs());
            setToast({ tone: "ok", text: totalErrors ? `Draft saved. ${totalErrors} box${totalErrors === 1 ? "" : "es"} still need attention before you can publish.` : "Draft saved. Visitors still see the published version." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: prune(form) }, { preserveScroll: true, preserveState: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server did not accept some values. Check the red boxes." }); } });
        else setTimeout(done, 350);
    };

    const startAction = (type) => {
        setMenu(false);
        if (type !== "unpublish") {
            setSubmitted(true);
            if (totalErrors) { setToast({ tone: "error", text: `Fix ${totalErrors} red box${totalErrors === 1 ? "" : "es"} before publishing.` }); jumpToFirstError(); return; }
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
            setMeta((x) => ({ ...x, status: type === "unpublish" ? "draft" : type === "schedule" ? "scheduled" : "published", publishedAt: type === "publish" ? now : x.publishedAt, scheduledAt: type === "schedule" ? at : null, hasUnpublishedChanges: false, updatedBy: "You", updatedAt: now }));
            if (!live) addHistory(type === "unpublish" ? "UNPUBLISH" : "PUBLISH", "Site Information", type === "unpublish" ? [] : diffs());
            setDialog(null); setSubmitted(false); setReloadKey((k) => k + 1);
            setToast({ tone: "ok", text: type === "publish" ? "Published. Visitors now see these changes." : type === "schedule" ? `Scheduled for ${formatDate(at)}.` : "Unpublished. The Site Information page is no longer public." });
            finishBusy();
        };
        const fail = () => { finishBusy(); setDialog(null); setToast({ tone: "error", text: "Something went wrong. Nothing was changed." }); };

        if (live) {
            const target = type === "publish" ? ENDPOINTS.publish : type === "schedule" ? ENDPOINTS.schedule : ENDPOINTS.unpublish;
            router.post(target, type === "unpublish" ? {} : { content: prune(form), at }, { preserveScroll: true, preserveState: true, onSuccess: done, onError: fail });
        } else setTimeout(done, 400);
    };

    const confirmGeneric = () => {
        dialog.onConfirm();
        setToast({ tone: "ok", text: "Done. It leaves the page when you publish." });
        setDialog(null);
    };

    const uploadMedia = (file) => {
        const type = file.type.startsWith("video") ? "video" : file.type.startsWith("image") ? "image" : "document";
        const local = { path: `${UPLOAD_DIR[type]}${file.name}`, type, size: sizeLabel(file.size), url: type === "document" ? null : URL.createObjectURL(file) };
        if (live) {
            router.post(ENDPOINTS.upload, { file }, { forceFormData: true, preserveScroll: true, preserveState: true, onSuccess: () => { setLocalMedia((l) => [local, ...l]); setToast({ tone: "ok", text: `${file.name} uploaded.` }); }, onError: () => setToast({ tone: "error", text: "The upload failed. Try a smaller file." }) });
        } else {
            setLocalMedia((l) => [local, ...l]);
            setToast({ tone: "ok", text: `${file.name} added (sample data, not stored).` });
        }
    };

    /* Ctrl / Cmd + S saves the draft */
    useEffect(() => {
        const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { form, mut, editRoot, errors, media, ask, pickMedia, jumpTick, select: setActive, focusPreview };
    const statusTone = meta.status === "published" ? "ok" : meta.status === "scheduled" ? "warn" : "off";
    const statusText = meta.status === "published" ? "Published" : meta.status === "scheduled" ? `Scheduled · ${formatDate(meta.scheduledAt)}` : "Draft";

    return (
        <Ctx.Provider value={ctx}>
            <ScopeCtx.Provider value="">
                <div className="sx">
                    <div className="sx-heading">
                        <div>
                            <h1>Site Information</h1>
                            <p>Change the words, photos and videos of the Site Information page. Pick a part on the left, change it, and watch your real website update on the right.</p>
                            <div className="sx-status">
                                <span className={`sx-pill is-${statusTone}`}>{statusText}</span>
                                {unpublished && meta.status !== "draft" && <span className="sx-pill is-warn">{dirty ? "Unsaved changes" : "Changes not published yet"}</span>}
                                {meta.updatedAt && <small>Last edited {timeAgo(meta.updatedAt)} by {meta.updatedBy}</small>}
                            </div>
                        </div>
                        <div className="sx-actions">
                            <button type="button" className={`sx-btn is-outline ${showPreview ? "is-on" : ""}`} onClick={() => setShowPreview((v) => !v)} aria-pressed={showPreview}><Icon name="panel" size={16} /> {showPreview ? "Hide preview" : "Show preview"}</button>
                            <button type="button" className="sx-btn is-outline" onClick={saveDraft} disabled={!dirty || busy}><Icon name="save" size={16} /> {busy && !dialog ? "Saving..." : "Save draft"}</button>
                            <button type="button" className="sx-btn is-yellow" onClick={() => startAction("publish")} disabled={busy || (!unpublished && meta.status === "published")}><Icon name="upload" size={16} /> Publish</button>
                            <div className="sx-more" ref={menuRef}>
                                <button type="button" className="sx-iconbtn is-round" aria-label="More publishing options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="more" size={18} /></button>
                                {menu && (
                                    <div className="sx-menu" role="menu">
                                        <button type="button" role="menuitem" onClick={() => startAction("schedule")}><Icon name="clock" size={16} /> Publish at a later time</button>
                                        <button type="button" role="menuitem" disabled={meta.status === "draft"} onClick={() => startAction("unpublish")}><Icon name="unlink" size={16} /> Take page offline</button>
                                        <a role="menuitem" href={liveUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} /> Open published page</a>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {!live && <p className="sx-note"><Icon name="alert" size={16} /><span>Sample data from siteInfoData.js. Every control works, but nothing is stored until your controller sends the <b>siteInfo</b> prop.</span></p>}

                    <div className="sx-tabs" role="tablist" aria-label="Site Information editor">
                        {[["content", "Edit page"], ["history", "History"]].map(([key, label]) => (
                            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                                {label}
                                {key === "content" && totalErrors > 0 && submitted && <span className="sx-badge-error">{totalErrors}</span>}
                                {key === "history" && <span className="sx-badge">{history.length}</span>}
                            </button>
                        ))}
                    </div>

                    {tab === "content" && (
                        <div className={`sx-split ${showPreview ? "has-preview" : ""}`}>
                            <nav className="sx-rail" aria-label="Parts of the page">
                                <p className="sx-rail-title">What do you want to change?</p>
                                <RailItem on={current === "hero"} onClick={() => setActive("hero")} no="↑" title="Top banner" sub={form.hero.video ? "Background video" : form.hero.image ? "Background photo" : "Plain dark background"} errs={errorsIn("hero")} edited={!sameJson(form.hero, saved.hero)} />
                                <p className="sx-rail-label">Sections <b>{form.sections.length}</b></p>
                                {form.sections.map((sec, i) => (
                                    <RailItem key={sec.id} on={current === i} onClick={() => setActive(i)} no={sec.n || i + 1} title={plain(sec.title) || "Untitled"} sub={sec.visible === false ? "Hidden from page" : MODULES[sec.id]?.label || sec.id} off={sec.visible === false} errs={errorsIn(`sections.${i}`, sec.id)} edited={!saved.sections[i] || saved.sections[i].id !== sec.id || !sameJson(secData(form, i), secData(saved, i))} />
                                ))}
                                <p className="sx-rail-label">End of the page</p>
                                <RailItem on={current === "closing"} onClick={() => setActive("closing")} no="↓" title="Buttons & bottom banner" sub="Apply button, closing message" errs={errorsIn("page", "closing")} edited={!sameJson([form.page, form.closing], [saved.page, saved.closing])} />
                                <RailItem on={current === "seo"} onClick={() => setActive("seo")} no="G" title="Search & sharing" sub="Google title and description" errs={errorsIn("seo")} edited={!sameJson(form.seo, saved.seo)} />
                            </nav>

                            <div className="sx-editor">
                                {showTips && (
                                    <div className="sx-tips">
                                        <h2>New here? It takes 3 easy steps</h2>
                                        <ol>
                                            <li>Pick a part from the list on the left.</li>
                                            <li>Click any box. The website on the right jumps to that spot and lights it up in yellow.</li>
                                            <li>Press <b>Save draft</b>, then <b>Publish</b> when you are happy.</li>
                                        </ol>
                                        <button type="button" aria-label="Hide tips" onClick={() => setShowTips(false)}><Icon name="close" size={14} /></button>
                                    </div>
                                )}
                                {current === "hero" && <HeroEditor />}
                                {current === "closing" && <PageEditor />}
                                {current === "seo" && <SeoEditor meta={meta} />}
                                {typeof current === "number" && <SectionEditor key={form.sections[current]?.id} si={current} />}
                            </div>

                            {showPreview && <Preview key={reloadKey} content={previewContent} request={request} liveUrl={liveUrl} status={meta.status} onClose={() => setShowPreview(false)} />}
                        </div>
                    )}
                    {tab === "history" && <HistoryPanel history={history} />}

                    {dirty && (
                        <div className="sx-savebar" role="region" aria-label="Unsaved changes">
                            <span className="sx-savebar-text"><i /> {changedLabels.length} part{changedLabels.length === 1 ? "" : "s"} changed, not saved</span>
                            <div>
                                <button type="button" className="sx-btn is-ghost" onClick={() => { setForm(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Changes discarded." }); }} disabled={busy}>Discard</button>
                                <button type="button" className="sx-btn is-yellow" onClick={saveDraft} disabled={busy}>{busy ? "Saving..." : "Save draft"}</button>
                            </div>
                        </div>
                    )}

                    {dialog?.type === "confirm" && (
                        <div className="sx-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                            <div className="sx-dialog is-small" role="alertdialog" aria-modal="true" aria-labelledby="sx-del-title">
                                <span className={`sx-dialog-icon ${dialog.danger ? "is-danger" : ""}`}><Icon name={dialog.confirm === "Delete" ? "trash" : "refresh"} size={22} /></span>
                                <h2 id="sx-del-title">{dialog.title}</h2>
                                <p>{dialog.text}</p>
                                <div className="sx-dialog-actions">
                                    <button type="button" className="sx-btn is-outline" onClick={() => setDialog(null)} autoFocus>No, keep it</button>
                                    <button type="button" className={`sx-btn ${dialog.danger ? "is-danger" : "is-yellow"}`} onClick={confirmGeneric}>{dialog.confirm || "Yes"}</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {["publish", "schedule", "unpublish"].includes(dialog?.type) && (
                        <div className="sx-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                            <div className="sx-dialog is-small" role="alertdialog" aria-modal="true" aria-labelledby="sx-act-title">
                                <span className={`sx-dialog-icon ${dialog.type === "unpublish" ? "is-danger" : ""}`}><Icon name={dialog.type === "schedule" ? "clock" : dialog.type === "unpublish" ? "unlink" : "upload"} size={22} /></span>
                                <h2 id="sx-act-title">{dialog.type === "publish" ? "Publish the Site Information page?" : dialog.type === "schedule" ? "Publish at a later time" : "Take the Site Information page offline?"}</h2>
                                {dialog.type === "unpublish" ? <p>Visitors will no longer see the Site Information page until you publish it again. Nothing is deleted.</p> : (
                                    <>
                                        <p>{dialog.type === "publish" ? "Visitors will see your changes straight away." : "Your changes go live automatically at the time you choose."}</p>
                                        {changedLabels.length > 0
                                            ? <ul className="sx-dialog-list">{changedLabels.map((l) => <li key={l}><Icon name="check" size={14} /> {l}</li>)}</ul>
                                            : <p className="sx-hint">No new edits. This publishes the last saved draft.</p>}
                                    </>
                                )}
                                {dialog.type === "schedule" && (
                                    <label className="sx-field">
                                        <span className="sx-field-top"><span className="sx-label">Publish on</span></span>
                                        <input type="datetime-local" className="sx-input" value={scheduleAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * MIN).toISOString().slice(0, 16)} onChange={(e) => setScheduleAt(e.target.value)} />
                                    </label>
                                )}
                                <div className="sx-dialog-actions">
                                    <button type="button" className="sx-btn is-outline" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                                    <button type="button" className={`sx-btn ${dialog.type === "unpublish" ? "is-danger" : "is-yellow"}`} onClick={confirmAction} disabled={busy}>
                                        {busy ? "Working..." : dialog.type === "publish" ? "Publish now" : dialog.type === "schedule" ? "Schedule" : "Take offline"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {picker && <MediaPicker state={picker} media={media} onClose={() => setPicker(null)} onUpload={uploadMedia} />}

                    {toast && (
                        <div className={`sx-toast is-${toast.tone}`} role="status">
                            <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                            <span>{toast.text}</span>
                            <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                        </div>
                    )}
                </div>
            </ScopeCtx.Provider>
        </Ctx.Provider>
    );
}

function RailItem({ on, onClick, no, title, sub, off, errs, edited }) {
    return (
        <button type="button" className={`sx-rail-item ${on ? "is-active" : ""} ${off ? "is-off" : ""}`} aria-current={on ? "true" : undefined} onClick={onClick}>
            <span className="sx-rail-no">{no}</span>
            <span className="sx-rail-text"><strong>{title}</strong><small>{sub}</small></span>
            {errs > 0 ? <span className="sx-badge-error" title={`${errs} to fix`}>{errs}</span> : edited ? <span className="sx-dot" title="Changed" /> : null}
        </button>
    );
}

/* Wrap the page with your PSB shell here if your app does not already do it:
   import NavigationBar from "../../Components/Admin-Components/PSB/NavigationBar";
   AdminPSBSiteInformation.layout = (page) => <NavigationBar>{page}</NavigationBar>;      */
