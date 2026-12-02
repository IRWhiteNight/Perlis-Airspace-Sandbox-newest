import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../../css/PSB-css/psb-media.css';

import {
    images, links, page, hero, sections, ticker, news, press, events, gallery, articles, subscribe,
} from '../../data/PSB-data/mediaData';

/* ==========================================================================
   All content comes from mediaData.js. Nothing in this file needs editing to
   add, change or remove stories, releases, events, photos, videos or posts.
   (Admins edit the same content in AdminPSBMediaCentre.)
========================================================================== */

const D = (i) => ({ '--d': Math.min(i, 8) * 80 });
const pad = (n) => String(n + 1).padStart(2, '0');
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const TONES = { light: 'mc-light', dark: 'mc-dark', graphite: 'mc-dark mc-graphite', yellow: 'mc-yellow' };
/* an image can be a key from `images` OR a direct path / URL such as '/images/media/x.jpg' */
const resolve = (n) => images[n] || (/[./]/.test(n || '') ? n : '');

const fmt = (s, o) => new Date(`${s}T00:00:00`).toLocaleDateString('en-GB', o || { day: 'numeric', month: 'short', year: 'numeric' });
const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* items switched off in the admin (visible: false) are hidden */
const vis = (i) => i.visible !== false;

/* adds .in to every .mc-rv once it scrolls into view (also picks up nodes added later by filters) */
function useReveal(rootRef) {
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;
        if (reduced() || !('IntersectionObserver' in window)) { root.classList.add('mc-static'); return undefined; }
        const io = new IntersectionObserver((entries) => {
            entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
        }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
        const seen = new WeakSet(); /* per effect run, so React StrictMode's double-run can't leave nodes unobserved */
        const scan = () => root.querySelectorAll('.mc-rv:not(.in)').forEach((n) => { if (!seen.has(n)) { seen.add(n); io.observe(n); } });
        scan();
        const mo = new MutationObserver(scan);
        mo.observe(root, { childList: true, subtree: true });
        return () => { io.disconnect(); mo.disconnect(); };
    }, [rootRef]);
}

/* picture with fade-in. Missing / broken image -> labelled placeholder, so the page never looks empty */
function Pic({ name, alt = '', className = '', eager = false }) {
    const src = resolve(name);
    const [ok, setOk] = useState(true);
    const [loaded, setLoaded] = useState(false);
    const ref = useRef(null);
    useEffect(() => { setOk(true); }, [src]);
    useEffect(() => { if (ref.current && ref.current.complete && ref.current.naturalWidth) setLoaded(true); }, [src]);
    if (!src || !ok) return <span className={`mc-art ${className}`} role="img" aria-label={alt}><b>{alt}</b></span>;
    return (
        <img ref={ref} className={`mc-pic ${loaded ? 'is-loaded' : ''} ${className}`} src={src} alt={alt}
            loading={eager ? 'eager' : 'lazy'} decoding="async" onLoad={() => setLoaded(true)} onError={() => setOk(false)} />
    );
}

const Arrow = () => (
    <svg className="mc-arrow" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);
const Chevron = ({ dir = 'right' }) => (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style={{ transform: dir === 'left' ? 'scaleX(-1)' : undefined }}>
        <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);
const PlayIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>;
const CloseIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>;

function Filters({ items, value, onChange, counts, label }) {
    return (
        <div className="mc-filters mc-rv" role="tablist" aria-label={label}>
            {items.map((f) => (
                <button key={f} role="tab" aria-selected={value === f} className={value === f ? 'is-on' : ''} onClick={() => onChange(f)}>
                    {f}{counts && counts[f] != null && <sup>{counts[f]}</sup>}
                </button>
            ))}
        </div>
    );
}

/* full-screen layer: Esc to close, page scroll locked, focus returns afterwards */
function Overlay({ onClose, label, className = '', children }) {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    const boxRef = useRef(null);
    useEffect(() => {
        const prev = document.activeElement;
        const html = document.documentElement;
        const old = html.style.overflow;
        html.style.overflow = 'hidden';
        const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
        window.addEventListener('keydown', onKey);
        const btn = boxRef.current && boxRef.current.querySelector('[data-autofocus]');
        if (btn) btn.focus();
        return () => { html.style.overflow = old; window.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); };
    }, []);
    return (
        <div className={`mc-overlay ${className}`} role="dialog" aria-modal="true" aria-label={label} ref={boxRef}>
            <div className="mc-backdrop" onClick={onClose} />
            {children}
        </div>
    );
}

/* video: poster first, real player only on click. Supports youtube id or mp4 path. */
function Player({ item, autoPlay = false }) {
    const [on, setOn] = useState(autoPlay);
    const has = item.youtube || item.mp4;
    return (
        <div className="mc-player">
            {on && item.youtube && (
                <iframe title={item.title} src={`https://www.youtube-nocookie.com/embed/${item.youtube}?autoplay=1&rel=0`}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            )}
            {on && !item.youtube && item.mp4 && <video src={item.mp4} controls autoPlay playsInline poster={resolve(item.image)} />}
            {!(on && has) && (
                <>
                    <Pic name={item.image} alt={item.title} className="mc-player-poster" />
                    <div className="mc-player-shade" />
                    <button className="mc-play" onClick={() => setOn(true)} aria-label={`Play ${item.title}`}><span><PlayIcon /></span></button>
                    {on && !has && <p className="mc-player-note">Video source not added yet. Set <code>youtube</code> or <code>mp4</code> for this item in <code>mediaData.js</code>.</p>}
                    {item.duration && <span className="mc-player-dur">{item.duration}</span>}
                </>
            )}
        </div>
    );
}

/* ---------- story reader (news) ---------- */
function Story({ list, index, onIndex, onClose }) {
    const s = list[index];
    const prev = list[index - 1]; const next = list[index + 1];
    return (
        <Overlay onClose={onClose} label={s.title} className="mc-overlay--story">
            <article className="mc-story" key={s.id}>
                <button className="mc-x" onClick={onClose} aria-label="Close story" data-autofocus><CloseIcon /></button>
                <div className="mc-story-img"><Pic name={s.image} alt={s.title} eager /></div>
                <div className="mc-story-body">
                    <p className="mc-meta"><span className="mc-chip">{s.category}</span><time>{fmt(s.date)}</time><span>{s.readTime} min read</span></p>
                    <h3>{s.title}</h3>
                    <p className="mc-story-sum">{s.summary}</p>
                    {(s.body || []).map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
                    <div className="mc-story-nav">
                        <button disabled={!prev} onClick={() => onIndex(index - 1)}><Chevron dir="left" /><span>{prev ? prev.title : 'Newest story'}</span></button>
                        <button disabled={!next} onClick={() => onIndex(index + 1)}><span>{next ? next.title : 'Oldest story'}</span><Chevron /></button>
                    </div>
                </div>
            </article>
        </Overlay>
    );
}

/* ---------- lightbox (photos + videos) ---------- */
function Lightbox({ list, index, onIndex, onClose }) {
    const item = list[index];
    const dir = useRef('next');
    const [zoom, setZoom] = useState(null);
    const touch = useRef(null);
    const thumbs = useRef(null);

    const go = useCallback((d) => {
        const n = (index + d + list.length) % list.length;
        dir.current = d > 0 ? 'next' : 'prev';
        setZoom(null);
        onIndex(n);
    }, [index, list.length, onIndex]);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [go]);

    useEffect(() => {
        const b = thumbs.current && thumbs.current.querySelector('.is-on');
        if (b) thumbs.current.scrollTo({ left: b.offsetLeft - thumbs.current.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' });
    }, [index]);

    const onTouchEnd = (e) => {
        if (!touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
    };
    const pos = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }; };
    const onZoom = (e) => { if (item.type !== 'photo') return; setZoom(zoom ? null : pos(e)); };
    const onZoomMove = (e) => { if (zoom) setZoom(pos(e)); };

    return (
        <Overlay onClose={onClose} label={item.title} className="mc-overlay--lb">
            <div className="mc-lb-top">
                <p className="mc-lb-count"><b>{String(index + 1).padStart(2, '0')}</b> / {String(list.length).padStart(2, '0')}</p>
                <button className="mc-x mc-x--static" onClick={onClose} aria-label="Close" data-autofocus><CloseIcon /></button>
            </div>
            <div className="mc-lb-stage" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={onTouchEnd}>
                <button className="mc-lb-arrow mc-lb-arrow--l" onClick={() => go(-1)} aria-label="Previous"><Chevron dir="left" /></button>
                <figure className={`mc-lb-fig from-${dir.current}`} key={item.id}>
                    {item.type === 'video' ? <Player item={item} autoPlay /> : (
                        <div className={`mc-lb-img ${zoom ? 'is-zoom' : ''}`} onClick={onZoom} onMouseMove={onZoomMove}
                            style={zoom ? { '--zx': `${zoom.x}%`, '--zy': `${zoom.y}%` } : undefined}>
                            <Pic name={item.image} alt={item.title} eager />
                        </div>
                    )}
                </figure>
                <button className="mc-lb-arrow mc-lb-arrow--r" onClick={() => go(1)} aria-label="Next"><Chevron /></button>
            </div>
            <div className="mc-lb-cap" key={`c${item.id}`}>
                <p className="mc-meta"><span className="mc-chip">{item.type === 'video' ? 'Video' : item.album}</span>{item.type === 'photo' && <em>Click image to zoom</em>}</p>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
            </div>
            <div className="mc-lb-thumbs" ref={thumbs}>
                {list.map((t, i) => (
                    <button key={t.id} className={i === index ? 'is-on' : ''} onClick={() => { dir.current = i > index ? 'next' : 'prev'; setZoom(null); onIndex(i); }} aria-label={t.title}>
                        <Pic name={t.image} alt="" />
                        {t.type === 'video' && <i aria-hidden="true"><PlayIcon /></i>}
                    </button>
                ))}
            </div>
        </Overlay>
    );
}

const kindLabel = (g) => (g.type === 'video' ? 'Video' : g.album);

/* "#hashtags" in a post get a yellow underline */
const withTags = (text) => String(text || '').split(/(#\w+)/g).map((part, i) => (part.startsWith('#') ? <em key={i}>{part}</em> : part));

/* ---------- countdown + calendar file ---------- */
function Countdown({ date }) {
    const target = useMemo(() => new Date(`${date}T00:00:00`).getTime(), [date]);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
    const s = Math.max(0, Math.floor((target - now) / 1000));
    const parts = [['Days', Math.floor(s / 86400)], ['Hours', Math.floor((s % 86400) / 3600)], ['Min', Math.floor((s % 3600) / 60)], ['Sec', s % 60]];
    return (
        <div className="mc-count" role="timer" aria-label="Time until the event">
            {parts.map(([l, v]) => <div key={l}><b key={v} className="mc-tick">{String(v).padStart(2, '0')}</b><span>{l}</span></div>)}
        </div>
    );
}
const icsEsc = (t) => String(t || '').replace(/[,;]/g, (c) => `\\${c}`);
const icsHref = (e) => {
    const d = e.date.replace(/-/g, '');
    const nx = new Date(`${e.date}T00:00:00`); nx.setDate(nx.getDate() + 1);
    const n = `${nx.getFullYear()}${String(nx.getMonth() + 1).padStart(2, '0')}${String(nx.getDate()).padStart(2, '0')}`;
    const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${n}`,
        `SUMMARY:${icsEsc(e.title)}`, `LOCATION:${icsEsc(e.location)}`, `DESCRIPTION:${icsEsc(`${e.time} - ${e.summary}`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(txt)}`;
};

/* gallery items: id is optional, description falls back to caption for old data. Rebuilt whenever content changes. */
const buildGallery = () => gallery.items.filter(vis).map((g, i) => ({ ...g, id: g.id || `g${i + 1}`, description: g.description || g.caption || '' }));

/* ---------- top banner (hero): picture, mp4 or YouTube background ---------- */
function Hero({ h }) {
    if (!h || h.enabled === false) return <span id="top" />;
    const type = h.mediaType || 'image';
    const still = type === 'image' ? h.image : (h.videoPoster || h.image);
    return (
        <header id="top" className={`mc-hero mc-hero--${h.height || 'large'} mc-hero--${h.alignment || 'left'}`} style={{ '--ov': (h.overlay ?? 55) / 100 }}>
            <div className="mc-hero-bg">
                <Pic name={still} alt="" eager />
                {type === 'video' && h.video && <video key={h.video} src={h.video} autoPlay={!reduced()} muted loop playsInline poster={resolve(still) || undefined} />}
                {type === 'youtube' && h.youtube && !reduced() && (
                    <div className="mc-hero-yt"><iframe key={h.youtube} title="Background video" tabIndex={-1} allow="autoplay; encrypted-media"
                        src={`https://www.youtube-nocookie.com/embed/${h.youtube}?autoplay=1&mute=1&loop=1&playlist=${h.youtube}&controls=0&playsinline=1&rel=0&modestbranding=1`} /></div>
                )}
                <span className="mc-hero-shade" />
            </div>
            <div className="mc-wrap mc-hero-in">
                {h.eyebrow && <p className="mc-hero-eyebrow">{h.eyebrow}</p>}
                <h2 className="mc-hero-title">{h.title}{h.titleEm && <em>{h.titleEm}</em>}</h2>
                {h.description && <p className="mc-hero-desc">{h.description}</p>}
                {h.buttonLabel && <a className="mc-btn mc-hero-btn" href={h.buttonHref || '#'}>{h.buttonLabel}<Arrow /></a>}
            </div>
        </header>
    );
}

/* ---------- live-preview bridge: ONLY active inside the admin frame (/media?preview=1) ---------- */
const FIELD_SEL = {
    title: 'strong, h3, .mc-ptitle', summary: '.mc-lead-sum, .mc-ncard-sum, .mc-psum, .mc-event-sum, .mc-art-sum',
    image: '.mc-lead-img, .mc-ncard-img, .mc-event-img, .mc-next-img, .mc-gcard-img, .mc-art-img, .mc-post-img',
    category: '.mc-chip, .mc-tag', type: '.mc-chip, .mc-tag', tag: '.mc-tag', album: '.mc-tag',
    date: 'time, .mc-pdate, .mc-date', time: '.mc-where span:first-child', location: '.mc-where span:last-child',
    author: '.mc-art-by', description: '.mc-gcard-desc', text: '.mc-post-text', platform: '.mc-post-top',
    link: '.mc-more-link, .mc-btn', url: '.mc-more-link', readTime: '.mc-meta', duration: '.mc-gdur',
};
const IS_PREVIEW = () => typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(window.location.search).has('preview');
const SYNC = { hero, sections, ticker, news, press, events, gallery, articles, subscribe };
const swap = (t, s) => {
    if (Array.isArray(t)) { t.length = 0; (s || []).forEach((v) => t.push(v)); return; }
    Object.keys(t).forEach((k) => { delete t[k]; });
    Object.assign(t, s);
};

function usePreviewBridge(prepare, onData) {
    const prep = useRef(prepare); prep.current = prepare;
    const upd = useRef(onData); upd.current = onData;
    useEffect(() => {
        if (!IS_PREVIEW()) return undefined;
        const origin = window.location.origin;
        const style = document.createElement('style');
        style.textContent = `html{scroll-padding-top:84px}
.mc-hl-box{position:fixed;z-index:99999;pointer-events:none;opacity:0;border:3px solid #facc15;border-radius:14px;box-shadow:0 0 0 4px rgba(250,204,21,.35),0 0 24px rgba(250,204,21,.55);transition:opacity .25s ease}
.mc-hl-box span{position:absolute;left:-3px;bottom:calc(100% + 8px);max-width:260px;padding:5px 12px;border-radius:999px;background:#facc15;color:#171717;font:800 12px/1.3 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-hl-box.is-below span{bottom:auto;top:calc(100% + 8px)}`;
        document.head.appendChild(style);
        const box = document.createElement('div'); box.className = 'mc-hl-box'; box.innerHTML = '<span></span>';
        document.body.appendChild(box);
        const chip = box.firstChild;

        let target = null; let last = null; let raf = 0;
        const find = (m) => {
            if (m.id) {
                const item = document.querySelector(`[data-mc-item="${window.CSS && CSS.escape ? CSS.escape(m.id) : m.id}"]`);
                if (!item) return null;
                const sel = FIELD_SEL[m.field];
                return (sel && item.querySelector(sel)) || item;
            }
            if (m.selector) return document.querySelector(m.selector);
            return document.getElementById(m.section === 'hero' ? 'top' : m.section);
        };
        const place = () => {
            raf = requestAnimationFrame(place);
            if (target && !document.contains(target) && last) target = find(last); /* React re-created it */
            if (!target || !document.contains(target)) { box.style.opacity = '0'; return; }
            const r = target.getBoundingClientRect(); const padPx = 6;
            box.style.opacity = '1';
            box.style.top = `${r.top - padPx}px`; box.style.left = `${r.left - padPx}px`;
            box.style.width = `${r.width + padPx * 2}px`; box.style.height = `${r.height + padPx * 2}px`;
            box.classList.toggle('is-below', r.top < 44);
        };
        place();

        const focus = (m) => {
            last = m; prep.current(m);
            let tries = 0;
            const go = () => {
                const el = find(m);
                if (!el) { if (tries++ < 25) setTimeout(go, 80); return; }
                target = el; chip.textContent = m.label || '';
                const rv = el.closest('.mc-rv'); if (rv) rv.classList.add('in');
                const tall = el.getBoundingClientRect().height > window.innerHeight * 0.7;
                el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: tall ? 'start' : 'center', inline: 'nearest' });
            };
            setTimeout(go, 60);
        };
        const onMsg = (e) => {
            if (e.origin !== origin) return;
            const m = e.data;
            if (!m || typeof m !== 'object') return;
            if (m.type === 'mc-data' && m.data) { Object.keys(SYNC).forEach((k) => { if (m.data[k]) swap(SYNC[k], m.data[k]); }); upd.current(); }
            else if (m.type === 'mc-focus') focus(m);
            else if (m.type === 'mc-clear') { target = null; last = null; }
        };
        window.addEventListener('message', onMsg);
        window.parent.postMessage({ type: 'mc-ready' }, origin);
        return () => { window.removeEventListener('message', onMsg); cancelAnimationFrame(raf); style.remove(); box.remove(); };
    }, []);
}

/* ==========================================================================
   PAGE
========================================================================== */
export default function MediaCentre() {
    const rootRef = useRef(null);
    const railRef = useRef(null);
    const [activeSection, setActiveSection] = useState(sections[0] && sections[0].id);
    const [showFab, setShowFab] = useState(false);

    const [cat, setCat] = useState('All');
    const [shown, setShown] = useState(6);
    const [story, setStory] = useState(null);
    const [ptype, setPtype] = useState('All');
    const [pq, setPq] = useState('');
    const [popen, setPopen] = useState(press.items[0] ? press.items[0].id : null);
    const [etab, setEtab] = useState('Upcoming');
    const [gf, setGf] = useState('All');
    const [lb, setLb] = useState(null);
    const [gShown, setGShown] = useState(9);
    const [plat, setPlat] = useState('All');
    const [rail, setRail] = useState({ p: 0, canL: false, canR: true });
    const [email, setEmail] = useState('');
    const [sub, setSub] = useState('idle');
    const [rev, setRev] = useState(0); /* bumps when the admin sends new draft data */

    useReveal(rootRef);

    const GALLERY = useMemo(buildGallery, [rev]); // eslint-disable-line react-hooks/exhaustive-deps
    /* heading + intro for each section id (edited in mediaData.js) */
    const HEADS = { news, press, events, gallery, articles, social: { heading: articles.social.title, lede: articles.social.lede } };

    /* admin preview: before the spotlight scrolls to an item, make sure no filter / "load more" / tab hides it */
    usePreviewBridge((m) => {
        setStory(null); setLb(null);
        if (m.section === 'news') { setCat('All'); setShown(999); }
        if (m.section === 'press') { setPtype('All'); setPq(''); if (m.id) setPopen(m.id); }
        if (m.section === 'events' && m.id) { const e = events.items.find((x) => x.id === m.id); if (e) setEtab(e.date >= todayStr() ? 'Upcoming' : 'Past'); }
        if (m.section === 'gallery') { setGf('All'); setGShown(999); }
        if (m.section === 'social') setPlat('All');
    }, () => setRev((r) => r + 1));

    /* scroll: progress bar, active menu item, floating button */
    useEffect(() => {
        const root = rootRef.current;
        let raf = 0;
        const update = () => {
            raf = 0;
            const y = window.scrollY;
            const h = root.scrollHeight - window.innerHeight;
            root.style.setProperty('--progress', h > 0 ? Math.min(1, Math.max(0, y / h)).toFixed(4) : 0);
            setShowFab(y > 720 && y < h - 700);
            const line = window.innerHeight * 0.35;
            let cur = sections[0] && sections[0].id;
            sections.forEach((s) => {
                const el = document.getElementById(s.id);
                if (el && el.getBoundingClientRect().top <= line) cur = s.id;
            });
            setActiveSection(cur);
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
    }, []);

    useEffect(() => {
        const a = rootRef.current.querySelector('.mc-subnav a.is-active');
        const box = rootRef.current.querySelector('.mc-subnav-scroll');
        if (a && box) box.scrollTo({ left: a.offsetLeft - box.clientWidth / 2 + a.clientWidth / 2, behavior: 'smooth' });
    }, [activeSection]);

    const goTo = useCallback((id) => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }, []);

    /* pointer effect: card spotlight */
    const onMove = useCallback((e) => {
        const t = e.target;
        if (!t.closest || reduced()) return;
        const sp = t.closest('.mc-spot');
        if (sp) { const r = sp.getBoundingClientRect(); sp.style.setProperty('--mx', `${e.clientX - r.left}px`); sp.style.setProperty('--my', `${e.clientY - r.top}px`); }
    }, []);

    /* ---------- derived data (hidden items removed; refreshes when the admin sends a draft) ---------- */
    /* eslint-disable react-hooks/exhaustive-deps */
    const newsSorted = useMemo(() => news.items.filter(vis).sort((a, b) => b.date.localeCompare(a.date)), [rev]);
    const newsList = useMemo(() => newsSorted.filter((n) => cat === 'All' || n.category === cat), [newsSorted, cat]);
    const lead = newsList.find((n) => n.featured) || newsList[0];
    const rest = newsList.filter((n) => n !== lead);
    const newsCounts = useMemo(() => {
        const c = { All: news.items.filter(vis).length };
        news.items.filter(vis).forEach((n) => { c[n.category] = (c[n.category] || 0) + 1; });
        return c;
    }, [rev]);

    const pressList = useMemo(() => {
        const q = pq.trim().toLowerCase();
        return press.items.filter(vis).sort((a, b) => b.date.localeCompare(a.date))
            .filter((p) => (ptype === 'All' || p.type === ptype) && (!q || `${p.title} ${p.summary}`.toLowerCase().includes(q)));
    }, [ptype, pq, rev]);

    const today = todayStr();
    const upcoming = useMemo(() => events.items.filter(vis).filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)), [today, rev]);
    const past = useMemo(() => events.items.filter(vis).filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date)), [today, rev]);
    /* eslint-enable react-hooks/exhaustive-deps */
    const evList = etab === 'Upcoming' ? upcoming : past;
    const nextEv = upcoming[0];

    const photos = GALLERY.filter((g) => g.type === 'photo');
    const films = GALLERY.filter((g) => g.type === 'video');
    const albums = [...new Set(photos.map((g) => g.album))];
    const gFilters = ['All', 'Photos', 'Videos', ...albums];
    const gCounts = { All: GALLERY.length, Photos: photos.length, Videos: films.length };
    albums.forEach((a) => { gCounts[a] = photos.filter((g) => g.album === a).length; });
    const gList = GALLERY.filter((g) => gf === 'All' || (gf === 'Photos' && g.type === 'photo') || (gf === 'Videos' && g.type === 'video') || g.album === gf);

    const platforms = ['All', ...articles.social.platforms.map((p) => p.name)];
    const posts = articles.social.posts.filter((p) => vis(p) && (plat === 'All' || p.platform === plat));

    /* ---------- articles rail ---------- */
    const measureRail = useCallback(() => {
        const el = railRef.current;
        if (!el) return;
        const max = el.scrollWidth - el.clientWidth;
        setRail({ p: max > 0 ? el.scrollLeft / max : 0, canL: el.scrollLeft > 4, canR: el.scrollLeft < max - 4 });
    }, []);
    useEffect(() => { measureRail(); window.addEventListener('resize', measureRail); return () => window.removeEventListener('resize', measureRail); }, [measureRail]);
    const slide = (d) => { const el = railRef.current; if (el) el.scrollBy({ left: d * Math.min(el.clientWidth * 0.8, 420), behavior: 'smooth' }); };
    const drag = useRef(null);
    const onRailDown = (e) => { if (e.pointerType === 'mouse' && railRef.current) drag.current = { x: e.clientX, l: railRef.current.scrollLeft, moved: false }; };
    const onRailMove = (e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 4) d.moved = true; railRef.current.scrollLeft = d.l - dx; };
    const onRailUp = () => { setTimeout(() => { drag.current = null; }, 0); };
    const onRailClick = (e) => { if (drag.current && drag.current.moved) e.preventDefault(); };

    /* ---------- subscribe ---------- */
    const submit = async (e) => {
        e.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setSub('error'); return; }
        setSub('loading');
        try {
            if (subscribe.endpoint) {
                const r = await fetch(subscribe.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
                if (!r.ok) throw new Error('failed');
            } else { await new Promise((res) => setTimeout(res, 700)); }
            setSub('done'); setEmail('');
        } catch (err) { setSub('fail'); }
    };

    const storyIndex = story ? newsList.findIndex((n) => n.id === story) : -1;

    /* ==================== SECTION BODIES (key = section id in mediaData.js) ==================== */
    const bodies = {
        news: () => (
            <>
                <Filters items={news.categories} value={cat} onChange={(c) => { setCat(c); setShown(6); }} counts={newsCounts} label="News categories" />
                <div className="mc-news" key={cat}>
                    {lead && (
                        <button className="mc-lead mc-rv" data-mc-item={lead.id} onClick={() => setStory(lead.id)}>
                            <span className="mc-lead-img"><Pic name={lead.image} alt={lead.title} eager /><span className="mc-tag">Latest</span></span>
                            <span className="mc-lead-body">
                                <span className="mc-meta"><span className="mc-chip">{lead.category}</span><time>{fmt(lead.date)}</time><span>{lead.readTime} min read</span></span>
                                <strong>{lead.title}</strong>
                                <span className="mc-lead-sum">{lead.summary}</span>
                                <span className="mc-more-link">Read story<Arrow /></span>
                            </span>
                        </button>
                    )}
                    <div className="mc-ncards">
                        {rest.slice(0, shown).map((n, i) => (
                            <button className="mc-ncard mc-rv" data-mc-item={n.id} style={D(i % 4)} key={n.id} onClick={() => setStory(n.id)}>
                                <span className="mc-ncard-img"><Pic name={n.image} alt={n.title} /><span className="mc-tag">{n.category}</span></span>
                                <span className="mc-ncard-body">
                                    <span className="mc-meta"><time>{fmt(n.date)}</time><span>{n.readTime} min</span></span>
                                    <strong>{n.title}</strong>
                                    <span className="mc-ncard-sum">{n.summary}</span>
                                    <span className="mc-more-link">Read<Arrow /></span>
                                </span>
                            </button>
                        ))}
                    </div>
                    {newsList.length === 0 && <p className="mc-empty">No stories in this category yet.</p>}
                    {rest.length > shown && <div className="mc-center"><button className="mc-btn mc-btn--dark" onClick={() => setShown(shown + 6)}>Load more stories<Arrow /></button></div>}
                </div>
            </>
        ),

        press: () => (
            <div className="mc-press">
                <div className="mc-press-main">
                    <div className="mc-press-tools">
                        <Filters items={press.types} value={ptype} onChange={setPtype} label="Release types" />
                        <label className="mc-search mc-rv">
                            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16 16l5 5" stroke="currentColor" strokeWidth="2" /></svg>
                            <input type="search" value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Search releases" aria-label="Search press releases" />
                        </label>
                    </div>
                    <p className="mc-count-line">{pressList.length} {pressList.length === 1 ? 'release' : 'releases'}</p>
                    <ul className="mc-prows" key={`${ptype}${pq}`}>
                        {pressList.map((p, i) => {
                            const on = popen === p.id;
                            return (
                                <li key={p.id} className="mc-rv" data-mc-item={p.id} style={D(i)}>
                                    <div className={`mc-prow ${on ? 'is-on' : ''}`}>
                                        <button className="mc-prow-h" onClick={() => setPopen(on ? null : p.id)} aria-expanded={on}>
                                            <span className="mc-pdate"><b>{fmt(p.date, { day: '2-digit' })}</b><span>{fmt(p.date, { month: 'short', year: 'numeric' })}</span></span>
                                            <span className="mc-ptitle">{p.title}</span>
                                            <span className="mc-chip mc-chip--line mc-ptype">{p.type}</span>
                                            <span className="mc-pcaret" aria-hidden="true" />
                                        </button>
                                        <div className="mc-pbody"><div>
                                            <p className="mc-psum">{p.summary}</p>
                                        </div></div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    {pressList.length === 0 && <p className="mc-empty">No releases match your search.</p>}
                </div>
                <aside className="mc-kit mc-spot mc-rv" style={D(2)}>
                    <h3>{press.kit.title}</h3>
                    <p>{press.kit.text}</p>
                    <ul className="mc-ticks">{press.kit.items.map((k) => <li key={k}>{k}</li>)}</ul>
                    <a className="mc-btn mc-btn--dark" href={`mailto:${press.contact.email}`}>{press.kit.button}<Arrow /></a>
                    <div className="mc-kit-contact">
                        <span>{press.contact.label}</span>
                        <strong>{press.contact.name}</strong>
                        <a href={`mailto:${press.contact.email}`}>{press.contact.email}</a>
                    </div>
                </aside>
            </div>
        ),

        events: () => (
            <>
                {nextEv && (
                    <article className="mc-next mc-rv" data-mc-item={nextEv.id}>
                        <div className="mc-next-img"><Pic name={nextEv.image} alt={nextEv.title} /><span className="mc-tag">Next event</span></div>
                        <div className="mc-next-body">
                            <p className="mc-meta"><span className="mc-chip">{nextEv.type}</span><time>{fmt(nextEv.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</time></p>
                            <h3>{nextEv.title}</h3>
                            <p>{nextEv.summary}</p>
                            <p className="mc-where"><span>{nextEv.time}</span><span>{nextEv.location}</span></p>
                            <Countdown date={nextEv.date} />
                            <div className="mc-next-btns">
                                {nextEv.link && <a className="mc-btn" href={nextEv.link}>Register interest<Arrow /></a>}
                                <a className="mc-btn mc-btn--ghost" href={icsHref(nextEv)} download={`${nextEv.id}.ics`}>Add to calendar</a>
                            </div>
                        </div>
                    </article>
                )}
                <div className="mc-tabs mc-rv" role="tablist" aria-label="Event timeline">
                    {[['Upcoming', upcoming.length], ['Past', past.length]].map(([t, c]) => (
                        <button key={t} role="tab" aria-selected={etab === t} className={etab === t ? 'is-on' : ''} onClick={() => setEtab(t)}>{t}<sup>{c}</sup></button>
                    ))}
                </div>
                <div className="mc-events" key={etab}>
                    {evList.map((e, i) => (
                        <article className="mc-event mc-rv" data-mc-item={e.id} style={D(i % 4)} key={e.id}>
                            <div className="mc-event-img"><Pic name={e.image} alt={e.title} />
                                <span className="mc-date"><b>{fmt(e.date, { day: '2-digit' })}</b><span>{fmt(e.date, { month: 'short' })}</span></span>
                            </div>
                            <div className="mc-event-body">
                                <p className="mc-meta"><span className="mc-chip">{e.type}</span><span>{fmt(e.date, { year: 'numeric' })}</span></p>
                                <h3>{e.title}</h3>
                                <p className="mc-event-sum">{e.summary}</p>
                                <p className="mc-where"><span>{e.time}</span><span>{e.location}</span></p>
                                {etab === 'Upcoming' && e.link && <a className="mc-more-link" href={e.link}>Details<Arrow /></a>}
                                {etab === 'Past' && <a className="mc-more-link" href="#gallery" onClick={(ev) => { ev.preventDefault(); goTo('gallery'); }}>See photos<Arrow /></a>}
                            </div>
                        </article>
                    ))}
                    {evList.length === 0 && <p className="mc-empty">Nothing here yet.</p>}
                </div>
            </>
        ),

        gallery: () => (
            <>
                <Filters items={gFilters} value={gf} onChange={(f) => { setGf(f); setGShown(9); }} counts={gCounts} label="Gallery filters" />
                <div className="mc-gal" key={gf}>
                    {gList.slice(0, gShown).map((g, i) => (
                        <button key={g.id} data-mc-item={g.id} className={`mc-gcard mc-rv ${i === 0 && gf === 'All' ? 'mc-gcard--lead' : ''}`} style={D(i % 3)} onClick={() => setLb(i)}>
                            <span className="mc-gcard-img">
                                <Pic name={g.image} alt={g.title} eager={i < 3} />
                                <span className="mc-tag">{kindLabel(g)}</span>
                                {g.type === 'video' && <span className="mc-gplay"><PlayIcon /></span>}
                                {g.type === 'video' && g.duration && <span className="mc-gdur">{g.duration}</span>}
                            </span>
                            <span className="mc-gcard-body">
                                <strong>{g.title}</strong>
                                <span className="mc-gcard-desc">{g.description}</span>
                                <span className="mc-more-link">{g.type === 'video' ? 'Watch' : 'View full size'}<Arrow /></span>
                            </span>
                        </button>
                    ))}
                </div>
                {gList.length === 0 && <p className="mc-empty">Nothing in this album yet.</p>}
                {gList.length > gShown && <div className="mc-center"><button className="mc-btn mc-btn--dark" onClick={() => setGShown(gShown + 9)}>Show more ({gList.length - gShown} left)<Arrow /></button></div>}
            </>
        ),

        articles: () => (
            <>
                <div className="mc-railwrap mc-rv">
                    <div className="mc-rail" ref={railRef} onScroll={measureRail} onPointerDown={onRailDown} onPointerMove={onRailMove}
                        onPointerUp={onRailUp} onPointerLeave={onRailUp} onClickCapture={onRailClick} tabIndex={0} aria-label="Articles">
                        {articles.items.filter(vis).map((a, i) => (
                            <a className="mc-art-card" data-mc-item={a.id} href={a.link} key={a.id} draggable={false}>
                                <span className="mc-art-img"><Pic name={a.image} alt={a.title} /><span className="mc-tag">{a.tag}</span><span className="mc-art-n">{pad(i)}</span></span>
                                <span className="mc-art-body">
                                    <span className="mc-meta"><time>{fmt(a.date)}</time><span>{a.readTime} min read</span></span>
                                    <strong>{a.title}</strong>
                                    <span className="mc-art-sum">{a.summary}</span>
                                    <span className="mc-art-by">By {a.author}<Arrow /></span>
                                </span>
                            </a>
                        ))}
                    </div>
                    <div className="mc-rail-ctl">
                        <div className="mc-rail-bar" aria-hidden="true"><span style={{ transform: `scaleX(${0.18 + rail.p * 0.82})` }} /></div>
                        <div className="mc-rail-btns">
                            <button onClick={() => slide(-1)} disabled={!rail.canL} aria-label="Previous articles"><Chevron dir="left" /></button>
                            <button onClick={() => slide(1)} disabled={!rail.canR} aria-label="Next articles"><Chevron /></button>
                        </div>
                    </div>
                </div>

            </>
        ),

        social: () => (
            <>
                <ul className="mc-follow">
                    {articles.social.platforms.map((p, i) => (
                        <li key={p.name} className="mc-rv" style={D(i)}>
                            <a className="mc-fol" href={p.url} target="_blank" rel="noreferrer">
                                <span className="mc-ic">{p.name.charAt(0)}</span>
                                <span className="mc-fol-t"><b>{p.name}</b><span>{p.handle}</span></span>
                                <Arrow />
                            </a>
                        </li>
                    ))}
                </ul>
                <Filters items={platforms} value={plat} onChange={setPlat} label="Social platforms" />
                <div className="mc-wall" key={plat}>
                    {posts.map((p, i) => (
                        <a className="mc-post mc-spot mc-rv" data-mc-item={p.id} style={D(i % 3)} href={p.url} target="_blank" rel="noreferrer" key={p.id}>
                            <span className="mc-post-top"><span className="mc-ic mc-ic--sm">{p.platform.charAt(0)}</span><b>{p.platform}</b><time>{fmt(p.date)}</time></span>
                            {p.image && <span className="mc-post-img"><Pic name={p.image} alt="" /></span>}
                            <span className="mc-post-text">{withTags(p.text)}</span>
                            <span className="mc-more-link">View post<Arrow /></span>
                        </a>
                    ))}
                </div>
                {posts.length === 0 && <p className="mc-empty">No posts from this platform yet.</p>}
            </>
        ),
    };

    const visible = sections.filter((s) => bodies[s.id]);

    return (
        <div className="mc" ref={rootRef} onMouseMove={onMove} aria-label={page.title}>

            <h1 className="mc-sr">{page.title}</h1>

            {/* ===================== TOP BANNER (hero) ===================== */}
            <Hero h={hero} />

            {/* ===================== STICKY MENU ===================== */}
            <nav className="mc-subnav" aria-label="Media Centre sections">
                <div className="mc-wrap mc-subnav-scroll">
                    <ul>
                        {visible.map((s) => (
                            <li key={s.id}>
                                <a href={`#${s.id}`} className={activeSection === s.id ? 'is-active' : ''} aria-current={activeSection === s.id ? 'true' : undefined}
                                    onClick={(e) => { e.preventDefault(); goTo(s.id); }}>{s.label}</a>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="mc-progress" aria-hidden="true"><span /></div>
            </nav>

            {/* ===================== TICKER ===================== */}
            <div className="mc-ticker" aria-hidden="true">
                <div className="mc-ticker-track">
                    {[0, 1].map((k) => <ul key={k}>{ticker.map((t) => <li key={t + k}>{t}</li>)}</ul>)}
                </div>
            </div>

            {/* ===================== SECTIONS (from mediaData.js) ===================== */}
            {visible.map((s, i) => {
                const h = HEADS[s.id] || {};
                return (
                    <section key={s.id} id={s.id} className={`mc-sec ${TONES[s.tone] || TONES.light}`}>
                        <div className="mc-wrap">
                            <header className="mc-head">
                                <p className="mc-kicker mc-rv"><span>{pad(i)}</span>{s.label}</p>
                                <h2 className="mc-h mc-rv" style={D(1)}>{h.heading || s.label}</h2>
                                {h.lede && <p className="mc-lede mc-rv" style={D(2)}>{h.lede}</p>}
                            </header>
                            {bodies[s.id]()}
                        </div>
                    </section>
                );
            })}

            {/* ===================== SUBSCRIBE ===================== */}
            {subscribe.enabled !== false && (
                <section className="mc-sec mc-dark mc-cta" id="subscribe">
                    <div className="mc-wrap mc-cta-in">
                        <div>
                            <h2 className="mc-h mc-rv">{subscribe.heading}</h2>
                            <p className="mc-lede mc-rv" style={D(1)}>{subscribe.text}</p>
                        </div>
                        <form className="mc-form mc-rv" style={D(2)} onSubmit={submit} noValidate>
                            {sub === 'done' ? (
                                <p className="mc-form-ok" role="status"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 12l6 6L20 6" fill="none" stroke="currentColor" strokeWidth="3" /></svg>{subscribe.success}</p>
                            ) : (
                                <>
                                    <div className="mc-form-row">
                                        <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); if (sub !== 'idle') setSub('idle'); }}
                                            placeholder={subscribe.placeholder} aria-label="Email address" aria-invalid={sub === 'error'} />
                                        <button className="mc-btn mc-btn--dark" type="submit" disabled={sub === 'loading'}>{sub === 'loading' ? 'Sending…' : subscribe.button}<Arrow /></button>
                                    </div>
                                    <p className={`mc-form-note ${sub === 'error' || sub === 'fail' ? 'is-bad' : ''}`} role="status">
                                        {sub === 'error' ? subscribe.error : sub === 'fail' ? 'Something went wrong. Please try again.' : subscribe.note}
                                    </p>
                                </>
                            )}
                            <div className="mc-cta-links">
                                <a href={links.opportunities}>See opportunities</a>
                                <a href={links.innovation}>Innovation</a>
                                <a href={links.contact}>Contact us</a>
                            </div>
                        </form>
                    </div>
                </section>
            )}

            {visible[0] && (
                <div className={`mc-fab ${showFab ? 'is-on' : ''}`}>
                    <a className="mc-btn mc-btn--sm" href="#top" tabIndex={showFab ? 0 : -1} onClick={(e) => { e.preventDefault(); goTo('top'); }}>Back to top<Arrow /></a>
                </div>
            )}

            {story && storyIndex > -1 && <Story list={newsList} index={storyIndex} onIndex={(i) => setStory(newsList[i].id)} onClose={() => setStory(null)} />}
            {lb !== null && gList[lb] && <Lightbox list={gList} index={lb} onIndex={setLb} onClose={() => setLb(null)} />}
        </div>
    );
}
