/* ==========================================================================
   CONTACT US: CONTENT FILE  (data/PSB-data/contactData.js)

   Everything on the Contact page is edited HERE (or in the admin page).
   You never touch the JSX.

   HOW TO EDIT
   - Update : change the text between the quotes.
   - Insert : copy one { ... }, line and paste it next to the others.
   - Delete : remove the whole { ... }, line.
   - Hide a whole section : delete its line in `sections` (the section and
     its menu item both disappear). Add it back to show it again.
   - Hide the top banner : set  enabled: false  in `hero`.
   - Reorder menu items : only the menu order changes; the page keeps its
     layout order (Reach us, People, Enquiry, Visit).
   - Every list can grow or shrink. The layout adapts by itself.

   !!! Every name, email, phone number, address and opening hour below is
   !!! SAMPLE content. Replace it with the real details.

   At the very bottom there is a "TECHNICAL PART". Do not edit it.
========================================================================== */

export const page = {
    title: 'Contact Us',
    description: 'Get in touch with the Perlis Airspace Sandbox team.',
};

/* ==========================================================================
   TOP BANNER (hero)
   background.type : 'image' | 'video' | 'color'
     image  -> src is the picture file
     video  -> src is the video file (short, silent, loops). poster is the
               picture shown while the video loads (optional).
     color  -> plain dark colour, no file needed
   overlay : 0 to 80. How dark the shade on top of the picture is, so the
             white words stay easy to read.
   buttons : up to 2. style: 'solid' | 'ghost'. href can be '#enquiry'
             (jumps to a section) or a page like '/opportunities'.
========================================================================== */
export const hero = {
    enabled: true,
    eyebrow: 'Contact us',
    heading: 'Talk to the Perlis Airspace Sandbox team',
    text: 'Questions about testing, partnerships, media or a site visit? Start here and we will point you to the right person.',
    background: {
        type: 'image',
        src: '/images/psb/contact-hero.jpg',
        poster: '',
        alt: 'A drone flying over the Perlis sandbox site',
    },
    overlay: 55,
    buttons: [
        { label: 'Send an enquiry', href: '#enquiry', style: 'solid' },
        { label: 'Visit us', href: '#visit', style: 'ghost' },
    ],
};

/* Sticky menu + which sections are shown.  id must be: reach | people | enquiry | visit */
export const sections = [
    { id: 'reach', label: 'Reach us' },
    { id: 'people', label: 'Contact persons' },
    { id: 'enquiry', label: 'Send an enquiry' },
    { id: 'visit', label: 'Visit us' },
];

/* Yellow strip under the menu. Delete every line to hide the strip. */
export const ticker = [
    'We reply within 2 working days',
    'Perlis Airspace Sandbox',
    'Innovating today, connecting tomorrow',
    'COE-UAS · UniMAP',
    'Vertiport Malaysia Perlis',
];

/* Floating button that appears after scrolling. Delete the block to remove it.
   go: the section id it jumps to. */
export const fab = { label: 'Send an enquiry', go: 'enquiry' };

/* ==========================================================================
   01 REACH US   (first thing the visitor sees after the banner)
   channels : official email / phone / WhatsApp
              type: 'email' | 'phone' | 'whatsapp'   (decides the link)
   routes   : "What do you need?" shortcuts. go decides what happens:
              { go: 'people',  area: 'Testing' }   -> jumps to the people, filtered
              { go: 'enquiry', topic: 'Media' }    -> jumps to the form, topic chosen
              { go: 'visit',   office: 'o2' }      -> jumps to the map, office chosen
              { go: 'link',    href: '/opportunities' }
   statusOffice : id of the office whose "Open now" status is shown. Remove
                  the line to hide the status card.
========================================================================== */
export const reach = {
    heading: 'Contact the Perlis Airspace Sandbox team',
    lede: 'Call or email us directly, or choose what you need and we will take you to the right person.',
    statusOffice: 'o1',
    statusLabel: 'Programme office',
    channelsTitle: 'Call or email us',
    routesTitle: 'Not sure who to ask?',
    channels: [
        { id: 'd1', label: 'General enquiries', type: 'email', value: 'info@example.com', note: 'Replies within 2 working days' },
        { id: 'd2', label: 'Programme office', type: 'phone', value: '+60 4-000 0000', note: 'During office hours' },
        { id: 'd3', label: 'Testing and trials', type: 'email', value: 'testing@example.com', note: 'Test requests and site access' },
        { id: 'd4', label: 'Media and press', type: 'email', value: 'media@example.com', note: 'Journalists and press kit' },
        { id: 'd5', label: 'WhatsApp', type: 'whatsapp', value: '+60 12-000 0000', note: 'Quick questions, text only' },
    ],
    routes: [
        { title: 'Request a test slot', text: 'Talk to the testing and safety team', go: 'people', area: 'Testing' },
        { title: 'Explore a partnership', text: 'Industry, MoUs and participation', go: 'people', area: 'Partnerships' },
        { title: 'Speak to the press office', text: 'Interviews, photos and events', go: 'people', area: 'Media' },
        { title: 'Visit the sandbox site', text: 'Book safe access to the site', go: 'visit', office: 'o2' },
        { title: 'Ask something else', text: 'Send a message and we will route it', go: 'enquiry', topic: 'General' },
    ],
    /* Delete the list to hide the social row. */
    social: [
        { name: 'LinkedIn', url: '#' },
        { name: 'Facebook', url: '#' },
        { name: 'Instagram', url: '#' },
        { name: 'YouTube', url: '#' },
    ],
};

/* ==========================================================================
   02 CONTACT PERSONS
   `area` creates the filter chips automatically (and the counts).
   Optional per person:  photo: '/images/people/name.jpg'   initials: 'AB'
========================================================================== */
export const people = {
    heading: 'Programme contact persons',
    lede: 'Choose an area or search by name or topic. Tap an email or phone number to use it, or copy it.',
    searchPlaceholder: 'Search by name, role or topic',
    filterLabel: 'Show:',
    allLabel: 'Everyone',
    columns: ['Contact person', 'Can help with', 'How to reach them'],
    items: [
        { id: 'p1', name: 'Person A', role: 'Programme Director', area: 'Programme', focus: 'Overall programme, strategy and government liaison', email: 'director@example.com', phone: '+60 4-000 0001' },
        { id: 'p2', name: 'Person B', role: 'Testing and Operations Lead', area: 'Testing', focus: 'Test requests, flight plans, scheduling and site access', email: 'testing@example.com', phone: '+60 4-000 0002' },
        { id: 'p3', name: 'Person C', role: 'Industry and Partnerships Manager', area: 'Partnerships', focus: 'Industry collaboration, MoUs and participation', email: 'partners@example.com', phone: '+60 4-000 0003' },
        { id: 'p4', name: 'Person D', role: 'Research Coordinator', area: 'Research', focus: 'Academic collaboration, data and publications', email: 'research@example.com', phone: '+60 4-000 0004' },
        { id: 'p5', name: 'Person E', role: 'Safety and Regulatory Officer', area: 'Testing', focus: 'Safety cases, regulator coordination and permits', email: 'safety@example.com', phone: '+60 4-000 0005' },
        { id: 'p6', name: 'Person F', role: 'Communications Officer', area: 'Media', focus: 'Press, photography, events and social media', email: 'media@example.com', phone: '+60 4-000 0006' },
    ],
};

/* ==========================================================================
   03 ENQUIRY FORM
   endpoint : the Laravel route the form POSTs JSON to (example: '/contact').
              The CSRF token is read from <meta name="csrf-token"> and
              validation errors (HTTP 422) are shown next to each field.
              Leave '' for demo mode (nothing is sent, success is simulated).
   topics   : label = chip text, email = where the "or email us directly"
              link goes for that topic. Add / delete freely.
              The first topic is selected by default.
========================================================================== */
export const enquiry = {
    heading: 'Send us an enquiry',
    lede: 'Tell us what you need and we will send it to the right team. Fields marked * are required.',
    endpoint: '',
    fallbackEmail: 'info@example.com',
    topicsTitle: 'What is it about?',
    topics: [
        { label: 'General', email: 'info@example.com' },
        { label: 'Testing and trials', email: 'testing@example.com' },
        { label: 'Partnership', email: 'partners@example.com' },
        { label: 'Research', email: 'research@example.com' },
        { label: 'Media', email: 'media@example.com' },
        { label: 'Careers', email: 'info@example.com' },
    ],
    messageMax: 1200,
    consent: 'I agree that my details may be used to reply to this enquiry.',
    button: 'Send message',
    success: {
        title: 'Message sent',
        text: 'Thank you. A member of the team will reply within 2 working days.',
        again: 'Send another message',
    },
    fail: 'The message was not sent. Try again, or use the email link below.',
    next: {
        title: 'What happens next',
        steps: [
            { title: 'We read it', text: 'The programme office reads every enquiry.' },
            { title: 'We route it', text: 'It goes to the person who can help, based on your topic.' },
            { title: 'We reply', text: 'Expect an answer within 2 working days.' },
        ],
        note: 'For urgent site or safety matters, call the programme office.',
    },
};

/* ==========================================================================
   04 VISIT US
   offices : add / delete freely. Each office has its own hours.
     hours : 7 entries, MONDAY FIRST. Times are 24h 'HH:MM' in `timeZone`.
             Use open: null for a closed day, or  hours: null  for
             "by appointment only" (no hours table, no open/closed badge).
     mapQuery : what Google Maps searches for.
========================================================================== */
export const visit = {
    heading: 'Office address and operating hours',
    lede: 'Choose an office to see its address, opening hours and map. Site visits are by appointment so we can arrange safe access.',
    timeZone: 'Asia/Kuala_Lumpur',
    addressTitle: 'Address',
    hoursTitle: 'Opening hours',
    offices: [
        {
            id: 'o1',
            name: 'Programme Office',
            tag: 'Main office',
            lines: ['Centre of Excellence for Unmanned Aerial Systems (COE-UAS)', 'Universiti Malaysia Perlis', 'Kampus Pauh Putra', '02600 Arau, Perlis, Malaysia'],
            mapQuery: 'Universiti Malaysia Perlis Pauh Putra Arau Perlis',
            hours: [
                { day: 'Monday', open: '08:00', close: '17:00' },
                { day: 'Tuesday', open: '08:00', close: '17:00' },
                { day: 'Wednesday', open: '08:00', close: '17:00' },
                { day: 'Thursday', open: '08:00', close: '17:00' },
                { day: 'Friday', open: '08:00', close: '16:30' },
                { day: 'Saturday', open: null, close: null },
                { day: 'Sunday', open: null, close: null },
            ],
            hoursNote: 'Closed on public holidays.',
        },
        {
            id: 'o2',
            name: 'Sandbox Site',
            tag: 'By appointment',
            lines: ['Perlis Airspace Sandbox', 'Sungai Batu Pahat', 'Perlis, Malaysia'],
            mapQuery: 'Sungai Batu Pahat Perlis',
            hours: null,
            hoursNote: 'Book a site visit at least 3 working days ahead through the programme office.',
        },
    ],
    getting: {
        title: 'Getting here',
        items: [
            { title: 'By road', text: 'About 15 minutes from Kangar town centre.' },
            { title: 'By air', text: 'Nearest airports: Alor Setar and Penang.' },
            { title: 'Visitors', text: 'Bring photo ID. Closed-toe shoes are required on site.' },
        ],
    },
};

/* ==========================================================================
   CLOSING BANNER. style: 'solid' | 'ghost'.  Delete the block to hide it.
========================================================================== */
export const closing = {
    heading: 'Ready to test in the sandbox?',
    text: 'If you already know what you want to test, start with the opportunities page.',
    buttons: [
        { label: 'See opportunities', href: '/opportunities', style: 'solid' },
        { label: 'Innovation', href: '/innovation', style: 'ghost' },
        { label: 'Media Centre', href: '/media-centre', style: 'ghost' },
    ],
};

/* ==========================================================================
   ==========================================================================
   TECHNICAL PART. DO NOT EDIT BELOW THIS LINE.
   Used by the admin page (ContactandEnquaries.jsx) and the live preview.
   ==========================================================================
========================================================================== */

/* The admin preview opens the real page as  /contact?preview=contact  */
export const PREVIEW = { param: 'preview', value: 'contact' };

/* Admin editor shape  ->  the shape this page (Contact.jsx) reads.
   media   : [{ id, url }] used to turn picture ids into links.
   endpoint: the preview never sends mail, so it is '' unless you pass one. */
export function fromAdmin(c, media = [], endpoint = '') {
    const urlOf = (id) => {
        const m = media.find((x) => String(x.id) === String(id));
        return (m && m.url) || '';
    };
    // eslint-disable-next-line no-unused-vars
    const noId = ({ id, ...rest }) => rest;
    const h = c.hero;
    const q = c.enquiry;
    const bg = h.bgType === 'image' ? urlOf(h.imageId) : h.bgType === 'video' ? urlOf(h.videoId) : '';

    return {
        page: { ...c.page },
        hero: h.enabled
            ? {
                  enabled: true,
                  eyebrow: h.eyebrow,
                  heading: h.heading,
                  text: h.text,
                  overlay: Number(h.overlay) || 0,
                  background: { type: h.bgType, src: bg, poster: urlOf(h.posterId), alt: h.alt },
                  buttons: h.buttons.map(noId),
              }
            : null,
        sections: c.sections.filter((s) => s.visible).map((s) => ({ id: s.id, label: s.label })),
        ticker: c.ticker.map((t) => t.text).filter(Boolean),
        fab: c.fab.enabled ? { label: c.fab.label, go: c.fab.go } : null,
        closing: c.closing.enabled ? { heading: c.closing.heading, text: c.closing.text, buttons: c.closing.buttons.map(noId) } : null,
        reach: { ...c.reach, social: c.reach.social.map(noId) },
        people: {
            ...c.people,
            items: c.people.items.map(({ mediaId, ...p }) => ({ ...p, photo: urlOf(mediaId) })),
        },
        enquiry: {
            heading: q.heading,
            lede: q.lede,
            endpoint,
            fallbackEmail: q.fallbackEmail,
            topicsTitle: q.topicsTitle,
            topics: q.topics.map(noId),
            messageMax: Number(q.messageMax) || 1200,
            consent: q.consent,
            button: q.button,
            success: { title: q.successTitle, text: q.successText, again: q.successAgain },
            fail: q.fail,
            next: { title: q.next.title, note: q.next.note, steps: q.next.steps.map(noId) },
        },
        visit: {
            ...c.visit,
            offices: c.visit.offices.map((o) => ({ ...o, lines: o.lines.filter((l) => l.trim()) })),
            getting: { title: c.visit.getting.title, items: c.visit.getting.items.map(noId) },
        },
    };
}

/* The content above  ->  the admin editor shape (ids added, visible/enabled flags). */
export function toAdmin() {
    const ids = (list, p) => (list || []).map((x, i) => ({ id: `${p}${i + 1}`, ...x }));
    const s = (v) => v || '';
    return {
        page: { ...page },
        hero: {
            enabled: hero.enabled !== false,
            eyebrow: s(hero.eyebrow),
            heading: s(hero.heading),
            text: s(hero.text),
            bgType: hero.background.type || 'image',
            imageId: null,
            videoId: null,
            posterId: null,
            alt: s(hero.background.alt),
            overlay: hero.overlay,
            buttons: ids(hero.buttons, 'hb'),
        },
        sections: sections.map((x) => ({ ...x, visible: true })),
        ticker: ticker.map((text, i) => ({ id: `t${i + 1}`, text })),
        fab: fab ? { enabled: true, ...fab } : { enabled: false, label: 'Send an enquiry', go: 'enquiry' },
        closing: closing
            ? { enabled: true, heading: closing.heading, text: closing.text, buttons: ids(closing.buttons, 'b') }
            : { enabled: false, heading: '', text: '', buttons: [] },
        reach: {
            heading: reach.heading,
            lede: s(reach.lede),
            statusOffice: s(reach.statusOffice),
            statusLabel: s(reach.statusLabel),
            channelsTitle: reach.channelsTitle,
            routesTitle: reach.routesTitle,
            channels: ids(reach.channels, 'd'),
            routes: ids(reach.routes, 'r').map((r) => ({ id: r.id, title: r.title, text: s(r.text), go: r.go, area: s(r.area), topic: s(r.topic), office: s(r.office), href: s(r.href) })),
            social: ids(reach.social, 's'),
        },
        people: {
            heading: people.heading,
            lede: s(people.lede),
            searchPlaceholder: people.searchPlaceholder,
            items: people.items.map((p) => ({ id: p.id, name: p.name, role: p.role, area: p.area, focus: p.focus, email: s(p.email), phone: s(p.phone), mediaId: null })),
        },
        enquiry: {
            heading: enquiry.heading,
            lede: s(enquiry.lede),
            topicsTitle: enquiry.topicsTitle,
            fallbackEmail: enquiry.fallbackEmail,
            notifyEmail: enquiry.notifyEmail || enquiry.fallbackEmail,
            messageMax: enquiry.messageMax,
            consent: enquiry.consent,
            button: enquiry.button,
            successTitle: enquiry.success.title,
            successText: enquiry.success.text,
            successAgain: enquiry.success.again,
            fail: enquiry.fail,
            topics: ids(enquiry.topics, 'q'),
            next: { title: enquiry.next.title, note: s(enquiry.next.note), steps: ids(enquiry.next.steps, 'x') },
        },
        visit: {
            heading: visit.heading,
            lede: s(visit.lede),
            timeZone: visit.timeZone,
            offices: visit.offices.map((o) => ({
                id: o.id,
                name: o.name,
                tag: s(o.tag),
                lines: [...o.lines],
                mapQuery: o.mapQuery,
                hours: o.hours ? o.hours.map((h) => ({ ...h })) : null,
                hoursNote: s(o.hoursNote),
            })),
            getting: { title: visit.getting.title, items: ids(visit.getting.items, 'g') },
        },
    };
}

/* Live-preview bridge. Contact.jsx calls this once. It only switches on when
   the page is opened inside the admin preview (?preview=contact AND inside an
   iframe), so normal visitors are never affected.

   It listens for:
     psb-draft : the admin's unsaved content -> shown straight away
     psb-focus : scroll to the part the admin clicked and light it up
   api = { setDraft, setState, setOffice }  (state setters from Contact.jsx) */
export function connectPreview(api) {
    if (typeof window === 'undefined' || window.parent === window) return undefined;
    if (new URLSearchParams(window.location.search).get(PREVIEW.param) !== PREVIEW.value) return undefined;

    const doc = document;
    const origin = window.location.origin;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let draft = null;
    let target = null;
    let fabEl = null;
    let raf = 0;

    const style = doc.createElement('style');
    style.textContent = [
        '.ct-rv,.ct-pop{opacity:1!important;transform:none!important;transition:none!important}',
        '.ct-fab.psb-show{opacity:1!important;transform:none!important;pointer-events:auto!important;visibility:visible!important}',
        '.psb-pv-box{position:fixed;z-index:2147483000;display:none;pointer-events:none;border:3px solid #facc15;border-radius:10px;box-shadow:0 0 0 5px rgba(250,204,21,.35),0 0 0 100vmax rgba(8,10,14,.42);animation:psbPulse 1.4s ease-in-out 3}',
        '.psb-pv-tag{position:absolute;left:-3px;top:-34px;padding:5px 11px;border-radius:8px 8px 8px 0;background:#facc15;color:#0a0a0a;font:700 12px/1.2 system-ui,sans-serif;white-space:nowrap}',
        '.psb-pv-box.is-low .psb-pv-tag{top:auto;bottom:-34px;border-radius:0 8px 8px 8px}',
        '@keyframes psbPulse{50%{box-shadow:0 0 0 12px rgba(250,204,21,.5),0 0 0 100vmax rgba(8,10,14,.42)}}',
    ].join('');
    doc.head.appendChild(style);

    const box = doc.createElement('div');
    box.className = 'psb-pv-box';
    const tag = doc.createElement('span');
    tag.className = 'psb-pv-tag';
    box.appendChild(tag);
    doc.body.appendChild(box);

    const place = () => {
        raf = 0;
        if (!target || !target.isConnected) { box.style.display = 'none'; return; }
        const r = target.getBoundingClientRect();
        box.style.display = 'block';
        box.style.left = `${r.left - 6}px`;
        box.style.top = `${r.top - 6}px`;
        box.style.width = `${r.width + 12}px`;
        box.style.height = `${r.height + 12}px`;
        box.classList.toggle('is-low', r.top < 44);
    };
    const tick = () => { if (!raf) raf = window.requestAnimationFrame(place); };
    window.addEventListener('scroll', tick, true);
    window.addEventListener('resize', tick);
    const timer = window.setInterval(tick, 250);

    const focus = (m) => {
        if (m.state) api.setState(m.state);
        if (m.office && draft) {
            const i = draft.visit.offices.findIndex((x) => String(x.id) === String(m.office));
            if (i >= 0) api.setOffice(i);
        }
        if (m.resetPeople) {
            const b = doc.querySelector('#people .ct-count .ct-link');
            if (b) b.click();
        }
        if (fabEl) { fabEl.classList.remove('psb-show'); fabEl = null; }

        window.setTimeout(() => {
            if (m.open) {
                const d = doc.querySelector(m.open);
                if (d && 'open' in d) d.open = true;
            }
            const list = Array.from(doc.querySelectorAll(m.selector));
            target = (m.index != null ? list[m.index] : list[0]) || doc.querySelector(m.fallback) || null;
            if (!target) { tick(); return; }
            tag.textContent = m.label || 'You are editing this';

            if (m.showFab) {
                fabEl = doc.querySelector('.ct-fab');
                if (fabEl) fabEl.classList.add('psb-show');
            } else {
                const r = target.getBoundingClientRect();
                const vh = window.innerHeight;
                const nav = (doc.querySelector('.ct-subnav') || {}).offsetHeight || 0;
                const top = window.scrollY + r.top - (r.height < vh * 0.65 ? (vh - r.height) / 2 : nav + 24);
                window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
            }
            tick();
        }, 220);
    };

    const onMsg = (e) => {
        if (e.origin !== origin) return;
        const m = e.data;
        if (!m || typeof m !== 'object') return;
        try {
            if (m.type === 'psb-draft') {
                draft = fromAdmin(m.content, m.media || []);
                api.setDraft(draft);
                if (draft.page && draft.page.title) doc.title = draft.page.title;
            } else if (m.type === 'psb-focus') {
                focus(m);
            }
        } catch (err) { /* a half-typed draft must never break the preview */ }
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({ type: 'psb-ready' }, origin);

    return () => {
        window.removeEventListener('message', onMsg);
        window.removeEventListener('scroll', tick, true);
        window.removeEventListener('resize', tick);
        window.clearInterval(timer);
        if (raf) window.cancelAnimationFrame(raf);
        if (fabEl) fabEl.classList.remove('psb-show');
        style.remove();
        box.remove();
    };
}
