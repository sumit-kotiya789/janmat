// npm run seed — demo data: 1 admin, 1 staff reviewer, 1 organiser and 3 elections
// (live with votes, waiting for review, closed with results). Safe to re-run: users are
// upserted and the demo elections are recreated. Images are generated locally with sharp.
import "../scripts/load-env";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";
import { saltedHash } from "../src/lib/crypto";
import { snapshotOf } from "../src/lib/elections/dto";
import { processImage, type ImageKind } from "../src/lib/storage/images";
import { storage } from "../src/lib/storage";
import type { Prisma } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "true") {
  console.error("✖ Refusing to seed demo data in production (set SEED_ALLOW_PRODUCTION=true to override).");
  process.exit(1);
}

const DEMO = {
  admin: {
    name: process.env.ADMIN_NAME || "Site Admin",
    email: process.env.ADMIN_EMAIL || "admin@inkmark.local",
    password: process.env.ADMIN_PASSWORD || "ChangeMe-Admin-2026",
  },
  staff: { name: "Priya Raman", email: "staff@inkmark.local", password: "Staff-Demo-2026" },
  creator: { name: "Sam Okafor", email: "organiser@inkmark.local", password: "Organiser-Demo-2026" },
};

const DAY = 86_400_000;
const now = Date.now();

// Deterministic PRNG so every seed produces the same vote spread.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Generated artwork ────────────────────────────────────────────────────
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function portraitSvg(name: string, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbf8ff"/><stop offset="1" stop-color="${color}"/>
    </linearGradient>
  </defs>
  <rect width="900" height="900" fill="url(#bg)"/>
  <circle cx="760" cy="140" r="210" fill="#ffffff" opacity="0.18"/>
  <circle cx="120" cy="820" r="260" fill="${color}" opacity="0.35"/>
  <path d="M130 900 C130 650 290 560 450 560 C610 560 770 650 770 900 Z" fill="#ffffff" opacity="0.9"/>
  <circle cx="450" cy="350" r="190" fill="#ffffff" opacity="0.95"/>
  <text x="450" y="420" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="190" font-weight="700" fill="${color}">${esc(initials(name))}</text>
</svg>`;
}

function bannerSvg(colors: string[]) {
  const blobs = colors
    .map((c, i) => `<circle cx="${250 + i * 420}" cy="${i % 2 ? 640 : 260}" r="360" fill="${c}" opacity="0.55"/>`)
    .join("");
  const lines = Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="${i * 80}" x2="1600" y2="${i * 80}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">
  <defs><filter id="blur"><feGaussianBlur stdDeviation="110"/></filter></defs>
  <rect width="1600" height="900" fill="#16123a"/>
  <g filter="url(#blur)">${blobs}</g>
  <g stroke="#ffffff" stroke-opacity="0.06" stroke-width="2">${lines}</g>
</svg>`;
}

function logoSvg(party: string, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
  <rect width="400" height="400" rx="96" fill="${color}"/>
  <circle cx="300" cy="100" r="70" fill="#ffffff" opacity="0.2"/>
  <text x="200" y="250" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="150" font-weight="700" fill="#ffffff">${esc(initials(party))}</text>
</svg>`;
}

async function image(svg: string, kind: ImageKind) {
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const { key, data } = await processImage(png, kind); // same validation + re-encode path as uploads
  return (await storage().put(key, data, "image/webp")).url;
}

// ─── Demo content ─────────────────────────────────────────────────────────
type CandidateSeed = {
  name: string;
  party?: string;
  color: string;
  tagline: string;
  bio: string;
  manifesto: string;
  weight: number;
  links?: Record<string, string>;
};
type ElectionSeed = {
  slug: string;
  title: string;
  category: string;
  timezone: string;
  description: string;
  rules: string;
  startAt: Date;
  endAt: Date;
  resultsVisibility: "LIVE" | "AFTER_CLOSE";
  status: "LIVE" | "PENDING_REVIEW" | "CLOSED";
  votes: number;
  candidates: CandidateSeed[];
};

const ELECTIONS: ElectionSeed[] = [
  {
    slug: "riverside-students-union-president-2026",
    title: "Riverside College Students' Union President 2026",
    category: "Student union",
    timezone: "Europe/London",
    description:
      "Pick the student who will lead the Riverside Students' Union for the 2026–27 academic year. The president chairs the student council, sits on the college board and manages the union's £120k activities budget.\n\nRead each manifesto, then cast one vote for the candidate you want.",
    rules:
      "Open to everyone with the link; one vote per person.\nResults update live while voting is open.\nCampaigning must follow the union's fair-campaigning code.",
    startAt: new Date(now - 2 * DAY),
    endAt: new Date(now + 5 * DAY),
    resultsVisibility: "LIVE",
    status: "LIVE",
    votes: 186,
    candidates: [
      {
        name: "Amara Okafor",
        party: "Open Campus",
        color: "#6b3bff",
        tagline: "Cheaper food, longer library hours.",
        bio: "Third-year Economics student and two-term course rep. Ran the 2025 cost-of-living survey that got the canteen's meal deal cut to £3.50.",
        manifesto:
          "## My three priorities\n\n1. **24-hour library** during exam season, with free late-night buses.\n2. **£3 meal deal** across every campus café.\n3. **Rent watch**: a public tracker of local student rents.\n\nI'll publish a progress report every term.",
        weight: 0.36,
        links: { website: "https://example.com/amara" },
      },
      {
        name: "Daniel Reyes",
        party: "Green Quad",
        color: "#1f9d55",
        tagline: "A greener campus that saves us money.",
        bio: "Second-year Environmental Science student and founder of the bike-repair co-op.",
        manifesto:
          "## Plan\n\n- Solar panels on the sports hall roof, savings reinvested in societies.\n- Free bike repairs every Wednesday.\n- Reusable cup scheme in every café.",
        weight: 0.27,
      },
      {
        name: "Mei Lin Chen",
        party: "Students First",
        color: "#e4572e",
        tagline: "Mental health support without the wait.",
        bio: "Psychology student, peer mentor and volunteer on the nightline listening service.",
        manifesto:
          "## What I'll fight for\n\n- Counselling wait times under **7 days**.\n- Wellbeing drop-ins on every campus.\n- Extension requests that don't need a doctor's note.",
        weight: 0.25,
      },
      {
        name: "Tomás Novak",
        color: "#0ea5e9",
        tagline: "Independent. Every society funded fairly.",
        bio: "Final-year Computer Science student and treasurer of the Film Society.",
        manifesto:
          "## Fair funding\n\nA transparent formula for society budgets, published online, with an appeals panel run by students.",
        weight: 0.12,
      },
    ],
  },
  {
    slug: "maple-court-residents-chair",
    title: "Maple Court Residents' Association Chair",
    category: "Community",
    timezone: "America/Toronto",
    description:
      "Maple Court residents choose a chair for the next two years. The chair runs the monthly meetings, speaks with the building manager and looks after the shared garden fund.",
    rules: "One vote per household, please.\nResults are revealed when voting closes.",
    startAt: new Date(now + 4 * DAY),
    endAt: new Date(now + 11 * DAY),
    resultsVisibility: "AFTER_CLOSE",
    status: "PENDING_REVIEW",
    votes: 0,
    candidates: [
      {
        name: "Grace Mensah",
        color: "#b45309",
        tagline: "Fix the lifts, then fix the garden.",
        bio: "Unit 4B for nine years. Organised the 2024 lift-repair petition.",
        manifesto:
          "- Quarterly meetings with the building manager, minutes shared with everyone.\n- A shared tool library in the basement.",
        weight: 0.4,
      },
      {
        name: "Harjit Singh",
        color: "#7c3aed",
        tagline: "Safer, brighter walkways.",
        bio: "Retired electrician and long-time volunteer on the building safety committee.",
        manifesto: "- LED lighting on every path.\n- A residents' WhatsApp for urgent repairs.",
        weight: 0.35,
      },
      {
        name: "Lucía Romero",
        color: "#db2777",
        tagline: "A community room open to every age.",
        bio: "Parent of two and organiser of the summer courtyard fair.",
        manifesto: "- Kids' homework club on weekday afternoons.\n- Monthly potluck in the community room.",
        weight: 0.25,
      },
    ],
  },
  {
    slug: "harbourside-chess-club-captain-2026",
    title: "Harbourside Chess Club Captain 2026",
    category: "Club",
    timezone: "Australia/Sydney",
    description:
      "Members elect the club captain, who picks the league teams, runs Tuesday club nights and represents Harbourside at the state association.",
    rules: "Members only, one vote each.\nResults stayed sealed until voting closed.",
    startAt: new Date(now - 21 * DAY),
    endAt: new Date(now - 14 * DAY),
    resultsVisibility: "AFTER_CLOSE",
    status: "CLOSED",
    votes: 64,
    candidates: [
      {
        name: "Hannah Weiss",
        color: "#2563eb",
        tagline: "More juniors, more league wins.",
        bio: "Club champion 2024, FIDE 2010. Coaches the junior squad on Saturdays.",
        manifesto: "- Junior coaching twice a week.\n- A second team in the state league.",
        weight: 0.48,
      },
      {
        name: "Kwame Asante",
        color: "#059669",
        tagline: "Online blitz nights all winter.",
        bio: "Club secretary for three years; set up the club's online arena.",
        manifesto: "- Weekly online blitz.\n- Simuls with visiting masters each season.",
        weight: 0.34,
      },
      {
        name: "Ivan Petrov",
        color: "#9333ea",
        tagline: "Back to basics: great club nights.",
        bio: "Member since 1998 and arbiter at the Harbourside Open.",
        manifesto: "- New boards and clocks.\n- A monthly rapid tournament with prizes.",
        weight: 0.18,
      },
    ],
  },
];

// ─── Seeding ──────────────────────────────────────────────────────────────
async function upsertUser(u: { name: string; email: string; password: string }, role: "ADMIN" | "STAFF" | "CREATOR") {
  const passwordHash = await hashPassword(u.password);
  const reset = { name: u.name, passwordHash, role, isActive: true, failedLogins: 0, lockedUntil: null };
  return db.user.upsert({
    where: { email: u.email },
    create: {
      ...reset,
      email: u.email,
      emailVerifiedAt: new Date(now - 30 * DAY),
      createdAt: new Date(now - 30 * DAY),
    },
    update: { ...reset, emailVerifiedAt: new Date(now - 30 * DAY) },
  });
}

async function removeDemoElection(slug: string) {
  const old = await db.election.findUnique({ where: { slug }, include: { candidates: true } });
  if (!old) return;
  const urls = [old.bannerUrl, ...old.candidates.flatMap((c) => [c.photoUrl, c.partyLogoUrl])];
  await db.election.delete({ where: { id: old.id } }); // cascades candidates, votes, revisions, reviews
  for (const url of urls) {
    if (url?.startsWith("/uploads/"))
      await storage()
        .delete(url.slice("/uploads/".length))
        .catch(() => {});
  }
}

async function seedElection(spec: ElectionSeed, creatorId: string, reviewerId: string, index: number) {
  await removeDemoElection(spec.slug);
  const reviewed = spec.status !== "PENDING_REVIEW";
  const createdAt = new Date(spec.startAt.getTime() - 6 * DAY);
  const submittedAt = reviewed ? new Date(createdAt.getTime() + DAY) : new Date(now - 5 * 3_600_000);
  const reviewedAt = reviewed ? new Date(submittedAt.getTime() + 4 * 3_600_000) : null;

  const candidates = [];
  for (const [i, c] of spec.candidates.entries()) {
    candidates.push({
      name: c.name,
      photoUrl: await image(portraitSvg(c.name, c.color), "photo"),
      partyName: c.party ?? null,
      partyLogoUrl: c.party ? await image(logoSvg(c.party, c.color), "logo") : null,
      partyColor: c.color,
      tagline: c.tagline,
      bio: c.bio,
      manifesto: c.manifesto,
      links: c.links ?? {},
      sortOrder: i,
    });
  }

  const election = await db.election.create({
    data: {
      creatorId,
      slug: spec.slug,
      title: spec.title,
      description: spec.description,
      category: spec.category,
      bannerUrl: await image(bannerSvg(spec.candidates.map((c) => c.color)), "banner"),
      rules: spec.rules,
      timezone: spec.timezone,
      startAt: spec.startAt,
      endAt: spec.endAt,
      resultsVisibility: spec.resultsVisibility,
      status: spec.status,
      submittedAt,
      reviewedById: reviewed ? reviewerId : null,
      reviewedAt,
      startedNotifiedAt: spec.status === "PENDING_REVIEW" ? null : spec.startAt,
      closedNotifiedAt: spec.status === "CLOSED" ? spec.endAt : null,
      createdAt,
      candidates: { create: candidates },
    },
    include: { candidates: { orderBy: { sortOrder: "asc" } } },
  });

  await db.electionRevision.create({
    data: {
      electionId: election.id,
      version: 1,
      snapshot: snapshotOf(election) as Prisma.InputJsonValue,
      createdAt: submittedAt,
    },
  });

  const audit = (action: string, actorId: string | null, actorRole: string, at: Date) => ({
    actorId,
    actorRole,
    action,
    entityType: "Election",
    entityId: election.id,
    createdAt: at,
  });
  const logs = [
    audit("election.create", creatorId, "CREATOR", createdAt),
    audit("election.submit", creatorId, "CREATOR", submittedAt),
  ];
  if (reviewed) {
    await db.reviewAction.create({
      data: {
        electionId: election.id,
        reviewerId,
        action: "APPROVE",
        comment: "Clear rules and complete candidate profiles. Approved.",
        createdAt: reviewedAt!,
      },
    });
    logs.push(audit("election.review.approve", reviewerId, "STAFF", reviewedAt!));
    logs.push(audit("election.live", null, "SYSTEM", spec.startAt));
  }
  if (spec.status === "CLOSED") logs.push(audit("election.closed", null, "SYSTEM", spec.endAt));
  await db.auditLog.createMany({ data: logs });

  // Votes: weighted by candidate, spread over the voting window so far. Hashes stand in for
  // anonymous voters exactly like real ones (salted, election-scoped; no raw identifiers).
  const rand = rng(1000 + index);
  const until = Math.min(now - 60_000, spec.endAt.getTime());
  const span = until - spec.startAt.getTime();
  const votes = Array.from({ length: spec.votes }, (_, n) => {
    let r = rand();
    const pick = election.candidates.find((_, i) => (r -= spec.candidates[i].weight) < 0) ?? election.candidates[0];
    const voter = randomUUID();
    return {
      electionId: election.id,
      candidateId: pick.id,
      cookieHash: saltedHash(`vote-cookie:${election.id}`, voter),
      fingerprintHash: saltedHash(`vote-fp:${election.id}`, `seed-fp-${voter}`),
      ipHash: saltedHash(`vote-ip:${election.id}`, `seed-ip-${n}`),
      ipSlot: 0,
      createdAt: new Date(spec.startAt.getTime() + Math.sqrt(rand()) * span),
    };
  });
  if (votes.length) await db.vote.createMany({ data: votes });
  return election;
}

async function main() {
  const admin = await upsertUser(DEMO.admin, "ADMIN");
  const staff = await upsertUser(DEMO.staff, "STAFF");
  const creator = await upsertUser(DEMO.creator, "CREATOR");

  for (const [i, spec] of ELECTIONS.entries()) {
    const e = await seedElection(spec, creator.id, staff.id, i);
    console.log(`✔ ${spec.status.padEnd(14)} ${e.title}  →  /elections/${e.slug}  (${spec.votes} votes)`);
  }
  await db.auditLog.create({
    data: { actorRole: "SYSTEM", action: "seed.run", entityType: "User", entityId: admin.id },
  });

  console.log("\nDemo accounts");
  console.log(`  Admin      ${DEMO.admin.email} / (ADMIN_PASSWORD from your env)   → /admin/login`);
  console.log(`  Staff      ${DEMO.staff.email} / ${DEMO.staff.password}   → /staff/login`);
  console.log(`  Organiser  ${DEMO.creator.email} / ${DEMO.creator.password}   → /login`);
}

main()
  .catch((err) => {
    console.error("✖ Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
