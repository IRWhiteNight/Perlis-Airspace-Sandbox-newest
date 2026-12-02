import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import "../../../css/admin-PSB-css/admin-contact.css";
import { toAdmin, PREVIEW } from "../../data/PSB-data/contactData";

/* ====================================================================
   PSB ADMIN → CONTACT AND ENQUIRIES        /admin/psb/contact/*

   Layout:  [ editor (left) ]  [ THE REAL CONTACT PAGE (right, always visible) ]

   How the preview works
   - The right side is the real public Contact page, opened in a frame.
   - Everything you type is sent to that page straight away (nothing is saved).
   - When you click any box on the left, THIS FILE reaches into the frame (same site,
     so it is allowed), scrolls the real page to that spot and lights it up with a
     yellow frame and a small label. No change is needed on the public page for this.
   - Nothing reaches visitors until you press Publish.
   - The public page still needs the small preview hook (connectPreview) from
     contactData.js, but only to show your typing (psb-draft). Scrolling and
     highlighting are done from here.
   - The preview must be on the same origin as the admin (use a relative URL such as /contact).

   Tabs:  1 Top banner  2 Menu and extras  3 Reach us  4 People
          5 Enquiry form  6 Visit us   |   Inbox   History

   SAMPLE DATA: works today with the content of contactData.js (changes stay on screen only).
   Return an Inertia prop named `contact` and it switches to LIVE mode:

   Inertia::render('admin/ContactandEnquaries', [
       'contact' => [
           'content'   => [...],   // same shape as toAdmin() in contactData.js
           'meta'      => [...],   // status, publishedAt, hasUnpublishedChanges, updatedBy, updatedAt
           'catalog'   => ['admins' => [...], 'media' => [...]],  // media: { id, name, type, alt, size, url }
           'enquiries' => [...],   // contact_enquiries rows, newest first
           'history'   => [...],   // audit_logs rows
           'siteUrl'   => '/contact',      // optional: the public Contact page route
           'previewUrl'=> 'https://...',   // optional signed link to the saved draft
       ],
   ]);

   Shape notes
   - Lists carry an `id`. Use fromAdmin() from contactData.js to turn the admin shape
     into the props the public Contact.jsx reads.
   - hero: { enabled, eyebrow, heading, text, bgType: image|video|color, imageId, videoId,
             posterId, alt, overlay (0-80), buttons[] }.  The ids point to the Media Library.
   - visit.offices[].lines = array of strings. hours = null ("by appointment") or 7 rows
     { day, open, close } Monday first, 'HH:MM', null for closed.
   - A person's photo is stored as `mediaId`.
==================================================================== */

const BASE = "/admin/psb"; // keep in sync with psbRoutes.js
const PUBLIC_URL = "/contact"; // the real public Contact Us page (the route that renders Contact.jsx)
const ENDPOINTS = {
    save: `${BASE}/contact`, // PUT   { content }   save as draft
    publish: `${BASE}/contact/publish`, // POST  { content }   save + publish
    enquiry: `${BASE}/contact/enquiries`, // PUT /{id} { status, assignedTo } | DELETE /{id}
    bulk: `${BASE}/contact/enquiries/bulk`, // POST { ids, status } | { ids, delete: true }
    upload: `${BASE}/media-library/upload`, // POST multipart { file }
};

const TABS = [
    { key: "hero", route: "banner", label: "Top banner", step: 1 },
    { key: "page", route: "page", label: "Menu and extras", step: 2 },
    { key: "reach", route: "reach", label: "Reach us", step: 3 },
    { key: "people", route: "persons", label: "People", step: 4 },
    { key: "enquiry", route: "form", label: "Enquiry form", step: 5 },
    { key: "visit", route: "visit", label: "Visit us", step: 6 },
    { key: "inbox", route: "enquiries", label: "Inbox" },
    { key: "history", route: "history", label: "History" },
];
const CONTENT_TABS = ["hero", "page", "reach", "people", "enquiry", "visit"];

const GROUPS = [
    { tab: "hero", label: "Top banner", keys: ["hero"] },
    { tab: "page", label: "Menu and extras", keys: ["page", "sections", "ticker", "fab", "closing"] },
    { tab: "reach", label: "Reach us", keys: ["reach"] },
    { tab: "people", label: "People", keys: ["people"] },
    { tab: "enquiry", label: "Enquiry form", keys: ["enquiry"] },
    { tab: "visit", label: "Visit us", keys: ["visit"] },
];

const LIMITS = { ticker: 8, channels: 8, routes: 8, social: 8, people: 24, topics: 10, steps: 5, offices: 5, getting: 6, buttons: 3, heroButtons: 2 };
const PAGE_SIZE = 8;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const defaultHours = () => DAYS.map((day, i) => (i < 5 ? { day, open: "08:00", close: "17:00" } : { day, open: null, close: null }));

const MIN = 60 * 1000;
const NOW = Date.now();
const minsAgo = (m) => new Date(NOW - m * MIN).toISOString();
let counter = 0;
const uid = () => `n${Date.now().toString(36)}${(counter += 1)}`;

/* ------------------------------ sample data ------------------------------ */

/* the sample content is the real content of contactData.js */
const sampleContent = (() => {
    const c = toAdmin();
    c.hero.imageId = 1;
    return c;
})();

const sampleCatalog = {
    admins: [
        { id: 3, name: "Aiman Hakim" },
        { id: 5, name: "Farid Rahman" },
        { id: 7, name: "Nurul Izzah" },
    ],
    media: [
        { id: 1, name: "contact-hero.jpg", type: "image", alt: "Drone flying over the sandbox site", size: "1.2 MB" },
        { id: 2, name: "officer-portrait-1.jpg", type: "image", alt: "Portrait of a programme officer", size: "0.4 MB" },
        { id: 3, name: "officer-portrait-2.jpg", type: "image", alt: "Portrait of a technical lead", size: "0.5 MB" },
        { id: 4, name: "sandbox-flight.mp4", type: "video", alt: "", size: "6.8 MB" },
    ],
};

const sampleEnquiries = [
    { id: 101, topic: "Testing and trials", senderName: "Ahmad Zulkifli", senderEmail: "zulkifli@dronetech.example", phone: "+60 12-888 1010", organisation: "SkyLink Robotics", subject: "BVLOS corridor trial: eligibility for foreign companies", message: "Hello,\n\nWe are a drone logistics company based in Penang. Can foreign-owned companies apply for the BVLOS Corridor Trials open call?\n\nThank you.", status: "new", assignedTo: null, handledAt: null, createdAt: minsAgo(35) },
    { id: 102, topic: "General", senderName: "Dr. Lim Mei Ling", senderEmail: "lim@uni.example", phone: "", organisation: "Universiti Utara Malaysia", subject: "Student visit to the sandbox site", message: "We would like to bring 30 final-year engineering students for a site visit in January. Is this possible?", status: "new", assignedTo: null, handledAt: null, createdAt: minsAgo(60 * 5) },
    { id: 103, topic: "Testing and trials", senderName: "Rajesh Kumar", senderEmail: "rajesh@aerofleet.example", phone: "+60 17-222 3344", organisation: "AeroFleet Sdn Bhd", subject: "eVTOL vertiport demonstration: power and charging", message: "Will charging infrastructure be available for the eVTOL demonstration?", status: "in_progress", assignedTo: 3, handledAt: null, createdAt: minsAgo(60 * 28) },
    { id: 104, topic: "Media", senderName: "Nurul Huda", senderEmail: "huda@news.example", phone: "", organisation: "Utusan Borneo", subject: "Media interview request", message: "We would like to interview a spokesperson about the sandbox.", status: "in_progress", assignedTo: 5, handledAt: null, createdAt: minsAgo(60 * 30) },
    { id: 105, topic: "Partnership", senderName: "Tan Wei Jie", senderEmail: "tan@investor.example", phone: "", organisation: "Northern Ventures", subject: "Partnership and investment opportunities", message: "Our fund is interested in commercial pilots. Who can we speak to?", status: "replied", assignedTo: 3, handledAt: minsAgo(60 * 50), createdAt: minsAgo(60 * 53) },
    { id: 106, topic: "General", senderName: "Kamal Hassan", senderEmail: "kamal@example.my", phone: "", organisation: "", subject: "Is the site open to the public?", message: "Can residents visit during demonstration days?", status: "closed", assignedTo: 3, handledAt: minsAgo(60 * 24 * 4), createdAt: minsAgo(60 * 24 * 5) },
].map((e, i) => ({ ...e, reference: `ENQ-2026-${String(101 + i).padStart(4, "0")}` }));

const sampleMeta = { status: "published", publishedAt: minsAgo(60 * 24 * 3), hasUnpublishedChanges: false, updatedBy: "Aiman Hakim", updatedAt: minsAgo(60 * 24 * 3) };

const sampleHistory = [
    { id: 3, user: "Aiman Hakim", action: "UPDATE", label: "Enquiry from Tan Wei Jie", at: minsAgo(60 * 50), changes: [{ field: "Status", from: "In progress", to: "Replied" }] },
    { id: 2, user: "Aiman Hakim", action: "PUBLISH", label: "Contact page", at: minsAgo(60 * 24 * 3), changes: [{ field: "Visit us", from: "Previous version", to: "Updated" }] },
    { id: 1, user: "Super Administrator", action: "CREATE", label: "Contact page", at: minsAgo(60 * 24 * 20), changes: [] },
];

/* ------------------------------ labels and rules ------------------------------ */

const STATUS = {
    new: { label: "New", tone: "warn", help: "waiting for a first reply" },
    in_progress: { label: "In progress", tone: "dark", help: "someone is handling it" },
    replied: { label: "Replied", tone: "ok", help: "answered, not closed" },
    closed: { label: "Closed", tone: "off", help: "finished" },
};
const SORTS = [
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
    { value: "status", label: "Needs action first" },
];
const CHANNEL_TYPES = [
    { value: "email", label: "Email" },
    { value: "phone", label: "Phone call" },
    { value: "whatsapp", label: "WhatsApp" },
];
const ROUTE_GO = [
    { value: "people", label: "Show the right people" },
    { value: "enquiry", label: "Open the enquiry form" },
    { value: "visit", label: "Show an office and map" },
    { value: "link", label: "Open another page" },
];
const BUTTON_STYLES = [
    { value: "solid", label: "Filled" },
    { value: "ghost", label: "Outline" },
];
const SECTION_NAME = { reach: "Reach us", people: "Contact persons", enquiry: "Enquiry form", visit: "Visit us" };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-().]{7,20}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const isLink = (v) => /^(https?:\/\/|\/|#|mailto:)/i.test((v || "").trim());
const clone = (v) => JSON.parse(JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const moveIn = (list, from, to) => {
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
};

/* path helpers: "reach.channels.d1.label". A list segment matches an item id first, then an index */
const step = (node, key) => (Array.isArray(node) ? node.find((x) => x && String(x.id) === key) ?? node[Number(key)] : node?.[key]);
const getAt = (obj, path) => path.split(".").reduce(step, obj);
const setIn = (obj, path, value) => {
    const keys = path.split(".");
    const parent = keys.slice(0, -1).reduce(step, obj);
    if (parent) parent[keys[keys.length - 1]] = value;
};

const TAB_OF_ROOT = { hero: "hero", page: "page", sections: "page", ticker: "page", fab: "page", closing: "page", reach: "reach", people: "people", enquiry: "enquiry", visit: "visit" };
const tabOfKey = (key) => TAB_OF_ROOT[key.split(".")[0]] || "page";

/* the same rules your Laravel request should enforce. Returns { "path": "message" } */
function validate(f) {
    const e = {};
    const need = (key, value, label, max) => {
        const v = (value ?? "").toString().trim();
        if (!v) e[key] = `Please fill in ${label}.`;
        else if (max && v.length > max) e[key] = `Use ${max} characters or fewer.`;
    };
    const mail = (key, value, label) => {
        const v = (value || "").trim();
        if (!v) e[key] = `Please fill in ${label}.`;
        else if (!EMAIL_RE.test(v)) e[key] = "That email address does not look right.";
    };
    const link = (key, value, label) => {
        if (!(value || "").trim()) e[key] = `Please fill in ${label}.`;
        else if (!isLink(value)) e[key] = "Start with https://, / or #.";
    };
    const optional = (key, value, max) => { if ((value || "").length > max) e[key] = `Use ${max} characters or fewer.`; };

    need("page.title", f.page.title, "the page title", 80);
    need("page.description", f.page.description, "a short description", 200);

    const h = f.hero;
    if (h.enabled) {
        need("hero.heading", h.heading, "a heading", 100);
        optional("hero.eyebrow", h.eyebrow, 40);
        optional("hero.text", h.text, 240);
        if (h.bgType === "image" && !h.imageId) e["hero.imageId"] = "Choose a picture, or switch the background to Plain colour.";
        if (h.bgType === "video" && !h.videoId) e["hero.videoId"] = "Choose a video, or switch the background to Picture.";
        optional("hero.alt", h.alt, 120);
        h.buttons.forEach((b) => { need(`hero.buttons.${b.id}.label`, b.label, "a label", 30); link(`hero.buttons.${b.id}.href`, b.href, "a link"); });
    }

    f.sections.forEach((s) => need(`sections.${s.id}.label`, s.label, "a menu label", 30));
    if (!f.sections.some((s) => s.visible)) e.sections = "Show at least one section.";
    f.ticker.forEach((t) => need(`ticker.${t.id}.text`, t.text, "the ticker text", 80));
    if (f.fab.enabled) need("fab.label", f.fab.label, "the button label", 30);
    if (f.closing.enabled) {
        need("closing.heading", f.closing.heading, "a heading", 100);
        need("closing.text", f.closing.text, "the text", 220);
        f.closing.buttons.forEach((b) => { need(`closing.buttons.${b.id}.label`, b.label, "a label", 30); link(`closing.buttons.${b.id}.href`, b.href, "a link"); });
    }

    const r = f.reach;
    need("reach.heading", r.heading, "a heading", 120);
    optional("reach.lede", r.lede, 240);
    need("reach.channelsTitle", r.channelsTitle, "a title", 60);
    need("reach.routesTitle", r.routesTitle, "a title", 60);
    if (r.statusOffice) need("reach.statusLabel", r.statusLabel, "a label", 40);
    if (!r.channels.length) e["reach.channels"] = "Add at least one way to reach you.";
    r.channels.forEach((c) => {
        const k = `reach.channels.${c.id}`;
        need(`${k}.label`, c.label, "a label", 50);
        need(`${k}.note`, c.note, "a short note", 80);
        const v = (c.value || "").trim();
        if (!v) e[`${k}.value`] = c.type === "email" ? "Please fill in an email address." : "Please fill in a phone number.";
        else if (c.type === "email" ? !EMAIL_RE.test(v) : !PHONE_RE.test(v)) e[`${k}.value`] = c.type === "email" ? "That email address does not look right." : "That phone number does not look right. Example: +60 4-979 0000";
    });
    r.routes.forEach((x) => {
        const k = `reach.routes.${x.id}`;
        need(`${k}.title`, x.title, "a title", 60);
        optional(`${k}.text`, x.text, 100);
        if (x.go === "people") need(`${k}.area`, x.area, "the area to filter by", 40);
        if (x.go === "enquiry" && !f.enquiry.topics.some((t) => t.label === x.topic)) e[`${k}.topic`] = "Choose one of the enquiry topics.";
        if (x.go === "visit" && !f.visit.offices.some((o) => o.id === x.office)) e[`${k}.office`] = "Choose an office.";
        if (x.go === "link") link(`${k}.href`, x.href, "a link");
    });
    r.social.forEach((s) => { need(`reach.social.${s.id}.name`, s.name, "a name", 30); link(`reach.social.${s.id}.url`, s.url, "a link"); });

    const p = f.people;
    need("people.heading", p.heading, "a heading", 120);
    optional("people.lede", p.lede, 240);
    need("people.searchPlaceholder", p.searchPlaceholder, "the search hint", 60);
    p.items.forEach((x) => {
        const k = `people.items.${x.id}`;
        need(`${k}.name`, x.name, "a name", 150);
        need(`${k}.role`, x.role, "a role", 150);
        need(`${k}.area`, x.area, "an area", 40);
        need(`${k}.focus`, x.focus, "what they can help with", 160);
        const email = (x.email || "").trim();
        const phone = (x.phone || "").trim();
        if (!email && !phone) e[`${k}.email`] = "Give an email or a phone number.";
        if (email && !EMAIL_RE.test(email)) e[`${k}.email`] = "That email address does not look right.";
        if (phone && !PHONE_RE.test(phone)) e[`${k}.phone`] = "That phone number does not look right. Example: +60 4-979 0000";
    });

    const q = f.enquiry;
    need("enquiry.heading", q.heading, "a heading", 120);
    optional("enquiry.lede", q.lede, 240);
    need("enquiry.topicsTitle", q.topicsTitle, "the question above the topics", 60);
    mail("enquiry.fallbackEmail", q.fallbackEmail, "a fallback email address");
    mail("enquiry.notifyEmail", q.notifyEmail, "where new enquiries should be emailed");
    const max = Number(q.messageMax);
    if (!Number.isInteger(max) || max < 200 || max > 5000) e["enquiry.messageMax"] = "Enter a whole number from 200 to 5000.";
    need("enquiry.consent", q.consent, "the consent text", 200);
    need("enquiry.button", q.button, "the button label", 30);
    need("enquiry.successTitle", q.successTitle, "a title", 60);
    need("enquiry.successText", q.successText, "the thank-you text", 200);
    need("enquiry.successAgain", q.successAgain, "the button label", 40);
    need("enquiry.fail", q.fail, "the error text", 200);
    if (!q.topics.length) e["enquiry.topics"] = "Add at least one topic.";
    const seen = new Set();
    q.topics.forEach((t) => {
        need(`enquiry.topics.${t.id}.label`, t.label, "a topic name", 40);
        if (t.label && seen.has(t.label.trim().toLowerCase())) e[`enquiry.topics.${t.id}.label`] = "Each topic needs a different name.";
        seen.add((t.label || "").trim().toLowerCase());
        mail(`enquiry.topics.${t.id}.email`, t.email, "the email for this topic");
    });
    need("enquiry.next.title", q.next.title, "a title", 60);
    optional("enquiry.next.note", q.next.note, 200);
    q.next.steps.forEach((s) => { need(`enquiry.next.steps.${s.id}.title`, s.title, "a step title", 50); need(`enquiry.next.steps.${s.id}.text`, s.text, "a short description", 120); });

    const v = f.visit;
    need("visit.heading", v.heading, "a heading", 120);
    optional("visit.lede", v.lede, 280);
    need("visit.timeZone", v.timeZone, "a time zone, for example Asia/Kuala_Lumpur", 60);
    try { new Intl.DateTimeFormat("en", { timeZone: v.timeZone }); } catch { if (v.timeZone.trim()) e["visit.timeZone"] = "Use a valid time zone name, for example Asia/Kuala_Lumpur."; }
    if (!v.offices.length) e["visit.offices"] = "Add at least one office.";
    v.offices.forEach((o) => {
        const k = `visit.offices.${o.id}`;
        need(`${k}.name`, o.name, "the office name", 60);
        optional(`${k}.tag`, o.tag, 30);
        if (!o.lines.some((l) => l.trim())) e[`${k}.lines`] = "Enter the address, one line per row.";
        need(`${k}.mapQuery`, o.mapQuery, "what Google Maps should search for", 160);
        optional(`${k}.hoursNote`, o.hoursNote, 200);
        (o.hours || []).forEach((hr, i) => {
            if (hr.open === null && hr.close === null) return;
            if (!TIME_RE.test(hr.open || "") || !TIME_RE.test(hr.close || "")) e[`${k}.hours.${i}`] = `${hr.day}: set both the opening and closing time.`;
            else if (hr.close <= hr.open) e[`${k}.hours.${i}`] = `${hr.day}: closing time must be after opening time.`;
        });
    });
    need("visit.getting.title", v.getting.title, "a title", 60);
    v.getting.items.forEach((g) => { need(`visit.getting.items.${g.id}.title`, g.title, "a title", 40); need(`visit.getting.items.${g.id}.text`, g.text, "a short description", 140); });

    if (f.reach.statusOffice && !(v.offices.find((o) => o.id === f.reach.statusOffice)?.hours)) e["reach.statusOffice"] = "Choose an office that has opening hours.";
    return e;
}

/* ------------------------------ small utilities ------------------------------ */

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

function thumbOf(item) {
    if (item?.url) return item.url;
    const label = (item?.name || "media").replace(/[<>&"]/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1a28"/><stop offset="1" stop-color="#1d4160"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><path d="M-10 170L120 110 330 70V110L130 150 -10 200Z" fill="#facc15" fill-opacity=".9"/><circle cx="160" cy="84" r="9" fill="#fff"/><text x="14" y="186" fill="#fff" font-family="Arial,sans-serif" font-size="13" font-weight="700">${label}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* ------------------------------ preview focus map ------------------------------
   Turns the field the admin clicked (a path such as "reach.channels.d1.label")
   into "where on the real page is that?". The real page is then scrolled to it
   and highlighted (see runFocus inside SitePreview).
   selector : CSS selector on the public Contact page
   index    : which one of several matches (list items)
   fallback : used when the selector finds nothing (for example a hidden part)
   state    : idle | done | fail  (shows the form, the thank-you or the error)
   office   : office id to open on the map tab (officeName is its visible name)
   open     : a <details> to open (opening hours)
------------------------------------------------------------------------------- */

const ROOT_NAME = { hero: "Top banner", page: "Page name", sections: "Menu", ticker: "Moving strip", fab: "Floating button", closing: "Bottom banner", reach: "Reach us", people: "Contact persons", enquiry: "Enquiry form", visit: "Visit us" };
const LEAF_NAME = {
    eyebrow: "small text", heading: "heading", lede: "intro text", text: "text", title: "title", label: "label", value: "contact detail", note: "note", name: "name", role: "job title",
    area: "area", focus: "what they help with", email: "email", phone: "phone", imageId: "picture", videoId: "video", posterId: "cover picture", mediaId: "photo", overlay: "darkness",
    bgType: "background", alt: "picture description", buttons: "buttons", channels: "cards", routes: "shortcuts", social: "social links", items: "list", topics: "topics",
    consent: "consent box", button: "send button", lines: "address", mapQuery: "map", hoursNote: "hours note", hours: "opening hours", timeZone: "time zone", tag: "small label",
    statusOffice: "open or closed card", statusLabel: "open or closed card", channelsTitle: "title", routesTitle: "title", topicsTitle: "question", searchPlaceholder: "search box",
    successTitle: "thank-you title", successText: "thank-you text", successAgain: "thank-you button", fail: "error text", messageMax: "message counter", notifyEmail: "email box",
    fallbackEmail: "email link", steps: "steps", next: "what happens next", getting: "getting here", offices: "offices", url: "link", href: "link", enabled: "on or off", description: "description",
};
function describe(path) {
    const p = (path || "").split(".");
    const leaf = [...p].reverse().find((k) => LEAF_NAME[k]);
    return `${ROOT_NAME[p[0]] || "Page"}${leaf && leaf !== p[0] ? ` · ${LEAF_NAME[leaf]}` : ""}`;
}

const SECTION_SEL = { hero: ".ct-hero", page: ".ct-subnav", sections: ".ct-subnav", ticker: ".ct-ticker", fab: ".ct-fab .ct-btn", closing: "#cta", reach: "#reach", people: "#people", enquiry: "#enquiry", visit: "#visit" };

function focusFor(path, form) {
    const p = path.split(".");
    const root = p[0];
    const sub = p[1];
    const id = p[2];
    const sec = SECTION_SEL[root] || "body";
    const at = (list, key) => Math.max(0, (list || []).findIndex((x) => String(x.id) === String(key)));
    const make = (selector, extra = {}) => ({ selector, fallback: sec, state: "idle", label: describe(path), ...extra });
    const row = (sel, list, box, key = id) => (key ? make(sel, { index: at(list, key) }) : make(box || sel));

    switch (root) {
        case "hero":
            if (sub === "eyebrow") return make(".ct-hero .ct-kicker");
            if (sub === "heading") return make(".ct-hero h1");
            if (sub === "text") return make(".ct-hero .ct-lede");
            if (sub === "buttons") return row(".ct-hero-btns .ct-btn", form.hero.buttons, ".ct-hero-btns");
            return make(".ct-hero");
        case "page":
            return make(".ct-subnav");
        case "sections": {
            const shown = form.sections.filter((s) => s.visible);
            const i = shown.findIndex((s) => String(s.id) === String(sub));
            return i >= 0 ? make(".ct-subnav li", { index: i }) : make(".ct-subnav");
        }
        case "ticker":
            return make(".ct-ticker");
        case "fab":
            return make(".ct-fab .ct-btn", { showFab: true });
        case "closing":
            if (sub === "buttons") return row("#cta .ct-cta-btns a", form.closing.buttons, "#cta .ct-cta-btns");
            return make("#cta");
        case "reach":
            if (sub === "heading" || sub === "lede") return make("#reach .ct-head");
            if (sub === "statusOffice" || sub === "statusLabel") return make("#reach .ct-status");
            if (sub === "channelsTitle") return make("#reach .ct-reach-main .ct-sub");
            if (sub === "channels") return row("#reach .ct-channels > li:not(.ct-status)", form.reach.channels, "#reach .ct-channels");
            if (sub === "routesTitle") return make("#reach .ct-routes .ct-sub");
            if (sub === "routes") return row("#reach .ct-routes li", form.reach.routes, "#reach .ct-routes");
            if (sub === "social") return row("#reach .ct-social a", form.reach.social, "#reach .ct-social");
            return make("#reach");
        case "people":
            if (sub === "heading" || sub === "lede") return make("#people .ct-head", { resetPeople: true });
            if (sub === "searchPlaceholder") return make("#people .ct-search", { resetPeople: true });
            if (sub === "items") return { ...row("#people .ct-cards > li", form.people.items, "#people .ct-cards"), resetPeople: true };
            return make("#people", { resetPeople: true });
        case "enquiry":
            if (sub === "heading" || sub === "lede") return make("#enquiry .ct-head");
            if (sub === "topicsTitle") return make("#enquiry .ct-topics legend");
            if (sub === "topics") return row("#enquiry .ct-topics label", form.enquiry.topics, "#enquiry .ct-topics");
            if (sub === "notifyEmail" || sub === "fallbackEmail") return make("#enquiry .ct-form-foot");
            if (sub === "messageMax") return make("#enquiry .ct-counter");
            if (sub === "consent") return make("#enquiry .ct-check");
            if (sub === "button") return make("#enquiry .ct-form-foot .ct-btn");
            if (sub === "successTitle") return make("#enquiry .ct-done h3", { state: "done" });
            if (sub === "successText") return make("#enquiry .ct-done p", { state: "done" });
            if (sub === "successAgain") return make("#enquiry .ct-done .ct-btn", { state: "done" });
            if (sub === "fail") return make("#enquiry .ct-err--box", { state: "fail" });
            if (sub === "next" && p[2] === "title") return make("#enquiry .ct-next h3");
            if (sub === "next" && p[2] === "note") return make("#enquiry .ct-next-note");
            if (sub === "next" && p[2] === "steps") return row("#enquiry .ct-next li", form.enquiry.next.steps, "#enquiry .ct-next", p[3]);
            if (sub === "next") return make("#enquiry .ct-next");
            return make("#enquiry");
        case "visit": {
            if (sub === "heading" || sub === "lede") return make("#visit .ct-head");
            if (sub === "timeZone") return make("#visit .ct-open");
            if (sub === "getting" && p[2] === "title") return make("#visit .ct-getting .ct-sub");
            if (sub === "getting" && p[2] === "items") return row("#visit .ct-get li", form.visit.getting.items, "#visit .ct-getting", p[3]);
            if (sub === "getting") return make("#visit .ct-getting");
            if (sub === "offices" && id) {
                const o = form.visit.offices.find((x) => String(x.id) === String(id));
                const k = p[3];
                const b = { office: id, officeName: o?.name || "" };
                if (k === "name") return make("#visit .ct-vname", b);
                if (k === "tag") return make("#visit .ct-vtop .ct-chip", b);
                if (k === "lines") return make("#visit .ct-addr", b);
                if (k === "mapQuery") return make("#visit .ct-map", b);
                if (k === "hoursNote") return make("#visit .ct-hours-note", b);
                if (k === "hours") return o && o.hours ? make("#visit .ct-week", { ...b, open: "#visit .ct-week" }) : make("#visit .ct-open", b);
                return make("#visit .ct-vcard", b);
            }
            if (sub === "offices") return make("#visit .ct-offices, #visit .ct-vcard");
            return make("#visit");
        }
        default:
            return make("body");
    }
}

/* ------------------------------ scroll + highlight inside the preview frame ------------------------------
   The preview frame is on the same site as this admin page, so we can reach into it
   directly: no code is needed on the public page for scrolling and highlighting.
------------------------------------------------------------------------------- */

const BOX_ID = "psb-focus-box";
const STYLE_ID = "psb-focus-style";

function ensureFrameOverlay(doc) {
    if (!doc.getElementById(STYLE_ID)) {
        const style = doc.createElement("style");
        style.id = STYLE_ID;
        style.textContent = `
            #${BOX_ID}{position:absolute;z-index:2147483000;pointer-events:none;box-sizing:border-box;
                border:3px solid #facc15;border-radius:12px;background:rgba(250,204,21,.12);
                box-shadow:0 0 0 4px rgba(250,204,21,.35),0 10px 30px rgba(0,0,0,.25);
                transition:top .25s ease,left .25s ease,width .25s ease,height .25s ease,opacity .2s ease;opacity:0}
            #${BOX_ID}.is-on{opacity:1}
            #${BOX_ID} span{position:absolute;left:-3px;top:-30px;max-width:320px;padding:4px 10px;border-radius:8px 8px 8px 0;
                background:#facc15;color:#0a0a0a;font:700 12px/1.3 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
            #${BOX_ID}.is-low span{top:auto;bottom:-30px;border-radius:0 8px 8px 8px}
        `;
        doc.head.appendChild(style);
    }
    let box = doc.getElementById(BOX_ID);
    if (!box) {
        box = doc.createElement("div");
        box.id = BOX_ID;
        box.setAttribute("aria-hidden", "true");
        box.innerHTML = "<span></span>";
        doc.body.appendChild(box);
    }
    return box;
}

function placeFrameBox(doc, win, el, label) {
    const box = ensureFrameOverlay(doc);
    const r = el.getBoundingClientRect();
    const pad = 6;
    const top = r.top + win.scrollY - pad;
    box.style.top = `${top}px`;
    box.style.left = `${r.left + win.scrollX - pad}px`;
    box.style.width = `${r.width + pad * 2}px`;
    box.style.height = `${r.height + pad * 2}px`;
    box.classList.toggle("is-low", top < 36); // no room above: put the label below
    const tag = box.querySelector("span");
    if (tag && label) tag.textContent = label;
    box.classList.add("is-on");
}

function scrollFrameTo(win, el) {
    const r = el.getBoundingClientRect();
    const vh = win.innerHeight;
    const topInPage = r.top + win.scrollY;
    const target = r.height > vh * 0.8 ? topInPage - 90 : topInPage - (vh - r.height) / 2;
    win.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
}

function findInFrame(doc, spec) {
    const pick = (selector, index = 0) => {
        try {
            const list = doc.querySelectorAll(selector);
            const el = list[index] || list[0];
            return el && el.getClientRects().length ? el : null;
        } catch {
            return null; /* a bad selector: use the fallback */
        }
    };
    return pick(spec.selector, spec.index ?? 0) || (spec.fallback ? pick(spec.fallback) : null);
}

function openDetailsInFrame(doc, selector) {
    if (!selector) return;
    try {
        const el = doc.querySelector(selector);
        const details = el && (el.tagName === "DETAILS" ? el : el.closest("details"));
        if (details) details.open = true;
    } catch { /* ignore */ }
}

/* put the real page in the right state first (office tab, people filter, floating button) */
function prepareFrame(doc, win, spec) {
    try {
        if (spec.office) {
            const name = (spec.officeName || "").trim().toLowerCase();
            const tabs = [...doc.querySelectorAll('#visit [role="tab"], #visit button')];
            const tab = name && tabs.find((b) => (b.textContent || "").toLowerCase().includes(name));
            if (tab && tab.getAttribute("aria-selected") !== "true" && !/\bis-(on|active)\b/.test(tab.className)) tab.click();
        }
        if (spec.resetPeople) {
            const all = [...doc.querySelectorAll("#people button")].find((b) => /^all\b/i.test((b.textContent || "").trim()));
            if (all) all.click();
            const input = doc.querySelector('#people input[type="search"], #people .ct-search input');
            if (input && input.value) {
                Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(input, "");
                input.dispatchEvent(new win.Event("input", { bubbles: true }));
            }
        }
        if (spec.showFab) win.scrollTo(0, 500); /* some floating buttons appear only after scrolling */
    } catch { /* ignore */ }
}

/* ------------------------------ shared state ------------------------------ */

const Ctx = createContext(null);
const useEd = () => useContext(Ctx);

/* ------------------------------ icons ------------------------------ */

function Icon({ name, size = 18 }) {
    const icons = {
        eye: (<><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
        edit: (<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>),
        save: (<><path d="M5 3h11l4 4v14H5z" /><path d="M8 3v6h8V3M8 21v-7h8v7" /></>),
        upload: (<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 20h16" /></>),
        grip: (<><circle cx="9" cy="6" r="1.2" /><circle cx="15" cy="6" r="1.2" /><circle cx="9" cy="12" r="1.2" /><circle cx="15" cy="12" r="1.2" /><circle cx="9" cy="18" r="1.2" /><circle cx="15" cy="18" r="1.2" /></>),
        up: <path d="m6 15 6-6 6 6" />,
        down: <path d="m6 9 6 6 6-6" />,
        trash: (<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>),
        plus: <path d="M12 5v14M5 12h14" />,
        close: <path d="M6 6l12 12M18 6 6 18" />,
        check: <path d="m5 12 5 5 9-10" />,
        alert: (<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4M12 17.2v.1" /></>),
        info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.1" /></>),
        search: (<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>),
        image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>),
        video: (<><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3z" /></>),
        square: <rect x="4" y="4" width="16" height="16" rx="3" />,
        external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
        send: <path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" />,
        download: (<><path d="M12 4v11M7 11l5 5 5-5" /><path d="M4 20h16" /></>),
        left: <path d="m15 6-6 6 6 6" />,
        right: <path d="m9 6 6 6-6 6" />,
        inbox: (<><path d="M3 13h5l1 3h6l1-3h5" /><path d="M5 5h14l2 8v6H3v-6z" /></>),
        desktop: (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>),
        mobile: (<><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>),
        refresh: (<><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>),
        expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
        target: (<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></>),
    };
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icons[name]}
        </svg>
    );
}

/* ------------------------------ form pieces ------------------------------ */

function Toggle({ checked, onChange, label, onFocus }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`ct-toggle ${checked ? "is-on" : ""}`} onFocus={onFocus} onClick={() => onChange(!checked)}>
            <span />
        </button>
    );
}

function ErrorLine({ errorKey }) {
    const { errors } = useEd();
    return errors[errorKey] ? <p className="ct-error" role="alert"><Icon name="alert" size={13} /> {errors[errorKey]}</p> : null;
}

function Tip({ children }) {
    return <p className="ct-tip"><Icon name="info" size={16} /><span>{children}</span></p>;
}

/* every box tells the preview where it is: clicking it scrolls the real page to that spot */
function Field({ label, hint, value, onChange, errorKey, max, rows, placeholder, className = "", type = "text", list }) {
    const { errors, focusOn } = useEd();
    const error = errors[errorKey];
    const id = `ct-${errorKey}`;
    const length = (value ?? "").toString().length;
    const onFocus = () => focusOn(errorKey);

    return (
        <div className={`ct-field ${error ? "has-error" : ""} ${className}`}>
            <div className="ct-field-top">
                <label htmlFor={id}>{label}</label>
                {max && <span className={`ct-count ${length > max ? "is-over" : ""}`}>{length}/{max}</span>}
            </div>
            {rows ? (
                <textarea id={id} className="ct-input ct-textarea" rows={rows} value={value ?? ""} placeholder={placeholder} onFocus={onFocus} onClick={onFocus} onChange={(e) => onChange(e.target.value)} />
            ) : (
                <input id={id} type={type} list={list} className="ct-input" value={value ?? ""} placeholder={placeholder} onFocus={onFocus} onClick={onFocus} onChange={(e) => onChange(e.target.value)} />
            )}
            {hint && !error && <p className="ct-hint">{hint}</p>}
            {error && <p className="ct-error" role="alert"><Icon name="alert" size={13} /> {error}</p>}
        </div>
    );
}

function Bound({ path, ...rest }) {
    const { form, setAt } = useEd();
    return <Field {...rest} errorKey={path} value={getAt(form, path)} onChange={(v) => setAt(path, v)} />;
}

function BoundSelect({ path, label, options, hint }) {
    const { form, setAt, errors, focusOn } = useEd();
    const error = errors[path];
    const id = `ct-${path}`;
    return (
        <div className={`ct-field ${error ? "has-error" : ""}`}>
            <div className="ct-field-top"><label htmlFor={id}>{label}</label></div>
            <select id={id} className="ct-input" value={getAt(form, path) ?? ""} onFocus={() => focusOn(path)} onClick={() => focusOn(path)} onChange={(e) => { setAt(path, e.target.value); focusOn(path); }}>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {hint && !error && <p className="ct-hint">{hint}</p>}
            <ErrorLine errorKey={path} />
        </div>
    );
}

function Switch({ path, label, hint }) {
    const { form, setAt, focusOn } = useEd();
    return (
        <div className="ct-switch-wrap">
            <label className="ct-switch-row">
                <Toggle checked={!!getAt(form, path)} onFocus={() => focusOn(path)} onChange={(v) => { setAt(path, v); focusOn(path); }} label={label} />
                <span>{label}</span>
            </label>
            {hint && <p className="ct-hint">{hint}</p>}
        </div>
    );
}

/* big picture buttons: easier than a drop-down for a few choices */
function ChoiceCards({ path, label, options, hint }) {
    const { form, setAt, focusOn } = useEd();
    const value = getAt(form, path);
    return (
        <div className="ct-field">
            <div className="ct-field-top"><span className="ct-label">{label}</span></div>
            <div className="ct-choices" role="radiogroup" aria-label={label}>
                {options.map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={`ct-choice ${value === o.value ? "is-on" : ""}`} onClick={() => { setAt(path, o.value); focusOn(path); }}>
                        <span className="ct-choice-ico"><Icon name={o.icon} size={22} /></span>
                        <strong>{o.label}</strong>
                        <small>{o.help}</small>
                    </button>
                ))}
            </div>
            {hint && <p className="ct-hint">{hint}</p>}
        </div>
    );
}

function Slider({ path, label, min = 0, max = 80, hint, low, high }) {
    const { form, setAt, focusOn } = useEd();
    const value = Number(getAt(form, path)) || 0;
    return (
        <div className="ct-field">
            <div className="ct-field-top"><label htmlFor={`ct-${path}`}>{label}</label><span className="ct-range-value">{value}%</span></div>
            <input id={`ct-${path}`} className="ct-range" type="range" min={min} max={max} step={5} value={value} onFocus={() => focusOn(path)} onMouseDown={() => focusOn(path)} onChange={(e) => setAt(path, Number(e.target.value))} />
            <div className="ct-range-ends"><span>{low}</span><span>{high}</span></div>
            {hint && <p className="ct-hint">{hint}</p>}
        </div>
    );
}

/* A foldable group of fields. Opens by itself when something inside it needs fixing. */
function Block({ title, text, aside, watch, focus, defaultOpen = false, children }) {
    const { errors, focusOn } = useEd();
    const [open, setOpen] = useState(defaultOpen);
    const keys = [].concat(watch || []);
    const problems = Object.keys(errors).filter((k) => keys.some((w) => k === w || k.startsWith(`${w}.`))).length;
    const shown = open || problems > 0;
    const target = focus || keys[0];

    return (
        <div className={`ct-block ${shown ? "is-open" : ""}`}>
            <button type="button" className="ct-block-head" aria-expanded={shown} onClick={() => { if (!shown && target) focusOn(target); setOpen(!shown); }}>
                <span className="ct-block-title">
                    <strong>{title}</strong>
                    {text && <small>{text}</small>}
                </span>
                {problems > 0 && <span className="ct-badge-error">{problems}</span>}
                {aside}
                <span className="ct-chevron"><Icon name="down" size={16} /></span>
            </button>
            {shown && <div className="ct-block-body">{children}</div>}
        </div>
    );
}

function ModuleHead({ no, title, text, aside }) {
    return (
        <header className="ct-card-head">
            <div>
                <span className="ct-card-no">Step {no} of 6</span>
                <h2>{title}</h2>
                <p>{text}</p>
            </div>
            {aside}
        </header>
    );
}

const Limit = ({ n, max }) => <span className={`ct-limit ${n >= max ? "is-full" : ""}`}>{n} of {max}</span>;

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

function Orderable({ items, onMove, onRemove, nameOf, children, empty, noRemove = false }) {
    const { askDelete } = useEd();
    const drag = useDrag(onMove);
    if (!items.length) return <p className="ct-empty">{empty}</p>;

    return (
        <ul className="ct-list">
            {items.map((item, i) => (
                <li key={item.id} className={`ct-item ${drag.over === i ? "is-over" : ""}`} {...drag.rowProps(i)}>
                    <button type="button" className="ct-handle" aria-label={`Drag ${nameOf(item)} to reorder`} title="Drag to reorder" {...drag.handleProps(i)}>
                        <Icon name="grip" size={16} />
                    </button>
                    <span className="ct-item-no">{i + 1}</span>
                    <div className="ct-item-body">{children(item, i)}</div>
                    <div className="ct-item-tools">
                        <button type="button" className="ct-iconbtn" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => onMove(i, i - 1)}><Icon name="up" size={15} /></button>
                        <button type="button" className="ct-iconbtn" aria-label="Move down" title="Move down" disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)}><Icon name="down" size={15} /></button>
                        {!noRemove && (
                            <button type="button" className="ct-iconbtn is-danger" aria-label={`Delete ${nameOf(item)}`} title="Delete" onClick={() => askDelete({ what: nameOf(item), onConfirm: () => onRemove(i) })}><Icon name="trash" size={15} /></button>
                        )}
                    </div>
                </li>
            ))}
        </ul>
    );
}

function AddButton({ onClick, children, disabled }) {
    return (
        <button type="button" className="ct-add" onClick={onClick} disabled={disabled}>
            <Icon name="plus" size={15} /> {children}
        </button>
    );
}

function ListEditor({ path, nameOf, fields, empty, noRemove, addLabel, blank, max }) {
    const { form, edit, focusOn } = useEd();
    const items = getAt(form, path) || [];
    return (
        <>
            <Orderable
                items={items}
                nameOf={nameOf}
                empty={empty}
                noRemove={noRemove}
                onMove={(from, to) => edit((d) => setIn(d, path, moveIn(getAt(d, path), from, to)))}
                onRemove={(i) => edit((d) => getAt(d, path).splice(i, 1))}
            >
                {fields}
            </Orderable>
            <ErrorLine errorKey={path} />
            {addLabel && (
                <AddButton
                    disabled={max ? items.length >= max : false}
                    onClick={() => { const item = { id: uid(), ...blank() }; edit((d) => getAt(d, path).push(item)); focusOn(`${path}.${item.id}`); }}
                >
                    {addLabel}
                </AddButton>
            )}
        </>
    );
}

/* ------------------------------ media ------------------------------ */

function MediaField({ label, hint, mediaId, onChange, accept = "any", path }) {
    const { media, pickMedia, focusOn, errors } = useEd();
    const asset = media.find((m) => m.id === mediaId);
    const needsAlt = asset && asset.type === "image" && !asset.alt;
    const big = asset && asset.type === "video" && parseFloat(asset.size) > 15;
    const kind = accept === "video" ? "video" : "picture";
    const error = path ? errors[path] : null;

    const choose = () => {
        if (path) focusOn(path);
        pickMedia({ accept, selected: mediaId, onPick: (id) => { onChange(id); if (path) focusOn(path); } });
    };

    return (
        <div className={`ct-field ${error ? "has-error" : ""}`}>
            <div className="ct-field-top"><label>{label}</label></div>
            <div className="ct-media">
                <span className="ct-media-thumb">{asset ? (asset.type === "video" ? <Icon name="video" size={26} /> : <img src={thumbOf(asset)} alt="" />) : <Icon name={accept === "video" ? "video" : "image"} size={22} />}</span>
                <div className="ct-media-text">
                    {asset ? (
                        <>
                            <strong>{asset.name}</strong>
                            <small>{asset.type === "video" ? "Video" : "Picture"} · {asset.size}</small>
                            {needsAlt && <small className="ct-media-warn"><Icon name="alert" size={12} /> No description. Add it in the Media Library.</small>}
                            {big && <small className="ct-media-warn"><Icon name="alert" size={12} /> This video is big and may load slowly. Under 15 MB is best.</small>}
                        </>
                    ) : (
                        <>
                            <strong>No {kind} chosen</strong>
                            <small>Pick one from the Media Library</small>
                        </>
                    )}
                </div>
                <div className="ct-media-actions">
                    <button type="button" className="ct-btn-small" onClick={choose}>{asset ? "Change" : `Choose ${kind}`}</button>
                    {asset && <button type="button" className="ct-btn-small is-quiet" onClick={() => { onChange(null); if (path) focusOn(path); }}>Remove</button>}
                </div>
            </div>
            {hint && !error && <p className="ct-hint">{hint}</p>}
            {error && <p className="ct-error" role="alert"><Icon name="alert" size={13} /> {error}</p>}
        </div>
    );
}

function MediaPicker({ state, media, onClose, onUpload }) {
    const [query, setQuery] = useState("");
    const fileRef = useRef(null);
    const wants = state.accept === "video" ? "video" : state.accept === "image" ? "picture" : "file";

    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const q = query.trim().toLowerCase();
    const list = media.filter((m) => (state.accept === "image" ? m.type === "image" : state.accept === "video" ? m.type === "video" : true) && (!q || m.name.toLowerCase().includes(q) || (m.alt || "").toLowerCase().includes(q)));

    return (
        <div className="ct-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="ct-dialog ct-picker" role="dialog" aria-modal="true" aria-labelledby="ct-picker-title">
                <header className="ct-dialog-head">
                    <div>
                        <h2 id="ct-picker-title">Choose a {wants}</h2>
                        <p>Click one to use it. You can also upload a new {wants}.</p>
                    </div>
                    <button type="button" className="ct-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
                </header>
                <div className="ct-picker-tools">
                    <label className="ct-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name" aria-label="Search media" />
                    </label>
                    <button type="button" className="ct-btn-small" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> Upload</button>
                    <input ref={fileRef} type="file" hidden accept={state.accept === "video" ? "video/*" : state.accept === "image" ? "image/*" : "image/*,video/*"} onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
                </div>
                <div className="ct-media-grid">
                    {list.length === 0 && <p className="ct-empty">Nothing found. Try another word or upload a {wants}.</p>}
                    {list.map((m) => (
                        <button key={m.id} type="button" className={`ct-media-card ${state.selected === m.id ? "is-selected" : ""}`} onClick={() => { state.onPick(m.id); onClose(); }}>
                            {m.type === "video" ? <span className="ct-media-card-video"><Icon name="video" size={30} /></span> : <img src={thumbOf(m)} alt="" />}
                            <span className="ct-media-card-text"><strong>{m.name}</strong><small>{m.type === "video" ? "Video" : "Picture"} · {m.size}</small></span>
                            {state.selected === m.id && <span className="ct-media-check"><Icon name="check" size={14} /></span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/* ------------------------------ history ------------------------------ */

const ACTION_PILL = { CREATE: "warn", UPDATE: "info", PUBLISH: "dark", UNPUBLISH: "off", DELETE: "danger", RESTORE: "ok" };
const ACTION_LABEL = { CREATE: "Created", UPDATE: "Updated", PUBLISH: "Published", UNPUBLISH: "Unpublished", DELETE: "Deleted", RESTORE: "Restored" };

function HistoryPanel({ history }) {
    const [open, setOpen] = useState(null);
    return (
        <section className="ct-card">
            <header className="ct-card-head">
                <div>
                    <span className="ct-card-no">History</span>
                    <h2>Who changed what</h2>
                    <p>Every change is recorded here. Entries cannot be edited. Click a row to see what changed.</p>
                </div>
            </header>
            {history.length === 0 ? (
                <p className="ct-empty">No history yet.</p>
            ) : (
                <ul className="ct-history">
                    {history.map((h) => {
                        const isOpen = open === h.id;
                        return (
                            <li key={h.id}>
                                <button type="button" className="ct-hist-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.id)} disabled={!h.changes?.length}>
                                    <span className="ct-avatar">{initialsOf(h.user)}</span>
                                    <span className="ct-hist-text"><strong>{h.user}</strong><small>{ACTION_LABEL[h.action] || h.action} <b>{h.label}</b></small></span>
                                    <span className={`ct-pill is-${ACTION_PILL[h.action] || "info"}`}>{ACTION_LABEL[h.action] || h.action}</span>
                                    <span className="ct-hist-time" title={formatDate(h.at)}>{timeAgo(h.at)}</span>
                                </button>
                                {isOpen && h.changes?.length > 0 && (
                                    <div className="ct-diff">
                                        {h.changes.map((c, i) => <div key={i}><span>{c.field}</span><del>{c.from}</del><ins>{c.to}</ins></div>)}
                                    </div>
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
   EDITORS  (each tab = one step, fields are grouped in foldable blocks)
==================================================================== */

function HeroEditor() {
    const { form, setAt } = useEd();
    const h = form.hero;

    return (
        <section className="ct-card">
            <ModuleHead no={1} title="Top banner" text="The big picture or video at the very top of the page, with a heading on top of it." />
            <Tip>Click any box. The real page on the right scrolls to that spot and lights it up.</Tip>

            <div className="ct-master">
                <Switch path="hero.enabled" label="Show the top banner" hint="Turn this off if you do not want a banner at the top." />
            </div>

            {h.enabled ? (
                <>
                    <Block title="Words on the banner" text="A small line, the big heading and one short sentence." defaultOpen watch={["hero.eyebrow", "hero.heading", "hero.text"]} focus="hero.heading">
                        <Bound path="hero.eyebrow" label="Small line above the heading (optional)" max={40} placeholder="Contact us" />
                        <Bound path="hero.heading" label="Big heading" max={100} placeholder="Talk to the Perlis Airspace Sandbox team" />
                        <Bound path="hero.text" label="Short sentence under the heading (optional)" max={240} rows={3} />
                    </Block>

                    <Block title="Background picture or video" text="Choose what appears behind the words." defaultOpen watch={["hero.imageId", "hero.videoId", "hero.posterId", "hero.alt", "hero.overlay"]} focus="hero.bgType">
                        <ChoiceCards
                            path="hero.bgType"
                            label="What should be behind the words?"
                            options={[
                                { value: "image", label: "Picture", help: "One photo. Loads fast.", icon: "image" },
                                { value: "video", label: "Video", help: "Short silent loop.", icon: "video" },
                                { value: "color", label: "Plain colour", help: "No file needed.", icon: "square" },
                            ]}
                        />
                        {h.bgType === "image" && (
                            <>
                                <MediaField path="hero.imageId" label="Background picture" accept="image" mediaId={h.imageId} onChange={(id) => setAt("hero.imageId", id)} hint="Tip: a wide landscape photo (at least 1600 pixels wide) looks best." />
                                <Bound path="hero.alt" label="Describe the picture (for blind visitors)" max={120} placeholder="A drone flying over the sandbox site" />
                            </>
                        )}
                        {h.bgType === "video" && (
                            <>
                                <MediaField path="hero.videoId" label="Background video" accept="video" mediaId={h.videoId} onChange={(id) => setAt("hero.videoId", id)} hint="It plays silently and repeats. Short videos (under 20 seconds) work best." />
                                <MediaField path="hero.posterId" label="Cover picture (optional)" accept="image" mediaId={h.posterId} onChange={(id) => setAt("hero.posterId", id)} hint="Shown while the video loads and on phones that do not play it." />
                            </>
                        )}
                        {h.bgType !== "color" && (
                            <Slider path="hero.overlay" label="How dark should the shade be?" low="Brighter picture" high="Easier to read" hint="A darker shade makes the white words easier to read." />
                        )}
                    </Block>

                    <Block title="Buttons on the banner" text="Up to two buttons under the words." aside={<Limit n={h.buttons.length} max={LIMITS.heroButtons} />} watch="hero.buttons" focus="hero.buttons">
                        <ListEditor
                            path="hero.buttons"
                            nameOf={(b) => b.label || "button"}
                            empty="No buttons. The banner shows only words."
                            addLabel="Add a button"
                            max={LIMITS.heroButtons}
                            blank={() => ({ label: "", href: "#enquiry", style: "ghost" })}
                            fields={(b) => (
                                <div className="ct-grid-3">
                                    <Bound path={`hero.buttons.${b.id}.label`} label="Text" max={30} />
                                    <Bound path={`hero.buttons.${b.id}.href`} label="Where it goes" placeholder="#enquiry" hint="#enquiry, #visit, or a page like /opportunities" />
                                    <BoundSelect path={`hero.buttons.${b.id}.style`} label="Look" options={BUTTON_STYLES} />
                                </div>
                            )}
                        />
                    </Block>
                </>
            ) : (
                <p className="ct-empty">The top banner is hidden. Turn it on above to edit it.</p>
            )}
        </section>
    );
}

function PageEditor() {
    const { form } = useEd();
    const sectionOptions = form.sections.map((s) => ({ value: s.id, label: s.label || s.id }));

    return (
        <section className="ct-card">
            <ModuleHead no={2} title="Menu and extras" text="The page name, the menu at the top, the moving strip, the floating button and the banner at the bottom." />
            <Tip>Open a group below to edit it. Click a box and the real page shows you where it is.</Tip>

            <Block title="Page name" text="Shown in the browser tab and on Google." defaultOpen watch="page">
                <Bound path="page.title" label="Page title" max={80} />
                <Bound path="page.description" label="Short description" max={200} rows={2} />
            </Block>

            <Block title="Menu" text="Rename, reorder or hide the menu items." watch="sections">
                <ListEditor
                    path="sections"
                    noRemove
                    nameOf={(s) => s.label || s.id}
                    fields={(s) => (
                        <div className="ct-row-fields">
                            <Bound path={`sections.${s.id}.label`} label="Menu label" max={30} />
                            <div className="ct-field is-narrow">
                                <div className="ct-field-top"><label>Part of the page</label></div>
                                <span className="ct-tag-id">{SECTION_NAME[s.id]}</span>
                            </div>
                            <Switch path={`sections.${s.id}.visible`} label="Show" />
                        </div>
                    )}
                />
                <p className="ct-hint">Hidden parts disappear from the page and the menu. The page keeps its own layout order.</p>
            </Block>

            <Block title="Moving strip" text="Short messages that scroll under the menu." aside={<Limit n={form.ticker.length} max={LIMITS.ticker} />} watch="ticker">
                <ListEditor
                    path="ticker"
                    nameOf={(t) => t.text || "ticker line"}
                    empty="No lines. The strip is hidden."
                    addLabel="Add a line"
                    max={LIMITS.ticker}
                    blank={() => ({ text: "" })}
                    fields={(t) => <Bound path={`ticker.${t.id}.text`} label="Text" max={80} />}
                />
            </Block>

            <Block title="Floating button" text="Follows the visitor while they scroll." watch="fab">
                <Switch path="fab.enabled" label="Show the floating button" />
                {form.fab.enabled && (
                    <div className="ct-grid-2">
                        <Bound path="fab.label" label="Button text" max={30} />
                        <BoundSelect path="fab.go" label="Jumps to" options={sectionOptions} />
                    </div>
                )}
            </Block>

            <Block title="Bottom banner" text="The call-to-action at the very end." watch="closing">
                <Switch path="closing.enabled" label="Show the bottom banner" />
                {form.closing.enabled && (
                    <>
                        <Bound path="closing.heading" label="Heading" max={100} />
                        <Bound path="closing.text" label="Text" max={220} rows={2} />
                        <p className="ct-sub">Buttons <Limit n={form.closing.buttons.length} max={LIMITS.buttons} /></p>
                        <ListEditor
                            path="closing.buttons"
                            nameOf={(b) => b.label || "button"}
                            empty="No buttons."
                            addLabel="Add a button"
                            max={LIMITS.buttons}
                            blank={() => ({ label: "", href: "", style: "ghost" })}
                            fields={(b) => (
                                <div className="ct-grid-3">
                                    <Bound path={`closing.buttons.${b.id}.label`} label="Text" max={30} />
                                    <Bound path={`closing.buttons.${b.id}.href`} label="Link" placeholder="/opportunities" />
                                    <BoundSelect path={`closing.buttons.${b.id}.style`} label="Look" options={BUTTON_STYLES} />
                                </div>
                            )}
                        />
                    </>
                )}
            </Block>
        </section>
    );
}

function ReachEditor() {
    const { form } = useEd();
    const r = form.reach;
    const areas = [...new Set(form.people.items.map((p) => p.area).filter(Boolean))];
    const officeOptions = form.visit.offices.map((o) => ({ value: o.id, label: o.name || o.id }));
    const topicOptions = form.enquiry.topics.map((t) => ({ value: t.label, label: t.label || "(unnamed topic)" }));
    const statusOptions = [{ value: "", label: "Do not show it" }, ...form.visit.offices.filter((o) => o.hours).map((o) => ({ value: o.id, label: o.name }))];

    return (
        <section className="ct-card">
            <ModuleHead no={3} title="Reach us" text="The first thing visitors see: how to call or write, and shortcuts to the right person." />

            <Block title="Heading" defaultOpen watch={["reach.heading", "reach.lede"]} focus="reach.heading">
                <Bound path="reach.heading" label="Heading" max={120} />
                <Bound path="reach.lede" label="Intro text (optional)" max={240} rows={2} />
            </Block>

            <Block title="Open or closed card" text="Shows “Open now” or “Closed now” from the office hours." watch={["reach.statusOffice", "reach.statusLabel"]} focus="reach.statusOffice">
                <div className="ct-grid-2">
                    <BoundSelect path="reach.statusOffice" label="Which office?" options={statusOptions} hint="Only offices with opening hours can be used." />
                    {r.statusOffice && <Bound path="reach.statusLabel" label="Card name" max={40} />}
                </div>
            </Block>

            <Block title="Call or email us" text="Each one becomes a card with a button." aside={<Limit n={r.channels.length} max={LIMITS.channels} />} watch={["reach.channels", "reach.channelsTitle"]} focus="reach.channels">
                <Bound path="reach.channelsTitle" label="Title above the cards" max={60} />
                <ListEditor
                    path="reach.channels"
                    nameOf={(c) => c.label || "channel"}
                    empty="Nothing here yet."
                    addLabel="Add a way to reach you"
                    max={LIMITS.channels}
                    blank={() => ({ label: "", type: "email", value: "", note: "" })}
                    fields={(c) => (
                        <div className="ct-stack">
                            <div className="ct-grid-2">
                                <Bound path={`reach.channels.${c.id}.label`} label="Name" max={50} placeholder="General enquiries" />
                                <BoundSelect path={`reach.channels.${c.id}.type`} label="Kind" options={CHANNEL_TYPES} />
                            </div>
                            <div className="ct-grid-2">
                                <Bound path={`reach.channels.${c.id}.value`} label={c.type === "email" ? "Email address" : "Phone number"} type={c.type === "email" ? "email" : "tel"} placeholder={c.type === "email" ? "info@example.my" : "+60 4-979 0000"} />
                                <Bound path={`reach.channels.${c.id}.note`} label="Short note" max={80} placeholder="Replies within 2 working days" />
                            </div>
                        </div>
                    )}
                />
            </Block>

            <Block title="“Not sure who to ask?” shortcuts" text="Each one sends the visitor to the right place." aside={<Limit n={r.routes.length} max={LIMITS.routes} />} watch={["reach.routes", "reach.routesTitle"]} focus="reach.routes">
                <Bound path="reach.routesTitle" label="Title" max={60} />
                <ListEditor
                    path="reach.routes"
                    nameOf={(x) => x.title || "shortcut"}
                    empty="No shortcuts. The list is hidden."
                    addLabel="Add a shortcut"
                    max={LIMITS.routes}
                    blank={() => ({ title: "", text: "", go: "enquiry", area: "", topic: "", office: "", href: "" })}
                    fields={(x) => (
                        <div className="ct-stack">
                            <div className="ct-grid-2">
                                <Bound path={`reach.routes.${x.id}.title`} label="Title" max={60} placeholder="Request a test slot" />
                                <Bound path={`reach.routes.${x.id}.text`} label="Hint (optional)" max={100} />
                            </div>
                            <div className="ct-grid-2">
                                <BoundSelect path={`reach.routes.${x.id}.go`} label="What happens on click?" options={ROUTE_GO} />
                                {x.go === "people" && <Bound path={`reach.routes.${x.id}.area`} label="Area" list="ct-areas" max={40} hint="Use an area from the People step." />}
                                {x.go === "enquiry" && <BoundSelect path={`reach.routes.${x.id}.topic`} label="Topic" options={[{ value: "", label: "Choose a topic" }, ...topicOptions]} />}
                                {x.go === "visit" && <BoundSelect path={`reach.routes.${x.id}.office`} label="Office" options={[{ value: "", label: "Choose an office" }, ...officeOptions]} />}
                                {x.go === "link" && <Bound path={`reach.routes.${x.id}.href`} label="Link" placeholder="/opportunities" />}
                            </div>
                        </div>
                    )}
                />
                <datalist id="ct-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
            </Block>

            <Block title="Social links" text="Remove all of them to hide “Follow us”." aside={<Limit n={r.social.length} max={LIMITS.social} />} watch="reach.social" focus="reach.social">
                <ListEditor
                    path="reach.social"
                    nameOf={(s) => s.name || "social link"}
                    empty="No social links."
                    addLabel="Add a social link"
                    max={LIMITS.social}
                    blank={() => ({ name: "", url: "" })}
                    fields={(s) => (
                        <div className="ct-grid-2">
                            <Bound path={`reach.social.${s.id}.name`} label="Name" max={30} placeholder="LinkedIn" />
                            <Bound path={`reach.social.${s.id}.url`} label="Link" placeholder="https://" />
                        </div>
                    )}
                />
            </Block>
        </section>
    );
}

function PeopleEditor() {
    const { form, edit, focusOn } = useEd();
    const list = form.people.items;
    const areas = [...new Set(list.map((p) => p.area).filter(Boolean))];
    const upd = (id, patch) => edit((d) => Object.assign(d.people.items.find((p) => p.id === id), patch));

    return (
        <section className="ct-card">
            <ModuleHead no={4} title="People" text="Who visitors can contact. Each area becomes a filter button on the page." aside={<Limit n={list.length} max={LIMITS.people} />} />

            <Block title="Section text" defaultOpen watch={["people.heading", "people.lede", "people.searchPlaceholder"]} focus="people.heading">
                <Bound path="people.heading" label="Heading" max={120} />
                <div className="ct-grid-2">
                    <Bound path="people.lede" label="Intro text (optional)" max={240} rows={2} />
                    <Bound path="people.searchPlaceholder" label="Search box hint" max={60} />
                </div>
            </Block>

            <Block title="Contact persons" text={`${areas.length} area${areas.length === 1 ? "" : "s"} in use`} defaultOpen watch="people.items" focus="people.items">
                <ListEditor
                    path="people.items"
                    nameOf={(p) => p.name || "contact person"}
                    empty="No one yet. Add the first person below."
                    fields={(p) => (
                        <div className="ct-stack">
                            <div className="ct-grid-2">
                                <Bound path={`people.items.${p.id}.name`} label="Full name" max={150} />
                                <Bound path={`people.items.${p.id}.role`} label="Job title" max={150} placeholder="Testing and Operations Lead" />
                            </div>
                            <div className="ct-grid-2">
                                <Bound path={`people.items.${p.id}.area`} label="Area" list="ct-people-areas" max={40} hint="Type a new word to make a new filter button." />
                                <Bound path={`people.items.${p.id}.focus`} label="Can help with" max={160} placeholder="Test requests, scheduling and site access" />
                            </div>
                            <div className="ct-grid-2">
                                <Bound path={`people.items.${p.id}.email`} label="Email" type="email" placeholder="name@example.my" />
                                <Bound path={`people.items.${p.id}.phone`} label="Phone" type="tel" placeholder="+60 4-979 0000" />
                            </div>
                            <MediaField path={`people.items.${p.id}.mediaId`} label="Photo" accept="image" mediaId={p.mediaId} onChange={(id) => upd(p.id, { mediaId: id })} hint="Optional. Without a photo the card shows initials." />
                        </div>
                    )}
                />
                <datalist id="ct-people-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
                <AddButton
                    disabled={list.length >= LIMITS.people}
                    onClick={() => { const item = { id: uid(), name: "", role: "", area: areas[0] || "", focus: "", email: "", phone: "", mediaId: null }; edit((d) => { d.people.items.push(item); }); focusOn(`people.items.${item.id}`); }}
                >
                    Add a person
                </AddButton>
            </Block>
        </section>
    );
}

function EnquiryEditor() {
    const { form } = useEd();
    const q = form.enquiry;

    return (
        <section className="ct-card">
            <ModuleHead no={5} title="Enquiry form" text="The form visitors fill in, where each topic is sent, and what they read afterwards." />

            <Block title="Heading" defaultOpen watch={["enquiry.heading", "enquiry.lede"]} focus="enquiry.heading">
                <Bound path="enquiry.heading" label="Heading" max={120} />
                <Bound path="enquiry.lede" label="Intro text (optional)" max={240} rows={2} />
            </Block>

            <Block title="Topics" text="Visitors pick one. Each topic has its own email." aside={<Limit n={q.topics.length} max={LIMITS.topics} />} watch={["enquiry.topics", "enquiry.topicsTitle"]} focus="enquiry.topics">
                <Bound path="enquiry.topicsTitle" label="Question above the topics" max={60} />
                <ListEditor
                    path="enquiry.topics"
                    nameOf={(t) => t.label || "topic"}
                    empty="No topics yet."
                    addLabel="Add a topic"
                    max={LIMITS.topics}
                    blank={() => ({ label: "", email: q.fallbackEmail })}
                    fields={(t) => (
                        <div className="ct-grid-2">
                            <Bound path={`enquiry.topics.${t.id}.label`} label="Topic" max={40} placeholder="Testing and trials" />
                            <Bound path={`enquiry.topics.${t.id}.email`} label="Send to this email" type="email" placeholder="testing@example.my" />
                        </div>
                    )}
                />
            </Block>

            <Block title="Where messages go" text="Visitors do not see this." watch={["enquiry.notifyEmail", "enquiry.fallbackEmail", "enquiry.messageMax"]} focus="enquiry.notifyEmail">
                <div className="ct-grid-2">
                    <Bound path="enquiry.notifyEmail" label="Notification email" type="email" hint="Every new enquiry is also emailed here." />
                    <Bound path="enquiry.fallbackEmail" label="Backup email" type="email" hint="Used when a topic has no email." />
                </div>
                <Bound path="enquiry.messageMax" label="Longest message (characters)" type="number" className="is-narrow-field" hint="Shown as a counter under the message box." />
            </Block>

            <Block title="Words on the form" watch={["enquiry.consent", "enquiry.button"]} focus="enquiry.consent">
                <Bound path="enquiry.consent" label="Consent checkbox text" max={200} rows={2} />
                <Bound path="enquiry.button" label="Send button text" max={30} />
            </Block>

            <Block title="After sending" text="What visitors read when it works or fails." watch={["enquiry.successTitle", "enquiry.successText", "enquiry.successAgain", "enquiry.fail"]} focus="enquiry.successTitle">
                <div className="ct-grid-2">
                    <Bound path="enquiry.successTitle" label="Success title" max={60} />
                    <Bound path="enquiry.successAgain" label="“Send another” button" max={40} />
                </div>
                <Bound path="enquiry.successText" label="Success text" max={200} rows={2} />
                <Bound path="enquiry.fail" label="Error text" max={200} rows={2} />
            </Block>

            <Block title="What happens next" text="The dark box beside the form." aside={<Limit n={q.next.steps.length} max={LIMITS.steps} />} watch="enquiry.next" focus="enquiry.next">
                <Bound path="enquiry.next.title" label="Box title" max={60} />
                <ListEditor
                    path="enquiry.next.steps"
                    nameOf={(s) => s.title || "step"}
                    empty="No steps."
                    addLabel="Add a step"
                    max={LIMITS.steps}
                    blank={() => ({ title: "", text: "" })}
                    fields={(s) => (
                        <div className="ct-grid-2">
                            <Bound path={`enquiry.next.steps.${s.id}.title`} label="Step title" max={50} />
                            <Bound path={`enquiry.next.steps.${s.id}.text`} label="Description" max={120} />
                        </div>
                    )}
                />
                <Bound path="enquiry.next.note" label="Note under the steps (optional)" max={200} rows={2} />
            </Block>
        </section>
    );
}

function HoursGrid({ office }) {
    const { setAt, errors, focusOn } = useEd();
    const base = `visit.offices.${office.id}.hours`;

    return (
        <div className="ct-hours-grid">
            {office.hours.map((h, i) => {
                const closed = h.open === null && h.close === null;
                const key = `${base}.${i}`;
                return (
                    <div key={h.day} className={`ct-hours-row ${errors[key] ? "has-error" : ""}`}>
                        <strong>{h.day}</strong>
                        <label className="ct-switch-row">
                            <Toggle checked={!closed} label={`${h.day} open`} onFocus={() => focusOn(key)} onChange={(on) => { setAt(`${key}.open`, on ? "08:00" : null); setAt(`${key}.close`, on ? "17:00" : null); focusOn(key); }} />
                            <span>{closed ? "Closed" : "Open"}</span>
                        </label>
                        {!closed && (
                            <>
                                <input type="time" className="ct-input" aria-label={`${h.day} opens`} value={h.open || ""} onFocus={() => focusOn(key)} onClick={() => focusOn(key)} onChange={(e) => setAt(`${key}.open`, e.target.value)} />
                                <span className="ct-to">to</span>
                                <input type="time" className="ct-input" aria-label={`${h.day} closes`} value={h.close || ""} onFocus={() => focusOn(key)} onClick={() => focusOn(key)} onChange={(e) => setAt(`${key}.close`, e.target.value)} />
                            </>
                        )}
                        {errors[key] && <p className="ct-error" role="alert"><Icon name="alert" size={13} /> {errors[key]}</p>}
                    </div>
                );
            })}
        </div>
    );
}

function VisitEditor() {
    const { form, setAt, focusOn } = useEd();
    const v = form.visit;

    return (
        <section className="ct-card">
            <ModuleHead no={6} title="Visit us" text="Office addresses, opening hours and the map." />

            <Block title="Section text" defaultOpen watch={["visit.heading", "visit.lede", "visit.timeZone"]} focus="visit.heading">
                <Bound path="visit.heading" label="Heading" max={120} />
                <Bound path="visit.lede" label="Intro text (optional)" max={280} rows={2} />
                <Bound path="visit.timeZone" label="Time zone" placeholder="Asia/Kuala_Lumpur" hint="“Open now” uses this time zone, whatever the visitor’s device says." />
            </Block>

            <Block title="Offices" text="With more than one office, visitors switch with tabs." aside={<Limit n={v.offices.length} max={LIMITS.offices} />} defaultOpen watch="visit.offices" focus="visit.offices">
                <ListEditor
                    path="visit.offices"
                    nameOf={(o) => o.name || "office"}
                    empty="No offices yet."
                    addLabel="Add an office"
                    max={LIMITS.offices}
                    blank={() => ({ name: "", tag: "", lines: [""], mapQuery: "", hours: defaultHours(), hoursNote: "" })}
                    fields={(o) => {
                        const k = `visit.offices.${o.id}`;
                        return (
                            <div className="ct-stack">
                                <div className="ct-grid-2">
                                    <Bound path={`${k}.name`} label="Office name" max={60} placeholder="Programme Office" />
                                    <Bound path={`${k}.tag`} label="Small label (optional)" max={30} placeholder="Main office" />
                                </div>
                                <Field label="Address" errorKey={`${k}.lines`} rows={4} value={o.lines.join("\n")} onChange={(t) => setAt(`${k}.lines`, t.split("\n"))} hint="One line per row." />
                                <Bound path={`${k}.mapQuery`} label="Map search words" max={160} placeholder="Universiti Malaysia Perlis Pauh Putra Arau" hint="What Google Maps looks for. Used for the map and directions." />
                                <label className="ct-switch-row">
                                    <Toggle checked={!o.hours} label="By appointment only" onFocus={() => focusOn(`${k}.hours`)} onChange={(on) => { setAt(`${k}.hours`, on ? null : defaultHours()); focusOn(`${k}.hours`); }} />
                                    <span>By appointment only (no opening hours)</span>
                                </label>
                                {o.hours && <HoursGrid office={o} />}
                                <Bound path={`${k}.hoursNote`} label="Note under the hours (optional)" max={200} rows={2} placeholder="Closed on public holidays." />
                            </div>
                        );
                    }}
                />
            </Block>

            <Block title="Getting here" text="Short travel tips under the map." aside={<Limit n={v.getting.items.length} max={LIMITS.getting} />} watch="visit.getting" focus="visit.getting">
                <Bound path="visit.getting.title" label="Title" max={60} />
                <ListEditor
                    path="visit.getting.items"
                    nameOf={(g) => g.title || "tip"}
                    empty="No tips."
                    addLabel="Add a tip"
                    max={LIMITS.getting}
                    blank={() => ({ title: "", text: "" })}
                    fields={(g) => (
                        <div className="ct-grid-2">
                            <Bound path={`visit.getting.items.${g.id}.title`} label="Title" max={40} placeholder="By road" />
                            <Bound path={`visit.getting.items.${g.id}.text`} label="Text" max={140} />
                        </div>
                    )}
                />
            </Block>
        </section>
    );
}

/* ====================================================================
   REAL-SITE PREVIEW  (right side)
   The public Contact page runs inside a frame. Typing sends the draft to it
   (postMessage). Clicking a box scrolls the frame and lights up the spot directly,
   because the frame is on the same site.
==================================================================== */

function SitePreview({ form, media, focusReq, dirty, previewUrl, siteUrl, wide, onWide, pane }) {
    const [device, setDevice] = useState("desktop");
    const [ready, setReady] = useState(false); // the page said "psb-ready"
    const [loaded, setLoaded] = useState(false); // the frame finished loading
    const [slow, setSlow] = useState(false);
    const [reload, setReload] = useState(0);
    const [box, setBox] = useState({ w: 0, h: 0 });
    const boxRef = useRef(null);
    const frameRef = useRef(null);
    const formRef = useRef(form);
    formRef.current = form;
    const ctl = useRef({ timers: [], ro: null });

    const src = `${siteUrl}${siteUrl.includes("?") ? "&" : "?"}${PREVIEW.param}=${PREVIEW.value}`;

    const post = useCallback((msg) => {
        try { frameRef.current?.contentWindow?.postMessage(msg, window.location.origin); } catch { /* the page is not ready */ }
    }, []);

    const stopFocus = useCallback(() => {
        ctl.current.timers.forEach(clearTimeout);
        ctl.current.timers = [];
        if (ctl.current.ro) { ctl.current.ro.disconnect(); ctl.current.ro = null; }
    }, []);

    /* scroll the real page to the spot and light it up */
    const runFocus = useCallback((spec) => {
        stopFocus();
        const frame = frameRef.current;
        let win;
        let doc;
        try {
            win = frame?.contentWindow;
            doc = frame?.contentDocument;
            if (!win || !doc || !doc.body) return;
        } catch {
            /* the frame is on another origin: ask the page to do it itself */
            post({ type: "psb-focus", ...spec });
            return;
        }

        const later = (fn, ms) => { ctl.current.timers.push(setTimeout(fn, ms)); };
        prepareFrame(doc, win, spec);

        let tries = 0;
        const attempt = () => {
            openDetailsInFrame(doc, spec.open);
            const el = findInFrame(doc, spec);
            if (!el) {
                if (++tries < 20) later(attempt, 75); // wait for the page to draw it (about 1.5 s)
                else doc.getElementById(BOX_ID)?.classList.remove("is-on");
                return;
            }
            scrollFrameTo(win, el);
            placeFrameBox(doc, win, el, spec.label);

            /* keep the frame on the element while the layout settles or the draft re-renders */
            const refresh = () => { if (doc.contains(el)) placeFrameBox(doc, win, el, spec.label); };
            later(refresh, 350);
            later(refresh, 800);
            if (win.ResizeObserver) {
                const ro = new win.ResizeObserver(refresh);
                ro.observe(doc.body);
                ro.observe(el);
                ctl.current.ro = ro;
            }
        };
        later(attempt, 60);
    }, [post, stopFocus]);

    /* measure the space we have, so the real page can be shrunk to fit */
    useEffect(() => {
        const el = boxRef.current;
        if (!el || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    /* the page tells us when it is ready */
    useEffect(() => {
        const onMsg = (e) => { if (e.source === frameRef.current?.contentWindow && e.data?.type === "psb-ready") setReady(true); };
        window.addEventListener("message", onMsg);
        return () => window.removeEventListener("message", onMsg);
    }, []);

    useEffect(() => {
        setReady(false);
        setLoaded(false);
        setSlow(false);
        stopFocus();
        const t = setTimeout(() => setSlow(true), 7000);
        return () => clearTimeout(t);
    }, [reload, src, stopFocus]);

    useEffect(() => stopFocus, [stopFocus]);

    /* send everything you type */
    useEffect(() => {
        if (!ready) return undefined;
        const t = setTimeout(() => post({ type: "psb-draft", content: form, media }), 120);
        return () => clearTimeout(t);
    }, [form, media, ready, post]);

    /* scroll to and light up what you clicked (also when you switch from Edit to Preview on small screens) */
    useEffect(() => {
        if (!(ready || loaded) || !focusReq) return undefined;
        if (pane === "edit" && window.matchMedia("(max-width: 1180px)").matches) return undefined; // the preview is hidden
        const t = setTimeout(() => runFocus(focusFor(focusReq.path, formRef.current)), 220);
        return () => clearTimeout(t);
    }, [focusReq, ready, loaded, pane, runFocus]);

    const designW = device === "mobile" ? 390 : 1120;
    const scale = box.w ? Math.min(1, box.w / designW) : 0.45;
    const frameH = box.h ? box.h / scale : 800;

    return (
        <aside className="ct-previewcol" aria-label="Preview of the real Contact page">
            <div className="ct-pvhead">
                <div>
                    <strong>The real Contact page</strong>
                    <small>{dirty ? "Showing your unsaved changes" : "Matches your saved draft"}</small>
                </div>
                <div className="ct-pvtools">
                    <div className="ct-seg" role="group" aria-label="Screen size">
                        <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}><Icon name="desktop" size={15} /> Computer</button>
                        <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}><Icon name="mobile" size={15} /> Phone</button>
                    </div>
                    <button type="button" className="ct-iconbtn" aria-label="Bigger preview" title={wide ? "Smaller preview" : "Bigger preview"} onClick={onWide}><Icon name="expand" size={15} /></button>
                    <button type="button" className="ct-iconbtn" aria-label="Reload preview" title="Reload preview" onClick={() => setReload((n) => n + 1)}><Icon name="refresh" size={15} /></button>
                    <a className="ct-iconbtn" href={previewUrl || siteUrl} target="_blank" rel="noreferrer" aria-label="Open the page in a new tab" title="Open the page in a new tab"><Icon name="external" size={15} /></a>
                </div>
            </div>

            <p className="ct-looking"><Icon name="target" size={15} /> {focusReq ? <>Showing: <b>{describe(focusReq.path)}</b></> : "Click any box on the left to see where it is on the page."}</p>

            <div className="ct-site" ref={boxRef}>
                <div className="ct-site-clip" style={{ width: designW * scale, height: box.h || "100%" }}>
                    <iframe
                        key={reload}
                        ref={frameRef}
                        className="ct-site-frame"
                        title="Contact page preview"
                        src={src}
                        onLoad={() => setLoaded(true)}
                        style={{ width: designW, height: frameH, transform: `scale(${scale})` }}
                    />
                </div>
                {!ready && !loaded && !slow && <div className="ct-site-load"><span className="ct-spinner" aria-hidden="true" />Opening the real Contact page…</div>}
                {!ready && !loaded && slow && (
                    <div className="ct-site-help" role="alert">
                        <strong>The Contact page did not answer.</strong>
                        <span>Check that the page exists at <code>{siteUrl}</code> and that Contact.jsx calls <code>connectPreview</code>. Then press Reload.</span>
                    </div>
                )}
            </div>
        </aside>
    );
}

/* ====================================================================
   ENQUIRY INBOX
==================================================================== */

function StatusPill({ status }) {
    const s = STATUS[status] || { label: status, tone: "info" };
    return <span className={`ct-pill is-${s.tone}`}>{s.label}</span>;
}

function downloadCsv(rows, admins) {
    const nameOf = (id) => admins.find((a) => a.id === id)?.name || "";
    const head = ["Reference", "Received", "Topic", "Status", "Name", "Email", "Phone", "Organisation", "Subject", "Message", "Assigned to", "Handled"];
    const lines = rows.map((e) => [e.reference, new Date(e.createdAt).toISOString(), e.topic, STATUS[e.status]?.label || e.status, e.senderName, e.senderEmail, e.phone, e.organisation, e.subject, e.message, nameOf(e.assignedTo), e.handledAt ? new Date(e.handledAt).toISOString() : ""]);
    const csv = [head, ...lines].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `psb-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

function EnquiryDrawer({ item, index, total, admins, onClose, onPrev, onNext, onPatch, onDelete }) {
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
            if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
            if (e.key === "ArrowLeft") onPrev();
            if (e.key === "ArrowRight") onNext();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, onPrev, onNext]);

    const reply = `mailto:${item.senderEmail}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`;

    return (
        <div className="ct-drawer-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="ct-drawer" role="dialog" aria-modal="true" aria-labelledby="ct-enq-title">
                <header className="ct-drawer-head">
                    <div className="ct-drawer-nav">
                        <button type="button" className="ct-iconbtn" aria-label="Previous enquiry" onClick={onPrev} disabled={index <= 0}><Icon name="left" size={16} /></button>
                        <span>{index + 1} of {total}</span>
                        <button type="button" className="ct-iconbtn" aria-label="Next enquiry" onClick={onNext} disabled={index >= total - 1}><Icon name="right" size={16} /></button>
                    </div>
                    <button type="button" className="ct-iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
                </header>

                <div className="ct-drawer-body">
                    <div className="ct-drawer-title"><StatusPill status={item.status} /><span className="ct-ref">{item.reference}</span></div>
                    <h2 id="ct-enq-title">{item.subject}</h2>

                    <dl className="ct-meta">
                        <div><dt>From</dt><dd>{item.senderName}</dd></div>
                        <div><dt>Email</dt><dd><a href={`mailto:${item.senderEmail}`}>{item.senderEmail}</a></dd></div>
                        <div><dt>Phone</dt><dd>{item.phone ? <a href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}>{item.phone}</a> : "Not given"}</dd></div>
                        <div><dt>Organisation</dt><dd>{item.organisation || "Not given"}</dd></div>
                        <div><dt>Topic</dt><dd>{item.topic}</dd></div>
                        <div><dt>Received</dt><dd>{formatDate(item.createdAt)}</dd></div>
                    </dl>

                    <div className="ct-message"><h3>Message</h3><p>{item.message}</p></div>

                    <div className="ct-controls">
                        <div className="ct-field">
                            <div className="ct-field-top"><label htmlFor="ct-st">Status</label></div>
                            <select id="ct-st" className="ct-input" value={item.status} onChange={(e) => onPatch(item.id, { status: e.target.value })}>
                                {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                            </select>
                        </div>
                        <div className="ct-field">
                            <div className="ct-field-top"><label htmlFor="ct-as">Who is handling it?</label></div>
                            <select id="ct-as" className="ct-input" value={item.assignedTo ?? ""} onChange={(e) => onPatch(item.id, { assignedTo: e.target.value ? Number(e.target.value) : null })}>
                                <option value="">Nobody yet</option>
                                {admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </select>
                        </div>
                    </div>
                </div>

                <footer className="ct-drawer-foot">
                    <button type="button" className="ct-btn-danger is-quiet" onClick={() => onDelete([item])}><Icon name="trash" size={15} /> Delete</button>
                    <div>
                        {item.status === "new" && <button type="button" className="ct-btn-outline" onClick={() => onPatch(item.id, { status: "in_progress" })}>Start handling</button>}
                        <a className="ct-btn-dark" href={reply}><span className="ct-btn-icon"><Icon name="send" size={15} /></span> Reply by email</a>
                        {item.status !== "replied" && item.status !== "closed" && <button type="button" className="ct-btn-yellow" onClick={() => onPatch(item.id, { status: "replied" })}><Icon name="check" size={15} /> Mark as replied</button>}
                    </div>
                </footer>
            </aside>
        </div>
    );
}

function InboxPanel({ enquiries, admins, topicNames, onPatch, onBulk, onDelete }) {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("all");
    const [topic, setTopic] = useState("all");
    const [assigned, setAssigned] = useState("all");
    const [sort, setSort] = useState("newest");
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState(() => new Set());
    const [openId, setOpenId] = useState(null);

    const nameOf = (id) => admins.find((a) => a.id === id)?.name;
    const counts = useMemo(() => Object.fromEntries(Object.keys(STATUS).map((k) => [k, enquiries.filter((e) => e.status === k).length])), [enquiries]);
    const topics = useMemo(() => [...new Set([...topicNames, ...enquiries.map((e) => e.topic)].filter(Boolean))], [topicNames, enquiries]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const order = { new: 0, in_progress: 1, replied: 2, closed: 3 };
        const list = enquiries.filter((e) => {
            if (status !== "all" && e.status !== status) return false;
            if (topic !== "all" && e.topic !== topic) return false;
            if (assigned === "unassigned" && e.assignedTo) return false;
            if (assigned !== "all" && assigned !== "unassigned" && e.assignedTo !== Number(assigned)) return false;
            if (!q) return true;
            return [e.subject, e.senderName, e.senderEmail, e.phone, e.organisation, e.message, e.reference].some((x) => (x || "").toLowerCase().includes(q));
        });
        const t = (e) => new Date(e.createdAt).getTime();
        return list.sort((a, b) => (sort === "oldest" ? t(a) - t(b) : sort === "status" ? order[a.status] - order[b.status] || t(b) - t(a) : t(b) - t(a)));
    }, [enquiries, query, status, topic, assigned, sort]);

    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
    const filtersActive = query || status !== "all" || topic !== "all" || assigned !== "all";

    const chosen = enquiries.filter((e) => selected.has(e.id));
    const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
    const someOnPage = rows.some((r) => selected.has(r.id));
    const openIndex = filtered.findIndex((e) => e.id === openId);
    const openItem = openIndex >= 0 ? filtered[openIndex] : null;

    const reset = () => { setQuery(""); setStatus("all"); setTopic("all"); setAssigned("all"); setPage(1); };
    const change = (setter) => (e) => { setter(e.target.value); setPage(1); };
    const toggleOne = (id) => { const next = new Set(selected); next.has(id) ? next.delete(id) : next.add(id); setSelected(next); };
    const togglePage = () => { const next = new Set(selected); rows.forEach((r) => (allOnPage ? next.delete(r.id) : next.add(r.id))); setSelected(next); };
    const go = (i) => { const target = filtered[i]; if (target) setOpenId(target.id); };

    return (
        <>
            <div className="ct-stats">
                {Object.entries(STATUS).map(([key, s]) => (
                    <button key={key} type="button" className={`ct-stat ${key === "new" ? "is-primary" : ""} ${status === key ? "is-selected" : ""}`} onClick={() => { setStatus(status === key ? "all" : key); setPage(1); }} aria-pressed={status === key}>
                        <span className="ct-stat-top">{s.label}<Icon name="inbox" size={16} /></span>
                        <strong>{counts[key]}</strong>
                        <small>{s.help}</small>
                    </button>
                ))}
            </div>

            <section className="ct-card ct-inbox">
                <header className="ct-head">
                    <div>
                        <h3>Enquiry inbox</h3>
                        <p className="ct-sub-line">{filtered.length} enquir{filtered.length === 1 ? "y" : "ies"}{filtersActive ? " match your filters" : " in total"}. Click one to read and reply.</p>
                    </div>
                    <button type="button" className="ct-btn-small" onClick={() => downloadCsv(filtered, admins)} disabled={!filtered.length}><Icon name="download" size={14} /> Export CSV</button>
                </header>

                <div className="ct-toolbar">
                    <label className="ct-search">
                        <Icon name="search" size={16} />
                        <input type="search" value={query} onChange={change(setQuery)} placeholder="Search name, email, subject or message" aria-label="Search enquiries" />
                    </label>
                    <select className="ct-input ct-select" value={topic} onChange={change(setTopic)} aria-label="Topic">
                        <option value="all">All topics</option>
                        {topics.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select className="ct-input ct-select" value={assigned} onChange={change(setAssigned)} aria-label="Assigned to">
                        <option value="all">Anyone</option>
                        <option value="unassigned">Nobody yet</option>
                        {admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <select className="ct-input ct-select" value={sort} onChange={change(setSort)} aria-label="Sort by">
                        {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                    {filtersActive && <button type="button" className="ct-clear" onClick={reset}>Clear filters</button>}
                </div>

                {chosen.length > 0 && (
                    <div className="ct-selection" role="status">
                        <strong>{chosen.length} selected</strong>
                        <div>
                            <button type="button" className="ct-btn-small" onClick={() => { onBulk(chosen.map((e) => e.id), "in_progress"); setSelected(new Set()); }}>Mark in progress</button>
                            <button type="button" className="ct-btn-small" onClick={() => { onBulk(chosen.map((e) => e.id), "closed"); setSelected(new Set()); }}>Close</button>
                            <button type="button" className="ct-btn-small is-danger" onClick={() => onDelete(chosen, () => setSelected(new Set()))}><Icon name="trash" size={13} /> Delete</button>
                            <button type="button" className="ct-clear" onClick={() => setSelected(new Set())}>Clear</button>
                        </div>
                    </div>
                )}

                <div className="ct-table-wrap">
                    <table className="ct-table">
                        <thead>
                            <tr>
                                <th className="col-check"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} ref={(el) => { if (el) el.indeterminate = someOnPage && !allOnPage; }} onChange={togglePage} disabled={!rows.length} /></th>
                                <th>Enquiry</th><th>Topic</th><th>Status</th><th>Handled by</th><th>Received</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.length === 0 && (
                                <tr><td colSpan={6} className="ct-empty-cell">
                                    <Icon name="inbox" size={24} />
                                    <strong>{enquiries.length ? "Nothing matches" : "The inbox is empty"}</strong>
                                    <span>{enquiries.length ? "Try another search or clear the filters." : "New enquiries from the Contact Us form will appear here."}</span>
                                </td></tr>
                            )}
                            {rows.map((e) => (
                                <tr key={e.id} className={`${selected.has(e.id) ? "is-selected" : ""} ${e.status === "new" ? "is-unread" : ""}`}>
                                    <td className="col-check"><input type="checkbox" checked={selected.has(e.id)} onChange={() => toggleOne(e.id)} aria-label={`Select enquiry from ${e.senderName}`} /></td>
                                    <td>
                                        <button type="button" className="ct-enq" onClick={() => setOpenId(e.id)}>
                                            <span className="ct-enq-dot" aria-hidden="true" />
                                            <span className="ct-enq-text"><strong title={e.subject}>{e.subject}</strong><small>{e.senderName}{e.organisation ? `, ${e.organisation}` : ""}</small></span>
                                        </button>
                                    </td>
                                    <td><span className="ct-tag">{e.topic}</span></td>
                                    <td><StatusPill status={e.status} /></td>
                                    <td>{e.assignedTo ? <span className="ct-by"><span className="ct-avatar is-small">{initialsOf(nameOf(e.assignedTo))}</span>{nameOf(e.assignedTo)}</span> : <span className="ct-muted">Nobody yet</span>}</td>
                                    <td><span className="ct-when" title={formatDate(e.createdAt)}>{timeAgo(e.createdAt)}</span></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <footer className="ct-pager">
                    <span>{filtered.length === 0 ? "Showing 0 enquiries" : `Showing ${(current - 1) * PAGE_SIZE + 1} to ${Math.min(current * PAGE_SIZE, filtered.length)} of ${filtered.length}`}</span>
                    <div>
                        <button type="button" className="ct-btn-small" onClick={() => setPage(current - 1)} disabled={current <= 1}>Previous</button>
                        <span className="ct-page">{current} / {pages}</span>
                        <button type="button" className="ct-btn-small" onClick={() => setPage(current + 1)} disabled={current >= pages}>Next</button>
                    </div>
                </footer>
            </section>

            {openItem && (
                <EnquiryDrawer
                    item={openItem}
                    index={openIndex}
                    total={filtered.length}
                    admins={admins}
                    onClose={() => setOpenId(null)}
                    onPrev={() => go(openIndex - 1)}
                    onNext={() => go(openIndex + 1)}
                    onPatch={onPatch}
                    onDelete={(items) => onDelete(items, () => setOpenId(null))}
                />
            )}
        </>
    );
}

/* ====================================================================
   PAGE
==================================================================== */

export default function ContactandEnquaries() {
    const { props, url } = usePage();
    const live = Boolean(props.contact?.content);

    const seed = useRef(
        live
            ? { content: props.contact.content, meta: props.contact.meta, catalog: props.contact.catalog, enquiries: props.contact.enquiries || [], history: props.contact.history || [] }
            : { content: sampleContent, meta: sampleMeta, catalog: sampleCatalog, enquiries: sampleEnquiries, history: sampleHistory }
    ).current;

    const [saved, setSaved] = useState(() => clone(seed.content));
    const [form, setForm] = useState(() => clone(seed.content));
    const [meta, setMeta] = useState(seed.meta);
    const [localHistory, setLocalHistory] = useState(seed.history);
    const [localEnquiries, setLocalEnquiries] = useState(seed.enquiries);
    const [mediaList, setMediaList] = useState(seed.catalog.media);

    const baseCatalog = live ? props.contact.catalog : seed.catalog;
    const catalog = { ...baseCatalog, media: live ? props.contact.catalog.media : mediaList };
    const enquiries = live ? props.contact.enquiries || [] : localEnquiries;
    const history = live ? props.contact.history || [] : localHistory;
    const admins = catalog.admins || [];

    const [tab, setTab] = useState(() => TABS.find((t) => (url || "").includes(`/contact/${t.route}`))?.key || "hero");
    const [pane, setPane] = useState("edit"); // small screens: edit | preview
    const [wide, setWide] = useState(false);
    const [guide, setGuide] = useState(true);
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState(null);
    const [picker, setPicker] = useState(null);
    const [toast, setToast] = useState(null);
    const [focusReq, setFocusReq] = useState(null);
    const busyRef = useRef(false);

    /* every click on a box lands here. The preview scrolls to it and lights it up */
    const focusOn = useCallback((path) => { if (path) setFocusReq((r) => ({ n: (r?.n || 0) + 1, path })); }, []);

    useEffect(() => { if (live) setMeta(props.contact.meta); }, [live, props.contact?.meta]);
    useEffect(() => { if (CONTENT_TABS.includes(tab)) focusOn(tab); }, [tab, focusOn]);

    const previewMedia = useMemo(
        () => catalog.media.map((m) => ({ id: m.id, type: m.type, url: m.url || (m.type === "image" ? thumbOf(m) : "") })),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [catalog.media]
    );

    const dirty = useMemo(() => !sameJson(form, saved), [form, saved]);
    const allErrors = useMemo(() => validate(form), [form]);
    const errors = useMemo(() => ({ ...(props.errors || {}), ...(submitted ? allErrors : {}) }), [props.errors, submitted, allErrors]);
    const totalErrors = Object.keys(allErrors).length;
    const errorsIn = (key) => Object.keys(errors).filter((k) => tabOfKey(k) === key).length;
    const unpublished = dirty || meta.hasUnpublishedChanges;
    const newCount = enquiries.filter((e) => e.status === "new").length;
    const contentTab = CONTENT_TABS.includes(tab);
    const changed = GROUPS.filter((g) => g.keys.some((k) => !sameJson(form[k], saved[k]))).map((g) => g.label);

    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 5000);
        return () => clearTimeout(t);
    }, [toast]);

    useEffect(() => {
        const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
        window.addEventListener("beforeunload", beforeUnload);
        const off = router.on("before", () => {
            if (dirty && !busyRef.current && !window.confirm("You have unsaved changes. Leave this page and lose them?")) return false;
            return undefined;
        });
        return () => { window.removeEventListener("beforeunload", beforeUnload); if (typeof off === "function") off(); };
    }, [dirty]);

    const edit = (fn) => setForm((f) => { const copy = clone(f); fn(copy); return copy; });
    const setAt = (path, value) => edit((d) => setIn(d, path, value));
    const askDelete = (info) => setDialog({ type: "delete", kind: "content", ...info });
    const pickMedia = (opts) => setPicker(opts);
    const finishBusy = () => { setBusy(false); busyRef.current = false; };
    const nameOfAdmin = (id) => admins.find((a) => a.id === id)?.name;

    const addHistory = (action, label, changes = []) =>
        setLocalHistory((h) => [{ id: Date.now() + Math.random(), user: "You", action, label, at: new Date().toISOString(), changes }, ...h]);

    const jumpToFirstError = () => {
        const first = Object.keys(allErrors)[0];
        if (!first) return;
        setTab(tabOfKey(first));
        setPane("edit");
        setTimeout(() => document.querySelector(".ct-field.has-error, .ct-hours-row.has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
    };

    /* ---- draft / publish ---- */
    const saveDraft = () => {
        if (!dirty || busy) return;
        setBusy(true); busyRef.current = true;
        const done = () => {
            setSaved(clone(form));
            setMeta((m) => ({ ...m, hasUnpublishedChanges: m.status === "published" ? true : m.hasUnpublishedChanges, updatedBy: "You", updatedAt: new Date().toISOString() }));
            if (!live) addHistory("UPDATE", "Contact page", changed.map((c) => ({ field: c, from: "Previous version", to: "Updated" })));
            setToast({ tone: "ok", text: totalErrors ? `Draft saved. ${totalErrors} thing${totalErrors === 1 ? "" : "s"} still need fixing before you can publish.` : "Draft saved. Visitors still see the published version." });
            finishBusy();
        };
        if (live) router.put(ENDPOINTS.save, { content: form }, { preserveScroll: true, onSuccess: done, onError: () => { finishBusy(); setSubmitted(true); setToast({ tone: "error", text: "Some values were not accepted. Check the red fields." }); } });
        else setTimeout(done, 350);
    };

    const startPublish = () => {
        setSubmitted(true);
        if (totalErrors) { setToast({ tone: "error", text: `Fix ${totalErrors} thing${totalErrors === 1 ? "" : "s"} first. We will take you to the first one.` }); jumpToFirstError(); return; }
        setDialog({ type: "publish" });
    };

    const confirmPublish = () => {
        setBusy(true); busyRef.current = true;
        const done = () => {
            const now = new Date().toISOString();
            setSaved(clone(form));
            setMeta((m) => ({ ...m, status: "published", publishedAt: now, hasUnpublishedChanges: false, updatedBy: "You", updatedAt: now }));
            if (!live) addHistory("PUBLISH", "Contact page", changed.map((c) => ({ field: c, from: "Previous version", to: "Updated" })));
            setDialog(null); setSubmitted(false);
            setToast({ tone: "ok", text: "Published. Visitors now see the new Contact page." });
            finishBusy();
        };
        const fail = () => { finishBusy(); setDialog(null); setToast({ tone: "error", text: "Something went wrong. Nothing was changed." }); };
        if (live) router.post(ENDPOINTS.publish, { content: form }, { preserveScroll: true, onSuccess: done, onError: fail });
        else setTimeout(done, 400);
    };

    /* ---- inbox (applies immediately) ---- */
    const patchEnquiry = (id, patch) => {
        const item = enquiries.find((e) => e.id === id);
        if (!item) return;
        const changes = [];
        if (patch.status && patch.status !== item.status) changes.push({ field: "Status", from: STATUS[item.status].label, to: STATUS[patch.status].label });
        if ("assignedTo" in patch && patch.assignedTo !== item.assignedTo) changes.push({ field: "Assigned to", from: nameOfAdmin(item.assignedTo) || "Nobody", to: nameOfAdmin(patch.assignedTo) || "Nobody" });
        if (!changes.length) return;

        const done = () => {
            if (!live) {
                const closing = patch.status === "replied" || patch.status === "closed";
                setLocalEnquiries((list) => list.map((e) => (e.id === id ? { ...e, ...patch, handledAt: closing ? e.handledAt || new Date().toISOString() : e.handledAt } : e)));
                addHistory("UPDATE", `Enquiry from ${item.senderName}`, changes);
            }
            setToast({ tone: "ok", text: patch.status ? `Marked as ${STATUS[patch.status].label.toLowerCase()}.` : "Saved." });
        };
        if (live) router.put(`${ENDPOINTS.enquiry}/${id}`, patch, { preserveScroll: true, onSuccess: done, onError: () => setToast({ tone: "error", text: "The change could not be saved." }) });
        else done();
    };

    const bulkStatus = (ids, status) => {
        if (live) {
            router.post(ENDPOINTS.bulk, { ids, status }, { preserveScroll: true, onSuccess: () => setToast({ tone: "ok", text: `${ids.length} updated.` }), onError: () => setToast({ tone: "error", text: "The change could not be saved." }) });
            return;
        }
        const now = new Date().toISOString();
        setLocalEnquiries((list) => list.map((e) => (ids.includes(e.id) ? { ...e, status, handledAt: status === "closed" ? e.handledAt || now : e.handledAt } : e)));
        addHistory("UPDATE", `${ids.length} enquir${ids.length === 1 ? "y" : "ies"}`, [{ field: "Status", from: "Various", to: STATUS[status].label }]);
        setToast({ tone: "ok", text: `${ids.length} marked as ${STATUS[status].label.toLowerCase()}.` });
    };

    const askDeleteEnquiries = (items, after) =>
        setDialog({
            type: "delete",
            kind: "enquiry",
            what: items.length === 1 ? items[0].subject : `${items.length} enquiries`,
            onConfirm: () => {
                const ids = items.map((e) => e.id);
                const finish = () => { after?.(); setToast({ tone: "ok", text: `${items.length === 1 ? "Enquiry" : `${items.length} enquiries`} moved to Trash.` }); };
                if (live) router.post(ENDPOINTS.bulk, { ids, delete: true }, { preserveScroll: true, onSuccess: finish, onError: () => setToast({ tone: "error", text: "It could not be deleted." }) });
                else {
                    setLocalEnquiries((list) => list.filter((e) => !ids.includes(e.id)));
                    addHistory("DELETE", items.length === 1 ? `Enquiry from ${items[0].senderName}` : `${items.length} enquiries`, [{ field: "Moved to Trash", from: items.map((e) => e.subject).join(", "), to: "(deleted)" }]);
                    finish();
                }
            },
        });

    const confirmDelete = () => {
        const info = dialog;
        info.onConfirm();
        setDialog(null);
        if (info.kind === "content") {
            if (!live) addHistory("DELETE", `Contact page: ${info.what}`, [{ field: "Moved to Trash", from: info.what, to: "(deleted)" }]);
            setToast({ tone: "ok", text: `“${info.what}” removed from the draft. It leaves the live page when you publish.` });
        }
    };

    const uploadMedia = (file) => {
        const isVideo = file.type.startsWith("video");
        const local = { id: Date.now(), name: file.name, type: isVideo ? "video" : "image", alt: "", size: `${(file.size / 1048576).toFixed(1)} MB`, url: URL.createObjectURL(file) };
        if (live) router.post(ENDPOINTS.upload, { file }, { forceFormData: true, preserveScroll: true, onSuccess: () => setToast({ tone: "ok", text: `${file.name} uploaded.` }), onError: () => setToast({ tone: "error", text: "The file could not be uploaded." }) });
        else { setMediaList((m) => [local, ...m]); setToast({ tone: "ok", text: `${file.name} added (sample data, not stored).` }); }
    };

    /* Ctrl / Cmd + S saves the draft */
    useEffect(() => {
        const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && contentTab) { e.preventDefault(); saveDraft(); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const ctx = { form, edit, setAt, errors, catalog, media: catalog.media, askDelete, pickMedia, focusOn };
    const statusTone = meta.status === "published" ? "ok" : "off";

    return (
        <Ctx.Provider value={ctx}>
            <div className="psb-contact">
                <div className="ct-heading">
                    <div>
                        <h1>Contact and Enquiries</h1>
                        <p>Edit the public Contact Us page and answer the messages people send you.</p>
                        <div className="ct-status">
                            <span className={`ct-pill is-${statusTone}`}>{meta.status === "published" ? "Live on the website" : "Draft only"}</span>
                            {unpublished && meta.status === "published" && <span className="ct-pill is-warn">{dirty ? "Unsaved changes" : "Saved, not published yet"}</span>}
                            {newCount > 0 && <span className="ct-pill is-dark">{newCount} new enquir{newCount === 1 ? "y" : "ies"}</span>}
                            {meta.updatedAt && <small>Last edited {timeAgo(meta.updatedAt)} by {meta.updatedBy}</small>}
                        </div>
                    </div>

                    {contentTab && (
                        <div className="ct-actions">
                            <button type="button" className="ct-btn-outline" onClick={saveDraft} disabled={!dirty || busy}><Icon name="save" size={16} /> {busy && !dialog ? "Saving..." : "Save draft"}</button>
                            <button type="button" className="ct-btn-dark" onClick={startPublish} disabled={busy || (!unpublished && meta.status === "published")}><span className="ct-btn-icon"><Icon name="upload" size={16} /></span> Publish to website</button>
                        </div>
                    )}
                </div>

                {!live && (
                    <p className="ct-note"><Icon name="alert" size={16} /><span>Sample data. Every button works, but nothing is stored until your controller sends the <b>contact</b> prop.</span></p>
                )}

                <div className="ct-tabs" role="tablist" aria-label="Contact and Enquiries">
                    {TABS.map((t) => (
                        <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "is-active" : ""} onClick={() => setTab(t.key)}>
                            {t.step && <span className="ct-step">{t.step}</span>}
                            {t.label}
                            {CONTENT_TABS.includes(t.key) && errorsIn(t.key) > 0 && <span className="ct-badge-error">{errorsIn(t.key)}</span>}
                            {t.key === "inbox" && newCount > 0 && <span className="ct-badge is-new">{newCount}</span>}
                            {t.key === "history" && <span className="ct-badge">{history.length}</span>}
                        </button>
                    ))}
                </div>

                {contentTab ? (
                    <>
                        {guide && (
                            <div className="ct-guide" role="note">
                                <ol>
                                    <li><b>1</b> Pick a step above</li>
                                    <li><b>2</b> Click a box on the left</li>
                                    <li><b>3</b> The real page jumps to it and lights it up</li>
                                    <li><b>4</b> Type, then press Publish</li>
                                </ol>
                                <button type="button" className="ct-iconbtn" aria-label="Hide this guide" onClick={() => setGuide(false)}><Icon name="close" size={14} /></button>
                            </div>
                        )}

                        <div className="ct-pane-switch" role="group" aria-label="Show">
                            <button type="button" className={pane === "edit" ? "is-on" : ""} onClick={() => setPane("edit")}><Icon name="edit" size={15} /> Edit</button>
                            <button type="button" className={pane === "preview" ? "is-on" : ""} onClick={() => setPane("preview")}><Icon name="eye" size={15} /> Preview</button>
                        </div>

                        <div className="ct-workspace" data-pane={pane} data-wide={wide ? "yes" : "no"}>
                            <div className="ct-editor">
                                {tab === "hero" && <HeroEditor />}
                                {tab === "page" && <PageEditor />}
                                {tab === "reach" && <ReachEditor />}
                                {tab === "people" && <PeopleEditor />}
                                {tab === "enquiry" && <EnquiryEditor />}
                                {tab === "visit" && <VisitEditor />}

                                {dirty && (
                                    <div className="ct-savebar" role="region" aria-label="Unsaved changes">
                                        <span className="ct-savebar-text"><i /> {changed.length} part{changed.length === 1 ? "" : "s"} changed, not saved</span>
                                        <div>
                                            <button type="button" className="ct-btn-ghost" onClick={() => { setForm(clone(saved)); setSubmitted(false); setToast({ tone: "info", text: "Changes discarded." }); }} disabled={busy}>Discard</button>
                                            <button type="button" className="ct-btn-yellow" onClick={saveDraft} disabled={busy}>{busy ? "Saving..." : "Save draft"}</button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <SitePreview
                                form={form}
                                media={previewMedia}
                                focusReq={focusReq}
                                dirty={dirty}
                                previewUrl={props.contact?.previewUrl}
                                siteUrl={props.contact?.siteUrl || PUBLIC_URL}
                                wide={wide}
                                onWide={() => setWide((w) => !w)}
                                pane={pane}
                            />
                        </div>
                    </>
                ) : tab === "inbox" ? (
                    <InboxPanel enquiries={enquiries} admins={admins} topicNames={form.enquiry.topics.map((t) => t.label)} onPatch={patchEnquiry} onBulk={bulkStatus} onDelete={askDeleteEnquiries} />
                ) : (
                    <HistoryPanel history={history} />
                )}

                {dialog?.type === "delete" && (
                    <div className="ct-overlay" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
                        <div className="ct-dialog ct-small" role="alertdialog" aria-modal="true" aria-labelledby="ct-del-title">
                            <span className="ct-dialog-icon is-danger"><Icon name="trash" size={22} /></span>
                            <h2 id="ct-del-title">Delete “{dialog.what}”?</h2>
                            <p>{dialog.kind === "enquiry" ? "It leaves the inbox and moves to Content Trash, where only the Super Admin can restore it." : "It is removed from your draft and moved to Content Trash. The live page changes only when you publish."}</p>
                            <div className="ct-dialog-actions">
                                <button type="button" className="ct-btn-outline" onClick={() => setDialog(null)} autoFocus>Keep it</button>
                                <button type="button" className="ct-btn-danger" onClick={confirmDelete}><Icon name="trash" size={15} /> Delete</button>
                            </div>
                        </div>
                    </div>
                )}

                {dialog?.type === "publish" && (
                    <div className="ct-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && setDialog(null)}>
                        <div className="ct-dialog ct-small" role="alertdialog" aria-modal="true" aria-labelledby="ct-pub-title">
                            <span className="ct-dialog-icon"><Icon name="upload" size={22} /></span>
                            <h2 id="ct-pub-title">Publish the Contact page?</h2>
                            <p>Visitors will see your changes on the website straight away.</p>
                            {changed.length > 0 ? (
                                <ul className="ct-dialog-list">{changed.map((l) => <li key={l}><Icon name="check" size={14} /> {l}</li>)}</ul>
                            ) : (
                                <p className="ct-hint">No new edits. This publishes your last saved draft.</p>
                            )}
                            <div className="ct-dialog-actions">
                                <button type="button" className="ct-btn-outline" onClick={() => setDialog(null)} disabled={busy}>Not yet</button>
                                <button type="button" className="ct-btn-dark" onClick={confirmPublish} disabled={busy}>{busy ? "Working..." : "Publish now"}</button>
                            </div>
                        </div>
                    </div>
                )}

                {picker && <MediaPicker state={picker} media={catalog.media} onClose={() => setPicker(null)} onUpload={uploadMedia} />}

                {toast && (
                    <div className={`ct-toast is-${toast.tone}`} role="status">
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
   ContactandEnquaries.layout = (page) => <NavigationBar>{page}</NavigationBar>;          */
