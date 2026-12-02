/* ==========================================================================
   HOME PAGE DATA  (resources/js/data/PSB-data/homeData.js)

   THE IDEA
   The Home page does NOT repeat what the other pages already say.
   - Only the HERO owns its content (headline, buttons, four numbers, ticker).
   - Every other section is a short TEASER that links to the page that owns the full story.
   - News, events, gallery and partner names are READ from mediaData.js / aboutData.js,
     so you edit them once, in the page that owns them, and Home follows automatically.

   HOW TO EDIT (no JSX needed)
   UPDATE  change the text inside the quotes
   ADD     copy one whole { ... }, line inside a list, paste it under the last one, edit it
   DELETE  delete that line, OR set  active: false  to hide it without deleting
   REORDER move a line up/down inside a list, or move a key inside `layout`
   HIDE A WHOLE SECTION   remove its key from `layout` (bottom of "PAGE ORDER")

   WHERE THE BUTTONS GO
   1. Every destination lives ONCE in `routes` (first block below).
   2. Every reusable button lives ONCE in `buttons` (second block).
   3. Sections use  buttons.xxx  or  { label, href }.  Change a link in one place, it changes everywhere.
   href rules:  '/about'  = another page   '/about#roadmap' = a section on that page
                '#activity' = scroll on THIS page   'https://…' = external site (new tab)

   Headings: wrap words in *asterisks* to highlight them.
   Images:   pic('key', 'alt text')  -> a key from mediaData.js `images` (e.g. 'site-aerial'),
             or a path such as pic('/images/my-photo.jpg', 'alt').
             An unknown key shows a demo photo, so replace those before launch.
========================================================================== */

import about from './aboutData';
import {
    news as mediaNews,
    events as mediaEvents,
    gallery as mediaGallery,
    images as mediaImages,
} from './mediaData';

/* ------------------------- helpers (no need to edit) -------------------- */
export const pic = (key, alt = '', w = 1000, h = 700) => ({
    src: mediaImages[key] || (String(key).startsWith('/') ? key : `https://picsum.photos/seed/${key}/${w}/${h}`),
    alt,
});
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const asDate = (s) => new Date(`${s}T00:00:00`);

/* ==========================================================================
   1. ROUTES — every page this site can link to. Keep in sync with routes/web.php
========================================================================== */
export const routes = {
    home: '/',
    about: '/about',
    opportunities: '/opportunities',
    services: '/services',
    siteInfo: '/siteinfo',
    media: '/media',
    faq: '/FAQ',
    contact: '/contact',
    apply: '/apply',
    innovation: '/innovation',
};

/* ==========================================================================
   2. BUTTONS — the master list. label = text on the button, href = where it goes.
   Add a line to make a new reusable button, then use it as  buttons.yourKey  below.

   key             label                       goes to
   apply           Apply to Participate        /apply
   seeActivity     See current activity        #activity (scrolls on Home)
   aboutSandbox    About the sandbox           /about
   roadmap         See the full roadmap        /about#roadmap
   opportunities   See opportunities           /opportunities
   services        See our services            /services
   siteInfo        Visit the site page         /siteinfo
   allNews         All news                    /media#news
   allEvents       All events                  /media#events
   fullGallery     Open the gallery            /media#gallery
   allPartners     Meet all partners           /about#partners
   faq             Read the FAQ                /FAQ
   contact         Contact the team            /contact
========================================================================== */
export const buttons = {
    apply: { label: 'Apply to Participate', href: routes.apply },
    seeActivity: { label: 'See current activity', href: '#activity' },
    aboutSandbox: { label: 'About the sandbox', href: routes.about },
    roadmap: { label: 'See the full roadmap', href: `${routes.about}#roadmap` },
    opportunities: { label: 'See opportunities', href: routes.opportunities },
    services: { label: 'See our services', href: routes.services },
    siteInfo: { label: 'Visit the site page', href: routes.siteInfo },
    allNews: { label: 'All news', href: `${routes.media}#news` },
    allEvents: { label: 'All events', href: `${routes.media}#events` },
    fullGallery: { label: 'Open the gallery', href: `${routes.media}#gallery` },
    allPartners: { label: 'Meet all partners', href: `${routes.about}#partners` },
    faq: { label: 'Read the FAQ', href: routes.faq },
    contact: { label: 'Contact the team', href: routes.contact },
};

/* ==========================================================================
   3. PAGE ORDER — move a key to rearrange, delete a key to hide that section.
========================================================================== */
export const layout = [
    'hero', 'activity', 'explore', 'paths', 'status', 'news', 'events', 'gallery', 'partners', 'apply',
];

export const labels = {
    hero: 'Home', activity: 'Current activity', explore: 'Explore', paths: 'Find your way', status: 'Where we are',
    news: 'News', events: 'Events', gallery: 'Gallery', partners: 'Partners', apply: 'Apply',
};

/* short names for the always-visible top navigation (falls back to `labels`) */
export const nav = {
    hero: 'Home', activity: 'Activity', explore: 'Explore', paths: 'Your way', status: 'Progress',
    news: 'News', events: 'Events', gallery: 'Gallery', partners: 'Partners', apply: 'Apply',
};

/* ==========================================================================
   HERO — the only section with its own content
========================================================================== */
export const hero = {
    slogan: 'Innovating today, connecting tomorrow.',
    title: 'Malaysia’s first real-world testing ground for *low-altitude airspace*',
    lede: 'A national platform for testing, validation and future airspace innovation, where drones, air taxis and autonomous cargo move from prototype to proven operation.',
    primaryCta: buttons.apply,
    secondaryCta: buttons.seeActivity,
    stats: [
        { to: 4, label: 'Development phases, 2026 – 2030+' },
        { to: 2, label: 'Planned corridors: Timah Tasoh Dam & Langkawi' },
        { to: 6, label: 'National application areas' },
        { to: 30, suffix: ' ha', label: 'Sandbox land area (about)' },
    ],
    ticker: ['Innovating today, connecting tomorrow', 'Security & Surveillance', 'Logistics & Delivery', 'Agriculture Monitoring', 'Disaster Response', 'Infrastructure Inspection', 'Advanced Air Mobility'],
};

/* ==========================================================================
   CURRENT ACTIVITY — live banners. This is Home-only news ("what is happening now").
   status: live | open | upcoming | done       enabled:false hides the whole section
   link  : optional { label, href } or buttons.xxx. Delete the line for no button.
========================================================================== */
export const activity = {
    enabled: true,
    kicker: 'Happening now',
    items: [
        {
            active: true, status: 'live', tag: 'Phase 1 · In progress', title: 'Site development & initial operations',
            text: 'Site preparation, basic command & control, communications and early BVLOS demonstration flights are under way at Sungai Batu Pahat.',
            date: 'Mid 2026 – Early 2027', image: pic('act-site', 'Site development', 1600, 900), link: buttons.roadmap,
        },
        {
            active: true, status: 'open', tag: 'Call for participants', title: 'Now open: apply to test in the sandbox',
            text: 'Manufacturers, operators, universities and agencies can express interest and define a test activity. (Sample text: replace.)',
            date: 'Rolling intake', image: pic('act-apply', 'Apply to participate', 1600, 900), link: buttons.apply,
        },
        {
            active: true, status: 'upcoming', tag: 'Corridor survey', title: 'Planning the flight corridors',
            text: 'Eastbound to Timah Tasoh Dam, and westbound via Kuala Perlis to Langkawi Island across rivers, paddy fields and sea.',
            date: 'Date TBC', image: pic('act-corridor', 'Flight corridor', 1600, 900), link: { label: 'See the corridors', href: `${routes.siteInfo}#airspace` },
        },
    ],
};

/* ==========================================================================
   EXPLORE — one card per page. Short teaser only; the full story is on the page.
   tag = small label on the card (optional).
========================================================================== */
export const explore = {
    title: 'Explore the *sandbox*',
    lede: 'Everything about the sandbox lives on its own page. Pick where you want to go.',
    items: [
        { active: true, tag: 'The story', title: 'About the sandbox', text: 'What it is, why Perlis, and who is behind it.', image: pic('site-aerial', 'Aerial view of the sandbox site'), href: routes.about },
        { active: true, tag: 'Take part', title: 'Opportunities', text: 'Ways to participate, testing areas and open calls.', image: pic('city-evtol', 'eVTOL over a connected city'), href: routes.opportunities },
        { active: true, tag: 'Support', title: 'Services', text: 'The ten kinds of support we give participants.', image: pic('render-hangar', 'Hangar interior render'), href: routes.services },
        { active: true, tag: 'On the ground', title: 'Site information', text: 'Location, facilities, airspace, weather and downloads.', image: pic('site-field-2', 'Northern field at the site'), href: routes.siteInfo },
        { active: true, tag: 'Stay updated', title: 'Media Centre', text: 'News, press releases, events and the photo gallery.', image: pic('poster-sandbox', 'Sandbox poster'), href: routes.media },
        { active: true, tag: 'Quick answers', title: 'FAQ', text: 'Short answers to the most common questions.', image: pic('roadmap-phases', 'Four-phase roadmap'), href: routes.faq },
    ],
};

/* ==========================================================================
   FIND YOUR WAY — "I am… take me to…". Pure navigation, no repeated content.
========================================================================== */
export const paths = {
    title: 'Not sure where to *start?*',
    lede: 'Tell us who you are and we will take you to the right place.',
    items: [
        { active: true, who: 'I build aircraft or systems', text: 'See how companies test and demonstrate.', href: `${routes.opportunities}#ways` },
        { active: true, who: 'I work in government or regulation', text: 'See government-led trials and what the team supports.', href: `${routes.opportunities}#areas` },
        { active: true, who: 'I am a researcher or student', text: 'See research opportunities and benefits.', href: `${routes.opportunities}#benefits` },
        { active: true, who: 'I want to visit the site', text: 'Find the location, access and visiting details.', href: `${routes.siteInfo}#location` },
        { active: true, who: 'I am from the press', text: 'News, press releases and media contacts.', href: `${routes.media}#press` },
        { active: true, who: 'I am just curious', text: 'Start with the story of the sandbox.', href: routes.about },
    ],
};

/* ==========================================================================
   STATUS — one small "where are we now" strip. Change `current` as the project moves.
   (The full roadmap with all the detail stays on the About page.)
========================================================================== */
export const status = {
    title: 'Where we are *now*',
    lede: 'A quick look at progress. The full roadmap is on the About page.',
    current: 1,                       /* 1 to 4: the phase that is running now */
    nowLabel: 'Current stage',
    nowText: 'Phase 1 is under way: the foundation of the site, the basic control centre and the first demonstration flights.',
    phases: [
        { n: 1, name: 'Foundation', when: 'Mid 2026 – Early 2027' },
        { n: 2, name: 'Validation & expansion', when: 'Mid 2027 – 2028' },
        { n: 3, name: 'Advanced airspace', when: '2028 – 2029' },
        { n: 4, name: 'Sustainability', when: '2029 – 2030+' },
    ],
    button: buttons.roadmap,
};

/* ==========================================================================
   NEWS / EVENTS / GALLERY — NOT written here. They are read from mediaData.js,
   so add or edit them in the Media Centre data and Home updates by itself.
   Here you only choose how many to show and where the "see all" button goes.
========================================================================== */
export const news = { title: 'Latest *news*', count: 3, button: buttons.allNews };
export const events = { title: 'Upcoming *events*', count: 3, button: buttons.allEvents };
export const gallery = { title: 'Sandbox *in pictures*', count: 8, button: buttons.fullGallery };

export const getLatestNews = (n = news.count) =>
    [...(mediaNews?.items || [])]
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .slice(0, n)
        .map((i) => ({
            id: i.id,
            date: asDate(i.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
            tag: i.category,
            title: i.title,
            text: i.summary,
            image: pic(i.image, i.title, 800, 560),
            href: `${routes.media}#news`,
        }));

export const getUpcomingEvents = (n = events.count) => {
    const today = ymd(new Date());
    return [...(mediaEvents?.items || [])]
        .filter((e) => e.date >= today)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)))
        .slice(0, n)
        .map((e) => {
            const d = asDate(e.date);
            return {
                id: e.id,
                day: String(d.getDate()).padStart(2, '0'),
                month: d.toLocaleDateString('en-GB', { month: 'short' }),
                title: e.title,
                where: e.location,
                type: e.type,
                image: pic(e.image, e.title, 700, 500),
                href: e.link && e.link !== '#' ? e.link : `${routes.media}#events`,
            };
        });
};

export const getGalleryPhotos = (n = gallery.count) =>
    (mediaGallery?.items || [])
        .filter((g) => g.type === 'photo')
        .slice(0, n)
        .map((g) => ({ src: mediaImages[g.image] || g.image, alt: g.title, album: g.album }));

/* ==========================================================================
   PARTNERS — names are read from the About page (section "partners" > logos),
   so there is one list to maintain. hideGroups = group titles you do not want on Home.
========================================================================== */
const aboutLogos = about?.sections?.find((s) => s.id === 'partners')?.blocks?.find((b) => b.type === 'logos');
export const partners = {
    title: 'Building *together*',
    lede: 'No single entity can do this alone. A collaborative ecosystem is the key to Malaysia’s low-altitude future.',
    hideGroups: ['Also credited'],
    groups: (aboutLogos?.groups || [{ title: 'Supported by', items: ['UniMAP', 'MRANTI', 'NAICO', 'MIGHT', 'CAAM', 'MOF'] }]),
    button: buttons.allPartners,
};

/* ==========================================================================
   APPLY — closing call to action + newsletter
   endpoint '' = demo mode (nothing is sent). Set e.g. '/api/subscribe' when ready.
========================================================================== */
export const apply = {
    title: 'Ready to *fly with us?*',
    text: 'Tell us what you want to test. The steps, requirements and the form are all on the Apply page.',
    primary: buttons.apply,
    secondary: buttons.contact,
    tertiary: buttons.faq,
    image: pic('apply-sunset', 'Perlis Airspace Sandbox', 1000, 1300),
    subscribe: {
        label: 'Subscribe for updates',
        text: 'Sandbox milestones, programmes and Advanced Air Mobility news, in your inbox.',
        placeholder: 'Email address',
        button: 'Subscribe',
        thanks: 'Thank you, you are subscribed.',
        error: 'Something went wrong. Please try again.',
        endpoint: '',
    },
};
