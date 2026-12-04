// npm run seed — all Vidhan Sabha seats, plus demo data: 1 admin, 1 staff reviewer, 1 organiser and
// 3 seat polls (live with votes, waiting for review, closed with results). Safe to re-run: seats and
// users are upserted and the demo polls are recreated. Images are generated locally with sharp.
import "../scripts/load-env";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";
import { saltedHash } from "../src/lib/crypto";
import { snapshotOf } from "../src/lib/elections/dto";
import { importSeats } from "../src/lib/seats/import";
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
    email: process.env.ADMIN_EMAIL || "admin@janmat.local",
    password: process.env.ADMIN_PASSWORD || "ChangeMe-Admin-2026",
  },
  staff: { name: "Priya Raman", email: "staff@janmat.local", password: "Staff-Demo-2026" },
  creator: { name: "Vikram Joshi", email: "organiser@janmat.local", password: "Organiser-Demo-2026" },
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
  /** [state slug, seat slug] from prisma/data/seats.json */
  seat: [string, string];
  description: string;
  rules: string;
  startAt: Date;
  endAt: Date;
  resultsVisibility: "LIVE" | "AFTER_CLOSE";
  status: "LIVE" | "PENDING_REVIEW" | "CLOSED";
  votes: number;
  candidates: CandidateSeed[];
};

// Fictional candidates and parties: every name here is made up for the demo.
const DEMO_NOTE = "\n\nThis is a demo poll: the candidates and parties are fictional.";
const RULES =
  "One vote per person. Unofficial opinion poll, not an election and not connected with the Election Commission of India.";

const ELECTIONS: ElectionSeed[] = [
  {
    slug: "lucknow-central-janmat-2027",
    title: "Lucknow Central Janmat 2027",
    seat: ["up", "lucknow-central"],
    description:
      "Who would you back in Lucknow Central at the next Vidhan Sabha election? Read what each candidate promises on traffic, water and jobs, then cast one vote." +
      DEMO_NOTE,
    rules: RULES + "\nResults update live while voting is open.",
    startAt: new Date(now - 2 * DAY),
    endAt: new Date(now + 5 * DAY),
    resultsVisibility: "LIVE",
    status: "LIVE",
    votes: 186,
    candidates: [
      {
        name: "Rekha Srivastava",
        party: "Nagrik Vikas Dal (demo)",
        color: "#6b3bff",
        tagline: "Clean water in every ward, in two years.",
        bio: "Fictional demo candidate. Two-term ward councillor who led the old-city drainage repairs.",
        manifesto:
          "## Three promises\n\n1. **Piped water** to every ward of the constituency.\n2. **Night buses** from Charbagh to the old city.\n3. A public **progress report** every six months.",
        weight: 0.36,
        links: { website: "https://example.com/rekha" },
      },
      {
        name: "Arvind Mishra",
        party: "Jan Pragati Sangh (demo)",
        color: "#1f9d55",
        tagline: "Jobs for young people, right here.",
        bio: "Fictional demo candidate. Runs a skills-training centre for 1,200 students a year.",
        manifesto:
          "## Plan\n\n- A skills park on government land, with apprenticeships.\n- Free coaching for competitive exams.\n- Street vendors' zones with fixed rules.",
        weight: 0.29,
      },
      {
        name: "Farhan Qureshi",
        party: "Lok Seva Party (demo)",
        color: "#e4572e",
        tagline: "Fix the traffic, save the old bazaars.",
        bio: "Fictional demo candidate. Trader and president of a market welfare association.",
        manifesto:
          "## What I'll do\n\n- One-way loops and parking around Aminabad.\n- Heritage repair fund for the old bazaars.\n- Faster trade licences, online.",
        weight: 0.23,
      },
      {
        name: "Sunita Yadav",
        color: "#0ea5e9",
        tagline: "Independent. Safe streets for women.",
        bio: "Fictional demo candidate. Lawyer and volunteer at a women's legal-aid clinic.",
        manifesto: "## Safety first\n\nStreetlights on every lane, women's help desks in every police station.",
        weight: 0.12,
      },
    ],
  },
  {
    slug: "patna-sahib-janmat-2027",
    title: "Patna Sahib Janmat 2027",
    seat: ["br", "patna-sahib"],
    description:
      "Patna Sahib's opinion poll for the next Vidhan Sabha election. Flooding, roads and hospitals are the big issues here." +
      DEMO_NOTE,
    rules: RULES + "\nResults are revealed when voting closes.",
    startAt: new Date(now + 4 * DAY),
    endAt: new Date(now + 11 * DAY),
    resultsVisibility: "AFTER_CLOSE",
    status: "PENDING_REVIEW",
    votes: 0,
    candidates: [
      {
        name: "Manoj Kumar Sinha",
        party: "Nagrik Vikas Dal (demo)",
        color: "#6b3bff",
        tagline: "No more flooded lanes every monsoon.",
        bio: "Fictional demo candidate. Civil engineer who mapped the area's storm drains.",
        manifesto: "- Desilt every drain before June.\n- Pumping stations at the three worst junctions.",
        weight: 0.4,
      },
      {
        name: "Kavita Devi",
        party: "Jan Pragati Sangh (demo)",
        color: "#1f9d55",
        tagline: "A working hospital within 5 km of every home.",
        bio: "Fictional demo candidate. Nurse for 18 years at a district hospital.",
        manifesto: "- 24-hour emergency ward.\n- Free ambulance number that actually answers.",
        weight: 0.35,
      },
      {
        name: "Gurpreet Singh",
        color: "#db2777",
        tagline: "Independent. Roads that last.",
        bio: "Fictional demo candidate. Transport business owner.",
        manifesto: "- Public road-quality audits.\n- Contractor blacklists published online.",
        weight: 0.25,
      },
    ],
  },
  {
    slug: "new-delhi-janmat-2026",
    title: "New Delhi Janmat 2026",
    seat: ["dl", "new-delhi"],
    description: "A closed opinion poll for the New Delhi seat. The results are final." + DEMO_NOTE,
    rules: RULES + "\nResults stayed sealed until voting closed.",
    startAt: new Date(now - 21 * DAY),
    endAt: new Date(now - 14 * DAY),
    resultsVisibility: "AFTER_CLOSE",
    status: "CLOSED",
    votes: 64,
    candidates: [
      {
        name: "Ananya Kapoor",
        party: "Lok Seva Party (demo)",
        color: "#2563eb",
        tagline: "Cleaner air, starting with buses.",
        bio: "Fictional demo candidate. Urban planner.",
        manifesto: "- Electric buses on every route.\n- Dust control on all construction sites.",
        weight: 0.48,
      },
      {
        name: "Rajesh Malhotra",
        party: "Nagrik Vikas Dal (demo)",
        color: "#059669",
        tagline: "Markets and metro, working together.",
        bio: "Fictional demo candidate. Former market association secretary.",
        manifesto: "- Last-mile shuttles from metro stations.\n- Parking apps for the main markets.",
        weight: 0.34,
      },
      {
        name: "Imran Siddiqui",
        color: "#9333ea",
        tagline: "Independent. Water bills you can read.",
        bio: "Fictional demo candidate. Chartered accountant.",
        manifesto: "- Simple monthly water bills.\n- Public complaint tracker.",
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

  const [stateSlug, seatSlug] = spec.seat;
  const seat = await db.constituency.findFirstOrThrow({ where: { slug: seatSlug, state: { slug: stateSlug } } });
  const election = await db.election.create({
    data: {
      creatorId,
      slug: spec.slug,
      title: spec.title,
      description: spec.description,
      constituencyId: seat.id,
      bannerUrl: await image(bannerSvg(spec.candidates.map((c) => c.color)), "banner"),
      rules: spec.rules,
      timezone: "Asia/Kolkata",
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
    include: { candidates: { orderBy: { sortOrder: "asc" } }, constituency: { include: { state: true } } },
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
        comment: "Right seat, all main candidates on the ballot, nothing abusive. Approved.",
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
  const seats = await importSeats(db);
  console.log(`✔ Seats: ${seats.states} states, ${seats.created} added, ${seats.updated} updated`);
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
