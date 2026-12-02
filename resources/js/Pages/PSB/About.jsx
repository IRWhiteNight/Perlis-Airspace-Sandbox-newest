import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '../../../css/PSB-css/psb-about.css';
import defaults from '../../data/PSB-data/aboutData';

/* Images and videos live in resources/js/images/about/ . Data refers to them by file name only. */
const FILES = import.meta.glob('../../images/about/**/*.{jpg,jpeg,png,webp,avif,svg,mp4,webm}', { eager: true, query: '?url', import: 'default' });
const url = (f) => (f ? FILES[`../../images/about/${f}`] || '' : '');
const isVideo = (f) => /\.(mp4|webm)$/i.test(f || '');
const logoUrl = (name) => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return ['png', 'svg', 'webp', 'jpg'].map((e) => url(`logos/${slug}.${e}`)).find(Boolean) || '';
};
const key = (label, i) => `${label ?? ''}-${i}`;
const st = (i) => ({ '--i': i });
const tone = (t) => ({ light: 'graphite', grey: 'graphite' }[t] || t || 'dark');
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Hero defaults. Anything in aboutData.hero overrides these. */
const HERO = {
    title: 'Where Malaysia’s drones learn to fly for real.',
    lead: 'Perlis is opening a stretch of real, low-altitude airspace to government, industry and researchers.',
    cta: { label: 'See what we do' },
    apply: { label: 'Apply to test with us', href: '/apply' },
    caption: null,
    file: 'hero-aerial.jpg',
};

/* "Low-altitude *airspace* test": words between * * become the accent. Words rise out of a mask. */
const plain = (t) => t.replace(/\*/g, '');
function Words({ text }) {
    let it = false;
    return text.split(' ').map((raw, i) => {
        if (raw.startsWith('*')) it = true;
        const w = raw.replace(/\*/g, '');
        const out = (
            <span className="w" key={i}>
                <span style={{ '--wi': i }}>{it ? <em>{w}</em> : w}&nbsp;</span>
            </span>
        );
        if (raw.endsWith('*')) it = false;
        return out;
    });
}

/* ==========================================================================
   CONTENT HELPERS
   ========================================================================== */
const shown = (x) => !!x && x.visible !== false;
const trim = (b) => ({
    ...b,
    ...(b.items && { items: b.items.filter(shown) }),
    ...(b.groups && { groups: b.groups.filter(shown) }),
});
const filled = (b) => !!(b.items?.length || b.groups?.length || b.file || b.text);
const ok = (b) => (b.type === 'logos' ? b.groups?.length > 0 : filled(b));

/* FACTS: a number lives once in data.facts. An item with `ref: 'id'` copies it; text with {id} prints it. */
const factText = (f) => `${f.n}${f.unit ? ` ${f.unit}` : ''}`;
const fill = (v, facts) => {
    if (typeof v === 'string') return v.replace(/\{([\w-]+)\}/g, (m, id) => (facts[id] ? factText(facts[id]) : m));
    if (Array.isArray(v)) return v.map((x) => fill(x, facts));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'sources' || k === 'facts' ? x : fill(x, facts)]));
    return v;
};
const withRefs = (b, facts) => {
    const fix = (x) => (x?.ref && facts[x.ref] ? { ...facts[x.ref], ...x } : x);
    return b.items ? { ...b, items: b.items.map(fix) } : b;
};

/* ==========================================================================
   FRESHNESS: every source has a check date and a review window
   ========================================================================== */
const DAY = 864e5;
const parseDay = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? new Date(`${iso}T00:00:00`) : null);
const fmtDay = (iso) => {
    const d = parseDay(iso);
    return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not yet checked';
};
function freshness(s, every) {
    const d = parseDay(s?.checked);
    const limit = s?.review ?? every;
    if (!d) return { key: 'never', age: null, left: null, limit };
    const age = Math.max(0, Math.floor((Date.now() - d) / DAY));
    const left = limit - age;
    return { key: left < 0 ? 'overdue' : left <= limit * 0.25 ? 'soon' : 'fresh', age, left, limit };
}
const ago = (n) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);

/* ==========================================================================
   SOURCES
   item.src > block.src > section.src.  Add `fact: true` to be warned when one is missing.
   ========================================================================== */
const list = (s) => (s == null ? [] : Array.isArray(s) ? s : [s]);
const first = (...levels) => levels.map(list).find((a) => a.length) || [];
const uniq = (a) => [...new Set(a)];
const EXEMPT = new Set(['cta']);
const units = (b) => (b.type === 'logos' ? b.groups : b.items) || [];
const hasOwn = (u) => !!u && typeof u === 'object' && !Array.isArray(u) && list(u.src).length > 0;
const isFact = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && x.fact === true;

/* A quotation is only shown when its source is confirmed and is not the project's own document. */
const quotable = (source) => !!source && source.kind !== 'project' && source.verified !== false;
const claimOf = (claim, known) => {
    const ids = list(claim?.src);
    return claim?.text && ids.length && ids.every((id) => quotable(known[id])) ? claim : null;
};
/* A country is shown in the hero and counted only when every source is confirmed. */
const trusted = (x, known) => list(x?.src).length > 0 && list(x.src).every((id) => quotable(known[id]));

function sourcesOf(b, sec) {
    const base = first(b.src, sec.src);
    const us = units(b);
    const own = us.filter(hasOwn).flatMap((u) => list(u.src));
    const missing = !EXEMPT.has(b.type) && !base.length && ((isFact(b) && !us.some(hasOwn)) || us.some((u) => isFact(u) && !hasOwn(u)));
    return { ids: uniq([...base, ...own]), missing };
}

const KIND = { project: 'Project document', statement: 'Statement' };
const Ctx = createContext({ all: {}, every: 90 });

function SourceLink({ id }) {
    const { all, every } = useContext(Ctx);
    const source = all[id];
    if (!source) return <span className="source-link source-link--missing">Source missing: {id || 'no id'}</span>;
    const external = !!source.url;
    const due = freshness(source, every).key === 'overdue';
    return (
        <a className="source-link" href={external ? source.url : `#src-${id}`} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {KIND[source.kind] && <b className="source-kind">{KIND[source.kind]}</b>}
            {source.verified === false && <b className="source-kind source-kind--warn">Unverified</b>}
            {due && <b className="source-kind source-kind--due">Recheck due</b>}
            <span>{source.publisher}{source.published ? `, ${source.published}` : ''}</span>
            <i aria-hidden="true">{external ? '↗' : '↓'}</i>
        </a>
    );
}

function Cite({ src }) {
    const ids = list(src);
    if (!ids.length) return null;
    return <span className="cite">{ids.map((id) => <SourceLink id={id} key={id} />)}</span>;
}

function Cites({ ids, missing }) {
    if (!ids.length && !missing) return null;
    return (
        <p className="cites">
            <span className="cites-label">Source</span>
            {ids.map((id) => <SourceLink id={id} key={id} />)}
            {missing && <span className="source-link source-link--missing">No source set</span>}
        </p>
    );
}

/* One pass over the data: the page's sources list, and every problem for the audit panel. */
function scan(data, sections, hero) {
    const known = data.sources || {};
    const facts = data.facts || {};
    const used = [];
    const problems = [];
    const use = (ids, where) => ids.forEach((id) => {
        used.push(id);
        if (!known[id]) problems.push(`${where}: unknown source id "${id}"`);
    });
    use(list(hero.src), 'hero');
    if (!list(hero.src).length) problems.push('hero: no src');
    Object.entries(facts).forEach(([id, f]) => {
        if (!list(f.src).length) problems.push(`facts/${id}: no src`);
        else use(list(f.src), `facts/${id}`);
    });
    (data.worldSandboxes?.items || []).filter(shown).forEach((x) => {
        const where = `worldSandboxes/${x.country}`;
        if (!list(x.src).length) { problems.push(`${where}: hidden from the hero, no src`); return; }
        if (!trusted(x, known)) { problems.push(`${where}: hidden from the hero, its source is missing, unverified or a project document`); return; }
        use(list(x.src), where);
    });
    sections.forEach((s) => {
        use(list(s.src), s.id);
        if (s.claim) {
            if (claimOf(s.claim, known)) use(list(s.claim.src), `${s.id}/claim`);
            else problems.push(`${s.id}/claim: quotation hidden, its source is missing, unverified or a project document`);
        }
        [...(s.aside || []), ...(s.blocks || [])].forEach((b) => {
            const { ids, missing } = sourcesOf(b, s);
            use(ids, `${s.id}/${b.type}`);
            if (missing) problems.push(`${s.id}/${b.type}: a part marked fact: true has no source`);
            if (!BLOCKS[b.type]) problems.push(`${s.id}: unknown block type "${b.type}"`);
            units(b).forEach((u) => { if (u?.ref && !facts[u.ref]) problems.push(`${s.id}/${b.type}: unknown fact "${u.ref}"`); });
        });
    });
    (data.ticker || []).forEach((t) => { if (typeof t === 'string' && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(t) && !facts[t]) problems.push(`ticker: "${t}" is not a fact id`); });
    return { used: uniq(used).filter((id) => known[id]), problems };
}

/* ---------- the auto-built list at the bottom, with the editor audit ---------- */
function SourcesSection({ ids, problems, audit }) {
    const { all, every } = useContext(Ctx);
    if (!ids.length) return null;
    const title = 'Sources and *who owns the data.*';
    const rows = ids.map((id) => ({ id, s: all[id], f: freshness(all[id], every) }));
    const due = rows.filter((r) => r.f.key === 'overdue' || r.f.key === 'never').length;
    const latest = rows.map((r) => r.s.checked).filter(Boolean).sort().pop();
    const byDue = [...rows].sort((a, b) => (a.f.left ?? -9999) - (b.f.left ?? -9999));
    return (
        <section id="sources" className="sec t-white is-split">
            <div className="sec-in">
                <header className="head rv">
                    <span className="eyebrow">Sources<i /></span>
                    <h2 aria-label={plain(title)}><Words text={title} /></h2>
                    <p className="lead">
                        Every outside fact on this page links to one of these. {latest ? `Most recent check: ${fmtDay(latest)}. ` : ''}
                        {due ? `${due} of ${rows.length} sources are due for a recheck.` : 'Every source is inside its review window.'} Entries marked “Project document” are the project’s own plans and claims, not independently checked.
                    </p>
                </header>
                <div className="main">
                    {audit && (
                        <div className="audit rv">
                            <h3>Editor audit <small>visible with ?audit and in development</small></h3>
                            {problems.length > 0 && <ul className="audit-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
                            <ol className="audit-list">
                                {byDue.map(({ id, s, f }) => (
                                    <li key={id} className={`is-${f.key}`}>
                                        <b>{f.key === 'never' ? 'Never checked' : f.left < 0 ? `Overdue by ${-f.left} days` : `Due in ${f.left} days`}</b>
                                        <span>{s.title}</span>
                                        <small>Checked {fmtDay(s.checked)}, every {f.limit} days</small>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    )}
                    <ol className="sources-list rv">
                        {rows.map(({ id, s, f }) => (
                            <li id={`src-${id}`} key={id}>
                                <h3>
                                    {KIND[s.kind] && <b className="source-kind">{KIND[s.kind]}</b>}
                                    {s.verified === false && <b className="source-kind source-kind--warn">Unverified</b>}
                                    {f.key === 'overdue' && <b className="source-kind source-kind--due">Recheck due</b>}
                                    {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}
                                </h3>
                                <p>Published by {s.publisher}{s.published ? `, ${s.published}` : ''}</p>
                                <p>{s.kind === 'statement' ? 'Statement belongs to' : 'Data belongs to'} {s.belongsTo}</p>
                                {s.speaker && <p>Said by {s.speaker}</p>}
                                {s.lang && <p>Written in {s.lang}</p>}
                                {s.quote && quotable(s) && <blockquote>{s.quote}</blockquote>}
                                <small>Checked: {fmtDay(s.checked)}{f.age != null ? ` (${ago(f.age)})` : ''}{s.note ? `. ${s.note}` : ''}</small>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}

/* ---------- small pieces ---------- */
function Pic({ file, alt, className = '', ratio, par = 0, eager = false }) {
    const [bad, setBad] = useState(false);
    const u = url(file);
    return (
        <figure className={`pic ${par ? 'par' : ''} ${className}`} style={ratio ? { aspectRatio: ratio } : undefined} data-par={par || undefined}>
            {u && !bad ? (
                isVideo(file)
                    ? <video src={u} muted loop playsInline autoPlay preload="metadata" aria-label={alt || undefined} onError={() => setBad(true)} />
                    : <img src={u} alt={alt || ''} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setBad(true)} />
            ) : (
                <div className="pic-ph">
                    <b aria-hidden="true">+</b><span>Add image</span><code>{file || 'no file set'}</code>{alt && <small>{alt}</small>}
                </div>
            )}
        </figure>
    );
}

function Count({ to }) {
    const ref = useRef(null);
    const [v, setV] = useState(0);
    const dec = (String(to).split('.')[1] || '').length;
    useEffect(() => {
        let raf = 0;
        const io = new IntersectionObserver(([e]) => {
            cancelAnimationFrame(raf);
            if (!e.isIntersecting) { setV(0); return; }
            if (reduced()) return setV(to);
            const t0 = performance.now();
            const step = (t) => { const p = Math.min(1, (t - t0) / 1600); setV(to * (1 - (1 - p) ** 4)); if (p < 1) raf = requestAnimationFrame(step); };
            raf = requestAnimationFrame(step);
        }, { threshold: 0.6 });
        if (ref.current) io.observe(ref.current);
        return () => { io.disconnect(); cancelAnimationFrame(raf); };
    }, [to]);
    return <span ref={ref}>{v.toFixed(dec)}</span>;
}

/* the first confirmed quotation among an item's sources, with who published or said it */
const quoteOf = (ids, known) => {
    const s = list(ids).map((id) => known[id]).find((x) => x && x.quote && quotable(x));
    return s ? { text: s.quote, by: s.speaker || s.publisher } : null;
};

/* ---------- hero: the world count, as ranked bars ----------
   Bars grow once. Each row opens to show what is counted, its source, the day it was checked and a confirmed quotation.
   Only trusted figures are shown and counted, so the total can never include an unconfirmed number. */
function HeroWorld({ world }) {
    const { all } = useContext(Ctx);
    const rows = useMemo(() => {
        const r = (world?.items || []).filter(shown).filter((x) => x.count > 0 && trusted(x, all));
        return world?.sort === false ? r : [...r].sort((a, b) => b.count - a.count);
    }, [world, all]);
    if (!rows.length) return null;
    const total = rows.reduce((sum, x) => sum + x.count, 0);
    const max = Math.max(...rows.map((x) => x.count));
    return (
        <div className="hw hr" style={{ '--d': '1.1s' }}>
            <div className="hw-total">
                <strong><Count to={total} /></strong>
                <span>{world.title}</span>
            </div>
            <div className="hw-body">
                <ul className="hw-list">
                    {rows.map((x, i) => {
                        const checked = all[list(x.src)[0]]?.checked;
                        const q = quoteOf(x.src, all);
                        return (
                            <li className={`hw-row ${x.highlight ? 'is-me' : ''}`} key={key(x.country, i)} style={{ '--i': i, '--w': Math.max(0.03, x.count / max) }}>
                                <span className="hw-name">{x.country}</span>
                                <span className="hw-track" aria-hidden="true"><i /></span>
                                <b className="hw-num">{x.count}</b>
                                <details className="hw-more">
                                    <summary>What is counted and the source</summary>
                                    <p>{x.what}{x.asOf ? ` (${x.asOf})` : ''}</p>
                                    {q && <blockquote><p>“{q.text}”</p><small>{q.by}</small></blockquote>}
                                    <Cite src={x.src} />
                                    {checked && <small>Checked {fmtDay(checked)}</small>}
                                </details>
                            </li>
                        );
                    })}
                </ul>
                {world.note && <p className="hw-note">{world.note}</p>}
            </div>
        </div>
    );
}

/* ---------- hero: a photograph, one sentence, two buttons, a caption, the world count ---------- */
function Hero({ h, onStart, firstId }) {
    const media = url(h.file);
    return (
        <section id="intro" className="hero t-dark" aria-label="Introduction">
            <div className="hero-media" aria-hidden="true">
                {media && (isVideo(h.file)
                    ? <video src={media} muted loop playsInline autoPlay preload="auto" />
                    : <img src={media} alt="" loading="eager" decoding="async" />)}
            </div>
            <div className="hero-in">
                <h1 aria-label={plain(h.title)}><Words text={h.title} /></h1>
                <div className="hero-row">
                    <div className="hero-copy hr" style={{ '--d': '.7s' }}>
                        <p className="hero-lead">{h.lead}</p>
                        <div className="hero-cta">
                            <a className="btn" href={`#${firstId}`} onClick={(e) => { e.preventDefault(); onStart(); }}><span>{h.cta.label}</span><i aria-hidden="true">↓</i></a>
                            <a className="btn btn--ghost" href={h.apply.href}><span>{h.apply.label}</span></a>
                        </div>
                    </div>
                    {h.caption && (
                        <div className="hero-cap hr" style={{ '--d': '1s' }}>
                            <p><b>{h.caption.place}</b>{h.caption.note}</p>
                            <Cite src={h.src} />
                        </div>
                    )}
                </div>
                <HeroWorld world={h.world} />
            </div>
        </section>
    );
}

/* ==========================================================================
   SUB-MENU: same as the Opportunities page. A sticky bar under the hero, an
   underline on the active section, a progress line, and it scrolls sideways
   on small screens so the active link is always in view.
   ========================================================================== */
function SubNav({ items, active, go }) {
    const box = useRef(null);
    useEffect(() => {
        const el = box.current;
        const a = el?.querySelector('a.is-active');
        if (el && a) el.scrollTo({ left: a.offsetLeft - el.clientWidth / 2 + a.clientWidth / 2, behavior: reduced() ? 'auto' : 'smooth' });
    }, [active]);
    return (
        <nav className="ab-subnav" aria-label="About sections">
            <div className="ab-wrap ab-subnav-scroll" ref={box}>
                <ul>
                    {items.map((s) => (
                        <li key={s.id}>
                            <a href={`#${s.id}`} className={active === s.id ? 'is-active' : ''} aria-current={active === s.id ? 'true' : undefined} onClick={(e) => { e.preventDefault(); go(s.id); }}>{s.nav}</a>
                        </li>
                    ))}
                </ul>
            </div>
            <div className="ab-progress" aria-hidden="true"><span /></div>
        </nav>
    );
}

/* the yellow strip: facts and short lines, scrolling slowly */
function Ticker({ items, facts }) {
    const rows = (items || []).map((t) => (facts[t] ? { fact: facts[t] } : { text: t })).filter((r) => r.fact || r.text);
    if (!rows.length) return null;
    return (
        <div className="ab-ticker" aria-hidden="true">
            <div className="ab-ticker-track">
                {[0, 1].map((k) => (
                    <ul key={k}>{rows.map((r, i) => (
                        <li key={`${i}-${k}`}>{r.fact ? <><b>{factText(r.fact)}</b>{r.fact.label}</> : r.text}</li>
                    ))}</ul>
                ))}
            </div>
        </div>
    );
}

/* ---------- blocks ---------- */
function Tabs({ b }) {
    const [i, setI] = useState(0);
    const rail = useRef(null);
    const t = b.items[i] || b.items[0];
    let last = '';
    /* one yellow bar slides to the active tab; it re-measures on resize, font load and content change */
    useLayoutEffect(() => {
        const el = rail.current;
        if (!el) return;
        const place = () => {
            const btn = el.querySelectorAll('button')[i];
            if (!btn) return;
            el.style.setProperty('--ty', `${btn.offsetTop}px`);
            el.style.setProperty('--th', `${btn.offsetHeight}px`);
        };
        place();
        const ro = new ResizeObserver(place);
        ro.observe(el);
        el.querySelectorAll('button').forEach((x) => ro.observe(x));
        document.fonts?.ready.then(place);
        return () => ro.disconnect();
    }, [i]);
    const onKey = (e) => {
        if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        const n = (i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + b.items.length) % b.items.length;
        setI(n);
        rail.current.querySelectorAll('button')[n]?.focus();
    };
    return (
        <div className="tabs">
            <div className="tabs-rail" role="tablist" ref={rail} onKeyDown={onKey}>
                <i className="tabs-ind" aria-hidden="true" />
                {b.items.map((x, k) => {
                    const g = x.group && x.group !== last ? (last = x.group) : null;
                    return (
                        <Fragment key={key(x.tab, k)}>
                            {g && <span className="tabs-g">{g}</span>}
                            <button role="tab" aria-selected={i === k} tabIndex={i === k ? 0 : -1} className={i === k ? 'is-on' : ''} onClick={() => setI(k)}>
                                <span>{x.tab}{x.meta && <small>{x.meta}</small>}</span>
                            </button>
                        </Fragment>
                    );
                })}
            </div>
            <div className="tabs-panel" key={i} aria-live="polite">
                {'file' in t && <Pic file={t.file} alt={t.title || t.tab} par={0.2} className={t.groups ? 'photo photo--band' : 'photo'} />}
                {t.title && <h3>{t.title}</h3>}
                {t.text && <p>{t.text}</p>}
                {t.groups && (
                    <div className="grps">
                        {t.groups.map((g, gi) => (
                            <div key={key(g.title, gi)} style={{ animationDelay: `${0.2 + gi * 0.07}s` }}><h4>{g.title}</h4><ul>{g.items.map((x, xi) => <li key={key(x, xi)}>{x}</li>)}</ul></div>
                        ))}
                    </div>
                )}
                {t.outcomes && (
                    <div className="outs"><h4>Expected outcomes</h4><ul>{t.outcomes.map((x, xi) => <li key={key(x, xi)}>{x}</li>)}</ul></div>
                )}
                <Cite src={t.src} />
            </div>
        </div>
    );
}

/* draggable horizontal card row with progress line */
function HScroll({ b }) {
    const tr = useRef(null);
    const drag = useRef(null);
    const sync = () => {
        const el = tr.current;
        if (!el) return;
        const max = el.scrollWidth - el.clientWidth;
        el.parentElement.style.setProperty('--hp', max > 0 ? (0.18 + 0.82 * (el.scrollLeft / max)).toFixed(3) : 1);
    };
    useEffect(() => { sync(); window.addEventListener('resize', sync); return () => window.removeEventListener('resize', sync); }, []);
    const down = (e) => {
        if (e.pointerType !== 'mouse') return;
        drag.current = { x: e.clientX, s: tr.current.scrollLeft };
        tr.current.classList.add('is-drag');
        tr.current.setPointerCapture(e.pointerId);
    };
    const move = (e) => { if (drag.current) tr.current.scrollLeft = drag.current.s - (e.clientX - drag.current.x); };
    const up = () => { drag.current = null; tr.current?.classList.remove('is-drag'); };
    const by = (d) => tr.current.scrollBy({ left: d * tr.current.clientWidth * 0.5, behavior: 'smooth' });
    return (
        <div className="hs">
            <div className="hs-track" ref={tr} onScroll={sync} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                {b.items.map((x, i) => (
                    <article className="hs-card" key={key(x.title, i)} style={st(i)}>
                        <Pic file={x.file} alt={x.title} ratio="3 / 4" />
                        <h4>{x.title}</h4>
                        {x.tag && <em>{x.tag}</em>}
                        <p>{x.text}</p>
                        <Cite src={x.src} />
                    </article>
                ))}
            </div>
            <div className="hs-ctl">
                <span className="hs-bar"><b /></span>
                <button onClick={() => by(-1)} aria-label="Previous">←</button>
                <button onClick={() => by(1)} aria-label="Next">→</button>
            </div>
        </div>
    );
}

const StatBody = ({ s }) => (
    <>
        <span>{s.label}</span>
        <strong><Count to={s.n} />{s.unit && <small>{s.unit}</small>}</strong>
        {s.asOf && <p className="asof">As of {s.asOf}</p>}
        <Cite src={s.src} />
    </>
);

/* ---------- BLOCK REGISTRY ----------
   One entry per block type. To add a new type: write a component that takes { b } and add it here.
   The data file then accepts  { type: 'your-name', ... }  and the audit warns about unknown types. */
const BLOCKS = {
    stats: ({ b }) => (
        <div className="stats">
            {b.items.map((s, i) => <div className="stat-card" key={key(s.label, i)} style={st(i)}><StatBody s={s} /></div>)}
        </div>
    ),
    collage: ({ b }) => (
        <div className="collage">
            {b.items.map((x, i) => (
                <div key={key(x.label || x.file, i)} className={x.kind === 'stat' ? 'stat-card' : 'collage-img'} style={{ ...st(i), '--span': x.span || 3, '--off': x.off || '0px' }}>
                    {x.kind === 'stat' ? <StatBody s={x} /> : <Pic file={x.file} alt={x.alt} ratio={x.ratio || '4 / 3'} par={i % 2 ? 0.3 : 0.15} />}
                </div>
            ))}
        </div>
    ),
    marquee: ({ b }) => (
        <div className={`marquee ${b.reverse ? 'rev' : ''}`} style={{ '--dur': `${b.speed || 46}s` }}>
            <div className="mq-row">
                {[0, 1].map((k) => (
                    <div className="mq-set" key={k} aria-hidden={k ? 'true' : undefined}>
                        {b.items.map((g, i) => <Pic key={key(g.file, i)} file={g.file} alt={g.alt} ratio={b.ratio || '4 / 3'} />)}
                    </div>
                ))}
            </div>
        </div>
    ),
    full: ({ b }) => (
        <div className="full">
            <Pic file={b.file} alt={b.alt} par={0.5} />
            {b.caption && <p className="full-cap"><b>{b.kicker || 'Perlis'}</b>{b.caption}</p>}
        </div>
    ),
    hscroll: HScroll,
    image: ({ b }) => <Pic file={b.file} alt={b.alt} className={b.className || 'photo'} par={0.2} />,
    gallery: ({ b }) => <div className="gallery">{b.items.map((g, i) => <div key={key(g.file, i)} style={st(i)}><Pic file={g.file} alt={g.alt} className="photo photo--sm" par={i % 2 ? 0.3 : 0.12} /></div>)}</div>,
    defs: ({ b }) => (
        <div className="defs">
            {b.title && <h3>{b.title}</h3>}
            {b.items.map((x, i) => <div key={key(x.label + x.text, i)} style={st(i)}>{x.label && <dt>{x.label}</dt>}<dd>{x.text}</dd><Cite src={x.src} /></div>)}
        </div>
    ),
    pairs: ({ b }) => (
        <div className="pairs">
            <div className="pairs-h"><span>{b.head[0]}</span><span aria-hidden="true" /><span>{b.head[1]}</span></div>
            {b.items.map((x, i) => (
                <div className="pair" key={key(x.gap, i)} style={st(i)}>
                    <div><h4>{x.gap}</h4><p>{x.gapText}</p></div>
                    <i aria-hidden="true" />
                    <div><h4>{x.answer}</h4><p>{x.answerText}</p><Cite src={x.src} /></div>
                </div>
            ))}
        </div>
    ),
    tabs: Tabs,
    grid: ({ b }) => (
        <div className="grid" style={{ '--cols': b.cols || 3 }}>
            {b.items.map((x, i) => (
                <article key={key(x.title, i)} style={st(i)}>
                    {x.file && <Pic file={x.file} alt={x.title} className="photo photo--sm" />}
                    <h4>{x.title}</h4>
                    {x.tag && <em>{x.tag}</em>}
                    <p>{x.text}</p>
                    <Cite src={x.src} />
                </article>
            ))}
        </div>
    ),
    tags: ({ b }) => (
        <div className="tags">
            {b.title && <h3>{b.title}</h3>}
            <ul>{b.items.map((x, i) => <li key={key(x, i)} style={st(i)}>{x}</li>)}</ul>
        </div>
    ),
    people: ({ b }) => (
        <div className="people" style={b.ratio ? { '--ratio': b.ratio } : undefined}>
            {b.title && <h3>{b.title}</h3>}
            <div>{b.items.map((p, i) => (
                <div className="person" key={key(p.name, i)} style={st(i)}>
                    <Pic file={p.file} alt={p.name} className="avatar" />
                    <div><h4>{p.name}</h4>{p.role && <p>{p.role}</p>}<Cite src={p.src} /></div>
                </div>
            ))}</div>
        </div>
    ),
    logos: ({ b }) => (
        <div className="logos">
            {b.groups.map((g, gi) => (
                <div key={key(g.title, gi)} style={st(gi)}>
                    <h3>{g.title}</h3>
                    <ul>{g.items.map((n, i) => {
                        const u = logoUrl(n);
                        return <li key={key(n, i)}>{u ? <img src={u} alt={n} loading="lazy" /> : <span>{n}</span>}</li>;
                    })}</ul>
                    <Cite src={g.src} />
                </div>
            ))}
        </div>
    ),
    timeline: ({ b }) => (
        <ol className="timeline">
            {b.items.map((x, i) => (
                <li className={`timeline-item is-${x.status || 'done'}`} key={key(x.title, i)} style={st(i)}>
                    <time className="timeline-date">{x.date}</time>
                    <div className="timeline-body">
                        <h4 className="timeline-title">{x.title}</h4>
                        <p className="timeline-text">{x.text}</p>
                        {x.file && <Pic file={x.file} alt={x.title} className="photo photo--sm" />}
                        <p className="timeline-source"><span>Source</span>{x.src ? <Cite src={x.src} /> : <span className="source-link source-link--missing">No source set</span>}</p>
                    </div>
                </li>
            ))}
        </ol>
    ),
    cta: ({ b }) => (
        <div className="cta">
            <p>{b.text}</p>
            <a className="btn" href={b.href}><span>{b.label}</span><i aria-hidden="true">↗</i></a>
            {b.word && <div className="cta-word" aria-hidden="true">{[...b.word].map((c, i) => <span key={i}><b style={{ '--wi': i }}>{c}</b></span>)}</div>}
        </div>
    ),
};

function Block({ b }) {
    const C = BLOCKS[b.type];
    return C ? <C b={b} /> : null;
}

function Section({ s }) {
    const label = s.eyebrow || '';
    const secIds = list(s.src);
    const { all } = useContext(Ctx);
    const claim = claimOf(s.claim, all);
    const claimLang = all[list(claim?.src)[0]]?.lang === 'Malay' ? 'ms' : undefined;
    /* the section's own source is printed once under its heading, so blocks only list what differs */
    const wrap = (b, i) => {
        const { ids, missing } = sourcesOf(b, s);
        return (
            <div className={`rv blk blk--${b.type}`} key={i}>
                <Block b={b} />
                {b.type !== 'timeline' && <Cites ids={ids.filter((id) => !secIds.includes(id))} missing={missing} />}
            </div>
        );
    };
    return (
        <section id={s.id} className={`sec t-${tone(s.tone)} ${s.align === 'center' ? 'is-center' : 'is-split'}`}>
            <div className="sec-in">
                <header className="head rv">
                    {label && <span className="eyebrow">{label}<i /></span>}
                    <h2 aria-label={plain(s.title)}><Words text={s.title} /></h2>
                    {s.lead && <p className="lead">{s.lead}</p>}
                    {claim && (
                        <blockquote className="head-claim">
                            <p lang={claimLang}>“{claim.text}”</p>
                            {claim.translation && <small>Translation: {claim.translation}</small>}
                            <Cite src={claim.src} />
                        </blockquote>
                    )}
                    {s.note && <p className="sec-note">{s.note}</p>}
                    {secIds.length > 0 && <p className="head-cite"><span className="cites-label">Source</span><Cite src={s.src} /></p>}
                </header>
                {s.aside.length > 0 && <div className="aside">{s.aside.map((b, i) => wrap(b, i))}</div>}
                <div className="main">{s.blocks.map((b, i) => wrap(b, i))}</div>
            </div>
        </section>
    );
}

/* Optional: pass `content` from Laravel (Inertia prop) to override the file data. */
export default function About({ content }) {
    const raw = content || defaults;
    const data = useMemo(() => fill(raw, raw.facts || {}), [raw]);
    const facts = data.facts || {};
    const every = data.settings?.reviewEveryDays ?? 90;

    const hero = useMemo(() => ({
        ...HERO,
        ...(data.hero || {}),
        world: data.worldSandboxes,
        cta: { ...HERO.cta, ...(data.hero?.cta || {}) },
        apply: { ...HERO.apply, ...(data.hero?.apply || {}) },
    }), [data]);

    /* hidden sections, blocks and items are dropped here, once; fact references are resolved */
    const sections = useMemo(() => (data.sections || []).filter(shown).map((s) => ({
        ...s,
        aside: (s.aside || []).filter(shown).map((b) => withRefs(trim(b), facts)).filter(ok),
        blocks: (s.blocks || []).filter(shown).map((b) => withRefs(trim(b), facts)).filter((b) => ok(b) || b.type === 'cta'),
    })).filter((s) => s.blocks.length), [data, facts]);

    const { used, problems } = useMemo(() => scan(data, sections, hero), [data, sections, hero]);

    /* the audit list is shown in development, and for editors who add ?audit to the address */
    const [audit, setAudit] = useState(false);
    useEffect(() => { setAudit(!!import.meta.env?.DEV || new URLSearchParams(window.location.search).has('audit')); }, []);
    useEffect(() => {
        if (import.meta.env?.DEV && problems.length) console.warn(`About page: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`);
    }, [problems]);

    /* the menu: every visible section with a `nav` name, then the sources list */
    const navList = useMemo(() => [
        ...sections.filter((s) => s.nav),
        ...(used.length ? [{ id: 'sources', nav: 'Sources' }] : []),
    ], [sections, used]);
    const navKey = navList.map((s) => s.id).join(',');
    const [active, setActive] = useState(navList[0]?.id || '');
    const [ready, setReady] = useState(false);
    const root = useRef(null);

    const go = useCallback((id) => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }, []);

    /* the hero sequence starts as soon as the page has painted */
    useEffect(() => {
        const r = requestAnimationFrame(() => setReady(true));
        return () => cancelAnimationFrame(r);
    }, []);

    /* scroll: progress line and the active menu item (the last section above 35% of the screen) */
    useEffect(() => {
        const el = root.current;
        let raf = 0;
        const update = () => {
            raf = 0;
            const y = window.scrollY;
            const h = el.scrollHeight - window.innerHeight;
            el.style.setProperty('--prog', h > 0 ? Math.min(1, Math.max(0, y / h)).toFixed(4) : 0);
            const line = window.innerHeight * 0.35;
            let cur = navList[0]?.id || '';
            navList.forEach((s) => {
                const n = document.getElementById(s.id);
                if (n && n.getBoundingClientRect().top <= line) cur = s.id;
            });
            setActive(cur);
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [navKey]);

    /* videos only play while visible; a soft light follows the pointer on cards */
    useEffect(() => {
        const el = root.current;
        const vio = new IntersectionObserver((l) => l.forEach((e) => (e.isIntersecting ? e.target.play?.().catch(() => {}) : e.target.pause())), { threshold: 0.1 });
        el.querySelectorAll('video').forEach((v) => vio.observe(v));
        const spot = (e) => {
            const c = e.target.closest?.('.stat-card, .grid article, .grps > div, .person');
            if (!c) return;
            const r = c.getBoundingClientRect();
            c.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
            c.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
        };
        el.addEventListener('pointermove', spot);
        return () => { vio.disconnect(); el.removeEventListener('pointermove', spot); };
    }, [navKey]);

    /* reveal-on-scroll: every .rv gets .in the first time it is on screen */
    useEffect(() => {
        if (!ready) return;
        const items = [...root.current.querySelectorAll('.rv')];
        const io = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
        items.forEach((x) => io.observe(x));
        return () => io.disconnect();
    }, [ready, navKey, audit]);

    const ctx = useMemo(() => ({ all: data.sources || {}, every }), [data, every]);

    return (
        <Ctx.Provider value={ctx}>
            <div className={`ab ${ready ? 'is-ready' : ''}`} ref={root}>
                <main>
                    <Hero h={hero} firstId={sections[0]?.id} onStart={() => sections[0] && go(sections[0].id)} />
                    <SubNav items={navList} active={active} go={go} />
                    <Ticker items={data.ticker} facts={facts} />
                    {sections.map((s) => <Section s={s} key={s.id} />)}
                    <SourcesSection ids={used} problems={problems} audit={audit} />
                </main>
            </div>
        </Ctx.Provider>
    );
}
