import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Head, router, usePage } from "@inertiajs/react";
import NavigationBar from "../../Components/Admin-PSB-Components/NavigationBar";
import { PSB_ROUTES } from "../../Components/Admin-PSB-Components/psbRoutes";
import { defaultContent, mergeContent, PREVIEW_KEY } from "../../data/PSB-data/applyData";
import "../../../css/admin-PSB-css/admin-application.css";

/* ==========================================================================
   PSB · APPLY PAGE EDITOR   (/admin/psb/applications)

   Same design as the Contact and Enquiries editor:
   heading + status pills, numbered step tabs, foldable blocks, a sticky
   "unsaved changes" bar, and the REAL Apply page on the right with a yellow
   "Showing: ..." bar.

   - Left: simple boxes to edit the Apply page. Right: the REAL Apply page
     (opened in a frame) showing your unpublished draft.
   - Click or type in any box and the page on the right scrolls to that exact
     spot and lights it up. Click any text on the page and the matching box
     opens on the left.
   - Everything is a DRAFT until you press "Publish".

   SERVER (optional, without it the page runs in SAMPLE mode)
   - Publish : PUT  PSB_ROUTES.applyContent  (fallback /admin/psb/apply-content)  { content }
   - Uploads : POST PSB_ROUTES.applyMedia    (fallback /admin/psb/apply-media)    FormData { file }
               must answer JSON { url: "/storage/..." }.
   - Live page: PSB_ROUTES.applyPage (fallback /apply)
   - Reply   : POST {applySubmissions}/{id}/reply   { subject, message }
               (see the Laravel notes at the very bottom of this file)

   ADD A BOX  Add one line to a tab in TABS.
   T text, A long text, L list of lines, I list of cards, S dropdown,
   B on/off, N number, M background picture/video, FB application form builder.
   H(title) starts a new foldable block inside a tab.
   ========================================================================== */

const KEY = "psb-apply-editor-draft";
const GUIDE = "psb-apply-editor-guide-v4";

/* ---------- field builders ---------- */
const T = (k, label, o = {}) => ({ t: "text", k, label, ...o });
const A = (k, label, o = {}) => ({ t: "area", k, label, rows: 3, ...o });
const L = (k, label, o = {}) => ({ t: "list", k, label, ...o });
const I = (k, label, fields, o = {}) => ({ t: "items", k, label, fields, ...o });
const S = (k, label, opts, o = {}) => ({ t: "select", k, label, opts, ...o });
const B = (k, label, o = {}) => ({ t: "bool", k, label, ...o });
const N = (k, label, o = {}) => ({ t: "num", k, label, ...o });
const M = (k, label, o = {}) => ({ t: "media", k, label, ...o });
const FB = (k, label, o = {}) => ({ t: "builder", k, label, ...o });
const H = (label) => ({ t: "title", k: label, label });

/* ---------- the tabs (one per block of the public page) ---------- */
const TABS = [
    {
        id: "top", anchor: "#top", label: "Top of page", blurb: "The first thing visitors see: background, title, introduction and quick answers.",
        fields: [
            H("Background picture or video"),
            M("hero.media", "Hero background"),
            H("Title"),
            T("hero.eyebrow", "Small line above the title", { req: true, max: 60 }),
            L("hero.titleLines", "Title lines", { help: "Keep it to two short lines.", max: 30 }),
            { t: "pick", k: "hero.highlight", label: "Which line is shown in yellow?", from: "hero.titleLines" },
            A("hero.lede", "Short introduction", { req: true, max: 260, help: "One or two sentences." }),
            H("Buttons"),
            T("hero.primaryButton", "Main button", { req: true, max: 30 }),
            T("hero.secondaryButton", "Second button", { max: 30 }),
            H("Quick answers box"),
            T("hero.glanceLabel", "Box title", { max: 40 }),
            T("hero.caption.place", "Place name", { max: 60 }),
            T("hero.caption.note", "Place note", { max: 60 }),
            I("hero.facts", "Quick answers", [
                T("label", "Question", { req: true, max: 30 }),
                T("value", "Short answer", { req: true, max: 14, help: "A word or number, like “Free” or “10 min”." }),
                T("note", "Small note", { max: 90 }),
            ], { labelKey: "label", blank: { label: "New question", value: "", note: "" } }),
            H("Moving strip"),
            L("ticker", "Lines in the moving strip", { max: 70 }),
        ],
    },
    { id: "menu", anchor: ".ap-subnav", label: "Page layout", blurb: "Choose which blocks show on the page, put them in the order you like, and rename them in the menu.", fields: [] },
    {
        id: "who", anchor: "#who", label: "Who can apply", blurb: "The ways people can take part.",
        fields: [
            H("Section text"),
            T("who.heading", "Heading", { req: true, max: 60 }),
            A("who.lede", "Introduction", { max: 200 }),
            T("who.button", "Card button", { max: 30 }),
            H("Ways to take part"),
            I("who.items", "Ways to take part", [
                T("title", "Title", { req: true, max: 60, help: "This name also appears as a choice in the form." }),
                T("kind", "Who it is for", { max: 50 }),
                A("text", "Description", { max: 220 }),
                L("points", "Key points", { max: 60 }),
            ], { labelKey: "title", syncValue: true, blank: { value: "New route", kind: "For …", title: "New route", text: "", points: [] } }),
        ],
    },
    {
        id: "areas", anchor: "#areas", label: "What you can test", blurb: "The test areas people can choose.",
        fields: [
            H("Section text"),
            T("areas.heading", "Heading", { req: true, max: 60 }),
            A("areas.lede", "Introduction", { max: 200 }),
            T("areas.button", "Button text", { max: 30 }),
            H("Test areas"),
            I("areas.items", "Test areas", [
                T("title", "Title", { req: true, max: 70, help: "This name also appears as a choice in the form." }),
                T("phase", "When it is available", { max: 50, help: "For example: Phase 2 · Mid 2027 – 2028" }),
                A("text", "Description", { max: 220 }),
                L("points", "Key points", { max: 60 }),
            ], { labelKey: "title", syncValue: true, blank: { value: "New test area", title: "New test area", phase: "", text: "", points: [] } }),
        ],
    },
    {
        id: "resources", anchor: "#resources", label: "On site", blurb: "Site facts, facilities and flight corridors.",
        fields: [
            H("Section text"),
            T("resources.heading", "Heading", { req: true, max: 60 }),
            A("resources.lede", "Introduction", { max: 220 }),
            H("Site facts"),
            I("resources.site", "Facts", [T("label", "Label", { req: true, max: 30 }), T("value", "Value", { req: true, max: 40 })], { labelKey: "label", blank: { label: "New fact", value: "" } }),
            H("Facilities"),
            T("resources.facilitiesTitle", "Facilities title", { max: 40 }),
            I("resources.facilities", "Facilities", [
                T("title", "Name", { req: true, max: 50 }),
                A("text", "Description", { max: 140, rows: 2 }),
                S("ready", "When ready", ["Phase 1", "Phase 2", "Phase 3", "Planned"], { help: "“Planned” is shown in a lighter style." }),
            ], { labelKey: "title", blank: { title: "New facility", text: "", ready: "Phase 1" } }),
            H("Flight corridors"),
            T("resources.corridorsTitle", "Corridors title", { max: 40 }),
            I("resources.corridors", "Corridors", [
                T("title", "Name", { req: true, max: 40 }),
                T("route", "Route", { max: 80 }),
                A("text", "Description", { max: 160, rows: 2 }),
            ], { labelKey: "title", blank: { title: "New corridor", route: "", text: "" } }),
            A("resources.note", "Note under the corridors", { max: 200 }),
        ],
    },
    {
        id: "process", anchor: "#process", label: "The process", blurb: "The steps from first interest to the activity.",
        fields: [
            H("Section text"),
            T("howItWorks.heading", "Heading", { req: true, max: 60 }),
            A("howItWorks.lede", "Introduction", { max: 200 }),
            T("howItWorks.startButton", "Last step button", { max: 30 }),
            H("Steps"),
            I("howItWorks.steps", "Steps", [
                T("title", "Step name", { req: true, max: 40 }),
                A("text", "What happens", { max: 220 }),
                T("time", "How long it takes", { max: 60 }),
                T("out", "What the applicant gets", { max: 50 }),
            ], { labelKey: "title", blank: { title: "New step", text: "", time: "", out: "" } }),
        ],
    },
    {
        id: "prepare", anchor: "#prepare", label: "Prepare", blurb: "A checklist applicants can tick off before they start.",
        fields: [
            H("Section text"),
            T("prepare.heading", "Heading", { req: true, max: 60 }),
            A("prepare.lede", "Introduction", { max: 200 }),
            H("Checklist"),
            I("prepare.groups", "Checklist groups", [
                T("title", "Group name", { req: true, max: 50 }),
                L("items", "Things to have ready", { max: 80 }),
            ], { labelKey: "title", blank: { title: "New group", items: [] } }),
            A("prepare.note", "Note under the checklist", { max: 220 }),
        ],
    },
    {
        id: "form", anchor: "#form", label: "Application form", blurb: "Build the form people fill in: steps, questions and choices. Then edit the words around it.",
        fields: [
            H("Section text"),
            T("form.heading", "Heading", { req: true, max: 60 }),
            A("form.lede", "Introduction", { max: 200 }),
            H("The questions"),
            FB("form.steps", "Form steps and questions"),
            H("Words around the form"),
            A("form.consent", "Tick-box sentence at the end", { req: true, max: 220 }),
            T("form.savedText", "“Draft saved” message", { max: 50 }),
            T("form.reviewLabel", "Name of the last step", { req: true, max: 30 }),
            T("form.reviewHint", "Small text under the last step name", { max: 40 }),
            A("form.reviewLede", "Text above the final check", { max: 160, rows: 2 }),
            H("After sending"),
            T("form.success.title", "Thank-you title", { max: 50 }),
            A("form.success.text", "Thank-you text", { max: 220, rows: 2 }),
            T("form.success.again", "“Start another” button", { max: 40 }),
            A("form.fail", "Message if sending fails", { max: 200, rows: 2 }),
            H("Where applications go"),
            T("form.endpoint", "Send applications to (web address)", { help: "Type /api/psb/apply so applications are saved and appear in “Submitted applications”. Leave it empty to test without sending anything." }),
            T("form.fallbackEmail", "Email shown if sending fails", { max: 80 }),
        ],
    },
    {
        id: "closing", anchor: "#cta", label: "Bottom of page", blurb: "The closing message and the floating Apply button.",
        fields: [
            H("Closing message"),
            T("closing.heading", "Heading", { req: true, max: 60 }),
            A("closing.text", "Text", { max: 200 }),
            H("Buttons"),
            I("closing.buttons", "Buttons", [
                T("label", "Button text", { req: true, max: 30 }),
                T("href", "Page it opens", { req: true, help: "For example /contact" }),
                B("primary", "Show as the main (yellow) button"),
            ], { labelKey: "label", blank: { label: "New button", href: "/", primary: false } }),
            H("Floating button"),
            T("floatingButton", "Floating button text", { max: 24 }),
        ],
    },
];

const TONES = { light: "White", dark: "Black", graphite: "Dark grey", yellow: "Yellow" };
const NAMES = { who: "Who can apply", areas: "What you can test", resources: "On site", process: "The process", prepare: "Prepare", form: "Application form" };

/* which part of the live page a path belongs to */
const ROOTS = { hero: "#top", ticker: ".ap-ticker", sections: ".ap-subnav", who: "#who", areas: "#areas", resources: "#resources", howItWorks: "#process", prepare: "#prepare", form: "#form", closing: "#cta", floatingButton: ".ap-fab" };
const TAB_OF = { hero: "top", ticker: "top", sections: "menu", who: "who", areas: "areas", resources: "resources", howItWorks: "process", prepare: "prepare", form: "form", closing: "closing", floatingButton: "closing" };
const SEC_TAB = { top: "top", who: "who", areas: "areas", resources: "resources", process: "process", prepare: "prepare", form: "form", cta: "closing" };

/* application form: question kinds and where choices can come from */
const KINDS = [["text", "Short answer"], ["textarea", "Long answer"], ["email", "Email address"], ["tel", "Phone number"], ["url", "Website link"], ["select", "Dropdown list"], ["single", "Pick one (buttons)"], ["multi", "Pick several (tick boxes)"]];
const KIND_NAME = Object.fromEntries(KINDS);
const SOURCES = [["custom", "I type the choices myself"], ["routes", "Use the “Who can apply” cards"], ["areas", "Use the “What you can test” cards"]];
const CHOICE = ["select", "single", "multi"];

/* ---------- helpers ---------- */
const get = (o, p) => (p ? String(p).split(".").reduce((a, k) => (a == null ? a : a[k]), o) : undefined);
const setIn = (o, p, v) => {
    const [h, ...r] = p.split(".");
    return { ...o, [h]: r.length ? setIn(o[h] ?? {}, r.join("."), v) : v };
};
const empty = (v) => (Array.isArray(v) ? !v.length : !String(v ?? "").trim());
const move = (arr, i, d) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const n = [...arr];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
};
const cleanup = (v) => {
    if (Array.isArray(v)) return (v.every((x) => typeof x === "string") ? v.filter((x) => x.trim()) : v).map(cleanup);
    if (v && typeof v === "object") {
        const o = {};
        Object.keys(v).forEach((k) => { if (k !== "_sync") o[k] = cleanup(v[k]); });
        return o;
    }
    return v;
};
const scan = (fields, src, tab, out, item) => fields.forEach((f) => {
    if (f.t === "title") return;
    const v = item ? src[f.k] : get(src, f.k);
    if (f.req && empty(v)) out.push({ tab, label: f.label });
    if (f.t === "items") (v || []).forEach((it) => scan(f.fields, it, tab, out, true));
    if (f.t === "builder") {
        (v || []).forEach((s, i) => {
            if (empty(s.label)) out.push({ tab, label: `Name of form step ${i + 1}` });
            (s.fields || []).forEach((q) => {
                if (empty(q.label)) out.push({ tab, label: "A question without a name" });
                if (CHOICE.includes(q.type) && (q.source || "custom") === "custom" && !(q.options || []).some((o) => String(o).trim())) out.push({ tab, label: `Choices for “${q.label}”` });
            });
        });
    }
});
const stop = (fn) => (e) => { e.preventDefault(); e.stopPropagation(); fn(); };
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/* split a tab's fields into foldable blocks, one per H(title) */
const groupFields = (fields) => {
    const groups = [];
    let cur = null;
    fields.forEach((f) => {
        if (f.t === "title") { cur = { title: f.label, fields: [] }; groups.push(cur); return; }
        if (!cur) { cur = { title: null, fields: [] }; groups.push(cur); }
        cur.fields.push(f);
    });
    return groups;
};

/* every text box of the editor, so a click on the page can find its box */
const textIndex = (draft) => {
    const out = [];
    const add = (path, v) => { const t = norm(v); if (t) out.push({ path, text: t }); };
    const walk = (fields, src, prefix) => fields.forEach((f) => {
        if (f.t === "title") return;
        const path = prefix ? `${prefix}.${f.k}` : f.k;
        const v = prefix ? src?.[f.k] : get(src, f.k);
        if (f.t === "text" || f.t === "area") add(path, v);
        else if (f.t === "list") (v || []).forEach((x, i) => add(`${path}.${i}`, x));
        else if (f.t === "items") (v || []).forEach((it, i) => walk(f.fields, it, `${path}.${i}`));
        else if (f.t === "builder") {
            (v || []).forEach((s, si) => {
                add(`${path}.${si}.label`, s.label);
                (s.fields || []).forEach((q, qi) => { add(`${path}.${si}.fields.${qi}.label`, q.label); add(`${path}.${si}.fields.${qi}.hint`, q.hint); });
            });
        }
    });
    TABS.forEach((t) => walk(t.fields, draft, ""));
    return out;
};

/* ---------- icons ---------- */
function Icon({ name, size = 16 }) {
    const icons = {
        target: (<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></>),
        external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
        desktop: (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>),
        mobile: (<><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>),
        upload: (<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 20h16" /></>),
        check: <path d="m5 12 5 5 9-10" />,
        close: <path d="M6 6l12 12M18 6 6 18" />,
        inbox: (<><path d="M3 13h5l1 3h6l1-3h5" /><path d="M5 5h14l2 8v6H3v-6z" /></>),
        down: <path d="m6 9 6 6 6-6" />,
        undo: (<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>),
        alert: (<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4M12 17.2v.1" /></>),
        info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.1" /></>),
        send: <path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" />,
        trash: (<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>),
        eye: (<><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
    };
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[name]}
        </svg>
    );
}

/* ==========================================================================
   LIVE PAGE HELPERS (they work inside the preview frame)
========================================================================== */
const PREVIEW_CSS = `
html{scroll-behavior:auto!important}
.ap-rv{opacity:1!important;transform:none!important;transition:none!important}
#psb-hl{position:absolute;z-index:2147483000;pointer-events:none;box-sizing:border-box;border:3px solid #facc15;border-radius:12px;background:rgba(250,204,21,.12);box-shadow:0 0 0 4px rgba(250,204,21,.35),0 10px 30px rgba(0,0,0,.25);transition:left .3s,top .3s,width .3s,height .3s}
#psb-hl::after{content:attr(data-label);position:absolute;left:-3px;bottom:100%;margin-bottom:6px;max-width:340px;padding:4px 10px;border-radius:8px 8px 8px 0;background:#facc15;color:#0a0a0a;font:700 12px/1.3 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#psb-hl[data-pos=below]::after{bottom:auto;top:100%;margin:6px 0 0;border-radius:0 8px 8px 8px}`;

function textHits(root, target) {
    const doc = root.ownerDocument;
    const out = [];
    const w = doc.createTreeWalker(root, 4);
    let n;
    while ((n = w.nextNode())) {
        const el = n.parentElement;
        if (!el || el.closest("script,style,#psb-hl")) continue;
        if (norm(n.nodeValue).includes(target) && el.getClientRects().length) out.push(el);
    }
    return out;
}

/* open the right tab / step on the page first (areas tabs, process steps, form steps) */
async function prep(doc, path) {
    const click = (list, i) => {
        const b = list[i];
        if (b && !b.classList.contains("is-on") && b.getAttribute("aria-selected") !== "true") { b.click(); return true; }
        return false;
    };
    let m;
    if ((m = path.match(/^areas\.items\.(\d+)/))) return click(doc.querySelectorAll(".ap-tabs [role=tab]"), +m[1]);
    if ((m = path.match(/^howItWorks\.steps\.(\d+)/))) return click(doc.querySelectorAll(".ap-track [role=tab]"), +m[1]);
    if (path === "howItWorks.startButton") { const l = doc.querySelectorAll(".ap-track [role=tab]"); return click(l, l.length - 1); }
    const tr = doc.querySelectorAll(".ap-tracker button");
    if ((m = path.match(/^form\.steps\.(\d+)/))) return click(tr, +m[1]);
    if (/^form\.(consent|reviewLede|reviewLabel|reviewHint)/.test(path)) return click(tr, tr.length - 1);
    return false;
}

/* find the exact element on the live page for a path */
function find(doc, info, rendered) {
    const { path, anchor } = info;
    if (path.startsWith("__tab.")) return doc.querySelector(TABS.find((t) => t.id === path.slice(6))?.anchor || "body");
    if (path.startsWith("hero.media")) return doc.querySelector(".ap-hero-media");
    if (path === "hero.highlight") return doc.querySelector(".ap-title");
    const sm = path.match(/^sections\.(\d+)\.(tone|hidden)$/);
    if (sm) return doc.getElementById(get(rendered, `sections.${sm[1]}.id`));

    const root = doc.querySelector(ROOTS[path.split(".")[0]]) || doc.body;
    const raw = get(rendered, path);
    let t = norm(raw && typeof raw === "object" ? "" : raw);
    if (t.length > 50) t = t.slice(0, 50).trim();
    const at = anchor ? norm(get(rendered, anchor)).slice(0, 50).trim() : "";

    if (at) {
        const anchors = textHits(root, at);
        for (const a of anchors) {
            let up = a;
            while (up && up !== root.parentElement) {
                if (t && textHits(up, t).length) return textHits(up, t)[0];
                up = up.parentElement;
            }
        }
        if (anchors[0]) return anchors[0];
    }
    const hit = t ? textHits(root, t)[0] : null;
    return hit || (root !== doc.body ? root : null);
}

function paint(doc, win, el, label) {
    let b = doc.getElementById("psb-hl");
    if (!b) { b = doc.createElement("div"); b.id = "psb-hl"; doc.body.appendChild(b); }
    if (!el) { b.style.display = "none"; return; }
    const r = el.getBoundingClientRect();
    const pad = 6;
    const top = r.top + win.scrollY - pad;
    Object.assign(b.style, { display: "block", left: `${Math.max(0, r.left + win.scrollX - pad)}px`, top: `${top}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    b.setAttribute("data-label", label);
    b.setAttribute("data-pos", top < 36 ? "below" : "above");
}

/* ==========================================================================
   SHARED CONTEXT (what the boxes tell the preview)
========================================================================== */
const Ctx = createContext({ draft: {}, focus: () => {}, blur: () => {}, upload: async () => "", notify: () => {} });

/* ---------- small controls ---------- */
function Mv({ i, n, onMove, onDel }) {
    return (
        <span className="psbc-mini">
            <button type="button" onClick={stop(() => onMove(-1))} disabled={i === 0} aria-label="Move up" title="Move up">↑</button>
            <button type="button" onClick={stop(() => onMove(1))} disabled={i === n - 1} aria-label="Move down" title="Move down">↓</button>
            {onDel && <button type="button" className="is-del" onClick={stop(onDel)} aria-label="Remove" title="Remove">×</button>}
        </span>
    );
}

/* A foldable group of fields. Opens by itself when something inside it needs fixing. */
function Block({ title, text, first, bad, onOpen, children }) {
    const [forced] = useState(bad > 0);
    return (
        <details className="psbc-block" open={first || forced ? true : undefined}>
            <summary onClick={onOpen}>
                <span className="psbc-block-title">
                    <strong>{title}</strong>
                    {text && <small>{text}</small>}
                </span>
                {bad > 0 && <span className="psbc-badge">{bad}</span>}
                <span className="psbc-chevron"><Icon name="down" size={16} /></span>
            </summary>
            <div className="psbc-block-body">{children}</div>
        </details>
    );
}

function ListEd({ f, v = [], onChange, path, anchor }) {
    const { focus, blur } = useContext(Ctx);
    const set = (i, x) => onChange(v.map((y, j) => (j === i ? x : y)));
    return (
        <div className="psbc-list">
            {v.map((x, i) => (
                <div className="psbc-row" key={i} data-path={`${path}.${i}`}>
                    <input value={x} maxLength={f.max} onChange={(e) => set(i, e.target.value)} onFocus={() => focus(`${path}.${i}`, `${f.label} ${i + 1}`, anchor)} onBlur={blur} aria-label={`${f.label} ${i + 1}`} />
                    <Mv i={i} n={v.length} onMove={(d) => onChange(move(v, i, d))} onDel={() => onChange(v.filter((_, j) => j !== i))} />
                </div>
            ))}
            <button type="button" className="psbc-add" onClick={() => onChange([...v, ""])}>+ Add a line</button>
        </div>
    );
}

function ItemsEd({ f, v = [], onChange, path }) {
    const { focus } = useContext(Ctx);
    const [fresh, setFresh] = useState(-1);
    const upd = (i, k, val) => onChange(v.map((it, j) => {
        if (j !== i) return it;
        const n = { ...it, [k]: val };
        if (f.syncValue && it._sync && k === "title") n.value = val;
        return n;
    }));
    const add = () => { onChange([...v, { ...f.blank, ...(f.syncValue ? { _sync: true } : {}) }]); setFresh(v.length); };
    return (
        <div className="psbc-items">
            {v.map((it, i) => (
                <details className="psbc-item" key={i} open={i === 0 || i === fresh}>
                    <summary onClick={() => focus(`${path}.${i}.${f.labelKey}`, it[f.labelKey] || f.label)}>
                        <span className="psbc-num">{i + 1}</span>
                        <b>{it[f.labelKey] || "Untitled"}</b>
                        <Mv i={i} n={v.length} onMove={(d) => onChange(move(v, i, d))} onDel={() => window.confirm("Remove this card?") && onChange(v.filter((_, j) => j !== i))} />
                    </summary>
                    <div className="psbc-item-body">
                        {f.fields.map((sf) => (
                            <Field key={sf.k} f={sf} value={it[sf.k]} onChange={(val) => upd(i, sf.k, val)} path={`${path}.${i}.${sf.k}`} anchor={`${path}.${i}.${f.labelKey}`} />
                        ))}
                    </div>
                </details>
            ))}
            <button type="button" className="psbc-add" onClick={add}>+ Add {f.label.toLowerCase().replace(/s$/, "")}</button>
        </div>
    );
}

/* ---------- background picture / video ---------- */
function MediaSlot({ title, help, url, video, accept, busy, onUrl, onFile, hasOriginal }) {
    return (
        <div className="psbc-slot">
            <div className="psbc-thumb">
                {url ? (video ? <video src={url} muted loop autoPlay playsInline /> : <img src={url} alt="" />) : <span>{hasOriginal ? "Using the original photo" : "Nothing chosen yet"}</span>}
            </div>
            <div className="psbc-slot-body">
                <b>{title}</b>
                {help && <small>{help}</small>}
                <div className="psbc-slot-btns">
                    <label className="psbc-btn is-ink psbc-up">
                        <input type="file" accept={accept} className="psbc-file" onChange={onFile} disabled={!!busy} />
                        {busy ? "Uploading…" : "Upload from computer"}
                    </label>
                    {url && <button type="button" className="psbc-btn" onClick={() => onUrl("")}>{hasOriginal ? "Use the original" : "Remove"}</button>}
                </div>
                <input className="psbc-url" value={url && !url.startsWith("blob:") && !url.startsWith("data:") ? url : ""} onChange={(e) => onUrl(e.target.value.trim())} placeholder="…or paste a link here" aria-label={`${title} link`} />
            </div>
        </div>
    );
}

function MediaEd({ v, onChange, path, label }) {
    const { upload, focus, blur, notify } = useContext(Ctx);
    const m = { type: "image", image: "", video: "", poster: "", overlay: 0, ...v };
    const [busy, setBusy] = useState("");
    const set = (p) => onChange({ ...m, ...p });
    const pick = async (e, key, kind) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file) return;
        setBusy(key);
        try { set({ [key]: await upload(file, kind) }); } catch (err) { notify(err.message || "The upload did not work. You can paste a link instead.", "error"); }
        setBusy("");
    };
    return (
        <div className="psbc-media" onFocus={() => focus(path, label)} onBlur={blur}>
            <div className="psbc-seg" role="group" aria-label="Background type">
                <button type="button" className={m.type === "image" ? "is-on" : ""} onClick={() => set({ type: "image" })}>Picture</button>
                <button type="button" className={m.type === "video" ? "is-on" : ""} onClick={() => set({ type: "video" })}>Video</button>
            </div>
            {m.type === "image" ? (
                <MediaSlot title="Background picture" help="A wide picture works best (at least 1600 px). Max 8 MB." url={m.image} accept="image/*" hasOriginal busy={busy === "image"} onUrl={(u) => set({ image: u })} onFile={(e) => pick(e, "image", "image")} />
            ) : (
                <>
                    <MediaSlot title="Background video" help="MP4 or WebM, short and silent works best. Max 60 MB." url={m.video} video accept="video/mp4,video/webm" busy={busy === "video"} onUrl={(u) => set({ video: u })} onFile={(e) => pick(e, "video", "video")} />
                    <MediaSlot title="Cover picture (optional)" help="Shown while the video loads and on phones that block autoplay." url={m.poster} accept="image/*" busy={busy === "poster"} onUrl={(u) => set({ poster: u })} onFile={(e) => pick(e, "poster", "image")} />
                </>
            )}
            <label className="psbc-range">
                <span><b>How dark should the shade be?</b><em>{m.overlay}%</em></span>
                <input type="range" min="0" max="80" step="5" value={m.overlay} onChange={(e) => set({ overlay: Number(e.target.value) })} />
                <small>A darker shade makes the white title easier to read on a bright picture.</small>
            </label>
        </div>
    );
}

/* ---------- application form builder ---------- */
function QuestionEd({ q, i, n, p, onChange, onMove, onDel, open }) {
    const { focus } = useContext(Ctx);
    const set = (x) => onChange({ ...q, ...x });
    const choice = CHOICE.includes(q.type);
    const textual = ["text", "textarea", "email", "tel", "url"].includes(q.type);
    const retype = (type) => set({ type, ...(CHOICE.includes(type) && !(q.options || []).length ? { options: ["Option 1", "Option 2"], source: q.source || "custom" } : {}) });
    return (
        <details className="psbc-item psbc-q" open={open}>
            <summary onClick={() => focus(`${p}.label`, q.label || "Question")}>
                <span className="psbc-num">{i + 1}</span>
                <b>{q.label || "Untitled question"}</b>
                <i className="psbc-chip">{KIND_NAME[q.type] || q.type}</i>
                {q.req && <i className="psbc-chip is-req">Required</i>}
                <Mv i={i} n={n} onMove={onMove} onDel={onDel} />
            </summary>
            <div className="psbc-item-body">
                <Field f={T("label", "Question", { req: true, max: 90 })} value={q.label} onChange={(x) => set({ label: x })} path={`${p}.label`} anchor={`${p}.label`} />
                <Field f={S("type", "Type of answer", KINDS)} value={q.type} onChange={retype} path={`${p}.type`} anchor={`${p}.label`} />
                <Field f={B("req", "People must answer this question")} value={q.req} onChange={(x) => set({ req: x })} path={`${p}.req`} anchor={`${p}.label`} />
                {!choice || q.type === "select" ? <Field f={B("half", "Show it next to the following question (half width)")} value={q.half} onChange={(x) => set({ half: x })} path={`${p}.half`} anchor={`${p}.label`} /> : null}
                <Field f={T("hint", "Help text under the question", { max: 140 })} value={q.hint} onChange={(x) => set({ hint: x })} path={`${p}.hint`} anchor={`${p}.label`} />
                {textual && <Field f={T("placeholder", "Grey example text inside the box", { max: 60 })} value={q.placeholder} onChange={(x) => set({ placeholder: x })} path={`${p}.placeholder`} anchor={`${p}.label`} />}
                {choice && (
                    <>
                        <Field f={S("source", "Where do the choices come from?", SOURCES)} value={q.source || "custom"} onChange={(x) => set({ source: x })} path={`${p}.source`} anchor={`${p}.label`} />
                        {(q.source || "custom") === "custom" && <Field f={L("options", "Choices", { max: 80 })} value={q.options || []} onChange={(x) => set({ options: x })} path={`${p}.options`} anchor={`${p}.label`} />}
                    </>
                )}
                <details className="psbc-adv">
                    <summary>More options</summary>
                    {["text", "textarea"].includes(q.type) && (
                        <>
                            <Field f={N("min", "Least characters allowed", { help: "0 means no minimum." })} value={q.min} onChange={(x) => set({ min: x })} path={`${p}.min`} anchor={`${p}.label`} />
                            <Field f={N("max", "Most characters allowed", { help: "0 means no limit." })} value={q.max} onChange={(x) => set({ max: x })} path={`${p}.max`} anchor={`${p}.label`} />
                        </>
                    )}
                    <Field f={T("msg", "Message when the answer is missing", { max: 120 })} value={q.msg} onChange={(x) => set({ msg: x })} path={`${p}.msg`} anchor={`${p}.label`} />
                </details>
            </div>
        </details>
    );
}

function FormEd({ v = [], onChange, path }) {
    const { focus } = useContext(Ctx);
    const [fresh, setFresh] = useState("");
    const [kinds, setKinds] = useState({});
    const setStep = (i, p) => onChange(v.map((s, j) => (j === i ? { ...s, ...p } : s)));
    const addStep = () => { const s = { id: uid("step"), label: "New step", hint: "", fields: [] }; onChange([...v, s]); setFresh(s.id); };
    const addQ = (i) => {
        const type = kinds[v[i].id] || "text";
        const q = { key: uid("q"), type, label: "New question", req: false, half: false, hint: "", placeholder: "", ...(CHOICE.includes(type) ? { source: "custom", options: ["Option 1", "Option 2"] } : {}) };
        setStep(i, { fields: [...(v[i].fields || []), q] });
        setFresh(q.key);
    };
    return (
        <div className="psbc-items psbc-builder">
            <p className="psbc-tip"><Icon name="info" size={16} /><span>Each step is one page of the form. A last step called “Review” is added for you, where people check their answers and tick the box.</span></p>
            {v.map((s, i) => {
                const sp = `${path}.${i}`;
                const qs = s.fields || [];
                return (
                    <details className="psbc-item psbc-step" key={s.id} open={i === 0 || fresh === s.id}>
                        <summary onClick={() => focus(`${sp}.label`, s.label || "Form step")}>
                            <span className="psbc-num">{i + 1}</span>
                            <b>{s.label || "Untitled step"}</b>
                            <i className="psbc-chip">{qs.length} question{qs.length === 1 ? "" : "s"}</i>
                            <Mv i={i} n={v.length} onMove={(d) => onChange(move(v, i, d))} onDel={() => window.confirm(`Remove the step “${s.label}” and its ${qs.length} question(s)?`) && onChange(v.filter((_, j) => j !== i))} />
                        </summary>
                        <div className="psbc-item-body">
                            <Field f={T("label", "Step name", { req: true, max: 30 })} value={s.label} onChange={(x) => setStep(i, { label: x })} path={`${sp}.label`} anchor={`${sp}.label`} />
                            <Field f={T("hint", "Small text under the step name", { max: 40 })} value={s.hint} onChange={(x) => setStep(i, { hint: x })} path={`${sp}.hint`} anchor={`${sp}.label`} />
                            <h4 className="psbc-h4">Questions in this step</h4>
                            {qs.length === 0 && <p className="psbc-empty">No questions yet. Pick a type below and press “Add question”.</p>}
                            {qs.map((q, qi) => (
                                <QuestionEd
                                    key={q.key} q={q} i={qi} n={qs.length} p={`${sp}.fields.${qi}`} open={fresh === q.key}
                                    onChange={(nq) => setStep(i, { fields: qs.map((x, j) => (j === qi ? nq : x)) })}
                                    onMove={(d) => setStep(i, { fields: move(qs, qi, d) })}
                                    onDel={() => window.confirm(`Remove the question “${q.label}”?`) && setStep(i, { fields: qs.filter((_, j) => j !== qi) })}
                                />
                            ))}
                            <div className="psbc-addq">
                                <select value={kinds[s.id] || "text"} onChange={(e) => setKinds({ ...kinds, [s.id]: e.target.value })} aria-label="Type of the new question">
                                    {KINDS.map(([val, l]) => <option key={val} value={val}>{l}</option>)}
                                </select>
                                <button type="button" className="psbc-add" onClick={() => addQ(i)}>+ Add question</button>
                            </div>
                        </div>
                    </details>
                );
            })}
            <button type="button" className="psbc-add" onClick={addStep}>+ Add a step</button>
        </div>
    );
}

/* ---------- one box (any type) ---------- */
function Field({ f, value, onChange, path: p, anchor, top }) {
    const { draft, focus, blur } = useContext(Ctx);
    if (f.t === "title") return <h4 className="psbc-h4">{f.label}</h4>;
    const path = p || f.k;
    const bad = f.req && empty(value);
    const orig = top ? get(defaultContent, f.k) : undefined;
    const edited = top && JSON.stringify(orig) !== JSON.stringify(value ?? (f.t === "bool" ? false : ""));
    const v = value ?? (f.t === "bool" ? false : "");
    const fo = { onFocus: () => focus(path, f.label, anchor), onBlur: blur };
    const pair = (o) => (Array.isArray(o) ? o : [o, o]);
    let ctl;
    if (f.t === "text") ctl = <input value={v} maxLength={f.max} onChange={(e) => onChange(e.target.value)} {...fo} />;
    else if (f.t === "num") ctl = <input type="number" min="0" value={v || ""} placeholder="0" onChange={(e) => onChange(Number(e.target.value) || 0)} {...fo} />;
    else if (f.t === "area") ctl = <textarea rows={f.rows} value={v} maxLength={f.max} onChange={(e) => onChange(e.target.value)} {...fo} />;
    else if (f.t === "select" || f.t === "pick") {
        const opts = (f.t === "pick" ? get(draft, f.from) || [] : f.opts).map(pair);
        const all = opts.some(([val]) => val === v) || !v ? opts : [...opts, [v, v]];
        ctl = <select value={v} onChange={(e) => onChange(e.target.value)} {...fo}>{all.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select>;
    } else if (f.t === "bool") {
        ctl = <span className="psbc-switch"><input type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} {...fo} /><i aria-hidden="true" /></span>;
    } else if (f.t === "list") ctl = <ListEd f={f} v={v || []} onChange={onChange} path={path} anchor={anchor} />;
    else if (f.t === "items") ctl = <ItemsEd f={f} v={v || []} onChange={onChange} path={path} />;
    else if (f.t === "media") ctl = <MediaEd v={value} onChange={onChange} path={path} label={f.label} />;
    else if (f.t === "builder") ctl = <FormEd v={value || []} onChange={onChange} path={path} />;

    const Wrap = ["text", "num", "area", "select", "pick", "bool"].includes(f.t) ? "label" : "div";
    return (
        <Wrap className={`psbc-f ${bad ? "is-bad" : ""} ${f.t === "bool" ? "is-bool" : ""}`} data-path={path}>
            <span className="psbc-labrow">
                <span className="psbc-lab">{f.label}{f.req && <b aria-hidden="true"> *</b>}</span>
                {f.max && (f.t === "text" || f.t === "area") && <em className="psbc-count">{String(v).length}/{f.max}</em>}
                {edited && <button type="button" className="psbc-reset" onClick={(e) => { e.preventDefault(); onChange(orig); }}>Back to starting text</button>}
            </span>
            {ctl}
            {bad ? <small className="psbc-need" role="alert"><Icon name="alert" size={13} /> This cannot be empty.</small> : f.help && <small>{f.help}</small>}
        </Wrap>
    );
}

function MenuEd({ draft, set }) {
    const { focus, blur } = useContext(Ctx);
    const s = draft.sections;
    const upd = (i, p) => set("sections", s.map((x, j) => (j === i ? { ...x, ...p } : x)));
    return (
        <div className="psbc-menu">
            {s.map((x, i) => (
                <div className={`psbc-mrow ${x.hidden ? "is-off" : ""}`} key={x.id} data-path={`sections.${i}.label`}>
                    <label className="psbc-switch" title={x.hidden ? "Hidden. Switch on to show it." : "Shown on the page"}>
                        <input type="checkbox" checked={!x.hidden} onChange={(e) => upd(i, { hidden: !e.target.checked })} onFocus={() => focus(`sections.${i}.hidden`, NAMES[x.id] || x.id)} onBlur={blur} aria-label={`Show ${NAMES[x.id] || x.id}`} />
                        <i aria-hidden="true" />
                    </label>
                    <div className="psbc-mname">
                        <input value={x.label} maxLength={30} onChange={(e) => upd(i, { label: e.target.value })} onFocus={() => focus(`sections.${i}.label`, "Menu name")} onBlur={blur} aria-label="Menu name" />
                        <small>{NAMES[x.id] || x.id}{x.hidden ? " · hidden" : ""}</small>
                    </div>
                    <select value={x.tone} onChange={(e) => upd(i, { tone: e.target.value })} onFocus={() => focus(`sections.${i}.tone`, "Block colour")} onBlur={blur} aria-label="Colour">
                        {Object.entries(TONES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                    <Mv i={i} n={s.length} onMove={(d) => set("sections", move(s, i, d))} />
                </div>
            ))}
            <p className="psbc-tip"><Icon name="info" size={16} /><span>The form block is where the Apply buttons lead. If you hide it, the Apply buttons disappear from the page.</span></p>
        </div>
    );
}

/* ==========================================================================
   LIVE PREVIEW: the real Apply page in a frame, showing the draft.
   Two frames take turns, so the page never flashes while it refreshes.
========================================================================== */
function LivePreview({ draft, focusInfo, phone, liveUrl, onPick }) {
    const stage = useRef(null);
    const f0 = useRef(null);
    const f1 = useRef(null);
    const frames = [f0, f1];
    const frontRef = useRef(0);
    const rendered = useRef(null);
    const seq = useRef(0);
    const hl = useRef(0);
    const first = useRef(true);
    const pickRef = useRef(onPick);
    pickRef.current = onPick;

    const [front, setFront] = useState(0);
    const [busy, setBusy] = useState(true);
    const [failed, setFailed] = useState(false);
    const [box, setBox] = useState({ w: 640, h: 640 });

    useEffect(() => {
        const el = stage.current;
        if (!el || !("ResizeObserver" in window)) return undefined;
        const ro = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width > 50 && height > 50) setBox({ w: width, h: height }); });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const vw = phone ? 390 : 1280;
    const scale = Math.min(1, (box.w - 4) / vw);

    const highlight = useCallback(async (info) => {
        const my = ++hl.current;
        const f = frames[frontRef.current].current;
        const doc = f && f.contentDocument;
        const win = f && f.contentWindow;
        if (!doc || !win || !doc.querySelector(".ap")) return;
        if (!info) { paint(doc, win, null); return; }
        const snap = rendered.current;
        if (await prep(doc, info.path)) await wait(320);
        if (my !== hl.current) return;
        const el = find(doc, info, snap);
        if (!el) { paint(doc, win, null); return; }
        paint(doc, win, el, info.label);
        const r = el.getBoundingClientRect();
        const target = r.height > win.innerHeight * 0.8 ? r.top + win.scrollY - 90 : r.top + win.scrollY - (win.innerHeight - r.height) / 2;
        win.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
        [500, 1100].forEach((ms) => setTimeout(() => { if (my === hl.current) paint(doc, win, el, info.label); }, ms));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const swap = useCallback((back, snap) => {
        frontRef.current = back;
        rendered.current = snap;
        setFront(back);
        setBusy(false);
        setFailed(false);
        first.current = false;
    }, []);

    /* refresh: load the draft into the hidden frame, then show it */
    useEffect(() => {
        const t = setTimeout(() => {
            const snap = cleanup(draft);
            try { window.localStorage.setItem(PREVIEW_KEY, JSON.stringify(snap)); } catch (e) { /* storage blocked */ }
            const back = first.current ? 0 : (frontRef.current === 0 ? 1 : 0);
            const f = frames[back].current;
            if (!f) return;
            const id = ++seq.current;
            setBusy(true);

            const finish = async () => {
                const doc = f.contentDocument;
                const win = f.contentWindow;
                const st = doc.createElement("style");
                st.textContent = PREVIEW_CSS;
                doc.head.appendChild(st);
                win.fetch = async () => ({ ok: true, json: async () => ({}) }); /* the preview never sends a real application */
                doc.addEventListener("click", (e) => {
                    if (e.target.closest && e.target.closest("a[href]")) e.preventDefault();
                    pickRef.current(e.target);
                }, true);
                const old = frames[frontRef.current].current;
                const y = first.current ? 0 : (old && old.contentWindow ? old.contentWindow.scrollY : 0);
                win.scrollTo(0, y);
                await wait(280);
                if (id !== seq.current) return;
                win.scrollTo(0, y);
                swap(back, snap);
                highlight(infoRef.current);
            };

            f.onload = () => {
                let tries = 0;
                const tick = () => {
                    if (id !== seq.current) return;
                    const d = f.contentDocument;
                    if (d && d.querySelector(".ap")) { finish(); return; }
                    if (++tries > 150) { setBusy(false); setFailed(true); return; }
                    setTimeout(tick, 80);
                };
                tick();
            };
            f.src = `${liveUrl}${liveUrl.includes("?") ? "&" : "?"}psb-preview=1&_=${Date.now()}`;
        }, first.current ? 0 : 700);
        return () => clearTimeout(t);
    }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

    const infoRef = useRef(focusInfo);
    infoRef.current = focusInfo;
    useEffect(() => { highlight(focusInfo); }, [focusInfo]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { const t = setTimeout(() => highlight(infoRef.current), 600); return () => clearTimeout(t); }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="psbc-stage" ref={stage}>
            <div className="psbc-device" style={{ width: vw * scale, height: box.h }}>
                {[0, 1].map((i) => (
                    <iframe
                        key={i} ref={frames[i]} title={`Live preview ${i + 1}`}
                        className={`psbc-frame ${front === i ? "is-front" : ""}`}
                        style={{ width: vw, height: box.h / scale, transform: `scale(${scale})` }}
                    />
                ))}
            </div>
            {busy && <div className="psbc-loading" role="status"><span className="psbc-spinner" aria-hidden="true" />{first.current ? "Opening the real Apply page…" : "Updating…"}</div>}
            {failed && <p className="psbc-failed" role="alert"><strong>The Apply page did not answer.</strong><span>Check that <code>{liveUrl}</code> works, then reload this editor.</span></p>}
        </div>
    );
}

/* ==========================================================================
   SUBMITTED APPLICATIONS (the second view of this page)
========================================================================== */
const STATUS = {
    new: { label: "New", help: "waiting for a first reply" },
    contacted: { label: "Contacted", help: "someone is in touch" },
    approved: { label: "Approved", help: "accepted to take part" },
    rejected: { label: "Rejected", help: "not taken forward" },
};
const human = (k) => k.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const when = (d) => new Date(d).toLocaleString("en-MY", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const val = (v) => (Array.isArray(v) ? v.join(", ") : String(v ?? ""));

/* shown only in sample mode, so you can see how the inbox looks */
const DEMO = [
    { id: -1, reference: "PAS-261114-AB12", status: "new", applicant_name: "Aisha Rahman", organisation: "Northern Drone Works", email: "aisha@example.com", route: "Industry testing & demonstration", notes: "", created_at: new Date().toISOString(), answers: { type: "Industry / company", org: "Northern Drone Works", name: "Aisha Rahman", email: "aisha@example.com", title: "Cargo drone trial", desc: "Example application. Real ones appear here once the server is connected.", areas: ["Cargo logistics operations"] } },
    { id: -2, reference: "PAS-261112-K7QD", status: "contacted", applicant_name: "Dr. Lim Wei", organisation: "Example University", email: "lim@example.com", route: "Research & innovation", notes: "Called on Monday.", created_at: new Date(Date.now() - 172800000).toISOString(), answers: { type: "University / research", org: "Example University", name: "Dr. Lim Wei", email: "lim@example.com", title: "Flight data study", desc: "Example application." } },
];

/* ready-made email messages the admin can pick and edit before sending */
const TEMPLATES = [
    ["Received", "We received your application {ref}",
        "Hello {name},\n\nThank you for applying to the sandbox. We have received your application ({ref}) and our team is reviewing it.\n\nWe will contact you again within 5 working days.\n\nBest regards,\nPSB Team"],
    ["Need more info", "More information needed for {ref}",
        "Hello {name},\n\nThank you for your application ({ref}). Before we can continue, we need a little more information:\n\n- \n\nPlease reply to this email with the details.\n\nBest regards,\nPSB Team"],
    ["Approved", "Your application {ref} is approved",
        "Hello {name},\n\nGood news! Your application ({ref}) has been approved.\n\nOur team will contact you about the next steps and available dates.\n\nBest regards,\nPSB Team"],
    ["Not approved", "Update on your application {ref}",
        "Hello {name},\n\nThank you for your interest. After careful review, we are unable to approve your application ({ref}) at this time.\n\nYou are welcome to apply again in the future.\n\nBest regards,\nPSB Team"],
];
const fill = (s, a) => s.replace(/{name}/g, a.applicant_name || "there").replace(/{ref}/g, a.reference || "");

function Inbox({ items, labels, sample, exportHref, onSave, onDelete, onReply }) {
    const [q, setQ] = useState("");
    const [st, setSt] = useState("all");
    const [openId, setOpenId] = useState(null);
    const [notes, setNotes] = useState("");
    const [reply, setReply] = useState(false);
    const [subject, setSubject] = useState("");
    const [body, setBody] = useState("");
    const [sending, setSending] = useState(false);

    const counts = useMemo(() => {
        const c = { all: items.length };
        Object.keys(STATUS).forEach((k) => { c[k] = items.filter((a) => a.status === k).length; });
        return c;
    }, [items]);
    const shown = useMemo(() => {
        const t = q.trim().toLowerCase();
        return items.filter((a) => (st === "all" || a.status === st) && (!t || [a.reference, a.applicant_name, a.organisation, a.email, JSON.stringify(a.answers)].join(" ").toLowerCase().includes(t)));
    }, [items, q, st]);
    const cur = items.find((a) => a.id === openId);

    const open = (a) => {
        setOpenId(a.id); setNotes(a.notes || ""); setReply(false);
        setSubject(`Your sandbox application ${a.reference}`); setBody("");
    };
    const useTemplate = ([, s, b]) => { setSubject(fill(s, cur)); setBody(fill(b, cur)); };
    const send = async () => {
        if (!subject.trim() || !body.trim()) return;
        setSending(true);
        await onReply(cur, { subject: subject.trim(), message: body });
        setSending(false);
        setReply(false); setBody("");
    };

    return (
        <div className="psbc-in">
            {sample && <p className="psbc-note"><Icon name="alert" size={16} /><span>Sample data: these are example applications. Real ones show up here once the server is connected.</span></p>}

            <div className="psbc-stats">
                {Object.entries(STATUS).map(([k, s]) => (
                    <button key={k} type="button" className={`psbc-stat ${k === "new" ? "is-primary" : ""} ${st === k ? "is-selected" : ""}`} aria-pressed={st === k} onClick={() => setSt(st === k ? "all" : k)}>
                        <span className="psbc-stat-top">{s.label}<Icon name="inbox" size={16} /></span>
                        <strong>{counts[k]}</strong>
                        <small>{s.help}</small>
                    </button>
                ))}
            </div>

            <section className="psbc-card psbc-inbox">
                <header className="psbc-head">
                    <div>
                        <h3>Submitted applications</h3>
                        <p className="psbc-sub-line">{shown.length} application{shown.length === 1 ? "" : "s"}{st !== "all" || q ? " match your filters" : " in total"}. Click one to read and reply.</p>
                    </div>
                    {!sample && <a className="psbc-btn-small" href={exportHref}>Export CSV</a>}
                </header>

                <div className="psbc-toolbar">
                    <label className="psbc-search">
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, organisation, email or reference" aria-label="Search applications" />
                    </label>
                    {(st !== "all" || q) && <button type="button" className="psbc-clear" onClick={() => { setQ(""); setSt("all"); }}>Clear filters</button>}
                </div>

                <div className="psbc-in-split">
                    <div className="psbc-in-list">
                        {items.length === 0 && (
                            <div className="psbc-in-empty">
                                <h3>No applications yet</h3>
                                <p>When someone sends the Apply form, it shows up here. If you expect some, open the “Application form” tab and check that “Send applications to” says <b>/api/psb/apply</b>.</p>
                            </div>
                        )}
                        {items.length > 0 && shown.length === 0 && <div className="psbc-in-empty"><p>Nothing matches. Try a different word or status.</p></div>}
                        {shown.map((a) => (
                            <button type="button" key={a.id} className={`psbc-in-row is-${a.status} ${openId === a.id ? "is-on" : ""}`} onClick={() => open(a)}>
                                <span className="psbc-in-line">
                                    <span className="psbc-in-who">
                                        <b>{a.organisation || a.applicant_name || "No name"}</b>
                                        <small>{a.applicant_name}{a.applicant_name && a.route ? " · " : ""}{a.route}</small>
                                    </span>
                                    <span className={`psbc-pill is-${a.status}`}>{STATUS[a.status]?.label || a.status}</span>
                                </span>
                                <span className="psbc-in-meta">
                                    <em>{a.reference}</em>
                                    <span>{when(a.created_at)}</span>
                                    {a.last_reply_at && <span className="psbc-in-replied"><Icon name="send" size={12} /> Replied</span>}
                                </span>
                            </button>
                        ))}
                    </div>

                    <aside className="psbc-in-detail" aria-live="polite">
                        {!cur ? <p className="psbc-in-hint">Pick an application on the left to read it and reply.</p> : (
                            <>
                                <div className="psbc-in-dhead">
                                    <div>
                                        <h3>{cur.organisation || cur.applicant_name || "Application"}</h3>
                                        <small>{cur.reference} · {when(cur.created_at)}</small>
                                    </div>
                                    <button type="button" className="psbc-iconbtn" onClick={() => setOpenId(null)} aria-label="Close"><Icon name="close" size={16} /></button>
                                </div>

                                <p className="psbc-in-sub">Status</p>
                                <div className="psbc-in-status" role="group" aria-label="Status">
                                    {Object.entries(STATUS).map(([k, s]) => (
                                        <button key={k} type="button" className={cur.status === k ? "is-on" : ""} onClick={() => onSave(cur, { status: k })}>{s.label}</button>
                                    ))}
                                </div>

                                {cur.email && !reply && (
                                    <div className="psbc-in-actions">
                                        <button type="button" className="psbc-btn-dark" onClick={() => setReply(true)}><span className="psbc-btn-icon"><Icon name="send" size={15} /></span> Reply by email</button>
                                        <a className="psbc-btn-outline" href={`mailto:${cur.email}?subject=${encodeURIComponent(subject)}`}>Open in my email app</a>
                                    </div>
                                )}
                                {!cur.email && <p className="psbc-note"><Icon name="alert" size={16} /><span>This applicant did not give an email address, so you cannot reply by email.</span></p>}
                                {cur.last_reply_at && !reply && <p className="psbc-reply-ok"><Icon name="check" size={14} /> Last reply sent {when(cur.last_reply_at)}</p>}

                                {reply && (
                                    <div className="psbc-reply">
                                        <h4>Reply by email</h4>
                                        <p className="psbc-reply-to"><b>To:</b>{cur.applicant_name ? `${cur.applicant_name} · ` : ""}{cur.email}</p>
                                        <div className="psbc-reply-tpl" role="group" aria-label="Ready-made messages">
                                            {TEMPLATES.map((t) => <button type="button" key={t[0]} onClick={() => useTemplate(t)}>{t[0]}</button>)}
                                        </div>
                                        <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} /></label>
                                        <label>Message<textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message, or pick a ready-made one above." /></label>
                                        <div className="psbc-reply-btns">
                                            <button type="button" className="psbc-btn-dark" onClick={send} disabled={sending || !subject.trim() || !body.trim()}>{sending ? "Sending…" : "Send email"}</button>
                                            <button type="button" className="psbc-btn-outline" onClick={() => setReply(false)} disabled={sending}>Cancel</button>
                                        </div>
                                    </div>
                                )}

                                <p className="psbc-in-sub">Their answers</p>
                                <dl className="psbc-in-answers">
                                    {Object.entries(cur.answers || {}).filter(([, v]) => val(v).trim()).map(([k, v]) => (
                                        <div key={k}><dt>{labels[k] || human(k)}</dt><dd>{val(v)}</dd></div>
                                    ))}
                                </dl>

                                <label className="psbc-in-notes">
                                    <span>Notes for the team (visitors never see this)</span>
                                    <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
                                </label>
                                <div className="psbc-in-actions">
                                    <button type="button" className="psbc-btn-outline" onClick={() => onSave(cur, { notes })}>Save notes</button>
                                    <button type="button" className="psbc-btn-danger is-quiet" onClick={() => { if (window.confirm(`Delete application ${cur.reference}? This cannot be undone.`)) { onDelete(cur); setOpenId(null); } }}><Icon name="trash" size={15} /> Delete</button>
                                </div>
                            </>
                        )}
                    </aside>
                </div>
            </section>
        </div>
    );
}

const STEPS = [
    ["Pick a block", "Use the numbered tabs, or click any text on the page on the right."],
    ["Click a box and type", "The real page jumps to that spot and lights it up."],
    ["Press Publish", "Visitors see nothing new until you do."],
];

/* ==========================================================================
   PAGE
========================================================================== */
export default function AdminApplication() {
    const { props } = usePage();
    const isSample = !("applyContent" in props);
    const url = PSB_ROUTES.applyContent || "/admin/psb/apply-content";
    const mediaUrl = PSB_ROUTES.applyMedia || "/admin/psb/apply-media";
    const liveUrl = PSB_ROUTES.applyPage || "/apply";
    const SUB = PSB_ROUTES.applySubmissions || "/admin/psb/applications/submissions";

    const [published, setPublished] = useState(() => mergeContent(props.applyContent));
    const [draft, setDraft] = useState(() => {
        try { const r = window.localStorage.getItem(KEY); if (r) return mergeContent(JSON.parse(r)); } catch (e) { /* storage blocked */ }
        return mergeContent(props.applyContent);
    });
    const [tabId, setTabId] = useState("top");
    const [view, setView] = useState("edit");
    const [phone, setPhone] = useState(false);
    const [toast, setToast] = useState(null);
    const [saving, setSaving] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [savedAt, setSavedAt] = useState(null);
    const [focusInfo, setFocusInfo] = useState(null);
    const [mode, setMode] = useState("edit"); /* edit | inbox */
    const subsSample = !("applications" in props);
    const [subs, setSubs] = useState(() => (subsSample ? DEMO : props.applications || []));
    useEffect(() => { if (!subsSample) setSubs(props.applications || []); }, [props.applications]); // eslint-disable-line react-hooks/exhaustive-deps
    const [guide, setGuide] = useState(() => { try { return window.localStorage.getItem(GUIDE) !== "off"; } catch (e) { return true; } });
    const past = useRef({ list: [], t: 0 });
    const blurT = useRef(0);
    const editRef = useRef(null);

    const tab = TABS.find((t) => t.id === tabId);
    const idx = TABS.findIndex((t) => t.id === tabId);
    const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(published), [draft, published]);
    const sec = draft.sections.find((s) => s.id === tabId);
    const index = useMemo(() => textIndex(draft), [draft]);

    const changed = useMemo(() => {
        const o = {};
        TABS.forEach((t) => {
            o[t.id] = t.id === "menu"
                ? JSON.stringify(draft.sections) !== JSON.stringify(published.sections)
                : t.fields.some((f) => f.t !== "title" && JSON.stringify(get(draft, f.k)) !== JSON.stringify(get(published, f.k)));
        });
        return o;
    }, [draft, published]);
    const changedTabs = TABS.filter((t) => changed[t.id]);

    const problems = useMemo(() => {
        const out = [];
        TABS.forEach((t) => scan(t.fields, draft, t.id, out, false));
        return out;
    }, [draft]);
    const badBy = (id) => problems.filter((p) => p.tab === id).length;

    /* keep the draft on this device */
    useEffect(() => {
        const t = setTimeout(() => {
            try {
                if (dirty) { window.localStorage.setItem(KEY, JSON.stringify(draft)); setSavedAt(new Date()); } else window.localStorage.removeItem(KEY);
            } catch (e) { /* ignore */ }
        }, 400);
        return () => clearTimeout(t);
    }, [draft, dirty]);
    useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);
    useEffect(() => {
        if (!confirm) return undefined;
        const k = (e) => e.key === "Escape" && setConfirm(false);
        document.addEventListener("keydown", k);
        return () => document.removeEventListener("keydown", k);
    }, [confirm]);
    /* warn before leaving with unpublished changes */
    useEffect(() => {
        const before = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", before);
        return () => window.removeEventListener("beforeunload", before);
    }, [dirty]);
    /* the preview leaves temporary data on this device: clean it up */
    useEffect(() => () => {
        try { window.localStorage.removeItem(PREVIEW_KEY); window.localStorage.removeItem(defaultContent.form.draftKey); } catch (e) { /* ignore */ }
    }, []);

    /* every change goes through here so Undo works (typing is grouped) */
    const commit = (next) => {
        const now = Date.now();
        if (now - past.current.t > 900) { past.current.list.push(draft); if (past.current.list.length > 60) past.current.list.shift(); }
        past.current.t = now;
        setDraft(next);
    };
    const setPath = (p, v) => commit(setIn(draft, p, v));
    const undo = () => { const p = past.current.list.pop(); if (p) { past.current.t = 0; setDraft(p); } };
    const canUndo = past.current.list.length > 0;

    /* ---------- what the boxes tell the preview ---------- */
    const focus = useCallback((path, label, anchor) => { clearTimeout(blurT.current); setFocusInfo({ path, label, anchor }); }, []);
    const blur = useCallback(() => { clearTimeout(blurT.current); blurT.current = setTimeout(() => setFocusInfo(null), 2400); }, []);
    const notify = useCallback((text, tone = "ok") => setToast({ text, tone }), []);

    const go = (id) => {
        setTabId(id); setView("edit");
        const t = TABS.find((x) => x.id === id);
        focus(`__tab.${id}`, t ? t.label : "this block");
        blur();
        if (editRef.current) editRef.current.scrollIntoView({ block: "nearest" });
    };

    /* open a box, scroll to it and put the cursor in it */
    const reveal = (path) => {
        setTimeout(() => {
            const root = editRef.current;
            if (!root) return;
            const el = Array.from(root.querySelectorAll("[data-path]")).find((n) => n.getAttribute("data-path") === path);
            if (!el) return;
            for (let d = el.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) d.open = true;
            el.scrollIntoView({ block: "center", behavior: "smooth" });
            const inp = el.matches("input,textarea,select") ? el : el.querySelector("input:not([type=checkbox]),textarea,select");
            if (inp) inp.focus({ preventScroll: true });
            el.classList.add("is-flash");
            setTimeout(() => el.classList.remove("is-flash"), 1600);
        }, 160);
    };

    /* a click on the live page opens the matching box */
    const onPick = (el) => {
        if (!el || !el.closest || el.closest("button,input,select,textarea")) return;
        const txt = norm(el.textContent).replace(/\s*\*$/, "");
        const hit = txt && txt.length < 260 ? index.find((x) => x.text === txt) : null;
        if (hit) { setTabId(TAB_OF[hit.path.split(".")[0]] || "top"); setView("edit"); reveal(hit.path); return; }
        const s = el.closest("section[id],nav.ap-subnav,.ap-ticker");
        if (!s) return;
        go(s.classList.contains("ap-subnav") ? "menu" : s.classList.contains("ap-ticker") ? "top" : SEC_TAB[s.id] || "top");
    };

    /* uploads: to the server when it is connected, otherwise kept on this screen only (sample mode) */
    const upload = useCallback(async (file, kind) => {
        const max = kind === "video" ? 60 : 8;
        if (file.size > max * 1024 * 1024) throw new Error(`That file is too big. Please choose one under ${max} MB.`);
        if (!isSample) {
            const fd = new FormData();
            fd.append("file", file);
            const tokenEl = document.querySelector('meta[name="csrf-token"]');
            const r = await fetch(mediaUrl, { method: "POST", body: fd, credentials: "same-origin", headers: { Accept: "application/json", ...(tokenEl ? { "X-CSRF-TOKEN": tokenEl.content } : {}) } });
            if (!r.ok) throw new Error("The upload did not work. You can paste a link instead.");
            const j = await r.json();
            if (!j.url) throw new Error("The server did not send back a link for the file.");
            return j.url;
        }
        setToast({ text: "Sample mode: this file only stays until you close this page.", tone: "info" });
        if (kind === "image" && file.size < 1.5 * 1024 * 1024) {
            return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error("Could not read that file.")); fr.readAsDataURL(file); });
        }
        return URL.createObjectURL(file);
    }, [isSample, mediaUrl]);

    const ctx = useMemo(() => ({ draft, focus, blur, upload, notify }), [draft, focus, blur, upload, notify]);

    /* submitted applications */
    const subLabels = useMemo(() => {
        const o = {};
        [draft, published].forEach((c) => ((c.form && c.form.steps) || []).forEach((st) => (st.fields || []).forEach((f) => { o[f.key] = String(f.label).replace(/\s*\((optional|choose all that apply)\)/i, ""); })));
        return o;
    }, [draft, published]);
    const newCount = subs.filter((a) => a.status === "new").length;
    const saveSub = (a, patch) => {
        const n = { ...a, ...patch };
        setSubs((l) => l.map((x) => (x.id === a.id ? n : x)));
        if (!subsSample) router.patch(`${SUB}/${a.id}`, { status: n.status, notes: n.notes || "" }, { preserveScroll: true, preserveState: true });
        else setToast({ text: "Sample mode: saved on this screen only.", tone: "info" });
    };
    const delSub = (a) => {
        setSubs((l) => l.filter((x) => x.id !== a.id));
        if (!subsSample) router.delete(`${SUB}/${a.id}`, { preserveScroll: true, preserveState: true });
    };
    /* send an email reply to the applicant (Laravel sends it, see notes at the bottom) */
    const replySub = (a, { subject, message }) => new Promise((resolve) => {
        const done = () => {
            const stamp = new Date().toISOString();
            setSubs((l) => l.map((x) => (x.id === a.id ? { ...x, last_reply_at: stamp, status: x.status === "new" ? "contacted" : x.status } : x)));
        };
        if (subsSample) { done(); setToast({ text: "Sample mode: no email was really sent.", tone: "info" }); resolve(); return; }
        router.post(`${SUB}/${a.id}/reply`, { subject, message }, {
            preserveScroll: true, preserveState: true,
            onSuccess: () => { done(); setToast({ text: `Email sent to ${a.email}.`, tone: "ok" }); },
            onError: () => setToast({ text: "The email could not be sent. Please try again or use “Open in my email app”.", tone: "error" }),
            onFinish: () => resolve(),
        });
    });

    const closeGuide = () => { setGuide(false); try { window.localStorage.setItem(GUIDE, "off"); } catch (e) { /* ignore */ } };

    const discard = () => {
        if (!window.confirm("Throw away all changes you have not published?")) return;
        past.current.list.push(draft); past.current.t = 0;
        setDraft(published);
        setToast({ text: "Changes discarded. The draft matches the live page again.", tone: "info" });
    };
    const resetBlock = () => {
        if (!window.confirm(`Put “${tab.label}” back to the starting text?`)) return;
        let n = draft;
        if (tab.id === "menu") n = setIn(n, "sections", defaultContent.sections);
        else tab.fields.forEach((f) => { if (f.t !== "title") n = setIn(n, f.k, get(defaultContent, f.k)); });
        commit(n);
        setToast({ text: `“${tab.label}” is back to the starting text. Press Publish to keep it.`, tone: "info" });
    };
    const exportJson = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify(cleanup(draft), null, 2)], { type: "application/json" }));
        a.download = "apply-page-content.json";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 500);
    };

    const askPublish = () => {
        if (problems.length) {
            setTabId(problems[0].tab); setView("edit");
            setToast({ text: `Fix ${problems.length} thing${problems.length === 1 ? "" : "s"} marked in red first: ${problems[0].label}.`, tone: "error" });
            return;
        }
        setConfirm(true);
    };
    const doPublish = () => {
        const clean = cleanup(draft);
        setSaving(true);
        if (isSample) {
            setPublished(clean); setDraft(clean); setSaving(false); setConfirm(false);
            setToast({ text: "Published. (Sample mode: nothing was sent to the server.)", tone: "ok" });
            return;
        }
        router.put(url, { content: clean }, {
            preserveScroll: true, preserveState: true,
            onSuccess: () => { setPublished(clean); setDraft(clean); setConfirm(false); setToast({ text: "Published. Visitors now see the new Apply page.", tone: "ok" }); },
            onError: () => { setConfirm(false); setToast({ text: "Something went wrong. Your draft is safe.", tone: "error" }); },
            onFinish: () => setSaving(false),
        });
    };

    const time = savedAt ? savedAt.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit" }) : "";
    const groups = useMemo(() => groupFields(tab.fields), [tab]);

    return (
        <Ctx.Provider value={ctx}>
            <Head title="PSB Apply page editor" />
            <section className="psbc" data-view={view}>
                <div className="psbc-heading">
                    <div>
                        <h1>Apply page</h1>
                        <p>Edit the public Apply page and read the applications people send you.</p>
                        <div className="psbc-status">
                            <span className={`psbc-pill ${isSample ? "is-off" : "is-ok"}`}>{isSample ? "Sample data" : "Live on the website"}</span>
                            {dirty && <span className="psbc-pill is-warn">Unpublished changes</span>}
                            {newCount > 0 && <span className="psbc-pill is-dark">{newCount} new application{newCount === 1 ? "" : "s"}</span>}
                            {dirty && time && <small>Draft kept on this device at {time}</small>}
                        </div>
                    </div>
                    <div className={`psbc-actions ${mode === "inbox" ? "is-hidden" : ""}`}>
                        <a className="psbc-btn-outline" href={liveUrl} target="_blank" rel="noreferrer"><Icon name="external" size={15} /> View live page</a>
                        <button type="button" className="psbc-btn-outline" onClick={undo} disabled={!canUndo}><Icon name="undo" size={15} /> Undo</button>
                        <details className="psbc-more">
                            <summary className="psbc-btn-outline" aria-label="More actions">More</summary>
                            <div>
                                <button type="button" onClick={discard} disabled={!dirty}>Discard all changes</button>
                                <button type="button" onClick={exportJson}>Download a copy</button>
                            </div>
                        </details>
                        <button type="button" className="psbc-btn-dark" onClick={askPublish} disabled={!dirty || saving}>
                            <span className="psbc-btn-icon"><Icon name="upload" size={16} /></span> Publish to website{changedTabs.length > 0 && <b>{changedTabs.length}</b>}
                        </button>
                    </div>
                </div>

                <div className="psbc-tabs" role="tablist" aria-label="Apply page">
                    <button type="button" role="tab" aria-selected={mode === "edit"} className={mode === "edit" ? "is-active" : ""} onClick={() => setMode("edit")}>Edit the page and form</button>
                    <button type="button" role="tab" aria-selected={mode === "inbox"} className={mode === "inbox" ? "is-active" : ""} onClick={() => setMode("inbox")}>
                        Submitted applications{newCount > 0 && <span className="psbc-tabbadge is-new">{newCount}</span>}
                    </button>
                </div>

                {mode === "inbox" ? (
                    <Inbox items={subs} labels={subLabels} sample={subsSample} exportHref={`${SUB}/export`} onSave={saveSub} onDelete={delSub} onReply={replySub} />
                ) : (
                    <>
                        {isSample && (
                            <p className="psbc-note"><Icon name="alert" size={16} /><span>Sample data. Every button works, but nothing is stored until your controller sends the <b>applyContent</b> prop.</span></p>
                        )}

                        <nav className="psbc-tabs" role="tablist" aria-label="Page blocks">
                            {TABS.map((t, i) => (
                                <button key={t.id} type="button" role="tab" aria-selected={tabId === t.id} className={tabId === t.id ? "is-active" : ""} onClick={() => go(t.id)}>
                                    <span className="psbc-tabno">{i + 1}</span>{t.label}
                                    {changed[t.id] && <i className="psbc-dot" title="Changed, not published yet" />}
                                    {badBy(t.id) > 0 && <span className="psbc-badge">{badBy(t.id)}</span>}
                                </button>
                            ))}
                        </nav>

                        {guide && (
                            <div className="psbc-guide" role="note">
                                <ol>{STEPS.map(([h, t], i) => <li key={h} title={t}><b>{i + 1}</b> {h}</li>)}</ol>
                                <button type="button" className="psbc-iconbtn" aria-label="Hide this guide" onClick={closeGuide}><Icon name="close" size={14} /></button>
                            </div>
                        )}

                        <div className="psbc-pane-switch" role="group" aria-label="Show">
                            <button type="button" className={view === "edit" ? "is-on" : ""} onClick={() => setView("edit")}>Edit</button>
                            <button type="button" className={view === "preview" ? "is-on" : ""} onClick={() => setView("preview")}><Icon name="eye" size={15} /> Preview</button>
                        </div>

                        <div className="psbc-split">
                            <div className="psbc-edit" ref={editRef}>
                                <section className="psbc-card">
                                    <header className="psbc-card-head">
                                        <div>
                                            <span className="psbc-card-no">Step {idx + 1} of {TABS.length}</span>
                                            <h2>{tab.label}</h2>
                                            <p>{tab.blurb}</p>
                                        </div>
                                        <div className="psbc-edit-tools">
                                            {changed[tab.id] || tab.id === "menu"
                                                ? <button type="button" className="psbc-link" onClick={resetBlock}>Back to starting text</button>
                                                : null}
                                        </div>
                                    </header>

                                    <p className="psbc-tip"><Icon name="info" size={16} /><span>Click any box. The real page on the right scrolls to that spot and lights it up.</span></p>

                                    {sec && (
                                        <div className="psbc-master">
                                            <label className="psbc-show">
                                                <span className="psbc-switch">
                                                    <input type="checkbox" checked={!sec.hidden} onChange={(e) => setPath("sections", draft.sections.map((s) => (s.id === sec.id ? { ...s, hidden: !e.target.checked } : s)))} />
                                                    <i aria-hidden="true" />
                                                </span>
                                                {sec.hidden ? "This block is hidden from the page" : "Show this block on the page"}
                                            </label>
                                            {sec.hidden && <p className="psbc-hint">Visitors cannot see it. Switch it on to show it again.</p>}
                                        </div>
                                    )}

                                    {tab.id === "menu" ? (
                                        <Block key="menu" title="Menu order, names and colours" text="Rename, reorder, hide or recolour each block." first onOpen={() => focus("__tab.menu", "Page layout")}>
                                            <MenuEd draft={draft} set={setPath} />
                                        </Block>
                                    ) : groups.map((g, gi) => {
                                        const found = [];
                                        scan(g.fields, draft, tab.id, found, false);
                                        const firstField = g.fields.find((f) => f.t !== "title");
                                        return (
                                            <Block
                                                key={`${tab.id}-${gi}`}
                                                title={g.title || "Words on this block"}
                                                first={gi === 0}
                                                bad={found.length}
                                                onOpen={() => firstField && focus(firstField.k, g.title || tab.label)}
                                            >
                                                {g.fields.map((f) => <Field key={f.k} f={f} top value={get(draft, f.k)} onChange={(v) => setPath(f.k, v)} />)}
                                            </Block>
                                        );
                                    })}

                                    <div className="psbc-foot">
                                        <button type="button" className="psbc-btn-small" onClick={() => go(TABS[idx - 1].id)} disabled={idx === 0}>Back</button>
                                        <span>Step {idx + 1} of {TABS.length}</span>
                                        {idx < TABS.length - 1
                                            ? <button type="button" className="psbc-btn-small is-fill" onClick={() => go(TABS[idx + 1].id)}>Next: {TABS[idx + 1].label}</button>
                                            : <button type="button" className="psbc-btn-small is-fill" onClick={askPublish} disabled={!dirty || saving}>Publish</button>}
                                    </div>
                                </section>

                                {dirty && (
                                    <div className="psbc-savebar" role="region" aria-label="Unpublished changes">
                                        <span className="psbc-savebar-text"><i /> {changedTabs.length} part{changedTabs.length === 1 ? "" : "s"} changed, not published</span>
                                        <div>
                                            <button type="button" className="psbc-btn-ghost" onClick={discard} disabled={saving}>Discard</button>
                                            <button type="button" className="psbc-btn-yellow" onClick={askPublish} disabled={saving}>{saving ? "Publishing…" : "Publish"}</button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <aside className="psbc-prev" aria-label="Preview of the real Apply page">
                                <div className="psbc-pvhead">
                                    <div>
                                        <strong>The real Apply page</strong>
                                        <small>{dirty ? "Showing your unpublished draft" : "Matches the live page"}</small>
                                    </div>
                                    <div className="psbc-pvtools">
                                        <div className="psbc-seg" role="group" aria-label="Screen size">
                                            <button type="button" className={!phone ? "is-on" : ""} onClick={() => setPhone(false)}><Icon name="desktop" size={15} /> Computer</button>
                                            <button type="button" className={phone ? "is-on" : ""} onClick={() => setPhone(true)}><Icon name="mobile" size={15} /> Phone</button>
                                        </div>
                                        <a className="psbc-iconbtn" href={liveUrl} target="_blank" rel="noreferrer" aria-label="Open the page in a new tab" title="Open the page in a new tab"><Icon name="external" size={15} /></a>
                                    </div>
                                </div>
                                <p className="psbc-looking"><Icon name="target" size={15} /> {focusInfo ? <>Showing: <b>{focusInfo.label}</b></> : "Click any box on the left, or any text on the page."}</p>
                                <LivePreview draft={draft} focusInfo={focusInfo} phone={phone} liveUrl={liveUrl} onPick={onPick} />
                            </aside>
                        </div>
                    </>
                )}

                {confirm && (
                    <div className="psbc-overlay" onMouseDown={(e) => e.target === e.currentTarget && !saving && setConfirm(false)}>
                        <div className="psbc-dialog" role="alertdialog" aria-modal="true" aria-labelledby="psbc-mt">
                            <span className="psbc-dialog-icon"><Icon name="upload" size={22} /></span>
                            <h2 id="psbc-mt">Publish the Apply page?</h2>
                            <p>Visitors will see your changes on the website straight away.</p>
                            <ul className="psbc-dialog-list">{changedTabs.map((t) => <li key={t.id}><Icon name="check" size={14} /> {t.label}</li>)}</ul>
                            <div className="psbc-dialog-actions">
                                <button type="button" className="psbc-btn-outline" onClick={() => setConfirm(false)} disabled={saving} autoFocus>Not yet</button>
                                <button type="button" className="psbc-btn-dark" onClick={doPublish} disabled={saving}>{saving ? "Working…" : "Publish now"}</button>
                            </div>
                        </div>
                    </div>
                )}

                {toast && (
                    <div className={`psbc-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </section>
        </Ctx.Provider>
    );
}

// Inertia persistent layout: sidebar + topbar stay mounted between pages.
AdminApplication.layout = (page) => <NavigationBar>{page}</NavigationBar>;

/* ==========================================================================
   LARAVEL NOTES  ("Send email" needs this on the server)

   1) routes/web.php  (inside your existing admin PSB group)
      Route::post('/admin/psb/applications/submissions/{id}/reply', [PsbApplicationController::class, 'reply']);

   2) Controller method (change the model name to yours):

      use Illuminate\Support\Facades\Mail;

      public function reply(Request $request, $id)
      {
          $data = $request->validate([
              'subject' => 'required|string|max:150',
              'message' => 'required|string|max:5000',
          ]);
          $app = PsbApplication::findOrFail($id);
          abort_if(empty($app->email), 422, 'No email address.');

          Mail::raw($data['message'], function ($m) use ($app, $data) {
              $m->to($app->email, $app->applicant_name)->subject($data['subject']);
          });

          $app->update([
              'last_reply_at' => now(),
              'status' => $app->status === 'new' ? 'contacted' : $app->status,
          ]);
          return back();
      }

   3) Migration:
      Schema::table('psb_applications', fn ($t) => $t->timestamp('last_reply_at')->nullable());
      Add 'last_reply_at' to the model's $fillable and to props.applications.

   4) Set the MAIL_* values in .env so Laravel can send mail.
========================================================================== */
