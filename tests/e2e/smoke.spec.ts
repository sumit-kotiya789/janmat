// End-to-end smoke test: register → verify email → find a seat with no poll → start one → submit →
// staff approves → vote on the seat page → duplicate blocked. Needs the seeded seats and staff account
// (npm run seed) and the dev mail outbox (no SMTP_HOST).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import sharp from "sharp";

const OUTBOX = path.resolve(process.env.DEV_MAIL_DIR ?? ".dev-mail");
const STAFF = { email: "staff@janmat.local", password: "Staff-Demo-2026" };
/** A seat the demo data leaves free. The test deletes its poll afterwards, so the seat is free again. */
const SEAT = { query: "worli", name: "Worli", path: "/mh/worli" };

/** Waits for the verification email in the dev outbox and returns its 6-digit code. */
async function readOtp(email: string) {
  const suffix = `${email.replace(/[^a-z0-9]/gi, "_")}.json`;
  for (let i = 0; i < 60; i++) {
    const files = existsSync(OUTBOX)
      ? readdirSync(OUTBOX)
          .filter((f) => f.endsWith(suffix))
          .sort()
      : [];
    for (const f of files.reverse()) {
      const mail = JSON.parse(readFileSync(path.join(OUTBOX, f), "utf8")) as { html: string };
      const code = /letter-spacing:8px;">(\d{6})</.exec(mail.html)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No verification email for ${email} in ${OUTBOX}`);
}

/** JSON API call from a browser context, with its cookies and CSRF token (as the app's own forms do). */
async function api(
  ctx: BrowserContext,
  url: string,
  init: { method?: string; data?: unknown; multipart?: Record<string, unknown> } = {},
) {
  const csrf = (await ctx.cookies()).find((c) => c.name === "ink_csrf")?.value ?? "";
  const { method = "POST", ...rest } = init;
  const res = await ctx.request.fetch(url, { method, headers: { "x-csrf-token": csrf }, ...rest } as never);
  const body = await res.json();
  expect(res.ok(), `${url} → ${res.status()} ${JSON.stringify(body)}`).toBe(true);
  return body;
}

/** A signed-in admin API context. */
async function adminContext(browser: Browser) {
  const admin = await browser.newContext();
  await admin.request.get("/admin/login"); // issues the CSRF cookie
  await api(admin, "/api/backoffice/login", {
    data: {
      email: process.env.ADMIN_EMAIL ?? "admin@janmat.local",
      password: process.env.ADMIN_PASSWORD ?? "ChangeMe-Admin-2026",
      panel: "admin",
    },
  });
  return admin;
}

// Remove the test's election afterwards (pass or fail) so it doesn't linger on the public site.
let createdId: string | undefined;
test.afterEach(async ({ browser }) => {
  if (!createdId) return;
  const admin = await adminContext(browser);
  await api(admin, `/api/elections/${createdId}`, { method: "DELETE" });
  await admin.close();
});

test("organiser to voter, with a duplicate vote blocked", async ({ browser }) => {
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.com`;
  const title = `E2E Worli Janmat ${stamp}`;

  // ── 1. Register ──────────────────────────────────────────────────────────
  const organiser = await browser.newContext();
  const page = await organiser.newPage();
  await page.goto("/register");
  await page.locator("#name").fill("E2E Organiser");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("E2e-Organiser-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/verify-email/);

  // ── 2. Verify with the emailed code ──────────────────────────────────────
  const otp = await readOtp(email);
  await page.getByLabel("Digit 1").click();
  await page.keyboard.type(otp);
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByRole("link", { name: "Go to my campaigns" })).toBeVisible();

  // ── 3. Find the seat: no poll yet, so the seat page offers to start one ──
  await page.goto(`/seats?q=${SEAT.query}`);
  await page
    .getByRole("link", { name: new RegExp(SEAT.name) })
    .first()
    .click();
  await page.waitForURL(new RegExp(`${SEAT.path}$`));
  await expect(page.getByText("No poll is running for this seat right now.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Start a poll for this seat" }).click();
  await page.waitForURL(/\/dashboard\/elections\/new\?seat=/);
  const seatId = new URL(page.url()).searchParams.get("seat")!;
  await expect(page.locator("#seat")).toHaveValue(seatId); // the wizard starts with the seat chosen

  // ── 4. Create (same APIs the wizard uses: image upload, then the election) ─
  const photo = async (color: string) => {
    const buffer = await sharp({ create: { width: 600, height: 600, channels: 3, background: color } })
      .png()
      .toBuffer();
    const res = await api(organiser, "/api/uploads", {
      multipart: { kind: "photo", file: { name: "photo.png", mimeType: "image/png", buffer } },
    });
    return res.url as string;
  };
  const now = Date.now();
  const created = await api(organiser, "/api/elections", {
    data: {
      title,
      description: "Who would Worli back at the next Vidhan Sabha election? (End-to-end test.)",
      constituencyId: seatId,
      timezone: "Asia/Kolkata",
      startAt: new Date(now - 60_000).toISOString(),
      endAt: new Date(now + 86_400_000).toISOString(),
      resultsVisibility: "LIVE",
      candidates: [
        { name: "Nora Quill", photoUrl: await photo("#6b3bff"), partyColor: "#6b3bff", tagline: "More classics." },
        { name: "Felix Page", photoUrl: await photo("#1f9d55"), partyColor: "#1f9d55", tagline: "More sci-fi." },
      ],
    },
  });
  const { id, slug } = created as { id: string; slug: string };
  createdId = id;

  // ── 5. Submit for review (wizard UI: details → candidates → review → submit) ─
  await page.goto(`/dashboard/elections/${id}/edit`);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await page.waitForURL(new RegExp(`/dashboard/elections/${id}$`));
  await expect(page.getByText("In review").first()).toBeVisible();

  // ── 6. Staff approves (UI) ───────────────────────────────────────────────
  const staff = await browser.newContext();
  const sp = await staff.newPage();
  await sp.goto("/staff/login");
  await sp.locator("#email").fill(STAFF.email);
  await sp.locator("#password").fill(STAFF.password);
  await sp.getByRole("button", { name: /sign in/i }).click();
  await sp.waitForURL(/\/staff\/queue/);
  await sp.goto(`/staff/queue/${id}`);
  await sp.getByText("Approve", { exact: true }).click(); // the radio itself is visually hidden behind its card
  await expect(sp.getByRole("radio", { name: /Approve/ })).toBeChecked();
  await sp.getByRole("button", { name: "Continue" }).click();
  await sp.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
  await expect(sp.getByText("Approved. The organiser has been emailed.")).toBeVisible();

  // ── 7. A voter votes on the shareable seat page (UI) ────────────────────
  const voterCtx = await browser.newContext();
  const vp = await voterCtx.newPage();
  await vp.goto(SEAT.path);
  await expect(vp.getByRole("heading", { name: title })).toBeVisible();
  await vp.waitForTimeout(3_500); // the ballot rejects votes cast faster than a person could read
  await vp.getByRole("button", { name: "Nora Quill", exact: true }).click();
  await vp.getByRole("button", { name: "Review vote" }).click();
  await vp.getByRole("button", { name: "Cast my vote" }).click();
  await expect(vp.getByText(/You voted in/)).toBeVisible();

  // ── 8. Duplicates are blocked ────────────────────────────────────────────
  await vp.reload();
  await expect(vp.getByText("Your vote is in.")).toBeVisible();

  // The default allows 5 votes per network (mobile carriers share one IP across many phones). With the
  // admin's limit at 1, a fresh browser profile (new cookie) on the same network is refused.
  const admin = await adminContext(browser);
  await api(admin, `/api/admin/elections/${id}`, { data: { action: "set-max-votes-per-ip", maxVotesPerIp: 1 } });
  const second = await browser.newContext();
  const p2 = await second.newPage();
  await p2.goto(SEAT.path);
  await p2.waitForTimeout(3_500);
  await p2.getByRole("button", { name: "Felix Page", exact: true }).click();
  await p2.getByRole("button", { name: "Review vote" }).click();
  await p2.getByRole("button", { name: "Cast my vote" }).click();
  await expect(p2.getByText(/already voted/i).first()).toBeVisible();

  // Exactly one vote was counted.
  const results = await (await voterCtx.request.get(`/api/results/${slug}`)).json();
  expect(results.totalVotes).toBe(1);

  await Promise.all([organiser, staff, voterCtx, second, admin].map((c) => c.close()));
});
