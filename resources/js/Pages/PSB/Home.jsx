import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import '../../../css/PSB-css/psb-home.css';
import videobg from '../../videos/bg-video2.mp4';
import * as D from '../../data/PSB-data/homeData';
import PsbLoader from '../../Components/PSB-Components/PsbLoader';

/* Content lives in homeData.js. This file = design + motion only.
   The Home page is a HUB: only the hero has its own content. Every other section is a short teaser
   that links to the page that owns the full story (routes and buttons are listed in homeData.js).
   DESIGN: black / white / yellow, each scene sets its own ink colour (dark / light / yellow). */

const THEME = { hero: 'dark', activity: 'dark', explore: 'light', paths: 'dark', status: 'yellow', news: 'dark', events: 'light', gallery: 'dark', partners: 'light', apply: 'yellow' };
const on = (l = []) => l.filter((x) => x.active !== false);
const EASE = [0.16, 1, 0.3, 1];
const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
const pad = (n) => String(n).padStart(2, '0');
const isExt = (h = '') => /^https?:\/\//i.test(h);
const TotalCtx = createContext(10);

/* ONE place that decides what a link does:
   '#id' scrolls on this page, 'https://…' opens a new tab, anything else is another page. */
const goTo = (href) => {
    if (!href) return;
    if (href.startsWith('#')) return go(href.slice(1));
    if (isExt(href)) { window.open(href, '_blank', 'noopener'); return; }
    router.visit(href);
};

/* real <a> (right-click, open in new tab, SEO) that still navigates without a full reload */
const A = ({ href, children, className = '', ...rest }) => (
    <a
        href={href || undefined}
        className={className}
        {...(isExt(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        {...rest}
        onClick={(e) => {
            if (!href || isExt(href) || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            goTo(href);
        }}
    >
        {children}
    </a>
);

const useNarrow = (q = '(max-width: 900px)') => {
    const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
    useEffect(() => {
        const mq = window.matchMedia(q), f = () => setM(mq.matches);
        f();
        mq.addEventListener('change', f);
        return () => mq.removeEventListener('change', f);
    }, [q]);
    return m;
};

/* ---------- icons ---------- */
const Ic = ({ d, size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const IcArrow = (p) => <Ic d="M5 12h14M13 6l6 6-6 6" {...p} />;
const IcCheck = (p) => <Ic d="M5 12.5l4.5 4.5L19 7.5" {...p} />;
const IcDown = (p) => <Ic d="M12 5v14M6 13l6 6 6-6" {...p} />;

/* ---------- building blocks ---------- */
const R = ({ children, d = 0, x = 0, className = '' }) => {
    const rm = useReducedMotion();
    return (
        <motion.div className={className} initial={rm ? false : { opacity: 0, y: 36, x }} whileInView={{ opacity: 1, y: 0, x: 0 }}
            viewport={{ once: true, margin: '-6% 0px' }} transition={{ duration: 0.9, delay: d, ease: EASE }}>{children}</motion.div>
    );
};

/* masked word-by-word headline; *word* becomes the highlighted "second voice" */
const Words = ({ text, d = 0 }) => {
    const rm = useReducedMotion();
    let n = 0;
    return text.split('*').map((part, k) => {
        const ws = part.split(' ').filter(Boolean), hl = k % 2 === 1;
        return ws.map((w, j) => {
            const i = n++, glued = hl && j < ws.length - 1, t0 = d + i * 0.06;
            const cls = hl ? `p-hl${j === 0 ? ' p-hl-s' : ''}${j === ws.length - 1 ? ' p-hl-e' : ''}` : '';
            const hide = { y: '125%', rotate: 3, ...(hl && { backgroundSize: '0% 100%' }) };
            const show = { y: 0, rotate: 0, ...(hl && { backgroundSize: '100% 100%' }),
                transition: { duration: 1, delay: t0, ease: EASE, backgroundSize: { duration: 0.7, delay: t0 + 0.55, ease: EASE } } };
            return (
                <Fragment key={`${k}-${i}`}>
                    <motion.span className={`p-mask${glued ? ' p-mask-g' : ''}`} initial={rm ? false : 'hide'} whileInView="show" viewport={{ once: true }}>
                        <motion.span className={cls} variants={{ hide, show }}>{w}{glued ? '\u00A0' : ''}</motion.span>
                    </motion.span>
                    {!glued && ' '}
                </Fragment>
            );
        });
    });
};

function Img({ img, className = '', par = 0 }) {
    const ref = useRef(null), rm = useReducedMotion(), [bad, setBad] = useState(false);
    const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
    const y = useTransform(scrollYProgress, [0, 1], [`-${par}%`, `${par}%`]);
    return (
        <motion.div ref={ref} className={`p-img ${className}`} initial={rm ? false : { clipPath: 'inset(100% 0 0 0)' }} whileInView={{ clipPath: 'inset(0% 0 0 0)' }}
            viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }}>
            {!bad && img?.src && <motion.img src={img.src} alt={img.alt || ''} loading="lazy" onError={() => setBad(true)} style={par && !rm ? { y, scale: 1 + par / 40 } : undefined} />}
        </motion.div>
    );
}

function Count({ to, prefix = '', suffix = '', dec = 0 }) {
    const ref = useRef(null), [v, setV] = useState(0), rm = useReducedMotion();
    useEffect(() => {
        if (rm) { setV(to); return undefined; }
        const io = new IntersectionObserver(([e]) => {
            if (!e.isIntersecting) return;
            io.disconnect();
            const t0 = performance.now();
            const step = (t) => { const p = Math.min(1, (t - t0) / 1800); setV(to * (1 - (1 - p) ** 4)); if (p < 1) requestAnimationFrame(step); };
            requestAnimationFrame(step);
        }, { threshold: 0.5 });
        if (ref.current) io.observe(ref.current);
        return () => io.disconnect();
    }, [to, rm]);
    return <span ref={ref}>{prefix}{v.toFixed(dec)}{suffix}</span>;
}

/* pill button. Give it `href` (see homeData.js buttons) or your own onClick.
   variant: yellow | ghost | dark | light.  `still` switches the magnetic pull off. */
function Btn({ children, href, onClick, ghost, variant, small, still }) {
    const rm = useReducedMotion(), mag = !rm && !still;
    const x = useMotionValue(0), y = useMotionValue(0);
    const sx = useSpring(x, { stiffness: 220, damping: 16 }), sy = useSpring(y, { stiffness: 220, damping: 16 });
    const v = variant || (ghost ? 'ghost' : 'yellow');
    return (
        <motion.button type="button" className={`p-btn p-b-${v} ${small ? 'p-b-sm' : ''}`} style={mag ? { x: sx, y: sy } : undefined} whileTap={{ scale: 0.97 }}
            onMouseMove={mag ? (e) => { const r = e.currentTarget.getBoundingClientRect(); x.set((e.clientX - r.left - r.width / 2) * 0.2); y.set((e.clientY - r.top - r.height / 2) * 0.3); } : undefined}
            onMouseLeave={mag ? () => { x.set(0); y.set(0); } : undefined} onClick={onClick || (() => goTo(href))}>
            <i className="p-ico"><IcArrow size={14} /></i><span>{children}</span>
        </motion.button>
    );
}

/* a "see all" row used under news / events / gallery / partners / status */
const More = ({ btn, variant = 'light' }) => (btn?.href ? <R d={0.2} className="hm-more"><Btn variant={variant} href={btn.href}>{btn.label}</Btn></R> : null);

const Marquee = ({ children, rev }) => (
    <div className={`p-marq ${rev ? 'p-rev' : ''}`} aria-hidden="true"><div className="p-marq-t">{children}{children}</div></div>
);

const Sec = ({ id, children, className = '' }) => (
    <section id={id} data-sec={id} className={`p-sec p-s-${THEME[id]} ${className}`}>
        <div className="p-orb p-o1" /><div className="p-orb p-o2" /><div className="p-grain" />
        <div className="p-wrap">{children}</div>
    </section>
);

const Head = ({ n, kicker, title, lede, id }) => {
    const total = useContext(TotalCtx);
    return (
        <header className="p-head">
            <R className="p-eyebrow"><i />{kicker || D.labels[id]}<em>{pad(n)}<s>/{pad(total)}</s></em></R>
            <h2><Words text={title} /></h2>
            {lede && <R d={0.2} className="p-lede">{lede}</R>}
        </header>
    );
};

/* top bar: all sections as a word nav; flips light/dark with the scene behind it */
function Hud({ order, active }) {
    const rail = useRef(null);
    useEffect(() => {
        const box = rail.current, el = box?.querySelector('.p-on');
        if (el) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    }, [active]);
    return (
        <header className="p-hud">
            <nav className="p-nav" ref={rail} aria-label="Page sections">
                {order.map((k) => (
                    <button type="button" key={k} className={`${k === active ? 'p-on' : ''} ${k === 'apply' ? 'p-nav-cta' : ''}`} aria-current={k === active ? 'true' : undefined} onClick={() => go(k)}>{D.nav?.[k] || D.labels[k]}</button>
                ))}
            </nav>
        </header>
    );
}

/* ==========================================================
   1. HERO (the only section with its own content)
   ========================================================== */
const LOAD = 2.3; /* seconds: wait for PsbLoader to finish before animating in */

function Hero() {
    const h = D.hero, ref = useRef(null), rm = useReducedMotion();
    const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end start'] });
    const vScale = useTransform(p, [0, 1], [1.04, 1.18]);
    const mainY = useTransform(p, [0, 1], ['0%', '-10%']);
    const mainO = useTransform(p, [0.1, 0.75], [1, 0]);
    const tick = h.ticker?.length ? h.ticker : [h.slogan].filter(Boolean);
    return (
        <>
            <section id="hero" data-sec="hero" ref={ref} className="p-sec p-s-dark ph">
                <motion.div className="ph-bg" style={rm ? undefined : { scale: vScale }} aria-hidden="true">
                    <video autoPlay={!rm} muted loop playsInline preload="auto"><source src={videobg} type="video/mp4" /></video>
                    <div className="ph-mono" /><div className="ph-halftone" /><div className="ph-shade" /><div className="ph-glow" />
                </motion.div>

                <div className="p-wrap ph-wrap">
                    <motion.div className="ph-main" style={rm ? undefined : { y: mainY, opacity: mainO }}>
                        <div className="ph-left">
                            <h1 className="ph-h1"><Words text={h.title} d={LOAD + 0.15} /></h1>
                            <R d={LOAD + 0.5} className="ph-lede">{h.lede}</R>
                            <R d={LOAD + 0.7} className="ph-cta">
                                <Btn still href={h.primaryCta.href}>{h.primaryCta.label}</Btn>
                                <Btn still href={h.secondaryCta.href} ghost>{h.secondaryCta.label}</Btn>
                            </R>
                        </div>
                    </motion.div>

                    <R d={LOAD + 1} className="ph-stats">
                        {h.stats.map((s) => <div key={s.label}><strong><Count {...s} /></strong><span>{s.label}</span></div>)}
                    </R>
                    <span className="ph-cue" aria-hidden="true" />
                </div>
            </section>
            {tick.length > 0 && (
                <div className="p-ticker">
                    <Marquee>{Array.from({ length: 4 }, (_, g) => tick.map((t) => <span key={`${g}-${t}`}>{t}<i>✦</i></span>))}</Marquee>
                </div>
            )}
            <div className="p-divider" aria-hidden="true" />
        </>
    );
}

/* ==========================================================
   2. CURRENT ACTIVITY: spine slider (scroll-driven), each slide can carry a link button
   ========================================================== */
const SPINE = 37;
const STEP_VH = 85;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => v * v * (3 - 2 * v);

function Slide({ t, k, src, hidden }) {
    const opacity = useTransform(t, (v) => clamp01(1.5 - Math.abs(v - k) * 2.2));
    const scale = useTransform(t, (v) => 1 + Math.min(1, Math.abs(v - k)) * 0.05);
    return (
        <motion.div className="sp-slide" style={{ opacity, scale }} aria-hidden={hidden}>
            {src && <img src={src} alt="" draggable={false} loading={k ? 'lazy' : 'eager'} />}
        </motion.div>
    );
}

function Tick({ t, i, span, slide, title, on: isOn, go: onGo }) {
    const f = (v) => (v / span) * (SPINE - 1);
    const g = (v) => Math.exp(-((i - f(v)) ** 2) / (2 * 3.2 ** 2));
    const width = useTransform(t, (v) => `${16 + g(v) * 84}%`);
    const height = useTransform(t, (v) => `${slide != null ? 3 + g(v) * 7 : 2 + g(v) * 6}px`);
    const color = useTransform(t, (v) => (g(v) > 0.45 ? '#ffd400' : slide != null ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.4)'));
    const bar = <motion.i className="sp-bar" style={{ width, height, color }} />;
    if (slide == null) return <div className="sp-t">{bar}</div>;
    return (
        <button type="button" className={`sp-t sp-m ${isOn ? 'p-on' : ''}`} onClick={() => onGo(slide)} aria-label={`Go to slide ${slide + 1}: ${title}`} aria-current={isOn ? 'true' : undefined}>
            <b>{pad(slide + 1)}</b>{bar}
        </button>
    );
}

function SpineCopy({ t, k, it }) {
    const opacity = useTransform(t, (v) => clamp01(1 - Math.abs(v - k) * 2.4));
    const y = useTransform(t, (v) => (v - k) * -46);
    const pointerEvents = useTransform(t, (v) => (Math.abs(v - k) < 0.45 ? 'auto' : 'none'));
    return (
        <motion.div className="sp-copy" style={{ opacity, y, pointerEvents }}>
            {it.tag && <span className={`p-badge p-${it.status}`}><i />{it.tag}</span>}
            {it.title && <h3>{it.title}</h3>}
            {it.text && <p>{it.text}</p>}
            {it.date && <div className="p-meta"><span>{it.date}</span></div>}
            {it.link?.href && <A className="sp-link" href={it.link.href}>{it.link.label}<IcArrow size={13} /></A>}
        </motion.div>
    );
}

function SpineSlider({ items, label }) {
    const trackRef = useRef(null), n = items.length, span = Math.max(1, n - 1);
    const [act, setAct] = useState(0);
    const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });
    const raw = useTransform(scrollYProgress, (p) => { const r = p * span, k = Math.min(Math.floor(r), span - 1); return k + smooth(clamp01((r - k - 0.22) / 0.56)); });
    const t = useSpring(raw, { stiffness: 150, damping: 30, mass: 0.4 });
    useMotionValueEvent(t, 'change', (v) => setAct(Math.round(v)));
    const lineTop = useTransform(t, (v) => `${((((v / span) * (SPINE - 1)) + 0.5) / SPINE) * 100}%`);
    const markers = useMemo(() => Object.fromEntries(items.map((_, k) => [Math.round((k / span) * (SPINE - 1)), k])), [items, span]);

    const goToSlide = (k) => {
        const el = trackRef.current; if (!el) return;
        const top = el.getBoundingClientRect().top + window.scrollY, max = el.offsetHeight - window.innerHeight;
        window.scrollTo({ top: top + (k / span) * max, behavior: 'smooth' });
    };
    const skip = () => { const el = trackRef.current; if (el) window.scrollTo({ top: el.getBoundingClientRect().bottom + window.scrollY, behavior: 'smooth' }); };
    const next = items[act + 1];

    return (
        <div ref={trackRef} className="sp" style={{ height: `calc(100svh + ${span * STEP_VH}vh)` }} role="region" aria-roledescription="carousel" aria-label={label}>
            <div className="sp-stage">
                <div className="sp-rail">
                    <div className="sp-ticks">
                        {Array.from({ length: SPINE }, (_, i) => (
                            <Tick key={i} t={t} i={i} span={span} slide={markers[i]} title={items[markers[i]]?.title || `Slide ${markers[i] + 1}`} on={markers[i] === act} go={goToSlide} />
                        ))}
                        <motion.i className="sp-line" style={{ top: lineTop }} aria-hidden="true" />
                    </div>
                    <button type="button" className="sp-skip" onClick={skip} aria-label="Skip the slides and continue down the page">Skip<IcDown size={13} /></button>
                </div>

                <div className="sp-view" aria-live="polite">
                    <div className="sp-img">
                        {items.map((it, k) => <Slide key={k} t={t} k={k} src={it.image?.src} hidden={k !== act} />)}
                    </div>
                    <div className="sp-copies">{items.map((it, k) => (it.tag || it.title || it.text || it.date) && <SpineCopy key={k} t={t} k={k} it={it} />)}</div>
                    <div className="sp-ctrl">
                        <span className="sp-count"><b>{pad(act + 1)}</b>/{pad(n)}</span>
                        <button type="button" onClick={() => goToSlide(Math.max(0, act - 1))} disabled={act === 0} aria-label="Previous slide">‹</button>
                        <button type="button" onClick={() => goToSlide(Math.min(span, act + 1))} disabled={act === span} aria-label="Next slide">›</button>
                        <span className="sp-next">{next ? <><small>Next</small>{next.title || `Slide ${act + 2}`}</> : <small>Last slide</small>}</span>
                    </div>
                    <p className="sp-hint" aria-hidden="true"><IcDown size={13} />Scroll to change slide</p>
                </div>
            </div>
        </div>
    );
}

function SpineFlat({ items }) {
    return (
        <div className="sp-flat">
            {items.map((it, k) => (
                <article className="sp-card" key={k}>
                    <Img img={it.image} className="sp-card-img" />
                    {(it.tag || it.title || it.text || it.date) && (
                        <div className="sp-card-b">
                            {it.tag && <span className={`p-badge p-${it.status}`}><i />{it.tag}</span>}
                            {it.title && <h3>{it.title}</h3>}
                            {it.text && <p>{it.text}</p>}
                            {it.date && <div className="p-meta"><span>{it.date}</span></div>}
                            {it.link?.href && <A className="sp-link" href={it.link.href}>{it.link.label}<IcArrow size={13} /></A>}
                        </div>
                    )}
                </article>
            ))}
        </div>
    );
}

function Activity({ n }) {
    const a = D.activity, items = on(a.items), rm = useReducedMotion();
    if (!a.enabled || !items.length) return null;
    return (
        <Sec id="activity">
            <Head n={n} id="activity" kicker={a.kicker} title="Current *activity*" />
            {rm || items.length < 2 ? <SpineFlat items={items} /> : <SpineSlider items={items} label={a.kicker || 'Current activity'} />}
        </Sec>
    );
}

/* ==========================================================
   3. EXPLORE: one card per page
   ========================================================== */
function Explore({ n }) {
    const s = D.explore, list = on(s.items);
    if (!list.length) return null;
    return (
        <Sec id="explore">
            <Head n={n} id="explore" title={s.title} lede={s.lede} />
            <div className="ex-grid">
                {list.map((c, i) => (
                    <R d={(i % 3) * 0.08} key={c.title}>
                        <A className="ex-card" href={c.href}>
                            <Img img={c.image} par={6} />
                            <div className="ex-body">
                                <div className="ex-top">
                                    {c.tag ? <span className="p-tag">{c.tag}</span> : <span />}
                                    <i className="ex-go" aria-hidden="true"><IcArrow size={16} /></i>
                                </div>
                                <h4>{c.title}</h4>
                                <p>{c.text}</p>
                            </div>
                        </A>
                    </R>
                ))}
            </div>
        </Sec>
    );
}

/* ==========================================================
   4. FIND YOUR WAY: "I am… take me to…"
   ========================================================== */
function Paths({ n }) {
    const s = D.paths, list = on(s.items);
    if (!list.length) return null;
    return (
        <Sec id="paths">
            <Head n={n} id="paths" title={s.title} lede={s.lede} />
            <div className="pa-list">
                {list.map((p, i) => (
                    <R d={(i % 3) * 0.06} key={p.who}>
                        <A className="pa-row" href={p.href}>
                            <b className="pa-n">{pad(i + 1)}</b>
                            <h4>{p.who}</h4>
                            <p>{p.text}</p>
                            <i className="pa-go" aria-hidden="true"><IcArrow size={16} /></i>
                        </A>
                    </R>
                ))}
            </div>
        </Sec>
    );
}

/* ==========================================================
   5. STATUS: a four-step "where are we now" strip
   ========================================================== */
function Status({ n }) {
    const s = D.status;
    if (!s.phases?.length) return null;
    return (
        <Sec id="status">
            <Head n={n} id="status" title={s.title} lede={s.lede} />
            <div className="stt">
                {s.phases.map((p, i) => (
                    <R d={i * 0.08} className={`stt-step ${p.n < s.current ? 'p-done' : p.n === s.current ? 'p-on' : ''}`} key={p.n}>
                        <span className="stt-n">{pad(p.n)}</span>
                        <h4>{p.name}</h4>
                        <small>{p.when}</small>
                        {p.n === s.current && <span className="p-tag p-now">{s.nowLabel}</span>}
                    </R>
                ))}
            </div>
            <R d={0.2} className="stt-note">
                {s.nowText && <p>{s.nowText}</p>}
                {s.button?.href && <Btn variant="dark" href={s.button.href}>{s.button.label}</Btn>}
            </R>
        </Sec>
    );
}

/* ==========================================================
   6. NEWS: read from mediaData.js through homeData.js
   ========================================================== */
function News({ n }) {
    const s = D.news, [h, setH] = useState(0), list = useMemo(() => D.getLatestNews(s.count), [s.count]);
    if (!list.length) return null;
    return (
        <Sec id="news">
            <Head n={n} id="news" title={s.title} />
            <div className="p-nlist">
                <div className="p-npreview"><AnimatePresence mode="wait"><motion.div key={h} initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}><Img img={list[h]?.image} /></motion.div></AnimatePresence></div>
                <div className="p-nrows">
                    {list.map((c, i) => (
                        <R d={i * 0.08} key={c.id || i}>
                            <A className={`p-nrow ${i === h ? 'p-on' : ''}`} href={c.href} onMouseEnter={() => setH(i)} onFocus={() => setH(i)}>
                                <span className="p-muted">{c.date}{c.tag ? ` · ${c.tag}` : ''}</span><h4>{c.title}</h4><p>{c.text}</p><em>Read more <IcArrow size={13} /></em>
                            </A>
                        </R>
                    ))}
                    <More btn={s.button} />
                </div>
            </div>
        </Sec>
    );
}

/* ==========================================================
   7. EVENTS: upcoming only, read from mediaData.js
   ========================================================== */
function Events({ n }) {
    const s = D.events, list = useMemo(() => D.getUpcomingEvents(s.count), [s.count]);
    if (!list.length) return null;
    return (
        <Sec id="events">
            <Head n={n} id="events" title={s.title} />
            <div className="p-evs">
                {list.map((e, i) => (
                    <R d={i * 0.08} key={e.id || i}>
                        <A className="p-ev" href={e.href}>
                            <div className="p-date"><b>{e.day}</b><span>{e.month}</span></div>
                            <Img img={e.image} className="p-thumb" />
                            <div className="p-evt"><h4>{e.title}</h4><p>{e.where}</p></div>
                            <span className="p-tag">{e.type}</span>
                            <i className="p-ev-go" aria-hidden="true"><IcArrow size={15} /></i>
                        </A>
                    </R>
                ))}
            </div>
            <More btn={s.button} />
        </Sec>
    );
}

/* ==========================================================
   8. GALLERY: photos from mediaData.js, with a lightbox
   ========================================================== */
function Gallery({ n }) {
    const g = D.gallery, [open, setOpen] = useState(null), list = useMemo(() => D.getGalleryPhotos(g.count), [g.count]);
    useEffect(() => {
        const k = (e) => e.key === 'Escape' && setOpen(null);
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, []);
    useEffect(() => {
        if (!open) return undefined;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, [open]);
    if (!list.length) return null;
    return (
        <>
            <Sec id="gallery">
                <Head n={n} id="gallery" title={g.title} />
                <div className="p-masonry">
                    {list.map((im, i) => (
                        <button type="button" className="p-mi" key={i} onClick={() => setOpen(im)} aria-label={`Open ${im.alt}`}><Img img={im} par={6} /><span>{im.alt}</span></button>
                    ))}
                </div>
                <More btn={g.button} variant="yellow" />
            </Sec>
            <AnimatePresence>
                {open && (
                    <motion.div className="p-lb" onClick={() => setOpen(null)} role="dialog" aria-modal="true" aria-label={open.alt} initial={{ clipPath: 'circle(0% at 50% 50%)' }} animate={{ clipPath: 'circle(150% at 50% 50%)' }} exit={{ clipPath: 'circle(0% at 50% 50%)' }} transition={{ duration: 0.7, ease: EASE }}>
                        <img src={open.src} alt={open.alt} /><p>{open.alt}</p><button type="button" aria-label="Close" autoFocus>×</button>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}

/* ==========================================================
   9. PARTNERS: names only, read from aboutData.js
   ========================================================== */
function Partners({ n }) {
    const p = D.partners, groups = (p.groups || []).filter((g) => !p.hideGroups?.includes(g.title) && g.items?.length);
    if (!groups.length) return null;
    return (
        <Sec id="partners">
            <Head n={n} id="partners" title={p.title} lede={p.lede} />
            {groups.map((g, gi) => (
                <R d={gi * 0.1} className="p-pg" key={g.title}>
                    <h3 className="p-sub">{g.title}</h3>
                    <div className="p-logos">
                        {g.items.map((x) => <div className="p-logo" key={x}><span>{x}</span></div>)}
                    </div>
                </R>
            ))}
            <More btn={p.button} />
        </Sec>
    );
}

/* ==========================================================
   10. APPLY: closing call to action + newsletter
   ========================================================== */
function Apply({ n }) {
    const a = D.apply, s = a.subscribe, [state, setState] = useState('idle');
    const submit = async (e) => {
        e.preventDefault();
        const form = e.currentTarget, email = new FormData(form).get('email');
        setState('busy');
        try {
            if (s.endpoint) {
                const tok = document.querySelector('meta[name="csrf-token"]')?.content;
                const r = await fetch(s.endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(tok && { 'X-CSRF-TOKEN': tok }) },
                    body: JSON.stringify({ email }),
                });
                if (!r.ok) throw new Error('failed');
            }
            setState('ok');
            form.reset();
        } catch {
            setState('err');
        }
    };
    return (
        <Sec id="apply">
            <div className="p-split">
                <div>
                    <Head n={n} id="apply" title={a.title} lede={a.text} />
                    <R d={0.3} className="p-cta hm-cta">
                        <Btn variant="dark" href={a.primary.href}>{a.primary.label}</Btn>
                        {a.secondary?.href && <Btn variant="light" href={a.secondary.href}>{a.secondary.label}</Btn>}
                        {a.tertiary?.href && <Btn variant="light" href={a.tertiary.href}>{a.tertiary.label}</Btn>}
                    </R>
                    <div className="p-sub-card">
                        <h3 className="p-sub">{s.label}</h3>
                        <p className="p-lede">{s.text}</p>
                        <form className="p-nform" onSubmit={submit}>
                            <input type="email" name="email" required placeholder={s.placeholder} aria-label={s.placeholder} />
                            <button type="submit" disabled={state === 'busy'}><IcArrow size={14} />{s.button}</button>
                        </form>
                        <p className="p-thanks" role="status" aria-live="polite">
                            {state === 'ok' && <><IcCheck size={14} /> {s.thanks}</>}
                            {state === 'err' && s.error}
                        </p>
                    </div>
                </div>
                <Img img={a.image} className="p-tall" par={12} />
            </div>
        </Sec>
    );
}

const MAP = { hero: Hero, activity: Activity, explore: Explore, paths: Paths, status: Status, news: News, events: Events, gallery: Gallery, partners: Partners, apply: Apply };

/* ---------- PAGE ---------- */
export default function Home() {
    const root = useRef(null), [active, setActive] = useState('hero');
    const order = D.layout.filter((k) => MAP[k] && !(k === 'activity' && (!D.activity.enabled || !on(D.activity.items).length)));
    const { scrollYProgress } = useScroll();
    const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });

    useEffect(() => {
        if (!root.current) return undefined;
        const spy = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.dataset.sec)), { rootMargin: '-50% 0px -50% 0px', threshold: 0 });
        root.current.querySelectorAll('[data-sec]').forEach((x) => spy.observe(x));
        return () => spy.disconnect();
    }, []);

    return (
        <TotalCtx.Provider value={order.length}>
            <div className="psb" ref={root} data-theme={THEME[active]}>
                <PsbLoader />
                <Hud order={order} active={active} />
                <motion.div className="p-prog" style={{ scaleX: bar }} aria-hidden="true" />
                {order.map((k, idx) => { const C = MAP[k]; return <C key={k} n={idx + 1} />; })}
            </div>
        </TotalCtx.Provider>
    );
}
