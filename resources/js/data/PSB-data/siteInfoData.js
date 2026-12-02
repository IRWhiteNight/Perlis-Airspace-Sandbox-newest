/* ==========================================================================
   SITE INFORMATION: ALL CONTENT LIVES HERE
   Put this file at resources/js/data/PSB-data/siteInfoData.js

   This file is the DEFAULT / SAMPLE content of the admin editor
   (AdminPSBSiteInformation). The editor edits exactly this shape:

     page         apply button and home link
     hero         eyebrow, headline, intro, note, background video OR photo, "at a glance" numbers
     sections     the sticky menu + page sections, in order (id must stay: location,
                  facilities, airspace, weather, guidelines). visible:false hides one.
     location / facilities / airspace / weather / guidelines   the five section bodies
     closing      the final call-to-action banner
     seo          browser title, search description, share image

   EVERY NAMED EXPORT BELOW IS KEPT, so SiteInfo.jsx keeps working.

   LIVE PREVIEW BRIDGE (bottom of this file)
   The admin editor shows the REAL public page inside a frame (?sxpreview=1).
   useSiteInfoSync() lets that frame receive draft content and "scroll to and
   highlight this spot" messages from the editor. It does nothing on the normal
   public page. SiteInfo.jsx only needs two small edits (see the end of this file).

   HOW TO EDIT BY HAND (or just use the admin editor)
   - TEXT:    change the strings.
   - ADD:     copy one { ... } line inside any list, paste it under the last one, edit it.
   - DELETE:  remove that { ... } line. The page and the menu follow.
   - PHOTOS:  files go in  public/images/about/  and are written as  P + 'file.jpg'.
              An empty ('') or missing file shows a labelled placeholder, nothing breaks.
   - VIDEOS:  anywhere a photo is accepted you can use a video (.mp4 / .webm) in public/videos/.
   - "TBC" means the supplied documents do not contain this yet.
   ========================================================================== */

import { useEffect, useState } from 'react';
import heroVideo from '../../videos/bg-video2.mp4';

export const P = '/images/about/';

/* every photo used on the page, in one place */
export const IMG = {
    aerial: P + 'site-aerial.jpg',
    plan: P + 'site-plan.jpg',
    farm: P + 'mango-farm-site.jpg',
    phase1: P + 'phase1-area.jpg',
    exterior: P + 'building-exterior.jpg',
    hangar: P + 'hangar-interior.jpg',
    gate: P + 'entrance-gate.jpg',
    photo1: P + 'site-photo-1.jpg',
    photo2: P + 'site-photo-2.jpg',
    dam: P + 'corridor-timah-tasoh.jpg',
    sea: P + 'corridor-langkawi.jpg',
};

export const page = {
    brand: 'Perlis Airspace Sandbox',
    homeHref: '/',
    applyHref: '/#join',
    applyLabel: 'Apply to participate',
};

export const hero = {
    /* background: video first, then image, then plain dark. Use '' to turn one off. */
    video: heroVideo,
    image: '',
    eyebrow: 'Site information',
    title: 'Everything you need to know',
    titleEm: 'before you fly with us.',
    text: 'Where the sandbox is, what is on site, how the airspace works, today’s weather and the guidelines for taking part. In one place.',
    note: 'Sungai Batu Pahat, Perlis · about 30 hectares',
    stats: [
        { to: 30, unit: ' ha', label: 'Sandbox facility (about)', text: 'Beside the UniMAP runway' },
        { to: 6, unit: '', label: 'Aerodrome facilities', text: 'Landing, test, support and training' },
        { to: 2, unit: '', label: 'Planned flight corridors', text: 'East to the dam, west to Langkawi' },
        { to: 4, unit: '', label: 'Development phases', text: 'Phase 1 build-out from mid 2026' },
    ],
};

/* Order here = order on the page = order in the top menu.
   The id must stay the same: it decides which body the section shows. */
export const sections = [
    { id: 'location', body: 'location', tone: 'light', label: 'Location & Access', n: '01', title: 'Location', em: '& access.', intro: 'Sungai Batu Pahat, Perlis: a controlled, accessible, low-density environment for early-stage testing and scalable sandbox operations.', blocks: [] },
    { id: 'facilities', body: 'facilities', tone: 'dark', label: 'Facilities', n: '02', title: 'Facilities', em: '& infrastructure.', intro: 'A functional mock-up aerodrome: test areas, landing areas, hangar and ground support in one safe, controlled site.', blocks: [] },
    { id: 'airspace', body: 'airspace', tone: 'light', label: 'Airspace', n: '03', title: 'Airspace &', em: 'operations.', intro: 'A controlled, regulator-ready airspace, coordinated with the Civil Aviation Authority of Malaysia and other agencies.', blocks: [] },
    { id: 'weather', body: 'weather', tone: 'graphite', label: 'Weather', n: '04', title: 'Weather', em: 'information.', intro: 'A quick summary for planning, with links to the official sources you should always check before flying.', blocks: [] },
    { id: 'guidelines', body: 'guidelines', tone: 'yellow', label: 'Guidelines', n: '05', title: 'Guidelines', em: '& downloads.', intro: 'How to take part, what support is provided, safety guidance and documents to download.', blocks: [] },
];

/* ---------- 01 LOCATION & ACCESS ---------- */
export const location = {
    address: ['Sungai Batu Pahat Mango Farm (PKENPs)', 'Sungai Batu Pahat, Perlis, Malaysia'],
    coordinates: 'TBC',
    postcode: 'TBC',
    /* Google Maps searches this text. Replace with exact coordinates later, e.g. '6.50,100.20' */
    mapQuery: 'Sungai Batu Pahat, Perlis, Malaysia',
    mapLink: 'https://www.google.com/maps/search/?api=1&query=Sungai+Batu+Pahat+Perlis+Malaysia',
    facts: [
        { to: 30, dec: 0, unit: ' ha', label: 'About 30 hectares: the sandbox facility in Sungai Batu Pahat, Perlis' },
        { to: 19.7, dec: 1, unit: ' ha', label: 'Sungai Batu Pahat Mango Farm site (PKENPs)' },
        { to: 2.9, dec: 1, unit: ' ha', label: 'Proposed Phase 1 development area' },
        { to: 2, dec: 0, unit: '', label: 'Planned flight path corridors from the site' },
    ],
    access: [
        { title: 'Site entrance', text: 'A guard house controls the entrance to the Phase 1 site.' },
        { title: 'Parking', text: 'Car parking, EV parking and motorcycle parking are planned beside the main building.' },
        { title: 'Connectivity', text: 'Well-connected with infrastructure, universities and innovation partners.' },
        { title: 'Low-density surroundings', text: 'Low population density means minimal impact on daily life and communities.' },
    ],
    nearby: ['Perlis Snake Park', 'Taman Eko-Rimba Bukit Ayer', 'Timah Tasoh Dam', 'Kuala Perlis', 'Langkawi Island (via the west corridor)'],
    /* photos or videos. 4 fills one row on a wide screen. */
    gallery: [
        { src: IMG.aerial, caption: 'Sandbox site and the runway that will be upgraded' },
        { src: IMG.farm, caption: 'Sungai Batu Pahat Mango Farm site, 19.7 ha' },
        { src: IMG.phase1, caption: 'Proposed Phase 1 development area, 2.9 ha' },
        { src: IMG.photo2, caption: 'On site' },
    ],
};

/* ---------- 02 FACILITIES & INFRASTRUCTURE ---------- */
export const facilities = {
    /* slideshow + the equal-size picker beside it. Add or remove lines freely. */
    items: [
        { name: 'Vertiport', tag: 'Landing areas', src: P + 'vertiport.jpg', text: 'Purpose-built vertiports for take-off and landing.' },
        { name: 'Test Flight Corridor', tag: 'Test areas', src: P + 'test-flight-corridor.jpg', text: 'A dedicated low-altitude test range with segmented altitude zones for different operational scenarios.' },
        { name: 'Drone Hub', tag: 'Ground support', src: P + 'drone-hub.jpg', text: 'The hub for drone operations within the functional mock-up aerodrome.' },
        { name: 'Research & Maintenance Facility', tag: 'Ground support', src: P + 'research-maintenance.jpg', text: 'Maintenance facilities and a base for research and development of new systems and technology.' },
        { name: 'Flight Simulator', tag: 'Training', src: P + 'flight-simulator.jpg', text: 'Operator training and simulation. The Phase 2 roadmap adds a full Training and Simulation Center.' },
        { name: 'Radar / Communication System / UTMS', tag: 'Airspace management', src: P + 'radar-utms.jpg', text: 'Radar, communication and Unmanned Traffic Management (UTM) systems for digital airspace management.' },
    ],
    /* architect renders shown beside the site plan */
    renders: [
        { src: IMG.hangar, caption: 'Main building and hangar bay, architect conceptual render' },
        { src: IMG.exterior, caption: 'Main building, architect conceptual render' },
    ],
    planTitle: 'Phase 1 site plan',
    plan: { src: IMG.plan, caption: 'Architect conceptual illustration: Phase 1, Mango Farm' },
    legend: ['Guard House', 'Main Building', 'EV Parking', 'Parking', 'Motorcycle Parking', 'Helipad', 'Vertiport', 'Lake'],
    provided: {
        title: 'Available to participants',
        items: ['Access to sandbox test zones', 'Vertiport, landing area and staging', 'Power and charging support (if available)', 'Site logistics coordination'],
    },
    phase1: {
        title: 'Phase 1 build-out',
        note: 'Mid 2026 – Early 2027',
        items: ['Site development: initial operational area, access and basic utilities, operational safety zone', 'Command & control center (basic)', 'Communication infrastructure (initial): telemetry and operational monitoring', 'Runway upgrade at the COE-UAS & Boomslang Runway'],
    },
};

/* ---------- 03 AIRSPACE & OPERATIONAL INFORMATION ---------- */
export const airspace = {
    overview: [
        { title: 'Segmented altitude zones', text: 'Different zones for different operational scenarios.' },
        { title: 'Controlled but realistic', text: 'Safe, secure and flexible airspace designed for innovation.' },
        { title: 'Less congestion', text: 'Fewer restrictions, simpler approvals and more flexible operations.' },
        { title: 'Regulator-ready', text: 'Operations are coordinated with the Civil Aviation Authority of Malaysia and other agencies.' },
    ],
    areas: [
        { name: 'Test Zone A', text: 'Payload & navigation testing.' },
        { name: 'Test Zone B', text: 'Long range & endurance validation.' },
        { name: 'BVLOS Corridor', text: 'Beyond Visual Line of Sight operations.' },
        { name: 'Training Zone', text: 'Pilot & operator development.' },
    ],
    corridors: [
        { src: IMG.dam, title: 'East corridor: Timah Tasoh Dam', text: 'From Sungai Batu Pahat heading east, a flight path corridor will be built leading to the Timah Tasoh Dam through rivers and paddy fields.' },
        { src: IMG.sea, title: 'West corridor: Langkawi Island', text: 'An overall picture of the flight path corridor heading west to Langkawi Island via the Kuala Perlis sea.' },
    ],
    glance: [
        { k: 'Operating hours', v: 'TBC' },
        { k: 'Operating areas', v: 'Test Zone A, Test Zone B, BVLOS corridor, Training Zone' },
        { k: 'Airspace authority', v: 'Coordination with the Civil Aviation Authority of Malaysia and other agencies' },
        { k: 'Approval', v: 'Every activity is reviewed and approved with the relevant authorities before it is executed' },
        { k: 'General restrictions', v: 'TBC' },
    ],
};

/* ---------- 04 WEATHER ---------- */
export const weather = {
    /* Live summary from Open-Meteo (free, no key). Change lat/lon to the exact site when known. */
    label: 'Kangar, Perlis (nearest forecast point)',
    lat: 6.4414,
    lon: 100.1986,
    note: 'Indicative only. Always check the official sources below before any flight.',
    links: [
        { title: 'MET Malaysia', text: 'Official forecasts and warnings from the Malaysian Meteorological Department.', href: 'https://www.met.gov.my' },
        { title: 'CAAM', text: 'Civil Aviation Authority of Malaysia: aviation notices and regulations.', href: 'https://www.caam.gov.my' },
    ],
};

/* ---------- 05 GUIDELINES & DOWNLOADS ---------- */
export const guidelines = {
    stepsTitle: 'How to take part',
    steps: [
        { title: 'Submit interest', text: 'Send your Expression of Interest.' },
        { title: 'Define activity', text: 'Outline your testing scope and objectives.' },
        { title: 'Review & approval', text: 'Coordination and review with relevant authorities.' },
        { title: 'Execute', text: 'Conduct your testing within the sandbox.' },
    ],
    /* every group is shown open, side by side */
    groups: [
        { title: 'Who can participate', list: ['Aircraft & drone manufacturers', 'Technology & system providers', 'Operators & service providers', 'Universities & research institutions', 'Government agencies'] },
        { title: 'Operational notes', list: ['Ways to take part: join government-led trials, test & demonstrate your technology, or conduct research & innovation', 'Grant applications: funding opportunities, application guidance and documentation review', 'Collaboration: matching with local partners and joint testing with other participants and hosts'] },
        { title: 'Safety guidance', list: ['Operational SOP development', 'Safety framework', 'Regulatory coordination', 'Governance framework', 'Basic safety systems and an operational safety zone on site'] },
    ],
    downloadsTitle: 'Downloads',
    /* href '' shows "Coming soon". Put the file in public/downloads/ and set e.g. '/downloads/eoi-form.pdf' */
    downloads: [
        { title: 'Expression of Interest form', type: 'PDF', href: '' },
        { title: 'Participation guide', type: 'PDF', href: '' },
        { title: 'Safety guidance & SOP summary', type: 'PDF', href: '' },
        { title: 'Public airspace chart', type: 'PDF', href: '' },
    ],
};

export const closing = { heading: 'Have a technology', em: 'to test?' };

/* ---------- search and sharing ---------- */
export const seo = {
    title: 'Site Information | Perlis Airspace Sandbox',
    description: 'Location, facilities, airspace, weather and guidelines for taking part in the Perlis Airspace Sandbox at Sungai Batu Pahat, Perlis.',
    image: IMG.aerial,
};

/* everything in one object: this is what the admin editor loads and saves */
const siteInfo = { page, hero, sections, location, facilities, airspace, weather, guidelines, closing, seo };
export default siteInfo;

/* ==========================================================================
   LIVE PREVIEW BRIDGE
   Used only when the public page is opened inside the admin editor frame
   (URL ends with ?sxpreview=1). On the normal public page it does nothing.
========================================================================== */
const LIVE = { page, hero, sections, location, facilities, airspace, weather, guidelines, closing, seo };
const copy = (v) => JSON.parse(JSON.stringify(v));

/* replace what is inside an exported object or list without changing the export itself */
function swap(target, next) {
    if (Array.isArray(target)) {
        target.splice(0, target.length, ...(Array.isArray(next) ? next : []));
        return;
    }
    Object.keys(target).forEach((k) => { delete target[k]; });
    Object.assign(target, next);
}

/* Load a full content object (same shape as the default export) into the page.
   Hidden sections (visible: false) are left out. You can also call this on the
   public page with content saved in your database. */
export function applySiteInfo(content) {
    if (!content) return;
    Object.keys(LIVE).forEach((k) => {
        if (content[k] === undefined) return;
        const next = copy(content[k]);
        swap(LIVE[k], k === 'sections' ? next.filter((s) => s.visible !== false) : next);
    });
}

const PREVIEW_CSS = `
.si-rv{opacity:1!important;transform:none!important;transition:none!important}
.sx-hl{outline:4px solid #facc15!important;outline-offset:8px!important;border-radius:14px;animation:sxpulse 1s ease-in-out 3}
.sx-hl.sx-in{outline-offset:-10px!important}
@keyframes sxpulse{0%,100%{outline-color:#facc15;box-shadow:0 0 0 0 rgba(250,204,21,0)}50%{outline-color:#fff;box-shadow:0 0 0 16px rgba(250,204,21,.4)}}
.sx-tag{position:fixed;z-index:99999;left:50%;top:84px;transform:translateX(-50%);max-width:90vw;padding:9px 18px;border-radius:999px;background:#171717;color:#facc15;font:700 14px/1.2 system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.4);pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

let tagTimer = 0;
function clearSpot() {
    document.querySelectorAll('.sx-hl').forEach((n) => n.classList.remove('sx-hl', 'sx-in'));
    document.querySelector('.sx-tag')?.remove();
    clearTimeout(tagTimer);
}

/* message: { target, click, noScroll, top, label } */
function showSpot(m) {
    clearSpot();
    if (m.click) {
        try { document.querySelector(m.click)?.click(); } catch (e) { /* ignore bad selector */ }
    }
    setTimeout(() => {
        let el = null;
        try { el = document.querySelector(m.target); } catch (e) { /* ignore bad selector */ }
        const vh = window.innerHeight;
        if (!el) {
            if (m.label) {
                const tag = document.createElement('div');
                tag.className = 'sx-tag';
                tag.textContent = 'This part is hidden or not on the page right now';
                document.body.appendChild(tag);
                tagTimer = setTimeout(clearSpot, 2600);
            }
            return;
        }
        const r = el.getBoundingClientRect();
        const big = r.height > vh * 0.7;
        if (!m.top) {
            el.classList.add('sx-hl');
            if (big) el.classList.add('sx-in');
        }
        if (!m.noScroll) {
            const y = big || m.top ? r.top + window.scrollY - 130 : r.top + window.scrollY - (vh - r.height) / 2;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
        if (m.label && !m.top) {
            const tag = document.createElement('div');
            tag.className = 'sx-tag';
            tag.textContent = `Editing: ${m.label}`;
            document.body.appendChild(tag);
        }
        tagTimer = setTimeout(clearSpot, 3400);
    }, 90);
}

/* the hero <video> keeps playing the old file when its source changes, so reload it */
function refreshHeroVideo() {
    const v = document.querySelector('.si-hero-media video');
    const src = v?.querySelector('source')?.getAttribute('src');
    if (v && src && v.dataset.sxsrc !== src) {
        v.dataset.sxsrc = src;
        v.load();
        const p = v.play?.();
        if (p && p.catch) p.catch(() => {});
    }
}

/* Call once at the top of the SiteInfo component. */
export function useSiteInfoSync() {
    const [, bump] = useState(0);
    useEffect(() => {
        const inFrame = window.parent !== window && /[?&]sxpreview=1/.test(window.location.search);
        if (!inFrame) return undefined;

        const style = document.createElement('style');
        style.textContent = PREVIEW_CSS;
        document.head.appendChild(style);

        const onMessage = (e) => {
            if (e.origin !== window.location.origin) return;
            const d = e.data;
            if (!d || d.sx !== true) return;
            if (d.type === 'content') {
                applySiteInfo(d.content);
                bump((n) => n + 1);
                setTimeout(refreshHeroVideo, 120);
            }
            if (d.type === 'focus') showSpot(d);
        };
        window.addEventListener('message', onMessage);
        window.parent.postMessage({ sx: true, type: 'ready' }, window.location.origin);

        return () => {
            window.removeEventListener('message', onMessage);
            style.remove();
            clearSpot();
        };
    }, []);
}

/* ==========================================================================
   TWO SMALL EDITS IN SiteInfo.jsx (everything else stays as it is)

   1) import line at the top:
        import {
            page, hero, sections, location as loc, facilities, airspace, weather, guidelines, closing,
            useSiteInfoSync,
        } from '../../data/PSB-data/siteInfoData';

   2) first line inside  export default function SiteInfo() {
        useSiteInfoSync();
========================================================================== */
