import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePage } from '@inertiajs/react';
import '../../../css/PSB-css/psb-FAQ.css';

import {
    routes,
    page as defaultPage,
    hero as defaultHero,
    categories as defaultCategories,
    cta as defaultCta,
} from '../../data/PSB-data/faqData';

/* ==========================================================
   HOW THIS PAGE GETS ITS CONTENT
   1. Normal visitors: the published content from the admin
      (Inertia prop `faq.content`), or faqData.js if nothing is published yet.
   2. Admin preview: the admin editor loads this same page inside a frame
      as /faq?preview=1 and sends the draft with postMessage. The page then
      shows the draft, scrolls to whatever the admin is editing, and outlines it.
========================================================== */

const isPreviewFrame = () => {
    if (typeof window === 'undefined') return false;
    try {
        return window.self !== window.top && new URLSearchParams(window.location.search).get('preview') === '1';
    } catch (e) {
        return false;
    }
};

/* finds the element marked data-edit="key"; if there is none, falls back to its parent key
   (item:abc:list -> item:abc) so the page still scrolls somewhere useful */
const findEdit = (key) => {
    let k = key;
    while (k) {
        const el = document.querySelector(`[data-edit="${k.replace(/"/g, '')}"]`);
        if (el) return el;
        const cut = k.lastIndexOf(':');
        if (cut < 0) return null;
        k = k.slice(0, cut);
    }
    return null;
};

/* ==========================================================
   MOTION HELPERS
   W    words rise out of a mask when their block scrolls into view
   Rv   scroll-reveal wrapper (data-rv is picked up by useReveal)
========================================================== */

const words = (str, o, d, s) => str.split(' ').map((w, i) => (
    <span key={i}><span className="faq-w"><span className="faq-wi" style={{ '--wd': d + (o + i) * s }}>{w}</span></span>{' '}</span>
));

function W({ t, em, d = 0, s = 40 }) {
    const n = t ? t.split(' ').length : 0;
    return <>{t && words(t, 0, d, s)}{em && <em>{words(em, n, d, s)}</em>}</>;
}

function Rv({ as: T = 'div', className = '', d = 0, text = false, style, children, ...rest }) {
    return (
        <T data-rv className={`faq-rv${text ? ' faq-t' : ''} ${className}`} style={{ '--d': d, ...style }} {...rest}>
            {children}
        </T>
    );
}

function Pic({ src, alt, d = 0, edit }) {
    const [bad, setBad] = useState(!src);
    useEffect(() => setBad(!src), [src]);
    return (
        <figure data-rv data-edit={edit} className="faq-rv faq-pic" style={{ '--d': d }}>
            {bad
                ? <div className="faq-ph"><span>{alt}</span></div>
                : <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} />}
        </figure>
    );
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* adds .is-in to every not-yet-revealed [data-rv] when it enters the viewport; re-runs when the list changes */
function useReveal(dep) {
    useEffect(() => {
        const els = [...document.querySelectorAll('.faq [data-rv]:not(.is-in)')];
        if (reduced()) { els.forEach((e) => e.classList.add('is-in')); return undefined; }
        const io = new IntersectionObserver((list) => list.forEach((e) => {
            if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
        }), { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
        els.forEach((e) => io.observe(e));
        return () => io.disconnect();
    }, [dep]);
}

/* ==========================================================
   HERO BACKGROUND (picture or video, chosen in the admin)
========================================================== */

function HeroMedia({ hero }) {
    const type = hero.mediaType || (hero.image ? 'image' : 'none');
    const videoRef = useRef(null);
    const still = reduced();
    const shade = Math.min(90, Math.max(0, Number(hero.overlay ?? 60)));

    useEffect(() => {
        videoRef.current?.play?.().catch(() => {});
    }, [hero.video, type]);

    const hasVideo = type === 'video' && hero.video;
    const hasImage = type === 'image' && hero.image;

    return (
        <div className="faq-bg" aria-hidden="true">
            {hasVideo && !still && (
                <video
                    key={hero.video}
                    ref={videoRef}
                    className="faq-bg-media"
                    src={hero.video}
                    poster={hero.poster || undefined}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                />
            )}
            {hasVideo && still && hero.poster && <img className="faq-bg-media" src={hero.poster} alt="" />}
            {hasImage && <img className="faq-bg-media" src={hero.image} alt="" />}
            {(hasVideo || hasImage) && <div className="faq-bg-shade" style={{ opacity: shade / 100 }} />}
        </div>
    );
}

/* ==========================================================
   ADMIN PREVIEW OVERLAY
   A solid yellow outline (with the rest of the page dimmed) for the part being edited,
   and a dashed outline for the part under the mouse. Only used inside the admin preview frame.
========================================================== */

const PREVIEW_CSS = `
.faq--preview .faq-rv{opacity:1!important;transform:none!important;transition:none!important;clip-path:none!important}
.faq--preview .faq-wi{opacity:1!important;transform:none!important;transition:none!important;animation:none!important}
.faq--preview .faq-in{opacity:1!important;transform:none!important;animation:none!important}
.faq--preview .faq-pic img{opacity:1!important;transform:none!important}
.faq--preview [data-edit]{cursor:pointer}
@keyframes faq-edit-pulse{0%,100%{box-shadow:0 0 0 9999px rgba(0,0,0,.38),0 0 0 0 rgba(250,204,21,.7)}50%{box-shadow:0 0 0 9999px rgba(0,0,0,.38),0 0 0 10px rgba(250,204,21,0)}}
`;

function Outline({ k, label, kind }) {
    const [r, setR] = useState(null);

    useEffect(() => {
        if (!k) { setR(null); return undefined; }
        let raf;
        const tick = () => {
            const el = findEdit(k);
            if (el) {
                const b = el.getBoundingClientRect();
                const next = { t: Math.round(b.top), l: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height) };
                setR((p) => (p && p.t === next.t && p.l === next.l && p.w === next.w && p.h === next.h ? p : next));
            } else {
                setR(null);
            }
            raf = requestAnimationFrame(tick);
        };
        tick();
        return () => cancelAnimationFrame(raf);
    }, [k]);

    if (!r) return null;
    const solid = kind === 'edit';
    const pad = solid ? 8 : 4;
    const box = {
        position: 'fixed',
        top: r.t - pad,
        left: r.l - pad,
        width: Math.max(r.w, 40) + pad * 2,
        height: Math.max(r.h, 28) + pad * 2,
        borderRadius: 10,
        pointerEvents: 'none',
        zIndex: solid ? 99990 : 99991,
        border: solid ? '3px solid #facc15' : '2px dashed rgba(250,204,21,.95)',
        animation: solid ? 'faq-edit-pulse 1.6s ease-in-out infinite' : 'none',
        boxSizing: 'border-box',
    };
    const chip = {
        position: 'absolute',
        left: -3,
        ...(r.t < 40 ? { top: 'calc(100% + 6px)' } : { bottom: 'calc(100% + 6px)' }),
        padding: '4px 11px',
        borderRadius: 6,
        background: '#facc15',
        color: '#0b0b0b',
        font: '700 12px/1.3 system-ui, sans-serif',
        whiteSpace: 'nowrap',
        boxShadow: '0 2px 8px rgba(0,0,0,.35)',
    };
    return <div style={box}><span style={chip}>{solid ? `Editing: ${label}` : 'Click to edit'}</span></div>;
}

/* ==========================================================
   SEARCH HELPERS
========================================================== */

const haystack = (it) => `${it.q} ${it.a} ${(it.list || []).join(' ')}`.toLowerCase();
const matches = (it, q) => !q || haystack(it).includes(q.toLowerCase());

function hl(text, q) {
    if (!q) return text;
    const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
    return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

/* ==========================================================
   FAQ ITEM
========================================================== */

function Item({ item, n, i, open, query, onToggle, copied, onCopy }) {
    return (
        <li className={`faq-item faq-in${open ? ' is-open' : ''}`} id={item.id} data-edit={`item:${item.id}`} style={{ '--i': i }}>
            <h3 data-edit={`item:${item.id}:q`}>
                <button type="button" aria-expanded={open} aria-controls={`${item.id}-panel`} onClick={() => onToggle(item.id)}>
                    <span className="faq-num">{String(n).padStart(2, '0')}</span>
                    <span className="faq-q">{hl(item.q, query)}</span>
                    <i aria-hidden="true" />
                </button>
            </h3>
            <div className="faq-panel" id={`${item.id}-panel`} role="region" aria-label={item.q} aria-hidden={!open}>
                <div>
                    <div className="faq-ans">
                        {item.tbc && <span className="faq-tbc" data-edit={`item:${item.id}:flags`}>To be confirmed</span>}
                        <p data-edit={`item:${item.id}:a`}>{hl(item.a, query)}</p>
                        {item.list?.length > 0 && <ul data-edit={`item:${item.id}:list`}>{item.list.map((x, k) => <li key={`${k}-${x}`}>{hl(x, query)}</li>)}</ul>}
                        <div className="faq-actions" data-edit={`item:${item.id}:links`}>
                            {(item.links || []).map((l, k) => <a key={`${k}-${l.href}`} href={l.href} className="faq-link">{l.label} →</a>)}
                            <button type="button" className="faq-copy" onClick={() => onCopy(item.id)}>{copied ? 'Link copied' : 'Copy link'}</button>
                        </div>
                    </div>
                </div>
            </div>
        </li>
    );
}

/* ==========================================================
   PAGE
========================================================== */

export default function FAQ() {
    const preview = useMemo(isPreviewFrame, []);
    const published = usePage().props?.faq?.content || null;

    const [draft, setDraft] = useState(null);
    const [query, setQuery] = useState('');
    const [cat, setCat] = useState('all');
    const [open, setOpen] = useState(() => new Set());
    const [copied, setCopied] = useState('');
    const [editing, setEditing] = useState(null); // { k, label } part the admin is editing
    const [hover, setHover] = useState('');
    const searchRef = useRef(null);

    /* ---------- the content to show ---------- */

    const src = draft || published;
    const page = { ...defaultPage, ...(src?.page || {}) };
    const hero = { ...defaultHero, ...(src?.hero || {}) };
    const cta = { ...defaultCta, ...(src?.cta || {}) };
    const rawCategories = src?.categories || defaultCategories;

    const categories = useMemo(() => rawCategories.map((c) => ({
        ...c,
        label: c.label || (preview ? 'Untitled topic' : ''),
        items: (c.items || [])
            .map((it) => ({
                ...it,
                q: it.q?.trim() ? it.q : (preview ? 'Untitled question' : ''),
                a: it.a?.trim() ? it.a : (preview ? 'No answer yet.' : ''),
                list: (it.list || []).map((x) => x.trim()).filter(Boolean),
                links: (it.links || []).filter((l) => l.label?.trim()),
            }))
            .filter((it) => it.q),
    })), [rawCategories, preview]);

    const visible = useMemo(() => categories
        .filter((c) => cat === 'all' || c.id === cat)
        .map((c) => ({ ...c, items: c.items.map((it, idx) => ({ ...it, n: idx + 1 })).filter((it) => matches(it, query)) }))
        .filter((c) => c.items.length), [categories, cat, query]);

    const total = categories.reduce((s, c) => s + c.items.length, 0);
    const count = visible.reduce((s, c) => s + c.items.length, 0);
    const visibleIds = visible.flatMap((c) => c.items.map((it) => it.id));
    const allOpen = count > 0 && visibleIds.every((id) => open.has(id));
    const popular = categories.flatMap((c) => c.items).filter((it) => it.popular);

    useReveal(`${cat}|${query}`);

    /* ---------- admin preview: draft, scroll-to and highlight ---------- */

    const focusTarget = useCallback((target, label) => {
        if (!target) { setEditing(null); return; }
        setEditing({ k: target, label: label || 'This part' });

        const item = /^item:([^:]+)/.exec(target);
        if (item) {
            setQuery('');
            setCat('all');
            setOpen(new Set([item[1]]));
        } else if (target.startsWith('cat:')) {
            setQuery('');
            setCat('all');
        }

        const go = () => findEdit(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(go, 70);
        if (item) setTimeout(go, 480); // once the answer has finished opening
    }, []);

    useEffect(() => {
        if (!preview) return undefined;
        const origin = window.location.origin;

        const onMessage = (e) => {
            if (e.origin !== origin || e.data?.source !== 'psb-faq-admin') return;
            const m = e.data;
            if (m.type === 'draft') setDraft(m.content);
            if (m.type === 'focus') focusTarget(m.target, m.label);
            if (m.type === 'clear') setEditing(null);
        };

        /* clicking something in the preview tells the admin editor to jump to its input;
           links are switched off so the preview can never navigate away */
        const onClick = (e) => {
            const a = e.target.closest?.('a');
            if (a) e.preventDefault();
            const el = e.target.closest?.('[data-edit]');
            if (el) window.parent.postMessage({ source: 'psb-faq-preview', type: 'pick', target: el.dataset.edit }, origin);
        };

        window.addEventListener('message', onMessage);
        document.addEventListener('click', onClick, true);
        window.parent.postMessage({ source: 'psb-faq-preview', type: 'ready' }, origin);
        return () => {
            window.removeEventListener('message', onMessage);
            document.removeEventListener('click', onClick, true);
        };
    }, [preview, focusTarget]);

    /* "/" focuses the search box */
    useEffect(() => {
        if (preview) return undefined;
        const key = (e) => {
            if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
                e.preventDefault();
                searchRef.current?.focus();
            }
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [preview]);

    const scrollToItem = useCallback((id) => {
        setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }), 80);
    }, []);

    const openItem = useCallback((id) => {
        setQuery('');
        setCat('all');
        setOpen(new Set([id]));
        if (!preview) window.history.replaceState(null, '', `#${id}`);
        scrollToItem(id);
    }, [scrollToItem, preview]);

    /* deep link: /faq#how-to-apply opens that question */
    useEffect(() => {
        if (preview) return;
        const id = window.location.hash.slice(1);
        if (id && categories.some((c) => c.items.some((it) => it.id === id))) openItem(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openItem, preview]);

    const onSearch = (value) => {
        setQuery(value);
        const q = value.trim();
        setOpen(q ? new Set(categories.flatMap((c) => c.items).filter((it) => matches(it, q)).map((it) => it.id)) : new Set());
    };

    const toggle = (id) => setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else { next.add(id); if (!preview) window.history.replaceState(null, '', `#${id}`); }
        return next;
    });

    const toggleAll = () => setOpen(allOpen ? new Set() : new Set(visibleIds));

    const copyLink = (id) => {
        const url = `${window.location.origin}${window.location.pathname}#${id}`;
        navigator.clipboard?.writeText(url);
        setCopied(id);
        setTimeout(() => setCopied(''), 1800);
    };

    const q = query.trim();
    const onOver = (e) => setHover(e.target.closest?.('[data-edit]')?.dataset.edit || '');

    return (
        <div
            className={`faq${preview ? ' faq--preview' : ''}`}
            onMouseOver={preview ? onOver : undefined}
            onMouseLeave={preview ? () => setHover('') : undefined}
        >
            {/* ---------- hero ---------- */}
            {hero.visible !== false && (
                <section className="faq-hero" data-edit="hero.bg">
                    <HeroMedia hero={hero} />
                    <div className="faq-glow" aria-hidden="true" />
                    <div className="faq-grid" aria-hidden="true" />
                    <div className="faq-wrap faq-hero-in">
                        {hero.eyebrow && <Rv className="faq-eyebrow" d={100} data-edit="hero.eyebrow">{hero.eyebrow} · {total} questions</Rv>}
                        <Rv as="h1" className="faq-title" text data-edit="hero.title"><W t={hero.title} em={hero.titleEm} d={200} s={70} /></Rv>
                        <Rv as="p" className="faq-lede" text data-edit="hero.text"><W t={hero.text} d={800} s={16} /></Rv>

                        {hero.showSearch !== false && (
                            <Rv as="form" className="faq-search" d={1200} role="search" onSubmit={(e) => e.preventDefault()} data-edit="hero.search">
                                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                                <input ref={searchRef} type="search" value={query} onChange={(e) => onSearch(e.target.value)} placeholder={hero.searchPlaceholder} aria-label="Search the FAQ" />
                                {query ? <button type="button" onClick={() => onSearch('')} aria-label="Clear search">×</button> : <kbd aria-hidden="true">/</kbd>}
                            </Rv>
                        )}

                        {hero.showPopular !== false && popular.length > 0 && (
                            <Rv className="faq-pop" d={1400} data-edit="hero.popular">
                                <span>{hero.popularLabel}</span>
                                {popular.map((it) => <button type="button" key={it.id} onClick={() => openItem(it.id)}>{it.q}</button>)}
                            </Rv>
                        )}
                    </div>
                </section>
            )}

            {/* ---------- category filter ---------- */}
            <div className="faq-filter">
                <div className="faq-wrap faq-filter-in">
                    <div className="faq-chips" role="group" aria-label="Category">
                        <button type="button" className={cat === 'all' ? 'is-active' : ''} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All <small>{total}</small></button>
                        {categories.map((c) => (
                            <button type="button" key={c.id} data-edit={`cat:${c.id}:label`} className={cat === c.id ? 'is-active' : ''} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                                {c.label} <small>{c.items.length}</small>
                            </button>
                        ))}
                    </div>
                    <button type="button" className="faq-expand" onClick={toggleAll} disabled={!count}>{allOpen ? 'Collapse all' : 'Expand all'}</button>
                </div>
            </div>

            {/* ---------- questions ---------- */}
            <main className="faq-main">
                <div className="faq-wrap">
                    <p className="faq-count" aria-live="polite">
                        {q ? `${count} ${count === 1 ? 'result' : 'results'} for “${q}”` : `${count} questions`}
                    </p>

                    {visible.map((c, ci) => (
                        <section className="faq-cat" key={c.id} aria-labelledby={`cat-${c.id}`} data-edit={`cat:${c.id}`}>
                            <aside className="faq-side">
                                <Pic src={c.image} alt={c.label} edit={`cat:${c.id}:image`} />
                                <Rv className="faq-catn">{String(categories.findIndex((x) => x.id === c.id) + 1).padStart(2, '0')}</Rv>
                                <Rv as="h2" id={`cat-${c.id}`} className="faq-h" text data-edit={`cat:${c.id}:label`}><W t={c.label} d={100} s={34} /></Rv>
                                <Rv as="p" className="faq-intro" text data-edit={`cat:${c.id}:intro`}><W t={c.intro} d={400} s={18} /></Rv>
                            </aside>
                            <ul className="faq-list">
                                {c.items.map((it, i) => (
                                    <Item key={it.id} item={it} n={it.n} i={ci * 2 + i} open={open.has(it.id)} query={q} onToggle={toggle} copied={copied === it.id} onCopy={copyLink} />
                                ))}
                            </ul>
                        </section>
                    ))}

                    {!count && (
                        <div className="faq-empty">
                            <h2>{q ? `No questions match “${q}”.` : 'No questions yet.'}</h2>
                            <p>{q ? 'Try a different word, or browse by category.' : 'Please check back soon.'}</p>
                            {q && <button type="button" onClick={() => { onSearch(''); setCat('all'); }}>Clear search</button>}
                        </div>
                    )}
                </div>
            </main>

            {/* ---------- closing call to action ---------- */}
            {cta.visible !== false && (
                <footer className="faq-foot" data-edit="cta">
                    <div className="faq-marq" aria-hidden="true"><div>{Array.from({ length: 12 }, (_, i) => <span key={i}>FAQ</span>)}</div></div>
                    <div className="faq-wrap">
                        <Rv as="h2" className="faq-h faq-h--xl" text data-edit="cta.title"><W t={cta.title} em={cta.titleEm} /></Rv>
                        <Rv as="p" className="faq-footp" text data-edit="cta.text"><W t={cta.text} d={300} s={20} /></Rv>
                        <Rv className="faq-foot-btns" d={500} data-edit="cta.buttons">
                            <a className="faq-btn" href={cta.buttonUrl || routes.apply}>{cta.buttonLabel || page.applyLabel}</a>
                            {cta.secondaryLabel && <a className="faq-btn faq-btn--ghost" href={cta.secondaryUrl || routes.media}>{cta.secondaryLabel}</a>}
                            <a className="faq-btn faq-btn--ghost" href={routes.home}>Back to home</a>
                        </Rv>
                    </div>
                </footer>
            )}

            {/* ---------- admin preview only ---------- */}
            {preview && typeof document !== 'undefined' && createPortal(
                <>
                    <style>{PREVIEW_CSS}</style>
                    {hover && hover !== editing?.k && <Outline k={hover} kind="hover" />}
                    {editing && <Outline k={editing.k} label={editing.label} kind="edit" />}
                </>,
                document.body,
            )}
        </div>
    );
}
