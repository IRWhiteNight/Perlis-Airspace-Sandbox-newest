import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import {
    facilitiesContent as DEFAULT_CONTENT,
    imgUrl,
    normalizeContent,
} from "../../data/COEUAS-data/facilitiesContent";
import "../../../css/admin-COEUAS-css/admin-facilities-services.css";

/* ------------------------------------------------------------------
   Admin editor for the Facilities & Services page.

   LEFT   simple forms (click a block, type, done)
   RIGHT  live draft preview that updates while you type.
          Click anything in the preview to jump to its form.

   Everything lives in this file + admin-facilities-services.css.
   The content shape is the one in facilitiesContent.js.
   Every class starts with "afs-" so nothing leaks into other pages.
------------------------------------------------------------------- */

const SAVE_URL = "/admin/coeuas/facilities-content";
const LIVE_URL = "/coeuas/facilities";
const DRAFT_KEY = "coeuas-facilities-draft-v1";
const GUIDE_KEY = "coeuas-facilities-guide-hidden";

/* ----------------------------- plain-English labels ----------------------------- */

const LAYOUTS = [
    { value: "cards", name: "Photo cards", item: "card", desc: "A grid of cards, each with a photo, title and text. Good for rooms, equipment and places." },
    { value: "programme", name: "Featured project", item: "part", desc: "One big highlight with key facts, a photo and a checklist of its parts." },
    { value: "steps", name: "Numbered steps", item: "step", desc: "A process shown one step after another (1, 2, 3 ...)." },
    { value: "tiles", name: "Small tiles", item: "tile", desc: "Short boxes. Each tile can link to another page." },
    { value: "list", name: "Simple list", item: "row", desc: "A title on the left and a list of rows on the right." },
    { value: "cta", name: "Contact block", item: "link", desc: "A big \"get in touch\" block with buttons. Usually the last section." },
];
const LAYOUT = Object.fromEntries(LAYOUTS.map((l) => [l.value, l]));

const TONES = [
    { value: "light", name: "Light", color: "#f4f8fc" },
    { value: "dark", name: "Dark", color: "#071426" },
    { value: "navy", name: "Navy", color: "#0f2c52" },
    { value: "blue", name: "Soft blue", color: "#dcefff" },
];

const DEVICES = {
    desktop: { name: "Computer", w: 1180 },
    tablet: { name: "Tablet", w: 820 },
    phone: { name: "Phone", w: 390 },
};

/* ----------------------------- small helpers ----------------------------- */

const clone = (v) => JSON.parse(JSON.stringify(v));
const pad = (n) => String(n + 1).padStart(2, "0");
const slug = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const newId = () => `item-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function uniqueSectionId(base, sections) {
    const taken = new Set(sections.map((s) => s.id));
    let id = base;
    let n = 2;
    while (taken.has(id)) id = `${base}-${n++}`;
    return id;
}

function moveIn(list, index, dir) {
    const next = [...list];
    const to = index + dir;
    if (to < 0 || to >= next.length) return next;
    [next[index], next[to]] = [next[to], next[index]];
    return next;
}

const blankItem = (type) => {
    const base = { id: newId(), title: "", text: "" };
    switch (type) {
        case "cards": return { ...base, anchor: "", tag: "", image: "", specs: [] };
        case "programme": return { id: base.id, title: "", text: "", anchor: "" };
        case "steps": return { ...base, anchor: "", points: [] };
        case "tiles":
        case "list": return { ...base, anchor: "", href: "", cta: "" };
        default: return { ...base, href: "" };
    }
};

const blankSection = (type, sections) => {
    const name = LAYOUT[type].name;
    return {
        id: uniqueSectionId(slug(name) || "section", sections),
        type,
        visible: true,
        nav: type !== "cta",
        tone: type === "cta" ? "dark" : "light",
        label: name,
        eyebrow: "",
        title: type === "cta" ? "Have a project in mind?" : "New section",
        text: "",
        items: [blankItem(type)],
        ...(type === "programme" ? { image: "", facts: [], link: null, partsTitle: "" } : {}),
        ...(type === "cta" ? { footer: "" } : {}),
    };
};

/* what we send to the server: no empty buttons, no empty lines */
function cleanForSave(content) {
    const out = clone(content);
    const h = out.hero;
    h.headline = (h.headline || []).map((l) => l.trim()).filter(Boolean);
    if (!h.headline.includes(h.highlight)) h.highlight = "";
    if (!h.primary || !String(h.primary.label || "").trim()) h.primary = null;
    if (!h.secondary || !String(h.secondary.label || "").trim()) h.secondary = null;
    if (h.caption && !String(h.caption.place || "").trim() && !String(h.caption.note || "").trim()) h.caption = null;
    h.stats = (h.stats || [])
        .filter((s) => String(s.label || "").trim())
        .map((s) => (s.of
            ? { label: s.label.trim(), of: s.of, note: s.note || "" }
            : { label: s.label.trim(), value: Number(s.value) || 0, note: s.note || "" }));
    out.sections.forEach((s) => {
        if (s.type === "programme") {
            const l = s.link;
            if (!l || (!String(l.label || "").trim() && !String(l.href || "").trim())) s.link = null;
            s.facts = (s.facts || []).filter((f) => String(f.label || "").trim() || String(f.value || "").trim());
        }
    });
    return out;
}

/* returns a list of { text, sec, item } problems; empty list = good to save */
function validate(content) {
    const errs = [];
    const h = content.hero;
    const lines = (h.headline || []).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) errs.push({ text: "Top banner: write at least one headline line.", sec: "hero" });
    if (!String(h.lead || "").trim()) errs.push({ text: "Top banner: write the short intro text.", sec: "hero" });
    const ids = content.sections.map((s) => s.id);
    if (h.primary && String(h.primary.label || "").trim() && !ids.includes(h.primary.target)) {
        errs.push({ text: "Top banner: the first button must scroll to one of your sections.", sec: "hero" });
    }
    (h.stats || []).forEach((s) => {
        if (s.of && !ids.includes(s.of)) errs.push({ text: `Top banner: the number "${s.label || "?"}" counts a section that no longer exists.`, sec: "hero" });
    });
    content.sections.forEach((s, i) => {
        const name = s.label || s.title || `Section ${i + 1}`;
        if (!String(s.title || "").trim()) errs.push({ text: `${name}: the section needs a title.`, sec: s.id });
        if (s.type === "programme" && s.link) {
            const a = String(s.link.label || "").trim();
            const b = String(s.link.href || "").trim();
            if ((a && !b) || (!a && b)) errs.push({ text: `${name}: the button needs both a label and a link (or leave both empty).`, sec: s.id });
        }
        (s.items || []).forEach((it, n) => {
            if (!String(it.title || "").trim()) errs.push({ text: `${name}: item ${n + 1} needs a title.`, sec: s.id, item: it.id });
            if (s.type === "cta" && !String(it.href || "").trim()) errs.push({ text: `${name}: "${it.title || `link ${n + 1}`}" needs a link.`, sec: s.id, item: it.id });
        });
    });
    return errs;
}

/* ========================================================================
   SMALL FORM PIECES
======================================================================== */

const Chevron = () => <span className="afs-chev" aria-hidden="true" />;

const PhotoIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="m21 16-5-5-8 8" />
    </svg>
);

function Field({ label, help, value, onChange, textarea = false, rows = 3, placeholder, wide = false, invalid = false }) {
    return (
        <label className={`afs-field${wide ? " afs-wide" : ""}${invalid ? " is-invalid" : ""}`}>
            <span className="afs-label">{label}</span>
            {textarea ? (
                <textarea rows={rows} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            ) : (
                <input type="text" value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            )}
            {invalid ? <small className="afs-err">This cannot be empty.</small> : help && <small>{help}</small>}
        </label>
    );
}

/* a text box that only applies its change when you leave it (used for IDs) */
function CommitField({ label, help, value, onCommit }) {
    const [v, setV] = useState(value ?? "");
    useEffect(() => setV(value ?? ""), [value]);
    const done = () => { if (v !== value) onCommit(v); };
    return (
        <label className="afs-field">
            <span className="afs-label">{label}</span>
            <input type="text" value={v} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            {help && <small>{help}</small>}
        </label>
    );
}

function SelectField({ label, help, value, onChange, options, wide = false }) {
    return (
        <label className={`afs-field${wide ? " afs-wide" : ""}`}>
            <span className="afs-label">{label}</span>
            <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {help && <small>{help}</small>}
        </label>
    );
}

/* type a word, press Enter, it becomes a little tag */
function Chips({ label, help, values = [], onChange, placeholder }) {
    const [text, setText] = useState("");
    const add = () => {
        const v = text.trim();
        if (v && !values.includes(v)) onChange([...values, v]);
        setText("");
    };
    return (
        <div className="afs-field afs-wide">
            <span className="afs-label">{label}</span>
            <div className="afs-chips">
                {values.map((v, i) => (
                    <span className="afs-chip" key={v}>
                        {v}
                        <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((_, n) => n !== i))}>×</button>
                    </span>
                ))}
                <input
                    value={text}
                    placeholder={placeholder}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
                    onBlur={add}
                />
                <button type="button" className="afs-chip-add" onClick={add}>+ Add</button>
            </div>
            {help && <small>{help}</small>}
        </div>
    );
}

function Toggle({ checked, onChange, children, help }) {
    return (
        <label className="afs-toggle">
            <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
            <span className="afs-toggle-track" />
            <span className="afs-toggle-text"><b>{children}</b>{help && <small>{help}</small>}</span>
        </label>
    );
}

function ImageField({ label, value, onChange }) {
    const src = imgUrl(value);
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [src]);
    const ok = !!src && !bad;
    return (
        <div className="afs-field afs-wide">
            <span className="afs-label">{label}</span>
            <div className="afs-image">
                <div className={`afs-thumb${ok ? " is-ok" : ""}`}>
                    {ok ? <img src={src} alt="" onError={() => setBad(true)} /> : <PhotoIcon />}
                </div>
                <div className="afs-image-side">
                    <input type="text" value={value ?? ""} placeholder="Example: lab.jpg" onChange={(e) => onChange(e.target.value)} />
                    <small className={bad ? "afs-err" : ""}>
                        {!value && "No photo yet. The page will show a grey picture box."}
                        {value && bad && "We cannot find this photo. Check the spelling, and make sure the file is uploaded to public/images/coeuas/facilities/."}
                        {value && !bad && "Photo found."}
                    </small>
                </div>
            </div>
        </div>
    );
}

/* "Delete" turns into "Sure? Yes / No" so nothing is lost by accident */
function ConfirmButton({ onConfirm, children, className = "", yes = "Yes, delete" }) {
    const [ask, setAsk] = useState(false);
    useEffect(() => {
        if (!ask) return undefined;
        const t = setTimeout(() => setAsk(false), 5000);
        return () => clearTimeout(t);
    }, [ask]);
    if (!ask) return <button type="button" className={className} onClick={() => setAsk(true)}>{children}</button>;
    return (
        <span className="afs-confirm">
            <span>Sure?</span>
            <button type="button" className="afs-yes" onClick={() => { setAsk(false); onConfirm(); }}>{yes}</button>
            <button type="button" onClick={() => setAsk(false)}>No</button>
        </span>
    );
}

function Panel({ id, open, onToggle, number, title, subtitle, tags, actions, children }) {
    return (
        <section className={`afs-panel${open ? " is-open" : ""}`} data-ed={id}>
            <div className="afs-panel-head">
                <button type="button" className="afs-panel-toggle" onClick={onToggle} aria-expanded={open}>
                    <span className="afs-num">{number}</span>
                    <span className="afs-panel-text">
                        <strong>{title}</strong>
                        {subtitle && <small>{subtitle}</small>}
                    </span>
                    {tags}
                    <Chevron />
                </button>
                {actions && <div className="afs-panel-actions">{actions}</div>}
            </div>
            {open && <div className="afs-panel-body">{children}</div>}
        </section>
    );
}

function MiniButtons({ index, total, onUp, onDown, onCopy, onDelete, deleteLabel = "Delete" }) {
    return (
        <div className="afs-mini">
            <button type="button" title="Move up" aria-label="Move up" disabled={index === 0} onClick={onUp}>↑</button>
            <button type="button" title="Move down" aria-label="Move down" disabled={index === total - 1} onClick={onDown}>↓</button>
            {onCopy && <button type="button" title="Make a copy" aria-label="Make a copy" onClick={onCopy}>Copy</button>}
            <ConfirmButton className="afs-del" onConfirm={onDelete}>{deleteLabel}</ConfirmButton>
        </div>
    );
}

/* ========================================================================
   LEFT SIDE: EDITORS
======================================================================== */

function HeroEditor({ hero, sections, patch }) {
    const lines = hero.headline && hero.headline.length ? hero.headline : [""];
    const hl = hero.highlight ? lines.findIndex((l) => l === hero.highlight) : -1;
    const stats = hero.stats || [];

    const setLines = (next, extra = {}) => patch({ headline: next, ...extra });
    const setLine = (i, v) => {
        const next = [...lines];
        const wasHl = i === hl;
        next[i] = v;
        setLines(next, wasHl ? { highlight: v } : {});
    };
    const nested = (key, field, v) => patch({ [key]: { ...(hero[key] || {}), [field]: v } });
    const setStat = (i, p) => patch({ stats: stats.map((s, n) => (n === i ? { ...s, ...p } : s)) });

    const sectionOptions = sections.map((s) => ({ value: s.id, label: s.label || s.title || s.id }));
    const countOptions = [
        { value: "", label: "I will type the number myself" },
        ...sections.filter((s) => s.type !== "cta").map((s) => ({ value: s.id, label: `Count the items in: ${s.label || s.title}` })),
    ];

    return (
        <div className="afs-body-stack">
            <div className="afs-block">
                <h4>Headline</h4>
                <p className="afs-help">The big words at the very top. Each box is one line. Pick which line gets the blue colour.</p>
                <div className="afs-lines">
                    {lines.map((l, i) => (
                        <div className="afs-line" key={i}>
                            <input type="text" value={l} placeholder={`Line ${i + 1}`} onChange={(e) => setLine(i, e.target.value)} />
                            <label className={`afs-pick${hl === i ? " is-on" : ""}`}>
                                <input type="radio" name="afs-hl" checked={hl === i} disabled={!l.trim()} onChange={() => patch({ highlight: l })} />
                                Blue
                            </label>
                            <button type="button" aria-label="Move line up" disabled={i === 0} onClick={() => setLines(moveIn(lines, i, -1))}>↑</button>
                            <button type="button" aria-label="Move line down" disabled={i === lines.length - 1} onClick={() => setLines(moveIn(lines, i, 1))}>↓</button>
                            <button type="button" className="afs-x" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i), i === hl ? { highlight: "" } : {})}>×</button>
                        </div>
                    ))}
                </div>
                <div className="afs-row-actions">
                    <button type="button" className="afs-btn afs-btn-soft" onClick={() => setLines([...lines, ""])}>+ Add a line</button>
                    {hl >= 0 && <button type="button" className="afs-btn afs-btn-text" onClick={() => patch({ highlight: "" })}>Remove blue colour</button>}
                </div>
            </div>

            <div className="afs-grid">
                <Field label="Small text above the headline" value={hero.eyebrow} onChange={(v) => patch({ eyebrow: v })} />
                <Field label="Intro text under the headline" value={hero.lead} onChange={(v) => patch({ lead: v })} textarea wide invalid={!String(hero.lead || "").trim()} />
                <ImageField label="Background photo (optional)" value={hero.image} onChange={(v) => patch({ image: v })} />
            </div>

            <div className="afs-block">
                <h4>Buttons</h4>
                <p className="afs-help">Leave a button's label empty to hide it.</p>
                <div className="afs-grid">
                    <Field label="First button: words" value={hero.primary?.label} onChange={(v) => nested("primary", "label", v)} />
                    <SelectField
                        label="First button: scrolls down to"
                        value={hero.primary?.target || ""}
                        onChange={(v) => nested("primary", "target", v)}
                        options={[{ value: "", label: "Choose a section..." }, ...sectionOptions]}
                    />
                    <Field label="Second button: words" value={hero.secondary?.label} onChange={(v) => nested("secondary", "label", v)} />
                    <Field label="Second button: opens page" value={hero.secondary?.href} onChange={(v) => nested("secondary", "href", v)} placeholder="/contact" help="Start with / to open a page on this site." />
                </div>
            </div>

            <div className="afs-block">
                <h4>Place label</h4>
                <div className="afs-grid">
                    <Field label="Place" value={hero.caption?.place} onChange={(v) => nested("caption", "place", v)} />
                    <Field label="Short note" value={hero.caption?.note} onChange={(v) => nested("caption", "note", v)} />
                </div>
            </div>

            <div className="afs-block">
                <div className="afs-block-head">
                    <div>
                        <h4>Big numbers ("At a glance")</h4>
                        <p className="afs-help">Numbers can count your items by themselves, so they are always correct.</p>
                    </div>
                    <button type="button" className="afs-btn afs-btn-soft" onClick={() => patch({ stats: [...stats, { label: "New number", of: "", value: 0, note: "" }] })}>+ Add a number</button>
                </div>
                {stats.map((s, i) => (
                    <div className="afs-card-mini" key={i}>
                        <div className="afs-grid">
                            <Field label="Name" value={s.label} onChange={(v) => setStat(i, { label: v })} />
                            <Field label="Small description" value={s.note} onChange={(v) => setStat(i, { note: v })} />
                            <SelectField label="Where does the number come from?" value={s.of || ""} onChange={(v) => setStat(i, { of: v })} options={countOptions} />
                            {!s.of && (
                                <Field label="The number" value={s.value ?? 0} onChange={(v) => setStat(i, { value: v === "" ? "" : Number(v.replace(/\D/g, "")) })} />
                            )}
                        </div>
                        <div className="afs-card-mini-foot">
                            <button type="button" className="afs-btn afs-btn-text" disabled={i === 0} onClick={() => patch({ stats: moveIn(stats, i, -1) })}>↑ Up</button>
                            <button type="button" className="afs-btn afs-btn-text" disabled={i === stats.length - 1} onClick={() => patch({ stats: moveIn(stats, i, 1) })}>↓ Down</button>
                            <ConfirmButton className="afs-del" onConfirm={() => patch({ stats: stats.filter((_, n) => n !== i) })}>Delete</ConfirmButton>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function ItemCard({ s, it, i, total, open, api }) {
    const upd = (p) => api.patchItem(s.id, it.id, p);
    const type = s.type;
    return (
        <article className={`afs-item${open ? " is-open" : ""}`} data-ed-item={`${s.id}::${it.id}`}>
            <div className="afs-item-head">
                <button type="button" className="afs-item-toggle" aria-expanded={open} onClick={() => api.setFocus(s.id, open ? null : it.id)}>
                    <span className="afs-item-n">{i + 1}</span>
                    <strong>{it.title || <em>Untitled</em>}</strong>
                    <Chevron />
                </button>
                <MiniButtons
                    index={i}
                    total={total}
                    onUp={() => api.moveItem(s.id, i, -1)}
                    onDown={() => api.moveItem(s.id, i, 1)}
                    onCopy={() => api.copyItem(s.id, i)}
                    onDelete={() => api.removeItem(s.id, it.id)}
                />
            </div>

            {open && (
                <div className="afs-item-body">
                    <div className="afs-grid">
                        <Field label="Title" value={it.title} onChange={(v) => upd({ title: v })} invalid={!String(it.title || "").trim()} wide />

                        {type === "cards" && (
                            <>
                                <Field label="Small label on the card" value={it.tag} onChange={(v) => upd({ tag: v })} placeholder="Example: Lab" />
                                <Field label="Description" value={it.text} onChange={(v) => upd({ text: v })} textarea wide />
                                <ImageField label="Photo" value={it.image} onChange={(v) => upd({ image: v })} />
                                <Chips label="Feature tags (optional)" values={it.specs || []} onChange={(v) => upd({ specs: v })} placeholder="Type a word, press Enter" help="Short words shown under the description, like Fixed-wing." />
                            </>
                        )}

                        {type === "programme" && (
                            <Field label="Extra note (optional)" value={it.text} onChange={(v) => upd({ text: v })} textarea wide />
                        )}

                        {type === "steps" && (
                            <>
                                <Field label="Description" value={it.text} onChange={(v) => upd({ text: v })} textarea wide />
                                <Chips label="Bullet points (optional)" values={it.points || []} onChange={(v) => upd({ points: v })} placeholder="Type a point, press Enter" />
                            </>
                        )}

                        {(type === "tiles" || type === "list") && (
                            <>
                                <Field label="Description" value={it.text} onChange={(v) => upd({ text: v })} textarea wide />
                                <Field label="Link to a page (optional)" value={it.href} onChange={(v) => upd({ href: v })} placeholder="/contact" help="Empty = just information, not clickable. Start with / for pages on this site." />
                                <Field label="Words on the link" value={it.cta} onChange={(v) => upd({ cta: v })} placeholder={type === "tiles" ? "Learn more" : "Open"} />
                            </>
                        )}

                        {type === "cta" && (
                            <>
                                <Field label="Small description" value={it.text} onChange={(v) => upd({ text: v })} wide />
                                <Field label="Link to page" value={it.href} onChange={(v) => upd({ href: v })} placeholder="/contact" invalid={!String(it.href || "").trim()} help="Start with / for pages on this site." wide />
                            </>
                        )}
                    </div>

                    {type !== "cta" && (
                        <details className="afs-adv">
                            <summary>Advanced options (most people can skip this)</summary>
                            <div className="afs-grid">
                                <Field
                                    label="Jump-link name"
                                    value={it.anchor}
                                    onChange={(v) => upd({ anchor: slug(v) })}
                                    help="Lets menu links like /coeuas/facilities#laboratories jump to this item. Do not change it if the site menu already uses it."
                                    wide
                                />
                            </div>
                        </details>
                    )}
                </div>
            )}
        </article>
    );
}

function SectionBody({ s, sections, focusItem, api }) {
    const items = s.items || [];
    const lay = LAYOUT[s.type] || LAYOUT.cards;
    const isCta = s.type === "cta";
    const patch = (p) => api.patchSection(s.id, p);
    const facts = s.facts || [];
    const setFact = (i, p) => patch({ facts: facts.map((f, n) => (n === i ? { ...f, ...p } : f)) });
    const link = s.link || { label: "", href: "" };

    return (
        <div className="afs-body-stack">
            <div className="afs-grid">
                {!isCta && <Field label="Name in the menu" value={s.label} onChange={(v) => patch({ label: v })} help="Short name shown in the sticky menu." />}
                {!isCta && <Field label="Small text above the title" value={s.eyebrow} onChange={(v) => patch({ eyebrow: v })} />}
                <Field label="Title" value={s.title} onChange={(v) => patch({ title: v })} invalid={!String(s.title || "").trim()} wide />
                <Field label="Short description" value={s.text} onChange={(v) => patch({ text: v })} textarea wide />
                {isCta && <Field label="Small print at the bottom" value={s.footer} onChange={(v) => patch({ footer: v })} wide />}
            </div>

            <div className="afs-block">
                <h4>Background colour</h4>
                <div className="afs-swatches" role="radiogroup" aria-label="Background colour">
                    {TONES.map((t) => (
                        <button type="button" role="radio" aria-checked={(s.tone || "dark") === t.value} className={(s.tone || "dark") === t.value ? "is-on" : ""} key={t.value} onClick={() => patch({ tone: t.value })}>
                            <i style={{ background: t.color }} />{t.name}
                        </button>
                    ))}
                </div>
            </div>

            <div className="afs-toggles">
                <Toggle checked={s.visible !== false} onChange={(v) => patch({ visible: v })} help="Turn off to hide it without deleting.">Show this section on the website</Toggle>
                {!isCta && <Toggle checked={s.nav !== false} onChange={(v) => patch({ nav: v })}>Show it in the sticky menu</Toggle>}
            </div>

            {s.type === "programme" && (
                <>
                    <div className="afs-block">
                        <h4>Main photo</h4>
                        <ImageField label="Photo" value={s.image} onChange={(v) => patch({ image: v })} />
                    </div>

                    <div className="afs-block">
                        <div className="afs-block-head">
                            <div><h4>Key facts</h4><p className="afs-help">Short pairs like "Site: Sungai Batu Pahat".</p></div>
                            <button type="button" className="afs-btn afs-btn-soft" onClick={() => patch({ facts: [...facts, { label: "", value: "" }] })}>+ Add a fact</button>
                        </div>
                        {facts.map((f, i) => (
                            <div className="afs-card-mini" key={i}>
                                <div className="afs-grid">
                                    <Field label="Label" value={f.label} onChange={(v) => setFact(i, { label: v })} />
                                    <Field label="Value" value={f.value} onChange={(v) => setFact(i, { value: v })} />
                                </div>
                                <div className="afs-card-mini-foot">
                                    <ConfirmButton className="afs-del" onConfirm={() => patch({ facts: facts.filter((_, n) => n !== i) })}>Delete</ConfirmButton>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="afs-block">
                        <h4>Button (optional)</h4>
                        <p className="afs-help">Leave both empty for no button.</p>
                        <div className="afs-grid">
                            <Field label="Words on the button" value={link.label} onChange={(v) => patch({ link: { ...link, label: v } })} />
                            <Field label="Opens page" value={link.href} onChange={(v) => patch({ link: { ...link, href: v } })} placeholder="/research" />
                        </div>
                    </div>

                    <Field label="Heading above the list of parts" value={s.partsTitle} onChange={(v) => patch({ partsTitle: v })} wide />
                </>
            )}

            <div className="afs-block">
                <div className="afs-block-head">
                    <div>
                        <h4>{isCta ? "Buttons" : s.type === "programme" ? "List of parts" : "Items in this section"}</h4>
                        <p className="afs-help">Click an item to edit it. Use the arrows to change the order.</p>
                    </div>
                    <button type="button" className="afs-btn afs-btn-soft" onClick={() => api.addItem(s.id)}>+ Add a {lay.item}</button>
                </div>
                <div className="afs-items">
                    {items.map((it, i) => (
                        <ItemCard key={it.id} s={s} it={it} i={i} total={items.length} open={focusItem === it.id} api={api} />
                    ))}
                    {items.length === 0 && <div className="afs-empty">Nothing here yet. Press "+ Add a {lay.item}".</div>}
                </div>
            </div>

            <details className="afs-adv">
                <summary>Advanced options (most people can skip this)</summary>
                <div className="afs-grid">
                    <SelectField
                        label="Section style"
                        value={s.type}
                        onChange={(v) => patch({ type: v, ...(v === "cta" ? { nav: false } : {}) })}
                        options={LAYOUTS.map((l) => ({ value: l.value, label: l.name }))}
                        help={lay.desc}
                    />
                    <CommitField
                        label="Section ID"
                        value={s.id}
                        onCommit={(v) => api.changeId(s.id, v)}
                        help="Used for jump links. Changing it can break menu links, so only change it if you know why."
                    />
                </div>
            </details>
        </div>
    );
}

/* ========================================================================
   RIGHT SIDE: LIVE PREVIEW
======================================================================== */

function PvImage({ file, hints, className = "" }) {
    const src = imgUrl(file);
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [src]);
    const live = !!src && !bad;
    return (
        <div className={`afs-pv-media ${className}${live ? " is-live" : ""}`}>
            {live ? <img src={src} alt="" onError={() => setBad(true)} /> : (
                <div className="afs-pv-ph"><PhotoIcon />{hints && <b>Photo slot</b>}</div>
            )}
        </div>
    );
}

const Empty = ({ children }) => <em className="afs-pv-empty">{children}</em>;

function LivePreview({ content, focus, onPick }) {
    const [device, setDevice] = useState("desktop");
    const width = DEVICES[device].w;
    const boxRef = useRef(null);
    const siteRef = useRef(null);
    const [boxW, setBoxW] = useState(640);
    const [siteH, setSiteH] = useState(900);

    useEffect(() => {
        const box = boxRef.current;
        const site = siteRef.current;
        if (!box || !site || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver(() => { setBoxW(box.clientWidth); setSiteH(site.offsetHeight); });
        ro.observe(box);
        ro.observe(site);
        return () => ro.disconnect();
    }, []);

    const scale = Math.min(1, Math.max(0.2, (boxW - 24) / width));

    /* scroll the preview to what is being edited */
    useEffect(() => {
        if (focus.from === "preview" || !boxRef.current || !siteRef.current || !focus.sec) return;
        const key = focus.item ? `${focus.sec}::${focus.item}` : focus.sec;
        const nodes = Array.from(boxRef.current.querySelectorAll("[data-pv]"));
        const el = nodes.find((n) => n.dataset.pv === key) || nodes.find((n) => n.dataset.pv === focus.sec);
        if (!el) return;
        const top = el.getBoundingClientRect().top - siteRef.current.getBoundingClientRect().top;
        boxRef.current.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }, [focus]);

    const c = content;
    const h = c.hero;
    const hints = c.settings?.showSlotHints !== false;
    const lines = (h.headline || []).filter((l) => l && l.trim());
    const shown = c.sections.filter((s) => s.visible !== false);
    const navList = shown.filter((s) => s.nav !== false && s.type !== "cta");
    const countOf = (id) => { const s = c.sections.find((x) => x.id === id); return s && s.items ? s.items.length : 0; };
    const stats = (h.stats || []).map((s) => ({ ...s, n: s.of ? countOf(s.of) : Number(s.value) || 0 }));

    const isFocus = (sec, item) => focus.sec === sec && (item ? focus.item === item : !focus.item);
    const pick = (sec, item = null) => (e) => { e.stopPropagation(); onPick(sec, item); };
    const itemProps = (s, it) => ({
        "data-pv": `${s.id}::${it.id}`,
        onClick: pick(s.id, it.id),
        className: isFocus(s.id, it.id) ? "is-focus" : "",
    });

    const Head = ({ s, n }) => (
        <header className="afs-pv-head">
            <p className="afs-pv-kicker"><span>{pad(n)}</span>{s.eyebrow || s.label || <Empty>Small text</Empty>}</p>
            <h2>{s.title || <Empty>Add a title</Empty>}</h2>
            {s.text && <p className="afs-pv-lede">{s.text}</p>}
        </header>
    );

    const body = (s, n) => {
        const items = s.items || [];
        const cls = (it, base) => `${base} ${itemProps(s, it).className}`;
        switch (s.type) {
            case "cards":
                return (
                    <div className="afs-pv-wrap">
                        <Head s={s} n={n} />
                        <div className="afs-pv-cards">
                            {items.map((it) => (
                                <article key={it.id} data-pv={`${s.id}::${it.id}`} onClick={pick(s.id, it.id)} className={cls(it, "afs-pv-card")}>
                                    <PvImage file={it.image} hints={hints} />
                                    <div className="afs-pv-card-body">
                                        {it.tag && <span className="afs-pv-tag">{it.tag}</span>}
                                        <h3>{it.title || <Empty>Untitled</Empty>}</h3>
                                        <p>{it.text}</p>
                                        {it.specs && it.specs.length > 0 && <ul className="afs-pv-specs">{it.specs.map((x) => <li key={x}>{x}</li>)}</ul>}
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>
                );
            case "programme":
                return (
                    <div className="afs-pv-wrap">
                        <Head s={s} n={n} />
                        <div className="afs-pv-prog">
                            <div>
                                <dl className="afs-pv-facts">
                                    {(s.facts || []).map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
                                </dl>
                                {s.link && s.link.label && <span className="afs-pv-btn">{s.link.label} →</span>}
                            </div>
                            <PvImage file={s.image} hints={hints} className="is-wide" />
                        </div>
                        {items.length > 0 && (
                            <>
                                {s.partsTitle && <h3 className="afs-pv-sub">{s.partsTitle}</h3>}
                                <ul className="afs-pv-parts">
                                    {items.map((p) => (
                                        <li key={p.id} data-pv={`${s.id}::${p.id}`} onClick={pick(s.id, p.id)} className={isFocus(s.id, p.id) ? "is-focus" : ""}>
                                            <b>{p.title || <Empty>Untitled</Empty>}</b>
                                            {p.text && <small>{p.text}</small>}
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </div>
                );
            case "steps":
                return (
                    <div className="afs-pv-wrap">
                        <Head s={s} n={n} />
                        <ol className="afs-pv-steps">
                            {items.map((it, i) => (
                                <li key={it.id} data-pv={`${s.id}::${it.id}`} onClick={pick(s.id, it.id)} className={cls(it, "afs-pv-step")}>
                                    <span className="afs-pv-step-n">{i + 1}</span>
                                    <h3>{it.title || <Empty>Untitled</Empty>}</h3>
                                    <p>{it.text}</p>
                                    {it.points && it.points.length > 0 && <ul className="afs-pv-points">{it.points.map((x) => <li key={x}>{x}</li>)}</ul>}
                                </li>
                            ))}
                        </ol>
                    </div>
                );
            case "tiles":
                return (
                    <div className="afs-pv-wrap">
                        <Head s={s} n={n} />
                        <div className="afs-pv-tiles">
                            {items.map((it) => (
                                <div key={it.id} data-pv={`${s.id}::${it.id}`} onClick={pick(s.id, it.id)} className={cls(it, "afs-pv-tile")}>
                                    <h3>{it.title || <Empty>Untitled</Empty>}</h3>
                                    {it.text && <p>{it.text}</p>}
                                    {it.href && <span className="afs-pv-more">{it.cta || "Learn more"} →</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                );
            case "list":
                return (
                    <div className="afs-pv-wrap afs-pv-split">
                        <Head s={s} n={n} />
                        <div className="afs-pv-rows">
                            {items.map((it) => (
                                <div key={it.id} data-pv={`${s.id}::${it.id}`} onClick={pick(s.id, it.id)} className={cls(it, "afs-pv-row")}>
                                    <span><b>{it.title || <Empty>Untitled</Empty>}</b>{it.text && <small>{it.text}</small>}</span>
                                    {it.href && <span className="afs-pv-more">{it.cta || "Open"} →</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                );
            case "cta":
                return (
                    <div className="afs-pv-wrap afs-pv-cta">
                        <div>
                            <h2>{s.title || <Empty>Add a title</Empty>}</h2>
                            {s.text && <p className="afs-pv-lede">{s.text}</p>}
                            {s.footer && <p className="afs-pv-foot">{s.footer}</p>}
                        </div>
                        <div className="afs-pv-cta-links">
                            {items.map((it, i) => (
                                <div key={it.id} data-pv={`${s.id}::${it.id}`} onClick={pick(s.id, it.id)} className={cls(it, "afs-pv-cta-link")}>
                                    <span className="afs-pv-cta-n">{pad(i)}</span>
                                    <span><b>{it.title || <Empty>Untitled</Empty>}</b>{it.text && <small>{it.text}</small>}</span>
                                    <span>→</span>
                                </div>
                            ))}
                        </div>
                    </div>
                );
            default:
                return null;
        }
    };

    return (
        <div className="afs-pv">
            <div className="afs-pv-bar">
                <div className="afs-pv-title">
                    <span className="afs-live-dot" />
                    <div><strong>Live draft preview</strong><small>Updates as you type. Click anything to edit it.</small></div>
                </div>
                <div className="afs-seg" role="group" aria-label="Preview size">
                    {Object.entries(DEVICES).map(([k, d]) => (
                        <button type="button" key={k} className={device === k ? "is-on" : ""} onClick={() => setDevice(k)}>{d.name}</button>
                    ))}
                </div>
            </div>

            <div className="afs-pv-scroll" ref={boxRef}>
                <div className="afs-pv-sizer" style={{ width: width * scale, height: siteH * scale }}>
                    <div className="afs-pv-site" data-device={device} ref={siteRef} style={{ width, transform: `scale(${scale})` }}>

                        <header
                            className={`afs-pv-hero${isFocus("hero") ? " is-focus" : ""}`}
                            data-pv="hero"
                            onClick={pick("hero")}
                        >
                            {h.image && <PvHeroBg file={h.image} />}
                            <div className="afs-pv-hero-copy">
                                <p className="afs-pv-eyebrow"><i />{h.eyebrow || <Empty>Small text</Empty>}</p>
                                <h1>
                                    {lines.length ? lines.map((l, i) => (
                                        <span key={i} className={h.highlight && l === h.highlight ? "afs-pv-hl" : ""}>{l}</span>
                                    )) : <Empty>Write a headline</Empty>}
                                </h1>
                                <p className="afs-pv-hero-lede">{h.lead || <Empty>Write the intro text</Empty>}</p>
                                <div className="afs-pv-hero-cta">
                                    {h.primary && h.primary.label && <span className="afs-pv-btn">{h.primary.label} →</span>}
                                    {h.secondary && h.secondary.label && <span className="afs-pv-btn is-ghost">{h.secondary.label} →</span>}
                                </div>
                            </div>
                            {stats.length > 0 && (
                                <div className="afs-pv-glance">
                                    <div className="afs-pv-glance-bar">
                                        <span>At a glance</span>
                                        {h.caption && (h.caption.place || h.caption.note) && <span><b>{h.caption.place}</b> · {h.caption.note}</span>}
                                    </div>
                                    <div className="afs-pv-glance-grid">
                                        {stats.map((s, i) => (
                                            <div key={i}>
                                                <strong>{s.n}</strong>
                                                <span>{s.label}</span>
                                                {s.note && <p>{s.note}</p>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </header>

                        {navList.length > 0 && (
                            <nav className="afs-pv-nav"><ul>{navList.map((s) => <li key={s.id} className={focus.sec === s.id ? "is-on" : ""}>{s.label || s.title}</li>)}</ul></nav>
                        )}

                        {c.sections.map((s) => {
                            if (s.visible === false) {
                                return (
                                    <div className={`afs-pv-hidden${isFocus(s.id) ? " is-focus" : ""}`} key={s.id} data-pv={s.id} onClick={pick(s.id)}>
                                        Hidden section: <b>{s.title || s.label}</b> (visitors cannot see this)
                                    </div>
                                );
                            }
                            const idx = Math.max(0, navList.findIndex((x) => x.id === s.id));
                            return (
                                <section
                                    key={s.id}
                                    data-pv={s.id}
                                    onClick={pick(s.id)}
                                    className={`afs-pv-sec tone-${s.tone || "dark"} type-${s.type}${isFocus(s.id) || (focus.sec === s.id && !focus.item) ? " is-focus" : ""}`}
                                >
                                    {body(s, idx)}
                                </section>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}

function PvHeroBg({ file }) {
    const src = imgUrl(file);
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [src]);
    if (!src || bad) return null;
    return <div className="afs-pv-hero-bg"><img src={src} alt="" onError={() => setBad(true)} /></div>;
}

/* ========================================================================
   PAGE
======================================================================== */

export default function AdminCOEUASFacilitiesandServices() {
    const { props } = usePage();
    const incoming = useMemo(
        () => normalizeContent(clone(props.facilitiesContent || props.content || DEFAULT_CONTENT)),
        [props.facilitiesContent, props.content]
    );

    const [content, setContentState] = useState(() => clone(incoming));
    const [saved, setSaved] = useState(() => clone(incoming));
    const contentRef = useRef(content);
    const past = useRef([]);
    const future = useRef([]);
    const lastPush = useRef(0);

    const [focus, setFocusState] = useState({ sec: "hero", item: null, from: "editor" });
    const [adding, setAdding] = useState(false);
    const [saving, setSaving] = useState(false);
    const [problems, setProblems] = useState([]);
    const [toast, setToast] = useState(null);
    const [draftOffer, setDraftOffer] = useState(null);
    const [mobileView, setMobileView] = useState("edit");
    const [guideHidden, setGuideHidden] = useState(() => {
        try { return localStorage.getItem(GUIDE_KEY) === "1"; } catch { return false; }
    });
    const editorRef = useRef(null);

    /* ---- load / reload from the server ---- */
    useEffect(() => {
        const next = clone(incoming);
        contentRef.current = next;
        setContentState(next);
        setSaved(clone(next));
        past.current = [];
        future.current = [];
        try {
            const raw = localStorage.getItem(DRAFT_KEY);
            if (raw) {
                const d = normalizeContent(JSON.parse(raw));
                if (!same(d, next)) setDraftOffer(d);
                else localStorage.removeItem(DRAFT_KEY);
            }
        } catch { /* ignore */ }
    }, [incoming]);

    const dirty = useMemo(() => !same(content, saved), [content, saved]);

    /* ---- all edits go through commit() so Undo / Redo work ---- */
    const commit = useCallback((updater) => {
        const old = contentRef.current;
        const next = typeof updater === "function" ? updater(old) : updater;
        if (next === old) return;
        const now = Date.now();
        if (now - lastPush.current > 700) {
            past.current.push(old);
            if (past.current.length > 100) past.current.shift();
        }
        lastPush.current = now;
        future.current = [];
        contentRef.current = next;
        setContentState(next);
    }, []);

    const undo = () => {
        const prev = past.current.pop();
        if (!prev) return;
        future.current.push(contentRef.current);
        contentRef.current = prev;
        lastPush.current = 0;
        setContentState(prev);
    };
    const redo = () => {
        const nxt = future.current.pop();
        if (!nxt) return;
        past.current.push(contentRef.current);
        contentRef.current = nxt;
        lastPush.current = 0;
        setContentState(nxt);
    };

    /* ---- remember unsaved work in this browser ---- */
    useEffect(() => {
        if (draftOffer) return undefined;
        const t = setTimeout(() => {
            try {
                if (dirty) localStorage.setItem(DRAFT_KEY, JSON.stringify(content));
                else localStorage.removeItem(DRAFT_KEY);
            } catch { /* ignore */ }
        }, 600);
        return () => clearTimeout(t);
    }, [content, dirty, draftOffer]);

    /* warn before closing the tab with unsaved changes */
    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    /* toast disappears by itself */
    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 4500);
        return () => clearTimeout(t);
    }, [toast]);

    const flash = (text, kind = "ok") => setToast({ text, kind });

    /* ---- focus: which block is open ---- */
    const setFocus = useCallback((sec, item = null, from = "editor") => setFocusState({ sec, item, from }), []);

    const onPickFromPreview = useCallback((sec, item) => {
        setFocusState({ sec, item, from: "preview" });
        setMobileView("edit");
    }, []);

    useEffect(() => {
        if (focus.from === "editor" || !editorRef.current || !focus.sec) return;
        const t = setTimeout(() => {
            const all = Array.from(editorRef.current.querySelectorAll("[data-ed], [data-ed-item]"));
            const el = (focus.item && all.find((n) => n.dataset.edItem === `${focus.sec}::${focus.item}`))
                || all.find((n) => n.dataset.ed === focus.sec);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
        return () => clearTimeout(t);
    }, [focus]);

    /* ---- editing functions ---- */
    const patchHero = (p) => commit((o) => ({ ...o, hero: { ...o.hero, ...p } }));
    const patchSettings = (p) => commit((o) => ({ ...o, settings: { ...o.settings, ...p } }));
    const patchSection = (id, p) => commit((o) => ({ ...o, sections: o.sections.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
    const mapItems = (id, fn) => commit((o) => ({ ...o, sections: o.sections.map((s) => (s.id === id ? { ...s, items: fn(s.items || [], s) } : s)) }));

    const api = {
        patchSection,
        setFocus,
        patchItem: (sid, iid, p) => mapItems(sid, (items) => items.map((it) => (it.id === iid ? { ...it, ...p } : it))),
        addItem: (sid) => {
            const section = contentRef.current.sections.find((s) => s.id === sid);
            const it = blankItem(section.type);
            mapItems(sid, (items) => [...items, it]);
            setFocus(sid, it.id, "add");
        },
        removeItem: (sid, iid) => { mapItems(sid, (items) => items.filter((it) => it.id !== iid)); setFocus(sid, null); },
        moveItem: (sid, i, dir) => mapItems(sid, (items) => moveIn(items, i, dir)),
        copyItem: (sid, i) => {
            const copyId = newId();
            mapItems(sid, (items) => {
                const next = [...items];
                next.splice(i + 1, 0, { ...clone(items[i]), id: copyId, anchor: items[i].anchor ? "" : items[i].anchor, title: `${items[i].title} (copy)` });
                return next;
            });
            setFocus(sid, copyId, "add");
        },
        changeId: (oldId, raw) => {
            const id = slug(raw);
            const cur = contentRef.current;
            if (!id) { flash("The ID cannot be empty.", "error"); return; }
            if (cur.sections.some((s) => s.id === id && s.id !== oldId)) { flash("Another section already uses that ID.", "error"); return; }
            commit((o) => ({
                ...o,
                hero: {
                    ...o.hero,
                    stats: (o.hero.stats || []).map((st) => (st.of === oldId ? { ...st, of: id } : st)),
                    primary: o.hero.primary && o.hero.primary.target === oldId ? { ...o.hero.primary, target: id } : o.hero.primary,
                },
                sections: o.sections.map((s) => (s.id === oldId ? { ...s, id } : s)),
            }));
            setFocusState((f) => (f.sec === oldId ? { ...f, sec: id } : f));
        },
    };

    const addSection = (type) => {
        const cur = contentRef.current;
        const sec = blankSection(type, cur.sections);
        commit((o) => {
            const list = [...o.sections];
            const last = list[list.length - 1];
            if (type !== "cta" && last && last.type === "cta") list.splice(list.length - 1, 0, sec);
            else list.push(sec);
            return { ...o, sections: list };
        });
        setAdding(false);
        setFocus(sec.id, null, "add");
        flash("New section added. Change the words, then press Save.");
    };

    const moveSection = (i, dir) => commit((o) => ({ ...o, sections: moveIn(o.sections, i, dir) }));
    const removeSection = (id) => {
        commit((o) => ({ ...o, sections: o.sections.filter((s) => s.id !== id) }));
        setFocus(null);
    };
    const copySection = (i) => {
        const cur = contentRef.current;
        const src = cur.sections[i];
        const id = uniqueSectionId(`${src.id}-copy`, cur.sections);
        commit((o) => {
            const list = [...o.sections];
            list.splice(i + 1, 0, {
                ...clone(src),
                id,
                title: `${src.title} (copy)`,
                label: `${src.label || src.title} (copy)`,
                items: (src.items || []).map((it) => ({ ...clone(it), id: newId(), anchor: "" })),
            });
            return { ...o, sections: list };
        });
        setFocus(id, null, "add");
    };

    /* ---- save ---- */
    const save = useCallback(() => {
        const errs = validate(contentRef.current);
        if (errs.length) {
            setProblems(errs);
            flash("Please fix the red items first.", "error");
            return;
        }
        setProblems([]);
        setSaving(true);
        const payload = cleanForSave(contentRef.current);
        router.put(SAVE_URL, { content: payload }, {
            preserveScroll: true,
            onSuccess: () => {
                setSaved(clone(contentRef.current));
                try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
                flash("Saved. Your website page now shows these changes.");
            },
            onError: (errors) => {
                const text = Object.values(errors || {}).join(" ") || "We could not save. Please try again.";
                flash(text, "error");
            },
            onFinish: () => setSaving(false),
        });
    }, []);

    const saveRef = useRef(save);
    useEffect(() => { saveRef.current = save; }, [save]);
    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    const discard = () => {
        const base = clone(saved);
        past.current.push(contentRef.current);
        contentRef.current = base;
        setContentState(base);
        setProblems([]);
        flash("Your unsaved changes were removed.");
    };

    const restoreDraft = () => {
        commit(draftOffer);
        setDraftOffer(null);
        flash("Your earlier unsaved work is back.");
    };
    const dropDraft = () => {
        try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
        setDraftOffer(null);
    };

    const sections = content.sections;
    const visibleCount = sections.filter((s) => s.visible !== false).length;
    const toggleOpen = (id) => setFocus(focus.sec === id ? null : id, null, "editor");
    const errorIds = new Set(problems.map((p) => p.sec));

    return (
        <main className="afs-admin">
            {/* ---------- top bar ---------- */}
            <header className="afs-top">
                <div className="afs-top-title">
                    <span className="afs-eyebrow">COE-UAS / Website editor</span>
                    <h1>Facilities &amp; Services page</h1>
                    <div className="afs-top-status">
                        <span className={`afs-pill ${dirty ? "is-dirty" : "is-clean"}`}>{dirty ? "Not saved yet" : "Everything is saved"}</span>
                        <span className="afs-pill">{visibleCount} sections visible</span>
                    </div>
                </div>
                <div className="afs-top-actions">
                    <button type="button" className="afs-btn afs-btn-outline" onClick={undo} disabled={!past.current.length} title="Undo">↶ Undo</button>
                    <button type="button" className="afs-btn afs-btn-outline" onClick={redo} disabled={!future.current.length} title="Redo">↷ Redo</button>
                    <a className="afs-btn afs-btn-outline" href={LIVE_URL} target="_blank" rel="noreferrer">View live page ↗</a>
                    {dirty && <button type="button" className="afs-btn afs-btn-outline" onClick={discard} disabled={saving}>Throw away changes</button>}
                    <button type="button" className="afs-btn afs-btn-primary" onClick={save} disabled={!dirty || saving}>
                        {saving ? "Saving..." : "Save changes"}
                    </button>
                </div>
            </header>

            {draftOffer && (
                <div className="afs-banner is-info">
                    <p><b>We found unsaved work from last time.</b> Do you want it back?</p>
                    <div>
                        <button type="button" className="afs-btn afs-btn-primary" onClick={restoreDraft}>Yes, bring it back</button>
                        <button type="button" className="afs-btn afs-btn-outline" onClick={dropDraft}>No, start fresh</button>
                    </div>
                </div>
            )}

            {!guideHidden && (
                <div className="afs-guide">
                    <ol>
                        <li><b>1</b><span>Click a block on the left to open it.</span></li>
                        <li><b>2</b><span>Change the words. The preview on the right changes straight away.</span></li>
                        <li><b>3</b><span>Press <em>Save changes</em> when you are happy.</span></li>
                    </ol>
                    <button type="button" className="afs-btn afs-btn-text" onClick={() => { setGuideHidden(true); try { localStorage.setItem(GUIDE_KEY, "1"); } catch { /* ignore */ } }}>Got it, hide this</button>
                </div>
            )}

            {problems.length > 0 && (
                <div className="afs-banner is-error" role="alert">
                    <div>
                        <p><b>Almost there. Please fix these first:</b></p>
                        <ul>
                            {problems.map((p, i) => (
                                <li key={i}>
                                    <button type="button" onClick={() => { setFocus(p.sec, p.item || null, "add"); setMobileView("edit"); }}>{p.text}</button>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <button type="button" className="afs-x" aria-label="Close" onClick={() => setProblems([])}>×</button>
                </div>
            )}

            {/* phone / small screen switch */}
            <div className="afs-mobile-tabs" role="tablist">
                <button type="button" className={mobileView === "edit" ? "is-on" : ""} onClick={() => setMobileView("edit")}>Edit</button>
                <button type="button" className={mobileView === "preview" ? "is-on" : ""} onClick={() => setMobileView("preview")}>Preview</button>
            </div>

            <div className={`afs-workspace view-${mobileView}`}>
                {/* ---------- LEFT: editor ---------- */}
                <div className="afs-editor" ref={editorRef}>
                    <Panel
                        id="hero"
                        number="★"
                        title="Top of the page"
                        subtitle="Headline, intro, buttons and big numbers"
                        open={focus.sec === "hero"}
                        onToggle={() => toggleOpen("hero")}
                        tags={errorIds.has("hero") && <span className="afs-tag-error">Fix</span>}
                    >
                        <HeroEditor hero={content.hero} sections={sections} patch={patchHero} />
                    </Panel>

                    <div className="afs-divider"><span>Sections (in the order visitors see them)</span></div>

                    {sections.map((s, i) => (
                        <Panel
                            key={s.id}
                            id={s.id}
                            number={pad(i)}
                            title={s.title || "Untitled section"}
                            subtitle={`${(LAYOUT[s.type] || LAYOUT.cards).name} · ${(s.items || []).length} ${(LAYOUT[s.type] || LAYOUT.cards).item}${(s.items || []).length === 1 ? "" : "s"}`}
                            open={focus.sec === s.id}
                            onToggle={() => toggleOpen(s.id)}
                            tags={
                                <>
                                    {s.visible === false && <span className="afs-tag-hidden">Hidden</span>}
                                    {errorIds.has(s.id) && <span className="afs-tag-error">Fix</span>}
                                </>
                            }
                            actions={
                                <MiniButtons
                                    index={i}
                                    total={sections.length}
                                    onUp={() => moveSection(i, -1)}
                                    onDown={() => moveSection(i, 1)}
                                    onCopy={() => copySection(i)}
                                    onDelete={() => removeSection(s.id)}
                                />
                            }
                        >
                            <SectionBody s={s} sections={sections} focusItem={focus.sec === s.id ? focus.item : null} api={api} />
                        </Panel>
                    ))}

                    <div className="afs-add">
                        {!adding ? (
                            <button type="button" className="afs-btn afs-btn-primary afs-btn-wide" onClick={() => setAdding(true)}>+ Add a new section</button>
                        ) : (
                            <div className="afs-add-box">
                                <div className="afs-block-head">
                                    <div><h4>What kind of section do you want?</h4><p className="afs-help">Pick the one that looks closest. You can change the words afterwards.</p></div>
                                    <button type="button" className="afs-btn afs-btn-text" onClick={() => setAdding(false)}>Cancel</button>
                                </div>
                                <div className="afs-layouts">
                                    {LAYOUTS.map((l) => (
                                        <button type="button" key={l.value} className="afs-layout" onClick={() => addSection(l.value)}>
                                            <LayoutSketch type={l.value} />
                                            <strong>{l.name}</strong>
                                            <small>{l.desc}</small>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="afs-divider"><span>Other</span></div>

                    <Panel
                        id="settings"
                        number="⚙"
                        title="Page settings"
                        subtitle="Photo hints and starting over"
                        open={focus.sec === "settings"}
                        onToggle={() => toggleOpen("settings")}
                    >
                        <div className="afs-body-stack">
                            <Toggle
                                checked={content.settings?.showSlotHints !== false}
                                onChange={(v) => patchSettings({ showSlotHints: v })}
                                help="Shows the words “Photo slot” on empty picture boxes. Turn this OFF when the website goes live."
                            >
                                Show “Photo slot” hints
                            </Toggle>
                            <div className="afs-block">
                                <h4>Start again from the original text</h4>
                                <p className="afs-help">Puts back the text the page came with. You can still press Undo before saving.</p>
                                <ConfirmButton className="afs-btn afs-btn-outline" yes="Yes, restore" onConfirm={() => { commit(normalizeContent(clone(DEFAULT_CONTENT))); flash("Original text restored. Press Save to keep it, or Undo to go back."); }}>
                                    Restore original text
                                </ConfirmButton>
                            </div>
                            <p className="afs-help">Tip: press <b>Ctrl + S</b> (or <b>Cmd + S</b>) to save quickly.</p>
                        </div>
                    </Panel>
                </div>

                {/* ---------- RIGHT: live preview ---------- */}
                <aside className="afs-preview-col">
                    <LivePreview content={content} focus={focus} onPick={onPickFromPreview} />
                </aside>
            </div>

            {toast && <div className={`afs-toast is-${toast.kind}`} role="status">{toast.text}</div>}

            {dirty && (
                <div className="afs-savebar">
                    <span><i className="afs-save-dot" />You have changes that are not saved yet.</span>
                    <button type="button" className="afs-btn afs-btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
                </div>
            )}
        </main>
    );
}

/* tiny pictures that show what each section style looks like */
function LayoutSketch({ type }) {
    const box = (x, y, w, h, k) => <rect key={k} x={x} y={y} width={w} height={h} rx="3" />;
    const shapes = {
        cards: [box(4, 6, 24, 38, 1), box(33, 6, 24, 38, 2), box(62, 6, 24, 38, 3)],
        programme: [box(4, 6, 36, 18, 1), box(46, 6, 40, 18, 2), box(4, 30, 12, 14, 3), box(20, 30, 12, 14, 4), box(36, 30, 12, 14, 5), box(52, 30, 12, 14, 6)],
        steps: [box(4, 14, 18, 22, 1), box(26, 14, 18, 22, 2), box(48, 14, 18, 22, 3), box(70, 14, 16, 22, 4)],
        tiles: [box(4, 6, 24, 16, 1), box(33, 6, 24, 16, 2), box(62, 6, 24, 16, 3), box(4, 28, 24, 16, 4), box(33, 28, 24, 16, 5), box(62, 28, 24, 16, 6)],
        list: [box(4, 8, 24, 34, 1), box(34, 8, 52, 8, 2), box(34, 21, 52, 8, 3), box(34, 34, 52, 8, 4)],
        cta: [box(4, 10, 36, 30, 1), box(46, 10, 40, 8, 2), box(46, 21, 40, 8, 3), box(46, 32, 40, 8, 4)],
    };
    return <svg className="afs-sketch" viewBox="0 0 90 50" aria-hidden="true">{shapes[type]}</svg>;
}
