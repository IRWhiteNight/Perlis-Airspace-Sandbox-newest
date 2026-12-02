/* ============================================================
   PSB SERVICES DATA
   resources/js/data/PSB-data/servicesData.js

   One source of truth for BOTH:
   - the public page   (Services.jsx  -> reads the named exports at the bottom)
   - the admin editor  (AdminPSBServices.jsx -> edits defaultServicesContent)

   Words between *stars* become yellow highlighted words.
   ============================================================ */

const clone = (v) => JSON.parse(JSON.stringify(v));
const safe = (v) => String(v ?? "");

export const createId = (prefix = "id") =>
    `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const emptyImg = (alt = "") => ({ src: "", alt });

/* ---------- helpers used by the admin ---------- */

export const createActivity = () => ({
    id: createId("act"),
    name: "New activity",
    detail: "Describe this activity in one sentence.",
});

export const createService = () => ({
    id: createId("service"),
    title: "New service",
    summary: "Write one or two sentences about this service.",
    images: [emptyImg(), emptyImg(), emptyImg()],
    activities: [createActivity()],
});

/* ---------- default services (edit freely in the admin) ---------- */

const svc = (id, title, summary, acts) => ({
    id,
    title,
    summary,
    images: [1, 2, 3].map((n) => emptyImg(`${title}: photo ${n}`)),
    activities: acts.map(([name, detail], i) => ({
        id: `${id}-a${i + 1}`,
        name,
        detail,
    })),
});

const defaultServices = [
    svc(
        "application-regulatory",
        "Application & Regulatory Facilitation",
        "Helps you prepare a complete application and coordinates with the relevant authorities.",
        [
            ["Application guidance", "Step-by-step help with the application process and forms."],
            ["Document review", "We check your documents before you submit them."],
            ["Regulatory coordination", "Coordination with CAAM and other relevant agencies."],
            ["Approval tracking", "We keep you updated on the status of your approvals."],
        ]
    ),
    svc(
        "test-planning",
        "Test Planning & Operational Support",
        "Turns your test objective into a workable plan.",
        [
            ["Test plan development", "Define objectives, success measures and expected outcomes."],
            ["Flight profile design", "Plan routes, altitudes and test conditions."],
            ["Roles and procedures", "Agree who does what before, during and after testing."],
            ["Operational coordination", "We coordinate people and activities on test days."],
        ]
    ),
    svc(
        "infrastructure-site",
        "Infrastructure & Site Support",
        "Access to sandbox test zones and ground facilities.",
        [
            ["Sandbox test zones", "Access to designated testing areas, subject to approval."],
            ["Landing and staging areas", "Space to launch, land and prepare your aircraft."],
            ["Ground facilities", "Basic site facilities for your team and equipment."],
            ["Site access and logistics", "Help with entry, transport and equipment handling."],
        ]
    ),
    svc(
        "airspace-coordination",
        "Airspace & Traffic Coordination",
        "Keeps your flights organised and safely separated from other air traffic.",
        [
            ["Airspace notification", "We help notify the right parties before your flights."],
            ["Flight scheduling", "Book test windows that avoid conflicts."],
            ["Live coordination", "Support from our team while testing is under way."],
            ["Contingency procedures", "Agreed steps if something does not go to plan."],
        ]
    ),
    svc(
        "safety-risk",
        "Safety & Risk Management",
        "Practical help to identify risks and keep every test safe.",
        [
            ["Risk assessment support", "Identify hazards and plan how to reduce them."],
            ["Safety briefings", "Briefings for your crew before each test."],
            ["Emergency response", "Coordination with emergency services if needed."],
            ["Incident reporting", "Clear process to report and learn from incidents."],
        ]
    ),
    svc(
        "technical-engineering",
        "Technical & Engineering Support",
        "Technical help on site so your team can focus on the test.",
        [
            ["Equipment checks", "Pre-test checks of your equipment and systems."],
            ["Communications and tracking", "Radio, tracking and monitoring support."],
            ["Power and charging", "Charging and power support at the site."],
            ["On-site troubleshooting", "Quick help when technical problems appear."],
        ]
    ),
    svc(
        "data-analysis",
        "Data & Performance Analysis",
        "Turns test data into results you can understand and share.",
        [
            ["Flight data collection", "Capture the data you need during each test."],
            ["Performance reports", "Clear reports on how your system performed."],
            ["Data sharing guidance", "Advice on sharing data with partners and regulators."],
            ["Lessons-learned review", "Review what worked and what to improve."],
        ]
    ),
    svc(
        "training-capability",
        "Training & Capability Building",
        "Builds the skills of your team and local partners.",
        [
            ["Operator briefings", "Introduction to site rules and procedures."],
            ["Workshops", "Hands-on sessions on testing and safe operations."],
            ["Safety orientation", "Basic safety training for all participants."],
            ["Mentoring", "Guidance for first-time participants."],
        ]
    ),
    svc(
        "demonstration-engagement",
        "Demonstration & Public Engagement",
        "Showcase your technology to officials, partners and the community.",
        [
            ["Showcase events", "Plan and host public or invited demonstrations."],
            ["Stakeholder visits", "Host visits from agencies, investors and partners."],
            ["Media support", "Help with announcements and communications."],
            ["Community engagement", "Open days and talks with the local community."],
        ]
    ),
    svc(
        "partnership-business",
        "Partnership & Business Support",
        "Connects you with the people who can help you grow.",
        [
            ["Industry introductions", "Meet other participants, suppliers and operators."],
            ["Agency and investor links", "Introductions to government and funding partners."],
            ["Research collaboration", "Connect with universities and research groups."],
            ["Pathway to operations", "Guidance on moving from testing to real services."],
        ]
    ),
];

/* ---------- default page content ---------- */

export const defaultServicesContent = {
    hero: {
        slogan: "AAM Sandbox Perlis",
        title: "Ten ways we *support your testing*",
        lede:
            "From your first application to a public demonstration, the AAM Sandbox Perlis provides the support participants need to plan, run and showcase their activities.",
        primaryCta: "Explore the services",
        secondaryCta: "Apply to Participate",
        mediaType: "image", // "image" or "video"
        background: { src: "", alt: "AAM Sandbox Perlis test site" },
        video: { src: "", poster: "" },
    },

    strip: [
        emptyImg("Test aircraft at the sandbox"),
        emptyImg("Operations team at work"),
        emptyImg("Drone flying over the test zone"),
    ],

    overview: {
        title: "All *ten services*",
        lede:
            "Select any service to jump straight to it, or keep scrolling to explore the support available.",
    },

    labels: {
        includes: "What's included",
        serviceOf: "Service",
        activities: "activities",
    },

    services: defaultServices,

    apply: {
        title: "Ready to use *these services?*",
        lede:
            "Participating starts with an Expression of Interest. Our team then works with you through each step.",
        steps: [
            "Submit your Expression of Interest",
            "Define your test activity with our team",
            "Review and approval",
            "Run your testing in the sandbox",
        ],
        buttonLabel: "Apply to Participate",
        href: "/apply",
        image: emptyImg("Participants at the sandbox"),
    },

    seo: {
        title: "Services | Perlis Airspace Sandbox",
        description:
            "Explore the services supporting testing in the Perlis Airspace Sandbox.",
        image: "",
        canonical: "/services",
    },
};

/* ---------- make any saved/partial data safe to use ---------- */

export function normalizeContent(value) {
    const d = clone(defaultServicesContent);
    const v = value || {};
    const img = (o, fb = emptyImg()) => ({ ...fb, ...(o || {}) });

    return {
        hero: {
            ...d.hero,
            ...(v.hero || {}),
            background: img(v.hero?.background, d.hero.background),
            video: { ...d.hero.video, ...(v.hero?.video || {}) },
        },
        strip: Array.isArray(v.strip) ? v.strip.map((i) => img(i)) : d.strip,
        overview: { ...d.overview, ...(v.overview || {}) },
        labels: { ...d.labels, ...(v.labels || {}) },
        services:
            Array.isArray(v.services) && v.services.length
                ? v.services.map((s) => ({
                      id: s.id || createId("service"),
                      title: safe(s.title),
                      summary: safe(s.summary),
                      images: [0, 1, 2].map((i) => img(s.images?.[i])),
                      activities: (s.activities || []).map((a) => ({
                          id: a.id || createId("act"),
                          name: safe(a.name),
                          detail: safe(a.detail),
                      })),
                  }))
                : d.services,
        apply: {
            ...d.apply,
            ...(v.apply || {}),
            steps: Array.isArray(v.apply?.steps) ? v.apply.steps : d.apply.steps,
            image: img(v.apply?.image, d.apply.image),
        },
        seo: { ...d.seo, ...(v.seo || {}) },
    };
}

/* ---------- convert CMS content -> the shape Services.jsx uses ---------- */

export function buildPublicModel(content) {
    const c = normalizeContent(content);
    const useVideo = c.hero.mediaType === "video" && c.hero.video.src;

    return {
        services: c.services.map((s) => ({
            id: s.id,
            title: s.title,
            summary: s.summary,
            images: s.images,
            activities: s.activities.map((a) => ({ name: a.name, detail: a.detail })),
        })),
        hero: {
            slogan: c.hero.slogan,
            title: c.hero.title,
            lede: c.hero.lede,
            primaryCta: c.hero.primaryCta,
            secondaryCta: c.hero.secondaryCta,
        },
        overview: c.overview,
        labels: c.labels,
        apply: {
            title: c.apply.title,
            lede: c.apply.lede,
            steps: c.apply.steps,
            href: c.apply.href,
            buttonLabel: c.apply.buttonLabel,
        },
        pageImages: {
            background: c.hero.background,
            strip: c.strip,
            apply: c.apply.image,
            video: useVideo
                ? {
                      src: c.hero.video.src,
                      poster: c.hero.video.poster || c.hero.background.src || "",
                  }
                : null,
        },
    };
}

/* ---------- placeholder photos used when no image is set ---------- */

export const placeholders = { mode: "photo" };

export const placeholderImage = (seed, w = 1600, h = 1000) =>
    `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;

/* ---------- named exports read by the current Services.jsx ---------- */

const publicModel = buildPublicModel(defaultServicesContent);

export const { services, hero, overview, labels, apply, pageImages } = publicModel;

/* ---------- admin defaults ---------- */

export const defaultServicesMeta = {
    status: "published",
    publishedAt: null,
    scheduledAt: null,
    hasUnpublishedChanges: false,
    updatedBy: "Administrator",
    updatedAt: null,
};

export const defaultServicesCatalog = { media: [] };
export const defaultServicesHistory = [];
export const defaultServicesLiveUrl = "/services";

export default defaultServicesContent;
