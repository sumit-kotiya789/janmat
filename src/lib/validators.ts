import { z } from "zod";
import { MAX_CANDIDATES, MIN_CANDIDATES } from "@/lib/constants";

// ─── Shared ────────────────────────────────────────────────────────────
const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));

/** Policy: 10–128 chars with at least one letter and one number. */
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  let score = 0;
  if (pw.length >= 10) score++;
  if (pw.length >= 14) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;
}

// ─── Auth ──────────────────────────────────────────────────────────────
export const registerSchema = z.object({
  name: trimmed(2, 80, "Name"),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(128),
});

export const backofficeLoginSchema = loginSchema.extend({ panel: z.enum(["staff", "admin"]) });

export const verifyEmailSchema = z.union([
  z.object({ token: z.string().min(20).max(200) }),
  z.object({ email: emailSchema, otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }),
]);

export const resendVerificationSchema = z.object({ email: emailSchema.optional() });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const staffInviteSchema = z.object({
  name: trimmed(2, 80, "Name"),
  email: emailSchema,
});

// ─── Elections ─────────────────────────────────────────────────────────
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #5b2ee6");
const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), "Use a full link starting with https://")
  .optional()
  .transform((v) => (v ? v : undefined));
/** Images must come from our own upload endpoint. */
export const uploadUrl = z.string().regex(/^\/uploads\/[a-z0-9/_-]+\.webp$/i, "Upload an image");

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes");

export const candidateSchema = z.object({
  id: z.string().max(40).optional(),
  name: trimmed(1, 80, "Name"),
  // may be empty while drafting; submissionProblems() requires it before review
  photoUrl: uploadUrl.or(z.literal("")),
  partyName: z.string().trim().max(80).optional().default(""),
  partyLogoUrl: uploadUrl.optional().or(z.literal("")).default(""),
  partyColor: hexColor,
  tagline: z.string().trim().max(140).optional().default(""),
  bio: z.string().trim().max(2000).optional().default(""),
  manifesto: z.string().trim().max(10000).optional().default(""),
  links: z
    .object({
      website: httpsUrl,
      x: httpsUrl,
      instagram: httpsUrl,
      facebook: httpsUrl,
      linkedin: httpsUrl,
    })
    .partial()
    .default({}),
});
export type CandidateInput = z.input<typeof candidateSchema>;

export const electionDetailsSchema = z.object({
  title: trimmed(4, 120, "Title"),
  slug: slugSchema.optional().or(z.literal("")),
  description: trimmed(20, 4000, "Description"),
  constituencyId: z.string("Choose a seat").trim().min(1, "Choose a seat").max(40),
  bannerUrl: uploadUrl.optional().or(z.literal("")).default(""),
  rules: z.string().trim().max(4000).optional().default(""),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
  startAt: z.coerce.date("Choose a start date and time"),
  endAt: z.coerce.date("Choose an end date and time"),
  resultsVisibility: z.enum(["LIVE", "AFTER_CLOSE"]),
});

export const electionSchema = electionDetailsSchema
  .extend({
    candidates: z.array(candidateSchema).max(MAX_CANDIDATES, `At most ${MAX_CANDIDATES} candidates`).default([]),
  })
  .refine((v) => v.endAt.getTime() > v.startAt.getTime(), {
    message: "The election must end after it starts",
    path: ["endAt"],
  })
  .refine((v) => v.endAt.getTime() - v.startAt.getTime() >= 5 * 60_000, {
    message: "Voting must stay open for at least 5 minutes",
    path: ["endAt"],
  });
export type ElectionInput = z.input<typeof electionSchema>;

/** Extra rules that only apply when submitting for review. */
export const submitRules = {
  minCandidates: MIN_CANDIDATES,
};

export const reviewSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES"]),
    comment: z.string().trim().max(4000).optional().default(""),
    candidateFlags: z
      .array(
        z.object({
          candidateId: z.string().max(40),
          field: z.enum(["photo", "content"]),
          note: z.string().trim().min(3, "Add a short note").max(500),
        }),
      )
      .max(100)
      .default([]),
  })
  .refine((v) => v.action === "APPROVE" || v.comment.length >= 5, {
    message: "Explain the decision so the organiser knows what to change (at least 5 characters)",
    path: ["comment"],
  });

export const adminElectionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("suspend"),
    reason: z
      .string({ error: "Give a reason. The organiser sees it." })
      .trim()
      .min(5, "Give a reason. The organiser sees it.")
      .max(1000),
  }),
  z.object({ action: z.literal("unsuspend") }),
  z.object({ action: z.literal("force-close") }),
  z.object({ action: z.literal("set-max-votes-per-ip"), maxVotesPerIp: z.coerce.number().int().min(1).max(10000) }),
]);

export const freezeSchema = z
  .object({
    stateIds: z.array(z.string().max(40)).min(1, "Pick at least one state").max(50),
    /** both null clears the freeze */
    frozenFrom: z.coerce.date().nullable(),
    frozenUntil: z.coerce.date().nullable(),
  })
  .refine((v) => (v.frozenFrom === null) === (v.frozenUntil === null), {
    message: "Set both the start and the end, or clear both",
    path: ["frozenUntil"],
  })
  .refine((v) => !v.frozenFrom || !v.frozenUntil || v.frozenUntil > v.frozenFrom, {
    message: "The freeze must end after it starts",
    path: ["frozenUntil"],
  });

export const userActionSchema = z.object({
  action: z.enum(["ban", "unban", "resend-verification"]),
});

export const staffActionSchema = z.object({
  action: z.enum(["disable", "enable", "resend-invite"]),
});

// ─── Voting ────────────────────────────────────────────────────────────
export const voteSchema = z.object({
  candidateId: z.string().min(1).max(40),
  fingerprint: z.string().min(8).max(128),
  formToken: z.string().min(10).max(300),
  /** honeypot: real voters never see this field; the service rejects any value without saying why */
  website: z.string().max(500).optional().default(""),
});

// ─── Admin ─────────────────────────────────────────────────────────────
export const emailTemplateSchema = z.object({
  subject: trimmed(3, 200, "Subject"),
  bodyHtml: trimmed(10, 50000, "Body"),
});

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  sort: z.string().max(40).optional().default(""),
  dir: z.enum(["asc", "desc"]).optional().default("desc"),
  status: z.string().max(40).optional().default(""),
  role: z.string().max(20).optional().default(""),
  state: z.string().max(10).optional().default(""),
});
