/* ==========================================================================
   APPLY PAGE CONTENT  (data/PSB-data/applyData.js)

   1. `defaultContent`  = the starting text of the Apply page.
   2. `buildContent(saved)` = defaults + whatever the admin published in
      Admin > Applications. Anything missing falls back to the defaults.

   Apply.jsx needs NO change: it still imports the same named exports
   (links, hero, sections, ticker, who, areas, resources, howItWorks, prepare,
   form, closing, floatingButton).

   NEW in this version
   - hero.media   : the hero background can be a picture or a video
                    (applied to .ap-hero-media by this file, see applyHeroMedia).
   - form.steps   : the whole application form (steps, questions, choices)
                    is data, so the admin can add / remove / reorder it.
   - Live preview : the admin page opens  /apply?psb-preview=1  in an iframe.
                    In that mode this file reads the admin's unsaved draft from
                    localStorage, so the preview is the REAL page.

   Where do published changes come from?
   - Best:  the controller sends `applyContent` and your Blade view does
            <script>window.__PSB_APPLY_CONTENT__ = @json($applyContent ?? null);</script>
            before the app script.
========================================================================== */

export const links = {
    opportunities: '/opportunities',
    innovation: '/innovation',
    contact: '/contact',
    media: '/media-centre',
};

export const page = {
    title: 'Apply',
    description: 'Apply to test, demonstrate or research in the Perlis Airspace Sandbox.',
};

/* the admin editor and this file share this key (draft shown in the live preview) */
export const PREVIEW_KEY = 'psb-apply-preview-draft';

/* ---------- starting content (SAMPLE timelines and rules: replace before launch) ---------- */
export const defaultContent = {
    hero: {
        eyebrow: 'Perlis Airspace Sandbox',
        titleLines: ['Apply to', 'the sandbox'],
        highlight: 'the sandbox',
        lede: 'Government agencies, industry and researchers can apply to run trials, demonstrations and studies in a controlled low-altitude testbed in Perlis.',
        primaryButton: 'Start your application',
        secondaryButton: 'See how it works',
        /* background: type 'image' or 'video'. Empty image = the original site photo.
           overlay = extra darkness in percent (0 to 80). poster = picture shown before the video plays. */
        media: { type: 'image', image: '', video: '', poster: '', overlay: 0 },
        caption: { place: 'Sungai Batu Pahat, Perlis', note: 'Beside the UniMAP runway' },
        glanceLabel: 'Quick answers',
        facts: [
            { label: 'Cost to apply', value: 'Free', note: 'Charges for facilities, if any, are explained in step two' },
            { label: 'Time to apply', value: '10 min', note: 'Four short steps (SAMPLE)' },
            { label: 'Who can apply', value: '3 routes', note: 'Government, industry and research' },
            { label: 'What happens next', value: 'We call', note: 'The team contacts you to define the activity' },
        ],
    },

    /* id must match a block in Apply.jsx. tone: light | dark | graphite | yellow. hidden: true removes it from the page. */
    sections: [
        { id: 'who', label: 'Who can apply', tone: 'light' },
        { id: 'areas', label: 'What you can test', tone: 'dark' },
        { id: 'resources', label: 'On site', tone: 'light' },
        { id: 'process', label: 'The process', tone: 'graphite' },
        { id: 'prepare', label: 'Prepare', tone: 'light' },
        { id: 'form', label: 'Application form', tone: 'yellow' },
    ],

    ticker: [
        'Applications open',
        'Government, industry and research',
        'Perlis Airspace Sandbox',
        'First responder, air mobility, cargo and technology',
        'Express interest, define, review, execute',
    ],

    who: {
        heading: 'Three ways to take part',
        lede: 'Pick the route that matches what you want to do. You can change it inside the form.',
        button: 'Apply this way',
        items: [
            {
                value: 'Government-led trial',
                kind: 'For agencies and regulators',
                title: 'Government-led trials',
                text: 'Run structured trials led by a public body to build operational evidence for policy, procedures and standards.',
                points: ['Operational evidence for regulators', 'Multi-agency exercises', 'Procedure and SOP validation'],
            },
            {
                value: 'Industry testing & demonstration',
                kind: 'For companies and operators',
                title: 'Industry testing and demonstrations',
                text: 'Test and demonstrate aircraft, systems and services in real conditions, from first flights to proof of capability.',
                points: ['Technology demonstration', 'Operational validation', 'Showcase to partners and agencies'],
            },
            {
                value: 'Research & innovation',
                kind: 'For universities and start-ups',
                title: 'Research and innovation',
                text: 'Collect real flight data, test new methods and develop technology with the university and industry network around the sandbox.',
                points: ['Flight data collection', 'Joint technology development', 'Start-up validation'],
            },
        ],
    },

    areas: {
        heading: 'Four test areas',
        lede: 'Choose one or more. Each area matches a planned programme track in the sandbox roadmap.',
        button: 'Apply for this area',
        items: [
            {
                value: 'First responder operations',
                title: 'First responder operations',
                text: 'Emergency response, surveillance and safety monitoring with drones and supporting systems.',
                points: ['Emergency response systems', 'Surveillance enhancement', 'Safety and compliance monitoring'],
                phase: 'Phase 2 · Mid 2027 – 2028',
            },
            {
                value: 'Advanced Air Mobility operations',
                title: 'Advanced Air Mobility operations',
                text: 'AAM and eVTOL operation studies around the vertiport, helipad and runway.',
                points: ['Vertiport demonstration', 'eVTOL integration studies', 'AAM operation simulation'],
                phase: 'Phase 3 · 2028 – 2029',
            },
            {
                value: 'Cargo logistics operations',
                title: 'Cargo logistics operations',
                text: 'Aerial logistics over the planned corridors, from short hops to long-range routes.',
                points: ['Aerial logistics', 'Long-range and BVLOS operations', 'Inter-zone operations'],
                phase: 'Phase 2–3 · 2027 – 2029',
            },
            {
                value: 'Supporting technology & system integration',
                title: 'Supporting technology and system integration',
                text: 'The systems that make safe operations possible: airspace management, communication and data.',
                points: ['UTM and digital airspace management', 'Communications and telemetry', 'Data integration platform'],
                phase: 'Phase 1 onwards · Mid 2026',
            },
        ],
    },

    resources: {
        heading: 'What the sandbox gives you',
        lede: 'Facilities and corridors from the Phase 1 plan. Availability follows the construction and roadmap schedule.',
        site: [
            { label: 'Total site', value: '19.7 ha' },
            { label: 'Phase 1 area', value: '2.9 ha' },
            { label: 'Location', value: 'Sungai Batu Pahat, Perlis' },
            { label: 'Runway', value: 'Existing, to be upgraded' },
        ],
        facilitiesTitle: 'Facilities',
        facilities: [
            { title: 'Main building', text: 'Hangar with workshop, operations and training space.', ready: 'Phase 1' },
            { title: 'Vertiport', text: 'Landing and take-off area for AAM and eVTOL demonstration.', ready: 'Phase 1' },
            { title: 'Helipad', text: 'Marked pad beside the main building.', ready: 'Phase 1' },
            { title: 'Command and control (basic)', text: 'Initial operations control and flight operations management.', ready: 'Phase 1' },
            { title: 'Communication infrastructure', text: 'Operational communication, telemetry and monitoring.', ready: 'Phase 1' },
            { title: 'Runway', text: 'COE-UAS & Boomslang runway, planned for upgrade.', ready: 'Planned' },
            { title: 'EV, car and motorcycle parking', text: 'Visitor and team parking with EV charging.', ready: 'Phase 1' },
            { title: 'Guard house and lake', text: 'Controlled access and a landscaped lake.', ready: 'Phase 1' },
        ],
        corridorsTitle: 'Planned flight corridors',
        corridors: [
            { title: 'East corridor', route: 'Sungai Batu Pahat to Timah Tasoh Dam', text: 'Over rivers and paddy fields, turning back towards the sandbox.' },
            { title: 'West corridor', route: 'Kuala Perlis to Langkawi Island', text: 'Via the upper river area and paddy fields, then over the Kuala Perlis sea.' },
        ],
        note: 'Corridors are planned flight-path concepts and still need airspace approval.',
    },

    howItWorks: {
        heading: 'How applying works',
        lede: 'Four steps from first interest to your activity running in the sandbox.',
        stepWord: 'Step',
        labels: { time: 'How long', out: 'You get' },
        startButton: 'Start now',
        steps: [
            { title: 'Express interest', text: 'Send the application form below. Tell us who you are and what you want to do.', time: 'You: about 10 minutes (SAMPLE)', out: 'Reference number' },
            { title: 'Define activity', text: 'The programme team contacts you to shape the scope, aircraft, location, dates and safety plan.', time: 'Together: 1–2 weeks (SAMPLE)', out: 'Activity brief' },
            { title: 'Review and approval', text: 'Safety, regulatory and programme review of the brief. We may ask for more documents.', time: 'Programme: 2–4 weeks (SAMPLE)', out: 'Approval decision' },
            { title: 'Execute', text: 'Fly your activity in the sandbox with on-site support, then share results and data as agreed.', time: 'On the agreed dates', out: 'Report and data' },
        ],
    },

    prepare: {
        heading: 'Have these ready',
        lede: 'You do not need everything to apply. The team will ask for the rest in step two.',
        readyWord: 'ready',
        groups: [
            { title: 'About your organisation', items: ['Registration or institution details', 'Main contact and a safety lead', 'Short company or lab profile'] },
            { title: 'About the aircraft or system', items: ['Make, model and weight class', 'Operating limits and payload', 'Control and communication method', 'Maintenance and airworthiness records'] },
            { title: 'About the operation', items: ['Concept of operations and flight plan', 'Risk assessment and emergency procedures', 'Pilot and crew qualifications', 'Insurance cover'] },
            { title: 'Permissions', items: ['Operator permits held, or in progress', 'Letters of support from sponsors or agencies', 'Data-sharing intentions'] },
        ],
        note: 'Which permits apply depends on the activity and on the regulator. The programme team will advise during step two.',
    },

    /* ------------------------------------------------------------------
       THE APPLICATION FORM (fully editable in Admin > Applications)
       Question types:  text | textarea | email | tel | url | select | single | multi
       source (for select / single / multi):
            'custom' = use the `options` list below
            'routes' = the titles of the "Who can apply" cards
            'areas'  = the titles of the "What you can test" cards
       The last step ("Review") is added automatically.
    ------------------------------------------------------------------ */
    form: {
        heading: 'Apply to participate',
        lede: 'Four short steps. Your answers are saved on this device while you type, so you can come back later.',
        stepWord: 'Step',
        endpoint: '',                      /* POST target (JSON). Leave '' for demo mode: nothing is sent. */
        fallbackEmail: 'apply@example.com',
        draftKey: 'pas-apply-draft',
        savedText: 'Draft saved on this device',
        reviewLabel: 'Review',
        reviewHint: 'Check and send',
        reviewLede: 'Check your answers. Use an edit button to change anything before sending.',
        consent: 'I confirm the information is correct and agree that the programme team may contact me about this application.',
        success: {
            title: 'Application received.',
            text: 'Keep your reference number. The programme team will contact you to define the activity.',
            again: 'Start another application',
        },
        fail: 'Something went wrong. Please try again, or email us your details directly.',
        steps: [
            {
                id: 'who', label: 'About you', hint: 'Who is applying',
                fields: [
                    { key: 'type', type: 'single', label: 'Applicant type', req: true, source: 'custom', options: ['Government agency', 'Industry / company', 'University / research', 'Start-up', 'Other'], msg: 'Choose the kind of applicant.' },
                    { key: 'org', type: 'text', label: 'Organisation', req: true, min: 2, half: true, msg: 'Enter your organisation.' },
                    { key: 'website', type: 'url', label: 'Website (optional)', half: true, placeholder: 'https://' },
                    { key: 'name', type: 'text', label: 'Contact person', req: true, min: 2, half: true, msg: 'Enter the contact name.' },
                    { key: 'role', type: 'text', label: 'Role (optional)', half: true },
                    { key: 'email', type: 'email', label: 'Email', req: true, half: true, msg: 'Enter a valid email address.' },
                    { key: 'phone', type: 'tel', label: 'Phone (optional)', half: true },
                ],
            },
            {
                id: 'activity', label: 'Your activity', hint: 'What you want to do',
                fields: [
                    { key: 'route', type: 'single', label: 'How do you want to take part?', req: true, source: 'routes', msg: 'Choose how you want to take part.' },
                    { key: 'areas', type: 'multi', label: 'Test areas (choose all that apply)', req: true, source: 'areas', msg: 'Choose at least one test area.' },
                    { key: 'title', type: 'text', label: 'Activity title', req: true, min: 4, max: 90, msg: 'Give your activity a short title.' },
                    { key: 'desc', type: 'textarea', label: 'What do you want to do?', req: true, min: 30, max: 1500, rows: 6, hint: 'What will you test, what do you want to learn, and what does success look like?', msg: 'Describe the activity in at least a couple of sentences (30 characters).' },
                    { key: 'aircraft', type: 'select', label: 'Aircraft or system (optional)', half: true, source: 'custom', options: ['Multirotor drone', 'Fixed-wing drone', 'VTOL / hybrid', 'eVTOL (crewed or uncrewed)', 'Helicopter', 'Ground system only'] },
                    { key: 'corridor', type: 'select', label: 'Where will you operate? (optional)', half: true, source: 'custom', options: ['On-site only (sandbox)', 'East corridor (Timah Tasoh Dam)', 'West corridor (Kuala Perlis – Langkawi)', 'Not sure yet'] },
                    { key: 'timeframe', type: 'select', label: 'Preferred timeframe', req: true, half: true, source: 'custom', options: ['As soon as possible', 'Within 3 months', '3–6 months', '6–12 months', 'More than 12 months'], msg: 'Choose a preferred timeframe.' },
                    { key: 'duration', type: 'select', label: 'How long? (optional)', half: true, source: 'custom', options: ['One day', 'A few days', 'One to four weeks', 'More than a month', 'Recurring'] },
                    { key: 'partners', type: 'text', label: 'Partners (optional)', placeholder: 'Names of organisations involved' },
                ],
            },
            {
                id: 'needs', label: 'Needs and safety', hint: 'What you need on site',
                fields: [
                    { key: 'needs', type: 'multi', label: 'What do you need on site? (optional)', source: 'custom', options: ['Hangar space', 'Vertiport / helipad', 'Runway', 'Command and control room', 'Telemetry and communications', 'Workshop and charging', 'Meeting and training room', 'Accommodation help', 'Media / demo day support'] },
                    { key: 'permits', type: 'single', label: 'Do you hold the permits for your operation?', req: true, source: 'custom', options: ['Yes, all in place', 'In progress', 'Not yet', 'Not sure what is needed'], msg: 'Tell us where your permits stand.' },
                    { key: 'crew', type: 'text', label: 'Crew and pilots (optional)', hint: 'Number of people and their qualifications, if known.' },
                    { key: 'safety', type: 'textarea', label: 'Safety notes (optional)', max: 800, rows: 4, hint: 'Known risks, safety measures or special conditions.' },
                ],
            },
        ],
    },

    closing: {
        heading: 'Not ready to apply?',
        text: 'Talk to the team first, or read how the sandbox is built and what is planned.',
        buttons: [
            { label: 'Contact the team', href: links.contact, primary: true },
            { label: 'Opportunities', href: links.opportunities },
            { label: 'About the sandbox', href: links.innovation },
        ],
    },

    floatingButton: 'Apply now',
};

/* ---------- mixing saved content with defaults ---------- */
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

const merge = (base, over) => {
    if (over === undefined || over === null) return base;
    if (Array.isArray(base)) return Array.isArray(over) ? over : base;
    if (isObj(base)) {
        if (!isObj(over)) return base;
        const o = { ...base };
        Object.keys(base).forEach((k) => { o[k] = merge(base[k], over[k]); });
        return o;
    }
    return typeof over === typeof base ? over : base;
};

export const mergeContent = (saved) => merge(defaultContent, saved);

/* Turns the editable form data into what Apply.jsx expects (adds the Review step, fills choice lists). */
const buildForm = (c) => {
    const optionsOf = (f) => {
        if (f.source === 'routes') return c.who.items.map((i) => i.value);
        if (f.source === 'areas') return c.areas.items.map((i) => i.value);
        return (f.options || []).filter((o) => String(o).trim());
    };
    const used = new Set();
    const steps = (c.form.steps || []).map((s, si) => ({
        id: s.id && s.id !== 'review' ? s.id : `step${si}`,
        label: s.label,
        hint: s.hint,
        fields: (s.fields || []).map((f, fi) => {
            let key = f.key || `q${si}_${fi}`;
            while (used.has(key)) key += '_';
            used.add(key);
            return { ...f, key, options: optionsOf(f) };
        }),
    }));
    const { steps: ignore, ...rest } = c.form;
    return { ...rest, steps: [...steps, { id: 'review', label: c.form.reviewLabel, hint: c.form.reviewHint, fields: [] }] };
};

export const buildContent = (saved) => {
    const c = mergeContent(saved);
    return {
        links,
        page,
        hero: c.hero,
        sections: c.sections.filter((s) => !s.hidden),
        ticker: c.ticker,
        who: c.who,
        areas: c.areas,
        resources: c.resources,
        howItWorks: c.howItWorks,
        prepare: c.prepare,
        form: buildForm(c),
        closing: c.closing,
        floatingButton: c.floatingButton,
    };
};

/* ==========================================================================
   Live preview mode (only inside the admin iframe: /apply?psb-preview=1)
========================================================================== */
const hasWindow = typeof window !== 'undefined';
const inPreview = hasWindow && window.self !== window.top && /[?&]psb-preview=1/.test(window.location.search);

const readPreview = () => {
    try { return JSON.parse(window.localStorage.getItem(PREVIEW_KEY)); } catch (e) { return null; }
};

const savedContent = hasWindow
    ? (inPreview ? readPreview() || window.__PSB_APPLY_CONTENT__ : window.__PSB_APPLY_CONTENT__)
    : undefined;

const built = buildContent(savedContent);

/* sample answers so the admin can open every form step (including Review) in the preview */
const sampleFor = (f) => {
    const opts = f.options || [];
    switch (f.type) {
        case 'email': return 'name@example.com';
        case 'tel': return '+60 12 345 6789';
        case 'url': return 'https://example.com';
        case 'single':
        case 'select': return opts[0] || '';
        case 'multi': return opts.length ? [opts[0]] : [];
        case 'textarea': return 'Sample answer used only in the admin preview. '.repeat(3).slice(0, f.max || 150);
        default: return 'Sample text answer'.padEnd(Math.max(f.min || 0, 18), '.').slice(0, f.max || 200);
    }
};

if (inPreview) {
    try {
        const data = {};
        built.form.steps.forEach((s) => (s.fields || []).forEach((f) => { data[f.key] = sampleFor(f); }));
        window.localStorage.setItem(built.form.draftKey, JSON.stringify({ data, step: 0 }));
    } catch (e) { /* storage blocked */ }
}

/* ==========================================================================
   Hero background (picture or video). Apply.jsx draws the original photo in
   .ap-hero-media; this adds the admin's choice on top, so Apply.jsx stays as is.
========================================================================== */
const applyHeroMedia = () => {
    if (!hasWindow) return;
    const m = built.hero.media;
    if (!m) return;
    const sig = JSON.stringify(m);
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const run = () => {
        const box = document.querySelector('.ap-hero-media');
        if (!box) return;
        if (box.dataset.psbMedia === sig) return;
        box.dataset.psbMedia = sig;
        box.querySelectorAll('[data-psb]').forEach((n) => n.remove());

        const img = box.querySelector('img:not([data-psb])');
        if (img && !img.dataset.psbOrig) img.dataset.psbOrig = img.getAttribute('src') || '';

        if (m.type === 'video' && m.video) {
            if (img) img.style.display = 'none';
            const v = document.createElement('video');
            v.setAttribute('data-psb', '1');
            v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = !reduce; v.preload = 'auto';
            if (m.poster) v.poster = m.poster;
            v.src = m.video;
            v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
            box.appendChild(v);
            if (!reduce && v.play) v.play().catch(() => { /* autoplay blocked: poster stays */ });
        } else if (img) {
            img.style.display = '';
            img.src = m.image || img.dataset.psbOrig;
        }

        if (m.overlay > 0) {
            const s = document.createElement('div');
            s.setAttribute('data-psb', '1');
            s.style.cssText = `position:absolute;inset:0;pointer-events:none;background:rgba(0,0,0,${Math.min(0.8, m.overlay / 100)});`;
            box.appendChild(s);
        }
    };

    const start = () => {
        run();
        new MutationObserver(run).observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
};
applyHeroMedia();

/* ---------- named exports used by Apply.jsx ---------- */
export const { hero, sections, ticker, who, areas, resources, howItWorks, prepare, form, closing, floatingButton } = built;
