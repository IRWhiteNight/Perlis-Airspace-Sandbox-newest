/*
  ABOUT PAGE CONTENT  ->  resources/js/data/PSB-data/aboutData.js

  This file is the ONLY place you edit to change the About page.
  Add, move or delete anything here and the page, the top menu and the sources list follow by themselves.

  ============================ QUICK RECIPES ============================
  ADD A SECTION      copy any object in `sections`, give it a new `id` and a short `nav` name.
  MOVE A SECTION     cut it and paste it somewhere else in `sections`. The menu follows the order.
  DELETE A SECTION   delete the object, or set `visible: false` to keep it here but off the page.
  ADD A BLOCK        add an object to a section's `blocks` (or `aside`). Types are listed below.
  UPDATE A NUMBER    change it ONCE in `facts` below. Every stat, the ticker and any {fact-id} in text updates.
  RECHECK A SOURCE   open the link, confirm, then change that source's `checked` to today's date (YYYY-MM-DD).
  ADD A COUNTRY      add a source, then add one line to `worldSandboxes.items`.

  ======================= KEEPING FACTS UP TO DATE =======================
  1. Every outside fact points to a source (`src`). A source records who published it, who owns it,
     where to check it and WHEN we last checked (`checked`, written as YYYY-MM-DD).
  2. Every source has a review window: `settings.reviewEveryDays` (default for all), or `review: 30` on one source
     that changes quickly. When the window passes, the page shows "Recheck due" next to that source for readers,
     and lists it at the top of the Sources section for you.
  3. See the audit list any time: open the page with  ?audit  at the end of the address (always on in development).
     It lists every source by how soon it is due, and every problem (missing source, wrong id, hidden quotation).
  4. Never guess. If a figure cannot be confirmed, leave it out, or set `verified: false` on its source.
  5. A number that is used in more than one place belongs in `facts`. Write {fact-id} inside any text to print it.

  THE ONE RULE ABOUT SOURCES
    Only FACTS need a source: numbers, dates, sizes, names, announcements, partnerships.
    Descriptions, aims and slogans do not. Add `fact: true` to a block or item to make the page warn you when its
    source is missing. The closest `src` wins:  item.src  >  block.src  >  section.src

  QUOTATIONS
    A quotation is shown ONLY when its source is confirmed: it exists, is not `verified: false`, and is not
    `kind: 'project'` (our own deck). Otherwise it is left out and the audit list tells you why.

  Source fields
    kind        'external'   newspaper, government site, report (needs url)
                'statement'  something a named person said (add speaker, ideally a quote)
                'project'    the project's own document: plans and aims, not independently verified
    publisher, belongsTo, speaker, title, url, lang
    published   when it was published ('Date to confirm' if unknown, never guess)
    checked     the day someone last opened it and confirmed it, YYYY-MM-DD (leave out if never checked)
    review      optional: days between rechecks for this source (default: settings.reviewEveryDays)
    quote       optional exact wording, short, copied exactly
    verified    set to false while not confirmed: marked "Unverified", its quotations are hidden
    note        anything the reader or editor should know

  Top-level keys
    settings        { reviewEveryDays }
    hero            photo/video, headline, intro, buttons, caption, src
    facts           numbers used in more than one place: { id: { n, unit, label, asOf, src } }
    ticker          the yellow strip under the menu. Fact ids or plain text.
    worldSandboxes  the ranked world count in the hero (see below). Set `highlight: true` on Malaysia's line.
    sources         see above
    seo             title, description, file
    sections        the page, top to bottom

  Titles: wrap words in *stars* to make them accent words, e.g. 'Why *Perlis.*'
  Files:  names inside resources/js/images/about/ (a missing file shows a labelled placeholder)

  Section options
    id (link name), nav (menu name; leave out to keep it out of the menu), eyebrow, title, lead,
    note (short warning banner), src, claim: { text, translation, src },
    tone: 'dark' | 'graphite' | 'yellow' | 'white',  align: 'center' | 'split',
    aside: [blocks] (left column),  blocks: [blocks] (main column), visible

  Block types (every block accepts `src`, `fact` and `visible`)
    MEDIA   full      file, alt, kicker, caption
            image     file, alt, className
            gallery   items: [{ file, alt }]
            marquee   items: [{ file, alt }], speed, reverse, ratio
            collage   items: { kind:'stat', ref | (n, unit, label), span, off, src } | { kind:'img', file, alt, ratio, span, off }
    CARDS   grid      cols, items: [{ title, tag, text, file, src }]
            hscroll   items: [{ title, tag, text, file, src }]
            tabs      items: [{ group, tab, meta, file, title, text, groups, outcomes, src }]
            people    title, ratio, items: [{ name, role, file, src }]
            logos     groups: [{ title, items: [names], src }]
    DATA    stats     items: [{ ref | (label, n, unit), asOf, src }]
            defs      title, items: [{ label, text, src }]
            pairs     head: [left, right], items: [{ gap, gapText, answer, answerText, src }]
            tags      title, items: [text]
            timeline  items: [{ date, title, text, src, status: 'done' | 'now' | 'next', file }]
    ACTION  cta       text, label, href, word

  NEW BLOCK TYPE?  Write a small component in About.jsx and add it to the BLOCKS list there. One line.
*/

const about = {
    settings: { reviewEveryDays: 90 },

    hero: {
        title: 'Where Malaysia’s drones learn to fly for real.',
        lead: 'Perlis is opening a stretch of real, low-altitude airspace to government, industry and researchers, so new aircraft can be proven here before they ever fly over a city.',
        cta: { label: 'See what we do' },
        apply: { label: 'Apply to test with us', href: '/apply' },
        caption: { place: 'Sungai Batu Pahat, Perlis', note: 'The sandbox site, about {site-area} beside the UniMAP runway.' },
        file: 'hero-aerial.jpg',
        src: 'psb-deck',
    },

    /* ---------- FACTS: change a number here and it changes everywhere ---------- */
    facts: {
        'site-area': { n: 30, unit: 'ha', label: 'Sandbox facility (approx.)', src: 'psb-deck' },
        'mango-farm-area': { n: 19.7, unit: 'ha', label: 'Mango Farm site (PKENPs)', src: 'psb-deck' },
        'phase1-area': { n: 2.9, unit: 'ha', label: 'Phase 1 development area', src: 'psb-deck' },
        'flight-corridors': { n: 2, unit: '', label: 'Planned flight corridors', src: 'psb-deck' },
        'budget-2026': { n: 16, unit: 'M', label: 'RM allocated to aeronautics in Budget 2026', asOf: 'Oct 2025', src: 'bernama-budget-2026' },
    },

    /* The yellow strip under the menu. Use fact ids, or plain text. */
    ticker: [
        'site-area',
        'mango-farm-area',
        'phase1-area',
        'flight-corridors',
        'budget-2026',
        'Open to government, industry and researchers',
    ],

    /* ---------- HERO: the world count ----------
       Ranked bars, one per country, plus the total. A country is shown and counted ONLY when its `src` points to a
       confirmed source (not `verified: false`, not the project's own deck). Otherwise it is left out automatically.
       `highlight: true` paints a bar yellow (use it for Malaysia). `asOf` is the date of the figure, shown in the
       row's "Source" panel. */
    worldSandboxes: {
        title: 'Official drone test sites and sandboxes confirmed from public sources',
        note: 'Only figures with a named, checked source, counted the way each publisher counts them (sites, zones, centres, or one sandbox programme). Some are older snapshots (China March 2024, Europe 2024) and two are still in development. No single global register exists, so this is a confirmed count, not a complete world total.',
        items: [
            { country: 'United States', count: 9, what: 'FAA-designated UAS test sites', src: ['faa-test-sites', 'us-dot-jan-2026'] },
            { country: 'United Kingdom', count: 4, what: 'CAA pre-assessed UAS test sites', src: 'uk-caa-cap3266' },
            { country: 'Europe (14 countries)', count: 29, asOf: '2024', what: 'UAS test centres that answered the EUROCONTROL survey (UK not included)', src: 'eurocontrol-uas-test-centres' },
            { country: 'China', count: 20, asOf: 'Mar 2024', what: '17 civil unmanned aviation test zones and 3 test bases approved by the CAAC', src: 'gov-cn-caac-zones-mar-2024' },
            { country: 'South Korea', count: 67, asOf: 'Jul 2025', what: 'Drone Special Free Zones designated by the transport ministry', src: ['molit-drone-zones-jul-2025', 'korea-times-drone-zones-jul-2025'] },
            { country: 'Hong Kong', count: 1, what: 'Low-altitude Economy Regulatory Sandbox (38 pilot projects in its first batch)', src: 'hk-dpo-lae-sandbox' },
            { country: 'Malaysia', count: 1, highlight: true, what: 'Perlis Airspace Sandbox, in development', src: 'bernama-budget-2026' },
            { country: 'South Africa', count: 1, what: 'Saldanha Bay UAV/Drone Regulatory Sandbox, in development', src: 'wcg-drone-sandbox-pitch' },
        ],
    },

    /* ---------- SOURCES: who said it, who owns it, where to check it ---------- */
    sources: {
        'faa-test-sites': {
            kind: 'external',
            publisher: 'Federal Aviation Administration (FAA)',
            belongsTo: 'Federal Aviation Administration, United States',
            title: 'UAS Test Site Program',
            url: 'https://www.faa.gov/uas/programs_partnerships/test_sites',
            published: 'Page last updated 10 Jul 2026',
            checked: '2026-11-23',
            review: 45,
            quote: 'The following list names the nine FAA UAS Test Sites',
            note: 'The FAA added two sites in 2026, bringing the total from seven to nine.',
        },
        'us-dot-jan-2026': {
            kind: 'external',
            publisher: 'U.S. Department of Transportation',
            belongsTo: 'U.S. Department of Transportation and the Federal Aviation Administration',
            title: 'Duffy & FAA Administrator Bedford announce two new designated sites for testing drones and other unmanned aircraft systems',
            url: 'https://www.transportation.gov/briefing-room/trumps-transportation-secretary-duffy-faa-administrator-bedford-announce-two-new',
            published: '8 Jan 2026',
            checked: '2026-11-23',
            note: 'Names the Choctaw Nation of Oklahoma and Indiana Economic Development Corporation sites as the eighth and ninth.',
        },
        'eurocontrol-uas-test-centres': {
            kind: 'external',
            publisher: 'EUROCONTROL',
            belongsTo: 'EUROCONTROL (European UAS Test Centres Alliance survey)',
            title: 'European UAS Test Centres Alliance overview - Survey Results',
            url: 'https://www.eurocontrol.int/sites/default/files/2024-06/eurocontrol-european-uas-test-centres-alliance-survey-results.pdf',
            published: 'June 2024 (survey run February 2024, data from Q4 2023)',
            checked: '2026-11-23',
            review: 180,
            quote: 'to which 29 centres responded',
            note: 'Counts the 29 centres that answered (31 were invited), in 14 countries. The UK is not among them, so there is no overlap with the UK CAA row. The report’s participant table names 28 centres, one fewer than its stated 29. This is a 2024 snapshot, so Europe may have more now. Contacts named in the report: Olivier Rea (Project Manager) and Marina Jiménez Navarta (UAS & U-space Specialist).',
        },
        'gov-cn-caac-zones-mar-2024': {
            kind: 'external',
            publisher: 'Xinhua, on the Chinese government’s English portal (english.www.gov.cn)',
            belongsTo: 'Civil Aviation Administration of China (the data); Xinhua (the report)',
            title: 'China’s drone industry reports robust development: data',
            url: 'https://english.www.gov.cn/news/202403/30/content_WS6607c5f6c6d0868f4e8e59d5.html',
            published: '30 Mar 2024',
            checked: '2026-11-23',
            review: 90,
            quote: 'So far, 17 such zones and three bases have been approved',
            note: 'Figure is as of March 2024 and is likely higher today. Recheck the CAAC before launch. Replaces the earlier unconfirmed figure of 13.',
        },
        'molit-drone-zones-jul-2025': {
            kind: 'external',
            publisher: 'Korea Smart City portal (smartcity.go.kr), republishing a ministry release',
            belongsTo: 'Ministry of Land, Infrastructure and Transport, Republic of Korea',
            title: '20 new drone special free zones designated, easing regulations and expanding drone testing environments',
            url: 'https://smartcity.go.kr/en/2025/07/29/%EA%B7%9C%EC%A0%9C-%EB%AC%B8%ED%84%B1-%EB%82%AE%EC%B6%94%EA%B3%A0-%EB%93%9C%EB%A1%A0-%EC%8B%A4%EC%A6%9D-%ED%99%9C%EC%A7%9D-%EB%93%9C%EB%A1%A0%ED%8A%B9%EB%B3%84%EC%9E%90/',
            lang: 'Korean (the English page is machine-translated)',
            published: '29 Jul 2025',
            checked: '2026-11-23',
            note: 'States 67 zones across 32 local governments after the third designation round. Joo Jong-wan, Director of the Aviation Policy Bureau, is quoted in the release on the policy, not on the count.',
        },
        'korea-times-drone-zones-jul-2025': {
            kind: 'external',
            publisher: 'The Korea Times',
            belongsTo: 'The Korea Times (reporter Ko Dong-hwan); figures from the Ministry of Land, Infrastructure and Transport',
            title: 'Free drone zones expanded to boost use in disaster response, agriculture, leisure',
            url: 'https://www.koreatimes.co.kr/business/tech-science/20250729/free-drone-zones-expanded-to-boost-use-in-disaster-response-agriculture-leisure',
            published: '29 Jul 2025',
            checked: '2026-11-23',
            quote: 'The list now has 67 sites across 32 municipalities outside Seoul',
            note: 'The Korea Times says 18 sites were added in this round; the ministry release says 20 (some earlier zones were replaced). Both give the same total of 67.',
        },
        'hk-dpo-lae-sandbox': {
            kind: 'external',
            publisher: 'Digital Policy Office, Hong Kong SAR Government',
            belongsTo: 'Transport and Logistics Bureau and Civil Aviation Department (they supplied the material), Hong Kong SAR Government',
            title: 'Low-altitude Economy Regulatory Sandbox',
            url: 'https://www.digitalpolicy.gov.hk/en/our_work/success_stories/low_altitude_economy_regulatory_sandbox/',
            published: 'Page last revised 30 Jun 2026',
            checked: '2026-11-23',
            quote: 'covering a total of 38 projects',
            note: 'Counted as ONE sandbox. The 38 are pilot projects inside it (first batch, announced 20 Mar 2025). Five venue partners host them: HKSTPC, Cyberport, HKUST, HKU and PolyU.',
        },
        'wcg-drone-sandbox-pitch': {
            kind: 'external',
            publisher: 'Western Cape Government, South Africa',
            belongsTo: 'Western Cape Government, South Africa',
            title: 'Regulatory Sandbox for Drones/UAVs (elevator pitch)',
            url: 'https://staprodmtpdxpzan.blob.core.windows.net/dxp/2026-07/sandbox-for-drones_uavs_elevator-pitch.pdf',
            published: 'July 2026 (taken from the file path; the document prints no date)',
            checked: '2026-11-23',
            review: 60,
            quote: 'South Africa’s first UAV/Drone Regulatory Sandbox',
            note: 'In development: Stage 1 Pre-Establishment, with a ministerial soft launch planned for March 2027. The publisher is taken from the document’s own wording; it names no author. Counted the same way as Malaysia (in development). Confirm the publisher on the Western Cape Government site.',
        },
        'uk-caa-cap3266': {
            kind: 'external',
            publisher: 'UK Civil Aviation Authority (CAA)',
            belongsTo: 'UK Civil Aviation Authority',
            title: 'CAP 3266: Test and Evaluation Annual Report 2025-2026',
            url: 'https://www.caa.co.uk/publication/download/28884',
            published: 'May 2026',
            checked: '2026-11-23',
            note: 'Reports that four test sites have been pre-assessed and approved under CAP 3145. The CAA keeps the current list on its UAS Operations at Test Sites page; recheck it before launch.',
        },
        'bernama-budget-2026': {
            kind: 'external',
            publisher: 'Bernama',
            belongsTo: 'Bernama; statements by the UniMAP Vice-Chancellor and the Budget 2026 announcement',
            title: 'Air Space Sandbox Project To Spur Multi-Sector Research And Innovation - UniMAP',
            url: 'https://www.bernama.com/en/news.php?id=2477670',
            published: '11 Oct 2025',
            checked: '2026-11-23',
        },
        'sinar-harian-drone-autobahn': {
            kind: 'external',
            publisher: 'Sinar Harian',
            belongsTo: 'Sinar Harian',
            title: 'Perlis menuju \'Autobahn Dron\' nasional',
            url: 'https://www.sinarharian.com.my/article/763738/khas/pendapat/perlis-menuju-autobahn-dron-nasional',
            lang: 'Malay',
            published: '12 Jan 2026',
            checked: '2026-11-23',
        },
        'utusan-mou-apr-2026': {
            kind: 'external',
            publisher: 'Utusan Malaysia',
            belongsTo: 'Utusan Malaysia',
            title: 'Airspace Sandbox lonjak nama Perlis dalam industri dron dunia',
            url: 'https://www.utusan.com.my/nasional/2026/04/airspace-sandbox-lonjak-nama-perlis-dalam-industri-dron-dunia/',
            lang: 'Malay',
            published: '15 Apr 2026',
            checked: '2026-11-23',
        },
        'utusan-first-jan-2026': {
            kind: 'external',
            publisher: 'Utusan Malaysia',
            belongsTo: 'Utusan Malaysia (the newspaper’s own report, not a quote from a named speaker)',
            title: 'Air Space Sandbox berskala besar pertama di Malaysia',
            url: 'https://www.utusan.com.my/?p=1280942',
            lang: 'Malay',
            published: '21 Jan 2026',
            checked: '2026-11-23',
            quote: 'Air Space Sandbox akan menjadi pusat pengujian dron berskala besar pertama di Malaysia',
            note: 'Reported in the future tense, and describes a large-scale drone testing centre. This is slightly narrower than the headline wording on this page.',
        },
        'utusan-jobs-may-2026': {
            kind: 'statement',
            publisher: 'Utusan Malaysia',
            belongsTo: 'Utusan Malaysia; comments by the head of COE-UAS, UniMAP',
            speaker: 'Head of the Centre of Excellence for Unmanned Aerial Systems (COE-UAS), UniMAP',
            title: 'Air Space Sandbox di Perlis wujud pelbagai peluang pekerjaan, penyelidikan',
            url: 'https://www.utusan.com.my/terkini/2026/05/air-space-sandbox-di-perlis-wujud-pelbagai-peluang-pekerjaan-penyelidikan/',
            lang: 'Malay',
            published: 'May 2026',
            checked: '2026-11-23',
        },
        /* The project's own deck. Most of the page comes from it. Fill in the exact title and date,
           and add a url if it can be made public. Quotations from it are never shown on the page.
           Review it whenever the plan changes: set `review` low (e.g. 30) while the plan is moving. */
        'psb-deck': {
            kind: 'project',
            publisher: 'Perlis Airspace Sandbox project team',
            belongsTo: 'Centre of Excellence for Unmanned Aerial Systems (COE-UAS), Universiti Malaysia Perlis, and project partners',
            title: 'Perlis Airspace Sandbox programme presentation',
            published: 'Date to confirm',
            checked: '2026-11-23',
            review: 30,
            note: 'The project’s own document. It states aims, plans and the team’s own claims. It is not independently verified. Confirm the exact title and date.',
        },
    },

    seo: {
        title: 'About the Sandbox',
        description: 'What the Perlis Airspace Sandbox is, why it is in Perlis, what it does, who runs it, and where it is heading.',
        file: 'overview-aerial.jpg',
    },

    sections: [
        {
            id: 'overview', nav: 'Overview', tone: 'dark', align: 'center',
            eyebrow: 'About the sandbox',
            title: 'Malaysia’s first dedicated *low-altitude* airspace testing facility.',
            lead: 'The Perlis Airspace Sandbox is a national initiative for Urban Air Mobility innovation, in Sungai Batu Pahat, Perlis.',
            /* Shown only because 'utusan-first-jan-2026' is an external, confirmed source. */
            claim: {
                text: 'Air Space Sandbox akan menjadi pusat pengujian dron berskala besar pertama di Malaysia',
                translation: 'The Air Space Sandbox will become the first large-scale drone testing centre in Malaysia.',
                src: 'utusan-first-jan-2026',
            },
            blocks: [
                {
                    type: 'collage', items: [
                        { kind: 'stat', ref: 'site-area', span: 3, fact: true },
                        { kind: 'img', file: 'building-exterior.jpg', alt: 'Main building, architect render', ratio: '4 / 5', span: 3, off: '-48px' },
                        { kind: 'img', file: 'hangar-interior.jpg', alt: 'Hangar interior, architect render', ratio: '4 / 3', span: 3, off: '40px' },
                        { kind: 'stat', ref: 'mango-farm-area', span: 3, off: '-20px', fact: true },
                        { kind: 'img', file: 'collage-drone-flight.jpg', alt: 'Drone in flight over the site', ratio: '4 / 3', span: 3 },
                        { kind: 'stat', ref: 'phase1-area', span: 3, off: '-24px', fact: true },
                        { kind: 'img', file: 'building-entrance.jpg', alt: 'Entrance and gate, architect render', ratio: '4 / 3', span: 3, off: '20px' },
                        { kind: 'stat', ref: 'flight-corridors', span: 3, off: '-8px', fact: true },
                    ],
                },
                {
                    type: 'defs', items: [
                        { label: 'What it is', text: 'A controlled testing environment where industry, researchers and government agencies safely test and validate aircraft, operations and infrastructure, in coordination with the relevant authorities.' },
                        { label: 'Objective', text: 'To speed up Advanced Air Mobility through one structured platform for testing, regulatory validation, operational development and ecosystem collaboration, with safety, compliance and scalability built in.' },
                    ],
                },
                { type: 'full', file: 'overview-aerial.jpg', alt: 'Aerial view of the sandbox site', kicker: 'Sungai Batu Pahat', caption: 'Where Malaysia’s low-altitude future gets proven.' },
            ],
        },
        {
            id: 'need', nav: 'Why it exists', tone: 'graphite',
            eyebrow: 'The need',
            title: 'Technology is ready. The *testing ground* is not.',
            lead: 'Malaysia already has drone innovation, but too few places to prove it in real conditions. The sandbox closes five gaps.',
            aside: [{
                type: 'defs', title: 'Why low altitude matters', items: [
                    { label: 'Roads', text: 'connected cities.' },
                    { label: 'The internet', text: 'connects people.' },
                    { label: 'Low-altitude airspace', text: 'connects the future, as a new economic layer.' },
                ],
            }],
            blocks: [
                {
                    type: 'pairs', head: ['The gap', 'What the sandbox provides'], items: [
                        { gap: 'Many drone technologies exist', gapText: 'Innovation is happening, but it stays at prototype stage.', answer: 'A real testing environment', answerText: 'Real-world conditions, not just a lab.' },
                        { gap: 'Limited real-world testing space', gapText: 'Not enough room to test and prove.', answer: 'Safe, controlled operational space', answerText: 'A secure airspace to test, learn and improve.' },
                        { gap: 'A gap between research and deployment', gapText: 'Prototypes stay prototypes.', answer: 'A platform for BVLOS validation', answerText: 'Beyond Visual Line of Sight needs real data, not just simulation.' },
                        { gap: 'Industry lacks a validation platform', gapText: 'Hard to validate, hard to scale.', answer: 'A training and competency ecosystem', answerText: 'Skilled, certified people are the backbone of the industry.' },
                        { gap: 'Regulators need real operational data', gapText: 'Policy needs real operational evidence.', answer: 'Academia, industry and government together', answerText: 'Working together to build a sustainable ecosystem.' },
                    ],
                },
                {
                    type: 'marquee', speed: 55, ratio: '16 / 10', items: [
                        { file: 'need-1.jpg', alt: 'Drone prototype on a test bench' },
                        { file: 'need-2.jpg', alt: 'Operator at a ground control station' },
                        { file: 'need-3.jpg', alt: 'Drone over paddy fields' },
                        { file: 'need-4.jpg', alt: 'Engineers reviewing flight data' },
                        { file: 'need-5.jpg', alt: 'Cargo drone taking off' },
                    ],
                },
            ],
        },
        {
            id: 'mission', nav: 'Mission', tone: 'yellow',
            eyebrow: 'Core mission',
            title: 'What we *do* in the sandbox.',
            lead: 'Build a complete ecosystem for drone research and development, centred on a safe, controlled and fully functional mock-up aerodrome, where drone technology, next-generation aerial mobility and Unmanned Traffic Management (UTM) systems are tested and validated.',
            aside: [{
                type: 'defs', title: 'Objectives', items: [
                    { label: 'A national ecosystem for secure drone R&D', text: 'New drone technologies are researched, developed and proven in real operating conditions.' },
                    { label: 'Build talent and collaboration', text: 'Skills development, public engagement and collaborative R&D.' },
                    { label: 'Test-based operational guidelines', text: 'Real-world feedback that improves drone operating standards.' },
                ],
            }],
            blocks: [{
                type: 'tabs', items: [
                    { tab: 'BVLOS flight testing', file: 'mission-bvlos.jpg', title: 'BVLOS flight testing', text: 'Conduct safe, structured Beyond Visual Line of Sight flights in real-world conditions.' },
                    { tab: 'Technology validation', file: 'mission-validation.jpg', title: 'Technology validation', text: 'Validate systems, payloads, communications and sense-and-avoid technologies.' },
                    { tab: 'Operational testing', file: 'mission-operations.jpg', title: 'Operational testing (real missions)', text: 'Simulate real missions and use cases to prove operational feasibility and reliability.' },
                    { tab: 'Training and certification', file: 'mission-training.jpg', title: 'Training and certification', text: 'Develop skilled operators through structured training and certification programmes.' },
                    { tab: 'Data for regulators', file: 'mission-data.jpg', title: 'Data collection for regulators', text: 'Generate high-quality airspace and operational data to support regulators.' },
                    { tab: 'SOP and safety framework', file: 'mission-sop.jpg', title: 'SOP and safety framework', text: 'Build standard operating procedures and a safety framework for the industry.' },
                ],
            }],
        },
        {
            id: 'facilities', nav: 'Facilities', tone: 'dark',
            note: 'These facilities are planned. Images are architect renders and concepts, not finished buildings.',
            eyebrow: 'Facilities',
            title: 'A functional *mock-up* aerodrome.',
            aside: [
                { type: 'tags', title: 'Infrastructure', items: ['Dedicated low-altitude test range', 'Altitude zones for different operating scenarios', 'Purpose-built vertiports for take-off and landing', 'Autonomous charging stations', 'Maintenance facilities'] },
                { type: 'tags', title: 'Talent and collaboration', items: ['Partnerships with government, industry and academia', 'Training programmes', 'Public demonstrations', 'Joint R&D initiatives'] },
            ],
            blocks: [{
                type: 'tabs', items: [
                    { tab: 'Vertiport', file: 'vertiport.jpg', title: 'Vertiport', text: 'Purpose-built pads for take-off and landing of drones and future eVTOL aircraft.' },
                    { tab: 'Test flight corridor', file: 'test-flight-corridor.jpg', title: 'Test flight corridor', text: 'A dedicated low-altitude range with altitude zones for different operating scenarios.' },
                    { tab: 'Drone hub', file: 'drone-hub.jpg', title: 'Drone hub', text: 'Staging, charging and dispatch for drone fleets and cargo missions.' },
                    { tab: 'Research and maintenance', file: 'research-maintenance.jpg', title: 'Research and maintenance facility', text: 'Workshops for building, testing and maintaining unmanned aircraft.' },
                    { tab: 'Flight simulator', file: 'flight-simulator.jpg', title: 'Flight simulator', text: 'Operator training and mission rehearsal before real flights.' },
                    { tab: 'Radar, comms and UTMS', file: 'radar-utms.jpg', title: 'Radar, communication system and UTMS', text: 'Surveillance, communication links and Unmanned Traffic Management for the whole airspace.' },
                    { tab: 'Main building', file: 'hangar-interior.jpg', title: 'Phase 1 main building', text: 'The hangar and operations building planned for Phase 1 (architect render).' },
                ],
            }],
        },
        {
            id: 'applications', nav: 'Applications', tone: 'graphite',
            eyebrow: 'Applications',
            title: 'One airspace, six *national* applications.',
            lead: 'Shared airspace, multiple missions, real data for real decisions, in a safe and controlled environment.',
            blocks: [{
                type: 'hscroll', items: [
                    { title: 'Security and surveillance', file: 'app-security.jpg', text: 'Real-time monitoring for border security, critical areas and situational awareness.', tag: 'Faster detection. Stronger response.' },
                    { title: 'Logistics and delivery', file: 'app-logistics.jpg', text: 'Autonomous delivery of medicines and essentials, including to remote communities.', tag: 'Smarter logistics. Better connectivity.' },
                    { title: 'Agriculture monitoring', file: 'app-agriculture.jpg', text: 'Precision agriculture through crop health analysis, livestock monitoring and smart farm insights.', tag: 'Higher yield. Sustainable future.' },
                    { title: 'Disaster response', file: 'app-disaster.jpg', text: 'Rapid assessment, search and rescue and emergency support when every second counts.', tag: 'Quick action. Saves lives.' },
                    { title: 'Infrastructure inspection', file: 'app-inspection.jpg', text: 'Safer, more efficient inspection of towers, bridges, pipelines and critical infrastructure.', tag: 'Safer inspections. Lower risk and cost.' },
                    { title: 'Advanced Air Mobility (AAM)', file: 'app-aam.jpg', text: 'Enabling future air taxi operations and regional aerial mobility for smart, connected cities.', tag: 'Future mobility. Connecting people.' },
                ],
            }],
        },
        {
            id: 'perlis', nav: 'Why Perlis', tone: 'yellow',
            eyebrow: 'Location',
            title: 'Why *Perlis.*',
            lead: 'A strategic environment for future low-altitude innovation: positioned in the northern corridor, with vast, less congested airspace.',
            aside: [{
                type: 'defs', items: [
                    { label: 'Open airspace', text: 'More space, more possibilities.' },
                    { label: 'Flexible corridors', text: 'Customisable routes and volumes for BVLOS testing and operations.' },
                    { label: 'Connectivity and accessibility', text: 'Well connected to infrastructure, universities and innovation partners.' },
                    { label: 'Natural advantage', text: 'Geography and terrain that support safe testing and operations.' },
                ],
            }],
            blocks: [
                { type: 'full', file: 'perlis-overview.jpg', alt: 'Perlis, aerial view', kicker: 'Perlis', caption: 'Open skies in Malaysia’s northern corridor.' },
                {
                    type: 'grid', cols: 3, items: [
                        { title: 'Low population density', text: 'Minimal impact on daily life and communities. Ideal for safe testing and operations.' },
                        { title: 'Less airspace congestion', text: 'Fewer restrictions, simpler approvals and more flexible operations.' },
                        { title: 'Suitable terrain for testing', text: 'A diverse landscape supporting multiple use cases and scenarios.' },
                        { title: 'Safe and controlled environment', text: 'Lower-risk setting for testing, validation and training.' },
                        { title: 'Potential new tech hub', text: 'Catalysing economic growth, jobs, investment and regional development.' },
                    ],
                },
            ],
        },
        {
            id: 'site', nav: 'Site', tone: 'dark', src: 'psb-deck',
            eyebrow: 'Site and corridors',
            title: 'The site and its *planned* corridors.',
            aside: [{
                type: 'defs', items: [
                    { label: 'Location', text: 'Sungai Batu Pahat Mango Farm (PKENPs), Perlis, beside the COE-UAS and Boomslang runway.' },
                    { label: 'Site size', text: '{mango-farm-area} in total, with a {phase1-area} proposed Phase 1 development area.' },
                    { label: 'Corridors', text: 'East to Timah Tasoh Dam, and west to Langkawi Island via Kuala Perlis.' },
                ],
            }],
            blocks: [{
                type: 'tabs', items: [
                    { group: 'Site', tab: 'Project site', file: 'project-site.jpg', text: 'The sandbox site in Perlis, marked in red.' },
                    { group: 'Site', tab: 'Site and runway', file: 'site-aerial.jpg', text: 'The sandbox site area in Sungai Batu Pahat, which also contains the runway that will be upgraded.' },
                    { group: 'Site', tab: 'Mango farm, 19.7 ha', file: 'mango-farm-site.jpg', text: 'The proposed development area at Sungai Batu Pahat Mango Farm, with the Phase 1 area outlined.' },
                    { group: 'Site', tab: 'Phase 1 area, 2.9 ha', file: 'phase1-area.jpg', text: 'The proposed Phase 1 development area.' },
                    { group: 'Site', tab: 'Ground photos', file: 'site-photos.jpg', text: 'The Phase 1 area photographed from four directions.' },
                    { group: 'Site', tab: 'Phase 1 plan', file: 'site-plan.jpg', text: 'Architect’s concept: guard house, main building, EV parking, parking, motorcycle parking, helipad, vertiport and lake.' },
                    { group: 'Corridors', tab: 'East to Timah Tasoh', file: 'corridor-east-1.jpg', text: 'From the sandbox heading east, a flight path corridor will lead to Timah Tasoh Dam through rivers and paddy fields.' },
                    { group: 'Corridors', tab: 'East: the loop', file: 'corridor-east-2.jpg', text: 'The corridor heads toward Timah Tasoh Dam and turns back toward Sungai Batu Pahat.' },
                    { group: 'Corridors', tab: 'West to Langkawi', file: 'corridor-west-1.jpg', text: 'The corridor heads toward Kuala Perlis and on to Langkawi Island via the upper river area and paddy fields.' },
                    { group: 'Corridors', tab: 'West: overview', file: 'corridor-west-2.jpg', text: 'An overall picture of the corridor heading west to Langkawi Island via the Kuala Perlis sea.' },
                ],
            }],
        },
        {
            id: 'history', nav: 'History', tone: 'yellow',
            eyebrow: 'Build history',
            title: 'How the sandbox *came together.*',
            lead: 'From a budget announcement to a site and its first partnerships. Every entry names its source. To add a milestone, add one entry at the end.',
            blocks: [{
                type: 'timeline', fact: true, items: [
                    {
                        date: '10 Oct 2025', status: 'done', title: 'Announced in Budget 2026', src: 'bernama-budget-2026',
                        text: 'Budget 2026 set aside RM{budget-2026} million for the aeronautics sector, with UniMAP named to develop the Air Space Sandbox in Sungai Batu Pahat.',
                    },
                    {
                        date: '11 Oct 2025', status: 'done', title: 'UniMAP backs the national direction', src: 'bernama-budget-2026',
                        text: 'UniMAP’s Vice-Chancellor said the project fits the aim of making Malaysia a regional leader in aviation and drone technology, with research across logistics, mapping, smart agriculture and security.',
                    },
                    {
                        date: '12 Jan 2026', status: 'done', title: 'Concept model shown', src: 'sinar-harian-drone-autobahn',
                        text: 'A development model of the sandbox was presented in Sungai Batu Pahat, with the plan described as a structured drone test corridor, likened to a drone version of the autobahn.',
                    },
                    {
                        date: 'Apr 2026', status: 'done', title: 'Vertiport Malaysia partnership', src: 'utusan-mou-apr-2026',
                        text: 'An MoU between MHS and Vertiport Malaysia Sdn Bhd was signed at Sungai Batu Pahat (reported 15 April). UniMAP also said it plans a 2 km runway with the state government for training, flight and drone maintenance.',
                    },
                    {
                        date: 'May 2026', status: 'done', title: 'Plan to scale to other states', src: 'utusan-jobs-may-2026',
                        text: 'The head of COE-UAS said what is tested and validated in Sungai Batu Pahat could be scaled to other states in stages.',
                    },
                ],
            }],
        },
        {
            id: 'roadmap', nav: 'Roadmap', tone: 'graphite', src: 'psb-deck',
            note: 'This is a plan, not a record of what has been built. Dates and scope may change.',
            eyebrow: 'Roadmap',
            title: 'Development roadmap, *2026 to 2030+.*',
            aside: [
                { type: 'tags', title: 'Strategic enablers', items: ['Infrastructure readiness', 'Regulatory alignment', 'Technology maturity', 'Industry participation', 'Investment growth'] },
                {
                    type: 'defs', title: 'Long-term vision', items: [
                        { label: 'Future mobility', text: 'AAM, eVTOL, autonomous mobility.' },
                        { label: 'Autonomous airspace', text: 'Safe, smart, connected, scalable.' },
                        { label: 'Digital airspace management', text: 'UTM, U-DEF, AI, automation.' },
                        { label: 'High-tech industry growth', text: 'Innovation, startups, R&D, commercialisation.' },
                        { label: 'Low altitude economy', text: 'Jobs, investment, productivity, national growth.' },
                    ],
                },
            ],
            blocks: [{
                type: 'tabs', items: [
                    {
                        tab: 'Phase 1', file: 'phase-1.jpg', meta: 'Mid 2026 – Early 2027', title: 'Foundation and initial operational setup',
                        text: 'Establish the core operational, technological and governance foundation for safe, controlled low-altitude airspace operations.',
                        groups: [
                            { title: 'Site development', items: ['Site preparation', 'Initial operational area', 'Access and basic utilities', 'Operational safety zone'] },
                            { title: 'Command and control centre (basic)', items: ['Initial operations control', 'Basic communication systems', 'Operational monitoring', 'Initial flight operations management'] },
                            { title: 'Communication infrastructure', items: ['Operational communication', 'Telemetry support', 'Monitoring infrastructure', 'Initial surveillance capability'] },
                            { title: 'Initial operations', items: ['Early demonstration flights', 'Basic operation validation', 'Basic BVLOS operations', 'Initial operational data'] },
                            { title: 'Governance and regulatory alignment', items: ['Operational SOP development', 'Safety framework', 'Regulatory coordination', 'Governance framework'] },
                        ],
                        outcomes: ['Initial operational capability', 'Basic operational infrastructure', 'Basic safety systems', 'Early validation platform', 'Foundation for ecosystem development'],
                    },
                    {
                        tab: 'Phase 2', file: 'phase-2.jpg', meta: 'Mid 2027 – 2028', title: 'Operational validation and ecosystem expansion',
                        text: 'Build a safe, scalable and resilient airspace ecosystem that speeds up innovation, drives economic growth and positions Malaysia as a regional leader in Urban Air Mobility.',
                        groups: [
                            { title: 'UTM system development', items: ['Digital airspace management', 'Flight authorisation', 'Operational monitoring', 'Traffic coordination'] },
                            { title: 'BVLOS operation expansion', items: ['Operational corridors', 'Long-range validation', 'Multi-platform testing'] },
                            { title: 'Training and simulation centre', items: ['Operator training facilities', 'Operation simulation centre', 'Multi-agency training', 'Safety training'] },
                            { title: 'Safety and security enhancement', items: ['Surveillance enhancement', 'Emergency response systems', 'Safety monitoring', 'Compliance monitoring'] },
                            { title: 'Industry and startup ecosystem', items: ['Technology demonstration', 'Startup acceleration', 'Commercialisation support', 'Industry collaboration'] },
                        ],
                        outcomes: ['Mature BVLOS operations at scale', 'Proven safety and security framework', 'Stronger ecosystem and industry participation', 'Multi-stakeholder partnerships', 'Global recognition in UAM innovation'],
                    },
                    {
                        tab: 'Phase 3', file: 'phase-3.jpg', meta: '2028 – 2029', title: 'Advanced airspace ecosystem development',
                        groups: [
                            { title: 'Advanced digital airspace management', items: ['Advanced airspace management', 'Data integration platform', 'Advanced surveillance system', 'Autonomous operation management'] },
                            { title: 'Future air mobility demonstration', items: ['AAM operation simulation', 'Vertiport demonstration', 'eVTOL integration studies', 'Future mobility simulation'] },
                            { title: 'Operation corridor expansion', items: ['Autonomous maritime operations', 'Aerial logistics operations', 'Inter-zone operations', 'Long-range operations'] },
                            { title: 'R&D and international collaboration', items: ['International collaboration', 'Joint technology development', 'Global benchmarking', 'Advanced validation activities'] },
                        ],
                        outcomes: ['National validation platform', 'AAM demonstration hub', 'Advanced autonomous operations', 'Global R&D collaboration'],
                    },
                    {
                        tab: 'Phase 4', file: 'phase-4.jpg', meta: '2029 – 2030+', title: 'Sustainability and future mobility integration',
                        groups: [
                            { title: 'Sustainable operations', items: ['Commercial and business model', 'Financial sustainability', 'Operational efficiency'] },
                            { title: 'Smart airspace integration', items: ['Integration with national systems', 'Smart city and smart logistics', 'Data-driven operations'] },
                            { title: 'Regional collaboration (ASEAN)', items: ['ASEAN sandbox collaboration', 'Regional interoperability', 'Cross-border operations'] },
                            { title: 'Global partnerships', items: ['International technology partners', 'Global validation network', 'Strategic investments'] },
                        ],
                        outcomes: ['Regional low-altitude airspace hub', 'International validation centre', 'Sustainable future mobility ecosystem', 'Economic and industry growth'],
                    },
                ],
            }],
        },

        /* ---------- Hidden until real, sourced entries exist. Fill in, then remove `visible: false`. ---------- */
        {
            id: 'awards', nav: 'Awards', tone: 'yellow', visible: false,
            eyebrow: 'Recognition',
            title: 'Awards and *accreditation.*',
            lead: 'Recognition and certificates received by the Perlis Airspace Sandbox.',
            blocks: [{
                type: 'people', ratio: '4 / 3', items: [
                    { name: 'Award name', role: 'Awarded by, year', file: 'award-1.jpg', src: 'add-source-id' },
                ],
            }],
        },
        {
            id: 'team', nav: 'Team', tone: 'dark',
            eyebrow: 'The people',
            title: 'Research *team.*',
            lead: 'UniMAP is uniquely positioned to lead the low-altitude economy, through research excellence, industry partnerships and a real-world focus.',
            aside: [{
                type: 'grid', cols: 1, items: [
                    { title: 'Strong experience in UAS research', text: 'Years of focused research in UAS technologies, systems and applications.' },
                    { title: 'Proven track record in drone development', text: 'Multiple UAV platforms and systems developed for real-world use.' },
                    { title: 'Focus on real-world implementation', text: 'From research to operations, bridging the gap to real impact.' },
                ],
            }],
            blocks: [{
                type: 'people', items: [
                    { name: 'Prof. Ir. Ts. Dr. Hazry bin Haji Desa', role: 'Centre of Excellence for Unmanned Aerial Systems (COE-UAS), Universiti Malaysia Perlis', file: 'team-hazry.jpg', src: 'psb-deck', fact: true },
                    /* Add each real team member here with their own role and, if possible, a profile link as a source. */
                    { name: 'Team member name', role: 'Role, institution', file: 'team-2.jpg', visible: false },
                ],
            }],
        },
        {
            id: 'visiting', nav: 'Visiting fellows', tone: 'graphite', visible: false,
            eyebrow: 'The people',
            title: 'Visiting research *fellows.*',
            lead: 'Researchers from partner universities and institutes who work with the sandbox.',
            blocks: [{ type: 'people', items: [{ name: 'Fellow name', role: 'Institution, country', file: 'visiting-1.jpg', src: 'add-source-id' }] }],
        },
        {
            id: 'advisory', nav: 'Industry fellows', tone: 'dark', visible: false,
            eyebrow: 'The people',
            title: 'Industry advisory *fellows.*',
            lead: 'Industry leaders who guide the sandbox on technology, operations and commercial direction.',
            blocks: [{ type: 'people', items: [{ name: 'Fellow name', role: 'Company, position', file: 'advisory-1.jpg', src: 'add-source-id' }] }],
        },
        {
            id: 'advisors', nav: 'Advisors', tone: 'graphite', visible: false,
            eyebrow: 'The people',
            title: '*Advisors.*',
            lead: 'Senior advisors supporting policy, safety and strategy.',
            blocks: [{ type: 'people', items: [{ name: 'Advisor name', role: 'Organisation, position', file: 'advisor-1.jpg', src: 'add-source-id' }] }],
        },
        {
            id: 'partners', nav: 'Partners', tone: 'yellow',
            eyebrow: 'Partners',
            title: 'Strategic *partners.*',
            lead: 'No single entity can do this alone. A collaborative ecosystem is the key to Malaysia’s low-altitude future.',
            blocks: [
                {
                    type: 'grid', cols: 3, items: [
                        { title: 'University', tag: 'Research, talent and innovation', text: 'We create knowledge and future talent.' },
                        { title: 'Industry', tag: 'Deployment and commercialisation', text: 'We turn innovation into real solutions and market value.' },
                        { title: 'Government', tag: 'National coordination and support', text: 'We provide policy, funding and national direction.' },
                        { title: 'Agencies', tag: 'Real operational use cases', text: 'We are the real users, driving real-world impact.' },
                        { title: 'Regulator', tag: 'Safety, governance and compliance', text: 'We ensure safety, trust and responsible growth.' },
                    ],
                },
                {
                    /* Only list an organisation here after it has agreed to be named. The MoU with Vertiport Malaysia
                       and MHS is the one partnership with an independent source (see Build history). */
                    type: 'logos', fact: true, groups: [
                        { title: 'Supported by', items: ['UniMAP', 'MRANTI', 'NAICO', 'MIGHT', 'CAAM', 'MOF'], src: 'psb-deck' },
                        { title: 'Managed and designed by', items: ['Vertiport Malaysia', 'Araken'], src: 'psb-deck' },
                        { title: 'Collaborators', items: ['EHANG', 'TCAB', 'MHS Aviation'], src: ['psb-deck', 'utusan-mou-apr-2026'] },
                        { title: 'Also credited', items: ['FUTURISE', 'MCMC', 'STRIDE', 'SIRIM'], src: 'psb-deck' },
                    ],
                },
            ],
        },
        {
            id: 'join', nav: 'Join', tone: 'dark', align: 'center',
            eyebrow: 'Join the sandbox',
            title: 'Have a *technology* to test?',
            blocks: [{ type: 'cta', text: 'Submit your Expression of Interest and test in a structured, real-world low-altitude airspace environment.', label: 'Apply to participate', href: '/#join', word: 'Perlis' }],
        },
    ],
};

export default about;
