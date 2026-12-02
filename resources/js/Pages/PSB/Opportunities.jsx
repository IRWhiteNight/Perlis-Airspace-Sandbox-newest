import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
/* standalone stylesheet: does not need innovation.css any more */
import '../../../css/PSB-css/psb-opportunities.css';

import { defaultContent } from '../../data/PSB-data/Opportunitiesdata';

/* ---- images (same files the Innovation page uses) ---- */
import renderExterior from '../../images/innovation/render-exterior.jpg';
import renderHangar from '../../images/innovation/render-hangar.jpg';
import siteAerial from '../../images/innovation/site-aerial.jpg';
import corridorDam from '../../images/innovation/corridor-dam.jpg';
import corridorLangkawi from '../../images/innovation/corridor-langkawi.jpg';

const images = {
    'render-exterior': renderExterior,
    'render-hangar': renderHangar,
    'site-aerial': siteAerial,
    'corridor-dam': corridorDam,
    'corridor-langkawi': corridorLangkawi,
};

/* Small extra styles: hero video, hero shade, extra content blocks, closed pill,
   and the editor highlight used by the admin live preview. */
const EXTRA_CSS = `
.ox-hero-media video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ox-hero-shade{position:absolute;inset:0;background:#06101a;pointer-events:none}
.ox-blocks{display:grid;gap:18px;margin:28px 0;max-width:820px}
.ox-blocks h3{margin:0;font-size:1.35em}
.ox-blocks p{margin:0;line-height:1.7}
.ox-blocks ul,.ox-blocks ol{margin:0;padding-left:1.3em;display:grid;gap:6px}
.ox-blocks img,.ox-blocks video,.ox-blocks iframe{width:100%;display:block;border-radius:14px}
.ox-blocks iframe{aspect-ratio:16/9;border:0}
.ox-blocks figure{margin:0}
.ox-blocks figcaption{margin-top:6px;font-size:.85em;opacity:.7}
.ox-blocks blockquote{margin:0;padding:6px 0 6px 18px;border-left:4px solid #facc15;font-size:1.15em;font-weight:600}
.ox-blocks blockquote cite{display:block;margin-top:8px;font-size:.8em;font-style:normal;opacity:.7}
.ox-blocks .ox-bk-callout{padding:16px 18px;border-radius:14px;background:rgba(250,204,21,.14);border:1px solid rgba(250,204,21,.55)}
.ox-blocks .ox-bk-callout strong{display:block;margin-bottom:4px}
.ox-blocks hr{width:100%;border:0;border-top:1px solid currentColor;opacity:.2}
.ox-st-closed{opacity:.7}
.ox-preview [data-edit]{cursor:pointer}
.ox-preview [data-edit]:hover{outline:2px dashed rgba(250,204,21,.9);outline-offset:4px}
.ox-preview .psb-focus{outline:3px solid #facc15!important;outline-offset:6px;border-radius:6px;animation:psbPulse 1.4s ease-in-out 3}
@keyframes psbPulse{0%,100%{box-shadow:0 0 0 0 rgba(250,204,21,.55)}50%{box-shadow:0 0 0 16px rgba(250,204,21,0)}}
`;

/* ==========================================================================
   Small helpers
========================================================================== */

const D = (i) => ({ '--d': i * 90 });
const DS = (i) => ({ '--d': i * 55 });
const pad = (n) => String(n + 1).padStart(2, '0');
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* true when this page is shown inside the admin live preview */
const inPreview = () => typeof window !== 'undefined'
    && window.parent !== window
    && new URLSearchParams(window.location.search).has('psb-preview');

/* adds .in to every .ox-rv once it scrolls into view (always, in the admin preview) */
function useReveal(rootRef, force, tick) {
    useEffect(() => {
        const nodes = rootRef.current.querySelectorAll('.ox-rv');
        if (force || reduced() || !('IntersectionObserver' in window)) {
            nodes.forEach((n) => n.classList.add('in'));
            return undefined;
        }
        const io = new IntersectionObserver((entries) => {
            entries.forEach((e) => {
                if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
        nodes.forEach((n) => io.observe(n));
        return () => io.disconnect();
    }, [rootRef, force, tick]);
}

/* number that counts up the first time it is seen */
function Counter({ value, prefix = '', suffix = '', decimals = 0, delay = 0 }) {
    const ref = useRef(null);
    const [v, setV] = useState(reduced() || inPreview() ? value : 0);
    useEffect(() => {
        if (reduced() || inPreview()) { setV(value); return undefined; }
        const el = ref.current;
        let raf = 0; let timer = 0;
        const run = () => {
            const t0 = performance.now();
            const dur = 1600;
            const tick = (t) => {
                const p = Math.min(1, (t - t0) / dur);
                setV(value * (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)));
                if (p < 1) raf = requestAnimationFrame(tick); else setV(value);
            };
            raf = requestAnimationFrame(tick);
        };
        const io = new IntersectionObserver(([e]) => {
            if (e.isIntersecting) { io.disconnect(); timer = setTimeout(run, delay); }
        }, { threshold: 0.4 });
        io.observe(el);
        return () => { io.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); };
    }, [value, delay]);
    return <span ref={ref}>{prefix && <small>{prefix}</small>}{Number(v).toFixed(decimals)}{suffix && <small>{suffix}</small>}</span>;
}

function Head({ n, label, title, lede, k }) {
    return (
        <header className="ox-head">
            <p className="ox-kicker ox-rv" data-edit={`sections.${n}.label`}><span>{pad(n)}</span>{label}</p>
            <h2 className="ox-h ox-rv" style={D(1)} data-edit={`${k}.heading`}>{title}</h2>
            {lede && <p className="ox-lede ox-rv" style={D(2)} data-edit={`${k}.lede`}>{lede}</p>}
        </header>
    );
}

const Arrow = () => (
    <svg className="ox-arrow" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

/* circular progress for the "prepare before you apply" checklist */
function Ring({ value, total }) {
    const r = 26;
    const c = 2 * Math.PI * r;
    return (
        <svg className="ox-ring" viewBox="0 0 64 64" role="img" aria-label={`${value} of ${total} ready`}>
            <circle className="ox-ring-bg" cx="32" cy="32" r={r} />
            <circle className="ox-ring-fg" cx="32" cy="32" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - (total ? value / total : 0))} transform="rotate(-90 32 32)" />
            <text x="32" y="37" textAnchor="middle">{value}/{total}</text>
        </svg>
    );
}

/* extra content blocks added by the admin (text, picture, video, quote, list, button...) */
function Blocks({ list, k }) {
    const items = (list || []).filter((b) => b.enabled !== false);
    if (!items.length) return null;
    return (
        <div className="ox-blocks ox-rv" data-edit={`${k}.blocks`}>
            {items.map((b, i) => {
                const idx = (list || []).indexOf(b);
                const at = `${k}.blocks.${idx}`;
                switch (b.type) {
                    case 'heading': return <h3 key={i} data-edit={at}>{b.text}</h3>;
                    case 'paragraph': return <p key={i} data-edit={at}>{b.text}</p>;
                    case 'quote': return <blockquote key={i} data-edit={at}>{b.text}{b.caption && <cite>{b.caption}</cite>}</blockquote>;
                    case 'list': {
                        const L = b.ordered ? 'ol' : 'ul';
                        return <L key={i} data-edit={at}>{(b.items || []).map((x, j) => <li key={j}>{x}</li>)}</L>;
                    }
                    case 'image': return b.mediaUrl
                        ? <figure key={i} data-edit={at}><img src={b.mediaUrl} alt={b.alt || ''} loading="lazy" />{b.caption && <figcaption>{b.caption}</figcaption>}</figure>
                        : null;
                    case 'video': {
                        const src = b.videoUrl;
                        if (!src) return null;
                        const file = /\.(mp4|webm|ogg)(\?|$)/i.test(src) || src.startsWith('blob:') || src.startsWith('/');
                        return (
                            <figure key={i} data-edit={at}>
                                {file ? <video src={src} controls playsInline /> : <iframe src={src} title={b.caption || 'Video'} loading="lazy" allowFullScreen />}
                                {b.caption && <figcaption>{b.caption}</figcaption>}
                            </figure>
                        );
                    }
                    case 'button': return <p key={i} data-edit={at}><a className="ox-btn ox-btn--sm" href={b.url || '#'}>{b.label || 'Learn more'}<Arrow /></a></p>;
                    case 'callout': return <aside key={i} className="ox-bk-callout" data-edit={at}>{b.title && <strong>{b.title}</strong>}<span>{b.text}</span></aside>;
                    case 'divider': return <hr key={i} data-edit={at} />;
                    default: return null;
                }
            })}
        </div>
    );
}

/* roving arrow-key navigation for tab lists */
const arrowNav = (e, cur, len, set) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = (cur + (e.key === 'ArrowRight' ? 1 : -1) + len) % len;
    set(n);
    const btns = e.currentTarget.querySelectorAll('[role="tab"]');
    if (btns[n]) btns[n].focus();
};

/* ==========================================================================
   PAGE
   content (optional) = published content sent by the controller.
   Without it the page uses defaultContent from Opportunitiesdata.js.
========================================================================== */

export default function Opportunities({ content }) {
    const rootRef = useRef(null);
    const preview = useMemo(inPreview, []);
    const [draft, setDraft] = useState(null);

    /* merge so a missing key never breaks the page */
    const c = useMemo(() => {
        const src = draft || content || {};
        return { ...defaultContent, ...src, ui: { ...defaultContent.ui, ...(src.ui || {}) }, links: { ...defaultContent.links, ...(src.links || {}) } };
    }, [draft, content]);

    const { links, ui, sections, hero, heroStats, ticker, ways, areas, programmes, how, benefits, closing, seo } = c;
    const on = (o) => o && o.visible !== false;
    const navSections = sections.filter((s) => on(c[s.id]));
    const navKey = navSections.map((s) => s.id).join(',');

    const [activeSection, setActiveSection] = useState(sections[0].id);
    const [areaIdx, setAreaIdx] = useState(0);
    const [areaFilter, setAreaFilter] = useState('all');
    const [openOnly, setOpenOnly] = useState(false);
    const [step, setStep] = useState(0);
    const [ready, setReady] = useState(() => new Set());
    const [showFab, setShowFab] = useState(false);

    useReveal(rootRef, preview, preview ? c : null);

    useEffect(() => { if (!preview && seo?.title) document.title = seo.title; }, [preview, seo?.title]);

    /* ---------- admin live preview: receive content, scroll to and highlight what is being edited ---------- */
    useEffect(() => {
        if (!preview) return undefined;
        const focusKey = (key) => {
            let m;
            if ((m = key.match(/^areas\.items\.(\d+)/))) setAreaIdx(Number(m[1]));
            if ((m = key.match(/^how\.steps\.(\d+)/))) setStep(Number(m[1]));
            if (/^programmes\.(items|phases)/.test(key)) { setAreaFilter('all'); setOpenOnly(false); }
            setTimeout(() => {
                const root = rootRef.current;
                if (!root) return;
                let k = key; let el = null;
                while (k) {
                    el = root.querySelector(`[data-edit="${k}"]`);
                    if (el) break;
                    k = k.includes('.') ? k.slice(0, k.lastIndexOf('.')) : '';
                }
                if (!el) return;
                root.querySelectorAll('.psb-focus').forEach((n) => n.classList.remove('psb-focus'));
                el.classList.add('psb-focus');
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 120);
        };
        const onMsg = (e) => {
            if (e.origin !== window.location.origin) return;
            const m = e.data || {};
            if (m.type === 'psb-content') setDraft(m.content);
            if (m.type === 'psb-focus') focusKey(m.key);
        };
        window.addEventListener('message', onMsg);
        window.parent.postMessage({ type: 'psb-ready' }, window.location.origin);
        return () => window.removeEventListener('message', onMsg);
    }, [preview]);

    /* in the preview a click on any text tells the admin which box to open */
    const onClickCapture = useCallback((e) => {
        if (!preview) return;
        if (e.target.closest && e.target.closest('a')) e.preventDefault();
        const el = e.target.closest && e.target.closest('[data-edit]');
        if (el) window.parent.postMessage({ type: 'psb-click', key: el.getAttribute('data-edit') }, window.location.origin);
    }, [preview]);

    /* scroll: progress bar, hero parallax, active menu item, floating button */
    useEffect(() => {
        const root = rootRef.current;
        const heroEl = root.querySelector('.ox-hero');
        let raf = 0;
        const update = () => {
            raf = 0;
            const y = window.scrollY;
            const h = root.scrollHeight - window.innerHeight;
            if (y < 1100 && heroEl) heroEl.style.setProperty('--sy', `${y}`);
            root.style.setProperty('--progress', h > 0 ? Math.min(1, Math.max(0, y / h)).toFixed(4) : 0);
            setShowFab(!preview && y > 720 && y < h - 700);
            const line = window.innerHeight * 0.35;
            let cur = navSections[0] ? navSections[0].id : '';
            navSections.forEach((s) => {
                const el = document.getElementById(s.id);
                if (el && el.getBoundingClientRect().top <= line) cur = s.id;
            });
            setActiveSection(cur);
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [navKey, preview]);

    /* keep the active menu item visible on small screens */
    useEffect(() => {
        const a = rootRef.current.querySelector('.ox-subnav a.is-active');
        const box = rootRef.current.querySelector('.ox-subnav-scroll');
        if (a && box) box.scrollTo({ left: a.offsetLeft - box.clientWidth / 2 + a.clientWidth / 2, behavior: 'smooth' });
    }, [activeSection]);

    const goTo = useCallback((id) => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }, []);

    const onSecondary = () => {
        const t = hero.secondaryTarget || '#ways';
        if (t.startsWith('#')) goTo(t.slice(1));
        else window.location.href = t;
    };

    /* pointer effects: card spotlight + tilt, magnetic buttons, hero glow */
    const onMove = useCallback((e) => {
        const t = e.target;
        if (!t.closest) return;
        const spot = t.closest('.ox-spot');
        if (spot) {
            const r = spot.getBoundingClientRect();
            spot.style.setProperty('--mx', `${e.clientX - r.left}px`);
            spot.style.setProperty('--my', `${e.clientY - r.top}px`);
        }
        if (reduced()) return;
        const tilt = t.closest('.ox-tilt');
        if (tilt) {
            const r = tilt.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width - 0.5;
            const py = (e.clientY - r.top) / r.height - 0.5;
            tilt.style.setProperty('--rx', `${(-py * 6).toFixed(2)}deg`);
            tilt.style.setProperty('--ry', `${(px * 8).toFixed(2)}deg`);
        }
        const mag = t.closest('.ox-mag');
        if (mag) {
            const r = mag.getBoundingClientRect();
            mag.style.setProperty('--tx', `${((e.clientX - (r.left + r.width / 2)) * 0.22).toFixed(1)}px`);
            mag.style.setProperty('--ty', `${((e.clientY - (r.top + r.height / 2)) * 0.3).toFixed(1)}px`);
        }
        const h = t.closest('.ox-hero');
        if (h) {
            const r = h.getBoundingClientRect();
            h.style.setProperty('--hx', `${e.clientX - r.left}px`);
            h.style.setProperty('--hy', `${e.clientY - r.top}px`);
        }
    }, []);

    const onOut = useCallback((e) => {
        const t = e.target.closest && e.target.closest('.ox-tilt, .ox-mag');
        if (t && !t.contains(e.relatedTarget)) {
            ['--rx', '--ry', '--tx', '--ty'].forEach((p) => t.style.removeProperty(p));
        }
    }, []);

    /* programmes: filter, then group by phase (keep each window's real position for the editor) */
    const indexed = programmes.items.map((p, idx) => ({ ...p, idx }));
    const visible = indexed.filter((p) =>
        (areaFilter === 'all' || (p.areas || []).includes(areaFilter)) && (!openOnly || p.status?.key === 'open'));
    const groups = programmes.phases
        .map((ph, pi) => ({
            ...ph,
            pi,
            items: visible.filter((p) => p.phase === ph.n),
            live: indexed.some((p) => p.phase === ph.n && p.status?.key === 'open'),
        }))
        .filter((g) => g.items.length > 0);
    const openCount = visible.filter((p) => p.status?.key === 'open').length;
    const filtered = areaFilter !== 'all' || openOnly;
    const clearFilters = () => { setAreaFilter('all'); setOpenOnly(false); };

    const toggleReady = (i) => setReady((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });

    const ai = Math.min(areaIdx, Math.max(0, areas.items.length - 1));
    const si = Math.min(step, Math.max(0, how.steps.length - 1));
    const area = areas.items[ai];
    const st = how.steps[si];
    const prepTotal = how.prep.length;
    const heroVideo = hero.bgType === 'video' && hero.videoUrl;
    const heroImg = hero.mediaUrl || siteAerial;
    const applyUrl = links.apply;

    return (
        <div className={`ox ${preview ? 'ox-preview' : ''}`} ref={rootRef} onMouseMove={onMove} onMouseOut={onOut} onClickCapture={onClickCapture}>
            <style>{EXTRA_CSS}</style>

            {/* ===================== HERO ===================== */}
            {on(hero) && (
                <section className="ox-hero" id="top" data-edit="hero">
                    <div className="ox-hero-media" data-edit="hero.media" aria-hidden="true">
                        {heroVideo
                            ? <video key={hero.videoUrl} src={hero.videoUrl} poster={heroImg} autoPlay muted loop playsInline preload="auto" />
                            : <img src={heroImg} alt="" loading="eager" decoding="async" />}
                        <span className="ox-hero-shade" style={{ opacity: (hero.overlay ?? 35) / 100 }} />
                    </div>
                    <div className="ox-grid" aria-hidden="true" />
                    <div className="ox-glow" aria-hidden="true" />

                    <div className="ox-wrap ox-hero-copy">
                        <p className="ox-eyebrow" data-edit="hero.eyebrow">{hero.eyebrow}</p>
                        <h1 className="ox-title" data-edit="hero.titleLines">
                            {hero.titleLines.map((l, i) => (
                                <span className="ox-ln" key={i}>
                                    <span className={l === hero.highlight ? 'ox-hl' : ''} style={{ '--i': i }}>{l}</span>
                                </span>
                            ))}
                        </h1>
                        <p className="ox-hero-lede" data-edit="hero.lede">{hero.lede}</p>
                        <div className="ox-hero-cta">
                            <a className="ox-btn ox-mag" href={hero.primaryUrl || applyUrl} data-edit="hero.primaryButton">{hero.primaryButton}<Arrow /></a>
                            <button className="ox-btn ox-btn--ghost ox-mag" onClick={onSecondary} data-edit="hero.secondaryButton">{hero.secondaryButton}</button>
                        </div>
                    </div>

                    <div className="ox-wrap ox-glance">
                        <div className="ox-glance-bar">
                            <span data-edit="ui.atAGlance">{ui.atAGlance}</span>
                            <span><b data-edit="hero.captionPlace">{hero.captionPlace}</b> &middot; <span data-edit="hero.captionNote">{hero.captionNote}</span></span>
                        </div>
                        <div className="ox-glance-grid" data-edit="heroStats">
                            {heroStats.map((s, i) => (
                                <div className="ox-gl" key={i} style={{ '--i': i }} data-edit={`heroStats.${i}`}>
                                    <strong><Counter value={Number(s.value) || 0} prefix={s.prefix} suffix={s.suffix} decimals={s.decimals || 0} delay={900 + i * 100} /></strong>
                                    <span className="ox-gl-label">{s.label}</span>
                                    {s.note && <p className="ox-gl-note">{s.note}</p>}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* ===================== STICKY MENU ===================== */}
            <nav className="ox-subnav" aria-label="Opportunities sections">
                <div className="ox-wrap ox-subnav-scroll">
                    <ul>
                        {navSections.map((s) => (
                            <li key={s.id}>
                                <a
                                    href={`#${s.id}`}
                                    className={activeSection === s.id ? 'is-active' : ''}
                                    aria-current={activeSection === s.id ? 'true' : undefined}
                                    onClick={(e) => { e.preventDefault(); goTo(s.id); }}
                                >{s.label}</a>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="ox-progress" aria-hidden="true"><span /></div>
            </nav>

            {/* ===================== TICKER ===================== */}
            {ticker.length > 0 && (
                <div className="ox-ticker" aria-hidden="true" data-edit="ticker">
                    <div className="ox-ticker-track">
                        {[0, 1].map((k) => (
                            <ul key={k}>{ticker.map((t, i) => <li key={`${i}-${k}`}>{t}</li>)}</ul>
                        ))}
                    </div>
                </div>
            )}

            {/* ===================== 01 WAYS TO PARTICIPATE ===================== */}
            {on(ways) && (
                <section className="ox-sec ox-light" id="ways" data-edit="ways">
                    <div className="ox-wrap">
                        <Head n={0} k="ways" label={sections[0].label} title={ways.heading} lede={ways.lede} />
                        <Blocks list={ways.blocks} k="ways" />
                        <div className="ox-ways">
                            {ways.items.map((w, i) => (
                                <article className="ox-way ox-rv" style={D(i)} key={i} data-edit={`ways.items.${i}`}>
                                    <div className="ox-way-in ox-spot ox-tilt">
                                        <span className="ox-way-num" aria-hidden="true">{pad(i)}</span>
                                        <p className="ox-way-kind" data-edit={`ways.items.${i}.kind`}>{w.kind}</p>
                                        <h3 data-edit={`ways.items.${i}.who`}>{w.who}</h3>
                                        <p className="ox-way-text" data-edit={`ways.items.${i}.text`}>{w.text}</p>
                                        <ul className="ox-ticks" data-edit={`ways.items.${i}.points`}>{(w.points || []).map((p, j) => <li key={j}>{p}</li>)}</ul>
                                        <div className="ox-way-foot">
                                            <b className="ox-out" data-edit={`ways.items.${i}.outcome`}>{w.outcome}</b>
                                            <a className="ox-link" href={applyUrl} data-edit={`ways.items.${i}.cta`}>{w.cta}<Arrow /></a>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* ===================== 02 TESTING AND INNOVATION AREAS ===================== */}
            {on(areas) && (
                <section className="ox-sec ox-dark" id="areas" data-edit="areas">
                    <div className="ox-wrap">
                        <Head n={1} k="areas" label={sections[1].label} title={areas.heading} lede={areas.lede} />
                        <Blocks list={areas.blocks} k="areas" />

                        {area && (
                            <>
                                <div
                                    className="ox-tabs ox-rv"
                                    role="tablist"
                                    aria-label={sections[1].label}
                                    onKeyDown={(e) => arrowNav(e, ai, areas.items.length, setAreaIdx)}
                                >
                                    {areas.items.map((a, i) => (
                                        <button key={a.id || i} role="tab" aria-selected={ai === i} tabIndex={ai === i ? 0 : -1} className={ai === i ? 'is-on' : ''} onClick={() => setAreaIdx(i)}>
                                            <span>{pad(i)}</span>{a.title}
                                        </button>
                                    ))}
                                </div>

                                <div className="ox-areas" key={ai} role="tabpanel">
                                    <span className="ox-bignum" aria-hidden="true">{pad(ai)}</span>
                                    <div className="ox-area-head ox-pop" data-edit={`areas.items.${ai}`}>
                                        <h3 data-edit={`areas.items.${ai}.title`}>{area.title}</h3>
                                        <p className="ox-area-sum" data-edit={`areas.items.${ai}.summary`}>{area.summary}</p>
                                        {area.fact && <p className="ox-fact" data-edit={`areas.items.${ai}.fact`}>{area.fact}</p>}
                                    </div>
                                    <div className="ox-area-cols">
                                        <div className="ox-card ox-pop" style={DS(1)}>
                                            <h4 className="ox-sub" data-edit="areas.labels.scenarios">{areas.labels.scenarios}</h4>
                                            <ul className="ox-ticks" data-edit={`areas.items.${ai}.scenarios`}>{(area.scenarios || []).map((s, i) => <li key={i}>{s}</li>)}</ul>
                                        </div>
                                        <div className="ox-card ox-pop" style={DS(2)}>
                                            <h4 className="ox-sub" data-edit="areas.labels.outputs">{areas.labels.outputs}</h4>
                                            <ul className="ox-outs" data-edit={`areas.items.${ai}.outputs`}>{(area.outputs || []).map((o, i) => <li key={i}>{o}</li>)}</ul>
                                        </div>
                                        <div className="ox-card full ox-pop" style={DS(3)}>
                                            <h4 className="ox-sub" data-edit="areas.labels.facilities">{areas.labels.facilities}</h4>
                                            <div className="ox-chips" data-edit={`areas.items.${ai}.facilities`}>{(area.facilities || []).map((f, i) => <span key={i}>{f}</span>)}</div>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </section>
            )}

            {/* ===================== 03 OPEN PROGRAMMES AND CALLS ===================== */}
            {on(programmes) && (
                <section className="ox-sec ox-light" id="programmes" data-edit="programmes">
                    <div className="ox-wrap">
                        <Head n={2} k="programmes" label={sections[2].label} title={programmes.heading} lede={programmes.lede} />
                        <Blocks list={programmes.blocks} k="programmes" />

                        <div className="ox-filters ox-rv" role="group" aria-label="Filter windows">
                            <span className="ox-filters-label" data-edit="ui.filterLabel">{ui.filterLabel}</span>
                            <button className={`ox-fchip ${areaFilter === 'all' ? 'is-on' : ''}`} onClick={() => setAreaFilter('all')} aria-pressed={areaFilter === 'all'}>{ui.filterAll}</button>
                            {areas.items.map((a, i) => (
                                <button key={a.id || i} className={`ox-fchip ${areaFilter === a.id ? 'is-on' : ''}`} onClick={() => setAreaFilter(a.id)} aria-pressed={areaFilter === a.id}>{a.title}</button>
                            ))}
                            <button className={`ox-switch ${openOnly ? 'is-on' : ''}`} role="switch" aria-checked={openOnly} onClick={() => setOpenOnly(!openOnly)}>
                                <i aria-hidden="true" />{ui.openOnly}
                            </button>
                        </div>

                        <p className="ox-count" aria-live="polite">
                            <span>
                                <b>{visible.length}</b> of {programmes.items.length} windows
                                {openCount > 0 && <> &middot; <b className="ox-count-live">{openCount} open now</b></>}
                            </span>
                            {filtered && <button className="ox-link" onClick={clearFilters}>Clear filters</button>}
                        </p>

                        {groups.length === 0 ? (
                            <div className="ox-empty ox-pop">
                                <p>No window matches these filters.</p>
                                <button className="ox-link" onClick={clearFilters}>Clear filters</button>
                            </div>
                        ) : (
                            <div className="ox-roadmap">
                                {groups.map((g) => (
                                    <section className={`ox-ph ox-pop ${g.live ? 'is-live' : ''}`} key={g.pi} aria-labelledby={`ox-ph-${g.pi}`} data-edit={`programmes.phases.${g.pi}`}>
                                        <header className="ox-ph-head">
                                            <span className="ox-ph-tag">Phase {g.n}</span>
                                            <h3 id={`ox-ph-${g.pi}`} data-edit={`programmes.phases.${g.pi}.when`}>{g.when}</h3>
                                            <p className="ox-ph-name" data-edit={`programmes.phases.${g.pi}.name`}>{g.name}</p>
                                            <span className={`ox-ph-state ${g.live ? 'is-live' : ''}`}>{g.live ? 'Open now' : 'Planned'}</span>
                                        </header>

                                        <ul className="ox-pcs">
                                            {g.items.map((p, i) => {
                                                const isOpen = p.status?.key === 'open';
                                                const at = `programmes.items.${p.idx}`;
                                                return (
                                                    <li className={`ox-pc ox-pop ${isOpen ? 'is-live' : ''}`} style={DS(i)} key={p.id || p.idx} data-edit={at}>
                                                        <div className="ox-pc-top">
                                                            <div>
                                                                <p className="ox-pc-window" data-edit={`${at}.window`}>{p.window}</p>
                                                                <h4 data-edit={`${at}.title`}>{p.title}</h4>
                                                            </div>
                                                            <span className={`ox-pill ox-st-${p.status?.key}`} data-edit={`${at}.status`}>{p.status?.label}</span>
                                                        </div>
                                                        <p className="ox-pc-sum" data-edit={`${at}.summary`}>{p.summary}</p>

                                                        <dl className="ox-pc-facts">
                                                            <div data-edit={`${at}.scope`}>
                                                                <dt data-edit="programmes.labels.scope">{programmes.labels.scope}</dt>
                                                                <dd><ul className="ox-dash">{(p.scope || []).map((s, j) => <li key={j}>{s}</li>)}</ul></dd>
                                                            </div>
                                                            <div data-edit={`${at}.provided`}>
                                                                <dt data-edit="programmes.labels.provided">{programmes.labels.provided}</dt>
                                                                <dd><ul className="ox-dash">{(p.provided || []).map((s, j) => <li key={j}>{s}</li>)}</ul></dd>
                                                            </div>
                                                            <div data-edit={`${at}.who`}>
                                                                <dt data-edit="programmes.labels.who">{programmes.labels.who}</dt>
                                                                <dd>{p.who}</dd>
                                                            </div>
                                                        </dl>

                                                        <div className="ox-pc-foot">
                                                            <a className={`ox-btn ox-btn--sm ${isOpen ? '' : 'ox-btn--ink'}`} href={applyUrl} data-edit="ui.registerInterest">{ui.registerInterest}<Arrow /></a>
                                                            <a className="ox-link" href={links.contact} data-edit="ui.requestBrief">{ui.requestBrief}</a>
                                                        </div>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </section>
                                ))}
                            </div>
                        )}
                        <p className="ox-source ox-rv" data-edit="programmes.note">{programmes.note}</p>
                    </div>
                </section>
            )}

            {/* ===================== 04 HOW TO PARTICIPATE ===================== */}
            {on(how) && (
                <section className="ox-sec ox-dark ox-graphite" id="how" data-edit="how">
                    <div className="ox-wrap">
                        <Head n={3} k="how" label={sections[3].label} title={how.heading} lede={how.lede} />
                        <Blocks list={how.blocks} k="how" />

                        {st && (
                            <>
                                <div
                                    className="ox-track ox-rv"
                                    role="tablist"
                                    aria-label="Participation steps"
                                    style={{ '--p': how.steps.length > 1 ? si / (how.steps.length - 1) : 0 }}
                                    onKeyDown={(e) => arrowNav(e, si, how.steps.length, setStep)}
                                >
                                    <div className="ox-track-line" aria-hidden="true"><span /></div>
                                    {how.steps.map((s, i) => (
                                        <button
                                            key={i}
                                            role="tab"
                                            aria-selected={si === i}
                                            tabIndex={si === i ? 0 : -1}
                                            className={`ox-step ${si === i ? 'is-on' : ''} ${i < si ? 'is-done' : ''}`}
                                            onClick={() => setStep(i)}
                                        >
                                            <span className="ox-step-dot">{i + 1}</span>
                                            <span className="ox-step-when">{s.when}</span>
                                            <span className="ox-step-name">{s.title}</span>
                                        </button>
                                    ))}
                                </div>

                                <div className="ox-how-panel" key={si} role="tabpanel">
                                    <div className="ox-how-title ox-pop" data-edit={`how.steps.${si}`}>
                                        <p className="ox-chip" data-edit={`how.steps.${si}.when`}>Step {si + 1} of {how.steps.length}</p>
                                        <h3 data-edit={`how.steps.${si}.title`}>{st.title}</h3>
                                    </div>
                                    <div className="ox-card ox-how-col ox-pop" style={DS(1)}><h4 className="ox-sub" data-edit="how.labels.you">{how.labels.you}</h4><p data-edit={`how.steps.${si}.you`}>{st.you}</p></div>
                                    <div className="ox-card ox-how-col ox-pop" style={DS(2)}><h4 className="ox-sub" data-edit="how.labels.we">{how.labels.we}</h4><p data-edit={`how.steps.${si}.we`}>{st.we}</p></div>
                                    <div className="ox-card ox-how-col ox-how-col--out ox-pop" style={DS(3)}><h4 className="ox-sub" data-edit="how.labels.out">{how.labels.out}</h4><p data-edit={`how.steps.${si}.out`}>{st.out}</p></div>
                                </div>
                                <div className="ox-how-nav">
                                    <button className="ox-btn ox-btn--ghost ox-btn--sm" onClick={() => setStep(Math.max(0, si - 1))} disabled={si === 0} data-edit="ui.previous">{ui.previous}</button>
                                    {si < how.steps.length - 1
                                        ? <button className="ox-btn ox-btn--sm" onClick={() => setStep(si + 1)} data-edit="ui.next">{ui.next}<Arrow /></button>
                                        : <a className="ox-btn ox-btn--sm" href={applyUrl} data-edit="ui.apply">{ui.apply}<Arrow /></a>}
                                </div>
                            </>
                        )}

                        <div className="ox-prep ox-rv">
                            <div className="ox-prep-head">
                                <div>
                                    <h3 data-edit="how.prepTitle">{how.prepTitle}</h3>
                                    <p className="ox-prep-note" data-edit="how.prepNote">{how.prepNote}</p>
                                </div>
                                <Ring value={ready.size} total={prepTotal} />
                            </div>
                            <div className="ox-prep-list" data-edit="how.prep">
                                {how.prep.map((p, i) => (
                                    <button key={i} className={`ox-prep-item ${ready.has(i) ? 'is-on' : ''}`} role="checkbox" aria-checked={ready.has(i)} onClick={() => toggleReady(i)}>
                                        <i aria-hidden="true" />{p}
                                    </button>
                                ))}
                            </div>
                            <p className="sr-only" aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{ready.size} of {prepTotal} ready</p>
                            {prepTotal > 0 && ready.size === prepTotal && (
                                <div className="ox-prep-done">
                                    <span data-edit="ui.prepDone">{ui.prepDone}</span>
                                    <a className="ox-btn ox-btn--sm" href={applyUrl}>{ui.apply}<Arrow /></a>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            {/* ===================== 05 PARTICIPANT BENEFITS ===================== */}
            {on(benefits) && (
                <section className="ox-sec ox-yellow" id="benefits" data-edit="benefits">
                    <div className="ox-wrap">
                        <Head n={4} k="benefits" label={sections[4].label} title={benefits.heading} lede={benefits.lede} />
                        <Blocks list={benefits.blocks} k="benefits" />

                        <div className="ox-bgrid">
                            {benefits.groups.map((g, i) => (
                                <article className="ox-bcard ox-rv" style={D(i)} key={i} data-edit={`benefits.groups.${i}`}>
                                    <span className="ox-bcard-n">{pad(i)}</span>
                                    <h3 data-edit={`benefits.groups.${i}.title`}>{g.title}</h3>
                                    <p data-edit={`benefits.groups.${i}.text`}>{g.text}</p>
                                    <ul className="ox-ticks" data-edit={`benefits.groups.${i}.points`}>{(g.points || []).map((p, j) => <li key={j}>{p}</li>)}</ul>
                                </article>
                            ))}
                        </div>

                        {(benefits.partners.length > 0 || benefits.partnersTitle) && (
                            <div className="ox-partners ox-rv">
                                <h3 className="ox-sub" data-edit="benefits.partnersTitle">{benefits.partnersTitle}</h3>
                                <div className="ox-chips" data-edit="benefits.partners">{benefits.partners.map((p, i) => <span key={i}>{p}</span>)}</div>
                            </div>
                        )}

                        {benefits.places.length > 0 && (
                            <>
                                <h3 className="ox-sub ox-places-title ox-rv" data-edit="benefits.placesTitle">{benefits.placesTitle}</h3>
                                <div className="ox-gal" data-edit="benefits.places">
                                    {benefits.places.map((p, i) => {
                                        const src = p.mediaUrl || images[p.image];
                                        return (
                                            <figure className="ox-rv" style={D(i)} key={i} data-edit={`benefits.places.${i}`}>
                                                {src && <img src={src} alt={p.caption} loading="lazy" />}
                                                <figcaption data-edit={`benefits.places.${i}.caption`}>{p.caption}</figcaption>
                                            </figure>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>
                </section>
            )}

            {/* ===================== CLOSING CTA ===================== */}
            {on(closing) && (
                <section className="ox-sec ox-dark ox-cta" id="cta" data-edit="closing">
                    <div className="ox-wrap ox-cta-in">
                        <div>
                            <h2 className="ox-h ox-rv" data-edit="closing.heading">{closing.heading}</h2>
                            <p className="ox-lede ox-rv" style={D(1)} data-edit="closing.text">{closing.text}</p>
                        </div>
                        <div className="ox-cta-btns ox-rv" style={D(2)}>
                            <a className="ox-btn ox-mag" href={applyUrl} data-edit="ui.apply">{ui.apply}<Arrow /></a>
                            <a className="ox-btn ox-btn--ghost ox-mag" href={links.services} data-edit="ui.services">{ui.services}<Arrow /></a>
                            <a className="ox-btn ox-btn--ghost ox-mag" href={links.contact} data-edit="ui.contact">{ui.contact}<Arrow /></a>
                        </div>
                    </div>
                </section>
            )}

            {/* floating apply button, appears after the hero */}
            <div className={`ox-fab ${showFab ? 'is-on' : ''}`}>
                <a className="ox-btn ox-btn--sm" href={applyUrl} tabIndex={showFab ? 0 : -1}>{ui.apply}<Arrow /></a>
            </div>
        </div>
    );
}
