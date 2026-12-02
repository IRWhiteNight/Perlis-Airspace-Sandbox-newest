import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import '../../../css/admin-PSB-css/admin-media-center.css';

import {
    images, hero, sections as pubSections, ticker, news, press, events, gallery, articles, subscribe,
} from '../../data/PSB-data/mediaData.js';

/* ==========================================================================
   ADMIN > PSB > MEDIA CENTRE

   LEFT  : simple boxes (big text, plain words).
   RIGHT : the REAL website (/media?preview=1) inside a frame. Every change shows
           instantly. When you click a box, the website scrolls to that exact spot
           and puts a yellow spotlight on it.

   Works today in PRACTICE MODE (nothing is stored). To go live:
     Inertia::render('admin-PSB/AdminPSBMediaCentre', ['mediaCentre' => ['data' => [...same shape as mediaData.js...]]]);
     POST /admin/psb/media-centre         { data, action:'save' }
     POST /admin/psb/media-centre/upload  (file)  ->  { url }
   The public page needs the small "live preview bridge" patch (see the patch file).
========================================================================== */

const SAVE_URL = '/admin/psb/media-centre';
const UPLOAD_URL = '/admin/psb/media-centre/upload';
const LIVE_URL = '/media';
const PREVIEW_URL = '/media?preview=1';
const TAB_FROM_ROUTE = { hero: 'hero', news: 'news', 'press-releases': 'press', events: 'events', gallery: 'gallery', articles: 'articles', social: 'social', settings: 'page' };

/* ---------- helpers ---------- */
const clone = (v) => JSON.parse(JSON.stringify(v));
const getIn = (o, p) => p.reduce((a, k) => (a == null ? a : a[k]), o);
const setIn = (o, p, v) => {
    if (!p.length) return v;
    const [k, ...r] = p;
    const c = Array.isArray(o) ? [...o] : { ...o };
    c[k] = setIn(o ? o[k] : undefined, r, v);
    return c;
};
const uid = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const today = () => new Date().toISOString().slice(0, 10);
const resolve = (n) => images[n] || (/[./]/.test(n || '') ? n : '');
const fmt = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date');
const blank = (v) => v === undefined || v === null || String(v).trim() === '' || (Array.isArray(v) && v.every((x) => !String(x).trim()));
const okLink = (v) => /^(https?:\/\/|\/|#|mailto:)\S*$/i.test(v.trim());
const extractYt = (v) => { const m = String(v || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : String(v || '').trim(); };

/* where each field lives on the public page (used to spotlight it) */
const FIELD_SEL = {
    title: 'strong, h3, .mc-ptitle', summary: '.mc-lead-sum, .mc-ncard-sum, .mc-psum, .mc-event-sum, .mc-art-sum',
    image: '.mc-lead-img, .mc-ncard-img, .mc-event-img, .mc-next-img, .mc-gcard-img, .mc-art-img, .mc-post-img',
    category: '.mc-chip, .mc-tag', type: '.mc-chip, .mc-tag', tag: '.mc-tag', album: '.mc-tag',
    date: 'time, .mc-pdate, .mc-date', time: '.mc-where span:first-child', location: '.mc-where span:last-child',
    author: '.mc-art-by', description: '.mc-gcard-desc', text: '.mc-post-text', platform: '.mc-post-top',
    link: '.mc-more-link, .mc-btn', url: '.mc-more-link', readTime: '.mc-meta', duration: '.mc-gdur',
};

const SEED = (() => {
    const d = clone({ hero, sections: pubSections, ticker, news, press, events, gallery, articles, subscribe });
    [d.news.items, d.press.items, d.events.items, d.gallery.items, d.articles.items, d.articles.social.posts]
        .forEach((list) => list.forEach((it, i) => { if (!it.id) it.id = `s${i}${uid()}`; }));
    return d;
})();

/* what is sent to the website frame (hidden items stay hidden, except the one being edited) */
const buildPreview = (data, editId) => {
    const d = clone(data);
    d.ticker = d.ticker.filter((t) => t.trim());
    d.news.items.forEach((n) => { n.body = (n.body || []).filter((p) => p.trim()); });
    [d.news.items, d.press.items, d.events.items, d.gallery.items, d.articles.items, d.articles.social.posts]
        .forEach((l) => l.forEach((i) => { if (i.id === editId) i.visible = true; }));
    return d;
};

/* ==========================================================================
   WHAT EACH TAB LOOKS LIKE TO THE EDITOR
   types: text | area | date | number | select | image | file | link | toggle | paras | lines | choice | range | youtube
   `at` = CSS selector on the public page to spotlight (for settings-style fields)
========================================================================== */
const T = (k, label, o = {}) => ({ k, label, type: 'text', ...o });
const VIS = { k: 'visible', label: 'Show on the website', type: 'toggle', def: true, hint: 'Switch off to hide it without deleting it.' };
const isHero = (t) => (d) => (d.hero.mediaType || 'image') === t;
const notImage = (d) => (d.hero.mediaType || 'image') !== 'image';

const HERO_FIELDS = [
    { group: 'Background' },
    { path: ['hero', 'enabled'], label: 'Show the big banner at the top', type: 'toggle', def: true, hint: 'Switch off to hide the whole banner.', at: '#top' },
    { path: ['hero', 'mediaType'], label: 'What goes behind the words?', type: 'choice', big: true, at: '.mc-hero-bg',
        options: [['image', 'Picture', 'A still photo'], ['video', 'Video file', 'An .mp4 that loops'], ['youtube', 'YouTube', 'Paste a YouTube link']] },
    { path: ['hero', 'image'], label: 'Background picture', type: 'image', req: true, showIf: isHero('image'), at: '.mc-hero-bg' },
    { path: ['hero', 'video'], label: 'Background video (.mp4)', type: 'file', kind: 'video', req: true, showIf: isHero('video'), at: '.mc-hero-bg', hint: 'Short loops of 10 to 30 seconds work best. It plays silently.' },
    { path: ['hero', 'youtube'], label: 'YouTube link', type: 'youtube', req: true, showIf: isHero('youtube'), at: '.mc-hero-bg', hint: 'Paste the full link from YouTube. It plays silently in a loop.' },
    { path: ['hero', 'videoPoster'], label: 'Cover picture (shown while the video loads)', type: 'image', showIf: notImage, at: '.mc-hero-bg' },
    { path: ['hero', 'overlay'], label: 'How dark is the cover?', type: 'range', min: 0, max: 90, step: 5, at: '.mc-hero-bg', hint: 'Darker makes the white words easier to read.' },
    { group: 'Words' },
    { path: ['hero', 'eyebrow'], label: 'Small line above the title', type: 'text', max: 60, at: '.mc-hero-eyebrow' },
    { path: ['hero', 'title'], label: 'Big title', type: 'text', req: true, max: 60, at: '.mc-hero-title' },
    { path: ['hero', 'titleEm'], label: 'Second title line (yellow)', type: 'text', max: 80, at: '.mc-hero-title' },
    { path: ['hero', 'description'], label: 'Short sentence under the title', type: 'area', max: 220, at: '.mc-hero-desc' },
    { group: 'Button' },
    { path: ['hero', 'buttonLabel'], label: 'Button words', type: 'text', max: 30, hint: 'Leave empty to hide the button.', at: '.mc-hero-btn' },
    { path: ['hero', 'buttonHref'], label: 'Where the button goes', type: 'link', hint: 'Starts with https:// or /', at: '.mc-hero-btn' },
    { group: 'Layout' },
    { path: ['hero', 'alignment'], label: 'Where do the words sit?', type: 'choice', at: '.mc-hero-in', options: [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']] },
    { path: ['hero', 'height'], label: 'How tall is the banner?', type: 'choice', at: '#top', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['full', 'Full screen']] },
];

const PAGE_FIELDS = [
    { group: 'Moving banner' },
    { path: ['ticker'], label: 'Scrolling messages', type: 'lines', hint: 'One line = one message in the scrolling strip.', at: '.mc-ticker' },
    { group: 'Top menu names' },
    ...SEED.sections.map((s, i) => ({ path: ['sections', i, 'label'], label: `Menu button ${i + 1}`, type: 'text', req: true, max: 40, at: `.mc-subnav li:nth-child(${i + 1})` })),
    { group: 'Newsletter box (bottom of the page)' },
    { path: ['subscribe', 'heading'], label: 'Newsletter title', type: 'text', req: true, at: '#subscribe .mc-h' },
    { path: ['subscribe', 'text'], label: 'Newsletter text', type: 'area', at: '#subscribe .mc-lede' },
    { path: ['subscribe', 'button'], label: 'Button words', type: 'text', at: '#subscribe .mc-btn' },
    { group: 'Press office box (in Press releases)' },
    { path: ['press', 'kit', 'title'], label: 'Box title', type: 'text', at: '.mc-kit h3' },
    { path: ['press', 'kit', 'text'], label: 'Box message', type: 'area', at: '.mc-kit > p' },
    { path: ['press', 'contact', 'name'], label: 'Press office name', type: 'text', at: '.mc-kit-contact strong' },
    { path: ['press', 'contact', 'email'], label: 'Press office email', type: 'text', hint: 'Journalists will write to this address.', at: '.mc-kit-contact a' },
];

const SECTIONS = [
    { key: 'hero', label: 'Top banner', settings: true, sel: '#top', intro: 'The big picture or video at the very top. You can change the background, words and button.', fields: HERO_FIELDS },
    {
        key: 'news', label: 'News', noun: 'story', add: 'Add a news story', path: ['news', 'items'], sort: true, sel: '#news',
        head: [['news', 'heading'], ['news', 'lede']],
        meta: (i) => `${i.category || 'No category'} · ${fmt(i.date)}`,
        blank: () => ({ id: uid(), title: '', category: 'Project update', date: today(), readTime: 3, image: '', summary: '', body: [''], featured: false, visible: true }),
        fields: [
            T('title', 'Headline', { req: true, max: 120, hint: 'Short and clear, like a newspaper title.' }),
            { k: 'category', label: 'Topic', type: 'select', options: (d) => d.news.categories.filter((c) => c !== 'All') },
            { k: 'date', label: 'Date', type: 'date', req: true },
            { k: 'image', label: 'Picture', type: 'image' },
            { k: 'summary', label: 'Short summary', type: 'area', req: true, max: 220, hint: 'One or two sentences. Shown on the card.' },
            { k: 'body', label: 'Full story', type: 'paras', hint: 'Press Enter twice to start a new paragraph.' },
            { k: 'readTime', label: 'Minutes to read', type: 'number' },
            { k: 'featured', label: 'Show as the big story at the top', type: 'toggle', hint: 'Only one story can be big. Choosing this one turns off the others.' },
            VIS,
        ],
    },
    {
        key: 'press', label: 'Press releases', noun: 'press release', add: 'Add a press release', path: ['press', 'items'], sort: true, noPic: true, sel: '#press',
        head: [['press', 'heading'], ['press', 'lede']],
        meta: (i) => `${i.type || ''} · ${fmt(i.date)}`,
        blank: () => ({ id: uid(), title: '', date: today(), type: 'Announcement', summary: '', visible: true }),
        fields: [
            T('title', 'Title', { req: true, max: 140 }),
            { k: 'date', label: 'Date', type: 'date', req: true },
            { k: 'type', label: 'Kind of release', type: 'select', options: (d) => d.press.types.filter((c) => c !== 'All') },
            { k: 'summary', label: 'Summary', type: 'area', req: true, max: 300, hint: 'What journalists read when they open the release.' },
            VIS,
        ],
    },
    {
        key: 'events', label: 'Events', noun: 'event', add: 'Add an event', path: ['events', 'items'], sort: true, sel: '#events',
        head: [['events', 'heading'], ['events', 'lede']],
        meta: (i) => `${fmt(i.date)} · ${i.location || 'No place yet'}`,
        blank: () => ({ id: uid(), title: '', date: today(), time: '', location: '', type: 'Briefing', image: '', summary: '', link: '', visible: true }),
        fields: [
            T('title', 'Event name', { req: true, max: 120 }),
            { k: 'date', label: 'Date', type: 'date', req: true, hint: 'Future dates show as “Upcoming” automatically.' },
            T('time', 'Time', { placeholder: '10:00 – 13:00' }),
            T('location', 'Place', { req: true, placeholder: 'UniMAP, Perlis' }),
            T('type', 'Kind of event', { suggest: () => ['Briefing', 'Demonstration', 'Workshop', 'Roundtable', 'Site visit', 'Exhibition'] }),
            { k: 'image', label: 'Picture', type: 'image' },
            { k: 'summary', label: 'About the event', type: 'area', req: true, max: 300 },
            { k: 'link', label: 'Sign-up link (optional)', type: 'link', hint: 'Starts with https:// . Adds a “Register interest” button.' },
            VIS,
        ],
    },
    {
        key: 'gallery', label: 'Photos & videos', noun: 'photo or video', add: 'Add a photo or video', path: ['gallery', 'items'], sel: '#gallery',
        head: [['gallery', 'heading'], ['gallery', 'lede']],
        meta: (i) => `${i.type === 'video' ? 'Video' : 'Photo'} · ${i.album || 'No album'}`,
        blank: () => ({ id: uid(), type: 'photo', album: 'Site', title: '', description: '', image: '', duration: '', youtube: '', mp4: '', visible: true }),
        fields: [
            { k: 'type', label: 'Is this a photo or a video?', type: 'choice', options: [['photo', 'Photo'], ['video', 'Video']] },
            T('title', 'Title', { req: true, max: 100 }),
            T('album', 'Album', { req: true, hint: 'Pick one from the list or type a new name.', suggest: (d) => [...new Set(d.gallery.items.map((g) => g.album).filter(Boolean))] }),
            { k: 'image', label: 'Picture (or video cover)', type: 'image', req: true },
            { k: 'description', label: 'Description', type: 'area', req: true, max: 200, hint: 'One or two sentences.' },
            T('duration', 'Video length', { placeholder: '2:14', showIf: (i) => i.type === 'video' }),
            { k: 'youtube', label: 'YouTube link', type: 'youtube', hint: 'Paste the YouTube link. Or use a video file below.', showIf: (i) => i.type === 'video' },
            { k: 'mp4', label: 'Or upload a video file (.mp4)', type: 'file', kind: 'video', showIf: (i) => i.type === 'video' },
            VIS,
        ],
    },
    {
        key: 'articles', label: 'Articles', noun: 'article', add: 'Add an article', path: ['articles', 'items'], sel: '#articles',
        head: [['articles', 'heading'], ['articles', 'lede']],
        meta: (i) => `By ${i.author || '—'} · ${fmt(i.date)}`,
        blank: () => ({ id: uid(), title: '', author: '', date: today(), readTime: 5, tag: 'Opinion', image: '', summary: '', link: '', visible: true }),
        fields: [
            T('title', 'Title', { req: true, max: 120 }),
            T('author', 'Written by', { req: true }),
            { k: 'date', label: 'Date', type: 'date', req: true },
            T('tag', 'Label', { suggest: () => ['Opinion', 'Explainer', 'Insight', 'Feature'], hint: 'A one-word label on the picture.' }),
            { k: 'image', label: 'Picture', type: 'image' },
            { k: 'summary', label: 'Short summary', type: 'area', req: true, max: 220 },
            { k: 'link', label: 'Link to the full article', type: 'link', hint: 'Starts with https:// or /' },
            { k: 'readTime', label: 'Minutes to read', type: 'number' },
            VIS,
        ],
    },
    {
        key: 'social', label: 'Social posts', noun: 'post', add: 'Add a social post', path: ['articles', 'social', 'posts'], sel: '#social',
        head: [['articles', 'social', 'title'], ['articles', 'social', 'lede']],
        meta: (i) => `${i.platform} · ${fmt(i.date)}`,
        blank: () => ({ id: uid(), platform: 'Facebook', date: today(), text: '', image: '', url: '', visible: true }),
        titleOf: (i) => (i.text || '').slice(0, 60),
        fields: [
            { k: 'platform', label: 'Which app?', type: 'select', options: (d) => d.articles.social.platforms.map((p) => p.name) },
            { k: 'date', label: 'Date posted', type: 'date', req: true },
            { k: 'text', label: 'What the post says', type: 'area', req: true, max: 280, hint: 'Words starting with # get a yellow underline on the website.' },
            { k: 'image', label: 'Picture (optional)', type: 'image' },
            { k: 'url', label: 'Link to the post', type: 'link', hint: 'Starts with https://' },
            VIS,
        ],
    },
    { key: 'page', label: 'Menu & newsletter', settings: true, sel: '.mc-ticker', intro: 'The scrolling strip, the top menu names, the newsletter box and the press office box.', fields: PAGE_FIELDS },
];

const titleOf = (sec, i) => (sec.titleOf ? sec.titleOf(i) : i.title) || `New ${sec.noun}`;
const optsOf = (f, d) => (typeof f.options === 'function' ? f.options(d) : f.options || []).map((o) => (Array.isArray(o) ? o : [o, o]));

/* ==========================================================================
   SMALL UI PIECES
========================================================================== */
const Ico = ({ d, s = 18 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const P = {
    plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', eyeOff: 'M3 3l18 18M10.6 6.1A10 10 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4M6.6 6.6A17 17 0 002 12s3.6 7 10 7a9 9 0 004.4-1.1',
    img: 'M3 5h18v14H3zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 16l-5-5L5 19', video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3', check: 'M5 12l5 5 9-10', alert: 'M12 3L2.5 20h19zM12 10v4M12 17.2v.1',
    close: 'M6 6l12 12M18 6L6 18', save: 'M5 3h11l4 4v14H5zM8 3v6h8V3M8 21v-7h8v7', refresh: 'M21 12a9 9 0 11-3-6.7M21 3v6h-6', ext: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
    target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 100 6 3 3 0 000-6z', upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
};

function Pic({ n, alt = '' }) {
    const src = resolve(n);
    const [bad, setBad] = useState(false);
    useEffect(() => setBad(false), [src]);
    if (!src || bad) return <span className="ac-noimg" role="img" aria-label={alt}><Ico d={P.img} s={22} /></span>;
    return <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} />;
}

/* choose a picture / video: from the library, by upload, or by link */
function MediaPicker({ kind, current, onPick, onClose, upload }) {
    const isVideo = kind === 'video';
    const [tab, setTab] = useState(isVideo ? 'upload' : 'library');
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => {
        const k = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose]);

    const onFile = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        setBusy(true); setErr('');
        try { const u = await upload(file, kind); onPick(u); onClose(); } catch (x) { setErr('Upload did not work. Please try a smaller file or paste a link instead.'); }
        setBusy(false);
    };
    const tabs = isVideo ? [['upload', 'Upload a file'], ['link', 'Paste a link']] : [['library', 'Our pictures'], ['upload', 'Upload a file'], ['link', 'Paste a link']];

    return (
        <div className="ac-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="ac-dialog ac-picker" role="dialog" aria-modal="true" aria-label={isVideo ? 'Choose a video' : 'Choose a picture'}>
                <header>
                    <div><h2>{isVideo ? 'Choose a video' : 'Choose a picture'}</h2><p>Pick one way below.</p></div>
                    <button type="button" className="ac-icon" onClick={onClose} aria-label="Close"><Ico d={P.close} /></button>
                </header>
                <div className="ac-ptabs" role="tablist">
                    {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>)}
                </div>
                {tab === 'library' && (
                    <div className="ac-pgrid">
                        {Object.keys(images).map((k) => (
                            <button key={k} type="button" className={current === k ? 'is-on' : ''} onClick={() => { onPick(k); onClose(); }}>
                                <img src={images[k]} alt="" loading="lazy" /><span>{k}</span>
                                {current === k && <i><Ico d={P.check} s={14} /></i>}
                            </button>
                        ))}
                    </div>
                )}
                {tab === 'upload' && (
                    <div className="ac-pbody">
                        <label className="ac-drop">
                            <Ico d={P.upload} s={30} />
                            <b>{busy ? 'Uploading…' : `Click to choose a ${isVideo ? 'video (.mp4)' : 'picture'}`}</b>
                            <small>{isVideo ? 'MP4 or WebM. Keep it under 20 MB.' : 'JPG, PNG or WebP. Wide pictures look best.'}</small>
                            <input type="file" accept={isVideo ? 'video/mp4,video/webm' : 'image/*'} onChange={onFile} disabled={busy} />
                        </label>
                        {err && <p className="ac-error"><Ico d={P.alert} s={13} /> {err}</p>}
                    </div>
                )}
                {tab === 'link' && (
                    <div className="ac-pbody">
                        <input className="ac-input" autoFocus placeholder={isVideo ? 'Paste a video link, like /videos/launch.mp4' : 'Paste a picture link, like /images/media/photo.jpg'} value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Link" />
                        <button type="button" className="ac-btn-dark" disabled={!url.trim()} onClick={() => { onPick(url.trim()); onClose(); }}>Use this link</button>
                    </div>
                )}
                <footer><button type="button" className="ac-btn-quiet" onClick={() => { onPick(''); onClose(); }}>Remove it (use nothing)</button></footer>
            </div>
        </div>
    );
}

function Field({ f, value, onChange, error, data, pick, onFocusField }) {
    const id = useId();
    const len = typeof value === 'string' ? value.length : 0;
    const common = { id, className: 'ac-input', 'aria-invalid': Boolean(error) };
    const wrap = (children) => <div className={`ac-field ${error ? 'has-error' : ''}`} onFocus={onFocusField}>{children}</div>;
    const err = error && <p className="ac-error" role="alert"><Ico d={P.alert} s={13} /> {error}</p>;

    if (f.type === 'toggle') {
        const on = value === undefined ? Boolean(f.def) : Boolean(value);
        return wrap(
            <div className="ac-switchrow">
                <span><b>{f.label}</b>{f.hint && <small>{f.hint}</small>}</span>
                <button type="button" role="switch" aria-checked={on} aria-label={f.label} className={`ac-switch ${on ? 'is-on' : ''}`} onClick={() => onChange(!on)}><i /></button>
            </div>,
        );
    }
    if (f.type === 'choice') {
        return wrap(
            <>
                <span className="ac-label" id={`${id}-l`}>{f.label}</span>
                <div className={`ac-choice ${f.big ? 'is-big' : ''}`} role="group" aria-labelledby={`${id}-l`}>
                    {optsOf(f, data).map(([v, l, desc]) => (
                        <button key={v} type="button" aria-pressed={value === v} className={value === v ? 'is-on' : ''} onClick={() => onChange(v)}>
                            <b>{l}</b>{desc && <small>{desc}</small>}
                        </button>
                    ))}
                </div>
                {f.hint && <p className="ac-hint">{f.hint}</p>}
            </>,
        );
    }
    if (f.type === 'range') {
        const v = value ?? f.min;
        return wrap(
            <>
                <div className="ac-ltop"><label className="ac-label" htmlFor={id}>{f.label}</label><span><b>{v}%</b></span></div>
                <input id={id} className="ac-range" type="range" min={f.min} max={f.max} step={f.step || 5} value={v} onChange={(e) => onChange(Number(e.target.value))} />
                {f.hint && <p className="ac-hint">{f.hint}</p>}
            </>,
        );
    }
    if (f.type === 'image' || f.type === 'file') {
        const isVid = f.type === 'file';
        const src = isVid ? '' : resolve(value);
        return wrap(
            <>
                <span className="ac-label">{f.label}{f.req && <em> *</em>}</span>
                <div className="ac-imgbox">
                    <span className="ac-imgthumb">{src ? <img src={src} alt="" /> : <Ico d={isVid ? P.video : P.img} s={22} />}</span>
                    <span className="ac-imgtext"><b>{value || (isVid ? 'No video yet' : 'No picture yet')}</b><small>{value ? 'Looks good!' : 'Click Choose to pick one.'}</small></span>
                    <button type="button" className="ac-btn-line sm" onClick={pick}>{value ? 'Change' : 'Choose'}</button>
                    {value && <button type="button" className="ac-btn-quiet sm" onClick={() => onChange('')}>Remove</button>}
                </div>
                {err || (f.hint && <p className="ac-hint">{f.hint}</p>)}
            </>,
        );
    }

    let input;
    if (f.type === 'area') input = <textarea {...common} rows={3} value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    else if (f.type === 'paras') input = <textarea {...common} rows={9} value={(value || []).join('\n\n')} onChange={(e) => onChange(e.target.value.split(/\n{2,}/))} />;
    else if (f.type === 'lines') input = <textarea {...common} rows={6} value={(value || []).join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} />;
    else if (f.type === 'select') input = <select {...common} className="ac-input ac-select" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>{optsOf(f, data).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
    else if (f.type === 'youtube') input = <input {...common} type="text" placeholder="https://www.youtube.com/watch?v=…" value={value ?? ''} onChange={(e) => onChange(extractYt(e.target.value))} />;
    else {
        const listId = f.suggest ? `${id}-l` : undefined;
        input = (
            <>
                <input {...common} list={listId} type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'} min={f.type === 'number' ? 1 : undefined}
                    placeholder={f.placeholder || (f.type === 'link' ? 'https://' : '')} value={value ?? ''} onChange={(e) => onChange(f.type === 'number' ? Number(e.target.value) : e.target.value)} />
                {listId && <datalist id={listId}>{f.suggest(data).map((o) => <option key={o} value={o} />)}</datalist>}
            </>
        );
    }
    return wrap(
        <>
            <div className="ac-ltop"><label className="ac-label" htmlFor={id}>{f.label}{f.req && <em> *</em>}</label>{f.max && <span className={len > f.max ? 'ac-over' : ''}>{len}/{f.max}</span>}</div>
            {input}
            {err || (f.hint && <p className="ac-hint">{f.hint}</p>)}
        </>,
    );
}

/* ==========================================================================
   PAGE
========================================================================== */
export default function AdminPSBMediaCentre() {
    const { props } = usePage();
    const live = Boolean(props.mediaCentre && props.mediaCentre.data);
    const seed = useRef(live ? props.mediaCentre.data : SEED).current;

    const [data, setData] = useState(() => clone(seed));
    const [saved, setSaved] = useState(() => clone(seed));
    const [tab, setTab] = useState(TAB_FROM_ROUTE[props.section] || 'hero');
    const [editId, setEditId] = useState(null);
    const [tried, setTried] = useState(false);
    const [picker, setPicker] = useState(null);
    const [del, setDel] = useState(null);
    const [toast, setToast] = useState(null);
    const [device, setDevice] = useState('desktop');
    const [showPv, setShowPv] = useState(true);
    const [reload, setReload] = useState(0);
    const [help, setHelp] = useState(true);
    const [spot, setSpot] = useState(true);
    const [showing, setShowing] = useState('');
    const [readyN, setReadyN] = useState(0);
    const [box, setBox] = useState({ w: 600, h: 600 });
    const [frameN, setFrameN] = useState(0);
    const [noBridge, setNoBridge] = useState(false);
    const bridgeOk = useRef(false);
    const hl = useRef(null);

    const frameRef = useRef(null);
    const stageRef = useRef(null);
    const lastFocus = useRef(null);
    const spotRef = useRef(true);
    const saveRef = useRef(null);

    const sec = SECTIONS.find((s) => s.key === tab);
    const dirty = useMemo(() => JSON.stringify(data) !== JSON.stringify(saved), [data, saved]);
    const say = (tone, text) => setToast({ tone, text });
    useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 4500); return () => clearTimeout(t); }, [toast]);

    /* ---------- talk to the website frame ---------- */
    const post = useCallback((m) => {
        const w = frameRef.current && frameRef.current.contentWindow;
        if (w) w.postMessage(m, window.location.origin);
    }, []);

    /* Works on its own (the page is on the same site, so we can reach inside the frame):
       find the spot, scroll to it, and draw the yellow spotlight. */
    const directFocus = useCallback((t) => {
        const win = frameRef.current && frameRef.current.contentWindow;
        let doc = null;
        try { doc = win && win.document; } catch (e) { return; }
        if (!doc || !doc.body || !doc.head) return;
        const esc = (v) => (win.CSS && win.CSS.escape ? win.CSS.escape(v) : v);
        let el = null;
        if (t.id) {
            const item = doc.querySelector(`[data-mc-item="${esc(t.id)}"]`);
            el = item ? ((FIELD_SEL[t.field] && item.querySelector(FIELD_SEL[t.field])) || item) : null;
        } else if (t.selector) el = doc.querySelector(t.selector);
        else el = doc.getElementById(t.section === 'hero' ? 'top' : t.section);
        if (!el) return;

        if (!doc.getElementById('ac-hl-style')) {
            const st = doc.createElement('style'); st.id = 'ac-hl-style';
            st.textContent = `html{scroll-padding-top:84px}
#ac-hl-box{position:fixed;z-index:99999;pointer-events:none;opacity:0;border:3px solid #facc15;border-radius:14px;box-shadow:0 0 0 4px rgba(250,204,21,.35),0 0 24px rgba(250,204,21,.55);transition:opacity .25s ease}
#ac-hl-box span{position:absolute;left:-3px;bottom:calc(100% + 8px);max-width:260px;padding:5px 12px;border-radius:999px;background:#facc15;color:#171717;font:800 12px/1.3 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ac-hl-box.is-below span{bottom:auto;top:calc(100% + 8px)}`;
            doc.head.appendChild(st);
        }
        let boxEl = doc.getElementById('ac-hl-box');
        if (!boxEl) { boxEl = doc.createElement('div'); boxEl.id = 'ac-hl-box'; boxEl.innerHTML = '<span></span>'; doc.body.appendChild(boxEl); }
        boxEl.firstChild.textContent = t.label || '';

        if (!hl.current || hl.current.doc !== doc) {
            const state = { doc, el: null, raf: 0 };
            const tick = () => {
                state.raf = win.requestAnimationFrame(tick);
                const b = doc.getElementById('ac-hl-box');
                if (!b) return;
                if (!state.el || !doc.contains(state.el)) { b.style.opacity = '0'; return; }
                const r = state.el.getBoundingClientRect(); const pad = 6;
                b.style.opacity = '1';
                b.style.top = `${r.top - pad}px`; b.style.left = `${r.left - pad}px`;
                b.style.width = `${r.width + pad * 2}px`; b.style.height = `${r.height + pad * 2}px`;
                b.classList.toggle('is-below', r.top < 44);
            };
            state.raf = win.requestAnimationFrame(tick);
            hl.current = state;
        }
        hl.current.el = el;
        const rv = el.closest('.mc-rv'); if (rv) rv.classList.add('in');
        const tall = el.getBoundingClientRect().height > win.innerHeight * 0.7;
        el.scrollIntoView({ behavior: 'smooth', block: tall ? 'start' : 'center', inline: 'nearest' });
    }, []);

    const focus = useCallback((t) => {
        lastFocus.current = t;
        setShowing(t.label || '');
        if (!spotRef.current) return;
        if (bridgeOk.current) post({ type: 'mc-focus', ...t }); /* the page also opens filters / tabs first */
        else directFocus(t);
    }, [post, directFocus]);

    useEffect(() => {
        const on = (e) => {
            if (e.origin !== window.location.origin) return;
            if (!frameRef.current || e.source !== frameRef.current.contentWindow) return;
            if (e.data && e.data.type === 'mc-ready') { bridgeOk.current = true; setNoBridge(false); setReadyN((n) => n + 1); }
        };
        window.addEventListener('message', on);
        return () => window.removeEventListener('message', on);
    }, []);

    /* send every change to the website (after the frame says it is ready) */
    useEffect(() => {
        if (!readyN) return undefined;
        const t = setTimeout(() => post({ type: 'mc-data', data: buildPreview(data, editId) }), 120);
        return () => clearTimeout(t);
    }, [data, editId, readyN, post]);

    /* changing tab or opening an item: jump to it on the website */
    const items = sec.settings ? [] : getIn(data, sec.path);
    const editing = !sec.settings && editId ? items.find((i) => i.id === editId) : null;
    useEffect(() => {
        const t = setTimeout(() => {
            if (!sec.settings && editId) focus({ section: sec.key, id: editId, label: `this ${sec.noun}` });
            else focus({ section: sec.key, selector: sec.sel, label: sec.label });
        }, 200);
        return () => clearTimeout(t);
    }, [tab, editId, readyN, frameN, focus]); // eslint-disable-line react-hooks/exhaustive-deps

    const toggleSpot = () => {
        const next = !spot; setSpot(next); spotRef.current = next;
        if (!next) { post({ type: 'mc-clear' }); if (hl.current) hl.current.el = null; } else if (lastFocus.current) focus(lastFocus.current);
    };

    /* scale the real website so a full desktop page fits the panel */
    useEffect(() => {
        const el = stageRef.current;
        if (!el) return undefined;
        const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
        ro.observe(el);
        return () => ro.disconnect();
    }, [showPv]);
    const W = device === 'mobile' ? 390 : 1280;
    const scale = device === 'mobile' ? 1 : Math.min(1, box.w / W);

    /* ---------- checks ---------- */
    const problems = useMemo(() => {
        const out = [];
        SECTIONS.forEach((s) => {
            if (s.settings) {
                s.fields.forEach((f) => {
                    if (f.group || !f.path || (f.showIf && !f.showIf(data))) return;
                    const v = getIn(data, f.path); const key = f.path.join('.');
                    if (f.req && blank(v)) out.push({ sec: s.key, id: null, key, msg: `${f.label} is needed.`, where: s.label });
                    else if (f.type === 'link' && !blank(v) && !okLink(v)) out.push({ sec: s.key, id: null, key, msg: 'Start the link with https:// or /', where: s.label });
                    else if (f.max && typeof v === 'string' && v.length > f.max) out.push({ sec: s.key, id: null, key, msg: `Please use ${f.max} letters or fewer.`, where: s.label });
                });
                return;
            }
            getIn(data, s.path).forEach((it) => s.fields.forEach((f) => {
                if (f.showIf && !f.showIf(it)) return;
                const v = it[f.k]; const key = `${it.id}:${f.k}`;
                if (f.req && blank(v)) out.push({ sec: s.key, id: it.id, key, msg: `${f.label} is needed.`, where: titleOf(s, it) });
                else if (f.type === 'link' && !blank(v) && !okLink(v)) out.push({ sec: s.key, id: it.id, key, msg: 'Start the link with https://', where: titleOf(s, it) });
                else if (f.max && typeof v === 'string' && v.length > f.max) out.push({ sec: s.key, id: it.id, key, msg: `Please use ${f.max} letters or fewer.`, where: titleOf(s, it) });
            }));
        });
        return out;
    }, [data]);
    const errOf = (key) => (tried ? (problems.find((p) => p.key === key) || {}).msg : undefined);

    useEffect(() => {
        const b = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
        window.addEventListener('beforeunload', b);
        return () => window.removeEventListener('beforeunload', b);
    }, [dirty]);
    useEffect(() => {
        const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current(); } };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, []);

    /* ---------- actions ---------- */
    const patchItem = (s, id, k, v) => setData((d) => {
        let arr = getIn(d, s.path).map((it) => (it.id === id ? { ...it, [k]: v } : it));
        if (s.key === 'news' && k === 'featured' && v) arr = arr.map((it) => (it.id === id ? it : { ...it, featured: false }));
        return setIn(d, s.path, arr);
    });
    const setPath = (path, v) => setData((d) => setIn(d, path, v));
    const addItem = () => { const it = sec.blank(); setData((d) => setIn(d, sec.path, [it, ...getIn(d, sec.path)])); setEditId(it.id); };
    const moveItem = (id, dir) => setData((d) => {
        const arr = [...getIn(d, sec.path)]; const i = arr.findIndex((x) => x.id === id); const j = i + dir;
        if (j < 0 || j >= arr.length) return d;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        return setIn(d, sec.path, arr);
    });
    const removeItem = (id) => { setData((d) => setIn(d, sec.path, getIn(d, sec.path).filter((x) => x.id !== id))); if (editId === id) setEditId(null); say('ok', 'Deleted. Press Save to make it final.'); };

    const upload = async (file) => {
        if (!live) { say('info', 'Practice mode: this file is only kept until you close the page.'); return URL.createObjectURL(file); }
        const fd = new FormData(); fd.append('file', file);
        const tokenEl = document.querySelector('meta[name="csrf-token"]');
        const r = await fetch(UPLOAD_URL, { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'application/json', 'X-CSRF-TOKEN': tokenEl ? tokenEl.content : '' } });
        if (!r.ok) throw new Error('upload');
        const j = await r.json();
        return j.url;
    };

    const save = () => {
        if (!dirty) return;
        setTried(true);
        if (problems.length) {
            const p = problems[0];
            setTab(p.sec); setEditId(p.id);
            say('error', `Almost there. ${p.where}: ${p.msg}`);
            return;
        }
        const payload = buildPreview(data, null);
        if (live) {
            router.post(SAVE_URL, { data: payload, action: 'save' }, {
                preserveScroll: true,
                onSuccess: () => { setSaved(clone(data)); setTried(false); say('ok', 'Saved! The website now shows your changes.'); },
                onError: () => say('error', 'Could not save. Please check your internet and try again.'),
            });
        } else { setSaved(clone(data)); setTried(false); say('ok', 'Saved in practice mode. Connect the server to store it for real.'); }
    };
    saveRef.current = save;
    const discard = () => { setData(clone(saved)); setEditId(null); setTried(false); say('info', 'Changes thrown away.'); };

    const shown = sec.sort ? [...items].sort((a, b) => (b.date || '').localeCompare(a.date || '')) : items;
    const countOf = (s) => (s.settings ? '' : getIn(data, s.path).length);
    const badOf = (k) => (tried ? problems.filter((p) => p.sec === k).length : 0);

    /* one box on the left. `t` says what to spotlight on the website when it is clicked */
    const fieldEl = (f, value, onChange, key, t) => (
        <Field key={key} f={f} value={value} onChange={onChange} data={data} error={errOf(key)}
            onFocusField={() => focus(t)}
            pick={() => { focus(t); setPicker({ kind: f.kind || 'image', current: value, onPick: onChange }); }} />
    );
    const itemField = (f, it) => fieldEl(f, it[f.k], (v) => patchItem(sec, it.id, f.k, v), `${it.id}:${f.k}`, { section: sec.key, id: it.id, field: f.k, label: f.label });
    const headField = (f, i) => fieldEl(f, getIn(data, sec.head[i]), (v) => setPath(sec.head[i], v), `h:${sec.key}:${i}`,
        { section: sec.key, selector: `${sec.sel} ${i === 0 ? '.mc-h' : '.mc-lede'}`, label: f.label });

    const openItem = (id) => setEditId(id);

    return (
        <div className="ac">
            <header className="ac-top">
                <div>
                    <h1>Media Centre editor</h1>
                    <p>Change what visitors see on the Media Centre page. Type on the left. Your real website on the right updates as you type.</p>
                </div>
                <div className="ac-actions">
                    <button type="button" className="ac-btn-line" onClick={() => setShowPv((v) => !v)} aria-pressed={showPv}>{showPv ? 'Hide website' : 'Show website'}</button>
                    <button type="button" className="ac-btn-dark" onClick={save} disabled={!dirty}><Ico d={P.save} s={16} /> {dirty ? 'Save changes' : 'All saved'}</button>
                </div>
            </header>

            {!live && <p className="ac-note"><Ico d={P.alert} s={16} /><span><b>Practice mode.</b> Everything works, but nothing is stored until your server sends the <code>mediaCentre</code> data.</span></p>}

            {help && (
                <section className="ac-help" aria-label="How to use this page">
                    <ol>
                        <li><b>Pick a topic</b> below.</li>
                        <li><b>Click any box.</b> The website jumps to that exact spot and puts a yellow box around it.</li>
                        <li><b>Type.</b> You see the change straight away.</li>
                        <li><b>Press Save changes.</b> Done!</li>
                    </ol>
                    <button type="button" className="ac-btn-quiet sm" onClick={() => setHelp(false)}>Got it, hide this</button>
                </section>
            )}

            <nav className="ac-tabs" aria-label="Topics">
                {SECTIONS.map((s, i) => (
                    <button key={s.key} type="button" className={tab === s.key ? 'is-on' : ''} aria-current={tab === s.key ? 'true' : undefined} onClick={() => { setTab(s.key); setEditId(null); }}>
                        <span className="ac-num">{i + 1}</span>
                        <span>{s.label}</span>
                        {countOf(s) !== '' && <small>{countOf(s)}</small>}
                        {badOf(s.key) > 0 && <i className="ac-bad">{badOf(s.key)}</i>}
                    </button>
                ))}
            </nav>

            <div className={`ac-split ${showPv ? 'has-pv' : ''}`}>
                {/* ================= LEFT: the boxes ================= */}
                <main className="ac-main">
                    <section className="ac-card">
                        {sec.settings ? (
                            <>
                                <div className="ac-chead"><div><h2>{sec.label}</h2><p>{sec.intro}</p></div></div>
                                {sec.fields.map((f, i) => {
                                    if (f.group) return <h3 className="ac-group" key={`g${i}`}>{f.group}</h3>;
                                    if (f.showIf && !f.showIf(data)) return null;
                                    const key = f.path.join('.');
                                    return fieldEl(f, getIn(data, f.path), (v) => setPath(f.path, v), key, { section: sec.key, selector: f.at || sec.sel, label: f.label });
                                })}
                            </>
                        ) : editing ? (
                            <>
                                <button type="button" className="ac-back" onClick={() => setEditId(null)}><Ico d={P.back} s={16} /> Back to all {sec.label.toLowerCase()}</button>
                                <div className="ac-chead"><div><h2>{titleOf(sec, editing)}</h2><p>Fill in the boxes. A star (*) means it must be filled in.</p></div></div>
                                {sec.fields.filter((f) => !f.showIf || f.showIf(editing)).map((f) => itemField(f, editing))}
                                <div className="ac-formfoot">
                                    <button type="button" className="ac-btn-dark" onClick={() => setEditId(null)}><Ico d={P.check} s={16} /> Done</button>
                                    <button type="button" className="ac-btn-danger-line" onClick={() => setDel(editing.id)}><Ico d={P.trash} s={16} /> Delete this {sec.noun}</button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="ac-chead">
                                    <div><h2>{sec.label}</h2><p>{items.length} {sec.noun}{items.length === 1 ? '' : 's'}. Click one to change it.{sec.sort ? ' Newest first.' : ' Use the arrows to change the order.'}</p></div>
                                    <button type="button" className="ac-btn-dark" onClick={addItem}><Ico d={P.plus} s={16} /> {sec.add}</button>
                                </div>

                                <details className="ac-details">
                                    <summary>Change the title and intro of this section</summary>
                                    {headField({ label: 'Section title', type: 'text' }, 0)}
                                    {headField({ label: 'Intro sentence', type: 'area' }, 1)}
                                </details>

                                {shown.length === 0 ? (
                                    <div className="ac-empty"><p>Nothing here yet.</p><button type="button" className="ac-btn-dark" onClick={addItem}><Ico d={P.plus} s={16} /> {sec.add}</button></div>
                                ) : (
                                    <ul className="ac-rows">
                                        {shown.map((it, idx) => (
                                            <li key={it.id} className={`ac-row ${it.visible === false ? 'is-off' : ''}`}>
                                                <button type="button" className="ac-rowmain" onClick={() => openItem(it.id)}>
                                                    {!sec.noPic && <span className="ac-thumb"><Pic n={it.image} alt="" /></span>}
                                                    <span className="ac-rowtext"><strong>{titleOf(sec, it)}</strong><small>{sec.meta(it)}</small></span>
                                                    {it.visible === false && <span className="ac-pill">Hidden</span>}
                                                    {sec.key === 'news' && it.featured && <span className="ac-pill dark">Big story</span>}
                                                </button>
                                                <div className="ac-tools">
                                                    {!sec.sort && <button type="button" className="ac-icon" aria-label="Move up" title="Move up" disabled={idx === 0} onClick={() => moveItem(it.id, -1)}><Ico d={P.up} s={16} /></button>}
                                                    {!sec.sort && <button type="button" className="ac-icon" aria-label="Move down" title="Move down" disabled={idx === shown.length - 1} onClick={() => moveItem(it.id, 1)}><Ico d={P.down} s={16} /></button>}
                                                    <button type="button" className="ac-icon" aria-label={it.visible === false ? 'Show on website' : 'Hide from website'} title={it.visible === false ? 'Show on website' : 'Hide from website'} onClick={() => patchItem(sec, it.id, 'visible', it.visible === false)}><Ico d={it.visible === false ? P.eyeOff : P.eye} s={16} /></button>
                                                    <button type="button" className="ac-icon" aria-label="Edit" title="Edit" onClick={() => openItem(it.id)}><Ico d={P.edit} s={16} /></button>
                                                    <button type="button" className="ac-icon danger" aria-label="Delete" title="Delete" onClick={() => setDel(it.id)}><Ico d={P.trash} s={16} /></button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </>
                        )}
                    </section>
                </main>

                {/* ================= RIGHT: the real website ================= */}
                {showPv && (
                    <aside className="ac-live" aria-label="Live preview of the website">
                        <header>
                            <div className="ac-livehead"><b>Your real website</b><span className="ac-livepill"><i /> Draft, updates as you type</span></div>
                            <div className="ac-ltools">
                                <div className="ac-seg sm" role="group" aria-label="Screen size">
                                    <button type="button" className={device === 'desktop' ? 'is-on' : ''} onClick={() => setDevice('desktop')}>Computer</button>
                                    <button type="button" className={device === 'mobile' ? 'is-on' : ''} onClick={() => setDevice('mobile')}>Phone</button>
                                </div>
                                <button type="button" className={`ac-icon ${spot ? 'is-lit' : ''}`} aria-pressed={spot} aria-label="Yellow spotlight on or off" title="Yellow spotlight on or off" onClick={toggleSpot}><Ico d={P.target} s={16} /></button>
                                <button type="button" className="ac-icon" aria-label="Reload the website" title="Reload the website" onClick={() => { bridgeOk.current = false; hl.current = null; setNoBridge(false); setReadyN(0); setReload((k) => k + 1); }}><Ico d={P.refresh} s={16} /></button>
                                <a className="ac-icon" href={LIVE_URL} target="_blank" rel="noreferrer" aria-label="Open the real page in a new tab" title="Open the real page in a new tab"><Ico d={P.ext} s={16} /></a>
                            </div>
                        </header>
                        <p className="ac-showing">{showing ? <><i /> Showing: <b>{showing}</b></> : 'Click any box on the left. The website jumps to that spot.'}</p>
                        {noBridge && (
                            <p className="ac-warn" role="alert"><Ico d={P.alert} s={15} /><span><b>The website is not connected for live typing yet.</b> Scrolling still works, but your typing will only show after you Save. Developer: apply <code>MediaCentre-live-preview-patch.md</code> to <code>MediaCentre.jsx</code>.</span></p>
                        )}
                        <div className="ac-stage" ref={stageRef}>
                            <div className="ac-scale" style={{ width: W * scale, height: box.h }}>
                                <iframe key={reload} ref={frameRef} className="ac-iframe" src={PREVIEW_URL} title="Media Centre website preview"
                                    onLoad={() => { setFrameN((n) => n + 1); setTimeout(() => { if (!bridgeOk.current) setNoBridge(true); }, 2500); }}
                                    style={{ width: W, height: box.h / scale, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
                            </div>
                        </div>
                    </aside>
                )}
            </div>

            {dirty && (
                <div className="ac-savebar" role="region" aria-label="Unsaved changes">
                    <span><i /> You have changes that are not saved yet.</span>
                    <div>
                        <button type="button" className="ac-btn-quiet" onClick={discard}>Throw away</button>
                        <button type="button" className="ac-btn-dark" onClick={save}>Save changes</button>
                    </div>
                </div>
            )}

            {picker && <MediaPicker kind={picker.kind} current={picker.current} onPick={picker.onPick} upload={upload} onClose={() => setPicker(null)} />}

            {del && (
                <div className="ac-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDel(null)}>
                    <div className="ac-dialog ac-small" role="alertdialog" aria-modal="true" aria-label="Delete">
                        <span className="ac-bigicon"><Ico d={P.trash} s={22} /></span>
                        <h2>Delete this {sec.noun}?</h2>
                        <p>It disappears from the website after you press Save. Not sure? Choose <b>Hide</b> instead (the eye button) and you can bring it back later.</p>
                        <div className="ac-dialogbtns">
                            <button type="button" className="ac-btn-line" onClick={() => setDel(null)} autoFocus>Keep it</button>
                            <button type="button" className="ac-btn-danger" onClick={() => { removeItem(del); setDel(null); }}>Yes, delete</button>
                        </div>
                    </div>
                </div>
            )}

            {toast && (
                <div className={`ac-toast is-${toast.tone}`} role="status">
                    <Ico d={toast.tone === 'error' ? P.alert : P.check} s={16} /><span>{toast.text}</span>
                    <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Ico d={P.close} s={14} /></button>
                </div>
            )}
        </div>
    );
}

/* Wrap with your PSB admin shell if your app does not already do it:
   AdminPSBMediaCentre.layout = (page) => <NavigationBar>{page}</NavigationBar>;  */
