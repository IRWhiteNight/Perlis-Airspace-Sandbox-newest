import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import "../../../css/admin-PSB-css/admin-opportunities.css"; // shared theme (po-* classes)
import "../../../css/admin-PSB-css/admin-home.css"; // Home-only extras
import { toEditor, toPublic, getIn, setIn } from "../../data/PSB-data/homeData";

/* ====================================================================
   PSB ADMIN → HOME PAGE EDITOR            /admin/psb/home/*

   Edits EVERYTHING the public Home page (Pages/PSB/Home.jsx) shows, section by section:
     hero (headline, buttons, figures, ticker, BACKGROUND VIDEO / PICTURE) · activity · about
     (sandbox, objectives, features, facilities, vision + why UniMAP) · why · capabilities ·
     programmes · who · roadmap · site (location, land, Phase 1, corridors + map) · news ·
     events · gallery · partners · apply (steps, button, subscribe)
   plus page-level tabs: "Order of sections" (layout, labels, menu words), "Search & sharing" (SEO), "History".

   MADE FOR BEGINNERS
     • A 3-step guide, plain labels, a tip for every section, character counters.
     • The preview on the right is the REAL website (an iframe of the live page). It shows your
       unsaved edits as you type, and when you click or tab into ANY box on the left it scrolls to
       the exact place on the page and flashes it yellow.
       (Scrolling lives in this file. Showing your typing needs one small hook in Home.jsx:
       window.__psbPreview. Until then the preview shows the published site and a yellow note says so.)

   HOW IT WORKS
     • Every section is described once in SCHEMA below (fields, limits, rules). The same schema
       draws the form AND validates it. A new field = one line in SCHEMA.
     • Content shape = toEditor() from homeData.js. Home.jsx reads toPublic(content).

   SAMPLE DATA: works today (changes stay on screen only). Return an Inertia prop named `home`
   and it switches to LIVE mode:

   Inertia::render('admin/AdminPSBHome', [
       'section' => 'hero',       // optional: any SECTIONS key below
       'home' => [
           'content' => [...],    // toEditor() shape (store this JSON as-is in page_sections)
           'meta'    => [...],    // status, publishedAt, scheduledAt, hasUnpublishedChanges, updatedBy, updatedAt
           'catalog' => ['media' => []],   // { id, name, type: "image" | "video", alt, size, url }
           'history' => [...],    // audit_logs rows
           'liveUrl' => '/',      // public Home page address
       ],
   ]);

   Map the sidebar routes /admin/psb/home/{hero|activity|about|why|capabilities|programmes|who|
   roadmap|site|news|events|gallery|partners|apply} to this same component.
   LIVE mode requests are listed in ENDPOINTS. The controller must write audit_logs.
==================================================================== */

const BASE = "/admin/psb"; // keep in sync with psbRoutes.js
const ENDPOINTS = {
    save: `${BASE}/home`, // PUT   { content }       save as draft
    publish: `${BASE}/home/publish`, // POST  { content }       save + publish now
    schedule: `${BASE}/home/schedule`, // POST  { content, at }   save + publish later
    unpublish: `${BASE}/home/unpublish`, // POST
    upload: `${BASE}/media-library/upload`, // POST  multipart { file }  (images AND videos)
};
const DEFAULT_LIVE_URL = "/";
const MIN = 60 * 1000;

/* the 14 scenes of the public page, in default order. `key` = the section id used by Home.jsx */
const SECTIONS = [
    { key: "hero", label: "Top banner", hint: "Headline, buttons, background", tip: "This is the very first thing visitors see. You can change the headline, the two buttons, the four big numbers and the video or picture behind them." },
    { key: "activity", label: "Current activity", hint: "Banner slides under the top", tip: "A set of big banner pictures that change as the visitor scrolls. Use one slide for each thing that is happening now." },
    { key: "about", label: "The sandbox", hint: "About, facilities and vision", tip: "Explains what the sandbox is, its goals, its buildings and the long-term vision. Add a picture for each facility." },
    { key: "why", label: "Why it matters", hint: "The gap, the market, Perlis", tip: "Shows why the project is needed. Keep every number honest and always say where it came from in “Source note”." },
    { key: "capabilities", label: "What we do", hint: "What we do and national uses", tip: "A list of what the sandbox can test, and the real-life jobs drones can do in Malaysia." },
    { key: "programmes", label: "Programmes", hint: "Featured testing programmes", tip: "Each programme is one big picture card that slides sideways. A picture is needed for each one." },
    { key: "who", label: "Who can join", hint: "Participants and ways to join", tip: "Tell visitors who can take part and how." },
    { key: "roadmap", label: "Roadmap", hint: "Four phases, 2026 – 2030+", tip: "The timeline. The coloured bars are drawn from the “starts” and “ends” years, so 2026.5 means the middle of 2026." },
    { key: "site", label: "The site", hint: "Location, land, flight paths", tip: "Where the sandbox is, how big it is, and the planned flight paths. The first land figure is the total." },
    { key: "news", label: "News", hint: "Latest project updates", tip: "Short news cards. Leave the link empty if there is no article yet." },
    { key: "events", label: "Events", hint: "Upcoming dates", tip: "Upcoming events. If the date is not decided, write -- for the day." },
    { key: "gallery", label: "Gallery", hint: "Pictures and lightbox", tip: "Photo wall. The text you give each picture (alt text) is shown when a visitor opens it." },
    { key: "partners", label: "Partners", hint: "Roles, strength and logos", tip: "Who is involved. If a partner has no logo, its name is shown instead." },
    { key: "apply", label: "Apply and subscribe", hint: "Final call to action", tip: "The last section: how to apply, the Apply button and the email sign-up box." },
];
const SECTION_OF = { vision: "about" }; // data keys that belong to another section
const SEC_OPTIONS = SECTIONS.map((s) => [s.key, s.label]);

/* ====================================================================
   SCHEMA  (one description per section → form + validation)
   kinds: text | area | url | number | select | choice | toggle | image | video | strings | list | group
   text-like and number fields are REQUIRED unless `opt: true`; images only when `req: true`.
   show: (form) => boolean   hides a field depending on other values.
==================================================================== */

const HL = "Put *asterisks* around the words you want highlighted in yellow.";
const F = (kind) => (k, label, o = {}) => ({ k, kind, label, ...o });
const tx = F("text"), ar = F("area"), nu = F("number"), im = F("image"), sl = F("select"), tg = F("toggle"), ss = F("strings"), ls = F("list"), gr = F("group"), ur = F("url"), ch = F("choice"), vd = F("video");

const STAT_FIELDS = [
    nu("to", "Number", { narrow: true }),
    tx("prefix", "Before the number", { opt: true, max: 6, narrow: true, hint: "Example: RM" }),
    tx("suffix", "After the number", { opt: true, max: 8, narrow: true, hint: "Example: ha" }),
    nu("dec", "Decimal places", { opt: true, narrow: true }),
    tx("label", "Description", { max: 100 }),
];
const statSum = (s) => `${s.prefix || ""}${s.to}${s.suffix || ""}`;
const TT = (max = 80) => tx("title", "Title", { max });
const TXT = (max = 200, rows = 2) => ar("text", "Text", { max, rows });

const SCHEMA = {
    hero: [
        {
            title: "Background", text: "What plays behind the headline at the very top of the page.", fields: [
                gr("bg", "Hero background", {
                    fields: [
                        ch("type", "What should the background be?", { options: [["video", "Video", "A short looping video"], ["image", "Picture", "One still picture"]] }),
                        vd("video", "Background video", { show: (f) => f.hero.bg.type !== "image", hint: "Pick an MP4 from the Media Library. Short, silent loops under 20 MB work best. Leave empty to keep the default video." }),
                        im("poster", "Picture shown while the video loads (optional)", { show: (f) => f.hero.bg.type !== "image" }),
                        im("image", "Background picture", { show: (f) => f.hero.bg.type === "image", hint: "Use a wide landscape picture, at least 1920 pixels wide. Leave empty to keep the default video." }),
                    ],
                }),
            ],
        },
        { title: "Slogan and headline", fields: [tx("slogan", "Slogan", { max: 120, hint: "Only shows if the scrolling line below is empty." }), tx("title", "Headline", { max: 140, hint: HL }), ar("lede", "Supporting text", { max: 280 })] },
        {
            title: "Buttons", text: "Both buttons scroll to a section of the page.", grid: true, fields: [
                gr("primaryCta", "Main button", { fields: [tx("label", "Text", { max: 30 }), sl("to", "Scrolls to", { options: SEC_OPTIONS })] }),
                gr("secondaryCta", "Second button", { fields: [tx("label", "Text", { max: 30 }), sl("to", "Scrolls to", { options: SEC_OPTIONS })] }),
            ],
        },
        { title: "Key figures", text: "Counting numbers under the buttons.", fields: [ls("stats", "Figures", { name: "Figure", limit: 4, min: 1, row: true, def: { to: 0, prefix: "", suffix: "", dec: "", label: "" }, sum: statSum, fields: STAT_FIELDS })] },
        { title: "Scrolling line", text: "The yellow ticker under the hero.", fields: [ss("ticker", "Words", { name: "Word", limit: 10, max: 60 })] },
    ],

    activity: [
        { title: "Heading", fields: [tx("title", "Heading", { max: 60, hint: HL }), tx("kicker", "Small label", { opt: true, max: 60 })] },
        {
            title: "Slides", text: "Each slide is one full banner. Leave text boxes empty to show the picture alone.", fields: [
                ls("items", "Slides", {
                    name: "Slide", limit: 8, min: 1, collapse: true, def: { active: true, status: "live", tag: "", title: "", text: "", date: "", image: null }, sum: (s) => s.title || s.tag,
                    fields: [
                        tg("active", "Show this slide"),
                        sl("status", "Status", { options: [["live", "Live now"], ["open", "Open"], ["upcoming", "Upcoming"], ["done", "Done"]] }),
                        tx("tag", "Badge", { opt: true, max: 40 }), tx("title", "Title", { opt: true, max: 100 }),
                        ar("text", "Text", { opt: true, max: 280, rows: 3 }), tx("date", "Date or period", { opt: true, max: 40 }),
                        im("image", "Banner picture (16:9, wide)", { req: true }),
                    ],
                }),
            ],
        },
    ],

    about: [
        {
            title: "What is the sandbox?", fields: [
                tx("title", "Heading", { max: 80, hint: HL }),
                ls("rows", "Rows", { name: "Row", limit: 6, min: 1, def: { label: "", text: "" }, fields: [tx("label", "Label", { max: 40, narrow: true }), ar("text", "Text", { max: 500, rows: 3 })] }),
                im("image", "Picture"),
            ],
        },
        { title: "Objectives", fields: [tx("objectivesLabel", "Heading", { max: 40 }), ls("objectives", "Objectives", { name: "Objective", limit: 6, def: { title: "", text: "" }, fields: [TT(), TXT(240)] })] },
        {
            title: "Key features", fields: [tx("featuresLabel", "Heading", { max: 40 }), ls("features", "Feature groups", {
                name: "Group", limit: 4, collapse: true, def: { title: "", items: [] },
                fields: [TT(), ss("items", "Points", { name: "Point", limit: 8, max: 120 })],
            })],
        },
        {
            title: "Functional mock-up aerodrome", text: "Shown as a row of pictures that slides sideways.", fields: [tx("facilitiesLabel", "Heading", { max: 60 }), ls("facilities", "Facilities", {
                name: "Facility", limit: 8, collapse: true, def: { title: "", text: "", image: null }, fields: [TT(60), TXT(120), im("image", "Picture", { req: true })],
            })],
        },
        {
            title: "Strategic long-term vision", text: "Pyramid and “Why UniMAP”, shown under the facilities.", base: "vision", fields: [
                tx("kicker", "Small label", { opt: true, max: 60 }), tx("title", "Heading", { max: 100, hint: HL }), ar("text", "Introduction", { max: 300, rows: 3 }),
                ls("tiers", "Pyramid tiers (top to bottom)", { name: "Tier", limit: 6, min: 1, def: { title: "", text: "" }, fields: [TT(60), tx("text", "Keywords", { max: 100 })] }),
                tx("whyLabel", "Why UniMAP heading", { max: 40 }), ar("whyLede", "Why UniMAP introduction", { max: 300, rows: 3 }),
                ls("why", "Reasons", { name: "Reason", limit: 8, def: { title: "", text: "" }, fields: [TT(), TXT(200)] }),
            ],
        },
    ],

    why: [
        { title: "Heading and introduction", fields: [ar("lede", "Introduction", { max: 300, rows: 3 }), tx("title", "Heading", { max: 100, hint: HL }), im("image", "Picture")] },
        {
            title: "Roads, internet, airspace", text: "The three layers shown as a sequence.", fields: [
                ls("layers", "Layers", { name: "Layer", limit: 4, min: 1, row: true, def: { title: "", text: "", tag: "" }, fields: [tx("title", "Word", { max: 40 }), tx("text", "What it does", { max: 40 }), tx("tag", "Era", { max: 20, narrow: true })] }),
                tx("note1", "Closing line, first part", { max: 60 }), tx("note2", "Closing line, highlighted part", { max: 60 }),
            ],
        },
        { title: "The gaps today", text: "Shown as an accordion (click to open).", fields: [ls("gaps", "Gaps", { name: "Gap", limit: 6, min: 1, def: { title: "", text: "" }, fields: [TT(100), TXT(160, 2)] })] },
        { title: "Why Perlis", fields: [tx("perlisLabel", "Heading", { max: 80 }), ar("perlisNote", "Short note", { max: 200, rows: 2 }), ls("perlis", "Reasons", { name: "Reason", limit: 6, def: { title: "", text: "" }, fields: [TT(60), TXT(200)] })] },
        { title: "Market figures", fields: [ls("market", "Figures", { name: "Figure", limit: 4, row: true, def: { to: 0, prefix: "", suffix: "", dec: "", label: "" }, sum: statSum, fields: STAT_FIELDS }), ar("source", "Source note", { max: 240, rows: 2, hint: "Always credit where the figures come from." })] },
        { title: "What is missing?", fields: [tx("missingLabel", "Heading", { max: 60 }), ss("missing", "Items", { name: "Item", limit: 8, max: 100 })] },
    ],

    capabilities: [
        { title: "Heading", fields: [tx("title", "Heading", { max: 80, hint: HL }), ar("lede", "Introduction", { max: 240, rows: 2 })] },
        { title: "What we do", fields: [ls("items", "Capabilities", { name: "Capability", limit: 8, min: 1, def: { title: "", text: "" }, fields: [TT(), TXT(200)] })] },
        {
            title: "National applications", fields: [
                tx("appsTitle", "Heading", { max: 100, hint: HL }), tx("appsLede", "Short line", { max: 120 }), ss("badges", "Badges", { name: "Badge", limit: 6, max: 40 }),
                ls("apps", "Applications", { name: "Application", limit: 8, def: { title: "", text: "", tag: "" }, fields: [TT(60), TXT(200), tx("tag", "Benefit line", { max: 60 })] }),
            ],
        },
    ],

    programmes: [
        { title: "Heading", fields: [tx("title", "Heading", { max: 80, hint: HL }), ar("lede", "Introduction", { max: 200, rows: 2 })] },
        {
            title: "Programmes", text: "Each programme is one panel in the sideways scroll.", fields: [ls("items", "Programmes", {
                name: "Programme", limit: 8, min: 1, collapse: true, def: { active: true, title: "", text: "", tag: "", image: null }, sum: (p) => p.title,
                fields: [tg("active", "Show this programme"), TT(), TXT(200), tx("tag", "Tag", { max: 40 }), im("image", "Picture", { req: true })],
            })],
        },
        { title: "Last panel", text: "The closing panel at the end of the sideways scroll.", fields: [tx("endButton", "Button text", { max: 30 })] },
    ],

    who: [
        { title: "Heading and picture", fields: [tx("title", "Heading", { max: 80, hint: HL }), im("image", "Picture")] },
        { title: "Who can take part", fields: [ls("items", "Participants", { name: "Participant", limit: 8, min: 1, def: { title: "", text: "" }, fields: [TT(), TXT(160)] })] },
        { title: "Ways to participate", text: "Short tags under the list.", fields: [ss("ways", "Tags", { name: "Tag", limit: 6, max: 40 })] },
    ],

    roadmap: [
        {
            title: "Heading", fields: [
                tx("title", "Heading", { max: 80, hint: HL }), ar("lede", "Introduction", { max: 240, rows: 2 }), tx("currentLabel", "Label for the running phase", { max: 30 }),
                tx("objectiveLabel", "Label above the phase goal", { max: 40 }), tx("outcomesLabel", "Label above the expected results", { max: 40 }),
            ],
        },
        { title: "Timeline range", text: "First and last year drawn on the chart.", grid: true, fields: [nu("spanFrom", "First year"), nu("spanTo", "Last year (shown with +)")] },
        {
            title: "Phases", text: "Bars on the chart are clickable tabs. Position = year; 2026.5 means mid 2026.", fields: [ls("phases", "Phases", {
                name: "Phase", limit: 6, min: 1, collapse: true, sum: (p) => `${p.title}: ${p.name}`,
                def: { title: "", name: "", period: "", from: 2026, to: 2027, now: false, text: "", objective: "", components: [], outcomes: [] },
                fields: [
                    tx("title", "Label", { max: 30 }), tx("name", "Name", { max: 100 }), tx("period", "Period text", { max: 40 }),
                    nu("from", "Bar starts (year)", { narrow: true }), nu("to", "Bar ends (year)", { narrow: true }),
                    tg("now", "This is the current stage"),
                    ar("text", "Summary", { max: 300, rows: 3 }), ar("objective", "Phase objective", { opt: true, max: 240, rows: 2 }),
                    ls("components", "Components", { name: "Component", limit: 6, collapse: true, def: { title: "", items: [] }, sum: (c) => c.title, fields: [TT(), ss("items", "Points", { name: "Point", limit: 8, max: 80 })] }),
                    ss("outcomes", "Expected outcomes", { name: "Outcome", limit: 8, max: 100 }),
                ],
            })],
        },
        {
            title: "Strategic outcome and enablers", fields: [
                tx("outcomeLabel", "Outcome heading", { max: 40 }), ss("outcomes", "Strategic outcomes", { name: "Outcome", limit: 8, max: 60 }),
                tx("enablersLabel", "Enablers heading", { max: 40 }), ss("enablers", "Strategic enablers", { name: "Enabler", limit: 8, max: 60 }),
                tx("closing", "Closing line", { max: 160 }), im("image", "Wide picture"),
            ],
        },
    ],

    site: [
        { title: "Heading", fields: [tx("title", "Heading", { max: 80, hint: HL }), ar("lede", "Introduction", { max: 200, rows: 2 })] },
        {
            title: "Where it is", fields: [gr("where", "Location card", {
                fields: [tx("tag", "Tag", { max: 30 }), tx("name", "Name", { max: 80 }), ar("note", "Note", { max: 200, rows: 2 }), ls("facts", "Quick facts", { name: "Fact", limit: 6, row: true, def: { label: "", value: "" }, fields: [tx("label", "Label", { max: 30, narrow: true }), tx("value", "Value", { max: 80 })] })],
            })],
        },
        { title: "Land use", text: "The first figure is the total. Bars are drawn to scale against it.", fields: [tx("landLabel", "Heading", { max: 40 }), ls("stats", "Areas", { name: "Area", limit: 4, min: 1, row: true, def: { to: 0, prefix: "", suffix: " ha", dec: "", label: "" }, sum: statSum, fields: STAT_FIELDS })] },
        { title: "Phase 1 layout", fields: [tx("p1Label", "Heading", { max: 60 }), ar("p1Text", "Note", { max: 200, rows: 2 }), ss("p1", "Layout items", { name: "Item", limit: 10, max: 40 }), im("image", "Concept illustration")] },
        {
            title: "Flight corridors", fields: [
                tx("corridorsLabel", "Heading", { max: 60, hint: HL }),
                gr("map", "Exact corridor map (optional)", { fields: [ur("embed", "Embed address (Google Maps / OpenStreetMap)", { opt: true, https: true, max: 500, hint: "The src of the Share → Embed code. Leave empty to use the picture below, or no map." }), im("image", "Or your own map picture"), tx("title", "Map title (screen readers)", { opt: true, max: 80 })] }),
                ls("corridors", "Corridors", { name: "Corridor", limit: 4, collapse: true, def: { tag: "", title: "", text: "", route: [], image: null }, sum: (c) => c.title, fields: [tx("tag", "Tag", { max: 30 }), TT(60), ar("text", "Description", { max: 300, rows: 3 }), ss("route", "Route stops, in order", { name: "Stop", limit: 8, max: 60 }), im("image", "Picture", { req: true })] }),
                tx("corridorsNote", "Note under the corridors", { opt: true, max: 160 }),
            ],
        },
    ],

    news: [
        { title: "Heading and button", grid: true, fields: [tx("title", "Heading", { max: 80, hint: HL }), gr("more", "“More news” button", { fields: [tx("label", "Text", { opt: true, max: 40 }), ur("href", "Link", { opt: true, max: 300, placeholder: "/media-centre", hint: "Leave empty to hide the button." })] })] },
        {
            title: "News items", text: "On the website, the big picture follows the row the visitor points at.", fields: [tx("readMore", "Small link text on each row", { max: 30 }), ls("items", "News", {
                name: "News item", limit: 6, min: 1, collapse: true, def: { active: true, date: "", title: "", text: "", href: "", image: null }, sum: (n) => n.title,
                fields: [tg("active", "Show this item"), tx("date", "Date", { max: 30 }), TT(100), TXT(200), ur("href", "Link", { opt: true, max: 300, placeholder: "/media-centre/news/..." }), im("image", "Picture", { req: true })],
            })],
        },
    ],

    events: [
        { title: "Heading", fields: [tx("title", "Heading", { max: 80, hint: HL })] },
        {
            title: "Events", fields: [ls("items", "Events", {
                name: "Event", limit: 6, min: 1, collapse: true, def: { active: true, day: "", month: "", title: "", where: "", type: "", image: null }, sum: (e) => e.title,
                fields: [tg("active", "Show this event"), tx("day", "Day", { max: 4, narrow: true, hint: "Use -- if the date is not set." }), tx("month", "Month", { max: 8, narrow: true }), TT(100), tx("where", "Venue", { max: 80 }), tx("type", "Type", { max: 30 }), im("image", "Picture", { req: true })],
            })],
        },
    ],

    gallery: [
        { title: "Heading", fields: [tx("title", "Heading", { max: 80, hint: HL })] },
        { title: "Pictures", text: "The alt text of each picture shows as its caption when a visitor opens it.", fields: [ls("items", "Pictures", { name: "Picture", limit: 16, min: 1, def: { image: null }, sum: (g) => g.image?.alt || "Picture", fields: [im("image", "Picture", { req: true })] })] },
    ],

    partners: [
        { title: "Heading and quote", fields: [tx("title", "Heading", { max: 80, hint: HL }), ar("lede", "Introduction", { max: 240, rows: 2 }), tx("quote", "Quote", { max: 120 })] },
        { title: "Roles in the ecosystem", fields: [ls("roles", "Roles", { name: "Role", limit: 6, min: 1, def: { title: "", kicker: "", text: "" }, fields: [TT(40), tx("kicker", "Focus", { max: 60 }), TXT(160)] })] },
        { title: "Collective strength", fields: [tx("strengthLabel", "Heading", { max: 60 }), ls("strength", "Strengths", { name: "Strength", limit: 6, def: { title: "", text: "" }, fields: [TT(40), tx("text", "Text", { max: 120 })] })] },
        { title: "Together, we enable", fields: [tx("enableLabel", "Heading", { max: 60 }), ss("enable", "Tags", { name: "Tag", limit: 8, max: 50 })] },
        {
            title: "Partner logos", text: "No logo? The partner name is shown instead.", fields: [ls("groups", "Groups", {
                name: "Group", limit: 6, min: 1, collapse: true, def: { group: "", items: [] }, sum: (g) => g.group,
                fields: [tx("group", "Group name", { max: 60 }), ls("items", "Partners", { name: "Partner", limit: 16, row: true, def: { name: "", logo: null }, fields: [tx("name", "Name", { max: 60 }), im("logo", "Logo (optional)")] })],
            })],
        },
    ],

    apply: [
        { title: "Heading and picture", fields: [tx("title", "Heading", { max: 80, hint: HL }), im("image", "Picture")] },
        { title: "Steps", fields: [ss("steps", "Steps in order", { name: "Step", limit: 6, min: 1, max: 40 })] },
        { title: "Apply button", grid: true, fields: [tx("applyLabel", "Button text", { max: 30 }), ur("applyHref", "Button link", { opt: true, max: 300, placeholder: "/apply-to-participate", hint: "Leave empty to keep the button inactive." })] },
        {
            title: "Subscribe for updates", text: "Subscribers appear under Subscribers in the menu.", fields: [
                tx("subscribeLabel", "Heading", { max: 60 }), ar("subscribeText", "Text", { max: 200, rows: 2 }),
                tx("emailPlaceholder", "Email box hint", { max: 40 }), tx("subscribeButton", "Button text", { max: 24 }), tx("thanks", "Message after subscribing", { max: 120 }),
            ],
        },
    ],
};

const LAYOUT_FIELDS = [tg("visible", "Show on the page"), tx("label", "Section name", { max: 40 }), tx("nav", "Word in the top menu", { max: 20, narrow: true })];
const SEO_FIELDS = [tx("title", "Page title", { max: 70, hint: "Shown in the browser tab and search results." }), ar("description", "Search description", { opt: true, max: 160, rows: 3 }), im("image", "Share image", { hint: "Shown when the link is shared on social media or chat." })];

/* ------------------------------ helpers ------------------------------ */

const clone = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const isLink = (v) => /^(https?:\/\/|\/|#|mailto:)/i.test((v || "").trim());
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const moveIn = (list, from, to) => {
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
};
let counter = 0;
const uid = () => `n${Date.now().toString(36)}${(counter += 1)}`;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();

/* fill any field the saved content does not have yet (new fields added later) from the defaults */
const fill = (c, d) => {
    if (!isObj(d) || !isObj(c)) return c === undefined ? d : c;
    const out = { ...c };
    Object.keys(d).forEach((k) => { out[k] = k in c ? fill(c[k], d[k]) : d[k]; });
    return out;
};
const withDefaults = (c) => fill(c, toEditor());

function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}
function timeAgo(iso) {
    const minutes = Math.round((Date.now() - new Date(iso).getTime()) / MIN);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;
    const days = Math.round(hours / 24);
    return `${days} day${days === 1 ? "" : "s"} ago`;
}
const initialsOf = (name) => (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

/* drawn thumbnail for a media asset without a real URL */
function thumbOf(item) {
    if (item?.url && item.type !== "video") return item.url;
    const label = (item?.name || "media").replace(/[<>&"]/g, "");
    const mark = item?.type === "video" ? `<path d="M138 56l46 28-46 28z" fill="#fff"/>` : `<circle cx="160" cy="84" r="9" fill="#fff"/><path d="M130 54l60 60M190 54l-60 60" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1a28"/><stop offset="1" stop-color="#1d4160"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><path d="M-10 170L120 110 330 70V110L130 150 -10 200Z" fill="#facc15" fill-opacity=".9"/>${mark}<text x="14" y="186" fill="#fff" font-family="Arial,sans-serif" font-size="13" font-weight="700">${label}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* ---- where is this field on the real page? (what the preview needs to scroll to it) ---- */

const PREF = ["title", "label", "name", "group", "text", "tag", "kicker", "date", "day", "where"];
const plain = (s) => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim();

function needlesFor(path, form, kind) {
    const out = [];
    const add = (t, v) => { if (v && !out.some((o) => o.t === t && o.v === v)) out.push({ t, v }); };
    const shallow = (o) => {
        if (!isObj(o)) return;
        PREF.forEach((k) => { const s = typeof o[k] === "string" ? plain(o[k]) : ""; if (s.length >= 2) add("text", s.slice(0, 60)); });
        Object.values(o).forEach((x) => { if (isObj(x) && x.src) add("img", x.src); });
    };
    const v = getIn(form, path);
    if (typeof v === "string" && ["text", "area", "string"].includes(kind)) { const s = plain(v); if (s.length >= 2) add("text", s.slice(0, 60)); }
    else if (isObj(v) && v.src && ["image", "video"].includes(kind)) add("img", v.src);
    else if (isObj(v)) shallow(v);
    const up = path.split(".").slice(0, -1).join(".");
    if (up) shallow(getIn(form, up));
    return out;
}

/* index among the items that are switched on (hidden items do not exist on the real page) */
function visibleIndex(path, form) {
    const s = path.split(".");
    const n = Number(s[2]);
    if (s[1] !== "items" || Number.isNaN(n)) return Number.isNaN(n) ? -1 : n;
    const list = getIn(form, `${s[0]}.items`) || [];
    if (list[n]?.active === false) return -1;
    return list.slice(0, n).filter((x) => x.active !== false).length;
}

/* plain-words name of a field path, e.g. "Top banner › Headline" */
function labelOfPath(path) {
    const segs = path.split(".");
    const key = SECTION_OF[segs[0]] || segs[0];
    const sec = SECTIONS.find((s) => s.key === key);
    if (!sec) return "";
    let fields = SCHEMA[key].flatMap((b) => b.fields);
    let label = "";
    for (const s of segs.slice(1)) {
        if (/^\d+$/.test(s)) { label += ` #${Number(s) + 1}`; continue; }
        const fd = fields.find((x) => x.k === s);
        if (!fd) break;
        label = label ? `${label} › ${fd.label}` : fd.label;
        fields = fd.fields || [];
    }
    return label ? `${sec.label} › ${label}` : sec.label;
}

/* ------------------------------ validation ------------------------------ */

function check(fd, v, path, e, f) {
    if (fd.show && !fd.show(f)) return;
    const lc = fd.label.toLowerCase();
    if (["text", "area", "url"].includes(fd.kind)) {
        const s = (v ?? "").toString().trim();
        if (!s) { if (!fd.opt) e[path] = `Please fill in “${fd.label}”.`; return; }
        if (fd.max && s.length > fd.max) e[path] = `Too long. Use ${fd.max} characters or fewer.`;
        else if (fd.kind === "url" && (fd.https ? !/^https:\/\//i.test(s) : !isLink(s))) e[path] = fd.https ? "Use a full https:// address." : "Use a full address (https://...) or a path starting with /";
    } else if (fd.kind === "number") {
        if (v === "" || v == null) { if (!fd.opt) e[path] = "Please enter a number."; } else if (Number.isNaN(Number(v))) e[path] = "Please enter a number.";
    } else if (fd.kind === "image") {
        if (fd.req && !v?.src) e[path] = "Please choose a picture.";
    } else if (fd.kind === "strings") {
        const list = v || [];
        if (list.length < (fd.min || 0)) e[path] = `Add at least ${fd.min}.`;
        list.forEach((x, i) => {
            const s = (x || "").trim();
            if (!s) e[`${path}.${i}`] = "Type something here or remove this line.";
            else if (fd.max && s.length > fd.max) e[`${path}.${i}`] = `Too long. Use ${fd.max} characters or fewer.`;
        });
    } else if (fd.kind === "list") {
        const list = v || [];
        if (list.length < (fd.min || 0)) e[path] = `Add at least ${fd.min} ${lc}.`;
        list.forEach((it, i) => fd.fields.forEach((sf) => check(sf, it[sf.k], `${path}.${i}.${sf.k}`, e, f)));
    } else if (fd.kind === "group") {
        fd.fields.forEach((sf) => check(sf, (v || {})[sf.k], `${path}.${sf.k}`, e, f));
    }
}

/* every rule the public Home page needs. Returns { "path": "message" }. Hidden sections never block publishing. */
function validate(f) {
    const e = {};
    const shown = Object.fromEntries(f.layout.map((l) => [l.key, l.visible]));
    SECTIONS.forEach(({ key }) => {
        if (shown[key] === false) return;
        SCHEMA[key].forEach((b) => b.fields.forEach((fd) => { const p = `${b.base || key}.${fd.k}`; check(fd, getIn(f, p), p, e, f); }));
    });
    if (shown.roadmap !== false && f.roadmap.phases.filter((p) => p.now).length > 1) {
        f.roadmap.phases.forEach((p, i) => { if (p.now) e[`roadmap.phases.${i}.now`] = "Only one phase can be the current stage."; });
    }
    f.layout.forEach((l, i) => LAYOUT_FIELDS.slice(1).forEach((fd) => check(fd, l[fd.k], `layout.${i}.${fd.k}`, e, f)));
    SEO_FIELDS.forEach((fd) => check(fd, f.seo[fd.k], `seo.${fd.k}`, e, f));
    return e;
}

const sectionOfKey = (key) => { const k = key.split(".")[0]; return SECTION_OF[k] || k; };

/* ------------------------------ sample data ------------------------------ */

const sampleMedia = [
    { id: 1, name: "site-aerial.jpg", type: "image", alt: "Aerial view of the Sungai Batu Pahat site", size: "2.1 MB" },
    { id: 2, name: "paddy-corridor.jpg", type: "image", alt: "Drone flying over paddy fields", size: "1.7 MB" },
    { id: 3, name: "team-briefing.jpg", type: "image", alt: "", size: "1.2 MB" },
    { id: 4, name: "vertiport-concept.jpg", type: "image", alt: "Concept drawing of the vertiport", size: "2.6 MB" },
    { id: 5, name: "hangar-interior.jpg", type: "image", alt: "Inside the research and maintenance hangar", size: "1.9 MB" },
    { id: 6, name: "evtol-hover.jpg", type: "image", alt: "eVTOL aircraft hovering above a vertiport", size: "1.4 MB" },
    { id: 7, name: "hero-drone-loop.mp4", type: "video", alt: "", size: "14.2 MB" },
    { id: 8, name: "site-timelapse.mp4", type: "video", alt: "", size: "18.9 MB" },
];
const sampleMeta = { status: "published", publishedAt: minsAgo(60 * 26), scheduledAt: null, hasUnpublishedChanges: false, updatedBy: "Aiman Hakim", updatedAt: minsAgo(60 * 26) };
const sampleHistory = [
    { id: 4, user: "Aiman Hakim", action: "PUBLISH", label: "Home Page", at: minsAgo(60 * 26), changes: [{ field: "Hero", from: "Malaysia is ready to lead", to: "Malaysia’s first real-world testing ground for low-altitude airspace" }] },
    { id: 3, user: "Aiman Hakim", action: "UPDATE", label: "Roadmap", at: minsAgo(60 * 27), changes: [{ field: "Phase 1", from: "Planned", to: "Current stage" }] },
    { id: 2, user: "Farid Rahman", action: "UPDATE", label: "Partners", at: minsAgo(60 * 50), changes: [{ field: "Group: Supported by", from: "8 partners", to: "9 partners" }] },
    { id: 1, user: "Super Administrator", action: "CREATE", label: "Home Page", at: minsAgo(60 * 24 * 9), changes: [] },
];

/* ------------------------------ shared state ------------------------------ */

const Ctx = createContext(null);
const useEd = () => useContext(Ctx);

/* ------------------------------ icons ------------------------------ */

function Icon({ name, size = 18 }) {
    const icons = {
        save: (<><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>),
        upload: (<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 20h16" /></>),
        clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
        more: (<><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>),
        grip: (<><circle cx="9" cy="6" r="1.2" /><circle cx="15" cy="6" r="1.2" /><circle cx="9" cy="12" r="1.2" /><circle cx="15" cy="12" r="1.2" /><circle cx="9" cy="18" r="1.2" /><circle cx="15" cy="18" r="1.2" /></>),
        up: <path d="m6 15 6-6 6 6" />,
        down: <path d="m6 9 6 6 6-6" />,
        trash: (<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>),
        plus: <path d="M12 5v14M5 12h14" />,
        close: <path d="M6 6l12 12M18 6 6 18" />,
        check: <path d="m5 12 5 5 9-10" />,
        alert: (<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4M12 17.2v.1" /></>),
        search: (<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>),
        image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>),
        video: (<><rect x="3" y="5" width="13" height="14" rx="2" /><path d="m16 10 5-3v10l-5-3z" /></>),
        external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
        unlink: (<><path d="M9 15 15 9" /><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.7 11.7M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.3 12.3" /><path d="M3 3l18 18" /></>),
        refresh: (<><path d="M21 12a9 9 0 1 1-3-6.7" /><polyline points="21 3 21 9 15 9" /></>),
        panel: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M14 4v16" /></>),
        target: (<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></>),
        undo: (<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>),
        help: (<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17v.1" /></>),
    };
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[name]}
        </svg>
    );
}

/* ------------------------------ small pieces ------------------------------ */

function Toggle({ checked, onChange, label }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`po-toggle ${checked ? "is-on" : ""}`} onClick={() => onChange(!checked)}>
            <span />
        </button>
    );
}

function ErrorLine({ path }) {
    const { errors } = useEd();
    return errors[path] ? <p className="po-error" role="alert"><Icon name="alert" size={13} /> {errors[path]}</p> : null;
}

function BlockHead({ title, text }) {
    return (
        <div className="po-block-head">
            <div>
                <h3>{title}</h3>
                {text && <p>{text}</p>}
            </div>
        </div>
    );
}

function AddButton({ onClick, children, disabled }) {
    return (
        <button type="button" className="po-add" onClick={onClick} disabled={disabled}>
            <Icon name="plus" size={15} /> {children}
        </button>
    );
}

/* Drag to reorder: HTML5 drag from the handle, plus Up / Down buttons for keyboard users */
function useDrag(onReorder) {
    const from = useRef(null);
    const [over, setOver] = useState(null);
    return {
        over,
        handleProps: (i) => ({
            draggable: true,
            onDragStart: (e) => {
                from.current = i;
                e.dataTransfer.effectAllowed = "move";
                try { e.dataTransfer.setData("text/plain", String(i)); } catch { /* ignore */ }
                const row = e.currentTarget.closest("li");
                if (row) e.dataTransfer.setDragImage(row, 24, 24);
            },
            onDragEnd: () => { from.current = null; setOver(null); },
        }),
        rowProps: (i) => ({
            onDragOver: (e) => { if (from.current === null) return; e.preventDefault(); setOver(i); },
            onDrop: (e) => {
                e.preventDefault();
                if (from.current !== null && from.current !== i) onReorder(from.current, i);
                from.current = null;
                setOver(null);
            },
        }),
    };
}

/* An ordered list where every row can be edited, moved and removed.
   removeKind "delete" → asks first and moves the row to Trash; "none" → no remove button */
function Orderable({ items, onMove, onRemove, removeKind = "delete", nameOf, pathOf, children, empty }) {
    const { askDelete } = useEd();
    const drag = useDrag(onMove);
    if (!items.length) return empty ? <p className="po-empty">{empty}</p> : null;

    return (
        <ul className="po-list">
            {items.map((item, i) => (
                <li key={item.id} data-path={pathOf ? pathOf(i) : undefined} data-kind="row" className={`po-item ${drag.over === i ? "is-over" : ""}`} {...drag.rowProps(i)}>
                    <button type="button" className="po-handle" aria-label={`Drag ${nameOf(item)} to reorder`} title="Drag to reorder" {...drag.handleProps(i)}>
                        <Icon name="grip" size={16} />
                    </button>
                    <span className="po-item-no">{i + 1}</span>
                    <div className="po-item-body">{children(item, i)}</div>
                    <div className="po-item-tools">
                        <button type="button" className="po-iconbtn" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => onMove(i, i - 1)}><Icon name="up" size={15} /></button>
                        <button type="button" className="po-iconbtn" aria-label="Move down" title="Move down" disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)}><Icon name="down" size={15} /></button>
                        {removeKind === "delete" && (
                            <button type="button" className="po-iconbtn is-danger" aria-label={`Delete ${nameOf(item)}`} title="Delete (moves to Trash)" onClick={() => askDelete({ what: nameOf(item), onConfirm: () => onRemove(i) })}><Icon name="trash" size={15} /></button>
                        )}
                    </div>
                </li>
            ))}
        </ul>
    );
}

/* ------------------------------ media ------------------------------ */

function MediaPicker({ state, media, onClose, onUpload }) {
    const kind = state.kind || "image";
    const [query, setQuery] = useState("");
    const fileRef = useRef(null);

    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const list = media.filter((m) => {
        if (m.type !== kind) return false;
        const q = query.trim().toLowerCase();
        return !q || m.name.toLowerCase().includes(q) || (m.alt || "").toLowerCase().includes(q);
    });

    return (
        <div className="po-overlay is-top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="po-dialog po-picker" role="dialog" aria-modal="true" aria-labelledby="po-picker-title">
                <header className="po-dialog-head">
                    <div>
                        <h2 id="po-picker-title">{kind === "video" ? "Choose a video" : "Choose a picture"}</h2>
                        <p>Click one to use it. Need a new file? Press Upload.</p>
                    </div>
                    <button type="button" className="po-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
                </header>
                <div className="po-picker-tools" style={{ paddingTop: 16 }}>
                    <label className="po-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name" aria-label="Search media" />
                    </label>
                    <button type="button" className="po-btn-small" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> Upload {kind === "video" ? "video" : "picture"}</button>
                    <input ref={fileRef} type="file" hidden accept={kind === "video" ? "video/mp4,video/webm" : "image/*"} onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
                </div>
                <div className="po-media-grid">
                    {list.length === 0 && <p className="po-empty">Nothing found. Try another search or upload a new file.</p>}
                    {list.map((m) => (
                        <button key={m.id} type="button" className={`po-media-card ${state.selected === m.id ? "is-selected" : ""}`} onClick={() => { state.onPick(m.id); onClose(); }}>
                            {m.type === "video" && m.url ? <video src={m.url} muted preload="metadata" /> : <img src={thumbOf(m)} alt="" />}
                            <span className="po-media-card-text"><strong>{m.name}</strong><small>{m.type === "video" ? "Video" : "Image"} · {m.size}</small></span>
                            {state.selected === m.id && <span className="po-media-check"><Icon name="check" size={14} /></span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/* a picture field: value = { src, alt, mediaId } or null */
function ImageField({ fd, path }) {
    const { form, edit, errors, media, pickMedia } = useEd();
    const value = getIn(form, path);
    const set = (v) => edit((d) => setIn(d, path, v));
    const asset = media.find((m) => m.id === value?.mediaId);
    const pick = (id) => {
        const a = media.find((m) => m.id === id);
        if (a) set({ mediaId: a.id, src: thumbOf(a), alt: a.alt || value?.alt || "" });
    };
    const err = errors[path];

    return (
        <div className={`po-field ${err ? "has-error" : ""}`} data-path={path} data-kind="image">
            <div className="po-field-top"><span className="po-label">{fd.label}</span></div>
            <div className="po-media">
                <span className="po-media-thumb">{value?.src ? <img src={value.src} alt="" /> : <Icon name="image" size={22} />}</span>
                <div className="po-media-text">
                    {value?.src ? (
                        <>
                            <strong>{asset ? asset.name : "Current picture"}</strong>
                            <small>{asset ? `Image · ${asset.size}` : "Not from the Media Library"}</small>
                        </>
                    ) : (
                        <>
                            <strong>No picture chosen</strong>
                            <small>Press Choose to pick one</small>
                        </>
                    )}
                </div>
                <div className="po-media-actions">
                    <button type="button" className="po-btn-small" onClick={() => pickMedia({ kind: "image", selected: value?.mediaId, onPick: pick })}>{value?.src ? "Change" : "Choose"}</button>
                    {value?.src && <button type="button" className="po-btn-small is-quiet" onClick={() => set(null)}>Remove</button>}
                </div>
            </div>
            {value?.src && (
                <input className="po-input po-alt" value={value.alt || ""} placeholder="Describe the picture in a few words (alt text)" aria-label={`${fd.label}: alt text`} onChange={(e) => set({ ...value, alt: e.target.value })} />
            )}
            {value?.src && !value.alt && <p className="po-media-warn po-hint"><Icon name="alert" size={12} /> No description yet. Please describe the picture for people who use screen readers.</p>}
            {fd.hint && !err && <p className="po-hint">{fd.hint}</p>}
            {err && <p className="po-error" role="alert"><Icon name="alert" size={13} /> {err}</p>}
        </div>
    );
}

/* a video field: value = { src, name, mediaId } or null (null = use the default video of the site) */
function VideoField({ fd, path }) {
    const { form, edit, media, pickMedia } = useEd();
    const value = getIn(form, path);
    const set = (v) => edit((d) => setIn(d, path, v));
    const asset = media.find((m) => m.id === value?.mediaId);
    const has = Boolean(value?.name || value?.src);
    const pick = (id) => {
        const a = media.find((m) => m.id === id);
        if (a) set({ mediaId: a.id, src: a.url || "", name: a.name });
    };
    return (
        <div className="po-field" data-path={path} data-kind="video">
            <div className="po-field-top"><span className="po-label">{fd.label}</span></div>
            <div className="po-media">
                <span className="po-media-thumb">{value?.src ? <video src={value.src} muted preload="metadata" /> : <Icon name="video" size={22} />}</span>
                <div className="po-media-text">
                    {has ? (
                        <>
                            <strong>{value.name || "Chosen video"}</strong>
                            <small>{asset ? `Video · ${asset.size}` : "Not from the Media Library"}</small>
                        </>
                    ) : (
                        <>
                            <strong>Using the default video</strong>
                            <small>Press Choose video to replace it</small>
                        </>
                    )}
                </div>
                <div className="po-media-actions">
                    <button type="button" className="po-btn-small" onClick={() => pickMedia({ kind: "video", selected: value?.mediaId, onPick: pick })}>{has ? "Change" : "Choose video"}</button>
                    {has && <button type="button" className="po-btn-small is-quiet" onClick={() => set(null)}>Use default</button>}
                </div>
            </div>
            {fd.hint && <p className="po-hint">{fd.hint}</p>}
        </div>
    );
}

/* ------------------------------ schema controls ------------------------------ */

function StringsField({ fd, path, many }) {
    const { form, edit, errors } = useEd();
    const list = getIn(form, path) || [];
    const set = (fn) => edit((d) => setIn(d, path, fn(getIn(d, path) || [])));
    const full = fd.limit && list.length >= fd.limit;

    return (
        <div className="po-listfield">
            {many && <div className="po-listhead"><h4 className="po-sub">{fd.label}</h4></div>}
            <div className="po-strings">
                {list.map((x, i) => (
                    <div className={`po-string ${errors[`${path}.${i}`] ? "has-error" : ""}`} key={i} data-path={`${path}.${i}`} data-kind="string">
                        <input className="po-input" value={x} aria-label={`${fd.name} ${i + 1}`} onChange={(e) => set((l) => l.map((y, j) => (j === i ? e.target.value : y)))} />
                        <button type="button" className="po-iconbtn" aria-label="Move up" disabled={i === 0} onClick={() => set((l) => moveIn(l, i, i - 1))}><Icon name="up" size={15} /></button>
                        <button type="button" className="po-iconbtn" aria-label="Move down" disabled={i === list.length - 1} onClick={() => set((l) => moveIn(l, i, i + 1))}><Icon name="down" size={15} /></button>
                        <button type="button" className="po-iconbtn is-danger" aria-label={`Remove ${fd.name.toLowerCase()} ${i + 1}`} onClick={() => set((l) => l.filter((_, j) => j !== i))}><Icon name="trash" size={15} /></button>
                        {errors[`${path}.${i}`] && <p className="po-error" role="alert">{errors[`${path}.${i}`]}</p>}
                    </div>
                ))}
            </div>
            <ErrorLine path={path} />
            <div className="po-listfoot">
                <AddButton disabled={full} onClick={() => set((l) => [...l, ""])}>Add {fd.name.toLowerCase()}</AddButton>
                <span className={`po-limit ${full ? "is-full" : ""}`}>{list.length}{fd.limit ? ` of ${fd.limit}` : ""}</span>
            </div>
        </div>
    );
}

function ListField({ fd, path, many }) {
    const { form, edit, errors } = useEd();
    const list = getIn(form, path) || [];
    const [open, setOpen] = useState(() => new Set());
    const full = fd.limit && list.length >= fd.limit;
    const set = (fn) => edit((d) => setIn(d, path, fn(getIn(d, path) || [])));
    const errCount = (i) => Object.keys(errors).filter((k) => k.startsWith(`${path}.${i}.`)).length;
    const nameOf = (it, i) => ((fd.sum ? fd.sum(it) : it.title || it.label || it.name || it.group || it.text || "") || `${fd.name} ${i + 1}`).toString();
    const toggle = (id) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

    return (
        <div className="po-listfield">
            {many && <div className="po-listhead"><h4 className="po-sub">{fd.label}</h4></div>}
            <Orderable
                items={list}
                pathOf={(i) => `${path}.${i}`}
                nameOf={(it) => nameOf(it, list.indexOf(it))}
                onMove={(a, b) => set((l) => moveIn(l, a, b))}
                onRemove={(i) => set((l) => l.filter((_, j) => j !== i))}
                empty={`No ${fd.name.toLowerCase()}s yet. Press “Add ${fd.name.toLowerCase()}”.`}
            >
                {(it, i) => {
                    const n = errCount(i);
                    const isOpen = !fd.collapse || open.has(it.id) || n > 0;
                    return (
                        <div className="po-stack">
                            {fd.collapse && (
                                <button type="button" className="po-collapse" aria-expanded={isOpen} onClick={() => toggle(it.id)}>
                                    <strong>{nameOf(it, i)}</strong>
                                    {n > 0 && <span className="po-badge-error" title={`${n} to fix`}>{n}</span>}
                                    <span className="po-collapse-hint">{isOpen ? "Close" : "Open to edit"}</span>
                                    <Icon name={isOpen ? "up" : "down"} size={14} />
                                </button>
                            )}
                            {isOpen && (
                                <div className={fd.row ? "po-row-fields" : "po-stack"}>
                                    <SchemaFields fields={fd.fields} base={`${path}.${i}`} />
                                </div>
                            )}
                        </div>
                    );
                }}
            </Orderable>
            <ErrorLine path={path} />
            <div className="po-listfoot">
                <AddButton disabled={full} onClick={() => set((l) => [...l, { ...clone(fd.def), id: uid() }])}>Add {fd.name.toLowerCase()}</AddButton>
                <span className={`po-limit ${full ? "is-full" : ""}`}>{list.length}{fd.limit ? ` of ${fd.limit}` : ""}</span>
            </div>
        </div>
    );
}

function Control({ fd, path, many }) {
    const { form, edit, errors } = useEd();
    const value = getIn(form, path);
    const set = (v) => edit((d) => setIn(d, path, v));
    const err = errors[path];

    if (fd.show && !fd.show(form)) return null;
    if (fd.kind === "list") return <ListField fd={fd} path={path} many={many} />;
    if (fd.kind === "strings") return <StringsField fd={fd} path={path} many={many} />;
    if (fd.kind === "image") return <ImageField fd={fd} path={path} />;
    if (fd.kind === "video") return <VideoField fd={fd} path={path} />;
    if (fd.kind === "group") {
        return (
            <div className="po-subcard">
                <span className="po-subcard-tag">{fd.label}</span>
                <SchemaFields fields={fd.fields} base={path} />
            </div>
        );
    }
    if (fd.kind === "choice") {
        return (
            <div className="po-field" data-path={path} data-kind="choice">
                <div className="po-field-top"><span className="po-label">{fd.label}</span></div>
                <div className="po-choices" role="radiogroup" aria-label={fd.label}>
                    {fd.options.map(([v, l, d]) => (
                        <button type="button" role="radio" aria-checked={value === v} key={v} className={`po-choice ${value === v ? "is-on" : ""}`} onClick={() => set(v)}>
                            <strong>{l}</strong><small>{d}</small>
                        </button>
                    ))}
                </div>
                {fd.hint && <p className="po-hint">{fd.hint}</p>}
            </div>
        );
    }
    if (fd.kind === "toggle") {
        return (
            <div className={`po-switchrow ${fd.narrow ? "is-narrow" : ""}`} data-path={path} data-kind="toggle">
                <Toggle checked={Boolean(value)} label={fd.label} onChange={set} />
                <span>{fd.label}</span>
                {err && <p className="po-error" role="alert">{err}</p>}
            </div>
        );
    }

    const id = `po-${path}`;
    const len = typeof value === "string" ? value.length : 0;
    let control;
    if (fd.kind === "area") control = <textarea id={id} className="po-input po-textarea" rows={fd.rows || 3} value={value || ""} onChange={(e) => set(e.target.value)} />;
    else if (fd.kind === "number") control = <input id={id} type="number" step="any" className="po-input" value={value ?? ""} onChange={(e) => set(e.target.value === "" ? "" : Number(e.target.value))} />;
    else if (fd.kind === "select") {
        control = (
            <select id={id} className="po-input po-select" value={value ?? fd.options[0][0]} onChange={(e) => set(e.target.value)}>
                {fd.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
        );
    } else control = <input id={id} className="po-input" value={value || ""} placeholder={fd.placeholder} onChange={(e) => set(e.target.value)} />;

    return (
        <div className={`po-field ${err ? "has-error" : ""} ${fd.narrow ? "is-narrow" : ""}`} data-path={path} data-kind={fd.kind === "text" ? "text" : fd.kind === "area" ? "area" : fd.kind}>
            <div className="po-field-top">
                <label htmlFor={id}>{fd.label}{fd.opt ? " (optional)" : ""}</label>
                {fd.max && ["text", "area", "url"].includes(fd.kind) && <span className={`po-count ${len > fd.max ? "is-over" : ""}`}>{len}/{fd.max}</span>}
            </div>
            {control}
            {fd.hint && !err && <p className="po-hint">{fd.hint}</p>}
            {err && <p className="po-error" role="alert"><Icon name="alert" size={13} /> {err}</p>}
        </div>
    );
}

function SchemaFields({ fields, base }) {
    return fields.map((fd) => <Control key={fd.k} fd={fd} path={base ? `${base}.${fd.k}` : fd.k} many={fields.length > 1} />);
}

/* ====================================================================
   SECTION EDITOR, ORDER, SEO, HISTORY
==================================================================== */

function SectionEditor({ index }) {
    const { form, edit, changedKeys, resetSection } = useEd();
    const def = SECTIONS[index];
    const li = form.layout.findIndex((l) => l.key === def.key);
    const visible = form.layout[li]?.visible !== false;

    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">Part {index + 1} of {SECTIONS.length}</span>
                    <h2>{def.label}</h2>
                    <p>{def.hint}. Changes go live when you publish.</p>
                </div>
                <div className="po-card-tools">
                    {changedKeys.includes(def.key) && (
                        <button type="button" className="po-undo" onClick={() => resetSection(def.key)}><Icon name="undo" size={13} /> Undo changes in this part</button>
                    )}
                    <label className="po-visible">
                        <span>{visible ? "Shown on the page" : "Hidden from the page"}</span>
                        <Toggle checked={visible} label={`Show ${def.label} on the Home page`} onChange={(v) => edit((d) => { d.layout[li].visible = v; })} />
                    </label>
                </div>
            </header>
            <p className="po-tip"><Icon name="help" size={15} /><span>{def.tip}</span></p>
            {!visible && (
                <p className="po-hiddennote"><span>This part is hidden, so visitors (and the preview) cannot see it.</span><button type="button" className="po-btn-small" onClick={() => edit((d) => { d.layout[li].visible = true; })}>Show it</button></p>
            )}
            {SCHEMA[def.key].map((b) => (
                <div className="po-block" key={b.title}>
                    <BlockHead title={b.title} text={b.text} />
                    {b.grid ? <div className="po-grid-2"><SchemaFields fields={b.fields} base={b.base || def.key} /></div> : <SchemaFields fields={b.fields} base={b.base || def.key} />}
                </div>
            ))}
        </section>
    );
}

function LayoutPanel() {
    const { form, edit } = useEd();
    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">Order of sections</span>
                    <h2>Order of sections and top menu</h2>
                    <p>Drag the dots (or use the arrows) to change the order visitors scroll through. The menu word is what the top menu shows.</p>
                </div>
            </header>
            <div className="po-block">
                <Orderable items={form.layout} nameOf={(l) => l.label} pathOf={(i) => `layout.${i}`} removeKind="none" onMove={(a, b) => edit((d) => { d.layout = moveIn(d.layout, a, b); })}>
                    {(l, i) => (
                        <div className="po-row-fields">
                            <Control fd={LAYOUT_FIELDS[0]} path={`layout.${i}.visible`} />
                            <Control fd={LAYOUT_FIELDS[1]} path={`layout.${i}.label`} />
                            <Control fd={LAYOUT_FIELDS[2]} path={`layout.${i}.nav`} />
                        </div>
                    )}
                </Orderable>
            </div>
        </section>
    );
}

function SeoPanel({ meta }) {
    const { form } = useEd();
    const s = form.seo;
    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">Search & sharing</span>
                    <h2>How the page looks on Google and when shared</h2>
                    <p>This is the title and text people see in search results and when someone shares the link.</p>
                </div>
            </header>
            <div className="po-block">
                <div className="po-field">
                    <div className="po-field-top"><span className="po-label">Page address</span></div>
                    <div className="po-readonly">/ <span className="po-pill is-info">home</span> <small>The Home page address cannot be changed.</small></div>
                </div>
                <SchemaFields fields={SEO_FIELDS} base="seo" />
            </div>
            <div className="po-block">
                <BlockHead title="Search result preview" />
                <div className="po-serp">
                    <span>perlis-sandbox.my</span>
                    <strong>{s.title || "Page title"}</strong>
                    <p>{s.description || "Search description"}</p>
                </div>
            </div>
            <div className="po-block">
                <BlockHead title="Publishing" />
                <dl className="po-facts">
                    <div><dt>Status</dt><dd>{meta.status === "published" ? "Published" : meta.status === "scheduled" ? "Scheduled" : "Draft"}</dd></div>
                    <div><dt>Published</dt><dd>{meta.publishedAt ? formatDate(meta.publishedAt) : "Not yet"}</dd></div>
                    <div><dt>Scheduled for</dt><dd>{meta.scheduledAt ? formatDate(meta.scheduledAt) : "None"}</dd></div>
                    <div><dt>Last edited</dt><dd>{meta.updatedAt ? `${formatDate(meta.updatedAt)} by ${meta.updatedBy}` : "Never"}</dd></div>
                </dl>
            </div>
        </section>
    );
}

const ACTION_PILL = { CREATE: "warn", UPDATE: "info", PUBLISH: "ok", UNPUBLISH: "off", DELETE: "danger", RESTORE: "ok" };
const ACTION_LABEL = { CREATE: "Created", UPDATE: "Updated", PUBLISH: "Published", UNPUBLISH: "Unpublished", DELETE: "Deleted", RESTORE: "Restored" };

function HistoryPanel({ history }) {
    const [open, setOpen] = useState(null);
    return (
        <section className="po-card">
            <header className="po-card-head">
                <div>
                    <span className="po-card-no">History</span>
                    <h2>Who changed the Home page</h2>
                    <p>Every add, update, publish and delete is recorded. Entries cannot be edited.</p>
                </div>
            </header>
            {history.length === 0 ? <p className="po-empty">No history yet.</p> : (
                <ul className="po-history">
                    {history.map((h) => {
                        const isOpen = open === h.id;
                        return (
                            <li key={h.id}>
                                <button type="button" className="po-hist-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.id)} disabled={!h.changes?.length}>
                                    <span className="po-avatar">{initialsOf(h.user)}</span>
                                    <span className="po-hist-text"><strong>{h.user}</strong><small>{ACTION_LABEL[h.action] || h.action} <b>{h.label}</b></small></span>
                                    <span className={`po-pill is-${ACTION_PILL[h.action] || "info"}`}>{ACTION_LABEL[h.action] || h.action}</span>
                                    <span className="po-hist-time" title={formatDate(h.at)}>{timeAgo(h.at)}</span>
                                </button>
                                {isOpen && h.changes?.length > 0 && (
                                    <div className="po-diff">{h.changes.map((c, i) => <div key={i}><span>{c.field}</span><del>{c.from}</del><ins>{c.to}</ins></div>)}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

/* ====================================================================
   PREVIEW SCROLLING  (runs HERE, on the real page inside the iframe: same origin, so Home.jsx needs no code for it)
   Finds the text / picture the admin is editing, scrolls to it and flashes it yellow.
==================================================================== */

const pvNorm = (s) => (s || "").replace(/[\s\u00a0]+/g, " ").trim().toLowerCase();
const PV_SCOPES = [["about.facilities", ".p-hwrap"], ["programmes.items", ".p-hwrap"], ["vision", ".p-vision"], ["hero.ticker", ".p-ticker"]];

function previewGoto(win, msg) {
    const doc = win.document;
    if (!doc?.body) return;
    if (!doc.getElementById("psb-edit-style")) {
        const st = doc.createElement("style");
        st.id = "psb-edit-style";
        st.textContent = ".psb-edit-flash{outline:3px solid #facc15 !important;outline-offset:8px;border-radius:8px;box-shadow:0 0 32px 6px rgba(250,204,21,.55) !important;transition:outline-color .3s,box-shadow .3s}";
        doc.head.appendChild(st);
    }
    const { path = "", section = "", needles = [], vi = -1, top = false } = msg;

    /* the section plus the siblings that belong to it (e.g. the sideways strip under "about") */
    const first = section ? doc.querySelector(`[data-sec="${section}"]`) : null;
    const all = first ? [first] : [doc.body];
    if (first) { let n = first.nextElementSibling; while (n && !n.hasAttribute("data-sec")) { all.push(n); n = n.nextElementSibling; } }

    const toTop = () => { const r = all[0].getBoundingClientRect(); win.scrollTo({ top: Math.max(0, win.scrollY + r.top - (section === "hero" ? 0 : 56)), behavior: "smooth" }); };
    if (top || path.startsWith("hero.bg")) { toTop(); return; }

    /* Current activity: the slides sit in a pinned slider, so jump by scroll position */
    if (path.startsWith("activity.items.") && vi >= 0) {
        const sp = doc.querySelector(".sp");
        if (sp) {
            const span = Math.max(1, sp.querySelectorAll(".sp-slide").length - 1);
            const y = sp.getBoundingClientRect().top + win.scrollY;
            win.scrollTo({ top: y + (Math.min(vi, span) / span) * (sp.offsetHeight - win.innerHeight), behavior: "smooth" });
            return;
        }
    }

    /* open tabs / accordions / hover rows so the thing is visible */
    let wait = 0;
    const seg = path.split(".");
    const n = Number(seg[2]);
    if (!Number.isNaN(n)) {
        if (seg[0] === "roadmap" && seg[1] === "phases") {
            const lane = all[0].querySelectorAll(".rm-lane")[n];
            if (lane && !lane.classList.contains("p-on")) { lane.click(); wait = 950; }
        } else if (seg[0] === "why" && seg[1] === "gaps") {
            const q = all[0].querySelectorAll(".p-gap-q")[n];
            if (q && !q.closest(".p-gap")?.classList.contains("p-on")) { q.click(); wait = 750; }
        } else if (seg[0] === "news" && seg[1] === "items" && vi >= 0) {
            const row = all[0].querySelectorAll(".p-nrow")[vi];
            if (row) { row.dispatchEvent(new win.MouseEvent("mouseover", { bubbles: true, relatedTarget: doc.body })); wait = 150; }
        }
    }

    const dive = (el, nd) => {
        if (!pvNorm(el.textContent).includes(nd)) return null;
        for (const c of el.children) { const r = dive(c, nd); if (r) return r; }
        return el;
    };
    const rule = PV_SCOPES.find(([p]) => path === p || path.startsWith(`${p}.`));
    const scoped = rule ? all.flatMap((r) => (r.matches(rule[1]) ? [r] : [...r.querySelectorAll(rule[1])])) : [];
    const roots = scoped.length ? scoped : all;

    setTimeout(() => {
        let hit = null;
        for (const nd of needles) {
            if (nd.t === "img") {
                for (const r of roots) { for (const m of r.querySelectorAll("img,video,source,iframe")) { if (m.getAttribute("src") === nd.v) { hit = m.tagName === "SOURCE" ? m.parentElement : m; break; } } if (hit) break; }
            } else {
                for (const r of roots) { hit = dive(r, pvNorm(nd.v)); if (hit) break; }
            }
            if (hit) break;
        }
        if (!hit) { toTop(); return; }
        const h = hit.closest(".p-h:not(.p-native)");
        if (h) {                                    /* inside the pinned sideways scroll: scroll the PAGE so the panel slides in */
            const track = h.querySelector(".p-track");
            const er = hit.getBoundingClientRect(), tr = track.getBoundingClientRect();
            const f = Math.min(1, Math.max(0, ((er.left - tr.left) - (win.innerWidth - er.width) / 2) / Math.max(1, track.scrollWidth - win.innerWidth)));
            win.scrollTo({ top: h.getBoundingClientRect().top + win.scrollY + f * (h.offsetHeight - win.innerHeight), behavior: "smooth" });
        } else {
            const r = hit.getBoundingClientRect();
            const y = r.height > win.innerHeight * 0.7 ? win.scrollY + r.top - 90 : win.scrollY + r.top - (win.innerHeight - r.height) / 2;
            win.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
        }
        hit.classList.add("psb-edit-flash");
        setTimeout(() => hit.classList.remove("psb-edit-flash"), 2200);
    }, wait);
}

/* ====================================================================
   LIVE PREVIEW  =  the REAL Home page in an iframe
==================================================================== */

function LivePanel({ onLoad, visible, frameRef, src, reloadKey, device, setDevice, connected, waited, focusLabel, onReload, onClose, liveUrl, status }) {
    return (
        <aside className="po-preview" aria-label="Live preview of the website" style={visible ? undefined : { display: "none" }}>
            <header className="po-preview-head">
                <div className="po-pvtitle">
                    <strong>Live preview</strong>
                    <span className={`po-pill is-${connected ? "ok" : "warn"}`}>{connected ? "Connected" : "Connecting..."}</span>
                </div>
                <div className="po-preview-tools">
                    <div className="po-seg is-small" role="group" aria-label="Screen size">
                        <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>Computer</button>
                        <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}>Phone</button>
                    </div>
                    <button type="button" className="po-iconbtn" aria-label="Reload preview" title="Reload preview" onClick={onReload}><Icon name="refresh" size={16} /></button>
                    <a className="po-iconbtn" href={liveUrl} target="_blank" rel="noreferrer" aria-label="Open the website in a new tab" title="Open the website in a new tab"><Icon name="external" size={16} /></a>
                    <button type="button" className="po-iconbtn" aria-label="Hide preview" title="Hide preview" onClick={onClose}><Icon name="close" size={16} /></button>
                </div>
            </header>
            <p className="po-preview-note">
                This is your real website. It shows your changes as you type{status === "published" ? ", before visitors see them" : ""}. Click any box on the left and the page jumps to that spot.
            </p>
            {waited && !connected && (
                <p className="po-pv-warn">The preview cannot show your typing yet. Add the small “window.__psbPreview” hook to <b>Home.jsx</b>. Until then it shows the published site.</p>
            )}
            <div className={`po-preview-frame is-${device}`}>
                <iframe key={reloadKey} ref={frameRef} className="po-iframe" src={src} title="Live Home page preview" onLoad={onLoad} />
            </div>
            <div className="po-focusbar" role="status">
                <Icon name="target" size={15} />
                <span>{focusLabel ? <>Showing: <b>{focusLabel}</b></> : "Click or tab into any box on the left to see where it appears."}</span>
            </div>
        </aside>
    );
}

/* ====================================================================
   PAGE
==================================================================== */

const sliceOf = (f, k) => (k === "about" ? [f.about, f.vision] : f[k]);
const labelOf = (k) => (k === "seo" ? "Search & sharing" : k === "layout" ? "Order of sections" : SECTIONS.find((s) => s.key === k).label);
const GUIDE_KEY = "psb-home-guide-seen";

export default function AdminPSBHome() {
    const { props, url } = usePage();
    const live = Boolean(props.home?.content);
    const liveUrl = props.home?.liveUrl || props.home?.previewUrl || DEFAULT_LIVE_URL;
    const frameSrc = `${liveUrl}${liveUrl.includes("?") ? "&" : "?"}psb_editor=1`;

    const seed = useRef(
        live
            ? { content: withDefaults(props.home.content), meta: props.home.meta, media: props.home.catalog?.media || [], history: props.home.history || [] }
            : { content: toEditor(), meta: sampleMeta, media: sampleMedia, history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [form, setForm] = useState(() => clone(seed.content));
    const [meta, setMeta] = useState(seed.meta);
    const [localHistory, setLocalHistory] = useState(seed.history);
    const [mediaList, setMediaList] = useState(seed.media);

    const media = live && props.home.catalog?.media ? props.home.catalog.media : mediaList;
    const history = live ? props.home.history || [] : localHistory;

    const [tab, setTab] = useState("content");
    const [active, setActive] = useState(() => {
        const i = SECTIONS.findIndex((s) => s.key === props.section || (url || "").includes(`/home/${s.key}`));
        return i >= 0 ? i : 0;
    });
    const [showPreview, setShowPreview] = useState(true);
    const [device, setDevice] = useState("desktop");
    const [reloadKey, setReloadKey] = useState(0);
    const [readyN, setReadyN] = useState(0);
    const [waited, setWaited] = useState(false);
    const [focusLabel, setFocusLabel] = useState("");
    const [guide, setGuide] = useState(() => { try { return window.localStorage.getItem(GUIDE_KEY) !== "1"; } catch { return true; } });
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null); // { type: publish | schedule | unpublish | delete, ... }
    const [picker, setPicker] = useState(null);
    const [menu, setMenu] = useState(false);
    const [toast, setToast] = useState(null);
    const [scheduleAt, setScheduleAt] = useState("");
    const busyRef = useRef(false);
    const menuRef = useRef(null);
    const frameRef = useRef(null);
    const pending = useRef(null);
    const lastJump = useRef({ path: "", at: 0 });

    /* live mode: follow what Laravel sends back after each save */
    useEffect(() => { if (live) setMeta(props.home.meta); }, [live, props.home?.meta]);

    const dirty = useMemo(() => !sameJson(form, saved), [form, saved]);
    const allErrors = useMemo(() => validate(form), [form]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const errorCountFor = (key) => Object.keys(errors).filter((k) => sectionOfKey(k) === key).length;
    const totalErrors = Object.keys(allErrors).length;

    const changedKeys = useMemo(() => [...SECTIONS.map((s) => s.key), "layout", "seo"].filter((k) => !sameJson(sliceOf(form, k), sliceOf(saved, k))), [form, saved]);
    const changedLabels = changedKeys.map(labelOf);
    const unpublished = dirty || meta.hasUnpublishedChanges;
    const activeKey = SECTIONS[active].key;
    const isShown = (key) => form.layout.find((l) => l.key === key)?.visible !== false;
    const previewOn = showPreview && (tab === "content" || tab === "layout");
    const connected = readyN > 0;

    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 5000);
        return () => clearTimeout(t);
    }, [toast]);

    useEffect(() => {
        const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);

    /* warn before leaving with unsaved changes */
    useEffect(() => {
        const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", beforeUnload);
        const off = router.on("before", () => {
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and discard them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    /* ---- live preview wiring ---- */
    const post = (m) => {
        const w = frameRef.current?.contentWindow;
        if (!w) return;
        try { if (m.type === "psb-content") w.__psbPreview?.(m.content); else previewGoto(w, m); } catch { /* preview not ready */ }
    };

    /* the preview is "connected" once Home.jsx has registered window.__psbPreview inside the iframe */
    useEffect(() => {
        const t = setInterval(() => {
            let ok = false;
            try { ok = typeof frameRef.current?.contentWindow?.__psbPreview === "function"; } catch { ok = false; }
            if (ok) { clearInterval(t); setReadyN((n) => n + 1); }
        }, 300);
        return () => clearInterval(t);
    }, [reloadKey]);

    useEffect(() => { loaded.current = false; setReadyN(0); setWaited(false); const t = setTimeout(() => setWaited(true), 6000); return () => clearTimeout(t); }, [reloadKey]);

    /* send the edited page to the preview (a little after typing stops) */
    useEffect(() => {
        if (!readyN) return undefined;
        const t = setTimeout(() => { try { post({ type: "psb-content", content: toPublic(form) }); } catch { /* keep the last good preview */ } }, 180);
        return () => clearTimeout(t);
    }, [form, readyN]); // eslint-disable-line react-hooks/exhaustive-deps

    /* a jump asked for before the preview was ready is sent once it is */
    useEffect(() => {
        if (!readyN) return undefined;
        const t = setTimeout(() => { if (pending.current) { post(pending.current); pending.current = null; } }, 1400);
        return () => clearTimeout(t);
    }, [readyN]); // eslint-disable-line react-hooks/exhaustive-deps

    /* scrolling only needs the page to be loaded (not the Home.jsx hook) */
    const loaded = useRef(false);
    const send = (msg) => { if (loaded.current) post(msg); else pending.current = msg; };
    const onFrameLoad = () => {
        loaded.current = true;
        setTimeout(() => { if (pending.current) { post(pending.current); pending.current = null; } }, 1200);
    };

    const jumpSection = (key) => {
        setFocusLabel(SECTIONS.find((s) => s.key === key)?.label || "");
        send({ type: "psb-goto", path: key, section: key, needles: [], vi: -1, top: true });
    };

    /* the admin clicked / tabbed into a box: scroll the real page to the same spot */
    const jump = (path, kind) => {
        const now = Date.now();
        if (lastJump.current.path === path && now - lastJump.current.at < 600) return;
        lastJump.current = { path, at: now };
        const segs = path.split(".");
        if (segs[0] === "seo") return;
        if (segs[0] === "layout") {
            const key = form.layout[Number(segs[1])]?.key;
            if (key) jumpSection(key);
            return;
        }
        const section = sectionOfKey(path);
        if (!SECTIONS.some((s) => s.key === section)) return;
        setFocusLabel(labelOfPath(path));
        send({ type: "psb-goto", path, section, needles: needlesFor(path, form, kind), vi: visibleIndex(path, form), top: false });
    };

    const onEditorFocus = (e) => {
        const el = e.target.closest?.("[data-path]");
        if (el) jump(el.getAttribute("data-path"), el.getAttribute("data-kind"));
    };

    /* choosing another part: the preview goes to that part */
    useEffect(() => { if (tab === "content") jumpSection(activeKey); }, [active, tab]); // eslint-disable-line react-hooks/exhaustive-deps

    const edit = (fn) => setForm((f) => { const copy = clone(f); fn(copy); return copy; });
    const askDelete = (info) => setDialog({ type: "delete", ...info });
    const pickMedia = (opts) => setPicker(opts);
    const resetSection = (key) => {
        edit((d) => { d[key] = clone(saved[key]); if (key === "about") d.vision = clone(saved.vision); });
        setToast({ tone: "info", text: "Changes in this part were undone." });
    };

    const addHistory = (action, label, changes = []) =>
        setLocalHistory((h) => [{ id: Date.now(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);
    const diffs = () => changedLabels.map((l) => ({ field: l, from: "Previous version", to: "Updated" }));
    const finishBusy = () => { setBusy(false); busyRef.current = false; };
    const closeGuide = () => { setGuide(false); try { window.localStorage.setItem(GUIDE_KEY, "1"); } catch { /* ignore */ } };

    const jumpToFirstError = () => {
        const first = Object.keys(allErrors)[0];
        if (!first) return;
        const key = sectionOfKey(first);
        if (key === "seo" || key === "layout") setTab(key);
        else { setTab("content"); setActive(SECTIONS.findIndex((s) => s.key === key)); }
        setTimeout(() => document.querySelector(".po-card .po-field.has-error, .po-card .po-string.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    };

    /* ---- actions ---- */
    const saveDraft = () => {
        if (!dirty || busy) return;
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(form));
            setMeta((m) => ({ ...m, hasUnpublishedChanges: m.status === "published" ? true : m.hasUnpublishedChanges, updatedBy: "You", updatedAt: new Date().toISOString() }));
            if (!live) addHistory("UPDATE", changedLabels.join(", ") || "Home Page", diffs());
            setToast({ tone: "ok", text: totalErrors ? `Draft saved. ${totalErrors} box${totalErrors === 1 ? "" : "es"} still need attention before you can publish.` : "Draft saved. Visitors still see the published version." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: form }, { preserveScroll: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "The server rejected some values. Check the highlighted boxes." }); } });
        else setTimeout(done, 350);
    };

    const startAction = (type) => {
        setMenu(false);
        if (type !== "unpublish") {
            setSubmitted(true);
            if (totalErrors) { setToast({ tone: "error", text: `Fix ${totalErrors} box${totalErrors === 1 ? "" : "es"} before publishing.` }); jumpToFirstError(); return; }
        }
        if (type === "schedule") setScheduleAt("");
        setDialog({ type });
    };

    const confirmAction = () => {
        const type = dialog.type;
        if (type === "schedule" && (!scheduleAt || new Date(scheduleAt).getTime() <= Date.now())) { setToast({ tone: "error", text: "Choose a date and time in the future." }); return; }
        setBusy(true); busyRef.current = true;
        const at = type === "schedule" ? new Date(scheduleAt).toISOString() : null;

        const done = () => {
            const now = new Date().toISOString();
            setSaved(clone(form));
            setMeta((m) => ({
                ...m,
                status: type === "unpublish" ? "draft" : type === "schedule" ? "scheduled" : "published",
                publishedAt: type === "publish" ? now : m.publishedAt,
                scheduledAt: type === "schedule" ? at : null,
                hasUnpublishedChanges: false,
                updatedBy: "You",
                updatedAt: now,
            }));
            if (!live) addHistory(type === "unpublish" ? "UNPUBLISH" : "PUBLISH", "Home Page", type === "unpublish" ? [] : diffs());
            setDialog(null);
            setSubmitted(false);
            setToast({ tone: "ok", text: type === "publish" ? "Published. Visitors now see these changes." : type === "schedule" ? `Scheduled for ${formatDate(at)}.` : "Unpublished. The Home page is no longer public." });
            finishBusy();
        };
        const fail = () => { finishBusy(); setDialog(null); setToast({ tone: "error", text: "Something went wrong. Nothing was changed." }); };

        if (live) {
            const target = type === "publish" ? ENDPOINTS.publish : type === "schedule" ? ENDPOINTS.schedule : ENDPOINTS.unpublish;
            router.post(target, type === "unpublish" ? {} : { content: form, at }, { preserveScroll: true, onSuccess: done, onError: fail });
        } else setTimeout(done, 400);
    };

    const confirmDelete = () => {
        dialog.onConfirm();
        if (!live) addHistory("DELETE", `${SECTIONS[active].label}: ${dialog.what}`, [{ field: "Moved to Trash", from: dialog.what, to: "(deleted)" }]);
        setToast({ tone: "ok", text: `“${dialog.what}” moved to Trash. It leaves the Home page when you publish.` });
        setDialog(null);
    };

    const uploadMedia = (file) => {
        const type = file.type.startsWith("video/") ? "video" : "image";
        const local = { id: Date.now(), name: file.name, type, alt: "", size: `${(file.size / 1048576).toFixed(1)} MB`, url: URL.createObjectURL(file) };
        if (live) {
            router.post(ENDPOINTS.upload, { file }, { forceFormData: true, preserveScroll: true, onSuccess: () => setToast({ tone: "ok", text: `${file.name} uploaded.` }), onError: () => setToast({ tone: "error", text: "The file could not be uploaded." }) });
        } else {
            setMediaList((m) => [local, ...m]);
            setToast({ tone: "ok", text: `${file.name} added (sample data, not stored).` });
        }
    };

    /* Ctrl / Cmd + S saves the draft */
    useEffect(() => {
        const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { form, edit, errors, media, askDelete, pickMedia, changedKeys, resetSection };
    const statusTone = meta.status === "published" ? "ok" : meta.status === "scheduled" ? "warn" : "off";
    const statusText = meta.status === "published" ? "Published" : meta.status === "scheduled" ? `Scheduled · ${formatDate(meta.scheduledAt)}` : "Draft";
    const TABS = [["content", "Edit content"], ["layout", "Order of sections"], ["seo", "Search & sharing"], ["history", "History"]];

    return (
        <Ctx.Provider value={ctx}>
            <div className="po psb-home">
                <div className="po-heading">
                    <div>
                        <h1>Home Page</h1>
                        <p>Change anything visitors see on the Perlis Airspace Sandbox home page.</p>
                        <div className="po-status">
                            <span className={`po-pill is-${statusTone}`}>{statusText}</span>
                            {unpublished && meta.status !== "draft" && <span className="po-pill is-warn">{dirty ? "Unsaved changes" : "Changes not published yet"}</span>}
                            {meta.updatedAt && <small>Last edited {timeAgo(meta.updatedAt)} by {meta.updatedBy}</small>}
                        </div>
                    </div>

                    <div className="po-actions">
                        <button type="button" className={`po-btn-outline ${showPreview ? "is-on" : ""}`} onClick={() => setShowPreview((v) => !v)} aria-pressed={showPreview}><Icon name="panel" size={16} /> {showPreview ? "Hide preview" : "Show preview"}</button>
                        <button type="button" className="po-btn-outline" onClick={saveDraft} disabled={!dirty || busy}><Icon name="save" size={16} /> {busy && !dialog ? "Saving..." : "Save draft"}</button>
                        <button type="button" className="po-btn-yellow" onClick={() => startAction("publish")} disabled={busy || (!unpublished && meta.status === "published")}><Icon name="upload" size={16} /> Publish</button>
                        <div className="po-more" ref={menuRef}>
                            <button type="button" className="po-iconbtn is-round" aria-label="More publishing options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="more" size={18} /></button>
                            {menu && (
                                <div className="po-menu" role="menu">
                                    <button type="button" role="menuitem" onClick={() => startAction("schedule")}><Icon name="clock" size={16} /> Publish at a later time</button>
                                    <button type="button" role="menuitem" disabled={meta.status === "draft"} onClick={() => startAction("unpublish")}><Icon name="unlink" size={16} /> Take the page offline</button>
                                    <a role="menuitem" href={liveUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} /> Open the website</a>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {!live && (
                    <p className="po-note"><Icon name="alert" size={16} /><span>Sample data. Every control works, but nothing is stored until your controller sends the <b>home</b> prop.</span></p>
                )}

                {guide && (
                    <div className="po-guide" role="region" aria-label="How to use this page">
                        <ol>
                            <li><b>1</b><span>Pick a part of the page from the numbered buttons.</span></li>
                            <li><b>2</b><span>Click a box and type. The preview jumps to that spot and updates as you type.</span></li>
                            <li><b>3</b><span>Press <strong>Save draft</strong>, then <strong>Publish</strong> when you are happy.</span></li>
                        </ol>
                        <button type="button" className="po-btn-small" onClick={closeGuide}>Got it</button>
                    </div>
                )}

                {submitted && totalErrors > 0 && (
                    <div className="po-errbar" role="alert">
                        <Icon name="alert" size={16} />
                        <span>{totalErrors} box{totalErrors === 1 ? "" : "es"} need{totalErrors === 1 ? "s" : ""} fixing before you can publish.</span>
                        <button type="button" className="po-btn-small" onClick={jumpToFirstError}>Show me the first one</button>
                    </div>
                )}

                <div className="po-tabs" role="tablist" aria-label="Home page editor">
                    {TABS.map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                            {label}
                            {(key === "seo" || key === "layout") && errorCountFor(key) > 0 && <span className="po-badge-error">{errorCountFor(key)}</span>}
                            {key === "history" && <span className="po-badge">{history.length}</span>}
                        </button>
                    ))}
                </div>

                {tab === "content" && (
                    <nav className="po-sections" aria-label="Home page sections">
                        {SECTIONS.map((s, i) => {
                            const errs = errorCountFor(s.key);
                            return (
                                <button key={s.key} type="button" className={`po-section-pill ${active === i ? "is-active" : ""} ${isShown(s.key) ? "" : "is-hidden"}`} aria-current={active === i ? "true" : undefined} onClick={() => { setActive(i); if (i === active) jumpSection(s.key); }}>
                                    <span className="po-section-no">{i + 1}</span>
                                    <span className="po-section-text"><strong>{s.label}</strong><small>{isShown(s.key) ? s.hint : "Hidden from page"}</small></span>
                                    {errs > 0 ? <span className="po-badge-error" title={`${errs} to fix`}>{errs}</span> : changedKeys.includes(s.key) ? <span className="po-dot" title="Edited" /> : null}
                                </button>
                            );
                        })}
                    </nav>
                )}

                <div className={`po-split ${previewOn ? "has-preview" : ""}`}>
                    <div className="po-editor" onFocusCapture={onEditorFocus} onClickCapture={onEditorFocus}>
                        {tab === "content" && <SectionEditor key={activeKey} index={active} />}
                        {tab === "layout" && <LayoutPanel />}
                        {tab === "seo" && <SeoPanel meta={meta} />}
                        {tab === "history" && <HistoryPanel history={history} />}
                    </div>
                    <LivePanel
                        onLoad={onFrameLoad} visible={previewOn} frameRef={frameRef} src={frameSrc} reloadKey={reloadKey} device={device} setDevice={setDevice}
                        connected={connected} waited={waited} focusLabel={focusLabel} liveUrl={liveUrl} status={meta.status}
                        onReload={() => setReloadKey((k) => k + 1)} onClose={() => setShowPreview(false)}
                    />
                </div>

                {dirty && (
                    <div className="po-savebar" role="region" aria-label="Unsaved changes">
                        <span className="po-savebar-text"><i /> {changedLabels.length} part{changedLabels.length === 1 ? "" : "s"} changed, not saved yet</span>
                        <div>
                            <button type="button" className="po-btn-ghost" onClick={() => { setForm(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Changes discarded." }); }} disabled={busy}>Discard</button>
                            <button type="button" className="po-btn-yellow" onClick={saveDraft} disabled={busy}>{busy ? "Saving..." : "Save draft"}</button>
                        </div>
                    </div>
                )}

                {/* dialogs */}
                {dialog?.type === "delete" && (
                    <div className="po-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="po-dialog po-small" role="alertdialog" aria-modal="true" aria-labelledby="po-del-title">
                            <span className="po-dialog-icon is-danger"><Icon name="trash" size={22} /></span>
                            <h2 id="po-del-title">Delete “{dialog.what}”?</h2>
                            <p>It moves to Content Trash, where only the Super Admin can restore or purge it. It disappears from the Home page when you publish.</p>
                            <div className="po-dialog-actions">
                                <button type="button" className="po-btn-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="po-btn-danger" onClick={confirmDelete}><Icon name="trash" size={15} /> Move to Trash</button>
                            </div>
                        </div>
                    </div>
                )}

                {["publish", "schedule", "unpublish"].includes(dialog?.type) && (
                    <div className="po-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                        <div className="po-dialog po-small" role="alertdialog" aria-modal="true" aria-labelledby="po-act-title">
                            <span className={`po-dialog-icon ${dialog.type === "unpublish" ? "is-danger" : ""}`}><Icon name={dialog.type === "schedule" ? "clock" : dialog.type === "unpublish" ? "unlink" : "upload"} size={22} /></span>
                            <h2 id="po-act-title">{dialog.type === "publish" ? "Publish the Home page?" : dialog.type === "schedule" ? "Publish at a later time" : "Take the Home page offline?"}</h2>
                            {dialog.type === "unpublish" ? (
                                <p>Visitors will no longer see the Home page until you publish it again. Nothing is deleted.</p>
                            ) : (
                                <>
                                    <p>{dialog.type === "publish" ? "Visitors will see your changes straight away." : "Your changes go live automatically at the time you choose."}</p>
                                    {changedLabels.length > 0 ? (
                                        <ul className="po-dialog-list">{changedLabels.map((l) => <li key={l}><Icon name="check" size={14} /> {l}</li>)}</ul>
                                    ) : (
                                        <p className="po-hint">No new edits. This publishes the last saved draft.</p>
                                    )}
                                </>
                            )}
                            {dialog.type === "schedule" && (
                                <label className="po-field">
                                    <span className="po-field-top"><span className="po-label">Publish on</span></span>
                                    <input type="datetime-local" className="po-input" value={scheduleAt} min={new Date(Date.now() - new Date().getTimezoneOffset() * MIN).toISOString().slice(0, 16)} onChange={(e) => setScheduleAt(e.target.value)} />
                                </label>
                            )}
                            <div className="po-dialog-actions">
                                <button type="button" className="po-btn-outline" onClick={() => setDialog(null)} disabled={busy}>Cancel</button>
                                <button type="button" className={dialog.type === "unpublish" ? "po-btn-danger" : "po-btn-yellow"} onClick={confirmAction} disabled={busy}>
                                    {busy ? "Working..." : dialog.type === "publish" ? "Publish now" : dialog.type === "schedule" ? "Schedule" : "Take offline"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {picker && <MediaPicker state={picker} media={media} onClose={() => setPicker(null)} onUpload={uploadMedia} />}

                {toast && (
                    <div className={`po-toast is-${toast.tone}`} role="status">
                        <Icon name={toast.tone === "error" ? "alert" : "check"} size={16} />
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={14} /></button>
                    </div>
                )}
            </div>
        </Ctx.Provider>
    );
}

/* Wrap the page with your PSB shell here if your app does not already do it:
   import NavigationBar from "../../Components/Admin-Components/PSB/NavigationBar";
   AdminPSBHome.layout = (page) => <NavigationBar>{page}</NavigationBar>;                */
