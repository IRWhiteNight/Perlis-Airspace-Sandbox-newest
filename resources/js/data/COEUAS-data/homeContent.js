import { useEffect, useMemo, useState } from "react";
import { facilitiesContent } from "./facilitiesContent";
import { researchContent, normaliseContent as normaliseResearch, publicContent as publicResearch } from "./researchContent";
import { defaultPeopleContent, photoUrl } from "./peopleContent";
import { CONTENT as publicationsContent } from "./publicationsContent";
import { engagementContent, imgUrl as engagementImg } from "./engagementContent";
import { collaborateContent } from "./collaborateContent";

/* ==================================================================
   HOME PAGE CONTENT
   Place at: resources/js/data/COEUAS-data/homeContent.js

   THE IDEA (no repeated content)
   - Only the HERO has its own text, photos and ticker.
   - Every other section is a SHOWCASE: it reads a few records from the
     page it belongs to (facilities, research, people, publications,
     engagement, collaborate) and links back to that page. Edit a record
     on its own page and the home page updates by itself.
   - Home only decides WHICH records to show (pick / limit / filter),
     the section heading, and which buttons appear.

   WHERE EACH SECTION COMES FROM
     solutions   facilitiesContent    "solutions" items
     sandbox     researchContent      programmes  (+ collaborateContent: sandbox parts, current roadmap phase)
     research    researchContent      projects
     people      peopleContent        people (a group, e.g. leadership)
     impact      publicationsContent  hero.stats + most cited publications
     news        engagementContent    news items (+ researchContent opportunities as "Open now")
     partners    engagementContent    linkages partners
     cta         LINKS below          (label + text of each link)

   HOW TO ADD / UPDATE / DELETE
   - Show a record      : add its id to that section's `pick: ["id1", "id2"]`.
                          Leave `pick: []` and Home takes the first `limit`
                          records that match the filter (newest / first in the list).
   - Hide a record      : remove its id from `pick`.
   - Delete a record    : delete it on ITS OWN page's content file. Home follows.
   - Hide a section     : sections[].visible = false. A section with nothing
                          to show hides itself (no empty blocks).
   - Reorder / recolour : move it in `sections`, or change `theme`
                          (dark | light | blue).
   - Photos             : solutions  -> public/images/coe-uas/solutions/<id>.jpg
                          cta        -> public/images/coe-uas/cta/<link key>.jpg
                          (a new record needs only a file with its id as the name)

   BUTTONS AND LINKS (easy to manage)
   - LINKS   : the list of destinations. key -> { href, label?, text? }.
               Change a URL here once and every button that uses it follows.
               Paths start with "/" and get the /coeuas prefix; full
               URLs ("https://...") open in a new tab.
   - BUTTONS : every button on the page. slot -> { label, link, ghost? }.
               `link` is a key from LINKS. A button with `scroll: true`
               scrolls to the next section instead.
   - Each section lists its buttons in `buttons: ["slot", ...]`.
               Add / remove a slot name there to add / remove a button.

   BUTTON LIST (slot -> LINKS key -> goes to)
     hero.primary         research          /coeuas/research
     hero.secondary       (scroll)          next section
     solutions.more       facilitiesSolutions  /coeuas/facilities#solutions
     sandbox.programme    sandboxProgramme  /coeuas/research#perlis-airspace-sandbox
     sandbox.join         collaborateSandbox /coeuas/collaborate#sandbox
     research.more        researchProjects  /coeuas/research#projects
     people.more          peopleDirectory   /coeuas/people#directory
     impact.more          publicationsImpact /coeuas/publications#citations
     news.more            engagementNews    /coeuas/engagement#news
     news.opportunities   researchOpportunities /coeuas/research#opportunities
     partners.more        engagementPartners /coeuas/engagement#linkages
   Card links (computed, not typed here):
     solutions tile  -> its facilities anchor      (/facilities#<anchor>)
     research card   -> itemLink "researchProjects"
     member card     -> templates.member           (/people/member/<id>)
     news card       -> story href, else "engagementNews"
     open-now row    -> opportunity href, else "researchOpportunities"
     cited paper     -> its DOI url, else "publicationsList"
     cta card        -> its own LINKS entry

   LATER (admin CMS): set HOME_CONTENT_URL. The API only returns what
   changed (sections, buttons, links, one section...). Objects are merged
   one level; arrays are replaced whole.
================================================================== */
export const HOME_CONTENT_URL = null; // e.g. "/api/pages/home"
export const SHOW_SLOT_HINTS = true;
export const USE_PREVIEW_IMAGES = true; // false = use only your own files

const IMG = "/images/coe-uas/";
const VID = "/videos/coe-uas/";

/* ---------- preview images (stand-ins) ----------
   key = file name used by a slot, value = search word or full URL. */
const PREVIEW = {
  "hero/1.jpg": "drone",
  "hero/2.jpg": "engineer",
  "hero/3.jpg": "airfield",

  "solutions/survey.jpg": "survey",
  "solutions/volumetrics.jpg": "quarry",
  "solutions/inspection.jpg": "temple",
  "solutions/security.jpg": "cctv",
  "solutions/cargo.jpg": "logistics",
  "solutions/agriculture.jpg": "farm",
  "solutions/ai.jpg": "robot",

  "perlis-airspace-sandbox.jpg": "drone",
  "sandbox/1.jpg": "aircraft",
  "sandbox/2.jpg": "controlroom",
  "sandbox/3.jpg": "circuit",

  "news/1.jpg": "airport",
  "news/2.jpg": "delegation",
  "news/3.jpg": "exhibition",

  "cta/research.jpg": "science",
  "cta/people.jpg": "team",
  "cta/collaborate.jpg": "meeting",
  "cta/contact.jpg": "office",
};

const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 1000;
const preview = (file) => {
  if (!USE_PREVIEW_IMAGES) return null;
  const v = PREVIEW[file];
  if (!v) return null;
  return v.startsWith("http") ? v : `https://loremflickr.com/1200/800/${v}?lock=${hash(file)}`;
};
const image = (file, note, alt = "") => ({ type: "image", src: preview(file) || IMG + file, alt, note });
const video = (file, poster, note) => {
  const p = poster && preview(poster);
  if (p) return { type: "image", src: p, alt: "", note };
  return { type: "video", src: VID + file, poster: poster ? IMG + poster : undefined, note };
};

/* ==================================================================
   LINKS: every destination, in one list. key -> { href, label?, text? }
   label + text are used when the link is shown as a card (cta section).
================================================================== */
export const LINKS = {
  /* whole pages */
  about: { href: "/about" },
  people: { href: "/people", label: "Meet our people", text: "Researchers, fellows and students." },
  research: { href: "/research", label: "Explore research", text: "Projects, grants and innovation." },
  publications: { href: "/publications" },
  facilities: { href: "/facilities" },
  engagement: { href: "/engagement" },
  collaborate: { href: "/collaborate", label: "Collaborate with us", text: "Research, industry and training enquiries." },
  contact: { href: "/contact", label: "Get in touch", text: "Talk to the team directly." },

  /* sections inside pages */
  peopleDirectory: { href: "/people#directory" },
  researchProjects: { href: "/research#projects" },
  researchOpportunities: { href: "/research#opportunities" },
  sandboxProgramme: { href: "/research#perlis-airspace-sandbox" },
  publicationsList: { href: "/publications#publications" },
  publicationsImpact: { href: "/publications#citations" },
  facilitiesSolutions: { href: "/facilities#solutions" },
  engagementNews: { href: "/engagement#news" },
  engagementPartners: { href: "/engagement#linkages" },
  collaborateSandbox: { href: "/collaborate#sandbox" },
};

/* ==================================================================
   BUTTONS: slot -> { label, link (a LINKS key), ghost? } or { label, scroll: true }
================================================================== */
export const BUTTONS = {
  "hero.primary": { label: "Explore research", link: "research" },
  "hero.secondary": { label: "See what we do", scroll: true, ghost: true },
  "solutions.more": { label: "All industry solutions", link: "facilitiesSolutions" },
  "sandbox.programme": { label: "View the programme", link: "sandboxProgramme" },
  "sandbox.join": { label: "Test with us", link: "collaborateSandbox", ghost: true },
  "research.more": { label: "Browse all projects", link: "researchProjects" },
  "people.more": { label: "Meet our people", link: "peopleDirectory" },
  "impact.more": { label: "See publications and impact", link: "publicationsImpact" },
  "news.more": { label: "All news", link: "engagementNews" },
  "news.opportunities": { label: "All opportunities", link: "researchOpportunities" },
  "partners.more": { label: "See our network", link: "engagementPartners" },
};

/* ==================================================================
   DEFAULT HOME CONTENT
================================================================== */
export const defaultHomeContent = {
  /* order = order on the page. theme: dark | light | blue */
  sections: [
    { id: "hero", label: "Banner", visible: true, theme: "dark" },
    { id: "solutions", label: "What we do", visible: true, theme: "light" },
    { id: "sandbox", label: "Sandbox", visible: true, theme: "dark" },
    { id: "research", label: "Research", visible: true, theme: "light" },
    { id: "people", label: "People", visible: true, theme: "dark" },
    { id: "impact", label: "Impact", visible: true, theme: "blue" },
    { id: "news", label: "News", visible: true, theme: "light" },
    { id: "partners", label: "Partners", visible: true, theme: "dark" },
    { id: "cta", label: "Join us", visible: true, theme: "blue" },
  ],

  links: LINKS,
  buttons: BUTTONS,

  /* where a record's own page link goes. {id} = the record id.
     NOTE: /people/member/{id} needs a route in routes/web.php. Until it
     exists, change it to "/people#directory". */
  templates: {
    member: "/people/member/{id}",
  },

  /* 1. HERO: the ONLY section with its own text and media */
  hero: {
    eyebrow: "Centre of Excellence for Unmanned Aerial Systems",
    headline: "Engineering the future of unmanned flight.",
    lead: "The Centre brings research, engineering and industry together to make aerial technology useful.",
    buttons: ["hero.primary", "hero.secondary"],
    ticker: ["Research", "Engineering", "Industry partnerships", "Training", "Flight testing", "Perlis Airspace Sandbox"],
    gallery: [
      image("hero/1.jpg", "Drone in flight, 16:10"),
      image("hero/2.jpg", "Engineers at work, 16:10"),
      image("hero/3.jpg", "Test site, 16:10"),
    ],
  },

  /* 2. WHAT WE DO: industry solutions, read from facilitiesContent.
     Photo for each tile: public/images/coe-uas/solutions/<id>.jpg */
  solutions: {
    title: "What we do,\n*in practice.*",
    pick: ["survey", "inspection", "security", "cargo", "agriculture", "ai"], // facilities solution ids. [] = first `limit`
    limit: 6,
    media: {}, // optional per-id override: { survey: image("solutions/survey.jpg", "note") }
    buttons: ["solutions.more"],
  },

  /* 3. SANDBOX: the featured programme, read from researchContent.programmes.
     Title and summary come from the programme. Type a `title` / `text` here only to override. */
  sandbox: {
    eyebrow: "Featured programme",
    programme: "sandbox", // id in researchContent.programmes
    title: "",
    text: "",
    showPhase: true, // current phase from collaborateContent roadmap
    phaseLabel: "Now",
    chipLimit: 6, // facility names from collaborateContent sandbox
    media: video("perlis-airspace-sandbox.mp4", "perlis-airspace-sandbox.jpg", "Programme overview video, 16:10, 1920x1200"),
    gallery: [
      image("sandbox/1.jpg", "Flight test, 4:3"),
      image("sandbox/2.jpg", "Control station, 4:3"),
      image("sandbox/3.jpg", "Prototype close-up, 4:3"),
    ],
    buttons: ["sandbox.programme", "sandbox.join"],
  },

  /* 4. RESEARCH: projects, read from researchContent.projects */
  research: {
    title: "Research\n*in motion.*",
    pick: [], // project ids. [] = first `limit` that match `status`
    status: "ongoing", // "ongoing" | "completed" | "" (any)
    limit: 3,
    itemLink: "researchProjects",
    buttons: ["research.more"],
  },

  /* 5. PEOPLE: read from peopleContent.people */
  people: {
    title: "The people behind\n*the flights.*",
    group: "leadership", // group id in peopleContent.groups
    pick: [], // person ids. [] = first `limit` of the group
    limit: 4,
    buttons: ["people.more"],
  },

  /* 6. IMPACT: numbers + most cited papers, read from publicationsContent */
  impact: {
    title: "Thirteen years\n*of measurable progress.*",
    statLimit: 4,
    showCited: true,
    citedTitle: "Most cited",
    pick: [], // publication ids. [] = top `citedLimit` by citations
    citedLimit: 3,
    buttons: ["impact.more"],
  },

  /* 7. NEWS: real stories (not samples) from engagementContent, plus open
     opportunities from researchContent */
  news: {
    title: "Latest from\n*the Centre.*",
    pick: [], // story ids. [] = newest `limit`
    limit: 3,
    includeSamples: false,
    itemLink: "engagementNews",
    /* used when a story has no image of its own */
    fallbackMedia: [image("news/1.jpg", "News cover photo, 16:9"), image("news/2.jpg", "News photo, 4:3"), image("news/3.jpg", "News photo, 4:3")],
    upcomingTitle: "Open now",
    upcomingKinds: ["postgraduate-places", "industry-challenges"], // opportunity kinds. [] = all
    upcomingPick: [],
    upcomingLimit: 4,
    buttons: ["news.more", "news.opportunities"],
  },

  /* 8. PARTNERS: names from engagementContent.linkages (placeholders skipped) */
  partners: {
    title: "Built with\n*partners.*",
    text: "Universities, agencies and industry teams work with us on research, trials and training.",
    exclude: ["Universiti Malaysia Perlis (UniMAP)", "Perlis Airspace Sandbox"], // shown elsewhere
    limit: 16,
    buttons: ["partners.more"],
  },

  /* 9. JOIN US: cards built from LINKS entries (label + text + href) */
  cta: {
    title: "Where do you\n*want to start?*",
    items: ["research", "people", "collaborate"], // LINKS keys. Photo: cta/<key>.jpg
    media: {},
  },
};

/* ==================================================================
   SOURCES: where the other pages' data comes from.
   Later (CMS): pass saved copies to useHomeContent(override, sources).
================================================================== */
export const DEFAULT_SOURCES = {
  facilities: facilitiesContent,
  research: researchContent,
  people: defaultPeopleContent,
  publications: publicationsContent,
  engagement: engagementContent,
  collaborate: collaborateContent,
};

/* ---------- helpers ---------- */
const arr = (v) => (Array.isArray(v) ? v : []);
const live = (list) => arr(list).filter((i) => i && i.isPublished !== false);
const real = (list) => live(list).filter((i) => !i.placeholder && !i.sample);
const secOf = (c, id) => arr(c && c.sections).find((s) => s.id === id) || {};

/* explicit ids (in that order), or the first records that pass `ok` */
function choose(list, ids, limit, ok = () => true) {
  const l = arr(list);
  const picked = arr(ids).length ? arr(ids).map((id) => l.find((x) => x.id === id)).filter(Boolean) : l.filter(ok);
  return limit ? picked.slice(0, limit) : picked;
}

/* ==================================================================
   resolveHome: turns the config above + the other pages' data into
   exactly what Home.jsx draws. Sections with nothing to show are dropped.
================================================================== */
export function resolveHome(cfg, src = DEFAULT_SOURCES) {
  const links = cfg.links || {};
  const L = (ref) => {
    if (ref && typeof ref === "object") return ref;
    const l = links[ref];
    if (!l && typeof console !== "undefined") console.warn(`[homeContent] unknown link key "${ref}"`);
    return l || { href: "/" };
  };
  const B = (slot) => {
    const b = (cfg.buttons || {})[slot];
    if (!b) return null;
    if (b.scroll) return { label: b.label, scroll: true, ghost: !!b.ghost };
    const l = L(b.link);
    return { label: b.label || l.label || "Open", href: l.href, ghost: !!b.ghost };
  };
  const Bs = (slots) => arr(slots).map(B).filter(Boolean);
  const fill = (tpl, id) => String(tpl || "").replace("{id}", id);

  const res = publicResearch(normaliseResearch(src.research));
  const out = {};

  /* hero (own data) */
  const h = cfg.hero || {};
  out.hero = { ...h, ticker: arr(h.ticker), gallery: arr(h.gallery), buttons: Bs(h.buttons) };

  /* solutions <- facilities */
  const sc = cfg.solutions || {};
  const solutions = choose(real(secOf(src.facilities, "solutions").items), sc.pick, sc.limit || 6).map((it) => ({
    id: it.id,
    title: it.title,
    text: it.text,
    href: it.href || (it.anchor ? `/facilities#${it.anchor}` : L("facilitiesSolutions").href),
    media: (sc.media && sc.media[it.id]) || image(`solutions/${it.id}.jpg`, it.title),
  }));
  out.solutions = { title: sc.title, eyebrow: sc.eyebrow, items: solutions, buttons: Bs(sc.buttons), empty: !solutions.length };

  /* sandbox <- research programme + collaborate sandbox/roadmap */
  const sb = cfg.sandbox || {};
  const prog = arr(res.programmes).find((p) => p.id === sb.programme) || arr(res.programmes)[0];
  const now = arr(secOf(src.collaborate, "roadmap").items).find((i) => i.now);
  out.sandbox = {
    eyebrow: sb.eyebrow,
    title: sb.title || (prog && prog.name) || "",
    text: sb.text || (prog && prog.summary) || "",
    phaseLabel: sb.phaseLabel || "Now",
    phase: sb.showPhase !== false && now ? { name: now.name, period: now.period } : null,
    chips: arr(secOf(src.collaborate, "sandbox").items).slice(0, sb.chipLimit || 6).map((i) => i.title),
    media: sb.media,
    gallery: arr(sb.gallery),
    buttons: Bs(sb.buttons),
    empty: !prog,
  };

  /* research <- projects */
  const rc = cfg.research || {};
  const groupName = (id) => (arr(res.groups).find((g) => g.id === id) || {}).name || "";
  const projects = choose(res.projects, rc.pick, rc.limit || 3, (p) => !rc.status || p.status === rc.status).map((p) => ({
    id: p.id,
    tag: groupName(p.group),
    title: p.title,
    text: p.summary,
    lead: p.lead,
    period: p.end ? `${p.start} to ${p.end}` : `Since ${p.start}`,
    href: L(rc.itemLink || "researchProjects").href,
  }));
  out.research = { title: rc.title, eyebrow: rc.eyebrow, items: projects, buttons: Bs(rc.buttons), empty: !projects.length };

  /* people <- peopleContent */
  const pc = cfg.people || {};
  const members = choose((src.people || {}).people, pc.pick, pc.limit || 4, (p) => p.group === pc.group).map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    media: { type: "image", src: photoUrl(m), alt: m.name },
    href: fill((cfg.templates || {}).member, m.id),
  }));
  out.people = { title: pc.title, eyebrow: pc.eyebrow, items: members, buttons: Bs(pc.buttons), empty: !members.length };

  /* impact <- publicationsContent */
  const ic = cfg.impact || {};
  const pub = src.publications || {};
  const typeName = (id) => (arr(pub.types).find((t) => t.id === id) || {}).label || "";
  const stats = arr(pub.hero && pub.hero.stats).slice(0, ic.statLimit || 4).map((s) => ({ label: s.label, value: s.value, suffix: s.suffix || "" }));
  const byCites = [...arr(pub.publications)].sort((a, b) => (b.cites || 0) - (a.cites || 0));
  const cited = ic.showCited === false ? [] : choose(byCites, ic.pick, ic.citedLimit || 3, (p) => p.status === "published").map((p) => ({
    id: p.id,
    tag: [typeName(p.type), p.year].filter(Boolean).join(" · "),
    title: p.title,
    cites: p.cites || 0,
    href: p.url || L("publicationsList").href,
  }));
  out.impact = { title: ic.title, eyebrow: ic.eyebrow, citedTitle: ic.citedTitle, stats, cited, buttons: Bs(ic.buttons), empty: !stats.length };

  /* news <- engagementContent news + research opportunities */
  const nc = cfg.news || {};
  const nSec = secOf(src.engagement, "news");
  const catName = (id) => (arr(nSec.categories).find((c) => c.id === id) || {}).label || "";
  const fb = arr(nc.fallbackMedia);
  const stories = choose((nc.includeSamples ? live : real)(nSec.items), nc.pick, nc.limit || 3).map((it, n) => ({
    id: it.id,
    category: catName(it.category),
    date: it.date,
    title: it.title,
    media: it.image ? { type: "image", src: engagementImg(it.image), alt: it.title } : fb.length ? fb[n % fb.length] : null,
    href: it.href || L(nc.itemLink || "engagementNews").href,
  }));
  const kinds = arr(nc.upcomingKinds);
  const upcoming = choose(res.opportunities, nc.upcomingPick, nc.upcomingLimit || 4, (o) => !kinds.length || kinds.includes(o.kind)).map((o) => ({
    id: o.id,
    text: `${o.tag ? o.tag + ": " : ""}${o.title}`,
    href: o.href || L("researchOpportunities").href,
  }));
  out.news = { title: nc.title, eyebrow: nc.eyebrow, items: stories, upcomingTitle: nc.upcomingTitle, upcoming, buttons: Bs(nc.buttons), empty: !stories.length && !upcoming.length };

  /* partners <- engagement linkages */
  const pr = cfg.partners || {};
  const skip = new Set(arr(pr.exclude));
  const seen = new Set();
  const names = [];
  arr(secOf(src.engagement, "linkages").items).forEach((g) =>
    real(g.partners).forEach((p) => {
      if (skip.has(p.name) || seen.has(p.name)) return;
      seen.add(p.name);
      names.push({ name: p.name });
    })
  );
  const partners = names.slice(0, pr.limit || 16);
  out.partners = { title: pr.title, eyebrow: pr.eyebrow, text: pr.text, items: partners, buttons: Bs(pr.buttons), empty: !partners.length };

  /* cta <- LINKS */
  const cc = cfg.cta || {};
  const cards = arr(cc.items).map((key) => {
    const l = L(key);
    return { id: key, title: l.label || key, text: l.text || "", href: l.href, media: (cc.media && cc.media[key]) || image(`cta/${key}.jpg`, l.label || key) };
  });
  out.cta = { title: cc.title, eyebrow: cc.eyebrow, items: cards, empty: !cards.length };

  out.sections = arr(cfg.sections).filter((s) => s.visible !== false && out[s.id] && !out[s.id].empty);
  return out;
}

/* Merge by key: a partial response only overrides what it contains. */
const merge = (base, patch = {}) => {
  const out = { ...base };
  for (const k of Object.keys(patch || {})) {
    const b = base[k], p = patch[k];
    out[k] = b && p && typeof b === "object" && typeof p === "object" && !Array.isArray(b) && !Array.isArray(p) ? { ...b, ...p } : p;
  }
  return out;
};

/* Today: instant, from the files above. Later: also fetches HOME_CONTENT_URL.
   `override` (home config) and `sources` (other pages' data) are both optional. */
export function useHomeContent(override, sources = DEFAULT_SOURCES) {
  const [remote, setRemote] = useState(null);
  const [status, setStatus] = useState(HOME_CONTENT_URL ? "loading" : "ready");

  useEffect(() => {
    if (!HOME_CONTENT_URL) return undefined;
    const ctrl = new AbortController();
    fetch(HOME_CONTENT_URL, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((data) => { setRemote(data); setStatus("ready"); })
      .catch((e) => { if (e.name !== "AbortError") setStatus("error"); });
    return () => ctrl.abort();
  }, []);

  const content = useMemo(() => resolveHome(merge(defaultHomeContent, remote || override), sources), [override, remote, sources]);
  return { content, status };
}
