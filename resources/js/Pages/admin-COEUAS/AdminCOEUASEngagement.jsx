import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Head, router, usePage } from "@inertiajs/react";
import { engagementContent, imgUrl, IMAGE_BASE } from "../../data/COEUAS-data/engagementContent";
import "../../../css/admin-COEUAS-css/admin-engagement.css";

/* ==================================================================
   COE-UAS ENGAGEMENT EDITOR
   Everything lives in this one file: editor on the left,
   live draft preview on the right.

   Starting content : resources/js/data/COEUAS-data/engagementContent.js
   Saving           : PUT /admin/coeuas/engagement/content   { content }
   Inertia props    : engagementContent (saved copy), previewUrl (live page)
   Without a server copy the page runs in "sample mode" (edits stay local).

   Optional: put  --ea-offset: 64px;  on .coe-eng-admin if your admin layout
   has a fixed top bar, so the sticky bars sit underneath it.
================================================================== */

const ENDPOINT = "/admin/coeuas/engagement/content";
const LIVE_URL = "/coeuas/engagement";

/* ------------------------------ helpers ------------------------------ */
const clone = (v) => JSON.parse(JSON.stringify(v));
const uid = (p = "item") => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const getIn = (o, path) => path.reduce((a, k) => (a == null ? a : a[k]), o);
function setIn(o, path, value) {
  if (!path.length) return value;
  const [k, ...rest] = path;
  const copy = Array.isArray(o) ? [...o] : { ...o };
  copy[k] = setIn(o == null ? undefined : o[k], rest, value);
  return copy;
}
function moveItem(arr, i, d) {
  const a = [...arr], t = i + d;
  if (t < 0 || t >= a.length) return a;
  [a[i], a[t]] = [a[t], a[i]];
  return a;
}
function normalise(c) {
  const h = c.hero || {};
  return {
    ...c,
    page: c.page || { title: "Engagement | COE-UAS" },
    settings: c.settings || {},
    sections: c.sections || [],
    hero: { ...h, headline: Array.isArray(h.headline) ? h.headline : h.headline ? [h.headline] : [], stats: h.stats || [] },
  };
}

/* ------------------------------ icons ------------------------------ */
const P = {
  cap: "M2 9l10-5 10 5-10 5L2 9z M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5 M22 9v6",
  bank: "M3 10l9-6 9 6 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 20h18",
  factory: "M3 20V9l6 3V9l6 3V5h3v15z M3 20h18",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18",
  doc: "M6 3h8l4 4v14H6z M14 3v4h4 M9 13l2 2 4-4",
  badge: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M9 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M6 16c.5-2 5.5-2 6 0 M14 10h4 M14 13h3",
  users: "M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M3 20c0-3.5 3-5.5 6-5.5s6 2 6 5.5 M17 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z M16 14.5c3 0 5 1.8 5 4.5",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4",
  flask: "M9 3h6 M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3 M7.5 15h9",
  handshake: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  news: "M5 4h12v16H7a2 2 0 0 1-2-2z M17 8h3v10a2 2 0 0 1-2 2 M8 8h6 M8 12h6 M8 16h4",
  image: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M9 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z M21 16l-5-5-8 8",
  plus: "M12 5v14 M5 12h14",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6",
  undo: "M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3",
  redo: "M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3",
  save: "M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M8 3v5h7 M8 21v-7h8v7",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  check: "M5 12l4 4L19 6",
  close: "M6 6l12 12 M18 6L6 18",
  right: "M5 12h14 M13 6l6 6-6 6",
  left: "M19 12H5 M11 6l-6 6 6 6",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2",
  refresh: "M20 11a8 8 0 0 0-14-4L4 9 M4 4v5h5 M4 13a8 8 0 0 0 14 4l2-2 M20 20v-5h-5",
  bulb: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z",
  phone: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M11 18h2",
  desktop: "M3 5h18v11H3z M8 20h8 M12 16v4",
  video: "M3 6h13v12H3z M16 10l5-3v10l-5-3",
  play: "M8 5v14l11-7z",
  home: "M3 11l9-7 9 7 M5 10v10h14V10",
};
function Ico({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ea-ico">
      <path d={P[name] || P.star} />
    </svg>
  );
}
const PICK_ICONS = ["cap", "bank", "factory", "globe", "doc", "badge", "users", "star", "shield", "flask", "handshake", "news"];
const STEP_ICON = { groups: "globe", pillars: "users", panels: "badge", news: "news", media: "image", cta: "handshake" };
const TONES = [
  { value: "light", label: "Light (white)" },
  { value: "dark", label: "Dark (black)" },
  { value: "navy", label: "Navy (dark blue)" },
  { value: "blue", label: "Blue (bright)" },
];
const TIPS = {
  hero: "This is the first thing visitors see. Change the words and watch the preview on the right change too.",
  groups: "Each box is a group of partners. Click a group to open it and change its partners.",
  pillars: "A short sentence and five roles that explain how everyone works together.",
  panels: "The memberships and affiliations. Click a box to open it and edit the entries inside.",
  news: "Add news here. New stories appear at the top. Use a category so visitors can filter.",
  media: "Photos, videos, press articles and downloads. Pick a tab, then add items to it.",
  cta: "The final call-to-action: three cards that send visitors to the contact page.",
  settings: "Page-wide options, plus the order in which sections appear.",
};

/* ------------------------------ small UI parts ------------------------------ */
function Btn({ children, v = "plain", icon, onClick, disabled, title, className = "" }) {
  return (
    <button type="button" className={`ea-btn ea-btn--${v} ${className}`} onClick={onClick} disabled={disabled} title={title}>
      {icon && <Ico name={icon} size={16} />}{children}
    </button>
  );
}
function MiniBtn({ icon, label, onClick, disabled, danger }) {
  return (
    <button type="button" className={`ea-mini ${danger ? "is-danger" : ""}`} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      <Ico name={icon} size={15} />
    </button>
  );
}
function Field({ label, help, value, onChange, multi, rows = 3, placeholder, list }) {
  const props = { className: "ea-input", value: value ?? "", placeholder, onChange: (e) => onChange(e.target.value) };
  return (
    <label className="ea-field">
      <span className="ea-label">{label}</span>
      {multi ? <textarea {...props} rows={rows} /> : <input {...props} list={list} />}
      {help && <small className="ea-help">{help}</small>}
    </label>
  );
}
function Select({ label, help, value, onChange, options }) {
  return (
    <label className="ea-field">
      <span className="ea-label">{label}</span>
      <select className="ea-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {help && <small className="ea-help">{help}</small>}
    </label>
  );
}
function Toggle({ checked, onChange, label, help }) {
  return (
    <label className="ea-toggle">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
      <span><b>{label}</b>{help && <small>{help}</small>}</span>
    </label>
  );
}
function Block({ n, title, help, children }) {
  return (
    <section className="ea-block">
      <header>
        <span className="ea-num">{n}</span>
        <div><h3>{title}</h3>{help && <p>{help}</p>}</div>
      </header>
      <div className="ea-block-body">{children}</div>
    </section>
  );
}
function AddBtn({ children, onClick }) {
  return <button type="button" className="ea-add" onClick={onClick}><Ico name="plus" size={16} />{children}</button>;
}

/* a box you can open and close, with move up / move down / delete */
function Card({ title, sub, tag, icon, open: startOpen = false, onUp, onDown, onDelete, small, children }) {
  const [open, setOpen] = useState(startOpen);
  const [ask, setAsk] = useState(false);
  return (
    <div className={`ea-card ${open ? "is-open" : ""} ${small ? "is-small" : ""}`}>
      <div className="ea-card-bar">
        <button type="button" className="ea-card-title" onClick={() => setOpen(!open)} aria-expanded={open}>
          {icon && <span className="ea-card-ic"><Ico name={icon} size={18} /></span>}
          <span className="ea-card-text"><b>{title || "Untitled"}</b>{sub && <small>{sub}</small>}</span>
          {tag && <em className="ea-pill">{tag}</em>}
          <span className="ea-chev"><Ico name={open ? "up" : "down"} size={16} /></span>
        </button>
        {ask ? (
          <div className="ea-ask">
            <span>Delete?</span>
            <button type="button" className="ea-yes" onClick={onDelete}>Yes</button>
            <button type="button" className="ea-no" onClick={() => setAsk(false)}>No</button>
          </div>
        ) : (
          <div className="ea-tools">
            <MiniBtn icon="up" label="Move up" onClick={onUp} disabled={!onUp} />
            <MiniBtn icon="down" label="Move down" onClick={onDown} disabled={!onDown} />
            <MiniBtn icon="trash" label="Delete" danger onClick={() => setAsk(true)} />
          </div>
        )}
      </div>
      {open && <div className="ea-card-body">{children}</div>}
    </div>
  );
}

/* a list of Cards with an "Add" button */
function Items({ ed, path, items = [], make, addLabel, empty, atStart, card }) {
  return (
    <div className="ea-items">
      {items.length === 0 && <p className="ea-empty">{empty || "Nothing here yet. Use the button below to add the first one."}</p>}
      {items.map((it, i) => card(it, i, {
        key: it.id ?? i,
        open: it.id != null && ed.added() === it.id,
        onUp: i > 0 ? () => ed.move(path, i, -1) : null,
        onDown: i < items.length - 1 ? () => ed.move(path, i, 1) : null,
        onDelete: () => ed.remove(path, i),
        p: [...path, i],
      }))}
      <AddBtn onClick={() => ed.add(path, make(), atStart)}>{addLabel}</AddBtn>
    </div>
  );
}

/* simple list of text lines */
function StringList({ ed, path, items = [], label, help, addLabel, onEdit }) {
  return (
    <div className="ea-slist">
      <span className="ea-label">{label}</span>
      {help && <small className="ea-help">{help}</small>}
      {items.map((t, i) => (
        <div className="ea-srow" key={i}>
          <input className="ea-input" value={t} onChange={(e) => (onEdit ? onEdit(i, e.target.value) : ed.set([...path, i], e.target.value))} />
          <MiniBtn icon="up" label="Move up" disabled={i === 0} onClick={() => ed.move(path, i, -1)} />
          <MiniBtn icon="down" label="Move down" disabled={i === items.length - 1} onClick={() => ed.move(path, i, 1)} />
          <MiniBtn icon="trash" label="Remove" danger onClick={() => ed.remove(path, i)} />
        </div>
      ))}
      <AddBtn onClick={() => ed.add(path, "")}>{addLabel || "Add a line"}</AddBtn>
    </div>
  );
}
function IconPicker({ value, onChange }) {
  return (
    <div className="ea-field">
      <span className="ea-label">Icon</span>
      <div className="ea-icons" role="radiogroup" aria-label="Icon">
        {PICK_ICONS.map((n) => (
          <button type="button" key={n} role="radio" aria-checked={value === n} title={n} className={value === n ? "is-on" : ""} onClick={() => onChange(n)}>
            <Ico name={n} size={20} />
          </button>
        ))}
      </div>
    </div>
  );
}
function ImageField({ label = "Picture", value, onChange, help }) {
  const src = imgUrl(value);
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return (
    <div className="ea-field">
      <span className="ea-label">{label}</span>
      <div className="ea-img">
        <div className="ea-thumb">{src && !bad ? <img src={src} alt="" onError={() => setBad(true)} /> : <Ico name="image" size={22} />}</div>
        <div className="ea-img-in">
          <input className="ea-input" value={value || ""} placeholder="photo.jpg  or  https://..." onChange={(e) => onChange(e.target.value)} />
          <small className="ea-help">{help || `Type the file name (looked up in ${IMAGE_BASE}) or paste a full web address. Leave empty for no picture.`}</small>
          {value && bad && <small className="ea-warn">That picture cannot be found yet. Check the spelling of the file name.</small>}
        </div>
      </div>
    </div>
  );
}

/* heading fields every section has */
function SectionTop({ s, p, ed }) {
  return (
    <>
      <Block n={1} title="Heading of this section" help="The words that introduce this part of the page.">
        <Toggle checked={s.visible !== false} onChange={(v) => ed.set([...p, "visible"], v)}
          label="Show this section on the website" help="Turn off to hide it without deleting anything." />
        <div className="ea-grid2">
          <Field label="Small label above the title" value={s.eyebrow} onChange={(v) => ed.set([...p, "eyebrow"], v)} />
          {s.type !== "pillars" && <Field label="Title" value={s.title} onChange={(v) => ed.set([...p, "title"], v)} />}
        </div>
        {s.type !== "pillars" && <Field label="Short introduction" multi rows={3} value={s.text} onChange={(v) => ed.set([...p, "text"], v)} />}
        <details className="ea-more">
          <summary>More options</summary>
          <div className="ea-grid2">
            <Field label="Name in the menu" help="The short word in the sticky menu bar." value={s.label} onChange={(v) => ed.set([...p, "label"], v)} />
            <Select label="Background colour" value={s.tone || "light"} onChange={(v) => ed.set([...p, "tone"], v)} options={TONES} />
          </div>
          {s.type !== "cta" && <Toggle checked={s.nav !== false} onChange={(v) => ed.set([...p, "nav"], v)} label="Show in the sticky menu" />}
        </details>
      </Block>
    </>
  );
}

/* ------------------------------ editors ------------------------------ */
function countOptions(sections) {
  const o = [];
  sections.forEach((s) => {
    if (!s.items) return;
    const name = s.label || s.title || s.id;
    o.push({ value: s.id, label: `How many entries are in "${name}"` });
    if (s.type === "groups") o.push({ value: `${s.id}.partners`, label: `How many partners are in "${name}"` });
    if (s.type === "panels") o.push({ value: `${s.id}.list`, label: `How many list entries are in "${name}"` });
  });
  return o;
}

function HeroEditor({ c, ed }) {
  const h = c.hero, lines = h.headline;
  const opts = countOptions(c.sections);
  const secOpts = c.sections.map((s) => ({ value: s.id, label: s.label || s.title || s.id }));
  const onLine = (i, v) => ed.change((x) => {
    const old = x.hero.headline[i];
    let n = setIn(x, ["hero", "headline", i], v);
    if (x.hero.highlight === old) n = setIn(n, ["hero", "highlight"], v);
    return n;
  }, `hero.headline.${i}`);
  return (
    <>
      <Block n={1} title="Big title" help="The large words at the very top of the page.">
        <Field label="Small line above the title" value={h.eyebrow} onChange={(v) => ed.set(["hero", "eyebrow"], v)} />
        <StringList ed={ed} path={["hero", "headline"]} items={lines} label="Title lines" help="Each line is shown on its own row." addLabel="Add a line" onEdit={onLine} />
        <Select label="Which line should be coloured?" value={h.highlight || ""} onChange={(v) => ed.set(["hero", "highlight"], v)}
          options={[{ value: "", label: "None" }, ...lines.filter(Boolean).map((l) => ({ value: l, label: l }))]} />
      </Block>
      <Block n={2} title="Introduction and picture" help="A short paragraph under the title and an optional background picture.">
        <Field label="Introduction" multi rows={4} value={h.lead} onChange={(v) => ed.set(["hero", "lead"], v)} />
        <ImageField label="Background picture" value={h.image} onChange={(v) => ed.set(["hero", "image"], v)} />
      </Block>
      <Block n={3} title="Buttons" help="Two buttons under the introduction.">
        <div className="ea-grid2">
          <Field label="First button: words" value={h.primary?.label} onChange={(v) => ed.set(["hero", "primary", "label"], v)} />
          <Select label="First button: scrolls to" value={h.primary?.target || ""} onChange={(v) => ed.set(["hero", "primary", "target"], v)}
            options={[{ value: "", label: "Choose a section" }, ...secOpts]} />
          <Field label="Second button: words" value={h.secondary?.label} onChange={(v) => ed.set(["hero", "secondary", "label"], v)} />
          <Field label="Second button: opens page" list="ea-pages" placeholder="/collaborate" help="A page on this website, starting with /" value={h.secondary?.href} onChange={(v) => ed.set(["hero", "secondary", "href"], v)} />
        </div>
      </Block>
      <Block n={4} title="Numbers at the bottom" help="Big numbers that count up. They can count your content automatically.">
        <div className="ea-grid2">
          <Field label="Place name" value={h.caption?.place} onChange={(v) => ed.set(["hero", "caption", "place"], v)} />
          <Field label="Place note" value={h.caption?.note} onChange={(v) => ed.set(["hero", "caption", "note"], v)} />
        </div>
        <Items ed={ed} path={["hero", "stats"]} items={h.stats} addLabel="Add a number" empty="No numbers yet."
          make={() => ({ id: uid("stat"), label: "New number", value: "0", note: "" })}
          card={(st, i, b) => {
            const auto = st.of !== undefined;
            return (
              <Card key={b.key} small title={st.label} sub={auto ? "Counted automatically" : `Typed: ${st.value ?? ""}`} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
                <Field label="Name of the number" value={st.label} onChange={(v) => ed.set([...b.p, "label"], v)} />
                <Select label="Where does the number come from?" value={auto ? "auto" : "text"}
                  onChange={(v) => ed.patch(b.p, (x) => {
                    const { of, value, ...rest } = x;
                    return v === "auto" ? { ...rest, of: opts[0]?.value || "" } : { ...rest, value: "" };
                  })}
                  options={[{ value: "text", label: "I will type it myself" }, { value: "auto", label: "Count my content automatically" }]} />
                {auto
                  ? <Select label="What should be counted?" value={st.of} onChange={(v) => ed.set([...b.p, "of"], v)} options={opts} />
                  : <Field label="The number or text" help='Example: 2013–2026 or 120' value={st.value} onChange={(v) => ed.set([...b.p, "value"], v)} />}
                <Field label="Small note under it" value={st.note} onChange={(v) => ed.set([...b.p, "note"], v)} />
              </Card>
            );
          }} />
      </Block>
    </>
  );
}

function GroupsEditor({ s, p, ed }) {
  return (
    <>
      <SectionTop s={s} p={p} ed={ed} />
      <Block n={2} title="Groups of partners" help="Each group is one card on the page.">
        <Items ed={ed} path={[...p, "items"]} items={s.items} addLabel="Add a group"
          make={() => { const id = uid("group"); return { id, anchor: `link-${id}`, icon: "star", label: "New group", blurb: "", partners: [] }; }}
          card={(g, i, b) => (
            <Card key={b.key} icon={g.icon} title={g.label} sub={`${(g.partners || []).length} partners`} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
              <IconPicker value={g.icon} onChange={(v) => ed.set([...b.p, "icon"], v)} />
              <Field label="Group name" value={g.label} onChange={(v) => ed.set([...b.p, "label"], v)} />
              <Field label="What is this group about?" multi value={g.blurb} onChange={(v) => ed.set([...b.p, "blurb"], v)} />
              <div className="ea-sub">
                <h4>Partners in this group</h4>
                <Items ed={ed} path={[...b.p, "partners"]} items={g.partners} addLabel="Add a partner" empty="No partners yet."
                  make={() => ({ id: uid("partner"), name: "New partner", note: "" })}
                  card={(x, j, bb) => (
                    <Card key={bb.key} small title={x.name} sub={x.placeholder ? "Empty slot" : x.note} open={bb.open} onUp={bb.onUp} onDown={bb.onDown} onDelete={bb.onDelete}>
                      <Field label="Name" value={x.name} onChange={(v) => ed.set([...bb.p, "name"], v)} />
                      <Field label="Small note (optional)" help="Example: the full name of the organisation." value={x.note} onChange={(v) => ed.set([...bb.p, "note"], v)} />
                      <Toggle checked={x.placeholder} onChange={(v) => ed.set([...bb.p, "placeholder"], v)} label="This is still an empty slot" help="Shows a dashed 'to be filled' row." />
                    </Card>
                  )} />
              </div>
            </Card>
          )} />
      </Block>
    </>
  );
}

function PillarsEditor({ s, p, ed }) {
  return (
    <>
      <SectionTop s={s} p={p} ed={ed} />
      <Block n={2} title="The big sentence" help="A short statement shown in large letters.">
        <StringList ed={ed} path={[...p, "quote"]} items={s.quote} label="Lines of the sentence" help="Each line is shown on its own row." addLabel="Add a line" />
        <StringList ed={ed} path={[...p, "highlight"]} items={s.highlight} label="Words to colour" help="Type words exactly as they appear in the sentence." addLabel="Add a word" />
      </Block>
      <Block n={3} title="The roles" help="One card for each partner role.">
        <Items ed={ed} path={[...p, "items"]} items={s.items} addLabel="Add a role"
          make={() => ({ id: uid("role"), role: "New role", icon: "star", tag: "", text: "" })}
          card={(r, i, b) => (
            <Card key={b.key} icon={r.icon} title={r.role} sub={r.tag} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
              <IconPicker value={r.icon} onChange={(v) => ed.set([...b.p, "icon"], v)} />
              <Field label="Role name" value={r.role} onChange={(v) => ed.set([...b.p, "role"], v)} />
              <Field label="Short tag" value={r.tag} onChange={(v) => ed.set([...b.p, "tag"], v)} />
              <Field label="Description" multi value={r.text} onChange={(v) => ed.set([...b.p, "text"], v)} />
            </Card>
          )} />
      </Block>
      <Block n={4} title="Shared outcomes" help="What everyone achieves together.">
        <Field label="Centre label" value={s.centerLabel} onChange={(v) => ed.set([...p, "centerLabel"], v)} />
        <Field label="Heading of the list" value={s.togetherTitle} onChange={(v) => ed.set([...p, "togetherTitle"], v)} />
        <StringList ed={ed} path={[...p, "together"]} items={s.together} label="Outcomes" addLabel="Add an outcome" />
      </Block>
    </>
  );
}

function PanelsEditor({ s, p, ed }) {
  return (
    <>
      <SectionTop s={s} p={p} ed={ed} />
      <Block n={2} title="Membership boxes" help="Each box has a title, a description and a list.">
        <Items ed={ed} path={[...p, "items"]} items={s.items} addLabel="Add a box"
          make={() => ({ id: uid("panel"), icon: "badge", title: "New box", text: "", list: [] })}
          card={(x, i, b) => (
            <Card key={b.key} icon={x.icon} title={x.title} sub={`${(x.list || []).length} entries`} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
              <IconPicker value={x.icon} onChange={(v) => ed.set([...b.p, "icon"], v)} />
              <Field label="Title" value={x.title} onChange={(v) => ed.set([...b.p, "title"], v)} />
              <Field label="Description" multi value={x.text} onChange={(v) => ed.set([...b.p, "text"], v)} />
              <Field label="Small badge (optional)" help="Example: If applicable" value={x.badge} onChange={(v) => ed.set([...b.p, "badge"], v)} />
              <div className="ea-sub">
                <h4>Entries in this box</h4>
                <Items ed={ed} path={[...b.p, "list"]} items={x.list} addLabel="Add an entry" empty="No entries yet."
                  make={() => ({ id: uid("entry"), text: "New entry" })}
                  card={(e, j, bb) => (
                    <Card key={bb.key} small title={e.text} sub={e.placeholder ? "Empty slot" : ""} open={bb.open} onUp={bb.onUp} onDown={bb.onDown} onDelete={bb.onDelete}>
                      <Field label="Text" value={e.text} onChange={(v) => ed.set([...bb.p, "text"], v)} />
                      <Toggle checked={e.placeholder} onChange={(v) => ed.set([...bb.p, "placeholder"], v)} label="This is still an empty slot" />
                    </Card>
                  )} />
              </div>
              <div className="ea-grid2">
                <Field label="Link words (optional)" value={x.link?.label} onChange={(v) => ed.patch(b.p, (o) => ({ ...o, link: { ...(o.link || {}), label: v } }))} />
                <Field label="Link goes to" list="ea-pages" value={x.link?.href} onChange={(v) => ed.patch(b.p, (o) => ({ ...o, link: { ...(o.link || {}), href: v } }))} />
              </div>
            </Card>
          )} />
      </Block>
    </>
  );
}

function NewsEditor({ s, p, ed }) {
  const cats = s.categories || [];
  const labelOf = (id) => (cats.find((x) => x.id === id) || {}).label || "No category";
  const removeCat = (i) => ed.change((x) => {
    const list = getIn(x, [...p, "categories"]);
    const gone = list[i].id;
    const rest = list.filter((_, k) => k !== i);
    let n = setIn(x, [...p, "categories"], rest);
    n = setIn(n, [...p, "items"], getIn(n, [...p, "items"]).map((it) => (it.category === gone ? { ...it, category: rest[0]?.id || "" } : it)));
    return n;
  });
  return (
    <>
      <SectionTop s={s} p={p} ed={ed} />
      <Block n={2} title="Categories" help="Visitors can filter the stories by these.">
        <div className="ea-slist">
          {cats.map((x, i) => (
            <div className="ea-srow" key={x.id}>
              <input className="ea-input" value={x.label} onChange={(e) => ed.set([...p, "categories", i, "label"], e.target.value)} />
              <MiniBtn icon="up" label="Move up" disabled={i === 0} onClick={() => ed.move([...p, "categories"], i, -1)} />
              <MiniBtn icon="down" label="Move down" disabled={i === cats.length - 1} onClick={() => ed.move([...p, "categories"], i, 1)} />
              <MiniBtn icon="trash" label="Delete category" danger onClick={() => removeCat(i)} />
            </div>
          ))}
          <AddBtn onClick={() => { const id = uid("cat"); ed.add([...p, "categories"], { id, anchor: `news-${id}`, label: "New category" }); }}>Add a category</AddBtn>
        </div>
        <details className="ea-more">
          <summary>More options</summary>
          <div className="ea-grid2">
            <Field label='Words for the "all" button' value={s.allLabel} onChange={(v) => ed.set([...p, "allLabel"], v)} />
            <Field label="Message when a category is empty" value={s.emptyText} onChange={(v) => ed.set([...p, "emptyText"], v)} />
          </div>
        </details>
      </Block>
      <Block n={3} title="Stories" help="Newest first. New stories are added at the top.">
        <Items ed={ed} path={[...p, "items"]} items={s.items} addLabel="Add a story" atStart
          make={() => ({ id: uid("news"), category: cats[0]?.id || "", date: "", image: "", href: "", title: "New story", summary: "Write a short summary here." })}
          card={(it, i, b) => (
            <Card key={b.key} icon="news" title={it.title} sub={[it.date, labelOf(it.category)].filter(Boolean).join(" · ")} tag={it.sample ? "Example" : ""}
              open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
              <Field label="Headline" value={it.title} onChange={(v) => ed.set([...b.p, "title"], v)} />
              <div className="ea-grid2">
                <Field label="Date" help="Example: 12 March 2026" value={it.date} onChange={(v) => ed.set([...b.p, "date"], v)} />
                <Select label="Category" value={it.category} onChange={(v) => ed.set([...b.p, "category"], v)}
                  options={[{ value: "", label: "No category" }, ...cats.map((x) => ({ value: x.id, label: x.label }))]} />
              </div>
              <Field label="Short summary" multi rows={4} value={it.summary} onChange={(v) => ed.set([...b.p, "summary"], v)} />
              <ImageField value={it.image} onChange={(v) => ed.set([...b.p, "image"], v)} />
              <Field label="Link to the full story (optional)" help="A web address or a page on this site." value={it.href} onChange={(v) => ed.set([...b.p, "href"], v)} />
              <Toggle checked={it.sample} onChange={(v) => ed.set([...b.p, "sample"], v)} label="This is only an example" help="Shows a small 'Sample' badge until you turn it off." />
            </Card>
          )} />
      </Block>
    </>
  );
}

function MediaEditor({ s, p, ed }) {
  const [ti, setTi] = useState(0);
  const tabs = s.tabs || [];
  const t = tabs[Math.min(ti, tabs.length - 1)];
  const tp = [...p, "tabs", Math.min(ti, tabs.length - 1)];
  const make = {
    gallery: () => ({ id: uid("g"), title: "New photo", src: "", size: "" }),
    press: () => ({ id: uid("p"), outlet: "Newspaper name", date: "", title: "Headline", href: "" }),
    docs: () => ({ id: uid("d"), type: "PDF", title: "New document", note: "", href: "" }),
  };
  return (
    <>
      <SectionTop s={s} p={p} ed={ed} />
      <Block n={2} title="Media items" help="Choose a tab, then add or edit its items.">
        <div className="ea-subtabs" role="tablist">
          {tabs.map((x, i) => (
            <button type="button" role="tab" key={x.id} aria-selected={t && t.id === x.id} className={t && t.id === x.id ? "is-on" : ""} onClick={() => setTi(i)}>
              {x.label}<sup>{(x.items || []).length}</sup>
            </button>
          ))}
        </div>
        {t && (
          <div key={t.id}>
            <Field label="Name of this tab" value={t.label} onChange={(v) => ed.set([...tp, "label"], v)} />
            <Items ed={ed} path={[...tp, "items"]} items={t.items} addLabel={t.kind === "gallery" ? "Add a photo or video" : t.kind === "press" ? "Add an article" : "Add a document"} make={make[t.kind] || make.docs}
              card={(it, i, b) => {
                if (t.kind === "gallery") {
                  const vid = it.video !== undefined;
                  return (
                    <Card key={b.key} icon={vid ? "video" : "image"} title={it.title} sub={vid ? "Video" : "Photo"} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
                      <Field label="Caption" value={it.title} onChange={(v) => ed.set([...b.p, "title"], v)} />
                      <Select label="This is a" value={vid ? "video" : "photo"}
                        onChange={(v) => ed.patch(b.p, (o) => { const { video, ...r } = o; return v === "video" ? { ...r, video: "" } : r; })}
                        options={[{ value: "photo", label: "Photo" }, { value: "video", label: "Video" }]} />
                      <ImageField label={vid ? "Cover picture" : "Photo"} value={it.src} onChange={(v) => ed.set([...b.p, "src"], v)} />
                      {vid && <Field label="Video link or file" help="A video file name, .mp4 address or direct video link." value={it.video} onChange={(v) => ed.set([...b.p, "video"], v)} />}
                      <Select label="Size in the gallery" value={it.size || ""} onChange={(v) => ed.set([...b.p, "size"], v)}
                        options={[{ value: "", label: "Normal" }, { value: "wide", label: "Wide" }, { value: "tall", label: "Tall" }, { value: "big", label: "Big" }]} />
                    </Card>
                  );
                }
                if (t.kind === "press") {
                  return (
                    <Card key={b.key} icon="news" title={it.title} sub={[it.outlet, it.date].filter(Boolean).join(" · ")} tag={it.sample ? "Example" : ""} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
                      <Field label="Headline" value={it.title} onChange={(v) => ed.set([...b.p, "title"], v)} />
                      <div className="ea-grid2">
                        <Field label="Newspaper or website" value={it.outlet} onChange={(v) => ed.set([...b.p, "outlet"], v)} />
                        <Field label="Date" value={it.date} onChange={(v) => ed.set([...b.p, "date"], v)} />
                      </div>
                      <Field label="Link to the article" value={it.href} onChange={(v) => ed.set([...b.p, "href"], v)} />
                      <Toggle checked={it.sample} onChange={(v) => ed.set([...b.p, "sample"], v)} label="This is only an example" />
                    </Card>
                  );
                }
                return (
                  <Card key={b.key} icon="doc" title={it.title} sub={it.type} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
                    <Field label="Title" value={it.title} onChange={(v) => ed.set([...b.p, "title"], v)} />
                    <div className="ea-grid2">
                      <Field label="Kind of file" list="ea-doctypes" value={it.type} onChange={(v) => ed.set([...b.p, "type"], v)} />
                      <Field label="Link to the file" help="A .pdf address opens in a new tab. Empty shows 'Link coming soon'." value={it.href} onChange={(v) => ed.set([...b.p, "href"], v)} />
                    </div>
                    <Field label="Short note" multi value={it.note} onChange={(v) => ed.set([...b.p, "note"], v)} />
                  </Card>
                );
              }} />
          </div>
        )}
      </Block>
    </>
  );
}

function CtaEditor({ s, p, ed }) {
  return (
    <>
      <SectionTop s={s} p={p} ed={ed} />
      <Block n={2} title="Closing words" help="Shown under the title at the end of the page.">
        <Field label="Closing sentence" multi value={s.footer} onChange={(v) => ed.set([...p, "footer"], v)} />
        <Field label='Words for the "back to top" button' value={s.restart} onChange={(v) => ed.set([...p, "restart"], v)} />
      </Block>
      <Block n={3} title="Cards" help="Each card sends visitors to a page.">
        <Items ed={ed} path={[...p, "items"]} items={s.items} addLabel="Add a card"
          make={() => ({ id: uid("cta"), icon: "handshake", title: "New card", text: "", href: "/contact" })}
          card={(x, i, b) => (
            <Card key={b.key} icon={x.icon} title={x.title} sub={x.href} open={b.open} onUp={b.onUp} onDown={b.onDown} onDelete={b.onDelete}>
              <IconPicker value={x.icon} onChange={(v) => ed.set([...b.p, "icon"], v)} />
              <Field label="Title" value={x.title} onChange={(v) => ed.set([...b.p, "title"], v)} />
              <Field label="Description" multi value={x.text} onChange={(v) => ed.set([...b.p, "text"], v)} />
              <Field label="Opens page" list="ea-pages" value={x.href} onChange={(v) => ed.set([...b.p, "href"], v)} />
            </Card>
          )} />
      </Block>
    </>
  );
}

function SettingsEditor({ c, ed }) {
  const st = c.settings;
  return (
    <>
      <Block n={1} title="Page" help="The name shown on the browser tab.">
        <Field label="Browser tab title" value={c.page?.title} onChange={(v) => ed.set(["page", "title"], v)} />
      </Block>
      <Block n={2} title="Unfinished content" help="Choose what visitors see while content is still being written.">
        <Toggle checked={st.showSampleBadge !== false} onChange={(v) => ed.set(["settings", "showSampleBadge"], v)} label="Show 'Sample' badges" help="On items marked as an example." />
        <Toggle checked={st.showPlaceholders !== false} onChange={(v) => ed.set(["settings", "showPlaceholders"], v)} label="Show empty slots" help="Turn OFF before launch to hide dashed 'to be filled' rows." />
        <Toggle checked={st.showSlotHints !== false} onChange={(v) => ed.set(["settings", "showSlotHints"], v)} label="Show 'Photo slot' hints" help="On empty picture spaces." />
        <Field label="Message for an empty list" value={st.emptyNote} onChange={(v) => ed.set(["settings", "emptyNote"], v)} />
      </Block>
      <Block n={3} title="Order of sections" help="Use the arrows to change the order on the page. Use the switch to hide a section.">
        <div className="ea-order">
          {c.sections.map((s, i) => (
            <div className="ea-order-row" key={s.id}>
              <span className="ea-num">{i + 1}</span>
              <b>{s.label || s.title || s.id}</b>
              <Toggle checked={s.visible !== false} onChange={(v) => ed.set(["sections", i, "visible"], v)} label="Show" />
              <MiniBtn icon="up" label="Move up" disabled={i === 0} onClick={() => ed.move(["sections"], i, -1)} />
              <MiniBtn icon="down" label="Move down" disabled={i === c.sections.length - 1} onClick={() => ed.move(["sections"], i, 1)} />
            </div>
          ))}
        </div>
      </Block>
    </>
  );
}

const EDITORS = { groups: GroupsEditor, pillars: PillarsEditor, panels: PanelsEditor, news: NewsEditor, media: MediaEditor, cta: CtaEditor };

/* ==================================================================
   LIVE DRAFT PREVIEW  (built inside this file, uses the draft in memory)
================================================================== */
function Pic({ file, cls }) {
  const src = imgUrl(file);
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return src && !bad
    ? <img className={cls} src={src} alt="" onError={() => setBad(true)} />
    : <div className={`${cls} pv-ph`}><Ico name="image" size={28} /></div>;
}

function Preview({ c, focus, device, onPick }) {
  const wrap = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = wrap.current;
    if (!el || !("ResizeObserver" in window)) return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const base = device === "phone" ? 390 : 1180;
  const zoom = Math.min(1, w / base);

  useEffect(() => {
    const root = wrap.current;
    const el = root && root.querySelector(`[data-pv="${focus}"]`);
    if (!el) return;
    root.scrollTo({ top: root.scrollTop + el.getBoundingClientRect().top - root.getBoundingClientRect().top, behavior: "smooth" });
  }, [focus]);

  const st = c.settings || {};
  const showPh = st.showPlaceholders !== false;
  const showSample = st.showSampleBadge !== false;
  const vis = (a = []) => (showPh ? a : a.filter((x) => !x.placeholder));
  const h = c.hero;
  const sections = c.sections.filter((s) => s.visible !== false);
  const menu = sections.filter((s) => s.nav !== false && s.type !== "cta");
  const countOf = (path) => {
    const [sid, field] = path.split(".");
    const s = c.sections.find((x) => x.id === sid);
    if (!s || !s.items) return 0;
    if (!field) return s.items.length;
    return s.items.reduce((t, it) => t + (it[field] || []).filter((x) => !x.placeholder).length, 0);
  };
  const stats = (h.stats || []).map((x) => ({ ...x, n: x.of ? countOf(x.of) : x.value }));
  const Head2 = ({ s }) => (
    <header className="pv-head">
      {(s.eyebrow || s.label) && <p className="pv-kicker">{s.eyebrow || s.label}</p>}
      {s.title && <h2>{s.title}</h2>}
      {s.text && <p className="pv-lede">{s.text}</p>}
    </header>
  );
  const Sample = ({ on }) => (showSample && on ? <em className="pv-sample">Sample</em> : null);

  const body = (s) => {
    const items = s.items || [];
    switch (s.type) {
      case "groups":
        return (<><Head2 s={s} /><div className="pv-grid">{items.map((g) => {
          const list = vis(g.partners);
          return (
            <article className="pv-card" key={g.id}>
              <span className="pv-ic"><Ico name={g.icon} size={20} /></span>
              <h3>{g.label}</h3>{g.blurb && <p>{g.blurb}</p>}
              {list.length ? <ul className="pv-list">{list.map((x, i) => <li key={i} className={x.placeholder ? "is-ph" : ""}><b>{x.name}</b>{x.note && <small>{x.note}</small>}</li>)}</ul>
                : <p className="pv-note">{st.emptyNote}</p>}
            </article>
          );
        })}</div></>);
      case "pillars": {
        const hl = new Set(s.highlight || []);
        return (<>
          <header className="pv-head">
            {(s.eyebrow || s.label) && <p className="pv-kicker">{s.eyebrow || s.label}</p>}
            <h2 className="pv-quote">{(s.quote || []).map((line, i) => <span key={i}>{line.split(" ").map((wd, k) => <span key={k} className={hl.has(wd) ? "pv-hl" : ""}>{wd} </span>)}</span>)}</h2>
          </header>
          <div className="pv-pillars">{items.map((x) => (
            <article className="pv-card" key={x.id}><span className="pv-ic"><Ico name={x.icon} size={22} /></span><h3>{x.role}</h3><small>{x.tag}</small><p>{x.text}</p></article>
          ))}</div>
          {s.centerLabel && <p className="pv-hub">{s.centerLabel}</p>}
          {s.together && s.together.length > 0 && <div className="pv-together">{s.togetherTitle && <h3>{s.togetherTitle}</h3>}<ul>{s.together.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
        </>);
      }
      case "panels":
        return (<><Head2 s={s} /><div className="pv-grid">{items.map((x) => {
          const list = vis(x.list);
          return (
            <article className="pv-card" key={x.id}>
              <div className="pv-row"><span className="pv-ic"><Ico name={x.icon} size={20} /></span>{x.badge && <span className="pv-tag">{x.badge}</span>}</div>
              <h3>{x.title}</h3><p>{x.text}</p>
              {list.length ? <ul className="pv-dots">{list.map((e, i) => <li key={i} className={e.placeholder ? "is-ph" : ""}>{e.text}</li>)}</ul> : <p className="pv-note">{st.emptyNote}</p>}
              {x.link && x.link.href && <span className="pv-more">{x.link.label} &rarr;</span>}
            </article>
          );
        })}</div></>);
      case "news": {
        const cats = s.categories || [];
        return (<><Head2 s={s} />
          <div className="pv-chips"><span className="is-on">{s.allLabel || "All"}</span>{cats.map((x) => <span key={x.id}>{x.label}</span>)}</div>
          <div className="pv-grid">{items.map((it) => (
            <article className="pv-card" key={it.id}>
              {it.image && <Pic file={it.image} cls="pv-photo" />}
              <div className="pv-row"><span className="pv-tag">{(cats.find((x) => x.id === it.category) || {}).label || "No category"}</span><time>{it.date}</time><Sample on={it.sample} /></div>
              <h3>{it.title}</h3><p>{it.summary}</p>
              {it.href && <span className="pv-more">Read more &rarr;</span>}
            </article>
          ))}</div></>);
      }
      case "media":
        return (<><Head2 s={s} />{(s.tabs || []).map((tb) => (
          <div className="pv-tab" key={tb.id}>
            <h4>{tb.label}</h4>
            {tb.kind === "gallery" && <div className="pv-mosaic">{tb.items.map((it) => (
              <div key={it.id} className={`pv-tile ${it.size || ""}`}><Pic file={it.src} cls="pv-tile-img" /><span>{it.video !== undefined && <Ico name="play" size={12} />} {it.title}</span></div>
            ))}</div>}
            {tb.kind === "press" && <div className="pv-grid">{tb.items.map((it) => (
              <article className="pv-card" key={it.id}><small>{it.outlet} &middot; {it.date}</small><h3>{it.title}</h3><Sample on={it.sample} />{it.href && <span className="pv-more">Read article &rarr;</span>}</article>
            ))}</div>}
            {tb.kind === "docs" && <div className="pv-grid">{tb.items.map((it) => (
              <article className="pv-card" key={it.id}><span className="pv-tag">{it.type}</span><h3>{it.title}</h3>{it.note && <p>{it.note}</p>}{it.href ? <span className="pv-more">Open &rarr;</span> : <em className="pv-soon">Link coming soon</em>}</article>
            ))}</div>}
          </div>
        ))}</>);
      case "cta":
        return (<div className="pv-cta">
          <div><h2>{s.title}</h2>{s.text && <p className="pv-lede">{s.text}</p>}{s.footer && <p className="pv-foot">{s.footer}</p>}{s.restart && <span className="pv-more">{s.restart}</span>}</div>
          <div className="pv-cta-links">{items.map((it) => (
            <span className="pv-cta-link" key={it.id}><span className="pv-ic"><Ico name={it.icon} size={18} /></span><span><b>{it.title}</b>{it.text && <small>{it.text}</small>}</span></span>
          ))}</div>
        </div>);
      default: return null;
    }
  };

  return (
    <div className="pv-scroll" ref={wrap}>
      <div className={`pv pv--${device}`} style={{ width: base, zoom }}>
        <section data-pv="hero" className={`pv-hero ${focus === "hero" ? "is-focus" : ""}`} onClick={() => onPick("hero")}>
          {imgUrl(h.image) && <img className="pv-hero-img" src={imgUrl(h.image)} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
          {h.eyebrow && <p className="pv-eyebrow">{h.eyebrow}</p>}
          <h1>{h.headline.map((l, i) => <span key={i} className={l === h.highlight ? "pv-hl" : ""}>{l}</span>)}</h1>
          <p className="pv-lead">{h.lead}</p>
          <div className="pv-btns">
            {h.primary && <span className="pv-btn">{h.primary.label}</span>}
            {h.secondary && <span className="pv-btn pv-btn--ghost">{h.secondary.label}</span>}
          </div>
          {stats.length > 0 && (
            <div className="pv-stats">
              {h.caption && <p className="pv-cap"><b>{h.caption.place}</b> {h.caption.note}</p>}
              <div>{stats.map((x, i) => <div key={i}><strong>{x.n}</strong><span>{x.label}</span>{x.note && <small>{x.note}</small>}</div>)}</div>
            </div>
          )}
        </section>
        {menu.length > 0 && <nav className="pv-menu">{menu.map((s) => <span key={s.id}>{s.label || s.title}</span>)}</nav>}
        {sections.map((s) => (
          <section key={s.id} data-pv={s.id} className={`pv-sec pv-${s.tone || "dark"} ${focus === s.id ? "is-focus" : ""}`} onClick={() => onPick(s.id)}>
            <div className="pv-wrap">{body(s)}</div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ==================================================================
   MAIN PAGE
================================================================== */
export default function AdminCOEUASEngagement() {
  const { props } = usePage();
  const serverContent = props.engagementContent || props.engagement?.content || null;
  const initial = useMemo(() => normalise(clone(serverContent || engagementContent)), []); // eslint-disable-line
  const [hist, setHist] = useState({ now: initial, past: [], future: [] });
  const [saved, setSaved] = useState(() => clone(initial));
  const [tab, setTab] = useState("hero");
  const [mode, setMode] = useState("draft");
  const [device, setDevice] = useState("desktop");
  const [showPv, setShowPv] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [liveKey, setLiveKey] = useState(0);
  const lastEdit = useRef({ key: "", t: 0 });
  const addedRef = useRef(null);
  const c = hist.now;

  const change = useCallback((fn, key = "") => {
    const t = Date.now();
    const merge = !!key && lastEdit.current.key === key && t - lastEdit.current.t < 1500;
    lastEdit.current = { key, t };
    setHist((h) => {
      const next = fn(h.now);
      if (next === h.now) return h;
      return { now: next, past: merge ? h.past : [...h.past.slice(-39), h.now], future: [] };
    });
  }, []);
  const ed = useMemo(() => ({
    set: (path, v) => change((x) => setIn(x, path, v), path.join(".")),
    patch: (path, fn) => change((x) => setIn(x, path, fn(getIn(x, path)))),
    add: (path, item, start) => {
      addedRef.current = item && item.id != null ? item.id : null;
      change((x) => { const a = getIn(x, path) || []; return setIn(x, path, start ? [item, ...a] : [...a, item]); });
    },
    remove: (path, i) => change((x) => setIn(x, path, getIn(x, path).filter((_, k) => k !== i))),
    move: (path, i, d) => change((x) => setIn(x, path, moveItem(getIn(x, path), i, d))),
    change,
    added: () => addedRef.current,
  }), [change]);

  const undo = () => { lastEdit.current = { key: "", t: 0 }; setHist((h) => (h.past.length ? { now: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.now, ...h.future] } : h)); };
  const redo = () => { lastEdit.current = { key: "", t: 0 }; setHist((h) => (h.future.length ? { now: h.future[0], past: [...h.past, h.now], future: h.future.slice(1) } : h)); };

  const dirty = useMemo(() => JSON.stringify(c) !== JSON.stringify(saved), [c, saved]);

  /* steps */
  const steps = useMemo(() => [
    { id: "hero", label: "Top banner", icon: "home" },
    ...c.sections.map((s) => ({ id: s.id, label: s.label || s.title || s.id, icon: STEP_ICON[s.type] || "star", hidden: s.visible === false })),
    { id: "settings", label: "Page settings", icon: "gear" },
  ], [c.sections]);
  const stepIndex = Math.max(0, steps.findIndex((s) => s.id === tab));
  const idx = c.sections.findIndex((s) => s.id === tab);
  const section = idx >= 0 ? c.sections[idx] : null;
  useEffect(() => { if (!steps.some((s) => s.id === tab)) setTab("hero"); }, [steps, tab]);

  const goTab = (id) => { addedRef.current = null; setTab(id); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const pickFromPreview = (id) => { addedRef.current = null; setTab(id); setShowPv(false); };

  /* saving */
  const save = useCallback(() => {
    if (!dirty || saving) return;
    setSaving(true);
    const done = () => {
      setSaved(clone(c)); setSaving(false); setLiveKey((k) => k + 1);
      setToast({ type: "ok", msg: "Saved! Your changes are on the website." });
    };
    if (!serverContent) { setTimeout(done, 300); return; }
    router.put(ENDPOINT, { content: c }, {
      preserveScroll: true, preserveState: true,
      onSuccess: done,
      onError: () => setToast({ type: "bad", msg: "Could not save. Check your internet and try again. Your work is still here." }),
      onFinish: () => setSaving(false),
    });
  }, [dirty, saving, c, serverContent]);
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) { e.preventDefault(); undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const discard = () => {
    if (!window.confirm("Throw away everything you changed since the last save?")) return;
    setHist({ now: clone(saved), past: [], future: [] });
    setToast({ type: "info", msg: "Your unsaved changes were removed." });
  };

  let body = null;
  if (tab === "hero") body = <HeroEditor c={c} ed={ed} />;
  else if (tab === "settings") body = <SettingsEditor c={c} ed={ed} />;
  else if (section) {
    const E = EDITORS[section.type];
    body = E ? <E s={section} p={["sections", idx]} ed={ed} /> : <p className="ea-empty">This section type cannot be edited here.</p>;
  }
  const tipKey = tab === "hero" || tab === "settings" ? tab : section?.type;
  const prev = steps[stepIndex - 1], next = steps[stepIndex + 1];

  return (
    <div className="coe-eng-admin">
      <Head title="Engagement | COE-UAS Admin" />
      <datalist id="ea-pages">
        {["/collaborate", "/contact", "/contact?type=research", "/contact?type=industry", "/contact?type=partnership", "/about", "/research", "/people"].map((x) => <option key={x} value={x} />)}
      </datalist>
      <datalist id="ea-doctypes">{["PDF", "Brochure", "Slides", "Poster", "Video"].map((x) => <option key={x} value={x} />)}</datalist>

      <header className="ea-top">
        <div className="ea-top-title">
          <h1>Engagement page</h1>
          <p>Change the words, pictures and links. The preview on the right updates as you type.</p>
        </div>
        <div className="ea-top-actions">
          <span className={`ea-state ${dirty ? "is-dirty" : "is-clean"}`}>
            <i />{dirty ? "Not saved yet" : "Everything is saved"}
          </span>
          <Btn icon="undo" onClick={undo} disabled={!hist.past.length} title="Undo (Ctrl+Z)">Undo</Btn>
          <Btn icon="redo" onClick={redo} disabled={!hist.future.length} title="Redo">Redo</Btn>
          {dirty && <Btn onClick={discard} className="ea-hide-sm">Discard</Btn>}
          <Btn icon="eye" className="ea-only-sm" onClick={() => setShowPv(true)}>Preview</Btn>
          <Btn v="primary" icon="save" onClick={save} disabled={!dirty || saving} title="Save (Ctrl+S)">{saving ? "Saving..." : "Save changes"}</Btn>
        </div>
      </header>

      <div className="ea-body">
        <main className="ea-editor">
          <nav className="ea-steps" aria-label="Page parts">
            {steps.map((s, i) => (
              <button type="button" key={s.id} className={`${tab === s.id ? "is-on" : ""} ${s.hidden ? "is-hidden" : ""}`} onClick={() => goTab(s.id)} aria-current={tab === s.id ? "step" : undefined}>
                <span className="ea-step-n">{i + 1}</span><Ico name={s.icon} size={16} /><span>{s.label}</span>{s.hidden && <em>Hidden</em>}
              </button>
            ))}
          </nav>

          <div className="ea-tip"><Ico name="bulb" size={18} /><p>{TIPS[tipKey] || TIPS.settings}</p></div>

          <div className="ea-stack" key={tab}>{body}</div>

          <div className="ea-pager">
            {prev ? <Btn icon="left" onClick={() => goTab(prev.id)}>Back: {prev.label}</Btn> : <span />}
            {next ? <Btn v="light" onClick={() => goTab(next.id)}>Next: {next.label}<Ico name="right" size={16} /></Btn> : <Btn v="primary" icon="save" onClick={save} disabled={!dirty || saving}>Save changes</Btn>}
          </div>
        </main>

        <aside className={`ea-side ${showPv ? "is-open" : ""}`} aria-label="Preview">
          <div className="ea-side-bar">
            <div className="ea-seg" role="tablist">
              <button type="button" role="tab" aria-selected={mode === "draft"} className={mode === "draft" ? "is-on" : ""} onClick={() => setMode("draft")}>Draft preview</button>
              <button type="button" role="tab" aria-selected={mode === "live"} className={mode === "live" ? "is-on" : ""} onClick={() => setMode("live")}>Live site</button>
            </div>
            {mode === "draft" ? (
              <div className="ea-seg ea-seg--icons">
                <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")} aria-label="Computer view" title="Computer view"><Ico name="desktop" size={16} /></button>
                <button type="button" className={device === "phone" ? "is-on" : ""} onClick={() => setDevice("phone")} aria-label="Phone view" title="Phone view"><Ico name="phone" size={16} /></button>
              </div>
            ) : <MiniBtn icon="refresh" label="Reload live page" onClick={() => setLiveKey((k) => k + 1)} />}
            <button type="button" className="ea-close-pv" onClick={() => setShowPv(false)} aria-label="Close preview"><Ico name="close" size={18} /></button>
          </div>
          {mode === "draft" ? (
            <>
              <p className="ea-side-hint">Draft: shows your changes before saving. Click any part to edit it.</p>
              <Preview c={c} focus={tab} device={device} onPick={pickFromPreview} />
            </>
          ) : (
            <>
              <p className="ea-side-hint">Live: the page visitors see now. Save first to see your changes here.</p>
              <iframe key={liveKey} className="ea-live" title="Live Engagement page" src={props.previewUrl || LIVE_URL} />
            </>
          )}
        </aside>
      </div>

      {showPv && <button type="button" className="ea-backdrop" onClick={() => setShowPv(false)} aria-label="Close preview" />}
      {toast && (
        <div className={`ea-toast is-${toast.type}`} role="status">
          <Ico name={toast.type === "bad" ? "close" : "check"} size={18} /><span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss"><Ico name="close" size={14} /></button>
        </div>
      )}
    </div>
  );
}
