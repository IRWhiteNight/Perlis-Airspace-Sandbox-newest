import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import "../../../css/admin-PSB-css/admin-about.css";
import defaults from "../../data/PSB-data/aboutData";

/* ====================================================================
   PSB ADMIN → ABOUT THE SANDBOX EDITOR            /admin/psb/about

   Edits exactly what the public About page draws (aboutData.js):
     Hero      headline, intro, buttons, caption and the BACKGROUND photo or video
     Sections  any number, each with settings and two block columns
     Blocks    the 15 types About.jsx can draw (nothing the admin adds can go missing)
               PHOTOS image · full · gallery · marquee · collage
               CARDS  grid · hscroll · tabs · people · logos
               FACTS  stats · defs · pairs · tags
               BUTTON cta

   LIVE PREVIEW: the real public About page is shown in a frame. The editor sends it the
   unsaved draft through postMessage (About.jsx listens when the URL has ?psb-preview=1)
   and tells it where to scroll whenever the admin clicks into a field.

   SAMPLE MODE works with aboutData.js (changes stay on screen). Return an Inertia prop named
   `about` to switch to LIVE mode:

   Inertia::render('admin-PSB/AdminPSBAbout', [
       'about' => [
           'content' => [...],   // { hero, sections, seo }   same shape as aboutData.js
           'meta'    => [...],   // status, publishedAt, scheduledAt, hasUnpublishedChanges, updatedBy, updatedAt
           'catalog' => ['media' => [['name' => 'x.jpg', 'type' => 'image', 'url' => '/storage/x.jpg', 'size' => '1 MB']]],
           'history' => [...],   // audit_logs rows
           'liveUrl' => '/about',
       ],
   ]);
==================================================================== */

const BASE = "/admin/psb"; // keep in sync with psbRoutes.js
const ENDPOINTS = {
    save: `${BASE}/about`, // PUT   { content }
    publish: `${BASE}/about/publish`, // POST  { content }
    schedule: `${BASE}/about/schedule`, // POST  { content, at }
    unpublish: `${BASE}/about/unpublish`, // POST
    upload: `${BASE}/media-library/upload`, // POST  multipart { file }
};
const DEFAULT_LIVE_URL = "/about";
const MAX_UPLOAD_MB = 60;
const GUIDE_KEY = "psb-about-guide";

/* files that already exist in resources/js/images/about (real thumbnails in the picker) */
const DISK = import.meta.glob("../../images/about/**/*.{jpg,jpeg,png,webp,avif,svg,mp4,webm}", { eager: true, query: "?url", import: "default" });
const isVideo = (f) => /\.(mp4|webm)$/i.test(f || "");
const DISK_MEDIA = Object.entries(DISK)
    .map(([p, url]) => ({ name: p.split("/images/about/")[1], url, type: isVideo(p) ? "video" : "image" }))
    .filter((m) => m.name);

const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();

const sampleMeta = { status: "published", publishedAt: minsAgo(60 * 26), scheduledAt: null, hasUnpublishedChanges: false, updatedBy: "Aisyah Rahman", updatedAt: minsAgo(60 * 26) };
const sampleHistory = [
    { id: 3, user: "Aisyah Rahman", action: "PUBLISH", label: "About the Sandbox", at: minsAgo(60 * 26), changes: [{ field: "Development roadmap", from: "Previous version", to: "Updated" }] },
    { id: 2, user: "Aisyah Rahman", action: "UPDATE", label: "Development roadmap", at: minsAgo(60 * 27), changes: [] },
    { id: 1, user: "Hafiz Roslan", action: "CREATE", label: "Strategic partners", at: minsAgo(60 * 24 * 6), changes: [] },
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

/* "Why *Perlis.*" → words between stars are highlighted (same rule as the public page) */
function accent(text = "") {
    let on = false;
    return text.split(" ").map((raw, i) => {
        if (raw.startsWith("*")) on = true;
        const w = raw.replace(/\*/g, "");
        const node = on ? <em key={i}>{w} </em> : <span key={i}>{w} </span>;
        if (raw.endsWith("*")) on = false;
        return node;
    });
}

/* Drop empty strings, empty lists and empty objects before saving or previewing.
   (Tuples such as defs/pairs rows are arrays of strings and keep their empty slots.) */
const KEEP_EMPTY = new Set(["head"]);
function prune(v) {
    if (Array.isArray(v)) return v.map(prune);
    if (v && typeof v === "object") {
        const out = {};
        Object.entries(v).forEach(([k, x]) => {
            const p = prune(x);
            if (p === "" || p === undefined || p === null) return;
            if (Array.isArray(p) && !p.length && !KEEP_EMPTY.has(k)) return;
            if (p && typeof p === "object" && !Array.isArray(p) && !Object.keys(p).length) return;
            out[k] = p;
        });
        return out;
    }
    return v;
}

/* make sure every key the editor touches exists */
function normalize(c) {
    const h = c.hero || {};
    return {
        hero: {
            title: "", lead: "", file: "", ...h,
            cta: { label: "", ...(h.cta || {}) },
            apply: { label: "", href: "", ...(h.apply || {}) },
            caption: { place: "", note: "", ...(h.caption || {}) },
        },
        seo: { title: "", description: "", file: "", ...(c.seo || {}) },
        sections: clone(c.sections || []).map((s) => ({ aside: [], blocks: [], ...s })),
    };
}

/* every file name used anywhere in the content */
function referenced(node, out = new Set()) {
    if (Array.isArray(node)) node.forEach((x) => referenced(x, out));
    else if (node && typeof node === "object") {
        Object.entries(node).forEach(([k, v]) => {
            if ((k === "file" || k === "poster") && typeof v === "string" && v) out.add(v);
            else referenced(v, out);
        });
    }
    return out;
}

function buildMedia(remote, local, form) {
    const map = new Map();
    const put = (m) => { const prev = map.get(m.name); map.set(m.name, { ...prev, ...m, url: m.url || prev?.url || null }); };
    [...referenced(form)].forEach((name) => put({ name, type: isVideo(name) ? "video" : "image", url: null }));
    DISK_MEDIA.forEach(put);
    remote.forEach((r) => put({ ...r, type: r.type || (isVideo(r.name) ? "video" : "image") }));
    local.forEach(put);
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* drawn stand-in for a file that has no URL yet */
function placeholderOf(name) {
    const label = String(name || "media").replace(/[<>&"]/g, "");
    const mark = isVideo(name) ? '<path d="M138 70l50 30-50 30z" fill="#fff"/>' : '<circle cx="160" cy="84" r="9" fill="#fff"/><path d="M130 54l60 60M190 54l-60 60" stroke="#fff" stroke-width="4" stroke-linecap="round"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><rect width="320" height="200" fill="#1c1c1c"/><path d="M-10 170L120 110 330 70V110L130 150 -10 200Z" fill="#facc15" fill-opacity=".9"/>${mark}<text x="14" y="186" fill="#fff" font-family="Arial,sans-serif" font-size="13" font-weight="700">${label}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* ------------------------------ shared state ------------------------------ */

const Ctx = createContext(null);
const useEd = () => useContext(Ctx);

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
        external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
        unlink: (<><path d="M9 15 15 9" /><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.7 11.7M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.3 12.3" /><path d="M3 3l18 18" /></>),
        refresh: (<><path d="M21 12a9 9 0 1 1-3-6.7" /><polyline points="21 3 21 9 15 9" /></>),
        panel: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M14 4v16" /></>),
        copy: (<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>),
        eye: (<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
        eyeoff: (<><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.4 7.6A16.6 16.6 0 0 0 2 12s3.5 6 10 6c1.4 0 2.7-.3 3.8-.8" /><path d="M9.9 10a3 3 0 0 0 4.1 4.1" /></>),
        swap: <path d="M4 8h14m-4-4 4 4-4 4M20 16H6m4-4-4 4 4 4" />,
        undo: (<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>),
        redo: (<><path d="m15 14 5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></>),
        help: (<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17v.1" /></>),
        spark: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
    };
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[name]}
        </svg>
    );
}

/* ====================================================================
   SCHEMA: how every block is edited
   Field kinds: text · area · number · select · check · media · tone · strings · list · group
==================================================================== */

const t = (key, label, o = {}) => ({ kind: "text", key, label, ...o });
const a = (key, label, o = {}) => ({ kind: "area", key, label, rows: 2, ...o });
const n = (key, label, o = {}) => ({ kind: "number", key, label, ...o });
const s = (key, label, options, o = {}) => ({ kind: "select", key, label, options, ...o });
const m = (key, label, o = {}) => ({ kind: "media", key, label, accept: "image", ...o });
const c = (key, label, o = {}) => ({ kind: "check", key, label, ...o });
const S = (key, label, o = {}) => ({ kind: "strings", key, label, ...o });
const L = (key, label, fields, o = {}) => ({ kind: "list", key, label, fields, ...o });
const G = (key, label, fields, o = {}) => ({ kind: "group", key, label, fields, ...o });
const half = { w: "half" };

const TONES = [
    { value: "dark", label: "Black" },
    { value: "graphite", label: "Soft black" },
    { value: "yellow", label: "Yellow" },
    { value: "white", label: "White" },
];
const ALIGNS = [
    { value: "split", label: "Title on the left, intro on the right" },
    { value: "center", label: "Everything centred" },
];
const RATIOS = [
    { value: "16 / 9", label: "Wide (16:9)" },
    { value: "4 / 3", label: "Standard (4:3)" },
    { value: "1 / 1", label: "Square" },
    { value: "21 / 9", label: "Panorama" },
];
const countOf = (b) => (b.items || b.groups || []).length;
const plural = (k, word) => `${k} ${word}${k === 1 ? "" : "s"}`;
const photoItem = [m("file", "Photo", { req: true }), t("alt", "What does the photo show? (optional)", { hint: "Helps people who cannot see the photo." })];
const photoBlank = () => ({ file: "", alt: "" });

/* exactly the 15 block types that About.jsx draws; `blank` is what a new block starts with */
const BLOCK_TYPES = {
    /* ---- PHOTOS ---- */
    image: {
        label: "Photo", group: "Photos", hint: "One photo.",
        blank: () => ({ type: "image", file: "", alt: "" }),
        sum: (b) => b.alt || b.file,
        fields: photoItem,
    },
    full: {
        label: "Big photo", group: "Photos", hint: "A very wide photo with a caption on top.",
        blank: () => ({ type: "full", file: "", alt: "", kicker: "Perlis", caption: "Write a short caption here." }),
        sum: (b) => b.caption || b.alt || b.file,
        fields: [m("file", "Photo", { req: true }), t("alt", "What does the photo show? (optional)"), t("kicker", "Small tag on the caption", half), t("caption", "Caption on the photo", half)],
    },
    gallery: {
        label: "Photo row", group: "Photos", hint: "Several photos side by side.",
        blank: () => ({ type: "gallery", items: [photoBlank(), photoBlank()] }),
        sum: (b) => plural(countOf(b), "photo"),
        fields: [L("items", "Photos", photoItem, { min: 1, add: "Add photo", title: (i) => i.alt || i.file || "Photo", blank: photoBlank })],
    },
    marquee: {
        label: "Moving photo strip", group: "Photos", hint: "Photos that slowly slide sideways.",
        blank: () => ({ type: "marquee", speed: 50, ratio: "16 / 10", reverse: false, items: [photoBlank(), photoBlank(), photoBlank()] }),
        sum: (b) => plural(countOf(b), "photo"),
        fields: [
            n("speed", "Seconds for one loop (bigger is slower)", { ...half, min: 10, max: 200 }),
            s("ratio", "Photo shape", [{ value: "16 / 10", label: "Wide" }, ...RATIOS], half),
            c("reverse", "Slide the other way"),
            L("items", "Photos", photoItem, { min: 1, add: "Add photo", title: (i) => i.alt || i.file || "Photo", blank: photoBlank }),
        ],
    },
    collage: {
        label: "Collage", group: "Photos", hint: "Photos and big numbers mixed together.",
        blank: () => ({ type: "collage", items: [{ kind: "stat", n: 10, unit: "", label: "Label", span: 3 }, { kind: "img", file: "", alt: "", ratio: "4 / 3", span: 3 }] }),
        sum: (b) => plural(countOf(b), "tile"),
        fields: [L("items", "Tiles", [
            s("kind", "Tile type", [{ value: "img", label: "Photo" }, { value: "stat", label: "Big number" }], half),
            n("span", "Width (1 to 12 parts)", { ...half, min: 1, max: 12 }),
            t("label", "Label", { when: (i) => i.kind === "stat", req: true, ...half }),
            n("n", "Number", { when: (i) => i.kind === "stat", req: true, step: "any", ...half }),
            t("unit", "Unit (ha, %, +)", { when: (i) => i.kind === "stat", ...half }),
            m("file", "Photo", { when: (i) => i.kind !== "stat", req: true }),
            t("alt", "What does the photo show? (optional)", { when: (i) => i.kind !== "stat" }),
            t("ratio", "Photo shape", { when: (i) => i.kind !== "stat", placeholder: "4 / 3", ...half }),
            t("off", "Move up or down", { placeholder: "0px", hint: "Use -24px to lift a tile, 24px to drop it.", ...half }),
        ], { collapse: true, min: 1, add: "Add tile", title: (i) => (i.kind === "stat" ? `${i.n ?? ""} ${i.unit || ""} ${i.label || ""}`.trim() || "Number tile" : i.alt || i.file || "Photo tile"), blank: () => ({ kind: "img", file: "", alt: "", ratio: "4 / 3", span: 3 }) })],
    },

    /* ---- CARDS ---- */
    grid: {
        label: "Cards", group: "Cards and tabs", hint: "Cards in rows, with an optional photo and tag.",
        blank: () => ({ type: "grid", cols: 3, items: [{ title: "Card title", text: "Write a short description." }, { title: "Card title", text: "Write a short description." }, { title: "Card title", text: "Write a short description." }] }),
        sum: (b) => plural(countOf(b), "card"),
        fields: [
            s("cols", "Cards in each row", [1, 2, 3, 4].map((v) => ({ value: v, label: String(v) })), { ...half, number: true }),
            L("items", "Cards", [t("title", "Title", { req: true }), t("tag", "Small tag (optional)", half), m("file", "Photo (optional)", { optional: true, ...half }), a("text", "Text", { req: true })], { collapse: true, min: 1, add: "Add card", title: (i) => i.title || "Card", blank: () => ({ title: "Card title", text: "Write a short description." }) }),
        ],
    },
    hscroll: {
        label: "Sliding cards", group: "Cards and tabs", hint: "Tall photo cards visitors can drag sideways.",
        blank: () => ({ type: "hscroll", items: [{ title: "Card title", tag: "", text: "Write a short description.", file: "" }] }),
        sum: (b) => plural(countOf(b), "card"),
        fields: [L("items", "Cards", [t("title", "Title", { req: true }), t("tag", "Small tag (optional)"), a("text", "Text", { req: true }), m("file", "Photo", { req: true })], { collapse: true, min: 1, add: "Add card", title: (i) => i.title || "Card", blank: () => ({ title: "Card title", tag: "", text: "Write a short description.", file: "" }) })],
    },
    tabs: {
        label: "Tabs", group: "Cards and tabs", hint: "A menu of tabs. Each tab has a photo, text and lists.",
        blank: () => ({ type: "tabs", items: [{ tab: "First tab", title: "First tab", text: "Write a short description." }, { tab: "Second tab", title: "Second tab", text: "Write a short description." }] }),
        sum: (b) => plural(countOf(b), "tab"),
        fields: [L("items", "Tabs", [
            t("tab", "Tab name", { req: true, ...half }),
            t("group", "Menu group (optional)", { hint: "Tabs with the same group sit under one small heading.", ...half }),
            t("meta", "Small note under the tab name", { placeholder: "Mid 2026 – Early 2027", ...half }),
            m("file", "Photo (optional)", { optional: true, ...half }),
            t("title", "Heading inside the tab"),
            a("text", "Text inside the tab", { rows: 3 }),
            L("groups", "Lists of details", [t("title", "List title", { req: true }), S("items", "Points", { min: 1, add: "Add point" })], { collapse: true, add: "Add list", title: (g) => g.title || "List", blank: () => ({ title: "", items: [""] }) }),
            S("outcomes", "Expected outcomes", { add: "Add outcome" }),
        ], { collapse: true, min: 1, add: "Add tab", title: (i) => i.tab || "Tab", blank: () => ({ tab: "New tab", title: "New tab", text: "" }) })],
    },
    people: {
        label: "People", group: "Cards and tabs", hint: "Photo cards with a name and role. Also good for awards.",
        blank: () => ({ type: "people", title: "", ratio: "4 / 5", items: [{ name: "Name", role: "Role, organisation", file: "" }] }),
        sum: (b) => plural(countOf(b), "person"),
        fields: [
            t("title", "Title (optional)", half),
            s("ratio", "Photo shape", [{ value: "4 / 5", label: "Portrait" }, { value: "4 / 3", label: "Landscape" }, { value: "1 / 1", label: "Square" }], half),
            L("items", "People", [t("name", "Name", { req: true, ...half }), t("role", "Role or organisation", half), m("file", "Photo", { optional: true })], { collapse: true, min: 1, add: "Add person", title: (i) => i.name || "Person", blank: () => ({ name: "Name", role: "Role, organisation", file: "" }) }),
        ],
    },
    logos: {
        label: "Logos", group: "Cards and tabs", hint: "Partner logos in groups.",
        blank: () => ({ type: "logos", groups: [{ title: "Supported by", items: ["Partner name"] }] }),
        sum: (b) => plural((b.groups || []).length, "group"),
        fields: [L("groups", "Groups", [t("title", "Group title", { req: true }), S("items", "Partner names", { min: 1, add: "Add partner", hint: "Put each logo in images/about/logos/ and name it after the partner, for example mrnti.png. Without a logo file the name is shown." })], { collapse: true, min: 1, add: "Add group", title: (g) => g.title || "Group", blank: () => ({ title: "", items: [""] }) })],
    },

    /* ---- FACTS ---- */
    stats: {
        label: "Big numbers", group: "Facts and words", hint: "Numbers that count up when seen.",
        blank: () => ({ type: "stats", items: [{ label: "Label", n: 10, unit: "" }] }),
        sum: (b) => plural(countOf(b), "number"),
        fields: [L("items", "Numbers", [t("label", "Label", { req: true }), n("n", "Number", { req: true, step: "any", ...half }), t("unit", "Unit (ha, %, +)", half)], { min: 1, add: "Add number", title: (i) => i.label || "Number", blank: () => ({ label: "Label", n: 10, unit: "" }) })],
    },
    defs: {
        label: "Short notes", group: "Facts and words", hint: "A short label with a line of text.",
        blank: () => ({ type: "defs", title: "", items: [["Label", "Write a short line here."]] }),
        sum: (b) => b.title || plural(countOf(b), "note"),
        fields: [t("title", "Title (optional)"), L("items", "Notes", [t(0, "Label", { hint: "Can be left empty." }), a(1, "Text", { req: true })], { collapse: true, min: 1, add: "Add note", title: (i) => i[0] || i[1] || "Note", blank: () => ["Label", "Write a short line here."] })],
    },
    pairs: {
        label: "Problem and answer", group: "Facts and words", hint: "Rows that pair a problem with the answer.",
        blank: () => ({ type: "pairs", head: ["The gap", "What the sandbox provides"], items: [["Problem", "Explain the problem.", "Answer", "Explain the answer."]] }),
        sum: (b) => plural(countOf(b), "row"),
        fields: [
            G("head", "Column headings", [t(0, "Left column", half), t(1, "Right column", half)]),
            L("items", "Rows", [t(0, "Left title", { req: true, ...half }), t(2, "Right title", { req: true, ...half }), a(1, "Left text", half), a(3, "Right text", half)], { collapse: true, min: 1, add: "Add row", title: (i) => i[0] || "Row", blank: () => ["Problem", "Explain the problem.", "Answer", "Explain the answer."] }),
        ],
    },
    tags: {
        label: "Tag list", group: "Facts and words", hint: "Short phrases shown as small pills.",
        blank: () => ({ type: "tags", title: "", items: ["First tag"] }),
        sum: (b) => b.title || plural(countOf(b), "tag"),
        fields: [t("title", "Title (optional)"), S("items", "Tags", { min: 1, add: "Add tag" })],
    },

    /* ---- BUTTON ---- */
    cta: {
        label: "Big button banner", group: "Button", hint: "A large banner with one button.",
        blank: () => ({ type: "cta", text: "Write your message here.", label: "Button text", href: "/apply", word: "" }),
        sum: (b) => b.text,
        fields: [a("text", "Message", { req: true, rows: 3 }), t("label", "Button text", { req: true, ...half }), t("href", "Where the button goes", { req: true, url: true, placeholder: "/apply", ...half }), t("word", "Big faint word behind the banner (optional)")],
    },
};
const BLOCK_GROUPS = ["Photos", "Cards and tabs", "Facts and words", "Button"];

const sectionFields = () => [
    t("title", "Section title", { req: true, accent: true }),
    a("lead", "Short intro under the title (optional)", { rows: 3 }),
    { kind: "tone", key: "tone", label: "Background colour" },
    s("align", "Where the title sits", ALIGNS),
];
const sectionAdvanced = (groups) => [
    t("eyebrow", "Small label above the title", half),
    t("nav", "Name in the top menu", { hint: "Leave empty to keep this section out of the menu.", ...half }),
    t("group", "Menu group", { suggest: groups, hint: "Sections in the same group share one menu button.", ...half }),
    t("id", "Link name", { req: true, hint: "Lowercase letters, numbers and dashes, for example roadmap.", ...half }),
];
const HERO_FIELDS = [
    t("title", "Big headline", { req: true, accent: true }),
    a("lead", "Intro text under the headline", { req: true, rows: 3 }),
    G("cta", "Scroll-down button", [t("label", "Button text", { req: true })]),
    G("apply", "Apply button", [t("label", "Button text", { req: true, ...half }), t("href", "Where it goes", { req: true, url: true, ...half })]),
    G("caption", "Small caption on the photo", [t("place", "Place", half), t("note", "Note", half)]),
];
const SEO_FIELDS = [
    t("title", "Page title", { req: true, max: 70, hint: "Shown in the browser tab and in Google." }),
    a("description", "Description for Google", { rows: 3, max: 160 }),
    m("file", "Picture shown when the link is shared", { optional: true }),
];

/* ------------------------------ validation ------------------------------- */

function validate(f) {
    const e = {};
    const need = (k, v, msg) => { if (!String(v ?? "").trim()) e[k] = msg; };

    const walk = (specs, data, path) => specs.forEach((sp) => {
        if (sp.when && !sp.when(data)) return;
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
        } else {
            if (sp.req) need(key, val, sp.kind === "media" ? "Please choose a file." : "Please fill this in.");
            if (sp.url && val && !isLink(val)) e[key] = "Use a full link (https://...), a path like /apply, or #section.";
            if (sp.max && String(val || "").length > sp.max) e[key] = `Keep it under ${sp.max} characters.`;
        }
    });

    walk(HERO_FIELDS, f.hero, ["hero"]);
    walk(SEO_FIELDS, f.seo, ["seo"]);

    const seen = {};
    f.sections.forEach((sec) => { seen[sec.id] = (seen[sec.id] || 0) + 1; });
    f.sections.forEach((sec, i) => {
        const base = ["sections", i];
        walk([...sectionFields(), ...sectionAdvanced([])], sec, base);
        if (sec.id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(sec.id)) e[`sections.${i}.id`] = "Use lowercase letters, numbers and dashes only.";
        else if (sec.id && seen[sec.id] > 1) e[`sections.${i}.id`] = "Another section already uses this link name.";
        ["aside", "blocks"].forEach((col) => (sec[col] || []).forEach((b, bi) => {
            const def = BLOCK_TYPES[b.type];
            if (def) walk(def.fields, b, [...base, col, bi]);
        }));
    });
    return e;
}

/* ------------------------------ form pieces ------------------------------ */

function Toggle({ checked, onChange, label }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`ae-toggle ${checked ? "is-on" : ""}`} onClick={() => onChange(!checked)}>
            <span />
        </button>
    );
}

function ErrorText({ error }) {
    return error ? <p className="ae-error" role="alert"><Icon name="alert" size={13} /> {error}</p> : null;
}

/* up / down / duplicate / delete */
function Tools({ i, count, onMove, onDup, onDelete, label, extra }) {
    return (
        <div className="ae-tools">
            {extra}
            <button type="button" className="ae-iconbtn" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => onMove(i - 1)}><Icon name="up" size={15} /></button>
            <button type="button" className="ae-iconbtn" aria-label="Move down" title="Move down" disabled={i === count - 1} onClick={() => onMove(i + 1)}><Icon name="down" size={15} /></button>
            {onDup && <button type="button" className="ae-iconbtn" aria-label={`Copy ${label}`} title="Make a copy" onClick={onDup}><Icon name="copy" size={15} /></button>}
            <button type="button" className="ae-iconbtn is-danger" aria-label={`Delete ${label}`} title="Delete" onClick={onDelete}><Icon name="trash" size={15} /></button>
        </div>
    );
}

/* open the row that contains the first error after "Publish" is pressed */
function useReveal(path, count, setOpen) {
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

/* Thumbnail for a file name: real image or video when the file is known, a drawn stand-in otherwise */
function Thumb({ file, className = "" }) {
    const { media } = useEd();
    const asset = media.find((x) => x.name === file);
    if (asset?.url && !isVideo(file)) return <img className={className} src={asset.url} alt="" />;
    if (asset?.url) return <video className={className} src={asset.url} muted playsInline preload="metadata" />;
    return <img className={className} src={placeholderOf(file)} alt="" />;
}

function MediaField({ spec, value, onChange, error }) {
    const { media, pickMedia } = useEd();
    const asset = media.find((x) => x.name === value);
    const commit = (v) => onChange(v === "" && spec.optional ? undefined : v);

    return (
        <div className={`ae-field ${error ? "has-error" : ""}`}>
            <div className="ae-field-top"><span className="ae-label">{spec.label}</span></div>
            <div className="ae-media">
                <span className="ae-media-thumb">{value ? <Thumb file={value} /> : <Icon name={spec.accept === "video" ? "video" : "image"} size={22} />}</span>
                <div className="ae-media-text">
                    {value ? <strong title={value}>{value}</strong> : <strong>No file chosen</strong>}
                    {value && !asset?.url && <small className="ae-media-warn"><Icon name="alert" size={12} /> This file is not uploaded yet, so the page shows a placeholder.</small>}
                    {value && asset?.url && <small>{isVideo(value) ? "Video" : "Photo"}{asset.size ? ` · ${asset.size}` : ""}</small>}
                </div>
                <div className="ae-media-actions">
                    <button type="button" className="ae-btn is-small" onClick={() => pickMedia({ accept: spec.accept, selected: value, onPick: commit })}>{value ? "Change" : "Choose"}</button>
                    {value && <button type="button" className="ae-btn is-small is-quiet" onClick={() => commit("")}>Remove</button>}
                </div>
            </div>
            {spec.hint && !error && <p className="ae-hint">{spec.hint}</p>}
            <ErrorText error={error} />
        </div>
    );
}

function Fld({ spec, value, onChange, error }) {
    const id = `ae-${useId()}`;
    const ref = useRef(null);
    const k = spec.kind;
    if (k === "media") return <MediaField spec={spec} value={value} onChange={onChange} error={error} />;
    if (k === "check") {
        return (
            <label className="ae-check">
                <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
                <span>{spec.label}</span>
            </label>
        );
    }
    if (k === "tone") {
        const cur = value || "dark";
        return (
            <div className="ae-field">
                <span className="ae-label">{spec.label}</span>
                <div className="ae-tones" role="radiogroup" aria-label={spec.label}>
                    {TONES.map((o) => (
                        <button key={o.value} type="button" role="radio" aria-checked={cur === o.value} className={`ae-tone is-${o.value} ${cur === o.value ? "is-on" : ""}`} onClick={() => onChange(o.value)}><i />{o.label}</button>
                    ))}
                </div>
            </div>
        );
    }
    const len = String(value ?? "").length;
    const wrapSelection = () => {
        const el = ref.current;
        if (!el) return;
        const v = String(value || "");
        const from = el.selectionStart;
        const to = el.selectionEnd;
        if (from == null || from === to) { el.focus(); return; }
        const sel = v.slice(from, to);
        const inner = sel.trim();
        if (!inner) return;
        const at = from + sel.indexOf(inner);
        onChange(`${v.slice(0, at)}*${inner}*${v.slice(at + inner.length)}`);
    };
    let control;
    if (k === "area") {
        control = <textarea id={id} className="ae-input ae-textarea" rows={spec.rows || 3} value={value ?? ""} placeholder={spec.placeholder} onChange={(e) => onChange(e.target.value)} />;
    } else if (k === "select") {
        const shown = value ?? spec.options[0].value;
        control = (
            <select id={id} className="ae-input ae-select" value={shown} onChange={(e) => onChange(spec.number ? Number(e.target.value) : e.target.value)}>
                {spec.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
        );
    } else if (k === "number") {
        control = <input id={id} type="number" className="ae-input" min={spec.min} max={spec.max} step={spec.step} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />;
    } else {
        control = (
            <>
                <input id={id} ref={ref} type="text" className="ae-input" list={spec.suggest ? `${id}-l` : undefined} value={value ?? ""} placeholder={spec.placeholder} onChange={(e) => onChange(e.target.value)} />
                {spec.suggest && <datalist id={`${id}-l`}>{spec.suggest.map((x) => <option key={x} value={x} />)}</datalist>}
            </>
        );
    }
    return (
        <div className={`ae-field ${error ? "has-error" : ""}`}>
            <div className="ae-field-top">
                <label htmlFor={id}>{spec.label}</label>
                {spec.max && <span className={`ae-count ${len > spec.max ? "is-over" : ""}`}>{len}/{spec.max}</span>}
            </div>
            {control}
            {spec.accent && (
                <div className="ae-accent-bar">
                    <button type="button" className="ae-btn is-small" onClick={wrapSelection} title="Select some words in the box first"><Icon name="spark" size={14} /> Highlight selected words</button>
                    {String(value || "").includes("*") && <button type="button" className="ae-btn is-small is-quiet" onClick={() => onChange(plain(value))}>Clear highlights</button>}
                    <p className="ae-accent-prev">{value ? accent(value) : "Select some words, then press the button to make them stand out."}</p>
                </div>
            )}
            {spec.hint && !error && <p className="ae-hint">{spec.hint}</p>}
            <ErrorText error={error} />
        </div>
    );
}

/* list of plain strings (paragraphs, bullet points, tags...) */
function StringList({ spec, items, parent }) {
    const { mut, errors } = useEd();
    const key = spec.key;
    const op = (fn) => mut(parent, (p) => { p[key] = p[key] || []; fn(p[key]); });
    const base = [...parent, key].join(".");

    return (
        <div className="ae-list-wrap">
            <div className="ae-list-head"><span className="ae-label">{spec.label}</span><span className="ae-count">{items.length}</span></div>
            {items.length === 0 && <p className="ae-empty">Nothing here yet. Press the button below to add one.</p>}
            <ul className="ae-list">
                {items.map((x, i) => (
                    <li key={i} className="ae-row is-flat">
                        <span className="ae-no">{i + 1}</span>
                        <div className="ae-row-body">
                            <div className={`ae-field ${errors[`${base}.${i}`] ? "has-error" : ""}`}>
                                {spec.multiline
                                    ? <textarea className="ae-input ae-textarea" rows={3} value={x} aria-label={`${spec.label} ${i + 1}`} onChange={(e) => op((arr) => { arr[i] = e.target.value; })} />
                                    : <input className="ae-input" value={x} aria-label={`${spec.label} ${i + 1}`} onChange={(e) => op((arr) => { arr[i] = e.target.value; })} />}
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
            {spec.hint && <p className="ae-hint">{spec.hint}</p>}
            <button type="button" className="ae-add" onClick={() => op((arr) => { arr.push(""); })}><Icon name="plus" size={15} /> {spec.add || "Add"}</button>
        </div>
    );
}

/* list of objects (or tuples) with their own fields */
function ListEditor({ spec, items, parent }) {
    const { mut, errors, askDelete } = useEd();
    const key = spec.key;
    const path = [...parent, key];
    const collapse = Boolean(spec.collapse);
    const [open, setOpen] = useState(-1);
    useReveal(path, items.length, setOpen);
    const op = (fn) => mut(parent, (p) => { p[key] = p[key] || []; fn(p[key]); });
    const label = (it, i) => (spec.title ? spec.title(it, i) : `Item ${i + 1}`);

    const add = () => { op((arr) => { arr.push(spec.blank()); }); if (collapse) setOpen(items.length); };
    const move = (i, to) => { if (to < 0 || to >= items.length) return; op((arr) => { const [v] = arr.splice(i, 1); arr.splice(to, 0, v); }); if (open === i) setOpen(to); };
    const dup = (i) => { op((arr) => { arr.splice(i + 1, 0, JSON.parse(JSON.stringify(arr[i]))); }); if (collapse) setOpen(i + 1); };
    const del = (i) => askDelete({ what: label(items[i], i) || `item ${i + 1}`, extra: "", onConfirm: () => { op((arr) => { arr.splice(i, 1); }); setOpen(-1); } });

    return (
        <div className="ae-list-wrap">
            <div className="ae-list-head"><span className="ae-label">{spec.label}</span><span className="ae-count">{items.length}</span></div>
            {items.length === 0 && <p className="ae-empty">Nothing here yet. Press the button below to add one.</p>}
            <ul className="ae-list">
                {items.map((it, i) => {
                    const isOpen = !collapse || open === i;
                    const hasError = Object.keys(errors).some((k) => k.startsWith(`${path.join(".")}.${i}.`));
                    const tools = <Tools i={i} count={items.length} label={label(it, i)} onMove={(to) => move(i, to)} onDup={() => dup(i)} onDelete={() => del(i)} />;
                    if (!collapse) {
                        return (
                            <li key={i} className="ae-row is-flat">
                                <span className="ae-no">{i + 1}</span>
                                <div className="ae-row-body"><Fields specs={spec.fields} data={it} path={[...path, i]} /></div>
                                {tools}
                            </li>
                        );
                    }
                    return (
                        <li key={i} className={`ae-row ${isOpen ? "is-open" : ""} ${hasError ? "has-error" : ""}`}>
                            <div className="ae-row-head">
                                <button type="button" className="ae-row-toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? -1 : i)}>
                                    <span className="ae-no">{i + 1}</span>
                                    <strong>{label(it, i)}</strong>
                                    <Icon name={isOpen ? "up" : "down"} size={16} />
                                </button>
                                {tools}
                            </div>
                            {isOpen && <div className="ae-row-body"><Fields specs={spec.fields} data={it} path={[...path, i]} /></div>}
                        </li>
                    );
                })}
            </ul>
            <ErrorText error={errors[path.join(".")]} />
            <button type="button" className="ae-add" onClick={add}><Icon name="plus" size={15} /> {spec.add || "Add"}</button>
        </div>
    );
}

/* renders any list of field specs for the object at `path` */
function Fields({ specs, data, path }) {
    const { mut, errors } = useEd();
    const set = (k, v) => mut(path, (target) => { if (v === undefined) delete target[k]; else target[k] = v; });

    return (
        <div className="ae-fields">
            {specs.filter((sp) => !sp.when || sp.when(data)).map((sp) => {
                const val = data?.[sp.key];
                if (sp.kind === "list") return <div className="ae-cell is-full" key={sp.key}><ListEditor spec={sp} items={val || []} parent={path} /></div>;
                if (sp.kind === "strings") return <div className="ae-cell is-full" key={sp.key}><StringList spec={sp} items={val || []} parent={path} /></div>;
                if (sp.kind === "group") {
                    return (
                        <div className="ae-cell is-full ae-group" key={sp.key}>
                            <span className="ae-label">{sp.label}</span>
                            <Fields specs={sp.fields} data={val || {}} path={[...path, sp.key]} />
                        </div>
                    );
                }
                const full = sp.kind === "tone" || sp.kind === "area" || sp.kind === "check" ? "full" : sp.w || "full";
                return (
                    <div className={`ae-cell is-${full}`} key={sp.key}>
                        <Fld spec={sp} value={val} onChange={(v) => set(sp.key, v)} error={errors[[...path, sp.key].join(".")]} />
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

    const list = media.filter((x) => {
        if (accept !== "any" && x.type !== accept) return false;
        const q = query.trim().toLowerCase();
        return !q || x.name.toLowerCase().includes(q);
    });

    return (
        <div className="ae-overlay is-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="ae-dialog is-picker" role="dialog" aria-modal="true" aria-labelledby="ae-picker-title">
                <header className="ae-dialog-head">
                    <div>
                        <h2 id="ae-picker-title">Choose a file</h2>
                        <p>Pick {accept === "video" ? "a video" : accept === "any" ? "a photo or video" : "a photo"} below, or upload a new one from your computer.</p>
                    </div>
                    <button type="button" className="ae-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
                </header>
                <div className="ae-picker-tools">
                    <label className="ae-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name" aria-label="Search files" />
                    </label>
                    <button type="button" className="ae-btn is-small is-dark" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> Upload new</button>
                    <input ref={fileRef} type="file" hidden accept={accept === "video" ? "video/mp4,video/webm" : accept === "any" ? "image/*,video/mp4,video/webm" : "image/*"} onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f, (name) => { state.onPick(name); onClose(); }); e.target.value = ""; }} />
                </div>
                <div className="ae-media-grid">
                    {list.length === 0 && <p className="ae-empty">No files match. Try another search or upload a new file.</p>}
                    {list.map((x) => (
                        <button key={x.name} type="button" className={`ae-media-card ${state.selected === x.name ? "is-selected" : ""}`} onClick={() => { state.onPick(x.name); onClose(); }}>
                            <Thumb file={x.name} />
                            <span className="ae-media-card-text"><strong>{x.name}</strong><small>{x.url ? `${x.type === "video" ? "Video" : "Photo"}${x.size ? ` · ${x.size}` : ""}` : "Used on the page, file missing"}</small></span>
                            {x.type === "video" && <span className="ae-media-kind"><Icon name="video" size={13} /></span>}
                            {state.selected === x.name && <span className="ae-media-check"><Icon name="check" size={14} /></span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/* ====================================================================
   EDITORS: hero, search and sharing, sections, blocks
==================================================================== */

function CardHead({ no, title, text, aside }) {
    return (
        <header className="ae-card-head">
            <div>
                <span className="ae-card-no">{no}</span>
                <h2>{title}</h2>
                {text && <p>{text}</p>}
            </div>
            {aside}
        </header>
    );
}

/* the hero background: drop a file, upload, or pick from the library */
function HeroMedia() {
    const { form, mut, media, pickMedia, upload, setToast } = useEd();
    const file = form.hero.file || "";
    const asset = media.find((x) => x.name === file);
    const [drop, setDrop] = useState(false);
    const inputRef = useRef(null);
    const setFile = (v) => mut(["hero"], (h) => { if (v) h.file = v; else delete h.file; });
    const take = (f) => {
        if (!f) return;
        if (!/^(image|video)\//.test(f.type)) { setToast({ tone: "error", text: "Please choose a photo (JPG, PNG, WebP) or a video (MP4, WebM)." }); return; }
        upload(f, setFile);
    };

    return (
        <div
            className={`ae-herofile ${drop ? "is-drop" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDrop(true); }}
            onDragLeave={() => setDrop(false)}
            onDrop={(e) => { e.preventDefault(); setDrop(false); take(e.dataTransfer.files?.[0]); }}
        >
            <span className="ae-label">Hero background (the first thing visitors see)</span>
            <div className="ae-herofile-view">
                {file && asset?.url
                    ? (isVideo(file)
                        ? <video key={asset.url} src={asset.url} muted loop playsInline autoPlay />
                        : <img src={asset.url} alt="" />)
                    : <p>{file ? `“${file}” is not uploaded yet.` : "No background yet. Visitors see a dusk sky. Drop a photo or video here."}</p>}
                {file && <span className="ae-herofile-kind">{isVideo(file) ? "Video" : "Photo"}</span>}
            </div>
            <div className="ae-herofile-row">
                <button type="button" className="ae-btn is-dark" onClick={() => inputRef.current?.click()}><Icon name="upload" size={16} /> {file ? "Upload a different file" : "Upload photo or video"}</button>
                <button type="button" className="ae-btn is-outline" onClick={() => pickMedia({ accept: "any", selected: file, onPick: setFile })}><Icon name="image" size={16} /> Choose from library</button>
                {file && <button type="button" className="ae-btn is-quiet" onClick={() => setFile("")}>Remove background</button>}
                <input ref={inputRef} type="file" hidden accept="image/*,video/mp4,video/webm" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
                <p className="ae-hint">A wide photo works best. A short silent video (MP4 or WebM, under {MAX_UPLOAD_MB} MB) plays on a loop. You can also drag a file onto this box.</p>
            </div>
        </div>
    );
}

function HeroEditor() {
    const { form } = useEd();
    return (
        <section className="ae-card" data-k="hero">
            <CardHead no="Top of the page" title="Hero" text="The first screen: a background photo or video, a headline, an intro, two buttons and a caption." />
            <div className="ae-block"><HeroMedia /></div>
            <div className="ae-block"><Fields specs={HERO_FIELDS} data={form.hero} path={["hero"]} /></div>
        </section>
    );
}

function SeoEditor({ meta }) {
    const { form } = useEd();
    return (
        <section className="ae-card">
            <CardHead no="Page settings" title="Google and sharing" text="How the About page looks in Google and when someone shares the link." />
            <div className="ae-block"><Fields specs={SEO_FIELDS} data={form.seo} path={["seo"]} /></div>
            <div className="ae-block">
                <h3 className="ae-block-title">How it looks in Google</h3>
                <div className="ae-serp"><span>perlis-sandbox.my › about</span><strong>{form.seo.title || "Page title"}</strong><p>{form.seo.description || "Description for Google"}</p></div>
            </div>
            <div className="ae-block">
                <h3 className="ae-block-title">Publishing</h3>
                <dl className="ae-facts">
                    <div><dt>Status</dt><dd>{meta.status === "published" ? "Published" : meta.status === "scheduled" ? "Scheduled" : "Draft"}</dd></div>
                    <div><dt>Published</dt><dd>{meta.publishedAt ? formatDate(meta.publishedAt) : "Not yet"}</dd></div>
                    <div><dt>Scheduled for</dt><dd>{meta.scheduledAt ? formatDate(meta.scheduledAt) : "None"}</dd></div>
                    <div><dt>Last edited</dt><dd>{meta.updatedAt ? `${formatDate(meta.updatedAt)} by ${meta.updatedBy}` : "Never"}</dd></div>
                </dl>
            </div>
        </section>
    );
}

/* the two block columns of a section */
function BlockList({ si, col, title, text }) {
    const { form, mut, askDelete, errors, scrollTo } = useEd();
    const list = form.sections[si][col] || [];
    const path = ["sections", si, col];
    const other = col === "blocks" ? "aside" : "blocks";
    const [open, setOpen] = useState(-1);
    const [adding, setAdding] = useState(false);
    useReveal(path, list.length, setOpen);

    const secOp = (fn) => mut(["sections", si], (sec) => { sec[col] = sec[col] || []; sec[other] = sec[other] || []; fn(sec); });
    const add = (type) => { secOp((sec) => { sec[col].push(BLOCK_TYPES[type].blank()); }); setOpen(list.length); setAdding(false); scrollTo(`${col}.${list.length}`, 700); };
    const move = (i, to) => { if (to < 0 || to >= list.length) return; secOp((sec) => { const [b] = sec[col].splice(i, 1); sec[col].splice(to, 0, b); }); setOpen(to); scrollTo(`${col}.${to}`, 600); };
    const dup = (i) => { secOp((sec) => { sec[col].splice(i + 1, 0, JSON.parse(JSON.stringify(sec[col][i]))); }); setOpen(i + 1); scrollTo(`${col}.${i + 1}`, 600); };
    const shift = (i) => { secOp((sec) => { const [b] = sec[col].splice(i, 1); sec[other].push(b); }); setOpen(-1); };
    const toggle = (i) => mut([...path, i], (b) => { if (b.visible === false) delete b.visible; else b.visible = false; });
    const del = (i) => askDelete({ what: BLOCK_TYPES[list[i].type]?.label || "this block", extra: "", onConfirm: () => { secOp((sec) => { sec[col].splice(i, 1); }); setOpen(-1); } });

    return (
        <div className="ae-block">
            <div className="ae-block-head">
                <div><h3 className="ae-block-title">{title}</h3><p>{text}</p></div>
                <span className="ae-limit">{list.length} block{list.length === 1 ? "" : "s"}</span>
            </div>

            {list.length === 0 && <p className="ae-empty">Nothing here yet. Press “Add block” to put something on the page.</p>}
            <ul className="ae-blocklist">
                {list.map((b, i) => {
                    const def = BLOCK_TYPES[b.type];
                    const isOpen = open === i;
                    const hidden = b.visible === false;
                    const hasError = Object.keys(errors).some((k) => k.startsWith(`${path.join(".")}.${i}.`));
                    const summary = def ? def.sum(b) : "";
                    return (
                        <li key={i} data-k={`${col}.${i}`} className={`ae-bcard ${isOpen ? "is-open" : ""} ${hidden ? "is-hidden" : ""} ${hasError ? "has-error" : ""}`}>
                            <div className="ae-bcard-head">
                                <button type="button" className="ae-bcard-toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? -1 : i)}>
                                    <span className="ae-btype">{def?.label || b.type}</span>
                                    <span className="ae-bsum">{summary || (def ? "Empty" : "Unknown block type")}</span>
                                    {hidden && <span className="ae-pill is-off">Hidden</span>}
                                    {hasError && <span className="ae-badge-error">!</span>}
                                    <Icon name={isOpen ? "up" : "down"} size={16} />
                                </button>
                                <Tools i={i} count={list.length} label={def?.label || "block"} onMove={(to) => move(i, to)} onDup={() => dup(i)} onDelete={() => del(i)}
                                    extra={(
                                        <>
                                            <button type="button" className="ae-iconbtn" aria-pressed={hidden} aria-label={hidden ? "Show on page" : "Hide from page"} title={hidden ? "Show on page" : "Hide from page"} onClick={() => toggle(i)}><Icon name={hidden ? "eyeoff" : "eye"} size={15} /></button>
                                            <button type="button" className="ae-iconbtn" aria-label={`Move to the ${other === "aside" ? "narrow left" : "wide main"} column`} title={`Move to the ${other === "aside" ? "narrow left" : "wide main"} column`} onClick={() => shift(i)}><Icon name="swap" size={15} /></button>
                                        </>
                                    )} />
                            </div>
                            {isOpen && (
                                <div className="ae-bcard-body">
                                    {def && <p className="ae-bcard-intro">{def.hint}</p>}
                                    {def ? <Fields specs={def.fields} data={b} path={[...path, i]} /> : <p className="ae-empty">The editor does not know this block type, so it is kept as it is. You can hide, move or delete it.</p>}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>

            <button type="button" className={`ae-add ${adding ? "is-on" : ""}`} aria-expanded={adding} onClick={() => setAdding((v) => !v)}><Icon name={adding ? "close" : "plus"} size={15} /> {adding ? "Close" : "Add block"}</button>
            {adding && (
                <div className="ae-palette">
                    {BLOCK_GROUPS.map((g) => (
                        <div key={g} className="ae-palette-group">
                            <span>{g}</span>
                            <div>
                                {Object.entries(BLOCK_TYPES).filter(([, d]) => d.group === g).map(([type, d]) => (
                                    <button key={type} type="button" className="ae-chip-btn" onClick={() => add(type)}><strong>{d.label}</strong><small>{d.hint}</small></button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function SectionEditor({ si }) {
    const { form, mut, editRoot, askDelete, select } = useEd();
    const sec = form.sections[si];
    const groups = [...new Set(form.sections.map((x) => x.group).filter(Boolean))];
    const count = form.sections.length;
    const noMain = !(sec.blocks || []).some((b) => b.visible !== false);

    const move = (to) => { if (to < 0 || to >= count) return; editRoot((f) => { f.sections = moveIn(f.sections, si, to); }); select(to); };
    const dup = () => {
        editRoot((f) => {
            const copy = JSON.parse(JSON.stringify(f.sections[si]));
            let k = 2;
            while (f.sections.some((x) => x.id === `${copy.id}-${k}`)) k += 1;
            copy.id = `${copy.id}-${k}`;
            if (copy.nav) copy.nav = `${copy.nav} (copy)`;
            f.sections.splice(si + 1, 0, copy);
        });
        select(si + 1);
    };
    const del = () => askDelete({
        what: plain(sec.title) || `Section ${si + 1}`,
        extra: `Its ${(sec.aside || []).length + (sec.blocks || []).length} blocks go with it.`,
        onConfirm: () => { editRoot((f) => { f.sections.splice(si, 1); }); select(count > 1 ? Math.max(0, si - 1) : "hero"); },
    });

    return (
        <section className="ae-card" data-k="sec">
            <CardHead no={`Section ${si + 1} of ${count}`} title={plain(sec.title) || "Untitled section"} text="Change the title and colour first, then the blocks below. The preview on the right jumps to whatever you click."
                aside={(
                    <div className="ae-card-tools">
                        <label className="ae-visible">
                            <span>{sec.visible === false ? "Hidden from page" : "Shown on page"}</span>
                            <Toggle checked={sec.visible !== false} label={`Show ${plain(sec.title)} on the About page`} onChange={(v) => mut(["sections", si], (x) => { if (v) delete x.visible; else x.visible = false; })} />
                        </label>
                        <Tools i={si} count={count} label="section" onMove={move} onDup={dup} onDelete={del} />
                    </div>
                )} />

            {noMain && <p className="ae-info"><Icon name="alert" size={15} /> This section has no visible block in the main column, so it is left off the public page. Add one under “Main blocks”.</p>}

            <div className="ae-block" data-k="head">
                <h3 className="ae-block-title">Title and colour</h3>
                <Fields specs={sectionFields()} data={sec} path={["sections", si]} />
                <details className="ae-adv">
                    <summary>Menu and link settings <small>(usually no need to change)</small></summary>
                    <Fields specs={sectionAdvanced(groups)} data={sec} path={["sections", si]} />
                </details>
            </div>
            <BlockList si={si} col="aside" title="Left column blocks" text="Shown in the narrow column next to the main blocks. On phones they sit above." />
            <BlockList si={si} col="blocks" title="Main blocks" text="Shown in the wide column, from top to bottom. A block appears on the page once it has content." />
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
        <section className="ae-card">
            <CardHead no="History" title="Who changed the About page" text="Every add, update, publish and delete is recorded. Entries cannot be edited." />
            {history.length === 0 ? <p className="ae-empty">No history yet.</p> : (
                <ul className="ae-history">
                    {history.map((h) => {
                        const isOpen = open === h.id;
                        return (
                            <li key={h.id}>
                                <button type="button" className="ae-hist-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.id)} disabled={!h.changes?.length}>
                                    <span className="ae-avatar">{initialsOf(h.user)}</span>
                                    <span className="ae-hist-text"><strong>{h.user}</strong><small>{ACTION_LABEL[h.action] || h.action} <b>{h.label}</b></small></span>
                                    <span className={`ae-pill is-${ACTION_PILL[h.action] || "info"}`}>{ACTION_LABEL[h.action] || h.action}</span>
                                    <span className="ae-hist-time" title={formatDate(h.at)}>{timeAgo(h.at)}</span>
                                </button>
                                {isOpen && h.changes?.length > 0 && <div className="ae-diff">{h.changes.map((x, i) => <div key={i}><span>{x.field}</span><del>{x.from}</del><ins>{x.to}</ins></div>)}</div>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

/* ====================================================================
   LIVE PREVIEW: the real public About page in a frame.
   Draft  = the page with your unsaved changes (sent by postMessage, About.jsx must have the preview bridge)
   Published = the page exactly as visitors see it now
==================================================================== */

const DESKTOP_W = 1280;
const MOBILE_W = 390;

function LivePanel({ form, media, frameRef, liveUrl, reloadKey, onReload, onClose, status }) {
    const [view, setView] = useState("draft");
    const [device, setDevice] = useState("desktop");
    const box = useRef(null);
    const ready = useRef(false);
    const [size, setSize] = useState({ w: 0, h: 0 });

    useEffect(() => {
        const el = box.current;
        if (!el) return undefined;
        const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const mediaMap = useMemo(() => Object.fromEntries(media.filter((x) => x.url).map((x) => [x.name, x.url])), [media]);
    const send = useCallback(() => {
        if (view !== "draft" || !ready.current) return;
        frameRef.current?.contentWindow?.postMessage({ type: "psb-about-draft", content: prune(form), media: mediaMap }, window.location.origin);
    }, [form, mediaMap, view, frameRef]);

    /* send the draft a moment after the last edit */
    useEffect(() => { const id = setTimeout(send, 120); return () => clearTimeout(id); }, [send]);

    /* the page tells us when it is ready to receive the draft */
    useEffect(() => {
        const onMsg = (e) => {
            if (e.origin !== window.location.origin || e.data?.type !== "psb-about-ready" || e.source !== frameRef.current?.contentWindow) return;
            ready.current = true;
            send();
        };
        window.addEventListener("message", onMsg);
        return () => window.removeEventListener("message", onMsg);
    }, [send, frameRef]);

    useEffect(() => { ready.current = false; }, [view, reloadKey]);

    const src = view === "draft" ? `${liveUrl}${liveUrl.includes("?") ? "&" : "?"}psb-preview=1` : liveUrl;
    const innerW = device === "desktop" ? DESKTOP_W : MOBILE_W;
    const scale = size.w ? Math.min(1, size.w / innerW) : 1;
    const frameStyle = { width: innerW, height: size.h ? size.h / scale : "100%", transform: `scale(${scale})`, transformOrigin: "0 0", marginLeft: Math.max(0, (size.w - innerW * scale) / 2) };

    return (
        <aside className="ae-preview" aria-label="Live preview">
            <header className="ae-preview-head">
                <div className="ae-seg" role="tablist" aria-label="Preview type">
                    <button type="button" role="tab" aria-selected={view === "draft"} className={view === "draft" ? "is-on" : ""} onClick={() => setView("draft")}>My changes</button>
                    <button type="button" role="tab" aria-selected={view === "live"} className={view === "live" ? "is-on" : ""} onClick={() => setView("live")}>Published site</button>
                </div>
                <div className="ae-preview-tools">
                    <div className="ae-seg is-small" role="group" aria-label="Screen size">
                        <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>Computer</button>
                        <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}>Phone</button>
                    </div>
                    <button type="button" className="ae-iconbtn" aria-label="Reload the preview" title="Reload the preview" onClick={onReload}><Icon name="refresh" size={16} /></button>
                    <a className="ae-iconbtn" href={liveUrl} target="_blank" rel="noreferrer" aria-label="Open the real page in a new tab" title="Open the real page in a new tab"><Icon name="external" size={16} /></a>
                    <button type="button" className="ae-iconbtn" aria-label="Hide preview" title="Hide preview" onClick={onClose}><Icon name="close" size={16} /></button>
                </div>
            </header>
            <p className="ae-preview-note">
                {view === "draft" ? "This is the real About page with your changes, even unsaved ones. Click any box on the left and the page scrolls to it."
                    : status === "published" ? "The page exactly as visitors see it now. It changes after you publish." : "The public page. It will not show your changes until you publish."}
            </p>
            <div ref={box} className={`ae-preview-frame is-${device}`}>
                <iframe key={`${view}-${reloadKey}`} ref={frameRef} name={view === "draft" ? "psb-preview" : "psb-live"} className="ae-iframe" style={frameStyle} src={src} title="About page preview" onLoad={() => { ready.current = true; send(); }} />
            </div>
        </aside>
    );
}

/* ====================================================================
   PAGE
==================================================================== */

/* ---- scrolling the preview: the frame is on the same site, so the editor scrolls it directly ---- */
const hasContent = (b) => !!(b.items?.length || b.groups?.length || b.file || b.text);
const rendersIn = (b) => b.visible !== false && (b.type === "logos" ? !!b.groups?.length : hasContent(b));

function findTarget(doc, k, secId, form) {
    if (k === "hero") return doc.querySelector(".hero");
    const sec = secId ? doc.getElementById(secId) : null;
    if (!sec) return null;
    if (k === "sec") return sec;
    if (k === "head") return sec.querySelector(".head") || sec;
    const marked = sec.querySelector(`[data-k="${k}"]`);
    if (marked) return marked;
    /* About.jsx without data-k markers: count the blocks that are actually drawn */
    const [col, idx] = k.split(".");
    const list = form.sections.find((x) => x.id === secId)?.[col] || [];
    const pos = list.slice(0, Number(idx)).filter(rendersIn).length;
    const wrap = sec.querySelector(col === "aside" ? ".aside" : ".main");
    return wrap?.children[pos] || sec;
}

function scrollFrame(frame, k, secId, form) {
    let win;
    let doc;
    try { win = frame?.contentWindow; doc = win?.document; } catch { return false; }
    if (!doc || !doc.body) return false;
    const el = findTarget(doc, k, secId, form);
    if (!el) return false;
    if (!doc.getElementById("psb-bridge-style")) {
        const st = doc.createElement("style");
        st.id = "psb-bridge-style";
        st.textContent = ".pv-flash{outline:3px solid #facc15!important;outline-offset:8px;border-radius:6px}html,body,.ab,main{scroll-snap-type:none!important}";
        doc.head.appendChild(st);
    }
    /* the page may scroll inside a box instead of the window */
    let box = null;
    for (let p = el.parentElement; p && p !== doc.documentElement; p = p.parentElement) {
        const o = win.getComputedStyle(p).overflowY;
        if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight + 2) { box = p; break; }
    }
    const view = box ? box.clientHeight : win.innerHeight;
    const r = el.getBoundingClientRect();
    const rel = r.top - (box ? box.getBoundingClientRect().top : 0) + (box ? box.scrollTop : win.scrollY);
    const top = Math.max(0, r.height < view * 0.8 ? rel - (view - r.height) / 2 : rel - 90);
    (box || win).scrollTo({ top, behavior: "smooth" });
    doc.querySelectorAll(".pv-flash").forEach((x) => x.classList.remove("pv-flash"));
    el.classList.add("pv-flash");
    win.setTimeout(() => el.classList.remove("pv-flash"), 1800);
    return true;
}

const GUIDE_STEPS = [
    ["Pick a part", "Use the list on the left: the hero, then each section of the page."],
    ["Change it", "Type, add photos, add blocks. The page on the right updates and scrolls to what you are editing."],
    ["Save, then publish", "“Save draft” keeps your work private. “Publish” puts it on the website. Made a mistake? Press Undo."],
];

function Guide({ onClose }) {
    return (
        <section className="ae-guide" aria-label="How to use this page">
            <div className="ae-guide-top">
                <h2>New here? Three steps</h2>
                <button type="button" className="ae-iconbtn" aria-label="Close the guide" onClick={onClose}><Icon name="close" size={18} /></button>
            </div>
            <ol>{GUIDE_STEPS.map(([h, p]) => <li key={h}><strong>{h}</strong><span>{p}</span></li>)}</ol>
            <button type="button" className="ae-btn is-yellow" onClick={onClose}>Got it</button>
        </section>
    );
}

export default function AdminPSBAbout() {
    const { props } = usePage();
    const live = Boolean(props.about?.content);
    const liveUrl = props.about?.liveUrl || props.about?.previewUrl || DEFAULT_LIVE_URL;

    const seed = useRef(
        live
            ? { content: normalize(props.about.content), meta: props.about.meta, history: props.about.history || [] }
            : { content: normalize(defaults), meta: sampleMeta, history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [form, setForm] = useState(() => clone(seed.content));
    const [meta, setMeta] = useState(seed.meta);
    const [localHistory, setLocalHistory] = useState(seed.history);
    const [localMedia, setLocalMedia] = useState([]);

    /* undo / redo: every change keeps the version before it */
    const formRef = useRef(form);
    const past = useRef([]);
    const future = useRef([]);
    const lastPush = useRef(0);
    const commit = (next, track = true) => {
        if (track) {
            const now = Date.now();
            if (now - lastPush.current > 700) { past.current.push(formRef.current); if (past.current.length > 60) past.current.shift(); }
            lastPush.current = now;
            future.current = [];
        }
        formRef.current = next;
        setForm(next);
    };
    const mut = (path, fn) => { const copy = clone(formRef.current); const target = pathGet(copy, path); if (target !== undefined) fn(target, copy); commit(copy); };
    const editRoot = (fn) => { const copy = clone(formRef.current); fn(copy); commit(copy); };
    const undo = () => { const p = past.current.pop(); if (!p) return; future.current.push(formRef.current); formRef.current = p; lastPush.current = 0; setForm(p); };
    const redo = () => { const f = future.current.pop(); if (!f) return; past.current.push(formRef.current); formRef.current = f; lastPush.current = 0; setForm(f); };

    const media = useMemo(() => buildMedia(live ? props.about.catalog?.media || [] : [], localMedia, form), [live, props.about?.catalog, localMedia, form]);
    const history = live ? props.about.history || [] : localHistory;

    const [tab, setTab] = useState("content");
    const [active, setActive] = useState(() => {
        const i = form.sections.findIndex((x) => x.id === props.section);
        return i >= 0 ? i : "hero";
    });
    const [showPreview, setShowPreview] = useState(true);
    const [reloadKey, setReloadKey] = useState(0);
    const [submitted, setSubmitted] = useState(false);
    const [jumpTick, setJumpTick] = useState(0);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [picker, setPicker] = useState(null);
    const [menu, setMenu] = useState(false);
    const [toast, setToast] = useState(null);
    const [scheduleAt, setScheduleAt] = useState("");
    const [guide, setGuide] = useState(() => { try { return window.localStorage.getItem(GUIDE_KEY) !== "seen"; } catch { return true; } });
    const busyRef = useRef(false);
    const menuRef = useRef(null);
    const frameRef = useRef(null);
    const lastScroll = useRef({ k: "", t: 0 });

    useEffect(() => { if (live) setMeta(props.about.meta); }, [live, props.about?.meta]);

    const dirty = useMemo(() => !sameJson(form, saved), [form, saved]);
    const allErrors = useMemo(() => validate(form), [form]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const totalErrors = Object.keys(allErrors).length;
    const errorsIn = (prefix) => Object.keys(errors).filter((k) => k === prefix || k.startsWith(`${prefix}.`)).length;

    const changedLabels = useMemo(() => {
        const out = [];
        if (!sameJson(form.hero, saved.hero)) out.push("Hero");
        if (form.sections.length !== saved.sections.length) out.push("Section list");
        form.sections.forEach((sec, i) => { if (saved.sections[i] && !sameJson(sec, saved.sections[i])) out.push(plain(sec.title) || `Section ${i + 1}`); });
        if (!sameJson(form.seo, saved.seo)) out.push("Google and sharing");
        return out;
    }, [form, saved]);
    const unpublished = dirty || meta.hasUnpublishedChanges;
    const current = typeof active === "number" && !form.sections[active] ? "hero" : active;

    /* ---- the preview follows the editor ---- */
    const activeId = typeof current === "number" ? form.sections[current]?.id : null;
    const activeIdRef = useRef(activeId);
    activeIdRef.current = activeId;
    const scrollTo = useCallback((k, delay = 0) => {
        const go = () => {
            const frame = frameRef.current;
            if (scrollFrame(frame, k, activeIdRef.current, formRef.current)) return;
            frame?.contentWindow?.postMessage({ type: "psb-about-scroll", k, sec: activeIdRef.current }, window.location.origin);
        };
        if (delay) setTimeout(go, delay); else go();
    }, []);
    useEffect(() => {
        if (current === "seo") return;
        scrollTo(current === "hero" ? "hero" : "sec", 250);
    }, [current, scrollTo]);
    const onEditorFocus = (e) => {
        const el = e.target.closest?.("[data-k]");
        if (!el) return;
        const k = el.getAttribute("data-k");
        const now = Date.now();
        if (lastScroll.current.k === k && now - lastScroll.current.t < 1200) return;
        lastScroll.current = { k, t: now };
        scrollTo(k);
    };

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
            if (target.startsWith(`${BASE}/about`)) return undefined;
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and lose them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    const askDelete = (info) => setDialog({ type: "delete", ...info });
    const pickMedia = (opts) => setPicker(opts);
    const finishBusy = () => { setBusy(false); busyRef.current = false; };
    const closeGuide = () => { setGuide(false); try { window.localStorage.setItem(GUIDE_KEY, "seen"); } catch { /* ignore */ } };

    const addHistory = (action, label, changes = []) => setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);
    const diffs = () => changedLabels.map((l) => ({ field: l, from: "Previous version", to: "Updated" }));

    const addSection = () => {
        let k = form.sections.length + 1;
        while (form.sections.some((x) => x.id === `section-${k}`)) k += 1;
        const group = form.sections[form.sections.length - 1]?.group;
        const at = form.sections.length;
        editRoot((f) => { f.sections.push({ id: `section-${k}`, ...(group ? { group } : {}), nav: "New section", tone: "dark", eyebrow: "", title: "New *section.*", lead: "Write a short intro here.", aside: [], blocks: [BLOCK_TYPES.grid.blank()] }); });
        setActive(at);
    };

    const jumpToFirstError = () => {
        const first = Object.keys(allErrors)[0];
        if (!first) return;
        const [head, idx] = first.split(".");
        setTab("content");
        setActive(head === "sections" ? Number(idx) : head);
        setJumpTick((x) => x + 1);
        setTimeout(() => document.querySelector(".ae-editor .ae-field.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
    };

    /* ---- actions ---- */
    const saveDraft = () => {
        if (!dirty || busy) return;
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(form));
            setMeta((x) => ({ ...x, hasUnpublishedChanges: x.status === "published" ? true : x.hasUnpublishedChanges, updatedBy: "You", updatedAt: new Date().toISOString() }));
            if (!live) addHistory("UPDATE", changedLabels.join(", ") || "About the Sandbox", diffs());
            setToast({ tone: "ok", text: totalErrors ? `Draft saved. ${totalErrors} thing${totalErrors === 1 ? "" : "s"} still need fixing before you can publish.` : "Draft saved. Visitors still see the published page." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: prune(form) }, { preserveScroll: true, preserveState: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server did not accept some values. Check the red boxes." }); } });
        else setTimeout(done, 350);
    };

    const startAction = (type) => {
        setMenu(false);
        if (type !== "unpublish") {
            setSubmitted(true);
            if (totalErrors) { setToast({ tone: "error", text: `Fix ${totalErrors} thing${totalErrors === 1 ? "" : "s"} before publishing. The first one is opened for you.` }); jumpToFirstError(); return; }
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
            if (!live) addHistory(type === "unpublish" ? "UNPUBLISH" : "PUBLISH", "About the Sandbox", type === "unpublish" ? [] : diffs());
            setDialog(null); setSubmitted(false); setReloadKey((k) => k + 1);
            setToast({ tone: "ok", text: type === "publish" ? "Published. Visitors now see these changes." : type === "schedule" ? `Scheduled for ${formatDate(at)}.` : "Unpublished. The About page is no longer public." });
            finishBusy();
        };
        const fail = () => { finishBusy(); setDialog(null); setToast({ tone: "error", text: "Something went wrong. Nothing was changed." }); };

        if (live) {
            const target = type === "publish" ? ENDPOINTS.publish : type === "schedule" ? ENDPOINTS.schedule : ENDPOINTS.unpublish;
            router.post(target, type === "unpublish" ? {} : { content: prune(form), at }, { preserveScroll: true, preserveState: true, onSuccess: done, onError: fail });
        } else setTimeout(done, 400);
    };

    const confirmDelete = () => {
        dialog.onConfirm();
        if (!live) addHistory("DELETE", dialog.what, [{ field: "Moved to Trash", from: dialog.what, to: "(deleted)" }]);
        setToast({ tone: "ok", text: `“${dialog.what}” deleted. It leaves the About page when you publish. Press Undo to bring it back.` });
        setDialog(null);
    };

    /* shows right away in the preview; in LIVE mode the file is also sent to the server */
    const upload = (file, done) => {
        if (file.size > MAX_UPLOAD_MB * 1048576) { setToast({ tone: "error", text: `That file is too big. Please use one under ${MAX_UPLOAD_MB} MB.` }); return; }
        const video = /^video\//.test(file.type);
        const local = { name: file.name, type: video ? "video" : "image", size: `${(file.size / 1048576).toFixed(1)} MB`, url: URL.createObjectURL(file) };
        setLocalMedia((l) => [local, ...l.filter((x) => x.name !== local.name)]);
        done?.(file.name);
        if (live) {
            router.post(ENDPOINTS.upload, { file }, { forceFormData: true, preserveScroll: true, preserveState: true, onSuccess: () => setToast({ tone: "ok", text: `${file.name} uploaded.` }), onError: () => setToast({ tone: "error", text: "The upload failed. Try a smaller file." }) });
        } else {
            setToast({ tone: "ok", text: `${file.name} added to the preview (sample mode, not stored).` });
        }
    };

    /* Ctrl / Cmd + S saves; Ctrl / Cmd + Z undoes when you are not typing in a box */
    useEffect(() => {
        const onKey = (e) => {
            if (!(e.metaKey || e.ctrlKey)) return;
            const key = e.key.toLowerCase();
            if (key === "s") { e.preventDefault(); saveDraft(); return; }
            if (/^(input|textarea|select)$/i.test(e.target?.tagName || "")) return;
            if (key === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
            if (key === "y") { e.preventDefault(); redo(); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { form, mut, editRoot, errors, media, askDelete, pickMedia, jumpTick, select: setActive, scrollTo, upload, setToast };
    const statusTone = meta.status === "published" ? "ok" : meta.status === "scheduled" ? "warn" : "off";
    const statusText = meta.status === "published" ? "Published" : meta.status === "scheduled" ? `Scheduled · ${formatDate(meta.scheduledAt)}` : "Draft";
    const blockCount = (sec) => (sec.aside || []).length + (sec.blocks || []).length;

    return (
        <Ctx.Provider value={ctx}>
            <div className="ae">
                <div className="ae-heading">
                    <div>
                        <h1>Edit the About page</h1>
                        <p>Change the words, photos and sections of the About page. The page on the right shows your changes as you make them.</p>
                        <div className="ae-status">
                            <span className={`ae-pill is-${statusTone}`}>{statusText}</span>
                            {unpublished && meta.status !== "draft" && <span className="ae-pill is-warn">{dirty ? "Not saved yet" : "Saved, not published yet"}</span>}
                            {meta.updatedAt && <small>Last edited {timeAgo(meta.updatedAt)} by {meta.updatedBy}</small>}
                        </div>
                    </div>
                    <div className="ae-actions">
                        <div className="ae-undo" role="group" aria-label="Undo and redo">
                            <button type="button" className="ae-iconbtn" aria-label="Undo" title="Undo the last change" disabled={!past.current.length} onClick={undo}><Icon name="undo" size={17} /></button>
                            <button type="button" className="ae-iconbtn" aria-label="Redo" title="Redo" disabled={!future.current.length} onClick={redo}><Icon name="redo" size={17} /></button>
                        </div>
                        <button type="button" className="ae-iconbtn is-round" aria-label="Show the guide" title="Show the guide" onClick={() => setGuide(true)}><Icon name="help" size={18} /></button>
                        <button type="button" className={`ae-btn is-outline ${showPreview ? "is-on" : ""}`} onClick={() => setShowPreview((v) => !v)} aria-pressed={showPreview}><Icon name="panel" size={16} /> {showPreview ? "Hide preview" : "Show preview"}</button>
                        <button type="button" className="ae-btn is-outline" onClick={saveDraft} disabled={!dirty || busy}><Icon name="save" size={16} /> {busy && !dialog ? "Saving..." : "Save draft"}</button>
                        <button type="button" className="ae-btn is-yellow" onClick={() => startAction("publish")} disabled={busy || (!unpublished && meta.status === "published")}><Icon name="upload" size={16} /> Publish</button>
                        <div className="ae-more" ref={menuRef}>
                            <button type="button" className="ae-iconbtn is-round" aria-label="More publishing options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="more" size={18} /></button>
                            {menu && (
                                <div className="ae-menu" role="menu">
                                    <button type="button" role="menuitem" onClick={() => startAction("schedule")}><Icon name="clock" size={16} /> Publish later</button>
                                    <button type="button" role="menuitem" disabled={meta.status === "draft"} onClick={() => startAction("unpublish")}><Icon name="unlink" size={16} /> Take the page offline</button>
                                    <a role="menuitem" href={liveUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} /> Open the real page</a>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {guide && <Guide onClose={closeGuide} />}
                {!live && <p className="ae-note"><Icon name="alert" size={16} /><span>Sample mode: this uses the data in aboutData.js. Everything works, but nothing is stored until your controller sends the <b>about</b> prop.</span></p>}

                <div className="ae-tabs" role="tablist" aria-label="About page editor">
                    {[["content", "Edit"], ["history", "History"]].map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                            {label}
                            {key === "content" && totalErrors > 0 && submitted && <span className="ae-badge-error">{totalErrors}</span>}
                            {key === "history" && <span className="ae-badge">{history.length}</span>}
                        </button>
                    ))}
                </div>

                {tab === "content" && (
                    <div className={`ae-split ${showPreview ? "has-preview" : ""}`}>
                        <nav className="ae-rail" aria-label="Parts of the page">
                            <p className="ae-rail-label">Top of the page</p>
                            <RailItem on={current === "hero"} onClick={() => setActive("hero")} no="H" title="Hero" sub={form.hero.file ? (isVideo(form.hero.file) ? "Video background" : "Photo background") : "No background"} errs={errorsIn("hero")} edited={!sameJson(form.hero, saved.hero)} />
                            <p className="ae-rail-label">Sections <b>{form.sections.length}</b></p>
                            {form.sections.map((sec, i) => (
                                <RailItem key={i} on={current === i} onClick={() => setActive(i)} no={i + 1} title={plain(sec.title) || "Untitled"} sub={sec.visible === false ? "Hidden from page" : `${blockCount(sec)} block${blockCount(sec) === 1 ? "" : "s"}${sec.nav ? "" : " · not in menu"}`} off={sec.visible === false} errs={errorsIn(`sections.${i}`)} edited={!saved.sections[i] || !sameJson(sec, saved.sections[i])} />
                            ))}
                            <button type="button" className="ae-add is-rail" onClick={addSection}><Icon name="plus" size={15} /> Add section</button>
                            <p className="ae-rail-label">Page settings</p>
                            <RailItem on={current === "seo"} onClick={() => setActive("seo")} no="G" title="Google and sharing" sub="Title, description, picture" errs={errorsIn("seo")} edited={!sameJson(form.seo, saved.seo)} />
                        </nav>

                        <div className="ae-editor" onFocusCapture={onEditorFocus} onClickCapture={onEditorFocus}>
                            {current === "hero" && <HeroEditor />}
                            {current === "seo" && <SeoEditor meta={meta} />}
                            {typeof current === "number" && <SectionEditor key={current} si={current} />}
                        </div>

                        {showPreview && <LivePanel form={form} media={media} frameRef={frameRef} liveUrl={liveUrl} reloadKey={reloadKey} onReload={() => setReloadKey((k) => k + 1)} onClose={() => setShowPreview(false)} status={meta.status} />}
                    </div>
                )}
                {tab === "history" && <HistoryPanel history={history} />}

                {dirty && (
                    <div className="ae-savebar" role="region" aria-label="Unsaved changes">
                        <span className="ae-savebar-text"><i /> {changedLabels.length} part{changedLabels.length === 1 ? "" : "s"} changed, not saved</span>
                        <div>
                            <button type="button" className="ae-btn is-ghost" onClick={() => { commit(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Changes thrown away. Press Undo to get them back." }); }} disabled={busy}>Throw away changes</button>
                            <button type="button" className="ae-btn is-yellow" onClick={saveDraft} disabled={busy}>{busy ? "Saving..." : "Save draft"}</button>
                        </div>
                    </div>
                )}

                {dialog?.type === "delete" && (
                    <div className="ae-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="ae-dialog is-small" role="alertdialog" aria-modal="true" aria-labelledby="ae-del-title">
                            <span className="ae-dialog-icon is-danger"><Icon name="trash" size={22} /></span>
                            <h2 id="ae-del-title">Delete “{dialog.what}”?</h2>
                            <p>It moves to Content Trash, where only the Super Admin can restore it. It leaves the About page when you publish, and Undo brings it back until then.</p>
                            {dialog.extra && <p className="ae-warn"><Icon name="alert" size={15} /> {dialog.extra}</p>}
                            <div className="ae-dialog-actions">
                                <button type="button" className="ae-btn is-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="ae-btn is-danger" onClick={confirmDelete}><Icon name="trash" size={15} /> Delete</button>
                            </div>
                        </div>
                    </div>
                )}

                {["publish", "schedule", "unpublish"].includes(dialog?.type) && (
                    <div className="ae-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                        <div className="ae-dialog is-small" role="alertdialog" aria-modal="true" aria-labelledby="ae-act-title">
                            <span className={`ae-dialog-icon ${dialog.type === "unpublish" ? "is-danger" : ""}`}><Icon name={dialog.type === "schedule" ? "clock" : dialog.type === "unpublish" ? "unlink" : "upload"} size={22} /></span>
                            <h2 id="ae-act-title">{dialog.type === "publish" ? "Publish the About page?" : dialog.type === "schedule" ? "Publish later" : "Take the About page offline?"}</h2>
                            {dialog.type === "unpublish" ? <p>Visitors will not see the About page until you publish it again. Nothing is deleted.</p> : (
                                <>
                                    <p>{dialog.type === "publish" ? "Visitors will see your changes straight away." : "Your changes go live by themselves at the time you choose."}</p>
                                    {changedLabels.length > 0
                                        ? <ul className="ae-dialog-list">{changedLabels.map((l) => <li key={l}><Icon name="check" size={14} /> {l}</li>)}</ul>
                                        : <p className="ae-hint">No new edits. This publishes the last saved draft.</p>}
                                </>
                            )}
                            {dialog.type === "schedule" && (
                                <label className="ae-field">
                                    <span className="ae-field-top"><span className="ae-label">Publish on</span></span>
                                    <input type="datetime-local" className="ae-input" value={scheduleAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * MIN).toISOString().slice(0, 16)} onChange={(e) => setScheduleAt(e.target.value)} />
                                </label>
                            )}
                            <div className="ae-dialog-actions">
                                <button type="button" className="ae-btn is-outline" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                                <button type="button" className={`ae-btn ${dialog.type === "unpublish" ? "is-danger" : "is-yellow"}`} onClick={confirmAction} disabled={busy}>
                                    {busy ? "Working..." : dialog.type === "publish" ? "Publish now" : dialog.type === "schedule" ? "Schedule" : "Take offline"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {picker && <MediaPicker state={picker} media={media} onClose={() => setPicker(null)} onUpload={upload} />}

                {toast && (
                    <div className={`ae-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </div>
        </Ctx.Provider>
    );
}

function RailItem({ on, onClick, no, title, sub, off, errs, edited }) {
    return (
        <button type="button" className={`ae-rail-item ${on ? "is-active" : ""} ${off ? "is-off" : ""}`} aria-current={on ? "true" : undefined} onClick={onClick}>
            <span className="ae-rail-no">{no}</span>
            <span className="ae-rail-text"><strong>{title}</strong><small>{sub}</small></span>
            {errs > 0 ? <span className="ae-badge-error" title={`${errs} to fix`}>{errs}</span> : edited ? <span className="ae-dot" title="Changed" /> : null}
        </button>
    );
}
