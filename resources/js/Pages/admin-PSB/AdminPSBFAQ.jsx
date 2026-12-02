import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import "../../../css/admin-PSB-css/admin-faq.css";
import * as faqContent from "../../data/PSB-data/faqData";

/* ==========================================================
   SETTINGS
   - faqData.js must export: hero, categories, cta, seo
     (page, blocks and mediaPresets are optional).
   - The endpoints below are what Save / Publish / Upload call.
   - The page reads the saved draft from the Inertia prop `faq.content`.
   - The preview is the REAL public page (/faq?preview=1) in a frame.
     This editor sends it the draft and tells it which part to scroll to.
========================================================== */

const BASE = "/admin/psb";
const ENDPOINTS = {
    save: `${BASE}/faq`,
    publish: `${BASE}/faq/publish`,
    upload: `${BASE}/faq/upload`, // POST multipart "file" + "kind" (image|video), answers { url }
};
const PUBLIC_URL = "/FAQ";
const PREVIEW_URL = "/FAQ?preview=1";
const LIMITS_MB = { image: 5, video: 25 };

const clone = (v) => JSON.parse(JSON.stringify(v));
const uid = () => `faq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/* makes sure older saved drafts still have the picture / video settings */
const withDefaults = (content) => {
    const c = clone(content || {});
    const h = c.hero || {};
    c.hero = {
        mediaType: h.image ? "image" : "none",
        image: "",
        video: "",
        poster: "",
        overlay: 60,
        ...h,
    };
    c.cta = c.cta || {};
    c.seo = c.seo || {};
    c.categories = c.categories || [];
    return c;
};

const fallbackContent = withDefaults({
    page: faqContent.page || {},
    hero: faqContent.hero || {},
    categories: faqContent.categories || [],
    cta: faqContent.cta || {},
    blocks: faqContent.blocks || [],
    seo: faqContent.seo || {},
});

const PRESETS = faqContent.mediaPresets || [];

const TABS = [
    { key: "top", label: "Top of page", help: "The title, welcome words and the background picture or video." },
    { key: "questions", label: "Questions", help: "Add, change or remove questions. Click a question to open it." },
    { key: "topics", label: "Topics", help: "Topics are groups that keep questions together." },
    { key: "bottom", label: "Bottom box", help: "The message at the very end of the page." },
    { key: "google", label: "Google info", help: "How the page looks in Google search results." },
];

const MEDIA_MODES = [
    { key: "none", title: "Plain dark", sub: "No picture" },
    { key: "image", title: "Picture", sub: "A still photo" },
    { key: "video", title: "Video", sub: "Moving background" },
];

const ICONS = {
    questions: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.5a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1 .9-1 1.6M12 17v.01" /></>,
    topics: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
    top: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 14h6" /></>,
    bottom: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 15h18M7 10h6" /></>,
    google: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
};
function Icon({ name }) {
    return <svg className="psf-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>;
}

/* Before saving: remove empty bullets / links, and turn the random ids into
   readable ones (so a link like /faq#how-to-apply works for visitors). */
function tidy(content) {
    const out = clone(content);
    const usedTopic = new Set();
    const usedItem = new Set();
    const fix = (id, text, used, prefix) => {
        let next = id;
        if (id.startsWith("faq-") && slug(text)) {
            const base = slug(text);
            next = base;
            let n = 2;
            while (used.has(next)) next = `${base}-${n++}`;
        } else if (id.startsWith("faq-")) {
            next = `${prefix}-${id.slice(4)}`;
        }
        used.add(next);
        return next;
    };
    out.categories = (out.categories || []).map((c) => ({
        ...c,
        id: fix(c.id, c.label, usedTopic, "topic"),
        items: (c.items || []).map((it) => ({
            ...it,
            id: fix(it.id, it.q, usedItem, "q"),
            list: (it.list || []).map((x) => x.trim()).filter(Boolean),
            links: (it.links || []).filter((l) => l.label?.trim()),
        })),
    }));
    out.hero = { ...out.hero, overlay: Math.min(90, Math.max(0, Number(out.hero?.overlay ?? 60))) };
    return out;
}

/* sends a file to the server and reports progress; answers the file address */
function uploadFile(file, kind, onProgress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", ENDPOINTS.upload);
        xhr.setRequestHeader("Accept", "application/json");
        xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
        const meta = document.querySelector('meta[name="csrf-token"]')?.content;
        if (meta) {
            xhr.setRequestHeader("X-CSRF-TOKEN", meta);
        } else {
            const m = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
            if (m) xhr.setRequestHeader("X-XSRF-TOKEN", decodeURIComponent(m[1]));
        }
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
        xhr.onload = () => {
            try {
                const data = JSON.parse(xhr.responseText);
                if (xhr.status < 300 && data.url) resolve(data.url);
                else reject(new Error(data.message || "The upload did not work. Please try again."));
            } catch (e) {
                reject(new Error("The upload did not work. Please try again."));
            }
        };
        xhr.onerror = () => reject(new Error("Could not reach the server. Check your internet and try again."));
        const body = new FormData();
        body.append("file", file);
        body.append("kind", kind);
        xhr.send(body);
    });
}

/* ==========================================================
   "SHOW ME THIS ON THE WEBSITE"
   Every input calls focus(target, label). The editor passes that to the preview,
   which scrolls to the exact spot and outlines it.
========================================================== */

const FocusContext = createContext(() => {});
const useFocusTarget = () => useContext(FocusContext);

/* ==========================================================
   SMALL BUILDING BLOCKS
========================================================== */

function Field({ label, hint, value, onChange, type = "text", placeholder = "", max, error, target }) {
    const focus = useFocusTarget();
    const text = value ?? "";
    const common = {
        value: text,
        placeholder,
        "data-focus": target,
        onFocus: () => target && focus(target, label),
        onChange: (e) => onChange(e.target.value),
    };
    return (
        <label className={`psf-field${error ? " is-error" : ""}`}>
            <span className="psf-label">{label}</span>
            {type === "textarea" ? <textarea rows={4} {...common} /> : <input type="text" {...common} />}
            <span className="psf-field-foot">
                {error ? <em className="psf-err">{error}</em> : hint ? <small>{hint}</small> : <span />}
                {max && <small className={text.length > max ? "psf-over" : ""}>{text.length} / {max}</small>}
            </span>
        </label>
    );
}

function Switch({ label, hint, checked, onChange, target }) {
    const focus = useFocusTarget();
    return (
        <div className="psf-switch-row">
            <div>
                <strong>{label}</strong>
                {hint && <small>{hint}</small>}
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                data-focus={target}
                className={`psf-switch${checked ? " is-on" : ""}`}
                onFocus={() => target && focus(target, label)}
                onClick={() => { onChange(!checked); if (target) focus(target, label); }}
            >
                <span>{checked ? "On" : "Off"}</span>
                <i />
            </button>
        </div>
    );
}

/* Upload a picture or video from the computer, pick a picture that is already on the site, or paste a link. */
function MediaField({ label, hint, kind, value, onChange, target, presets = [] }) {
    const focus = useFocusTarget();
    const inputRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [pct, setPct] = useState(0);
    const [err, setErr] = useState("");
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [value]);

    const max = LIMITS_MB[kind];
    const accept = kind === "video" ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp";

    const choose = async (file) => {
        if (!file) return;
        setErr("");
        if (!accept.split(",").includes(file.type)) {
            setErr(kind === "video" ? "Please choose an MP4 or WebM video." : "Please choose a JPG, PNG or WebP picture.");
            return;
        }
        if (file.size > max * 1024 * 1024) {
            setErr(`That file is too big. Please use one under ${max} MB.`);
            return;
        }
        setBusy(true);
        setPct(0);
        try {
            onChange(await uploadFile(file, kind, setPct));
        } catch (e) {
            setErr(e.message || "The upload did not work. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="psf-media" onFocus={() => target && focus(target, label)}>
            <span className="psf-label">{label}</span>
            {hint && <small className="psf-hint">{hint}</small>}

            <div className="psf-media-box">
                {value ? (
                    bad ? <div className="psf-thumb psf-thumb--bad">Cannot show this file. Check the link.</div>
                        : kind === "video"
                            ? <video className="psf-thumb" src={value} muted loop autoPlay playsInline onError={() => setBad(true)} />
                            : <img className="psf-thumb" src={value} alt="" onError={() => setBad(true)} />
                ) : (
                    <div className="psf-thumb psf-thumb--empty">Nothing chosen yet</div>
                )}
                <div className="psf-media-actions">
                    <button type="button" className="psf-btn psf-btn--primary" data-focus={target} disabled={busy} onClick={() => inputRef.current?.click()}>
                        {busy ? `Uploading… ${pct}%` : value ? "Change file" : "Upload from my computer"}
                    </button>
                    {value && !busy && <button type="button" className="psf-btn psf-btn--danger" onClick={() => onChange("")}>Remove</button>}
                    <input ref={inputRef} type="file" hidden accept={accept} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
                </div>
            </div>

            {busy && <div className="psf-progress" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>}
            {err && <p className="psf-err" role="alert">{err}</p>}

            {presets.length > 0 && (
                <div className="psf-presets">
                    <small>Or pick a picture that is already on the website:</small>
                    <div>
                        {presets.map((p) => (
                            <button type="button" key={p.src} className={value === p.src ? "is-on" : ""} title={p.label} onClick={() => onChange(p.src)}>
                                <img src={p.src} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
                                <span>{p.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <details className="psf-link">
                <summary>Or paste a link instead</summary>
                <input type="text" value={value || ""} placeholder={kind === "video" ? "/videos/hero.mp4" : "/images/about/photo.jpg"} onChange={(e) => onChange(e.target.value)} />
            </details>
        </div>
    );
}

function Card({ title, sub, action, children }) {
    return (
        <section className="psf-card">
            <div className="psf-card-head">
                <div>
                    <h2>{title}</h2>
                    {sub && <p>{sub}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

/* One line per bullet point. Press Enter for a new line, Backspace on an empty line removes it. */
function Rows({ items, onChange, placeholder, addLabel, target, label }) {
    const focus = useFocusTarget();
    const focusAt = (box, n) => setTimeout(() => box?.querySelectorAll("input")[n]?.focus(), 30);
    return (
        <div className="psf-rows">
            {items.map((x, i) => (
                <div className="psf-row" key={i}>
                    <input
                        value={x}
                        placeholder={placeholder}
                        data-focus={i === 0 ? target : undefined}
                        onFocus={() => target && focus(target, label)}
                        onChange={(e) => onChange(items.map((y, n) => (n === i ? e.target.value : y)))}
                        onKeyDown={(e) => {
                            const box = e.currentTarget.closest(".psf-rows");
                            if (e.key === "Enter") {
                                e.preventDefault();
                                onChange([...items.slice(0, i + 1), "", ...items.slice(i + 1)]);
                                focusAt(box, i + 1);
                            } else if (e.key === "Backspace" && x === "") {
                                e.preventDefault();
                                onChange(items.filter((_, n) => n !== i));
                                focusAt(box, Math.max(0, i - 1));
                            }
                        }}
                    />
                    <button type="button" className="psf-x" aria-label="Remove this line" onClick={() => onChange(items.filter((_, n) => n !== i))}>×</button>
                </div>
            ))}
            <button type="button" className="psf-btn psf-btn--small" data-focus={items.length ? undefined : target} onFocus={() => target && focus(target, label)} onClick={() => onChange([...items, ""])}>+ {addLabel}</button>
        </div>
    );
}

function LinkRows({ links, onChange, target }) {
    const focus = useFocusTarget();
    const set = (i, key, v) => onChange(links.map((l, n) => (n === i ? { ...l, [key]: v } : l)));
    const on = () => target && focus(target, "Links under the answer");
    return (
        <div className="psf-rows">
            {links.map((l, i) => (
                <div className="psf-linkrow" key={i}>
                    <input value={l.label} data-focus={i === 0 ? target : undefined} onFocus={on} placeholder="Button words, e.g. See the facilities" onChange={(e) => set(i, "label", e.target.value)} />
                    <input value={l.href} onFocus={on} placeholder="Where it goes, e.g. /siteinfo" onChange={(e) => set(i, "href", e.target.value)} />
                    <button type="button" className="psf-x" aria-label="Remove this link" onClick={() => onChange(links.filter((_, n) => n !== i))}>×</button>
                </div>
            ))}
            <button type="button" className="psf-btn psf-btn--small" data-focus={links.length ? undefined : target} onFocus={on} onClick={() => onChange([...links, { label: "", href: "" }])}>+ Add a link</button>
        </div>
    );
}

/* ==========================================================
   ONE QUESTION (edited right where it is)
========================================================== */

function QuestionCard({ item, n, topics, topicId, open, onToggle, onChange, onMoveTo, onUp, onDown, onCopy, onDelete, first, last }) {
    const focus = useFocusTarget();
    const t = (k) => `item:${item.id}:${k}`;
    const missingQ = !item.q?.trim();
    const missingA = !item.a?.trim();
    return (
        <article className={`psf-q${open ? " is-open" : ""}`} id={`psf-q-${item.id}`}>
            <button type="button" className="psf-q-head" aria-expanded={open} onClick={onToggle}>
                <span className="psf-q-n">{n}</span>
                <span className="psf-q-title">{missingQ ? "Untitled question" : item.q}</span>
                <span className="psf-q-tags">
                    {(missingQ || missingA) && <b className="psf-tag psf-tag--warn">Needs {missingQ ? "a question" : "an answer"}</b>}
                    {item.popular && <b className="psf-tag psf-tag--star">Popular</b>}
                    {item.tbc && <b className="psf-tag">To be confirmed</b>}
                </span>
                <i aria-hidden="true" />
            </button>

            {open && (
                <div className="psf-q-body">
                    <Field target={t("q")} label="Question" hint="Write it the way a visitor would ask it." value={item.q} onChange={(v) => onChange({ q: v })} placeholder="e.g. Who can join the sandbox?" error={missingQ ? "Please type the question." : ""} />
                    <Field target={t("a")} label="Answer" hint="Keep it short and clear." type="textarea" value={item.a} onChange={(v) => onChange({ a: v })} placeholder="Type the answer here…" error={missingA ? "Please type the answer." : ""} />

                    <div className="psf-sub">
                        <strong>Bullet points <small>(optional)</small></strong>
                        <p>Use these when the answer is a list. Press Enter to add the next point.</p>
                        <Rows target={t("list")} label="Bullet points" items={item.list || []} onChange={(list) => onChange({ list })} placeholder="Type one point" addLabel="Add a bullet point" />
                    </div>

                    <div className="psf-sub">
                        <strong>Links under the answer <small>(optional)</small></strong>
                        <p>Send visitors to another page.</p>
                        <LinkRows target={t("links")} links={item.links || []} onChange={(links) => onChange({ links })} />
                    </div>

                    <div className="psf-opts">
                        <label className="psf-field psf-field--select">
                            <span className="psf-label">This question belongs to</span>
                            <select value={topicId} onFocus={() => focus(`item:${item.id}`, "Question")} onChange={(e) => onMoveTo(e.target.value)}>
                                {topics.map((x) => <option key={x.id} value={x.id}>{x.label || "Untitled topic"}</option>)}
                            </select>
                        </label>
                        <Switch target="hero.popular" label="Show in “Popular”" hint="Appears as a quick link at the top of the page." checked={!!item.popular} onChange={(v) => onChange({ popular: v })} />
                        <Switch target={t("a")} label="Answer is not final" hint="Shows a “To be confirmed” label." checked={!!item.tbc} onChange={(v) => onChange({ tbc: v })} />
                    </div>

                    <div className="psf-q-actions">
                        <button type="button" className="psf-btn psf-btn--small" disabled={first} onClick={onUp}>Move up</button>
                        <button type="button" className="psf-btn psf-btn--small" disabled={last} onClick={onDown}>Move down</button>
                        <button type="button" className="psf-btn psf-btn--small" onClick={onCopy}>Make a copy</button>
                        <button type="button" className="psf-btn psf-btn--small psf-btn--danger" onClick={onDelete}>Delete question</button>
                    </div>
                </div>
            )}
        </article>
    );
}

/* ==========================================================
   PAGE
========================================================== */

export default function AdminPSBFAQ() {
    const serverFAQ = usePage().props.faq || null;

    const [content, setContent] = useState(() => withDefaults(serverFAQ?.content || fallbackContent));
    const [saved, setSaved] = useState(() => withDefaults(serverFAQ?.content || fallbackContent));
    const [tab, setTab] = useState("questions");
    const [openEdit, setOpenEdit] = useState("");
    const [search, setSearch] = useState("");
    const [newTopic, setNewTopic] = useState("");
    const [showPreview, setShowPreview] = useState(true);
    const [mode, setMode] = useState("draft");
    const [device, setDevice] = useState("desktop");
    const [frameKey, setFrameKey] = useState(0);
    const [loaded, setLoaded] = useState(false);
    const [ready, setReady] = useState(false);
    const [stalled, setStalled] = useState(false);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState(null);
    const [askPublish, setAskPublish] = useState(false);
    const [showHelp, setShowHelp] = useState(true);

    const frameRef = useRef(null);
    const contentRef = useRef(content);
    const lastFocus = useRef(null);
    const pickRef = useRef(() => {});
    contentRef.current = content;

    const hero = content.hero || {};
    const cta = content.cta || {};
    const seo = content.seo || {};
    const categories = content.categories || [];

    const dirty = useMemo(() => JSON.stringify(content) !== JSON.stringify(saved), [content, saved]);

    useEffect(() => {
        if (serverFAQ?.content) {
            setContent(withDefaults(serverFAQ.content));
            setSaved(withDefaults(serverFAQ.content));
        }
    }, [serverFAQ]);

    /* ---------- talking to the preview frame ---------- */

    const post = useCallback((msg) => {
        frameRef.current?.contentWindow?.postMessage({ source: "psb-faq-admin", ...msg }, window.location.origin);
    }, []);

    /* called by every input: scroll the preview to that spot and outline it */
    const focusPreview = useCallback((target, label) => {
        lastFocus.current = target ? { target, label } : null;
        post(target ? { type: "focus", target, label } : { type: "clear" });
    }, [post]);

    /* send the draft to the preview shortly after every change */
    useEffect(() => {
        if (mode !== "draft") return undefined;
        const t = setTimeout(() => post({ type: "draft", content }), 90);
        return () => clearTimeout(t);
    }, [content, mode, post]);

    useEffect(() => {
        setLoaded(false);
        setReady(false);
        setStalled(false);
    }, [mode, frameKey, showPreview]);

    /* if the draft page never says "ready", show a helpful message instead of a blank box */
    useEffect(() => {
        if (!showPreview || mode !== "draft" || ready) return undefined;
        const t = setTimeout(() => setStalled(true), 8000);
        return () => clearTimeout(t);
    }, [showPreview, mode, frameKey, ready]);

    useEffect(() => {
        const onMessage = (e) => {
            if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
            const m = e.data || {};
            if (m.source !== "psb-faq-preview") return;
            if (m.type === "ready") {
                setReady(true);
                setLoaded(true);
                setStalled(false);
                post({ type: "draft", content: contentRef.current });
                const f = lastFocus.current;
                if (f) setTimeout(() => post({ type: "focus", ...f }), 450);
            }
            if (m.type === "pick") pickRef.current(m.target);
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, [post]);

    /* the top and bottom tabs show their part of the page right away */
    useEffect(() => {
        if (tab === "top") focusPreview("hero.bg", "Top of the page");
        else if (tab === "bottom") focusPreview("cta", "Bottom box");
        else focusPreview(null);
    }, [tab, focusPreview]);

    /* ---------- helpers that change the draft ---------- */

    const flash = useCallback((text, kind = "ok", restore = null) => setToast({ text, kind, restore }), []);
    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), toast.restore ? 9000 : 5000);
        return () => clearTimeout(t);
    }, [toast]);

    const section = (key, patch) => setContent((old) => ({ ...old, [key]: { ...(old[key] || {}), ...patch } }));
    const setCategories = (fn) => setContent((old) => ({ ...old, categories: fn(old.categories || []) }));
    const withUndo = (text, change) => {
        const snapshot = clone(content);
        change();
        flash(text, "ok", snapshot);
    };

    const patchItem = (id, patch) => setCategories((cs) => cs.map((c) => ({
        ...c, items: (c.items || []).map((it) => (it.id === id ? { ...it, ...patch } : it)),
    })));

    const scrollTo = (id) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);

    /* move the cursor into an input of the editor (this also scrolls the preview, because the input announces itself) */
    const focusField = (target, delay = 160) => setTimeout(() => {
        const el = document.querySelector(`[data-focus="${target}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
    }, delay);

    const addItem = (catId) => {
        const item = { id: uid(), q: "", a: "", list: [], links: [], popular: false, tbc: false };
        setCategories((cs) => cs.map((c) => (c.id === catId ? { ...c, items: [...(c.items || []), item] } : c)));
        setTab("questions");
        setSearch("");
        setOpenEdit(item.id);
        scrollTo(`psf-q-${item.id}`);
        focusField(`item:${item.id}:q`, 320);
    };

    const moveItemTo = (id, toCat) => setCategories((cs) => {
        const item = cs.flatMap((c) => c.items || []).find((i) => i.id === id);
        if (!item) return cs;
        return cs.map((c) => {
            const rest = (c.items || []).filter((i) => i.id !== id);
            return c.id === toCat ? { ...c, items: [...rest, item] } : { ...c, items: rest };
        });
    });

    const shiftItem = (catId, id, dir) => setCategories((cs) => cs.map((c) => {
        if (c.id !== catId) return c;
        const items = [...(c.items || [])];
        const i = items.findIndex((x) => x.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= items.length) return c;
        [items[i], items[j]] = [items[j], items[i]];
        return { ...c, items };
    }));

    const copyItem = (catId, id) => {
        const newId = uid();
        setCategories((cs) => cs.map((c) => {
            if (c.id !== catId) return c;
            const items = [...(c.items || [])];
            const i = items.findIndex((x) => x.id === id);
            if (i < 0) return c;
            items.splice(i + 1, 0, { ...clone(items[i]), id: newId, q: `${items[i].q} (copy)`, popular: false });
            return { ...c, items };
        }));
        setOpenEdit(newId);
        scrollTo(`psf-q-${newId}`);
        focusField(`item:${newId}:q`, 320);
    };

    const deleteItem = (id) => withUndo("Question deleted.", () => {
        setCategories((cs) => cs.map((c) => ({ ...c, items: (c.items || []).filter((i) => i.id !== id) })));
    });

    const addTopic = () => {
        const label = newTopic.trim();
        if (!label) return;
        setCategories((cs) => [...cs, { id: uid(), label, intro: "", image: "", items: [] }]);
        setNewTopic("");
        flash(`Topic “${label}” added. Now add questions to it.`);
    };

    const patchTopic = (id, patch) => setCategories((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));

    const shiftTopic = (id, dir) => setCategories((cs) => {
        const list = [...cs];
        const i = list.findIndex((c) => c.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= list.length) return cs;
        [list[i], list[j]] = [list[j], list[i]];
        return list;
    });

    const deleteTopic = (c) => {
        const n = (c.items || []).length;
        if (n && !window.confirm(`This topic has ${n} question${n === 1 ? "" : "s"}. Delete the topic and all its questions?`)) return;
        withUndo(`Topic “${c.label || "Untitled"}” deleted.`, () => setCategories((cs) => cs.filter((x) => x.id !== c.id)));
    };

    /* ---------- save / publish ---------- */

    const send = (url, method, doneText, afterSuccess) => {
        const clean = tidy(content);
        setBusy(true);
        router.visit(url, {
            method,
            data: { content: clean },
            preserveScroll: true,
            onSuccess: () => {
                setContent(clone(clean));
                setSaved(clone(clean));
                setOpenEdit("");
                flash(doneText);
                afterSuccess?.();
            },
            onError: () => flash("We could not save. Please check the red messages and try again.", "error"),
            onFinish: () => setBusy(false),
        });
    };
    const saveDraft = () => send(ENDPOINTS.save, "put", "Draft saved. The website has not changed yet.");
    const publish = () => {
        setAskPublish(false);
        send(ENDPOINTS.publish, "post", "Published. Your changes are now on the website.", () => setFrameKey((k) => k + 1));
    };

    useEffect(() => {
        const key = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                if (dirty && !busy) saveDraft();
            }
        };
        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    });

    useEffect(() => {
        const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    /* ---------- derived ---------- */

    const total = categories.reduce((s, c) => s + (c.items || []).length, 0);
    const problemItems = categories.flatMap((c) => (c.items || []).filter((i) => !i.q?.trim() || !i.a?.trim()));
    const problemTopics = categories.filter((c) => !c.label?.trim());
    const problemMedia = (hero.mediaType === "image" && !hero.image?.trim()) || (hero.mediaType === "video" && !hero.video?.trim());
    const problems = problemItems.length;
    const anyProblem = problems > 0 || problemTopics.length > 0 || problemMedia;
    const term = search.trim().toLowerCase();
    const matchItem = (i) => !term || `${i.q} ${i.a} ${(i.list || []).join(" ")}`.toLowerCase().includes(term);

    const goTo = (key) => { setTab(key); window.scrollTo({ top: 0, behavior: "smooth" }); };
    const editQuestion = (id) => { setTab("questions"); setSearch(""); setOpenEdit(id); scrollTo(`psf-q-${id}`); focusField(`item:${id}:q`); };
    const fixQuestion = (id) => { setAskPublish(false); editQuestion(id); };

    /* clicking something in the preview jumps to the input that changes it */
    pickRef.current = (target = "") => {
        let field = target;
        if (target.startsWith("hero")) setTab("top");
        else if (target.startsWith("cta")) {
            setTab("bottom");
            if (target === "cta") field = "cta.title";
        } else if (target.startsWith("cat:")) {
            setTab("topics");
            if (target.split(":").length < 3) field = `${target}:label`;
        } else if (target.startsWith("item:")) {
            const id = target.split(":")[1];
            setTab("questions");
            setSearch("");
            setOpenEdit(id);
            scrollTo(`psf-q-${id}`);
            if (target.split(":").length < 3) field = `item:${id}:q`;
            if (target.endsWith(":flags")) field = `item:${id}:a`;
        } else return;
        focusField(field, 200);
    };

    const currentTab = TABS.find((x) => x.key === tab);

    /* ==========================================================
       RENDER
    ========================================================== */

    return (
        <FocusContext.Provider value={focusPreview}>
            <div className="psf">
                {/* ---------- top bar ---------- */}
                <header className="psf-top">
                    <div className="psf-top-title">
                        <nav className="psf-crumb" aria-label="Breadcrumb"><span>Perlis Airspace Sandbox</span><i aria-hidden="true">/</i><span>Pages</span><i aria-hidden="true">/</i><b>FAQ</b></nav>
                        <h1>FAQ editor</h1>
                        <p>Change the FAQ page here. The website on the right shows your changes as you type.</p>
                    </div>
                    <div className="psf-top-side">
                        <span className={`psf-status${dirty ? " is-dirty" : ""}`} role="status">
                            <i /> {dirty ? "Unsaved changes" : "All changes saved"}
                        </span>
                        <button type="button" className="psf-btn psf-btn--ghost" onClick={() => setShowPreview((v) => !v)}>
                            {showPreview ? "Hide website" : "Show website"}
                        </button>
                        <button type="button" className="psf-btn" disabled={busy || !dirty} onClick={saveDraft}>
                            {busy ? "Saving…" : "Save draft"}
                        </button>
                        <button type="button" className="psf-btn psf-btn--primary" disabled={busy} onClick={() => setAskPublish(true)}>
                            Publish to website
                        </button>
                    </div>
                </header>

                {showHelp && (
                    <div className="psf-help" role="note">
                        <ol>
                            <li><b>Pick</b> what to change from the tabs.</li>
                            <li><b>Click a box</b> and type. The website jumps to that spot and outlines it in yellow.</li>
                            <li><b>Save draft</b> to keep your work. Visitors do not see it yet.</li>
                            <li><b>Publish</b> when you are happy. Visitors see it right away.</li>
                        </ol>
                        <button type="button" className="psf-x" aria-label="Hide the guide" onClick={() => setShowHelp(false)}>×</button>
                    </div>
                )}

                <div className={`psf-body${showPreview ? " has-preview" : ""}`}>
                    {/* ---------- left: editor ---------- */}
                    <section className="psf-edit">
                        <nav className="psf-tabs" aria-label="What do you want to change?">
                            {TABS.map((t) => (
                                <button type="button" key={t.key} className={tab === t.key ? "is-active" : ""} aria-current={tab === t.key ? "page" : undefined} onClick={() => setTab(t.key)}>
                                    <Icon name={t.key} />
                                    <span className="psf-tab-text">
                                        <strong>{t.label}{t.key === "questions" && <small>{total}</small>}{t.key === "questions" && problems > 0 && <b className="psf-dot" title={`${problems} need attention`} />}</strong>
                                    </span>
                                </button>
                            ))}
                        </nav>

                        <p className="psf-tab-help">{currentTab?.help}</p>

                        {/* ===== TOP OF PAGE ===== */}
                        {tab === "top" && (
                            <div className="psf-panel">
                                <Card title="Title and welcome words" sub="The big area visitors see first.">
                                    <Switch target="hero.bg" label="Show this area" hint="Turn off to hide the whole top area." checked={hero.visible !== false} onChange={(v) => section("hero", { visible: v })} />
                                    <Field target="hero.eyebrow" label="Small label above the title" value={hero.eyebrow} onChange={(v) => section("hero", { eyebrow: v })} placeholder="FAQ" />
                                    <div className="psf-two">
                                        <Field target="hero.title" label="Title" value={hero.title} onChange={(v) => section("hero", { title: v })} placeholder="Frequently asked" />
                                        <Field target="hero.title" label="Title (second part)" hint="Shown in a different style after the title." value={hero.titleEm} onChange={(v) => section("hero", { titleEm: v })} placeholder="questions." />
                                    </div>
                                    <Field target="hero.text" label="Welcome sentence" type="textarea" value={hero.text} onChange={(v) => section("hero", { text: v })} />
                                </Card>

                                <Card title="Background picture or video" sub="Choose what shows behind the title.">
                                    <div className="psf-modes" role="group" aria-label="Background type" data-focus="hero.bg" tabIndex={-1} onFocus={() => focusPreview("hero.bg", "Background")}>
                                        {MEDIA_MODES.map((m) => (
                                            <button
                                                type="button"
                                                key={m.key}
                                                className={(hero.mediaType || "none") === m.key ? "is-on" : ""}
                                                aria-pressed={(hero.mediaType || "none") === m.key}
                                                onClick={() => { section("hero", { mediaType: m.key }); focusPreview("hero.bg", "Background"); }}
                                            >
                                                <strong>{m.title}</strong>
                                                <small>{m.sub}</small>
                                            </button>
                                        ))}
                                    </div>

                                    {hero.mediaType === "image" && (
                                        <MediaField target="hero.bg" kind="image" label="Background picture" hint={`JPG, PNG or WebP, up to ${LIMITS_MB.image} MB. A wide picture works best.`} value={hero.image || ""} onChange={(v) => section("hero", { image: v })} presets={PRESETS} />
                                    )}

                                    {hero.mediaType === "video" && (
                                        <>
                                            <MediaField target="hero.bg" kind="video" label="Background video" hint={`MP4 or WebM, up to ${LIMITS_MB.video} MB. Short (10 to 30 seconds) works best. It plays without sound and repeats.`} value={hero.video || ""} onChange={(v) => section("hero", { video: v })} />
                                            <MediaField target="hero.bg" kind="image" label="Cover picture (optional)" hint="Shown while the video loads, and for visitors who prefer less motion." value={hero.poster || ""} onChange={(v) => section("hero", { poster: v })} presets={PRESETS} />
                                        </>
                                    )}

                                    {(hero.mediaType === "image" || hero.mediaType === "video") && (
                                        <label className="psf-field psf-range">
                                            <span className="psf-label">How dark should it be? <b>{hero.overlay ?? 60}%</b></span>
                                            <input
                                                type="range"
                                                min="0"
                                                max="90"
                                                step="5"
                                                value={hero.overlay ?? 60}
                                                data-focus="hero.bg"
                                                onFocus={() => focusPreview("hero.bg", "Background darkness")}
                                                onChange={(e) => section("hero", { overlay: Number(e.target.value) })}
                                            />
                                            <span className="psf-field-foot"><small>Darker makes the white words easier to read.</small></span>
                                        </label>
                                    )}
                                </Card>

                                <Card title="Search box and quick links">
                                    <Switch target="hero.search" label="Show the search box" checked={hero.showSearch !== false} onChange={(v) => section("hero", { showSearch: v })} />
                                    <Field target="hero.search" label="Hint inside the search box" value={hero.searchPlaceholder} onChange={(v) => section("hero", { searchPlaceholder: v })} placeholder="Search questions" />
                                    <Switch target="hero.popular" label="Show popular questions" hint="Pick them in Questions by turning on “Show in Popular”." checked={hero.showPopular !== false} onChange={(v) => section("hero", { showPopular: v })} />
                                    <Field target="hero.popular" label="Word before the popular list" value={hero.popularLabel} onChange={(v) => section("hero", { popularLabel: v })} placeholder="Popular" />
                                </Card>
                            </div>
                        )}

                        {/* ===== QUESTIONS ===== */}
                        {tab === "questions" && (
                            <div className="psf-panel">
                                <div className="psf-toolbar">
                                    <input className="psf-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions" aria-label="Find a question" />
                                    {categories.length > 0 && (
                                        <button type="button" className="psf-btn psf-btn--primary" onClick={() => addItem(categories[0].id)}>+ Add a question</button>
                                    )}
                                </div>

                                {problems > 0 && (
                                    <p className="psf-warn">{problems} question{problems === 1 ? " needs" : "s need"} attention. Look for the orange label.</p>
                                )}

                                {categories.length === 0 && (
                                    <div className="psf-empty">
                                        <strong>You need a topic first</strong>
                                        <p>Questions live inside topics, like “About the Sandbox” or “Taking part”.</p>
                                        <button type="button" className="psf-btn psf-btn--primary" onClick={() => setTab("topics")}>Create a topic</button>
                                    </div>
                                )}

                                {categories.map((c) => {
                                    const items = (c.items || []).filter(matchItem);
                                    if (term && items.length === 0) return null;
                                    return (
                                        <div className="psf-group" key={c.id}>
                                            <div className="psf-group-head">
                                                <h3>{c.label || "Untitled topic"} <small>{(c.items || []).length}</small></h3>
                                                <button type="button" className="psf-btn psf-btn--small" onClick={() => addItem(c.id)}>+ Add here</button>
                                            </div>
                                            {items.length === 0 && <p className="psf-none">No questions in this topic yet.</p>}
                                            {items.map((it) => {
                                                const idx = (c.items || []).findIndex((x) => x.id === it.id);
                                                return (
                                                    <QuestionCard
                                                        key={it.id}
                                                        item={it}
                                                        n={idx + 1}
                                                        topics={categories}
                                                        topicId={c.id}
                                                        open={openEdit === it.id}
                                                        first={idx === 0}
                                                        last={idx === (c.items || []).length - 1}
                                                        onToggle={() => {
                                                            const opening = openEdit !== it.id;
                                                            setOpenEdit(opening ? it.id : "");
                                                            if (opening) focusPreview(`item:${it.id}`, "Question");
                                                        }}
                                                        onChange={(p) => patchItem(it.id, p)}
                                                        onMoveTo={(to) => moveItemTo(it.id, to)}
                                                        onUp={() => shiftItem(c.id, it.id, -1)}
                                                        onDown={() => shiftItem(c.id, it.id, 1)}
                                                        onCopy={() => copyItem(c.id, it.id)}
                                                        onDelete={() => deleteItem(it.id)}
                                                    />
                                                );
                                            })}
                                        </div>
                                    );
                                })}

                                {term && categories.every((c) => !(c.items || []).some(matchItem)) && (
                                    <div className="psf-empty"><strong>Nothing found for “{search}”</strong><p>Try a shorter word.</p></div>
                                )}
                            </div>
                        )}

                        {/* ===== TOPICS ===== */}
                        {tab === "topics" && (
                            <div className="psf-panel">
                                <Card title="Add a new topic" sub="A topic is a group of questions, like “Taking part” or “Facilities”.">
                                    <div className="psf-addtopic">
                                        <input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTopic()} placeholder="Type the topic name" aria-label="New topic name" />
                                        <button type="button" className="psf-btn psf-btn--primary" disabled={!newTopic.trim()} onClick={addTopic}>Add topic</button>
                                    </div>
                                </Card>

                                {categories.map((c, i) => (
                                    <Card
                                        key={c.id}
                                        title={c.label || "Untitled topic"}
                                        sub={`${(c.items || []).length} question${(c.items || []).length === 1 ? "" : "s"} in this topic`}
                                        action={
                                            <div className="psf-q-actions">
                                                <button type="button" className="psf-btn psf-btn--small" disabled={i === 0} onClick={() => shiftTopic(c.id, -1)}>Up</button>
                                                <button type="button" className="psf-btn psf-btn--small" disabled={i === categories.length - 1} onClick={() => shiftTopic(c.id, 1)}>Down</button>
                                                <button type="button" className="psf-btn psf-btn--small psf-btn--danger" onClick={() => deleteTopic(c)}>Delete</button>
                                            </div>
                                        }
                                    >
                                        <Field target={`cat:${c.id}:label`} label="Topic name" value={c.label} onChange={(v) => patchTopic(c.id, { label: v })} error={!c.label?.trim() ? "Please give this topic a name." : ""} />
                                        <Field target={`cat:${c.id}:intro`} label="Short description" hint="One sentence under the topic name." type="textarea" value={c.intro} onChange={(v) => patchTopic(c.id, { intro: v })} />
                                        <MediaField target={`cat:${c.id}:image`} kind="image" label="Topic picture (optional)" hint="Shown next to the topic on the page." value={c.image || ""} onChange={(v) => patchTopic(c.id, { image: v })} presets={PRESETS} />
                                    </Card>
                                ))}
                            </div>
                        )}

                        {/* ===== BOTTOM BOX ===== */}
                        {tab === "bottom" && (
                            <div className="psf-panel">
                                <Card title="Bottom box" sub="The last message on the page. Use it to send people to the next step.">
                                    <Switch target="cta" label="Show this box" checked={cta.visible !== false} onChange={(v) => section("cta", { visible: v })} />
                                    <div className="psf-two">
                                        <Field target="cta.title" label="Title" value={cta.title} onChange={(v) => section("cta", { title: v })} placeholder="Still have a" />
                                        <Field target="cta.title" label="Title (second part)" value={cta.titleEm} onChange={(v) => section("cta", { titleEm: v })} placeholder="question?" />
                                    </div>
                                    <Field target="cta.text" label="Message" type="textarea" value={cta.text} onChange={(v) => section("cta", { text: v })} />
                                </Card>
                                <Card title="Buttons">
                                    <div className="psf-two">
                                        <Field target="cta.buttons" label="Main button words" value={cta.buttonLabel} onChange={(v) => section("cta", { buttonLabel: v })} placeholder="Apply to participate" />
                                        <Field target="cta.buttons" label="Main button goes to" hint="A page address, e.g. /#join" value={cta.buttonUrl} onChange={(v) => section("cta", { buttonUrl: v })} />
                                        <Field target="cta.buttons" label="Second button words" value={cta.secondaryLabel} onChange={(v) => section("cta", { secondaryLabel: v })} placeholder="Media Centre" />
                                        <Field target="cta.buttons" label="Second button goes to" hint="e.g. /media" value={cta.secondaryUrl} onChange={(v) => section("cta", { secondaryUrl: v })} />
                                    </div>
                                </Card>
                            </div>
                        )}

                        {/* ===== GOOGLE INFO ===== */}
                        {tab === "google" && (
                            <div className="psf-panel">
                                <Card title="How the page looks in Google" sub="This is what people see in search results. It does not show on the page itself.">
                                    <Field label="Page title" hint="Best under 60 letters." max={60} value={seo.title} onChange={(v) => section("seo", { title: v })} />
                                    <Field label="Short description" hint="Best under 160 letters." max={160} type="textarea" value={seo.description} onChange={(v) => section("seo", { description: v })} />
                                    <Field label="Keywords" hint="Words people might search for, separated by commas." value={seo.keywords || ""} onChange={(v) => section("seo", { keywords: v })} />
                                    <MediaField kind="image" label="Picture for sharing (optional)" hint="Shown when the page is shared on social media." value={seo.image || ""} onChange={(v) => section("seo", { image: v })} presets={PRESETS} />
                                    <div className="psf-google">
                                        <small>Preview</small>
                                        <span>perlisairspacesandbox.my/FAQ</span>
                                        <strong>{seo.title || "Page title"}</strong>
                                        <p>{seo.description || "Your short description will appear here."}</p>
                                    </div>
                                </Card>
                            </div>
                        )}
                    </section>

                    {/* ---------- right: the real website ---------- */}
                    {showPreview && (
                        <aside className="psf-prev" aria-label="Website preview">
                            <div className="psf-prev-bar">
                                <div className="psf-seg" role="group" aria-label="Which version">
                                    <button type="button" className={mode === "draft" ? "is-on" : ""} onClick={() => setMode("draft")}>Draft (your changes)</button>
                                    <button type="button" className={mode === "live" ? "is-on" : ""} onClick={() => setMode("live")}>Live website</button>
                                </div>
                                <div className="psf-seg" role="group" aria-label="Screen size">
                                    <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>Computer</button>
                                    <button type="button" className={device === "phone" ? "is-on" : ""} onClick={() => setDevice("phone")}>Phone</button>
                                </div>
                            </div>
                            <p className="psf-prev-note">
                                {mode === "draft"
                                    ? "This is your real website with your changes. Visitors cannot see them until you publish. Click anything here to edit it."
                                    : "This is what visitors see right now. Switch to Draft to see your changes."}
                            </p>
                            <div className={`psf-frame psf-frame--${device}`}>
                                <div className="psf-frame-top">
                                    <i /><i /><i />
                                    <span>{PUBLIC_URL}</span>
                                    <a href={PUBLIC_URL} target="_blank" rel="noreferrer">Open in new tab</a>
                                </div>
                                <div className="psf-frame-view">
                                    <iframe
                                        key={`${mode}-${frameKey}`}
                                        ref={frameRef}
                                        title={mode === "draft" ? "Draft of the FAQ page" : "Published FAQ page"}
                                        src={mode === "draft" ? PREVIEW_URL : PUBLIC_URL}
                                        onLoad={() => setLoaded(true)}
                                    />
                                    {!loaded && !stalled && <div className="psf-loading" role="status"><i />Loading the website…</div>}
                                    {stalled && !ready && (
                                        <div className="psf-stalled" role="alert">
                                            <strong>The website preview could not start</strong>
                                            <p>The page at <code>{PUBLIC_URL}</code> did not answer. Please check:</p>
                                            <ul>
                                                <li>The public FAQ page really is at <code>{PUBLIC_URL}</code> on your site. If not, change <code>PUBLIC_URL</code> at the top of this file.</li>
                                                <li>The server allows the page to show inside this editor. Headers such as <code>X-Frame-Options: DENY</code> or a CSP <code>frame-ancestors</code> rule block it. Use <code>SAMEORIGIN</code> instead.</li>
                                                <li>The new <code>FAQ.jsx</code> is on the website. Without it the draft cannot be shown.</li>
                                            </ul>
                                            <div>
                                                <button type="button" className="psf-btn psf-btn--primary" onClick={() => setFrameKey((k) => k + 1)}>Try again</button>
                                                <a className="psf-btn" href={PREVIEW_URL} target="_blank" rel="noreferrer">Open the page in a new tab</a>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </aside>
                    )}
                </div>

                {/* ---------- toast with undo ---------- */}
                {toast && (
                    <div className={`psf-toast psf-toast--${toast.kind}`} role="status">
                        <span>{toast.text}</span>
                        {toast.restore && <button type="button" onClick={() => { setContent(toast.restore); setToast(null); }}>Undo</button>}
                        <button type="button" className="psf-x" aria-label="Close message" onClick={() => setToast(null)}>×</button>
                    </div>
                )}

                {/* ---------- publish check ---------- */}
                {askPublish && (
                    <div className="psf-modal-bg" onMouseDown={() => setAskPublish(false)}>
                        <div className="psf-modal" role="dialog" aria-modal="true" aria-labelledby="psf-pub-title" onMouseDown={(e) => e.stopPropagation()}>
                            <h2 id="psf-pub-title">Publish to the website?</h2>
                            <p>Everyone who visits the FAQ page will see your changes.</p>
                            {anyProblem && (
                                <div className="psf-check">
                                    <strong>Please check these first:</strong>
                                    <ul>
                                        {problemMedia && (
                                            <li>
                                                <span>The top of the page has no {hero.mediaType === "video" ? "video" : "picture"} yet</span>
                                                <button type="button" className="psf-btn psf-btn--small" onClick={() => { setAskPublish(false); goTo("top"); }}>Fix</button>
                                            </li>
                                        )}
                                        {problemItems.map((i) => (
                                            <li key={i.id}>
                                                <span>{i.q?.trim() || "Untitled question"} <small>({!i.q?.trim() ? "needs a question" : "needs an answer"})</small></span>
                                                <button type="button" className="psf-btn psf-btn--small" onClick={() => fixQuestion(i.id)}>Fix</button>
                                            </li>
                                        ))}
                                        {problemTopics.map((c) => (
                                            <li key={c.id}>
                                                <span>A topic has no name</span>
                                                <button type="button" className="psf-btn psf-btn--small" onClick={() => { setAskPublish(false); goTo("topics"); }}>Fix</button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {dirty && <p className="psf-note">Your latest changes will be saved and published together.</p>}
                            <div className="psf-modal-actions">
                                <button type="button" className="psf-btn" onClick={() => setAskPublish(false)}>Not yet</button>
                                <button type="button" className="psf-btn psf-btn--primary" onClick={publish}>
                                    {anyProblem ? "Publish anyway" : "Yes, publish"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ---------- sticky save bar (shows when something changed) ---------- */}
                {dirty && (
                    <div className="psf-savebar">
                        <span><i /> You have changes that are not saved.</span>
                        <div>
                            <button type="button" className="psf-btn psf-btn--small" disabled={busy} onClick={() => setContent(clone(saved))}>Discard changes</button>
                            <button type="button" className="psf-btn psf-btn--small psf-btn--primary" disabled={busy} onClick={saveDraft}>Save draft</button>
                        </div>
                    </div>
                )}
            </div>
        </FocusContext.Provider>
    );
}
