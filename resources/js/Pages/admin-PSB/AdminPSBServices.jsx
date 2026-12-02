import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { Head, router, usePage } from "@inertiajs/react";

import "../../../css/admin-PSB-css/admin-services.css";

import {
    createId,
    createActivity,
    createService,
    normalizeContent,
    defaultServicesContent,
    defaultServicesMeta,
    defaultServicesCatalog,
    defaultServicesHistory,
    defaultServicesLiveUrl,
    placeholders,
    placeholderImage,
} from "../../data/PSB-data/servicesData";

/* ============================================================
   PSB ADMIN SERVICES EDITOR
   /admin/psb/services

   Same design as the Contact and Enquiries editor:
   heading + status pills, numbered step tabs, one card per step with
   foldable blocks, a sticky "unsaved changes" bar, and the REAL
   /services page on the right with a yellow "Showing: ..." bar.

   How it works (for the person maintaining this file):
   - Left: simple forms.  Right: the REAL /services page in an iframe.
   - Every input has a "target" (e.g. hero.title). Clicking an input
     scrolls the live page to that spot and highlights it in yellow.
   - Typing updates the live page instantly (unsaved draft).
   - Clicking something in the live page jumps to its input.
   ============================================================ */

const BASE = "/admin/psb";

const ENDPOINTS = {
    save: `${BASE}/services`,
    publish: `${BASE}/services/publish`,
    schedule: `${BASE}/services/schedule`,
    unpublish: `${BASE}/services/unpublish`,
    upload: `${BASE}/media-library/upload`,
};

const STEPS = [
    { id: "hero", n: "1", title: "Top banner", hint: "Title, photo or video", blurb: "The big picture or video at the very top of the page, with the main title on top of it." },
    { id: "intro", n: "2", title: "Introduction", hint: "Text above the list", blurb: "The short text shown before the list of services." },
    { id: "services", n: "3", title: "Our services", hint: "Edit each service", blurb: "Add, reorder and edit every service and the activities inside it." },
    { id: "apply", n: "4", title: "Apply section", hint: "Steps and button", blurb: "The last dark section that invites people to apply." },
    { id: "settings", n: "5", title: "Settings", hint: "Google text, history", blurb: "How the page appears on Google and social media, small labels, and the change log." },
];

const DEVICES = {
    desktop: { label: "Computer", width: 1900 },
    tablet: { label: "Tablet", width: 820 },
    phone: { label: "Phone", width: 390 },
};

const clone = (v) => JSON.parse(JSON.stringify(v));
const safe = (v) => String(v ?? "");
const pad = (n) => String(n).padStart(2, "0");

const moveItem = (arr, i, d) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const copy = [...arr];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    return copy;
};

const esc = (s) =>
    safe(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* "Ten ways we *support your testing*" -> html with <em> */
const accentHtml = (s) =>
    safe(s)
        .split("*")
        .map((t, i) => (i % 2 ? `<em>${esc(t)}</em>` : esc(t)))
        .join("");

function Accent({ text }) {
    return safe(text)
        .split("*")
        .map((t, i) => (i % 2 ? <em key={i}>{t}</em> : t));
}

const Ctx = createContext(null);
const useEditor = () => useContext(Ctx);

/* ============================================================
   LIVE PAGE BRIDGE
   Works directly on the iframe document (same origin).
   ============================================================ */

/* target -> [css selector, friendly name, outline inside the box?] */
const TARGETS = {
    "hero.all": [".sx-hero", "Top banner", true],
    "hero.media": [".sx-hero", "Banner background", true],
    "hero.slogan": [".sx-eyebrow", "Small line above the title"],
    "hero.title": [".sx-title", "Main title"],
    "hero.lede": [".sx-hero-lede", "Banner paragraph"],
    "hero.primary": [".sx-hero-cta .sx-btn:not(.sx-btn--ghost)", "First banner button"],
    "hero.secondary": [".sx-hero-cta .sx-btn--ghost", "Second banner button"],
    "hero.strip": [".sx-strip", "Photo strip"],
    "hero.glance": [".sx-glance", "Numbers (counted automatically)"],
    "intro.all": ["#sx-list", "Introduction", true],
    "intro.title": ["#sx-list .sx-h", "Introduction title"],
    "intro.lede": ["#sx-list .sx-lede", "Introduction paragraph"],
    "apply.all": ["#apply", "Apply section", true],
    "apply.title": ["#apply .sx-h", "Apply title"],
    "apply.lede": ["#apply .sx-lede", "Apply paragraph"],
    "apply.steps": ["#apply .sx-steps", "Apply steps"],
    "apply.button": ["#apply .sx-btn", "Apply button"],
    "apply.image": ["#apply .sx-cta-pic", "Apply picture"],
};

const SERVICE_PARTS = {
    all: ["", "Whole service", true],
    title: [".sx-head .sx-h", "Service title"],
    summary: [".sx-head .sx-lede", "Service summary"],
    gallery: [".sx-gal", "Service photos"],
    acts: [".sx-acts", "Activities list"],
};

function resolveTarget(doc, t) {
    if (!doc || !t) return null;

    if (t.startsWith("svc:")) {
        const [, id, part, n] = t.split(":");
        const sec = doc.getElementById(id);
        if (!sec) return null;
        if (part === "act") {
            const el = sec.querySelectorAll(".sx-act")[Number(n)];
            return el ? { el, label: `Activity ${Number(n) + 1}` } : null;
        }
        if (part === "img") {
            const el = sec.querySelectorAll(".sx-gal figure")[Number(n)];
            return el ? { el, label: `Service photo ${Number(n) + 1}` } : null;
        }
        const def = SERVICE_PARTS[part] || SERVICE_PARTS.all;
        const el = def[0] ? sec.querySelector(def[0]) : sec;
        return el ? { el, label: def[1], inset: !!def[2] } : null;
    }

    const def = TARGETS[t];
    if (!def) return null;
    const el = doc.querySelector(def[0]);
    return el ? { el, label: def[1], inset: !!def[2] } : null;
}

/* which target did the admin click inside the live page? */
function detectTarget(node) {
    const c = (s) => node.closest && node.closest(s);
    const index = (el, sel) => [...el.parentNode.querySelectorAll(sel)].indexOf(el);

    const sec = c("section.sx-svc");
    if (sec) {
        const id = sec.id;
        let a;
        if ((a = c(".sx-act"))) return `svc:${id}:act:${[...a.parentNode.children].indexOf(a)}`;
        if ((a = c(".sx-gal figure"))) return `svc:${id}:img:${index(a, "figure")}`;
        if (c(".sx-gal")) return `svc:${id}:gallery`;
        if (c(".sx-head .sx-h")) return `svc:${id}:title`;
        if (c(".sx-head .sx-lede")) return `svc:${id}:summary`;
        if (c(".sx-acts")) return `svc:${id}:acts`;
        return `svc:${id}:all`;
    }
    if (c("#apply") || c(".sx-fab")) {
        if (c(".sx-h")) return "apply.title";
        if (c(".sx-lede")) return "apply.lede";
        if (c(".sx-steps")) return "apply.steps";
        if (c(".sx-btn")) return "apply.button";
        if (c(".sx-cta-pic")) return "apply.image";
        return "apply.all";
    }
    if (c("#sx-list")) {
        if (c(".sx-h")) return "intro.title";
        if (c(".sx-lede")) return "intro.lede";
        return "intro.all";
    }
    if (c(".sx-hero")) {
        if (c(".sx-title")) return "hero.title";
        if (c(".sx-hero-lede")) return "hero.lede";
        if (c(".sx-eyebrow")) return "hero.slogan";
        if (c(".sx-btn--ghost")) return "hero.secondary";
        if (c(".sx-hero-cta .sx-btn")) return "hero.primary";
        if (c(".sx-strip")) return "hero.strip";
        if (c(".sx-glance")) return "hero.glance";
        return "hero.media";
    }
    return null;
}

/* CSS added to the live page (only inside the preview iframe) */
const PREVIEW_CSS = `
html{scroll-behavior:smooth}
.sx *{cursor:pointer!important}
.sx :is(.sx-title,.sx-hero-lede,.sx-eyebrow,.sx-h,.sx-lede,.sx-act,.sx-gal figure,.sx-strip,.sx-steps,.sx-hero-cta .sx-btn,.sx-cta .sx-btn):hover{outline:2px dashed rgba(250,204,21,.95);outline-offset:6px}
.psb-hl{outline:3px solid #facc15!important;outline-offset:8px!important;border-radius:12px;background-color:rgba(250,204,21,.08);box-shadow:0 0 0 4px rgba(250,204,21,.35),0 10px 30px rgba(0,0,0,.25);position:relative;z-index:6;transition:outline-offset .25s}
.psb-hl--in{outline-offset:-8px!important}
#psb-badge{position:fixed;left:50%;bottom:18px;z-index:99999;transform:translate(-50%,20px);padding:6px 14px;border-radius:999px;background:#facc15;color:#0a0a0a;font:700 12px/1.3 system-ui,sans-serif;opacity:0;pointer-events:none;transition:.25s;box-shadow:0 8px 30px rgba(0,0,0,.35);white-space:nowrap}
#psb-badge.on{opacity:1;transform:translate(-50%,0)}
`;

/* Push the unsaved draft into the live page without reloading it */
function applyDraft(doc, c) {
    const $ = (s, r = doc) => r.querySelector(s);
    const $$ = (s, r = doc) => [...r.querySelectorAll(s)];

    const text = (el, v) => {
        if (el && el.textContent !== v) el.textContent = v;
    };
    const html = (el, v) => {
        if (el && el.innerHTML !== v) el.innerHTML = v;
    };
    /* replace only the loose text of an element, keep icons/spans */
    const lead = (el, v, atStart = false) => {
        if (!el) return;
        [...el.childNodes].forEach((n) => n.nodeType === 3 && n.remove());
        const t = doc.createTextNode(v);
        atStart ? el.insertBefore(t, el.firstChild) : el.appendChild(t);
    };
    const pic = (fig, o, seed) => {
        const img = fig && $("img", fig);
        if (!img) return;
        const src =
            (o && o.src) || (placeholders.mode === "photo" ? placeholderImage(seed, 1600, 1000) : "");
        if (src && img.getAttribute("src") !== src) img.setAttribute("src", src);
        const alt = (o && o.alt) || "";
        if (img.getAttribute("alt") !== alt) img.setAttribute("alt", alt);
    };
    /* make a list have exactly n items by cloning the first one */
    const sync = (parent, n) => {
        if (!parent) return [];
        let items = [...parent.children];
        if (!items.length) return [];
        if (n === 0) {
            items.slice(1).forEach((i) => i.remove());
            items[0].style.display = "none";
            return [];
        }
        items[0].style.display = "";
        while (items.length > n) items.pop().remove();
        while (items.length < n) {
            const copy = items[items.length - 1].cloneNode(true);
            copy.classList.remove("psb-hl", "psb-hl--in");
            copy.classList.add("in");
            items[items.length - 1].after(copy);
            items.push(copy);
        }
        return items;
    };

    const h = c.hero;

    /* ----- hero ----- */
    lead($(".sx-eyebrow"), h.slogan);
    html($(".sx-title"), accentHtml(h.title));
    text($(".sx-hero-lede"), h.lede);
    lead($(".sx-hero-cta .sx-btn:not(.sx-btn--ghost)"), h.primaryCta, true);
    const ghost = $(".sx-hero-cta .sx-btn--ghost");
    lead(ghost, h.secondaryCta, true);
    if (ghost) ghost.setAttribute("href", c.apply.href);

    const media = $(".sx-hero-media");
    if (media) {
        pic($("figure", media), h.background, "services-banner");
        let v = $(".sx-hero-video, .psb-hero-video", media);
        const wantVideo = h.mediaType === "video" && h.video.src;
        if (wantVideo) {
            if (!v) {
                v = doc.createElement("video");
                v.className = "psb-hero-video";
                v.muted = true;
                v.loop = true;
                v.autoplay = true;
                v.playsInline = true;
                v.setAttribute("muted", "");
                Object.assign(v.style, {
                    position: "absolute",
                    inset: "0",
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    zIndex: "1",
                });
                media.appendChild(v);
            }
            v.style.display = "";
            if (v.getAttribute("src") !== h.video.src) {
                v.setAttribute("src", h.video.src);
                const p = v.play && v.play();
                if (p && p.catch) p.catch(() => {});
            }
            v.poster = h.video.poster || h.background.src || "";
        } else if (v) {
            v.classList.contains("psb-hero-video") ? v.remove() : (v.style.display = "none");
        }
    }

    sync($(".sx-strip"), c.strip.length).forEach((f, i) =>
        pic(f, c.strip[i], `services-strip-${i}`)
    );

    const gl = $$(".sx-gl strong");
    if (gl[0]) text(gl[0], pad(c.services.length));
    if (gl[1])
        text(gl[1], String(c.services.reduce((n, s) => n + s.activities.length, 0)));

    /* ----- small lists in the sticky menu and ticker ----- */
    $$(".sx-ticker-track ul").forEach((ul) =>
        sync(ul, c.services.length).forEach((li, i) => text(li, c.services[i]?.title || ""))
    );
    $$(".sx-subnav ul").forEach((ul) =>
        sync(ul, c.services.length).forEach((li, i) =>
            text($("button", li), c.services[i]?.title || "")
        )
    );

    /* ----- introduction ----- */
    const intro = $("#sx-list");
    if (intro) {
        const k = $(".sx-kicker", intro);
        if (k) {
            text($("span", k), pad(c.services.length));
            lead(k, c.labels.includes);
        }
        html($(".sx-h", intro), accentHtml(c.overview.title));
        text($(".sx-lede", intro), c.overview.lede);
    }

    /* ----- services ----- */
    const secs = $$("section.sx-svc");
    const wanted = new Set(c.services.map((s) => s.id));
    secs.forEach((s) => (s.style.display = wanted.has(s.id) ? "" : "none"));

    c.services.forEach((s, i) => {
        const sec = doc.getElementById(s.id);
        if (!sec) return;
        const k = $(".sx-kicker", sec);
        if (k) {
            text($("span", k), pad(i + 1));
            lead(k, `${c.labels.serviceOf} ${i + 1} of ${c.services.length}`);
        }
        html($(".sx-head .sx-h", sec), esc(s.title));
        text($(".sx-head .sx-lede", sec), s.summary);
        $$(".sx-gal figure", sec).forEach((f, j) => pic(f, s.images[j], `${s.id}-${j}`));
        text($(".sx-big", sec), pad(i + 1));

        const sub = $(".sx-sub", sec);
        if (sub) {
            const first = [...sub.childNodes].find((n) => n.nodeType === 3);
            if (first) first.nodeValue = `${c.labels.includes} `;
            text($("small", sub), `${s.activities.length} ${c.labels.activities}`);
        }

        sync($(".sx-acts", sec), s.activities.length).forEach((li, j) => {
            const a = s.activities[j];
            text($(".sx-act-n", li), pad(j + 1));
            text($("strong", li), a.name);
            text($(".sx-act-d", li), a.detail);
        });

        const next = $(".sx-next", sec);
        if (next && c.services[i + 1]) lead(next, `Next: ${c.services[i + 1].title}`, true);
    });

    /* ----- apply ----- */
    const ap = $("#apply");
    if (ap) {
        html($(".sx-h", ap), accentHtml(c.apply.title));
        text($(".sx-lede", ap), c.apply.lede);
        sync($(".sx-steps", ap), c.apply.steps.length).forEach((li, i) => {
            text($("b", li), String(i + 1));
            text($("span", li), c.apply.steps[i]);
        });
        const btn = $(".sx-btn", ap);
        lead(btn, c.apply.buttonLabel, true);
        if (btn) btn.setAttribute("href", c.apply.href);
        pic($(".sx-cta-pic", ap), c.apply.image, "services-apply");
    }
    const fab = $(".sx-fab .sx-btn");
    if (fab) {
        lead(fab, c.apply.buttonLabel, true);
        fab.setAttribute("href", c.apply.href);
    }

    /* does the live page need a refresh to show structure changes? */
    const domIds = secs.map((s) => s.id).filter((id) => wanted.has(id));
    const wantIds = c.services.map((s) => s.id).filter((id) => domIds.includes(id));
    return (
        c.services.some((s) => !doc.getElementById(s.id)) || domIds.join() !== wantIds.join()
    );
}

/* ============================================================
   SMALL UI PARTS
   ============================================================ */

function Button({ children, variant = "outline", className = "", ...props }) {
    return (
        <button type="button" className={`ps-btn ps-btn--${variant} ${className}`} {...props}>
            {children}
        </button>
    );
}

function Icon({ name, size = 16 }) {
    const paths = {
        plus: <path d="M12 5v14M5 12h14" />,
        trash: (
            <>
                <path d="M4 7h16" />
                <path d="M10 11v6M14 11v6" />
                <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
            </>
        ),
        up: <path d="m6 15 6-6 6 6" />,
        down: <path d="m6 9 6 6 6-6" />,
        copy: (
            <>
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h1" />
            </>
        ),
        upload: (
            <>
                <path d="M12 16V4M7 9l5-5 5 5" />
                <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
            </>
        ),
        refresh: (
            <>
                <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                <path d="M20 4v7h-7" />
            </>
        ),
        external: (
            <>
                <path d="M14 4h6v6M20 4l-9 9" />
                <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </>
        ),
        save: (
            <>
                <path d="M5 3h11l4 4v14H5z" />
                <path d="M8 3v6h8V3M8 21v-7h8v7" />
            </>
        ),
        check: <path d="m5 12 5 5 9-10" />,
        close: <path d="M6 6l12 12M18 6 6 18" />,
        target: (
            <>
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3" />
            </>
        ),
        info: (
            <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5M12 8v.1" />
            </>
        ),
        alert: (
            <>
                <path d="M12 3 2.5 20h19z" />
                <path d="M12 10v4M12 17.2v.1" />
            </>
        ),
        eye: (
            <>
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
            </>
        ),
    };
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {paths[name] || paths.plus}
        </svg>
    );
}

/* Wrapper for every input: clicking/focusing it highlights the matching spot in the live page */
function Field({ label, help, target, children, className = "" }) {
    const { focus, blur } = useEditor();
    return (
        <div
            className={`ps-field ${className}`}
            data-target={target}
            onFocusCapture={() => target && focus(target)}
            onBlurCapture={() => target && blur()}
            onClick={() => target && focus(target)}
        >
            <span className="ps-field__label">{label}</span>
            {help && <span className="ps-field__help">{help}</span>}
            {children}
        </div>
    );
}

function TextInput({ label, help, target, value, onChange, ...rest }) {
    return (
        <Field label={label} help={help} target={target}>
            <input aria-label={label} value={safe(value)} onChange={(e) => onChange(e.target.value)} {...rest} />
        </Field>
    );
}

function TextArea({ label, help, target, value, onChange, rows = 3, max, ...rest }) {
    return (
        <Field label={label} help={help} target={target}>
            <textarea
                aria-label={label}
                rows={rows}
                value={safe(value)}
                onChange={(e) => onChange(e.target.value)}
                {...rest}
            />
            {max && (
                <span className={`ps-counter ${safe(value).length > max ? "is-over" : ""}`}>
                    {safe(value).length} / {max} letters
                </span>
            )}
        </Field>
    );
}

/* Text box with a "Make selected words yellow" button */
function HighlightArea({ label, help, target, value, onChange, rows = 2 }) {
    const { notify } = useEditor();
    const ref = useRef(null);

    const toggle = () => {
        const el = ref.current;
        if (!el) return;
        const s = el.selectionStart;
        const e = el.selectionEnd;
        if (s === e) {
            notify("First select (drag over) the words you want in yellow, then press the button.", "warn");
            return;
        }
        const v = safe(value);
        const sel = v.slice(s, e);
        const wrapped = sel.length > 1 && sel.startsWith("*") && sel.endsWith("*");
        onChange(
            wrapped
                ? v.slice(0, s) + sel.slice(1, -1) + v.slice(e)
                : `${v.slice(0, s)}*${sel}*${v.slice(e)}`
        );
    };

    return (
        <Field label={label} help={help} target={target}>
            <textarea
                ref={ref}
                aria-label={label}
                rows={rows}
                value={safe(value)}
                onChange={(e) => onChange(e.target.value)}
            />
            <div className="ps-hl-tools">
                <Button variant="dark" className="ps-btn--sm" onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
                    Make selected words yellow
                </Button>
                <span className="ps-hl-demo">
                    Looks like: <b><Accent text={value} /></b>
                </span>
            </div>
        </Field>
    );
}

/* Upload / choose / paste-link for a picture or a video */
function MediaField({ label, help, target, value, onChange, kind = "image" }) {
    const { media, uploadMedia } = useEditor();
    const [busy, setBusy] = useState(false);
    const [lib, setLib] = useState(false);
    const items = media.filter((m) => (kind === "video" ? m.type === "video" : m.type !== "video"));

    const pick = async (file) => {
        setBusy(true);
        const url = await uploadMedia(file, kind);
        setBusy(false);
        if (url) onChange(url);
    };

    return (
        <Field label={label} help={help} target={target}>
            <div className="ps-media">
                <div className="ps-media__thumb">
                    {value ? (
                        kind === "video" ? (
                            <video src={value} muted preload="metadata" />
                        ) : (
                            <img src={value} alt="" />
                        )
                    ) : (
                        <span>{kind === "video" ? "No video yet" : "No picture yet"}</span>
                    )}
                </div>
                <div className="ps-media__side">
                    <div className="ps-media__buttons">
                        <label className="ps-btn ps-btn--yellow ps-btn--sm">
                            <Icon name="upload" size={14} />
                            {busy ? "Uploading…" : value ? "Change" : "Upload"}
                            <input
                                hidden
                                type="file"
                                accept={kind === "video" ? "video/*" : "image/*"}
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) pick(f);
                                    e.target.value = "";
                                }}
                            />
                        </label>
                        {items.length > 0 && (
                            <Button className="ps-btn--sm" onClick={() => setLib(!lib)}>
                                {lib ? "Close library" : "Choose from library"}
                            </Button>
                        )}
                        {value && (
                            <Button variant="ghost" className="ps-btn--sm" onClick={() => onChange("")}>
                                Remove
                            </Button>
                        )}
                    </div>
                    <details className="ps-media__link">
                        <summary>Use a web address instead</summary>
                        <input
                            aria-label={`${label} web address`}
                            value={safe(value)}
                            onChange={(e) => onChange(e.target.value)}
                            placeholder="https://… or /storage/example.jpg"
                        />
                    </details>
                </div>
            </div>
            {lib && (
                <div className="ps-lib">
                    {items.map((m) => (
                        <button
                            type="button"
                            key={m.id || m.url}
                            className={`ps-lib__item ${value === m.url ? "is-on" : ""}`}
                            onClick={() => onChange(m.url)}
                        >
                            {m.type === "video" ? <video src={m.url} muted preload="metadata" /> : <img src={m.url} alt="" />}
                            <span>{m.name}</span>
                        </button>
                    ))}
                </div>
            )}
        </Field>
    );
}

/* A foldable group of fields (same look as the blocks in the Contact editor) */
function Card({ title, hint, target, open = false, children }) {
    const { focus } = useEditor();
    return (
        <details className="ps-block" data-target={target} open={open ? true : undefined}>
            <summary onClick={() => target && focus(target)}>
                <span className="ps-block__title">
                    <strong>{title}</strong>
                    {hint && <small>{hint}</small>}
                </span>
                <span className="ps-chevron"><Icon name="down" /></span>
            </summary>
            <div className="ps-block__body">{children}</div>
        </details>
    );
}

/* One row in a re-orderable list (activities, steps, photos) */
function Row({ n, target, onUp, onDown, onDelete, canDelete = true, children }) {
    const { focus } = useEditor();
    return (
        <div className="ps-row" data-target={target} onClick={() => target && focus(target)}>
            <span className="ps-row__n">{pad(n)}</span>
            <div className="ps-row__body">{children}</div>
            <div className="ps-row__tools">
                <Button className="ps-btn--icon" onClick={onUp} title="Move up" aria-label="Move up"><Icon name="up" size={15} /></Button>
                <Button className="ps-btn--icon" onClick={onDown} title="Move down" aria-label="Move down"><Icon name="down" size={15} /></Button>
                <Button variant="danger" className="ps-btn--icon" onClick={onDelete} disabled={!canDelete} title="Delete" aria-label="Delete"><Icon name="trash" size={15} /></Button>
            </div>
        </div>
    );
}

/* ============================================================
   STEP 1 — HERO
   ============================================================ */

function HeroEditor({ content }) {
    const { update } = useEditor();
    const { hero, strip, services, apply } = content;
    const set = (k, v) => update((c) => { c.hero[k] = v; });
    const total = services.reduce((n, s) => n + s.activities.length, 0);

    return (
        <>
            <Card open title="Banner background" hint="The big picture or video behind the main title." target="hero.all">
                <div className="ps-choice" role="radiogroup" aria-label="Background type">
                    {[
                        ["image", "Photo", "One still picture"],
                        ["video", "Video", "A short looping video"],
                    ].map(([id, name, desc]) => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={hero.mediaType === id}
                            className={`ps-choice__opt ${hero.mediaType === id ? "is-on" : ""}`}
                            onClick={() => set("mediaType", id)}
                        >
                            <strong>{name}</strong>
                            <span>{desc}</span>
                        </button>
                    ))}
                </div>

                {hero.mediaType === "video" ? (
                    <>
                        <MediaField
                            kind="video"
                            label="Background video"
                            help="Best: MP4, 10–30 seconds, under 80 MB. It plays muted on a loop."
                            target="hero.media"
                            value={hero.video.src}
                            onChange={(v) => update((c) => { c.hero.video.src = v; })}
                        />
                        <MediaField
                            label="Cover picture (optional)"
                            help="Shown while the video loads and on phones that can't play it."
                            target="hero.media"
                            value={hero.video.poster}
                            onChange={(v) => update((c) => { c.hero.video.poster = v; })}
                        />
                    </>
                ) : (
                    <>
                        <MediaField
                            label="Background photo"
                            help="Wide, bright photos work best (at least 1600 pixels wide)."
                            target="hero.media"
                            value={hero.background.src}
                            onChange={(v) => update((c) => { c.hero.background.src = v; })}
                        />
                        <TextInput
                            label="Describe the photo"
                            help="A short description for visitors who can't see it, e.g. “Drone flying over the airstrip”."
                            target="hero.media"
                            value={hero.background.alt}
                            onChange={(v) => update((c) => { c.hero.background.alt = v; })}
                        />
                    </>
                )}
            </Card>

            <Card open title="Title and introduction" hint="The words on top of the banner.">
                <TextInput
                    label="Small line above the title"
                    target="hero.slogan"
                    value={hero.slogan}
                    onChange={(v) => set("slogan", v)}
                />
                <HighlightArea
                    label="Main title"
                    help="Words in yellow stand out. Select some words and press the button."
                    target="hero.title"
                    value={hero.title}
                    onChange={(v) => set("title", v)}
                />
                <TextArea
                    label="Paragraph under the title"
                    target="hero.lede"
                    rows={4}
                    value={hero.lede}
                    onChange={(v) => set("lede", v)}
                />
            </Card>

            <Card title="Banner buttons" hint="Two buttons under the paragraph.">
                <TextInput
                    label="First button text"
                    help="This button scrolls down to the list of services."
                    target="hero.primary"
                    value={hero.primaryCta}
                    onChange={(v) => set("primaryCta", v)}
                />
                <TextInput
                    label="Second button text"
                    help={`This button opens: ${apply.href} (change the link in step 4).`}
                    target="hero.secondary"
                    value={hero.secondaryCta}
                    onChange={(v) => set("secondaryCta", v)}
                />
            </Card>

            <Card title="Photo strip and numbers" hint="Small photos and counters below the banner.">
                <Field
                    label="Numbers in the banner"
                    help="These are counted for you — nothing to type."
                    target="hero.glance"
                >
                    <div className="ps-auto">
                        <b>{pad(services.length)}</b> services · <b>{total}</b> activities
                    </div>
                </Field>

                <div className="ps-list">
                    {strip.map((img, i) => (
                        <Row
                            key={i}
                            n={i + 1}
                            target="hero.strip"
                            onUp={() => update((c) => { c.strip = moveItem(c.strip, i, -1); })}
                            onDown={() => update((c) => { c.strip = moveItem(c.strip, i, 1); })}
                            onDelete={() => update((c) => { c.strip.splice(i, 1); })}
                            canDelete={strip.length > 1}
                        >
                            <MediaField
                                label={`Strip photo ${i + 1}`}
                                target="hero.strip"
                                value={img.src}
                                onChange={(v) => update((c) => { c.strip[i].src = v; })}
                            />
                            <TextInput
                                label="Describe the photo"
                                target="hero.strip"
                                value={img.alt}
                                onChange={(v) => update((c) => { c.strip[i].alt = v; })}
                            />
                        </Row>
                    ))}
                </div>
                {strip.length < 4 && (
                    <Button className="ps-add" onClick={() => update((c) => { c.strip.push({ src: "", alt: "" }); })}>
                        <Icon name="plus" /> Add a photo
                    </Button>
                )}
            </Card>
        </>
    );
}

/* ============================================================
   STEP 2 — INTRODUCTION
   ============================================================ */

function IntroEditor({ content }) {
    const { update } = useEditor();
    const o = content.overview;
    return (
        <Card open title="Introduction" hint="The short text shown before the list of services." target="intro.all">
            <HighlightArea
                label="Title"
                target="intro.title"
                value={o.title}
                onChange={(v) => update((c) => { c.overview.title = v; })}
            />
            <TextArea
                label="Paragraph"
                target="intro.lede"
                rows={4}
                value={o.lede}
                onChange={(v) => update((c) => { c.overview.lede = v; })}
            />
        </Card>
    );
}

/* ============================================================
   STEP 3 — SERVICES
   ============================================================ */

function ServiceCard({ svc, index, total, open, onToggle }) {
    const { update, focus, setOpenSvc } = useEditor();
    const t = (part) => `svc:${svc.id}:${part}`;
    const edit = (fn) => update((c) => fn(c.services[index]));

    const duplicate = () => {
        const copy = clone(svc);
        copy.id = createId("service");
        copy.title = `${svc.title} (copy)`;
        copy.activities = copy.activities.map((a) => ({ ...a, id: createId("act") }));
        update((c) => { c.services.splice(index + 1, 0, copy); });
        setOpenSvc(copy.id);
    };

    const remove = () => {
        if (!window.confirm(`Delete "${svc.title}" and all its activities?`)) return;
        update((c) => { c.services.splice(index, 1); });
        setOpenSvc(null);
    };

    return (
        <article className={`ps-acc ${open ? "is-open" : ""}`} data-target={t("all")}>
            <button type="button" className="ps-acc__head" aria-expanded={open} onClick={onToggle}>
                <span className="ps-acc__n">{pad(index + 1)}</span>
                <span className="ps-acc__title">
                    <strong>{svc.title || "Untitled service"}</strong>
                    <small>{svc.activities.length} activities</small>
                </span>
                <span className="ps-chevron"><Icon name={open ? "up" : "down"} /></span>
            </button>

            {open && (
                <div className="ps-acc__body">
                    <TextInput
                        label="Service name"
                        target={t("title")}
                        value={svc.title}
                        onChange={(v) => edit((s) => { s.title = v; })}
                    />
                    <TextArea
                        label="Short summary"
                        help="One or two sentences under the service name."
                        target={t("summary")}
                        rows={3}
                        value={svc.summary}
                        onChange={(v) => edit((s) => { s.summary = v; })}
                    />

                    <div className="ps-sub">Photos <small>(three pictures shown beside the activities)</small></div>
                    <div className="ps-list">
                        {svc.images.map((img, i) => (
                            <div className="ps-nested" key={i}>
                                <MediaField
                                    label={`Photo ${i + 1}`}
                                    target={t(`img:${i}`)}
                                    value={img.src}
                                    onChange={(v) => edit((s) => { s.images[i].src = v; })}
                                />
                                <TextInput
                                    label="Describe the photo"
                                    target={t(`img:${i}`)}
                                    value={img.alt}
                                    onChange={(v) => edit((s) => { s.images[i].alt = v; })}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="ps-sub">Activities <small>(what is included)</small></div>
                    <div className="ps-list" data-target={t("acts")}>
                        {svc.activities.map((a, i) => (
                            <Row
                                key={a.id}
                                n={i + 1}
                                target={t(`act:${i}`)}
                                onUp={() => edit((s) => { s.activities = moveItem(s.activities, i, -1); })}
                                onDown={() => edit((s) => { s.activities = moveItem(s.activities, i, 1); })}
                                onDelete={() => edit((s) => { s.activities.splice(i, 1); })}
                            >
                                <TextInput
                                    label="Activity name"
                                    target={t(`act:${i}`)}
                                    value={a.name}
                                    onChange={(v) => edit((s) => { s.activities[i].name = v; })}
                                />
                                <TextArea
                                    label="One-sentence explanation"
                                    target={t(`act:${i}`)}
                                    rows={2}
                                    value={a.detail}
                                    onChange={(v) => edit((s) => { s.activities[i].detail = v; })}
                                />
                            </Row>
                        ))}
                    </div>
                    <Button className="ps-add" onClick={() => { edit((s) => { s.activities.push(createActivity()); }); focus(t("acts")); }}>
                        <Icon name="plus" /> Add an activity
                    </Button>

                    <div className="ps-acc__tools">
                        <Button className="ps-btn--sm" onClick={() => update((c) => { c.services = moveItem(c.services, index, -1); })} disabled={index === 0}>
                            <Icon name="up" size={14} /> Move earlier
                        </Button>
                        <Button className="ps-btn--sm" onClick={() => update((c) => { c.services = moveItem(c.services, index, 1); })} disabled={index === total - 1}>
                            <Icon name="down" size={14} /> Move later
                        </Button>
                        <Button className="ps-btn--sm" onClick={duplicate}><Icon name="copy" size={14} /> Duplicate</Button>
                        <Button variant="danger" className="ps-btn--sm" onClick={remove} disabled={total <= 1}>
                            <Icon name="trash" size={14} /> Delete service
                        </Button>
                    </div>
                </div>
            )}
        </article>
    );
}

function ServicesEditor({ content, openSvc }) {
    const { update, setOpenSvc, focus } = useEditor();
    const { services } = content;

    return (
        <Card
            open
            title="Our services"
            hint={`${services.length} services. Click one to open it, and the website jumps to the same service.`}
        >
            <div className="ps-accs">
                {services.map((s, i) => (
                    <ServiceCard
                        key={s.id}
                        svc={s}
                        index={i}
                        total={services.length}
                        open={openSvc === s.id}
                        onToggle={() => {
                            const next = openSvc === s.id ? null : s.id;
                            setOpenSvc(next);
                            if (next) focus(`svc:${next}:all`);
                        }}
                    />
                ))}
            </div>
            <Button
                className="ps-add"
                onClick={() => {
                    const s = createService();
                    update((c) => { c.services.push(s); });
                    setOpenSvc(s.id);
                }}
            >
                <Icon name="plus" /> Add a new service
            </Button>
        </Card>
    );
}

/* ============================================================
   STEP 4 — APPLY
   ============================================================ */

function ApplyEditor({ content }) {
    const { update } = useEditor();
    const a = content.apply;
    const set = (k, v) => update((c) => { c.apply[k] = v; });

    return (
        <>
            <Card open title="Apply section" hint="Title and paragraph of the dark section at the end." target="apply.all">
                <HighlightArea label="Title" target="apply.title" value={a.title} onChange={(v) => set("title", v)} />
                <TextArea label="Paragraph" target="apply.lede" rows={4} value={a.lede} onChange={(v) => set("lede", v)} />
            </Card>

            <Card title="How to apply" hint="Short steps shown as a numbered list." target="apply.steps">
                <div className="ps-list" data-target="apply.steps">
                    {a.steps.map((step, i) => (
                        <Row
                            key={i}
                            n={i + 1}
                            target="apply.steps"
                            onUp={() => update((c) => { c.apply.steps = moveItem(c.apply.steps, i, -1); })}
                            onDown={() => update((c) => { c.apply.steps = moveItem(c.apply.steps, i, 1); })}
                            onDelete={() => update((c) => { c.apply.steps.splice(i, 1); })}
                            canDelete={a.steps.length > 1}
                        >
                            <TextInput
                                label={`Step ${i + 1}`}
                                target="apply.steps"
                                value={step}
                                onChange={(v) => update((c) => { c.apply.steps[i] = v; })}
                            />
                        </Row>
                    ))}
                </div>
                <Button className="ps-add" onClick={() => update((c) => { c.apply.steps.push("New step"); })}>
                    <Icon name="plus" /> Add a step
                </Button>
            </Card>

            <Card title="Apply button" hint="Also used by the second banner button and the floating button." target="apply.button">
                <TextInput label="Button text" target="apply.button" value={a.buttonLabel} onChange={(v) => set("buttonLabel", v)} />
                <TextInput
                    label="Where the button goes"
                    help="For example /apply"
                    target="apply.button"
                    value={a.href}
                    onChange={(v) => set("href", v)}
                />
            </Card>

            <Card title="Apply picture" hint="The picture next to the apply steps." target="apply.image">
                <MediaField
                    label="Picture"
                    target="apply.image"
                    value={a.image.src}
                    onChange={(v) => update((c) => { c.apply.image.src = v; })}
                />
                <TextInput
                    label="Describe the picture"
                    target="apply.image"
                    value={a.image.alt}
                    onChange={(v) => update((c) => { c.apply.image.alt = v; })}
                />
            </Card>
        </>
    );
}

/* ============================================================
   STEP 5 — SETTINGS
   ============================================================ */

function SettingsEditor({ content, history }) {
    const { update } = useEditor();
    const { seo, labels } = content;

    return (
        <>
            <Card open title="Google and social media" hint="How the page appears in search results and when the link is shared.">
                <TextInput
                    label="Page title"
                    value={seo.title}
                    onChange={(v) => update((c) => { c.seo.title = v; })}
                />
                <TextArea
                    label="Short description"
                    help="Aim for under 160 letters."
                    max={160}
                    rows={3}
                    value={seo.description}
                    onChange={(v) => update((c) => { c.seo.description = v; })}
                />
                <MediaField
                    label="Sharing picture"
                    help="Shown when the link is shared on social media."
                    value={seo.image}
                    onChange={(v) => update((c) => { c.seo.image = v; })}
                />
                <TextInput
                    label="Page address"
                    help="Normally /services — leave as is unless you know why to change it."
                    value={seo.canonical}
                    onChange={(v) => update((c) => { c.seo.canonical = v; })}
                />
            </Card>

            <Card title="Labels" hint="Small words used around the page. Usually no need to change.">
                <TextInput
                    label="Label above introduction and activities"
                    value={labels.includes}
                    onChange={(v) => update((c) => { c.labels.includes = v; })}
                />
                <div className="ps-grid2">
                    <TextInput
                        label="Word for “Service 1 of 10”"
                        value={labels.serviceOf}
                        onChange={(v) => update((c) => { c.labels.serviceOf = v; })}
                    />
                    <TextInput
                        label="Word for “4 activities”"
                        value={labels.activities}
                        onChange={(v) => update((c) => { c.labels.activities = v; })}
                    />
                </div>
            </Card>

            <Card title="Recent changes" hint="Who changed what.">
                {history.length === 0 ? (
                    <p className="ps-empty">No changes recorded yet.</p>
                ) : (
                    history.map((h, i) => (
                        <div className="ps-hist" key={h.id || i}>
                            <strong>{h.action}</strong>
                            <span>{h.label}</span>
                            <small>{h.user} · {h.at}</small>
                        </div>
                    ))
                )}
            </Card>
        </>
    );
}

/* ============================================================
   LIVE PREVIEW (the real website)
   ============================================================ */

function LivePreview({ content, src, focusReq, reloadKey, dirty, onJump, onRefresh }) {
    const frameRef = useRef(null);
    const stageRef = useRef(null);
    const jumpRef = useRef(onJump);
    const hlTimer = useRef(0);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [stale, setStale] = useState(false);
    const [showing, setShowing] = useState("");
    const [device, setDevice] = useState("desktop");
    const [size, setSize] = useState({ w: 600, h: 600 });

    jumpRef.current = onJump;

    const getDoc = () => {
        try {
            return frameRef.current?.contentDocument || null;
        } catch (e) {
            return null;
        }
    };

    /* measure the available space */
    useEffect(() => {
        const el = stageRef.current;
        if (!el) return undefined;
        const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
        read();
        const ro = new ResizeObserver(read);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    useEffect(() => () => clearTimeout(hlTimer.current), []);

    /* when the iframe loads: wait for the page to render, then connect */
    const onLoad = () => {
        setReady(false);
        setFailed(false);
        let tries = 0;
        const wait = () => {
            const doc = getDoc();
            if (!doc) return setFailed(true);
            if (doc.querySelector(".sx") && doc.querySelector(".sx-hero")) {
                if (!doc.getElementById("psb-style")) {
                    const st = doc.createElement("style");
                    st.id = "psb-style";
                    st.textContent = PREVIEW_CSS;
                    doc.head.appendChild(st);
                    const badge = doc.createElement("div");
                    badge.id = "psb-badge";
                    doc.body.appendChild(badge);
                    doc.addEventListener(
                        "click",
                        (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const t = detectTarget(e.target);
                            if (t) jumpRef.current(t);
                        },
                        true
                    );
                }
                return setReady(true);
            }
            tries += 1;
            return tries < 60 ? setTimeout(wait, 100) : setFailed(true);
        };
        wait();
    };

    /* show the unsaved draft inside the real page */
    useEffect(() => {
        if (!ready) return undefined;
        const id = setTimeout(() => {
            const doc = getDoc();
            if (doc) {
                try {
                    setStale(applyDraft(doc, content));
                } catch (e) {
                    /* never break the editor because of the preview */
                }
            }
        }, 120);
        return () => clearTimeout(id);
    }, [content, ready]);

    /* scroll + highlight */
    useEffect(() => {
        if (!ready) return;
        const doc = getDoc();
        if (!doc) return;
        const win = doc.defaultView;
        const badge = doc.getElementById("psb-badge");
        const clear = () => {
            doc.querySelectorAll(".psb-hl").forEach((n) => n.classList.remove("psb-hl", "psb-hl--in"));
            badge && badge.classList.remove("on");
        };

        clearTimeout(hlTimer.current);
        if (!focusReq.t) {
            hlTimer.current = setTimeout(clear, 2500);
            return;
        }

        const found = resolveTarget(doc, focusReq.t);
        doc.querySelectorAll(".psb-hl").forEach((n) => n.classList.remove("psb-hl", "psb-hl--in"));
        if (!found) {
            badge && badge.classList.remove("on");
            setShowing("");
            return;
        }

        const { el, label, inset } = found;
        setShowing(label);
        const holder = el.closest("section, header") || el;
        [holder, el].forEach((n) => n.classList.contains("sx-rv") && n.classList.add("in"));
        holder.querySelectorAll(".sx-rv").forEach((n) => n.classList.add("in"));

        el.classList.add("psb-hl");
        if (inset) el.classList.add("psb-hl--in");
        if (badge) {
            badge.textContent = label;
            badge.classList.add("on");
        }

        const r = el.getBoundingClientRect();
        const vh = win.innerHeight;
        const tall = r.height > vh * 0.7;
        const y = r.top + win.scrollY - (tall ? 90 : Math.max(90, (vh - r.height) / 2));
        win.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }, [focusReq, ready]);

    const dw = DEVICES[device].width;
    const scale = Math.min(1, size.w / dw);

    return (
        <aside className="ps-pv" aria-label="Preview of the real Services page">
            <div className="ps-pvhead">
                <div>
                    <strong>The real Services page</strong>
                    <small>{dirty ? "Showing your unsaved changes" : "Matches your saved draft"}</small>
                </div>
                <div className="ps-pvtools">
                    <div className="ps-seg" role="group" aria-label="Screen size">
                        {Object.entries(DEVICES).map(([id, d]) => (
                            <button
                                key={id}
                                type="button"
                                className={device === id ? "is-on" : ""}
                                onClick={() => setDevice(id)}
                            >
                                {d.label}
                            </button>
                        ))}
                    </div>
                    <button type="button" className="ps-iconbtn" onClick={onRefresh} title="Reload preview" aria-label="Reload preview">
                        <Icon name="refresh" size={15} />
                    </button>
                    <a className="ps-iconbtn" href={src} target="_blank" rel="noreferrer" title="Open the page in a new tab" aria-label="Open the page in a new tab">
                        <Icon name="external" size={15} />
                    </a>
                </div>
            </div>

            <p className="ps-looking">
                <Icon name="target" size={15} />
                {showing ? <>Showing: <b>{showing}</b></> : "Click any box on the left to see where it is on the page."}
            </p>

            {stale && (
                <div className="ps-pv__notice">
                    You added, removed or moved a service. Press <b>Save draft</b>, then the reload button to see it here.
                </div>
            )}

            <div className="ps-pv__stage" ref={stageRef}>
                {!ready && !failed && <div className="ps-pv__loading"><span className="ps-spinner" aria-hidden="true" />Opening the real Services page…</div>}
                {failed && (
                    <div className="ps-pv__help" role="alert">
                        <strong>The Services page did not answer.</strong>
                        <span>Check that <code>{src}</code> opens, then press the reload button.</span>
                    </div>
                )}
                <div className="ps-pv__device" style={{ width: dw * scale, height: size.h }}>
                    <iframe
                        key={reloadKey}
                        ref={frameRef}
                        title="Live Services page"
                        src={src}
                        onLoad={onLoad}
                        style={{
                            width: dw,
                            height: size.h / scale,
                            transform: `scale(${scale})`,
                        }}
                    />
                </div>
            </div>
        </aside>
    );
}

/* ============================================================
   MAIN PAGE
   ============================================================ */

export default function AdminPSBServices({ services: propServices }) {
    const page = usePage();
    const server = propServices || page.props.services;

    const [content, setContent] = useState(() => normalizeContent(server?.content || defaultServicesContent));
    const [meta, setMeta] = useState(server?.meta || defaultServicesMeta);
    const [catalog, setCatalog] = useState(server?.catalog || defaultServicesCatalog);
    const [history, setHistory] = useState(server?.history || defaultServicesHistory);
    const [saved, setSaved] = useState(() => JSON.stringify(normalizeContent(server?.content || defaultServicesContent)));

    const [step, setStep] = useState("hero");
    const [pane, setPane] = useState("edit"); /* small screens: edit | preview */
    const [openSvc, setOpenSvc] = useState(null);
    const [focusReq, setFocusReq] = useState({ t: null, n: 0 });
    const [reloadKey, setReloadKey] = useState(0);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [toast, setToast] = useState(null);
    const [tip, setTip] = useState(() => {
        try {
            return localStorage.getItem("psb-services-tip-v2") !== "off";
        } catch (e) {
            return true;
        }
    });
    const [scheduleAt, setScheduleAt] = useState("");

    const contentRef = useRef(content);
    contentRef.current = content;
    const editorRef = useRef(null);
    const firstStep = useRef(true);

    const liveUrl = server?.liveUrl || defaultServicesLiveUrl;
    const dirty = useMemo(() => JSON.stringify(content) !== saved, [content, saved]);

    /* ---------- reset when the server sends new data ---------- */
    useEffect(() => {
        if (!server) return;
        const next = normalizeContent(server.content || defaultServicesContent);
        setContent(next);
        setSaved(JSON.stringify(next));
        setMeta(server.meta || defaultServicesMeta);
        setCatalog(server.catalog || defaultServicesCatalog);
        setHistory(server.history || defaultServicesHistory);
    }, [server]);

    /* ---------- helpers shared with every input ---------- */
    const update = useCallback((fn) => {
        setContent((current) => {
            const next = clone(current);
            fn(next);
            return next;
        });
    }, []);

    const notify = useCallback((text, kind = "ok") => {
        setToast({ text, kind, id: Date.now() });
    }, []);

    useEffect(() => {
        if (!toast) return undefined;
        const id = setTimeout(() => setToast(null), 4500);
        return () => clearTimeout(id);
    }, [toast]);

    const focus = useCallback((t) => setFocusReq((r) => ({ t, n: r.n + 1 })), []);
    const blur = useCallback(() => setFocusReq((r) => ({ t: null, n: r.n + 1 })), []);

    /* click on the live page -> open the matching input */
    const jump = useCallback(
        (t) => {
            setStep(t.startsWith("svc:") ? "services" : t.split(".")[0]);
            setPane("edit");
            if (t.startsWith("svc:")) setOpenSvc(t.split(":")[1]);
            focus(t);
            setTimeout(() => {
                const el = editorRef.current?.querySelector(`[data-target="${CSS.escape(t)}"]`);
                if (!el) return;
                /* open every foldable block around it */
                for (let d = el.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) d.open = true;
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                el.classList.add("is-flash");
                setTimeout(() => el.classList.remove("is-flash"), 1800);
                const input = el.querySelector("input:not([type=file]),textarea");
                if (input) input.focus({ preventScroll: true });
            }, 160);
        },
        [focus]
    );

    /* going to a new step also moves the live page */
    useEffect(() => {
        const first = contentRef.current.services[0]?.id;
        const map = {
            hero: "hero.all",
            intro: "intro.all",
            apply: "apply.all",
            services: openSvc ? `svc:${openSvc}:all` : first ? `svc:${first}:all` : null,
        };
        if (map[step]) focus(map[step]);
        if (firstStep.current) firstStep.current = false;
        else if (editorRef.current) editorRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step]);

    /* ---------- uploads ---------- */
    const uploadMedia = useCallback(
        async (file, kind = "image") => {
            const isVideo = kind === "video";
            if (isVideo ? !file.type.startsWith("video/") : !file.type.startsWith("image/")) {
                notify(isVideo ? "Please choose a video file (MP4 works best)." : "Please choose a picture file (JPG, PNG or WebP).", "error");
                return "";
            }
            const maxMb = isVideo ? 80 : 8;
            if (file.size > maxMb * 1024 * 1024) {
                notify(`That file is too big. Please keep it under ${maxMb} MB.`, "error");
                return "";
            }

            const form = new FormData();
            form.append("file", file);
            try {
                const response = await fetch(ENDPOINTS.upload, {
                    method: "POST",
                    headers: {
                        "X-CSRF-TOKEN": document.querySelector('meta[name="csrf-token"]')?.content || "",
                        Accept: "application/json",
                    },
                    body: form,
                });
                if (!response.ok) throw new Error("The upload did not work. Please try again.");
                const result = await response.json();
                const item = result.media || result;
                const url = item.url || item.path;
                setCatalog((c) => ({ ...c, media: [...(c.media || []), { ...item, url, type: item.type || (isVideo ? "video" : "image") }] }));
                notify("Uploaded.");
                return url;
            } catch (error) {
                notify(error.message || "Unable to upload. Please try again.", "error");
                return "";
            }
        },
        [notify]
    );

    /* ---------- saving ---------- */
    const submit = (url, method, data, doneText) => {
        setBusy(true);
        router[method](url, data, {
            preserveScroll: true,
            onSuccess: (response) => {
                const returned = response?.props?.services;
                const nextContent = returned?.content ? normalizeContent(returned.content) : contentRef.current;
                if (returned?.content) setContent(nextContent);
                setSaved(JSON.stringify(nextContent));
                if (returned?.meta) setMeta(returned.meta);
                if (returned?.history) setHistory(returned.history);
                setReloadKey((k) => k + 1);
                setDialog(null);
                notify(doneText);
            },
            onError: (errors) => {
                setDialog(null);
                const first = errors && Object.values(errors)[0];
                notify(first ? String(first) : "Could not save. Please check your internet and try again.", "error");
            },
            onFinish: () => setBusy(false),
        });
    };

    const saveDraft = () => submit(ENDPOINTS.save, "put", { content }, "Draft saved. Visitors still see the published version.");

    const publish = () => setDialog({ type: "publish" });
    const confirmPublish = () => submit(ENDPOINTS.publish, "post", { content }, "Published! Your changes are live.");

    const unpublish = () => {
        if (!window.confirm("Hide the Services page from visitors?")) return;
        submit(ENDPOINTS.unpublish, "post", {}, "The page is no longer public.");
    };

    const schedule = () => {
        if (!scheduleAt) return notify("Pick a date and time first.", "warn");
        return submit(ENDPOINTS.schedule, "post", { content, at: scheduleAt.replace("T", " ") }, "Scheduled.");
    };

    const discard = () => {
        try {
            setContent(JSON.parse(saved));
            notify("Changes discarded.", "warn");
        } catch (e) {
            /* ignore */
        }
    };

    /* Ctrl/Cmd + S saves */
    const saveRef = useRef(saveDraft);
    saveRef.current = saveDraft;
    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                saveRef.current();
            }
            if (e.key === "Escape") setDialog(null);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    /* warn before leaving with unsaved work */
    useEffect(() => {
        const onLeave = (e) => {
            if (!dirty) return;
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", onLeave);
        return () => window.removeEventListener("beforeunload", onLeave);
    }, [dirty]);

    const ctx = useMemo(
        () => ({ update, notify, focus, blur, setOpenSvc, uploadMedia, media: catalog.media || [] }),
        [update, notify, focus, blur, uploadMedia, catalog.media]
    );

    const stepIndex = STEPS.findIndex((s) => s.id === step);
    const cur = STEPS[stepIndex];
    const prev = STEPS[stepIndex - 1];
    const next = STEPS[stepIndex + 1];
    const status = meta.status || "draft";

    return (
        <Ctx.Provider value={ctx}>
            <Head title="PSB Admin — Services" />

            <main className="ps">
                {/* ---------------- heading ---------------- */}
                <div className="ps-heading">
                    <div>
                        <h1>Services page</h1>
                        <p>Edit the public Services page. Click any box and the real page shows you where it is.</p>
                        <div className="ps-status">
                            <span className={`ps-pill ps-pill--${status}`}>
                                {status === "published" ? "Live on the website" : status === "scheduled" ? "Scheduled" : "Draft only"}
                            </span>
                            {dirty && <span className="ps-pill ps-pill--warn">Unsaved changes</span>}
                            {meta.updatedAt && <small>Last edited {meta.updatedAt}</small>}
                        </div>
                    </div>

                    <div className="ps-actions">
                        <Button onClick={saveDraft} disabled={busy || !dirty}>
                            <Icon name="save" /> {busy && !dialog ? "Saving…" : "Save draft"}
                        </Button>
                        <Button variant="dark" onClick={publish} disabled={busy}>
                            <span className="ps-btn__icon"><Icon name="upload" /></span> Publish to website
                        </Button>
                        <details className="ps-more">
                            <summary className="ps-btn ps-btn--outline">More</summary>
                            <div className="ps-more__panel">
                                <label className="ps-more__row">
                                    <span>Publish later</span>
                                    <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
                                </label>
                                <Button className="ps-btn--sm" onClick={schedule} disabled={busy}>Schedule</Button>
                                <hr />
                                <Button variant="danger" className="ps-btn--sm" onClick={unpublish} disabled={busy}>Hide page from visitors</Button>
                            </div>
                        </details>
                    </div>
                </div>

                {/* ---------------- steps ---------------- */}
                <nav className="ps-tabs" role="tablist" aria-label="Page parts">
                    {STEPS.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            role="tab"
                            aria-selected={step === s.id}
                            className={step === s.id ? "is-active" : ""}
                            onClick={() => { setStep(s.id); setPane("edit"); }}
                        >
                            <span className="ps-tabno">{s.n}</span>
                            {s.title}
                        </button>
                    ))}
                </nav>

                {tip && (
                    <div className="ps-guide" role="note">
                        <ol>
                            <li><b>1</b> Pick a step above</li>
                            <li><b>2</b> Click a box on the left</li>
                            <li><b>3</b> The real page jumps to it and lights it up</li>
                            <li><b>4</b> Type, then Save draft and Publish</li>
                        </ol>
                        <button
                            type="button"
                            className="ps-iconbtn"
                            aria-label="Hide this guide"
                            onClick={() => {
                                setTip(false);
                                try { localStorage.setItem("psb-services-tip-v2", "off"); } catch (e) { /* ignore */ }
                            }}
                        >
                            <Icon name="close" size={14} />
                        </button>
                    </div>
                )}

                <div className="ps-pane-switch" role="group" aria-label="Show">
                    <button type="button" className={pane === "edit" ? "is-on" : ""} onClick={() => setPane("edit")}>Edit</button>
                    <button type="button" className={pane === "preview" ? "is-on" : ""} onClick={() => setPane("preview")}><Icon name="eye" size={15} /> Preview</button>
                </div>

                {/* ---------------- editor + live site ---------------- */}
                <div className="ps-main" data-pane={pane}>
                    <div className="ps-editor" ref={editorRef}>
                        <section className="ps-card">
                            <header className="ps-card__head">
                                <div>
                                    <span className="ps-card__no">Step {cur.n} of {STEPS.length}</span>
                                    <h2>{cur.title}</h2>
                                    <p>{cur.blurb}</p>
                                </div>
                            </header>

                            <p className="ps-tip"><Icon name="info" /><span>Click any box. The real page on the right scrolls to that spot and lights it up. You can also click anything on the page to edit it.</span></p>

                            {step === "hero" && <HeroEditor content={content} />}
                            {step === "intro" && <IntroEditor content={content} />}
                            {step === "services" && <ServicesEditor content={content} openSvc={openSvc} />}
                            {step === "apply" && <ApplyEditor content={content} />}
                            {step === "settings" && <SettingsEditor content={content} history={history} />}

                            <div className="ps-foot">
                                {prev ? (
                                    <Button className="ps-btn--sm" onClick={() => setStep(prev.id)}>← Back: {prev.title}</Button>
                                ) : <span />}
                                <span>Step {cur.n} of {STEPS.length}</span>
                                {next ? (
                                    <Button variant="dark" className="ps-btn--sm" onClick={() => setStep(next.id)}>Next: {next.title} →</Button>
                                ) : (
                                    <Button variant="dark" className="ps-btn--sm" onClick={publish} disabled={busy}>Publish page</Button>
                                )}
                            </div>
                        </section>

                        {dirty && (
                            <div className="ps-savebar" role="region" aria-label="Unsaved changes">
                                <span className="ps-savebar__text"><i /> You have changes that are not saved</span>
                                <div>
                                    <button type="button" className="ps-btn-ghost" onClick={discard} disabled={busy}>Discard</button>
                                    <button type="button" className="ps-btn-yellow" onClick={saveDraft} disabled={busy}>{busy ? "Saving…" : "Save draft"}</button>
                                </div>
                            </div>
                        )}
                    </div>

                    <LivePreview
                        content={content}
                        src={liveUrl}
                        focusReq={focusReq}
                        reloadKey={reloadKey}
                        dirty={dirty}
                        onJump={jump}
                        onRefresh={() => setReloadKey((k) => k + 1)}
                    />
                </div>

                {/* ---------------- publish dialog ---------------- */}
                {dialog?.type === "publish" && (
                    <div className="ps-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                        <div className="ps-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ps-pub-title">
                            <span className="ps-dialog__icon"><Icon name="upload" size={22} /></span>
                            <h2 id="ps-pub-title">Publish the Services page?</h2>
                            <p>Visitors will see your changes on the website straight away.</p>
                            <ul className="ps-dialog__list">
                                <li><Icon name="check" size={14} /> {content.services.length} services</li>
                                <li><Icon name="check" size={14} /> {content.services.reduce((n, s) => n + s.activities.length, 0)} activities</li>
                            </ul>
                            <div className="ps-dialog__actions">
                                <button type="button" className="ps-btn ps-btn--outline" onClick={() => setDialog(null)} disabled={busy} autoFocus>Not yet</button>
                                <button type="button" className="ps-btn ps-btn--dark" onClick={confirmPublish} disabled={busy}>{busy ? "Working…" : "Publish now"}</button>
                            </div>
                        </div>
                    </div>
                )}

                {toast && (
                    <div className={`ps-toast ps-toast--${toast.kind}`} role="status" key={toast.id}>
                        <Icon name={toast.kind === "ok" ? "check" : "alert"} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </main>
        </Ctx.Provider>
    );
}
