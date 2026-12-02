import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import { normaliseContent } from "../../data/COEUAS-data/publicationsContent";
import "../../../css/admin-COEUAS-css/admin-publication.css";

/* =========================================================
   COE-UAS ADMIN: PUBLICATIONS AND IMPACT
   Left: simple step-by-step editor.  Right: live draft preview.

   Inertia prop (optional):  publicationContent
   Save endpoint:            PUT /admin/coeuas/publications/content
========================================================= */

const SAVE_URL = "/admin/coeuas/publications/content";

const STEPS = [
    { id: "banner", label: "Top banner", hint: "The big title at the top", section: "hero" },
    { id: "publications", label: "Papers and books", hint: "Add or edit publications", section: "publications" },
    { id: "impact", label: "Numbers and charts", hint: "Citations, years, people", section: "citations" },
    { id: "highlights", label: "Yearly highlights", hint: "Awards and milestones", section: "highlights" },
    { id: "wording", label: "Page wording", hint: "Headings and short texts", section: "publications" },
    { id: "setup", label: "Page setup", hint: "Show, hide, reorder, categories", section: "hero" },
];

const SECTION_TO_STEP = {
    hero: "banner", publications: "publications", citations: "impact",
    highlights: "highlights", archive: "publications", cta: "wording",
};

const SECTION_NAMES = {
    hero: "Top banner", publications: "Publications list", citations: "Citations and impact",
    highlights: "Yearly highlights", archive: "Research archive", cta: "Closing links",
};

const TEXT_LABELS = {
    title: "Big heading", text: "Short description under the heading",
    searchPlaceholder: "Hint inside the search box", allLabel: "Name of the “all” tab",
    empty: "Message when nothing is found", more: "“Show more” button",
    clear: "“Clear filters” button", indicatorsTitle: "Title above the numbers",
    membersTitle: "Title above the member table", profileLink: "“View profile” link",
};
const TEXT_GROUPS = { publications: "Publications list", citations: "Citations and impact", highlights: "Yearly highlights", archive: "Research archive" };

/* ---------- small helpers ---------- */
const clone = (v) => JSON.parse(JSON.stringify(v));
const makeId = (p = "item") => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const num = (n) => Number(n || 0).toLocaleString();
const toNum = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const thisYear = () => new Date().getFullYear();

function setAtPath(obj, path, value) {
    const next = clone(obj);
    const keys = path.split(".");
    let cur = next;
    keys.slice(0, -1).forEach((k) => { cur = cur[k]; });
    cur[keys[keys.length - 1]] = value;
    return next;
}

/* turns what the editor holds into clean data for the server */
function cleanForSave(d) {
    const c = clone(d);
    c.hero.headline = (c.hero.headline || []).map((l) => l.trim()).filter(Boolean);
    c.hero.stats = (c.hero.stats || []).map((s) => ({ ...s, value: toNum(s.value) }));
    c.indicators = (c.indicators || []).map((s) => ({ ...s, value: toNum(s.value) }));
    c.yearly = (c.yearly || []).map((y) => ({ year: toNum(y.year), pubs: toNum(y.pubs), cites: toNum(y.cites) })).sort((a, b) => a.year - b.year);
    c.members = (c.members || []).map((m) => ({ ...m, pubs: toNum(m.pubs), citations: toNum(m.citations), hIndex: toNum(m.hIndex) }));
    c.publications = (c.publications || []).map((p) => ({ ...p, year: toNum(p.year), cites: toNum(p.cites) }));
    c.highlights = (c.highlights || []).map((h) => ({ ...h, year: toNum(h.year) }));
    return c;
}

const newPublication = () => ({
    id: makeId("pub"), type: "journal", year: thisYear(), cites: 0, status: "submitted",
    group: "", members: [], authors: [], venue: "", title: "", url: "",
});

/* =========================================================
   FORM PIECES
========================================================= */

function Field({ label, value, onChange, type = "text", placeholder = "", hint = "", textarea = false, rows = 3, className = "" }) {
    return (
        <label className={`ap-field ${className}`}>
            <span className="ap-field-label">{label}</span>
            {textarea ? (
                <textarea className="ap-input" rows={rows} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            ) : (
                <input className="ap-input" type={type} min={type === "number" ? 0 : undefined} inputMode={type === "number" ? "numeric" : undefined}
                    value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            )}
            {hint && <small className="ap-hint">{hint}</small>}
        </label>
    );
}

function SelectField({ label, value, options, onChange, hint, className = "" }) {
    return (
        <label className={`ap-field ${className}`}>
            <span className="ap-field-label">{label}</span>
            <select className="ap-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {hint && <small className="ap-hint">{hint}</small>}
        </label>
    );
}

function Toggle({ label, checked, onChange }) {
    return (
        <label className="ap-toggle">
            <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
            <i />
            <span>{label}</span>
        </label>
    );
}

/* authors typed with commas: keep what the person types, store a clean list */
function AuthorsField({ value, onChange }) {
    const [text, setText] = useState((value || []).join(", "));
    return (
        <Field label="Authors" className="ap-full" value={text}
            hint="Type the names one after another, with a comma between them."
            onChange={(t) => { setText(t); onChange(t.split(",").map((s) => s.trim()).filter(Boolean)); }} />
    );
}

function Card({ title, help, action, children }) {
    return (
        <section className="ap-card">
            <div className="ap-card-head">
                <div>
                    <h2>{title}</h2>
                    {help && <p>{help}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

function Empty({ text }) {
    return <div className="ap-empty">{text}</div>;
}

function RemoveBtn({ onClick, label = "Delete" }) {
    return <button type="button" className="ap-x" onClick={onClick} aria-label={label} title={label}>×</button>;
}

/* =========================================================
   STEP 1: TOP BANNER
========================================================= */

function BannerEditor({ data, updatePath }) {
    const hero = data.hero;
    const lines = hero.headline || [];
    const setHero = (k, v) => updatePath(`hero.${k}`, v);

    const setHeadline = (text) => {
        const next = text.split("\n");
        const idx = lines.indexOf(hero.highlight);
        updatePath("hero.headline", next);
        updatePath("hero.highlight", idx >= 0 && next[idx] ? next[idx] : "");
    };

    const setStat = (i, k, v) => {
        const stats = clone(hero.stats || []);
        stats[i] = { ...stats[i], [k]: v };
        setHero("stats", stats);
    };

    return (
        <div className="ap-stack">
            <Card title="Title and introduction" help="This is the first thing visitors read.">
                <div className="ap-grid">
                    <Field label="Small line above the title" value={hero.eyebrow} onChange={(v) => setHero("eyebrow", v)} />
                    <SelectField label="Which title line has the colour?" value={hero.highlight || ""}
                        options={[{ value: "", label: "None" }, ...lines.filter(Boolean).map((l) => ({ value: l, label: l }))]}
                        onChange={(v) => setHero("highlight", v)} />
                    <Field label="Title" className="ap-full" textarea rows={4} value={lines.join("\n")} onChange={setHeadline}
                        hint="Press Enter to start a new line. Each line is shown on its own row." />
                    <Field label="Introduction" className="ap-full" textarea rows={3} value={hero.lead} onChange={(v) => setHero("lead", v)} />
                    <Field label="Background picture (web address)" className="ap-full" value={hero.image} placeholder="/images/coeuas/publications-hero.jpg"
                        hint="Optional. Leave empty to use the plain dark background." onChange={(v) => setHero("image", v)} />
                </div>
                {hero.image && <div className="ap-thumb"><img src={hero.image} alt="Banner background preview" /></div>}
            </Card>

            <Card title="Two buttons" help="Each button scrolls the visitor to a part of the page.">
                {["primary", "secondary"].map((k, n) => (
                    <div className="ap-grid" key={k}>
                        <Field label={`Button ${n + 1} text`} value={hero[k]?.label} onChange={(v) => setHero(k, { ...hero[k], label: v })} />
                        <SelectField label={`Button ${n + 1} goes to`} value={hero[k]?.target}
                            options={data.sections.filter((s) => s.id !== "hero").map((s) => ({ value: s.id, label: SECTION_NAMES[s.id] || s.id }))}
                            onChange={(v) => setHero(k, { ...hero[k], target: v })} />
                    </div>
                ))}
            </Card>

            <Card title="Quick numbers" help="Big figures shown at the bottom of the banner. Copy them from Scopus so they match the official count."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => setHero("stats", [...(hero.stats || []), { label: "New number", value: 0, note: "" }])}>+ Add number</button>}>
                {(hero.stats || []).length === 0 && <Empty text="No numbers yet. Click “Add number”." />}
                <div className="ap-list">
                    {(hero.stats || []).map((s, i) => (
                        <div className="ap-item" key={i}>
                            <div className="ap-item-head"><strong>{s.label || "New number"}</strong><RemoveBtn onClick={() => setHero("stats", hero.stats.filter((_, x) => x !== i))} /></div>
                            <div className="ap-grid ap-grid-3">
                                <Field label="Name" value={s.label} onChange={(v) => setStat(i, "label", v)} />
                                <Field label="Number" type="number" value={s.value} onChange={(v) => setStat(i, "value", v)} />
                                <Field label="Small note" value={s.note} onChange={(v) => setStat(i, "note", v)} />
                            </div>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}

/* =========================================================
   STEP 2: PUBLICATIONS
========================================================= */

function PublicationsEditor({ data, update }) {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [open, setOpen] = useState(null);
    const [limit, setLimit] = useState(15);

    const typeLabel = (id) => data.types.find((t) => t.id === id)?.label || id;

    const list = useMemo(() => {
        const q = search.toLowerCase().trim();
        return data.publications.filter((p) =>
            (filter === "all" || p.type === filter) &&
            (!q || [p.title, p.venue, p.year, ...(p.authors || [])].join(" ").toLowerCase().includes(q)));
    }, [data.publications, search, filter]);

    const patch = (id, key, value) => update("publications", data.publications.map((p) => (p.id === id ? { ...p, [key]: value } : p)));

    const add = () => {
        const rec = newPublication();
        update("publications", [rec, ...data.publications]);
        setSearch(""); setFilter("all"); setOpen(rec.id);
    };
    const duplicate = (p) => {
        const rec = { ...clone(p), id: makeId("pub"), title: `${p.title} (copy)` };
        update("publications", [rec, ...data.publications]);
        setOpen(rec.id);
    };
    const remove = (p) => {
        if (!window.confirm(`Delete “${p.title || "Untitled"}”?`)) return;
        update("publications", data.publications.filter((x) => x.id !== p.id));
    };

    return (
        <Card title="Papers, books and reports" help="Click a title to open it and change it. Your changes appear on the right straight away."
            action={<button type="button" className="ap-btn ap-btn-primary" onClick={add}>+ Add a publication</button>}>
            <div className="ap-toolbar">
                <input className="ap-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title, author or year" />
                <select className="ap-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
                    <option value="all">All types</option>
                    {data.types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
            </div>
            <p className="ap-count">Showing {Math.min(limit, list.length)} of {list.length} ({data.publications.length} in total)</p>

            <div className="ap-list">
                {list.slice(0, limit).map((p) => {
                    const isOpen = open === p.id;
                    return (
                        <article className={`ap-item${isOpen ? " is-open" : ""}`} key={p.id}>
                            <div className="ap-item-head">
                                <button type="button" className="ap-item-title" onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}>
                                    <strong className={p.title ? "" : "is-missing"}>{p.title || "Untitled: please add a title"}</strong>
                                    <small>{p.year || "No year"} · {typeLabel(p.type)}</small>
                                </button>
                                <span className={`ap-pill s-${p.status}`}>{data.statuses.find((s) => s.id === p.status)?.label || p.status}</span>
                                <RemoveBtn onClick={() => remove(p)} label="Delete publication" />
                            </div>
                            {isOpen && (
                                <div className="ap-item-body">
                                    <div className="ap-grid">
                                        <Field label="Title" className="ap-full" value={p.title} onChange={(v) => patch(p.id, "title", v)} />
                                        <SelectField label="Type" value={p.type} options={data.types.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => patch(p.id, "type", v)} />
                                        <Field label="Year" type="number" value={p.year} onChange={(v) => patch(p.id, "year", v)} />
                                        <AuthorsField key={p.id} value={p.authors} onChange={(v) => patch(p.id, "authors", v)} />
                                        <Field label="Journal, conference or publisher" className="ap-full" value={p.venue} onChange={(v) => patch(p.id, "venue", v)} />
                                    </div>
                                    <details className="ap-more">
                                        <summary>More details (optional)</summary>
                                        <div className="ap-grid">
                                            <SelectField label="Status" value={p.status} options={data.statuses.map((s) => ({ value: s.id, label: s.label }))} onChange={(v) => patch(p.id, "status", v)} />
                                            <Field label="Number of citations" type="number" value={p.cites} onChange={(v) => patch(p.id, "cites", v)} />
                                            <SelectField label="Research group" value={p.group || ""} options={[{ value: "", label: "No group" }, ...data.groups.map((g) => ({ value: g.id, label: g.label }))]} onChange={(v) => patch(p.id, "group", v)} />
                                            <Field label="Link (DOI or web address)" value={p.url} onChange={(v) => patch(p.id, "url", v)} />
                                            <div className="ap-field ap-full">
                                                <span className="ap-field-label">Centre members who wrote it</span>
                                                <div className="ap-checks">
                                                    {data.members.map((m) => (
                                                        <label className="ap-check" key={m.id}>
                                                            <input type="checkbox" checked={(p.members || []).includes(m.id)}
                                                                onChange={(e) => patch(p.id, "members", e.target.checked ? [...(p.members || []), m.id] : (p.members || []).filter((x) => x !== m.id))} />
                                                            <span>{m.name || "Unnamed"}</span>
                                                        </label>
                                                    ))}
                                                    {data.members.length === 0 && <small className="ap-hint">Add people in “Numbers and charts” first.</small>}
                                                </div>
                                            </div>
                                        </div>
                                    </details>
                                    <div className="ap-row-end">
                                        <button type="button" className="ap-btn ap-btn-light" onClick={() => duplicate(p)}>Make a copy</button>
                                        <button type="button" className="ap-btn ap-btn-light" onClick={() => setOpen(null)}>Done</button>
                                    </div>
                                </div>
                            )}
                        </article>
                    );
                })}
                {list.length === 0 && <Empty text="Nothing found. Try another word, or click “Add a publication”." />}
            </div>
            {list.length > limit && <button type="button" className="ap-btn ap-btn-light ap-center" onClick={() => setLimit((n) => n + 15)}>Show 15 more</button>}
        </Card>
    );
}

/* =========================================================
   STEP 3: NUMBERS AND CHARTS
========================================================= */

function ImpactEditor({ data, update, updatePath }) {
    const patchMember = (id, k, v) => update("members", data.members.map((m) => (m.id === id ? { ...m, [k]: v } : m)));
    const patchYear = (i, k, v) => { const y = clone(data.yearly); y[i] = { ...y[i], [k]: v }; update("yearly", y); };
    const patchInd = (i, k, v) => { const n = clone(data.indicators); n[i][k] = v; update("indicators", n); };

    const addYear = () => {
        const last = Math.max(0, ...data.yearly.map((y) => toNum(y.year)));
        update("yearly", [...data.yearly, { year: last ? last + 1 : thisYear(), pubs: 0, cites: 0 }]);
    };
    const addMember = () => update("members", [...data.members, { id: makeId("member"), name: "", group: data.groups[0]?.id || "", pubs: 0, citations: 0, hIndex: 0 }]);
    const removeMember = (m) => {
        if (!window.confirm(`Delete ${m.name || "this person"}? They will also be removed from their publications.`)) return;
        update("members", data.members.filter((x) => x.id !== m.id));
        update("publications", data.publications.map((p) => ({ ...p, members: (p.members || []).filter((id) => id !== m.id) })));
    };

    return (
        <div className="ap-stack">
            <Card title="Centre numbers" help="Shown at the top of the citations section."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => update("indicators", [...data.indicators, { label: "New number", value: 0 }])}>+ Add number</button>}>
                <div className="ap-list">
                    {data.indicators.map((s, i) => (
                        <div className="ap-inline" key={i}>
                            <Field label="Name" value={s.label} onChange={(v) => patchInd(i, "label", v)} />
                            <Field label="Number" type="number" value={s.value} onChange={(v) => patchInd(i, "value", v)} />
                            <RemoveBtn onClick={() => update("indicators", data.indicators.filter((_, x) => x !== i))} />
                        </div>
                    ))}
                </div>
                <div className="ap-grid">
                    <Field label="Where the numbers come from" value={data.settings.source} onChange={(v) => updatePath("settings.source", v)} />
                    <Field label="Last updated (date)" value={data.settings.updated} onChange={(v) => updatePath("settings.updated", v)} />
                </div>
            </Card>

            <Card title="Output by year" help="The bar chart reads these numbers. One row per year."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={addYear}>+ Add next year</button>}>
                <div className="ap-table-wrap">
                    <table className="ap-table">
                        <thead><tr><th>Year</th><th>Publications</th><th>Citations</th><th /></tr></thead>
                        <tbody>
                            {data.yearly.map((y, i) => (
                                <tr key={i}>
                                    {["year", "pubs", "cites"].map((k) => (
                                        <td key={k}><input className="ap-cell" type="number" min="0" value={y[k]} onChange={(e) => patchYear(i, k, e.target.value)} aria-label={k} /></td>
                                    ))}
                                    <td><RemoveBtn onClick={() => update("yearly", data.yearly.filter((_, x) => x !== i))} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Card title="People and their citations" help="Each person appears in the member table and in the archive filter."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={addMember}>+ Add a person</button>}>
                {data.members.length === 0 && <Empty text="No people yet. Click “Add a person”." />}
                <div className="ap-list">
                    {data.members.map((m) => (
                        <div className="ap-item" key={m.id}>
                            <div className="ap-item-head"><strong>{m.name || "New person"}</strong><RemoveBtn onClick={() => removeMember(m)} /></div>
                            <div className="ap-grid ap-grid-3">
                                <Field label="Name" value={m.name} onChange={(v) => patchMember(m.id, "name", v)} />
                                <SelectField label="Research group" value={m.group} options={[{ value: "", label: "No group" }, ...data.groups.map((g) => ({ value: g.id, label: g.label }))]} onChange={(v) => patchMember(m.id, "group", v)} />
                                <Field label="Publications" type="number" value={m.pubs} onChange={(v) => patchMember(m.id, "pubs", v)} />
                                <Field label="Citations" type="number" value={m.citations} onChange={(v) => patchMember(m.id, "citations", v)} />
                                <Field label="h-index" type="number" value={m.hIndex} onChange={(v) => patchMember(m.id, "hIndex", v)} />
                            </div>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}

/* =========================================================
   STEP 4: YEARLY HIGHLIGHTS
========================================================= */

function HighlightsEditor({ data, update, year, setYear }) {
    const [newYear, setNewYear] = useState(thisYear());
    const years = [...data.highlights].map((h) => h.year).sort((a, b) => toNum(b) - toNum(a));
    const current = data.highlights.find((h) => h.year === year);

    const patchEntry = (y, fn) => update("highlights", data.highlights.map((h) => (h.year === y ? fn(h) : h)));

    const addYear = () => {
        const y = toNum(newYear);
        if (!y || y < 1900 || y > 2200) { window.alert("Please type a real year, for example 2026."); return; }
        if (data.highlights.some((h) => toNum(h.year) === y)) { setYear(y); return; }
        update("highlights", [...data.highlights, { year: y, summary: "", items: [] }]);
        setYear(y);
    };
    const removeYear = () => {
        if (!window.confirm(`Delete everything for ${year}?`)) return;
        update("highlights", data.highlights.filter((h) => h.year !== year));
        setYear(null);
    };
    const patchItem = (id, k, v) => patchEntry(year, (h) => ({ ...h, items: h.items.map((it) => (it.id === id ? { ...it, [k]: v } : it)) }));

    return (
        <div className="ap-stack">
            <Card title="Choose a year" help="Pick a year to edit it, or add a new one.">
                <div className="ap-chips">
                    {years.map((y) => <button type="button" key={y} className={`ap-chip${y === year ? " is-on" : ""}`} onClick={() => setYear(y)}>{y}</button>)}
                    {years.length === 0 && <span className="ap-hint">No years yet.</span>}
                </div>
                <div className="ap-addyear">
                    <Field label="Add a year" type="number" value={newYear} onChange={setNewYear} />
                    <button type="button" className="ap-btn ap-btn-primary" onClick={addYear}>Add year</button>
                </div>
            </Card>

            {current ? (
                <Card title={`${current.year} highlights`} help="A short summary, then one card for each award, paper or milestone."
                    action={<button type="button" className="ap-btn ap-btn-light ap-danger" onClick={removeYear}>Delete this year</button>}>
                    <Field label="Summary of the year" textarea rows={3} value={current.summary} onChange={(v) => patchEntry(year, (h) => ({ ...h, summary: v }))} />
                    <div className="ap-card-head"><h3>Cards</h3>
                        <button type="button" className="ap-btn ap-btn-primary" onClick={() => patchEntry(year, (h) => ({ ...h, items: [...h.items, { id: makeId("hl"), kind: "Paper", title: "", text: "", href: "" }] }))}>+ Add a card</button>
                    </div>
                    {current.items.length === 0 && <Empty text="No cards yet. Click “Add a card”." />}
                    <div className="ap-list">
                        {current.items.map((it) => (
                            <div className="ap-item" key={it.id}>
                                <div className="ap-item-head"><strong>{it.title || "New card"}</strong>
                                    <RemoveBtn onClick={() => patchEntry(year, (h) => ({ ...h, items: h.items.filter((x) => x.id !== it.id) }))} /></div>
                                <div className="ap-grid">
                                    <SelectField label="What is it?" value={it.kind} options={["Paper", "Award", "Milestone", "Funding"].map((k) => ({ value: k, label: k }))} onChange={(v) => patchItem(it.id, "kind", v)} />
                                    <Field label="Title" value={it.title} onChange={(v) => patchItem(it.id, "title", v)} />
                                    <Field label="Short description" className="ap-full" textarea rows={2} value={it.text} onChange={(v) => patchItem(it.id, "text", v)} />
                                    <Field label="“Read more” link (optional)" className="ap-full" value={it.href} onChange={(v) => patchItem(it.id, "href", v)} />
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            ) : <Empty text="Pick a year above to start editing." />}
        </div>
    );
}

/* =========================================================
   STEP 5: PAGE WORDING
========================================================= */

function WordingEditor({ data, update, updatePath }) {
    const patchCta = (i, k, v) => { const items = clone(data.cta.items); items[i] = { ...items[i], [k]: v }; updatePath("cta.items", items); };
    return (
        <div className="ap-stack">
            <Card title="Headings and short texts" help="Open a part of the page to change its words.">
                {Object.entries(data.texts).map(([section, values], i) => (
                    <details className="ap-more ap-more-card" key={section} open={i === 0}>
                        <summary>{TEXT_GROUPS[section] || section}</summary>
                        <div className="ap-grid">
                            {Object.entries(values).map(([k, v]) => {
                                const long = k === "text" || k === "empty";
                                return <Field key={k} label={TEXT_LABELS[k] || k} value={v} textarea={long} rows={2} className={long ? "ap-full" : ""} onChange={(val) => updatePath(`texts.${section}.${k}`, val)} />;
                            })}
                        </div>
                    </details>
                ))}
            </Card>

            <Card title="Moving keywords" help="The words that slide across the page under the banner."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => update("ticker", [...data.ticker, "New word"])}>+ Add word</button>}>
                <div className="ap-list">
                    {data.ticker.map((t, i) => (
                        <div className="ap-inline ap-inline-1" key={i}>
                            <Field label={`Word ${i + 1}`} value={t} onChange={(v) => { const n = [...data.ticker]; n[i] = v; update("ticker", n); }} />
                            <RemoveBtn onClick={() => update("ticker", data.ticker.filter((_, x) => x !== i))} />
                        </div>
                    ))}
                </div>
            </Card>

            <Card title="Closing links" help="The last part of the page, with links to other pages."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => updatePath("cta.items", [...data.cta.items, { id: makeId("cta"), title: "", text: "", href: "" }])}>+ Add link</button>}>
                <div className="ap-grid">
                    <Field label="Heading" value={data.cta.title} onChange={(v) => updatePath("cta.title", v)} />
                    <Field label="Small text at the bottom" value={data.cta.footer} onChange={(v) => updatePath("cta.footer", v)} />
                    <Field label="Short description" className="ap-full" textarea rows={2} value={data.cta.text} onChange={(v) => updatePath("cta.text", v)} />
                </div>
                <div className="ap-list">
                    {data.cta.items.map((it, i) => (
                        <div className="ap-item" key={it.id}>
                            <div className="ap-item-head"><strong>{it.title || `Link ${i + 1}`}</strong><RemoveBtn onClick={() => updatePath("cta.items", data.cta.items.filter((_, x) => x !== i))} /></div>
                            <div className="ap-grid">
                                <Field label="Title" value={it.title} onChange={(v) => patchCta(i, "title", v)} />
                                <Field label="Goes to (page address)" value={it.href} placeholder="/research" onChange={(v) => patchCta(i, "href", v)} />
                                <Field label="Short description" className="ap-full" value={it.text} onChange={(v) => patchCta(i, "text", v)} />
                            </div>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}

/* =========================================================
   STEP 6: PAGE SETUP
========================================================= */

function SetupEditor({ data, update }) {
    const patchSection = (i, k, v) => { const s = clone(data.sections); s[i] = { ...s[i], [k]: v }; update("sections", s); };
    const fixed = (id) => id === "hero" || id === "cta";
    const move = (i, dir) => {
        const j = i + dir;
        const s = clone(data.sections);
        if (!s[j] || fixed(s[i].id) || fixed(s[j].id)) return;
        [s[i], s[j]] = [s[j], s[i]];
        update("sections", s);
    };
    const patchList = (name, id, k, v) => update(name, data[name].map((x) => (x.id === id ? { ...x, [k]: v } : x)));
    const used = (field, id) => data.publications.filter((p) => p[field] === id).length;

    const removeType = (t) => {
        const n = used("type", t.id);
        if (n) { window.alert(`${n} publication(s) still use “${t.label}”. Change their type first, then delete it.`); return; }
        update("types", data.types.filter((x) => x.id !== t.id));
    };
    const removeStatus = (s) => {
        const n = used("status", s.id);
        if (n) { window.alert(`${n} publication(s) still use “${s.label}”. Change their status first, then delete it.`); return; }
        update("statuses", data.statuses.filter((x) => x.id !== s.id));
    };
    const removeGroup = (g) => {
        if (!window.confirm(`Delete “${g.label}”? Publications and people in this group will have no group.`)) return;
        update("groups", data.groups.filter((x) => x.id !== g.id));
        update("publications", data.publications.map((p) => (p.group === g.id ? { ...p, group: "" } : p)));
        update("members", data.members.map((m) => (m.group === g.id ? { ...m, group: "" } : m)));
    };

    return (
        <div className="ap-stack">
            <Card title="Parts of the page" help="Hide a part, change its colour, or move it up or down. The banner stays first and the closing links stay last.">
                <div className="ap-list">
                    {data.sections.map((s, i) => (
                        <div className="ap-item ap-section" key={s.id}>
                            <div className="ap-item-head">
                                <strong>{SECTION_NAMES[s.id] || s.id}</strong>
                                {!fixed(s.id) && (
                                    <div className="ap-arrows">
                                        <button type="button" className="ap-x ap-x-soft" onClick={() => move(i, -1)} disabled={fixed(data.sections[i - 1]?.id) || i === 0} aria-label="Move up">↑</button>
                                        <button type="button" className="ap-x ap-x-soft" onClick={() => move(i, 1)} disabled={fixed(data.sections[i + 1]?.id)} aria-label="Move down">↓</button>
                                    </div>
                                )}
                            </div>
                            <div className="ap-grid ap-grid-3 ap-align-end">
                                <Toggle label="Show on the page" checked={s.visible} onChange={(v) => patchSection(i, "visible", v)} />
                                {!fixed(s.id) && <Toggle label="Show in the menu" checked={s.nav} onChange={(v) => patchSection(i, "nav", v)} />}
                                {!fixed(s.id) && <SelectField label="Colour" value={s.tone || "dark"} options={[{ value: "dark", label: "Dark" }, { value: "navy", label: "Navy blue" }, { value: "light", label: "Light" }]} onChange={(v) => patchSection(i, "tone", v)} />}
                                {!fixed(s.id) && <Field label="Menu name" className="ap-span-3" value={s.label || ""} onChange={(v) => patchSection(i, "label", v)} />}
                            </div>
                        </div>
                    ))}
                </div>
            </Card>

            <Card title="Publication types" help="These make the type cards and tabs. A type cannot be deleted while publications use it."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => { const id = makeId("type"); update("types", [...data.types, { id, label: "New type", tab: "New", chip: id, text: "" }]); }}>+ Add type</button>}>
                <div className="ap-list">
                    {data.types.map((t) => (
                        <div className="ap-item" key={t.id}>
                            <div className="ap-item-head"><strong>{t.label}</strong><span className="ap-hint">{used("type", t.id)} publications</span><RemoveBtn onClick={() => removeType(t)} /></div>
                            <div className="ap-grid">
                                <Field label="Name" value={t.label} onChange={(v) => patchList("types", t.id, "label", v)} />
                                <Field label="Short tab name" value={t.tab} onChange={(v) => patchList("types", t.id, "tab", v)} />
                                <Field label="Description" className="ap-full" textarea rows={2} value={t.text} onChange={(v) => patchList("types", t.id, "text", v)} />
                            </div>
                        </div>
                    ))}
                </div>
            </Card>

            <Card title="Research groups" help="Used in the archive filter and the people table."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => update("groups", [...data.groups, { id: makeId("group"), label: "New group" }])}>+ Add group</button>}>
                <div className="ap-list">
                    {data.groups.map((g) => (
                        <div className="ap-inline ap-inline-1" key={g.id}>
                            <Field label="Group name" value={g.label} onChange={(v) => patchList("groups", g.id, "label", v)} />
                            <RemoveBtn onClick={() => removeGroup(g)} />
                        </div>
                    ))}
                </div>
            </Card>

            <Card title="Publication status" help="For example Published, In press, Submitted."
                action={<button type="button" className="ap-btn ap-btn-primary" onClick={() => update("statuses", [...data.statuses, { id: makeId("status"), label: "New status" }])}>+ Add status</button>}>
                <div className="ap-list">
                    {data.statuses.map((s) => (
                        <div className="ap-inline ap-inline-1" key={s.id}>
                            <Field label="Status name" value={s.label} onChange={(v) => patchList("statuses", s.id, "label", v)} />
                            <RemoveBtn onClick={() => removeStatus(s)} />
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}

/* =========================================================
   LIVE PREVIEW (right side)
   Shows the draft exactly as typed, before saving.
========================================================= */

function Preview({ data, year, onJump }) {
    const typeLabel = (id) => data.types.find((t) => t.id === id)?.label || id;
    const lines = data.hero.headline || [];
    const pubs = [...data.publications].sort((a, b) => toNum(b.year) - toNum(a.year)).slice(0, 5);
    const maxCites = Math.max(1, ...data.yearly.map((y) => toNum(y.cites)));
    const members = [...data.members].sort((a, b) => toNum(b.citations) - toNum(a.citations)).slice(0, 5);
    const hlYears = data.highlights.map((h) => h.year).sort((a, b) => toNum(b) - toNum(a));
    const hl = data.highlights.find((h) => h.year === year) || data.highlights.find((h) => h.year === hlYears[0]);
    const shownYear = hl ? hl.year : null;
    const t = data.texts;

    const Head = ({ x }) => (<><h2>{x.title}</h2><p className="pv-lede">{x.text}</p></>);

    const blocks = {
        hero: () => (
            <div className="pv-hero" style={data.hero.image ? { backgroundImage: `linear-gradient(rgba(5,8,22,.75),rgba(5,8,22,.9)), url(${data.hero.image})` } : undefined}>
                {data.hero.eyebrow && <p className="pv-eyebrow">{data.hero.eyebrow}</p>}
                <h1>{lines.map((l, i) => <span key={i} className={l && l === data.hero.highlight ? "pv-hl" : ""}>{l} </span>)}</h1>
                <p className="pv-lead">{data.hero.lead}</p>
                <div className="pv-btns"><span className="pv-btn">{data.hero.primary?.label}</span><span className="pv-btn pv-btn-ghost">{data.hero.secondary?.label}</span></div>
                <div className="pv-stats">
                    {(data.hero.stats || []).map((s, i) => (
                        <div key={i}><strong>{num(s.value)}</strong><span>{s.label}</span><small>{s.note}</small></div>
                    ))}
                </div>
            </div>
        ),
        publications: () => (
            <>
                <Head x={t.publications} />
                <div className="pv-types">
                    {data.types.map((ty) => (
                        <div key={ty.id}><strong>{data.publications.filter((p) => p.type === ty.id).length}</strong><span>{ty.label}</span></div>
                    ))}
                </div>
                <div className="pv-search">{t.publications.searchPlaceholder}</div>
                <div className="pv-list">
                    {pubs.map((p) => (
                        <div className="pv-pub" key={p.id}>
                            <b>{p.year}</b>
                            <div><h4>{p.title || <em>Untitled</em>}</h4><p>{(p.authors || []).join(", ")}{p.venue ? `. ${p.venue}.` : ""}</p>
                                <span className="pv-tag">{typeLabel(p.type)}</span></div>
                            <small>{num(p.cites)}<br />citations</small>
                        </div>
                    ))}
                    {data.publications.length === 0 && <p className="pv-empty">{t.publications.empty}</p>}
                </div>
                {data.publications.length > 5 && <p className="pv-more">+ {data.publications.length - 5} more publications</p>}
            </>
        ),
        citations: () => (
            <>
                <Head x={t.citations} />
                <h3>{t.citations.indicatorsTitle}</h3>
                <div className="pv-ind">
                    {data.indicators.map((s, i) => <div key={i}><strong>{num(s.value)}</strong><span>{s.label}</span></div>)}
                </div>
                <p className="pv-small">Source: {data.settings.source}. Last updated {data.settings.updated}.</p>
                <h3>Output by year</h3>
                <div className="pv-bars">
                    {data.yearly.map((y, i) => (
                        <div key={i} title={`${y.year}: ${y.cites} citations`}><i style={{ height: `${Math.max(3, (toNum(y.cites) / maxCites) * 100)}%` }} /><span>{String(y.year).slice(-2)}</span></div>
                    ))}
                </div>
                <h3>{t.citations.membersTitle}</h3>
                <div className="pv-table">
                    {members.map((m) => (
                        <div key={m.id}><b>{m.name || "Unnamed"}</b><span>{data.groups.find((g) => g.id === m.group)?.label || ""}</span><em>{num(m.citations)}</em></div>
                    ))}
                </div>
            </>
        ),
        highlights: () => (
            <>
                <Head x={t.highlights} />
                <div className="pv-years">{hlYears.map((y) => <span key={y} className={y === shownYear ? "on" : ""}>{y}</span>)}</div>
                {hl ? (
                    <div className="pv-hl-wrap">
                        <div><div className="pv-big">{hl.year}</div><p className="pv-lede">{hl.summary}</p></div>
                        <div className="pv-cards">
                            {hl.items.map((it) => <div className="pv-card" key={it.id}><span className="pv-tag">{it.kind}</span><h4>{it.title || <em>Untitled</em>}</h4><p>{it.text}</p></div>)}
                            {hl.items.length === 0 && <p className="pv-empty">{t.highlights.empty}</p>}
                        </div>
                    </div>
                ) : <p className="pv-empty">{t.highlights.empty}</p>}
            </>
        ),
        archive: () => (
            <>
                <Head x={t.archive} />
                <div className="pv-filters"><span>{t.archive.searchPlaceholder}</span><span>Year</span><span>Member</span><span>Group</span><span>Status</span></div>
                <p className="pv-small"><b>{data.publications.length}</b> of {data.publications.length} records</p>
            </>
        ),
        cta: () => (
            <>
                <h2>{data.cta.title}</h2>
                <p className="pv-lede">{data.cta.text}</p>
                <div className="pv-cta">
                    {data.cta.items.map((it) => <div key={it.id}><b>{it.title}</b><small>{it.text}</small></div>)}
                </div>
                {data.cta.footer && <p className="pv-small">{data.cta.footer}</p>}
            </>
        ),
    };

    const visible = data.sections.filter((s) => s.visible && blocks[s.id]);
    const nav = visible.filter((s) => s.nav && s.id !== "hero");

    return (
        <div className="pv">
            <div className="pv-bar"><b>COE-UAS</b>{nav.map((s) => <span key={s.id}>{s.label}</span>)}</div>
            {visible.map((s) => (
                <section key={s.id} data-sec={s.id} className={`pv-sec pv-${s.id === "hero" ? "hero-sec" : s.tone || "dark"}`}
                    onClick={() => onJump(SECTION_TO_STEP[s.id])} title="Click to edit this part">
                    {blocks[s.id]()}
                    <span className="pv-edit">Edit this part</span>
                </section>
            ))}
            {visible.length === 0 && <p className="pv-empty pv-pad">Every part of the page is hidden. Turn one on in “Page setup”.</p>}
            {data.ticker.length > 0 && <div className="pv-ticker">{data.ticker.join("  ·  ")}</div>}
        </div>
    );
}

/* =========================================================
   MAIN PAGE
========================================================= */

export default function AdminCOEUASPublication() {
    const { props } = usePage();
    const incoming = props.publicationContent?.content || props.publicationContent || props.content || null;

    const [data, setData] = useState(() => normaliseContent(incoming));
    const [saved, setSaved] = useState(() => normaliseContent(incoming));
    const [step, setStep] = useState("banner");
    const [year, setYear] = useState(null);
    const [view, setView] = useState("edit");       // edit | preview (small screens)
    const [device, setDevice] = useState("desktop"); // desktop | phone
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const [resetKey, setResetKey] = useState(0);
    const scrollRef = useRef(null);

    const dirty = useMemo(() => JSON.stringify(data) !== JSON.stringify(saved), [data, saved]);
    const dirtyRef = useRef(false);
    dirtyRef.current = dirty;

    /* new data from the server (only when there is nothing unsaved) */
    useEffect(() => {
        if (!incoming || dirtyRef.current) return;
        const next = normaliseContent(incoming);
        setData(next); setSaved(next); setResetKey((k) => k + 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.publicationContent, props.content]);

    /* keep a year selected in the highlights editor and preview */
    useEffect(() => {
        if (!data.highlights.some((h) => h.year === year)) {
            const first = [...data.highlights].sort((a, b) => toNum(b.year) - toNum(a.year))[0];
            setYear(first ? first.year : null);
        }
    }, [data.highlights, year]);

    /* warn before leaving with unsaved work */
    useEffect(() => {
        const warn = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, []);

    const update = useCallback((key, value) => { setData((d) => ({ ...d, [key]: value })); setNotice(null); }, []);
    const updatePath = useCallback((path, value) => { setData((d) => setAtPath(d, path, value)); setNotice(null); }, []);

    /* scroll the preview to the part being edited */
    useEffect(() => {
        const box = scrollRef.current;
        if (!box) return;
        const id = STEPS.find((s) => s.id === step)?.section;
        const el = box.querySelector(`[data-sec="${id}"]`);
        if (!el) return;
        const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8;
        box.scrollTo({ top: id === "hero" ? 0 : top, behavior: "smooth" });
    }, [step, view, device]);

    /* things that must be fixed before saving */
    const problems = useMemo(() => {
        const p = [];
        const noTitle = data.publications.filter((x) => !String(x.title || "").trim()).length;
        if (noTitle) p.push(`${noTitle} publication${noTitle > 1 ? "s have" : " has"} no title (see “Papers and books”)`);
        if (!(data.hero.headline || []).some((l) => l.trim())) p.push("The top banner needs a title");
        const ys = data.yearly.map((y) => toNum(y.year));
        if (new Set(ys).size !== ys.length) p.push("The same year appears twice in “Numbers and charts”");
        const noCard = data.highlights.reduce((n, h) => n + h.items.filter((i) => !String(i.title || "").trim()).length, 0);
        if (noCard) p.push(`${noCard} highlight card${noCard > 1 ? "s have" : " has"} no title`);
        return p;
    }, [data]);

    const save = useCallback(() => {
        if (!dirtyRef.current || saving) return;
        if (problems.length) { setNotice({ type: "error", text: `Please fix this first: ${problems.join(". ")}.` }); return; }
        const payload = cleanForSave(data);
        setSaving(true); setNotice(null);
        router.put(SAVE_URL, payload, {
            preserveScroll: true,
            onSuccess: () => { setSaved(clone(payload)); setData(clone(payload)); setNotice({ type: "ok", text: "Saved. The public page now shows your changes." }); },
            onError: () => setNotice({ type: "error", text: "We could not save. Check your internet and try again." }),
            onFinish: () => setSaving(false),
        });
    }, [data, problems, saving]);

    const discard = () => {
        if (!window.confirm("Throw away everything you changed since the last save?")) return;
        setData(clone(saved)); setResetKey((k) => k + 1);
        setNotice({ type: "ok", text: "Your unsaved changes were removed." });
    };

    useEffect(() => {
        const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [save]);

    const stepIndex = STEPS.findIndex((s) => s.id === step);
    const jump = (id) => { setStep(id); setView("edit"); };

    return (
        <main className="ap-admin">
            {/* ---------- top bar ---------- */}
            <header className="ap-top">
                <div className="ap-top-title">
                    <h1>Publications and impact</h1>
                    <span className={`ap-state ${dirty ? "is-dirty" : "is-saved"}`}><i />{dirty ? "You have unsaved changes" : "Everything is saved"}</span>
                </div>
                <div className="ap-top-actions">
                    {dirty && <button type="button" className="ap-btn ap-btn-light" onClick={discard} disabled={saving}>Undo all changes</button>}
                    <button type="button" className="ap-btn ap-btn-primary ap-btn-lg" onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</button>
                </div>
            </header>

            {notice && <div className={`ap-notice is-${notice.type}`} role="status">{notice.text}</div>}
            {!incoming && <div className="ap-notice is-warn">Practice mode: you are editing the sample content. Saving will work once the server is connected.</div>}

            {/* ---------- small-screen switch ---------- */}
            <div className="ap-switch" role="tablist">
                <button type="button" role="tab" aria-selected={view === "edit"} className={view === "edit" ? "is-on" : ""} onClick={() => setView("edit")}>Edit</button>
                <button type="button" role="tab" aria-selected={view === "preview"} className={view === "preview" ? "is-on" : ""} onClick={() => setView("preview")}>Live preview</button>
            </div>

            <div className="ap-work" data-view={view}>
                {/* ---------- LEFT: editor ---------- */}
                <div className="ap-edit-col">
                    <nav className="ap-steps" aria-label="Steps">
                        {STEPS.map((s, i) => (
                            <button type="button" key={s.id} className={step === s.id ? "is-on" : ""} onClick={() => setStep(s.id)} aria-current={step === s.id ? "step" : undefined}>
                                <b>{i + 1}</b>
                                <span><strong>{s.label}</strong><small>{s.hint}</small></span>
                            </button>
                        ))}
                    </nav>

                    <div key={`${step}-${resetKey}`} className="ap-step-body">
                        {step === "banner" && <BannerEditor data={data} updatePath={updatePath} />}
                        {step === "publications" && <PublicationsEditor data={data} update={update} />}
                        {step === "impact" && <ImpactEditor data={data} update={update} updatePath={updatePath} />}
                        {step === "highlights" && <HighlightsEditor data={data} update={update} year={year} setYear={setYear} />}
                        {step === "wording" && <WordingEditor data={data} update={update} updatePath={updatePath} />}
                        {step === "setup" && <SetupEditor data={data} update={update} />}
                    </div>

                    <div className="ap-pager">
                        <button type="button" className="ap-btn ap-btn-light" disabled={stepIndex === 0} onClick={() => setStep(STEPS[stepIndex - 1].id)}>← Back</button>
                        <button type="button" className="ap-btn ap-btn-light" disabled={stepIndex === STEPS.length - 1} onClick={() => setStep(STEPS[stepIndex + 1].id)}>Next step →</button>
                    </div>
                </div>

                {/* ---------- RIGHT: live preview ---------- */}
                <aside className="ap-preview-col" aria-label="Live draft preview">
                    <div className="ap-pv-top">
                        <div>
                            <span className="ap-live"><i />Live draft</span>
                            <small>{dirty ? "Showing your unsaved changes" : "Same as the public page"}</small>
                        </div>
                        <div className="ap-seg" role="group" aria-label="Screen size">
                            <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>Computer</button>
                            <button type="button" className={device === "phone" ? "is-on" : ""} onClick={() => setDevice("phone")}>Phone</button>
                        </div>
                    </div>
                    <div className={`ap-pv-stage is-${device}`} ref={scrollRef}>
                        <div className="ap-pv-page"><Preview data={data} year={year} onJump={jump} /></div>
                    </div>
                    <p className="ap-pv-hint">Tip: click any part of the preview to edit it.</p>
                </aside>
            </div>
        </main>
    );
}
