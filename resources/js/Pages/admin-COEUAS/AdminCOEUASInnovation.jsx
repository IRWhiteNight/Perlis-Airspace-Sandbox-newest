import { Component, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
/* The REAL public page is used as the preview, so what you see is what visitors get.
   Adjust this path if your Research.jsx lives somewhere else. */
import Research from "../COE-UAS/Research";
import { normaliseContent } from "../../data/COEUAS-data/researchContent";
import "../../../css/admin-COEUAS-css/admin-innovation.css";

/*
|--------------------------------------------------------------------------
| COE-UAS ADMIN: RESEARCH PAGE EDITOR
|--------------------------------------------------------------------------
| File:  resources/js/Pages/admin-COEUAS/adminCOEUASresearch.jsx
|
| Inertia prop (optional):  researchContent  (same shape as researchContent.js)
| Save:                     PUT /admin/coeuas/research   (body = whole content)
|
| Layout:  steps (left)  |  simple forms (middle)  |  live draft preview (right)
|--------------------------------------------------------------------------
*/

const SAVE_URL = "/admin/coeuas/research";

/* ---------------------------------------------------------------- helpers */
const clone = (v) => JSON.parse(JSON.stringify(v));
const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, path, v) => {
  const [h, ...t] = path;
  const next = t.length ? setPath(o[h] || {}, t, v) : v;
  if (Array.isArray(o)) {
    const copy = [...o];
    copy[Number(h)] = next;
    return copy;
  }
  return { ...o, [h]: next };
};

/* give every record an id, so lists can be edited safely */
function prepare(value) {
  const c = normaliseContent(value);
  const ensure = (list, p) => list.map((x) => (x.id ? x : { ...x, id: uid(p) }));
  c.hero.stats = ensure(c.hero.stats, "stat");
  ["groups", "projects", "grants", "innovation", "opportunities", "programmes"].forEach((k) => (c[k] = ensure(c[k], k)));
  c.cta.items = ensure(c.cta.items, "cta");
  return c;
}

/* ---------------------------------------------------------------- steps */
const STEPS = [
  { id: "banner", label: "Top banner", sec: "research-hero", intro: "This is the first thing visitors see: the big headline, a short description and two buttons." },
  { id: "numbers", label: "Big numbers", sec: "research-hero", intro: "The numbers shown under the banner. Most of them count themselves, so they stay correct when you add or remove items." },
  { id: "groups", label: "Research groups", sec: "groups", intro: "The teams of the centre. Each team becomes a card on the page." },
  { id: "projects", label: "Projects", sec: "projects", intro: "Every research project. Visitors can search them and filter them by status." },
  { id: "grants", label: "Grants", sec: "grants", intro: "Money received for research. The total is added up for you." },
  { id: "innovation", label: "Innovation and IP", sec: "innovation", intro: "Prototypes, patents and technology that left the lab." },
  { id: "opportunities", label: "Opportunities", sec: "opportunities", intro: "Open topics, industry challenges, and places for students and researchers." },
  { id: "programmes", label: "Featured programmes", sec: "featured-programmes", intro: "Big initiatives run by the centre." },
  { id: "cta", label: "Bottom links", sec: "cta", intro: "The last block of the page, with links for people who want to get in touch." },
  { id: "layout", label: "Page layout", sec: null, intro: "Show, hide or re-order whole sections, rename menu items and edit the scrolling words." },
];
const SEC_TO_STEP = { "research-hero": "banner", groups: "groups", projects: "projects", grants: "grants", innovation: "innovation", opportunities: "opportunities", "featured-programmes": "programmes", cta: "cta" };
const SEC_NAMES = { hero: "Top banner", groups: "Research groups", projects: "Projects", grants: "Grants", innovation: "Innovation and IP", opportunities: "Opportunities", "featured-programmes": "Featured programmes", cta: "Bottom links" };
const DEVICES = { desktop: { label: "Desktop", w: 1280 }, tablet: { label: "Tablet", w: 820 }, phone: { label: "Phone", w: 390 } };

const STATUS = [{ value: "ongoing", label: "Ongoing (still running)" }, { value: "completed", label: "Completed (finished)" }];
const TYPE = [{ value: "internal", label: "Our own project" }, { value: "joint", label: "Joint, with a partner" }, { value: "industry", label: "With industry" }];
const STAT_SOURCE = [
  { value: "", label: "I will type my own number" },
  { value: "groups", label: "Count of research groups (automatic)" },
  { value: "projects", label: "Count of projects (automatic)" },
  { value: "ongoing", label: "Count of ongoing projects (automatic)" },
  { value: "grants", label: "Count of grants (automatic)" },
  { value: "grantValue", label: "Total grant value in millions (automatic)" },
  { value: "patents", label: "Count of patents (automatic)" },
];
const kindOptions = (key) => (ctx) => ctx.content[key].filters.filter((f) => f.id !== "all").map((f) => ({ value: f.id, label: f.label }));

/* ---------------------------------------------------------------- field schemas */
const SCHEMA = {
  stats: [
    { key: "label", label: "Name of the number", full: true, placeholder: "Research groups" },
    { key: "source", label: "Where does the number come from?", type: "select", options: STAT_SOURCE, full: true },
    { key: "value", label: "Your number", type: "number", showIf: (s) => !s.source },
    { key: "suffix", label: "Letter after the number", placeholder: "M, +, %", hint: "Optional" },
    { key: "decimals", label: "Digits after the point", type: "number", hint: "0 for whole numbers" },
    { key: "note", label: "Small note underneath", full: true },
  ],
  groups: [
    { key: "name", label: "Group name", full: true },
    { key: "lead", label: "Who leads it?" },
    { key: "members", label: "How many members?", type: "number" },
    { key: "summary", label: "What does the group do?", type: "textarea", full: true },
    { key: "focus", label: "Focus areas", type: "tags", full: true, hint: "Separate with commas. Example: Path planning, Computer vision" },
  ],
  projects: [
    { key: "title", label: "Project title", full: true },
    { key: "summary", label: "Short description", type: "textarea", full: true },
    { key: "group", label: "Research group", type: "select", options: (ctx) => [{ value: "", label: "No group" }, ...ctx.content.groups.map((g) => ({ value: g.id, label: g.name }))] },
    { key: "status", label: "Is it still running?", type: "select", options: STATUS },
    { key: "type", label: "Kind of project", type: "select", options: TYPE },
    { key: "lead", label: "Project leader" },
    { key: "funder", label: "Who pays for it?" },
    { key: "partner", label: "Partner", hint: "Leave empty if there is none" },
    { key: "start", label: "Start year", type: "number", placeholder: "2024" },
    { key: "end", label: "End year", type: "number", hint: "Leave empty if it is still running" },
    { key: "outputs", label: "Papers, patents or reports so far", type: "number" },
  ],
  grants: [
    { key: "title", label: "Grant title", full: true },
    { key: "funder", label: "Who gave the money?" },
    { key: "lead", label: "Who leads it?" },
    { key: "amount", label: "Amount", type: "number", hint: "Numbers only. Example: 1200000" },
    { key: "currency", label: "Currency", placeholder: "RM" },
    { key: "start", label: "Start year", type: "number" },
    { key: "end", label: "End year", type: "number" },
    { key: "status", label: "Status", type: "select", options: STATUS },
    { key: "outputs", label: "Outputs so far", type: "number" },
  ],
  innovation: [
    { key: "title", label: "Title", full: true },
    { key: "kind", label: "Type", type: "select", options: kindOptions("innovationSection"), full: true },
    { key: "text", label: "Short description", type: "textarea", full: true },
    { key: "meta", label: "Little labels", type: "tags", full: true, hint: "Separate with commas. Example: TRL 6, Patent filed" },
  ],
  opportunities: [
    { key: "title", label: "Title", full: true },
    { key: "kind", label: "Type", type: "select", options: kindOptions("opportunitiesSection"), full: true },
    { key: "text", label: "Short description", type: "textarea", full: true },
    { key: "tag", label: "Small tag", placeholder: "PhD", hint: "Shown above the title" },
    { key: "detail", label: "Extra detail", placeholder: "Closes 31 January 2027" },
    { key: "href", label: "Where should the button go?", full: true, hint: "Leave empty to use the default enquiry page. Example: /contact#research-enquiry" },
  ],
  programmes: [
    { key: "name", label: "Programme name", full: true },
    { key: "status", label: "Status label", placeholder: "Open now" },
    { key: "href", label: "Learn more link", hint: "Leave empty for no button" },
    { key: "summary", label: "What is it?", type: "textarea", full: true },
    { key: "highlights", label: "Highlights", type: "lines", full: true, hint: "One highlight per line" },
    { key: "facts", label: "Quick facts", type: "facts", full: true },
    { key: "internal", label: "The link stays on this website", type: "switch", full: true },
  ],
  cta: [
    { key: "title", label: "Link title", full: true },
    { key: "text", label: "Small text under it", full: true },
    { key: "href", label: "Link address", full: true, placeholder: "/collaborate" },
  ],
};

/* wording that sits above each list (first two are always visible, the rest hide under "More wording") */
const WORDS = {
  groupsSection: [
    { key: "title", label: "Section title" }, { key: "text", label: "Section introduction", type: "textarea" },
    { key: "eyebrow", label: "Small label above the title" }, { key: "viewLabel", label: "Text on each card's button" },
  ],
  projectsSection: [
    { key: "title", label: "Section title" }, { key: "text", label: "Section introduction", type: "textarea" },
    { key: "searchPlaceholder", label: "Search box hint" }, { key: "groupLabel", label: "Group drop-down label" },
    { key: "allGroups", label: "Text for 'all groups'" }, { key: "empty", label: "Message when nothing matches" }, { key: "clear", label: "Text of the clear button" },
  ],
  grantsSection: [
    { key: "title", label: "Section title" }, { key: "text", label: "Section introduction", type: "textarea" },
    { key: "searchPlaceholder", label: "Search box hint" }, { key: "totalLabel", label: "Label for the total" },
    { key: "empty", label: "Message when nothing matches" }, { key: "clear", label: "Text of the clear button" },
    { key: "columns.grant", label: "Table heading: grant" }, { key: "columns.funder", label: "Table heading: funder" }, { key: "columns.lead", label: "Table heading: lead" },
    { key: "columns.period", label: "Table heading: period" }, { key: "columns.amount", label: "Table heading: amount" }, { key: "columns.status", label: "Table heading: status" },
  ],
  innovationSection: [
    { key: "title", label: "Section title" }, { key: "text", label: "Section introduction", type: "textarea" },
    { key: "empty", label: "Message when the list is empty" },
    { key: "filters.1.label", label: "Tab name: prototypes" }, { key: "filters.2.label", label: "Tab name: patents" }, { key: "filters.3.label", label: "Tab name: technology transfer" },
  ],
  opportunitiesSection: [
    { key: "title", label: "Section title" }, { key: "text", label: "Section introduction", type: "textarea" },
    { key: "empty", label: "Message when the list is empty" },
    { key: "defaultCta.label", label: "Default button text" }, { key: "defaultCta.href", label: "Default button address" },
    { key: "filters.1.label", label: "Tab name: research topics" }, { key: "filters.2.label", label: "Tab name: industry challenges" }, { key: "filters.3.label", label: "Tab name: postgraduate places" },
  ],
  programmesSection: [
    { key: "title", label: "Section title" }, { key: "text", label: "Section introduction", type: "textarea" },
    { key: "moreLabel", label: "Text of the 'learn more' button" },
  ],
  cta: [
    { key: "title", label: "Big sentence" }, { key: "text", label: "Supporting text", type: "textarea" },
    { key: "footer", label: "Small line at the bottom" },
  ],
};

/* ---------------------------------------------------------------- small controls */
function Field({ label, hint, full, children }) {
  return (
    <div className={`ar-field ${full ? "ar-full" : ""}`}>
      <span className="ar-label">{label}</span>
      {children}
      {hint && <small className="ar-hint">{hint}</small>}
    </div>
  );
}

function Switch({ checked, onChange, children }) {
  return (
    <label className="ar-switch">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="ar-track" />
      <span>{children}</span>
    </label>
  );
}

function Tags({ value = [], onChange, placeholder }) {
  const [raw, setRaw] = useState(value.join(", "));
  const last = useRef(value.join("|"));
  useEffect(() => {
    const j = value.join("|");
    if (j !== last.current) { last.current = j; setRaw(value.join(", ")); }
  }, [value]);
  return (
    <input
      className="ar-input"
      value={raw}
      placeholder={placeholder}
      onChange={(e) => {
        const arr = e.target.value.split(",").map((x) => x.trim()).filter(Boolean);
        last.current = arr.join("|");
        setRaw(e.target.value);
        onChange(arr);
      }}
    />
  );
}

function Lines({ value = [], onChange }) {
  const [raw, setRaw] = useState(value.join("\n"));
  const last = useRef(value.join("|"));
  useEffect(() => {
    const j = value.join("|");
    if (j !== last.current) { last.current = j; setRaw(value.join("\n")); }
  }, [value]);
  return (
    <textarea
      className="ar-input ar-textarea"
      rows={4}
      value={raw}
      onChange={(e) => {
        const arr = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean);
        last.current = arr.join("|");
        setRaw(e.target.value);
        onChange(arr);
      }}
    />
  );
}

function Facts({ value = [], onChange }) {
  const set = (i, k, v) => onChange(value.map((f, n) => (n === i ? { ...f, [k]: v } : f)));
  return (
    <div className="ar-facts">
      {value.map((f, i) => (
        <div className="ar-fact" key={i}>
          <input className="ar-input" value={f.label || ""} placeholder="Name (Phases)" onChange={(e) => set(i, "label", e.target.value)} />
          <input className="ar-input" value={f.value || ""} placeholder="Value (3)" onChange={(e) => set(i, "value", e.target.value)} />
          <button type="button" className="ar-iconbtn is-danger" title="Remove this fact" aria-label="Remove this fact" onClick={() => onChange(value.filter((_, n) => n !== i))}>×</button>
        </div>
      ))}
      <button type="button" className="ar-textbtn" onClick={() => onChange([...value, { label: "", value: "" }])}>+ Add a fact</button>
    </div>
  );
}

function Control({ f, value, onChange, ctx }) {
  switch (f.type) {
    case "textarea":
      return <textarea className="ar-input ar-textarea" rows={3} value={value || ""} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return <input className="ar-input" type="number" value={value ?? ""} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
    case "select": {
      const opts = typeof f.options === "function" ? f.options(ctx) : f.options;
      return (
        <select className="ar-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    case "tags": return <Tags value={value || []} onChange={onChange} placeholder={f.placeholder} />;
    case "lines": return <Lines value={value || []} onChange={onChange} />;
    case "facts": return <Facts value={value || []} onChange={onChange} />;
    case "switch": return <Switch checked={value} onChange={onChange}>Yes</Switch>;
    default:
      return <input className="ar-input" value={value || ""} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
  }
}

/* ---------------------------------------------------------------- generic list editor */
function RecordList({ noun, items, onChange, schema, make, titleOf, subOf, ctx, toggle = true }) {
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const rows = items.map((it, i) => ({ it, i })).filter(({ it }) => !term || JSON.stringify(it).toLowerCase().includes(term));

  const upd = (i, key, val) => onChange(items.map((x, k) => (k === i ? { ...x, [key]: val } : x)));
  const move = (i, d) => {
    const t = i + d;
    if (t < 0 || t >= items.length) return;
    const n = [...items];
    [n[i], n[t]] = [n[t], n[i]];
    onChange(n);
  };
  const dup = (i) => {
    const copy = { ...clone(items[i]), id: uid(noun) };
    const k = copy.title !== undefined ? "title" : copy.name !== undefined ? "name" : "label";
    copy[k] = `${copy[k] || ""} (copy)`;
    const n = [...items];
    n.splice(i + 1, 0, copy);
    onChange(n);
    setOpen(copy.id);
  };
  const del = (i) => {
    if (!window.confirm(`Delete this ${noun}? This cannot be undone after you save.`)) return;
    onChange(items.filter((_, k) => k !== i));
  };
  const add = () => {
    const n = make();
    onChange([...items, n]);
    setOpen(n.id);
    setQ("");
    setTimeout(() => document.querySelector(`[data-rid="${n.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
  };

  return (
    <div className="ar-list">
      <div className="ar-listbar">
        {items.length > 5 && (
          <input className="ar-input ar-searchbox" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${noun}s…`} aria-label={`Search ${noun}s`} />
        )}
        <button type="button" className="ar-btn ar-btn--primary" onClick={add}>+ Add a {noun}</button>
      </div>

      {rows.map(({ it, i }) => {
        const isOpen = open === it.id;
        const hidden = toggle && it.isPublished === false;
        return (
          <article className={`ar-rec ${isOpen ? "is-open" : ""} ${hidden ? "is-hidden" : ""}`} key={it.id} data-rid={it.id}>
            <div className="ar-rec-head">
              <button type="button" className="ar-rec-toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : it.id)}>
                <span className="ar-rec-n">{i + 1}</span>
                <span className="ar-rec-t">
                  <strong>{titleOf(it) || `Untitled ${noun}`}</strong>
                  <small>{subOf ? subOf(it, ctx) : ""}{hidden ? (subOf ? " · " : "") + "Hidden from the website" : ""}</small>
                </span>
                <span className="ar-rec-chev">{isOpen ? "Close" : "Edit"}</span>
              </button>
              <div className="ar-rec-acts">
                <button type="button" className="ar-iconbtn" title="Move up" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                <button type="button" className="ar-iconbtn" title="Move down" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === items.length - 1}>↓</button>
                <button type="button" className="ar-iconbtn" title="Make a copy" aria-label="Make a copy" onClick={() => dup(i)}>⧉</button>
                <button type="button" className="ar-iconbtn is-danger" title="Delete" aria-label="Delete" onClick={() => del(i)}>×</button>
              </div>
            </div>
            {isOpen && (
              <div className="ar-rec-body">
                <div className="ar-grid">
                  {schema.filter((f) => !f.showIf || f.showIf(it)).map((f) => (
                    <Field key={f.key} label={f.label} hint={f.hint} full={f.full || f.type === "textarea"}>
                      <Control f={f} value={it[f.key]} ctx={ctx} onChange={(v) => upd(i, f.key, v)} />
                    </Field>
                  ))}
                </div>
                {toggle && (
                  <Switch checked={it.isPublished !== false} onChange={(v) => upd(i, "isPublished", v)}>
                    {it.isPublished !== false ? "Showing on the website" : "Hidden from the website"}
                  </Switch>
                )}
              </div>
            )}
          </article>
        );
      })}

      {rows.length === 0 && (
        <div className="ar-empty">
          <strong>{items.length === 0 ? `No ${noun}s yet` : "Nothing found"}</strong>
          <p>{items.length === 0 ? `Press “Add a ${noun}” to create the first one.` : "Try a different word."}</p>
        </div>
      )}
    </div>
  );
}

/* the heading words of a section */
function Words({ data, fields, onSet }) {
  const main = fields.slice(0, 2);
  const more = fields.slice(2);
  const row = (f) => (
    <Field key={f.key} label={f.label} full={f.type === "textarea"}>
      <Control f={f} value={getPath(data, f.key)} onChange={(v) => onSet(f.key.split("."), v)} />
    </Field>
  );
  return (
    <div className="ar-card">
      <div className="ar-grid">{main.map(row)}</div>
      {more.length > 0 && (
        <details className="ar-more">
          <summary>More wording (optional)</summary>
          <div className="ar-grid">{more.map(row)}</div>
        </details>
      )}
    </div>
  );
}

function Block({ title, children, note }) {
  return (
    <section className="ar-block">
      <h3>{title}</h3>
      {note && <p className="ar-note">{note}</p>}
      {children}
    </section>
  );
}

/* ---------------------------------------------------------------- live preview */
class PreviewBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(prev) { if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false }); }
  render() {
    if (this.state.failed) {
      return <div className="ar-pv-error"><strong>Preview paused</strong><p>Something in the latest change could not be shown. Keep typing, or undo your last edit, and it will come back.</p></div>;
    }
    return this.props.children;
  }
}

function LivePreview({ content, sec, onPick, mobileHidden }) {
  const [device, setDevice] = useState("desktop");
  const scrollRef = useRef(null);
  const stageRef = useRef(null);
  const [paneW, setPaneW] = useState(700);
  const [stageH, setStageH] = useState(900);
  const dw = DEVICES[device].w;
  const scale = Math.min(1, paneW / dw);

  useLayoutEffect(() => {
    const a = scrollRef.current, b = stageRef.current;
    if (!a || !b) return undefined;
    const ro = new ResizeObserver(() => { setPaneW(a.clientWidth || 700); setStageH(b.offsetHeight || 900); });
    ro.observe(a); ro.observe(b);
    return () => ro.disconnect();
  }, []);

  const findSec = useCallback(() => {
    const stage = stageRef.current;
    return stage && sec ? stage.querySelector(`[id="${sec}"]`) : null;
  }, [sec]);

  /* highlight the part you are editing */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.querySelectorAll(".ar-active").forEach((n) => n.classList.remove("ar-active"));
    const el = findSec();
    if (el) el.classList.add("ar-active");
  }, [content, findSec, device]);

  /* scroll the preview to the part you picked */
  useEffect(() => {
    const t = setTimeout(() => {
      const box = scrollRef.current, stage = stageRef.current;
      if (!box || !stage) return;
      const el = findSec();
      const top = el ? el.getBoundingClientRect().top - stage.getBoundingClientRect().top : 0;
      box.scrollTo({ top: Math.max(0, top - 6), behavior: "smooth" });
    }, 90);
    return () => clearTimeout(t);
  }, [sec, device, findSec]);

  const onClickCapture = (e) => {
    const s = e.target.closest && e.target.closest("section[id]");
    if (s && SEC_TO_STEP[s.id]) onPick(s.id);
    const a = e.target.closest && e.target.closest("a");
    if (a && !(a.getAttribute("href") || "").startsWith("#")) { e.preventDefault(); e.stopPropagation(); }
  };

  return (
    <aside className={`ar-preview ${mobileHidden ? "is-off" : ""}`} aria-label="Live draft preview">
      <div className="ar-pv-bar">
        <div className="ar-pv-title">
          <span className="ar-live"><i />Live draft preview</span>
          <small>Click any part of the page to edit it</small>
        </div>
        <div className="ar-seg" role="group" aria-label="Preview size">
          {Object.entries(DEVICES).map(([k, d]) => (
            <button type="button" key={k} className={device === k ? "is-on" : ""} aria-pressed={device === k} onClick={() => setDevice(k)}>{d.label}</button>
          ))}
        </div>
      </div>
      <div className="ar-pv-scroll" ref={scrollRef}>
        <div className={`ar-pv-sizer ${device !== "desktop" ? "is-framed" : ""}`} style={{ width: dw * scale, height: stageH * scale }}>
          <div className="ar-stage" ref={stageRef} style={{ width: dw, transform: `scale(${scale})` }} onClickCapture={onClickCapture}>
            <PreviewBoundary resetKey={content}>
              <Research content={content} />
            </PreviewBoundary>
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ---------------------------------------------------------------- page */
export default function AdminCOEUASInnovation() {
  const { props } = usePage();
  const incoming = props.researchContent || props.content || null;

  const [content, setContent] = useState(() => prepare(incoming));
  const [saved, setSaved] = useState(() => prepare(incoming));
  const [step, setStepState] = useState("banner");
  const [view, setView] = useState("edit");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const fromPreview = useRef(false);

  const draft = useDeferredValue(content);
  const dirty = useMemo(() => JSON.stringify(content) !== JSON.stringify(saved), [content, saved]);
  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const cur = STEPS[stepIndex];

  const setStep = (id) => { setStepState(id); document.querySelector(".ar-editor")?.scrollTo({ top: 0 }); };
  const pick = (secId) => { fromPreview.current = true; setStep(SEC_TO_STEP[secId]); setView("edit"); };
  const previewSec = cur.sec;

  /* warn before leaving with unsaved changes */
  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = useCallback(() => {
    if (!dirty || saving) return;
    setSaving(true);
    setMsg(null);
    router.put(SAVE_URL, content, {
      preserveScroll: true,
      onSuccess: () => { setSaved(clone(content)); setMsg({ ok: true, text: "Saved. Your changes are now live." }); },
      onError: () => setMsg({ ok: false, text: "Could not save. Please check your internet and try again." }),
      onFinish: () => setSaving(false),
    });
  }, [content, dirty, saving]);

  useEffect(() => {
    const key = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [save]);

  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(t);
  }, [msg]);

  const discard = () => {
    if (!window.confirm("Throw away everything you changed since the last save?")) return;
    setContent(clone(saved));
  };

  /* ---- update helpers ---- */
  const setKey = (key, val) => setContent((c) => ({ ...c, [key]: val }));
  const patch = (key, obj) => setContent((c) => ({ ...c, [key]: { ...c[key], ...obj } }));
  const setNested = (key, path, v) => setContent((c) => setPath(c, [key, ...path], v));
  const hero = content.hero;
  const setHero = (obj) => patch("hero", obj);
  const setHeroPart = (part, obj) => setContent((c) => ({ ...c, hero: { ...c.hero, [part]: { ...c.hero[part], ...obj } } }));

  const setLine = (i, v) => {
    const old = hero.headline[i];
    setHero({ headline: hero.headline.map((l, n) => (n === i ? v : l)), highlight: hero.highlight === old ? v : hero.highlight });
  };
  const removeLine = (i) => {
    const gone = hero.headline[i];
    const lines = hero.headline.filter((_, n) => n !== i);
    setHero({ headline: lines.length ? lines : [""], highlight: hero.highlight === gone ? "" : hero.highlight });
  };

  const onGroups = (items) => {
    const ids = new Set(items.map((g) => g.id));
    setContent((c) => ({ ...c, groups: items, projects: c.projects.map((p) => (!p.group || ids.has(p.group) ? p : { ...p, group: "" })) }));
  };

  const moveSection = (i, d) => {
    const t = i + d;
    const list = [...content.sections];
    if (t < 1 || t >= list.length) return;
    [list[i], list[t]] = [list[t], list[i]];
    setKey("sections", list);
  };
  const setSection = (i, obj) => setKey("sections", content.sections.map((s, n) => (n === i ? { ...s, ...obj } : s)));

  const ctx = { content };
  const navTargets = content.sections.filter((s) => s.nav).map((s) => ({ value: s.id, label: SEC_NAMES[s.id] || s.label }));
  const groupName = (id) => content.groups.find((g) => g.id === id)?.name;
  const statusLabel = (v) => (v === "completed" ? "Completed" : "Ongoing");

  /* ---- the ten step panels ---- */
  const panels = {
    banner: (
      <>
        <Block title="Words">
          <div className="ar-grid">
            <Field label="Small line above the headline" full>
              <input className="ar-input" value={hero.eyebrow || ""} onChange={(e) => setHero({ eyebrow: e.target.value })} />
            </Field>
          </div>
          <div className="ar-card">
            <span className="ar-label">Big headline</span>
            <small className="ar-hint">Each box is one line on the page.</small>
            {hero.headline.map((l, i) => (
              <div className="ar-inline" key={i}>
                <input className="ar-input" value={l} aria-label={`Headline line ${i + 1}`} onChange={(e) => setLine(i, e.target.value)} />
                <button type="button" className="ar-iconbtn is-danger" title="Remove this line" aria-label="Remove this line" onClick={() => removeLine(i)}>×</button>
              </div>
            ))}
            <button type="button" className="ar-textbtn" onClick={() => setHero({ headline: [...hero.headline, ""] })}>+ Add another line</button>
            <Field label="Which line should be coloured?">
              <select className="ar-input" value={hero.highlight || ""} onChange={(e) => setHero({ highlight: e.target.value })}>
                <option value="">None</option>
                {hero.headline.filter(Boolean).map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
          </div>
          <div className="ar-grid">
            <Field label="Short description under the headline" full>
              <textarea className="ar-input ar-textarea" rows={3} value={hero.lead || ""} onChange={(e) => setHero({ lead: e.target.value })} />
            </Field>
            <Field label="Background picture address (optional)" hint="Example: /storage/research/hero.jpg. Leave empty for a plain background." full>
              <input className="ar-input" value={hero.image || ""} onChange={(e) => setHero({ image: e.target.value || null })} />
            </Field>
          </div>
        </Block>

        <Block title="Buttons" note="Two buttons sit under the description.">
          <div className="ar-grid">
            <Field label="First button text"><input className="ar-input" value={hero.primary.label || ""} onChange={(e) => setHeroPart("primary", { label: e.target.value })} /></Field>
            <Field label="First button jumps to">
              <select className="ar-input" value={hero.primary.target || ""} onChange={(e) => setHeroPart("primary", { target: e.target.value })}>
                {navTargets.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <Field label="Second button text"><input className="ar-input" value={hero.secondary.label || ""} onChange={(e) => setHeroPart("secondary", { label: e.target.value })} /></Field>
            <Field label="Second button opens" hint="Example: /collaborate"><input className="ar-input" value={hero.secondary.href || ""} onChange={(e) => setHeroPart("secondary", { href: e.target.value })} /></Field>
          </div>
        </Block>

        <Block title="Line above the numbers">
          <div className="ar-grid">
            <Field label="Name"><input className="ar-input" value={hero.caption.place || ""} onChange={(e) => setHeroPart("caption", { place: e.target.value })} /></Field>
            <Field label="Note"><input className="ar-input" value={hero.caption.note || ""} onChange={(e) => setHeroPart("caption", { note: e.target.value })} /></Field>
          </div>
        </Block>
      </>
    ),

    numbers: (
      <Block title="Numbers under the banner" note="Four numbers look best. Choose “automatic” and the number updates itself.">
        <RecordList
          noun="number" items={hero.stats} onChange={(s) => setHero({ stats: s })} schema={SCHEMA.stats} ctx={ctx} toggle={false}
          make={() => ({ id: uid("stat"), label: "New number", source: "", value: 0, suffix: "", decimals: 0, note: "" })}
          titleOf={(s) => s.label}
          subOf={(s) => (s.source ? "Counts itself" : `Typed: ${s.value ?? 0}${s.suffix || ""}`)}
        />
      </Block>
    ),

    groups: (
      <>
        <Block title="Heading words"><Words data={content.groupsSection} fields={WORDS.groupsSection} onSet={(p, v) => setNested("groupsSection", p, v)} /></Block>
        <Block title="Groups" note="Deleting a group keeps its projects, they just lose their group.">
          <RecordList
            noun="group" items={content.groups} onChange={onGroups} schema={SCHEMA.groups} ctx={ctx}
            make={() => ({ id: uid("group"), name: "New group", lead: "", summary: "", focus: [], members: 0, isPublished: true })}
            titleOf={(g) => g.name}
            subOf={(g) => `${g.lead || "No leader yet"} · ${content.projects.filter((p) => p.group === g.id).length} projects`}
          />
        </Block>
      </>
    ),

    projects: (
      <>
        <Block title="Heading words"><Words data={content.projectsSection} fields={WORDS.projectsSection} onSet={(p, v) => setNested("projectsSection", p, v)} /></Block>
        <Block title="Projects">
          <RecordList
            noun="project" items={content.projects} onChange={(l) => setKey("projects", l)} schema={SCHEMA.projects} ctx={ctx}
            make={() => ({ id: uid("project"), title: "New project", summary: "", group: content.groups[0]?.id || "", status: "ongoing", type: "internal", lead: "", partner: "", funder: "", start: new Date().getFullYear(), end: null, outputs: 0, isPublished: true })}
            titleOf={(p) => p.title}
            subOf={(p) => `${statusLabel(p.status)} · ${groupName(p.group) || "No group"}`}
          />
        </Block>
      </>
    ),

    grants: (
      <>
        <Block title="Heading words"><Words data={content.grantsSection} fields={WORDS.grantsSection} onSet={(p, v) => setNested("grantsSection", p, v)} /></Block>
        <Block title="Grants">
          <RecordList
            noun="grant" items={content.grants} onChange={(l) => setKey("grants", l)} schema={SCHEMA.grants} ctx={ctx}
            make={() => ({ id: uid("grant"), title: "New grant", funder: "", lead: "", start: new Date().getFullYear(), end: null, amount: 0, currency: "RM", status: "ongoing", outputs: 0, isPublished: true })}
            titleOf={(g) => g.title}
            subOf={(g) => `${g.currency || "RM"} ${Number(g.amount || 0).toLocaleString("en-MY")} · ${statusLabel(g.status)}`}
          />
        </Block>
      </>
    ),

    innovation: (
      <>
        <Block title="Heading words"><Words data={content.innovationSection} fields={WORDS.innovationSection} onSet={(p, v) => setNested("innovationSection", p, v)} /></Block>
        <Block title="Prototypes, patents and technology transfer">
          <RecordList
            noun="item" items={content.innovation} onChange={(l) => setKey("innovation", l)} schema={SCHEMA.innovation} ctx={ctx}
            make={() => ({ id: uid("innovation"), kind: "prototypes", title: "New innovation", text: "", meta: [], isPublished: true })}
            titleOf={(i) => i.title}
            subOf={(i) => content.innovationSection.filters.find((f) => f.id === i.kind)?.label || i.kind}
          />
        </Block>
      </>
    ),

    opportunities: (
      <>
        <Block title="Heading words"><Words data={content.opportunitiesSection} fields={WORDS.opportunitiesSection} onSet={(p, v) => setNested("opportunitiesSection", p, v)} /></Block>
        <Block title="Open opportunities">
          <RecordList
            noun="opportunity" items={content.opportunities} onChange={(l) => setKey("opportunities", l)} schema={SCHEMA.opportunities} ctx={ctx}
            make={() => ({ id: uid("opportunity"), kind: "research-topics", title: "New opportunity", text: "", tag: "", detail: "", href: "", isPublished: true })}
            titleOf={(o) => o.title}
            subOf={(o) => content.opportunitiesSection.filters.find((f) => f.id === o.kind)?.label || o.kind}
          />
        </Block>
      </>
    ),

    programmes: (
      <>
        <Block title="Heading words"><Words data={content.programmesSection} fields={WORDS.programmesSection} onSet={(p, v) => setNested("programmesSection", p, v)} /></Block>
        <Block title="Programmes">
          <RecordList
            noun="programme" items={content.programmes} onChange={(l) => setKey("programmes", l)} schema={SCHEMA.programmes} ctx={ctx}
            make={() => ({ id: uid("programme"), name: "New programme", status: "Open now", summary: "", highlights: [], facts: [], href: "", internal: false, isPublished: true })}
            titleOf={(p) => p.name}
            subOf={(p) => p.status}
          />
        </Block>
      </>
    ),

    cta: (
      <>
        <Block title="Words"><Words data={content.cta} fields={WORDS.cta} onSet={(p, v) => setNested("cta", p, v)} /></Block>
        <Block title="Links">
          <RecordList
            noun="link" items={content.cta.items} onChange={(l) => patch("cta", { items: l })} schema={SCHEMA.cta} ctx={ctx}
            make={() => ({ id: uid("cta"), title: "New link", text: "", href: "/", isPublished: true })}
            titleOf={(i) => i.title}
            subOf={(i) => i.href}
          />
        </Block>
      </>
    ),

    layout: (
      <>
        <Block title="Sections of the page" note="Switch a section off to hide it. Use the arrows to move it up or down.">
          <div className="ar-list">
            {content.sections.map((s, i) => (
              <article className={`ar-rec ${s.visible ? "" : "is-hidden"}`} key={s.id}>
                <div className="ar-rec-head ar-sec-head">
                  <span className="ar-rec-n">{i + 1}</span>
                  <span className="ar-rec-t"><strong>{SEC_NAMES[s.id] || s.label}</strong><small>{s.visible ? "Showing" : "Hidden"}{s.nav ? (s.visible ? " · in menu" : "") : ""}</small></span>
                  <Switch checked={s.visible} onChange={(v) => setSection(i, { visible: v })}>{s.visible ? "On" : "Off"}</Switch>
                  <div className="ar-rec-acts">
                    <button type="button" className="ar-iconbtn" title="Move up" aria-label="Move up" onClick={() => moveSection(i, -1)} disabled={i <= 1}>↑</button>
                    <button type="button" className="ar-iconbtn" title="Move down" aria-label="Move down" onClick={() => moveSection(i, 1)} disabled={i === 0 || i === content.sections.length - 1}>↓</button>
                  </div>
                </div>
                {s.nav && (
                  <div className="ar-rec-body ar-sec-body">
                    <div className="ar-grid">
                      <Field label="Name in the menu bar"><input className="ar-input" value={s.label || ""} onChange={(e) => setSection(i, { label: e.target.value })} /></Field>
                      <Field label="Background colour">
                        <select className="ar-input" value={s.tone || "dark"} onChange={(e) => setSection(i, { tone: e.target.value })}>
                          <option value="dark">Dark</option><option value="light">Light</option><option value="navy">Navy</option><option value="blue">Blue</option>
                        </select>
                      </Field>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        </Block>
        <Block title="Scrolling words" note="The slow-moving line of words under the banner. One word or phrase per line. Leave empty to hide it.">
          <Lines value={content.ticker} onChange={(v) => setKey("ticker", v)} />
        </Block>
      </>
    ),
  };

  return (
    <div className="coeuas-research-admin">
      <header className="ar-top">
        <div className="ar-top-l">
          <div className="ar-crumb">COE-UAS <span>/</span> Website editor <span>/</span> Research</div>
          <h1>Research page</h1>
        </div>
        <div className="ar-top-r">
          <span className={`ar-status ${dirty ? "is-dirty" : "is-saved"}`} role="status"><i />{dirty ? "You have changes that are not saved" : "Everything is saved"}</span>
          {msg && <span className={`ar-toast ${msg.ok ? "is-ok" : "is-bad"}`} role="status">{msg.text}</span>}
          <button type="button" className="ar-btn" onClick={discard} disabled={!dirty || saving}>Undo all changes</button>
          <button type="button" className="ar-btn ar-btn--primary" onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </header>

      <div className="ar-mobile-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={view === "edit"} className={view === "edit" ? "is-on" : ""} onClick={() => setView("edit")}>Edit</button>
        <button type="button" role="tab" aria-selected={view === "preview"} className={view === "preview" ? "is-on" : ""} onClick={() => setView("preview")}>Preview</button>
      </div>

      <div className={`ar-body ${view === "preview" ? "show-preview" : "show-edit"}`}>
        <nav className="ar-steps" aria-label="Steps">
          <p className="ar-steps-title">Pick a part of the page</p>
          {STEPS.map((s, i) => (
            <button type="button" key={s.id} className={step === s.id ? "is-on" : ""} aria-current={step === s.id ? "step" : undefined} onClick={() => { fromPreview.current = false; setStep(s.id); }}>
              <b>{i + 1}</b><span>{s.label}</span>
            </button>
          ))}
          <p className="ar-steps-tip">Changes show in the preview straight away. They go live only when you press <b>Save changes</b>.</p>
        </nav>

        <main className="ar-editor">
          <div className="ar-panel" key={step}>
            <div className="ar-panel-head">
              <small>Step {stepIndex + 1} of {STEPS.length}</small>
              <h2>{cur.label}</h2>
              <p>{cur.intro}</p>
            </div>
            {panels[step]}
            <div className="ar-pager">
              <button type="button" className="ar-btn" disabled={stepIndex === 0} onClick={() => setStep(STEPS[stepIndex - 1].id)}>← Back</button>
              {stepIndex < STEPS.length - 1
                ? <button type="button" className="ar-btn ar-btn--primary" onClick={() => setStep(STEPS[stepIndex + 1].id)}>Next: {STEPS[stepIndex + 1].label} →</button>
                : <button type="button" className="ar-btn ar-btn--primary" onClick={save} disabled={!dirty || saving}>Save changes</button>}
            </div>
          </div>
        </main>

        <LivePreview content={draft} sec={previewSec} onPick={pick} mobileHidden={view !== "preview"} />
      </div>
    </div>
  );
}
