import { emailButton } from "@/emails/layout";

export type TemplateKey =
  | "verify_email"
  | "password_reset"
  | "staff_invite"
  | "campaign_submitted"
  | "campaign_submitted_staff"
  | "campaign_approved"
  | "campaign_rejected"
  | "changes_requested"
  | "election_started"
  | "election_closed"
  | "election_suspended"
  | "election_reinstated";

export type TemplateDef = {
  label: string;
  description: string;
  subject: string;
  bodyHtml: string;
  /** variables available as {{name}} (HTML-escaped) or {{{name}}} (raw, only for trusted generated HTML) */
  sample: Record<string, string>;
};

const p = (s: string) => `<p style="margin:0 0 16px 0;">${s}</p>`;
const h = (s: string) => `<h1 style="margin:0 0 16px 0;font-size:24px;line-height:1.2;">${s}</h1>`;
const quote = (s: string) =>
  `<div style="margin:0 0 20px 0;padding:14px 16px;border-left:4px solid #ffb627;background:#fff8e8;border-radius:8px;white-space:pre-wrap;">${s}</div>`;
const small = (s: string) => `<p style="margin:20px 0 0 0;font-size:13px;color:#6b6790;">${s}</p>`;

export const DEFAULT_TEMPLATES: Record<TemplateKey, TemplateDef> = {
  verify_email: {
    label: "Verify email",
    description: "Sent after registration and when a creator asks for a new link.",
    subject: "Confirm your email for {{siteName}}",
    bodyHtml: [
      h("Confirm your email"),
      p("Hi {{name}}, thanks for signing up. Confirm this address to start creating campaigns."),
      p(emailButton("{{verifyUrl}}", "Confirm email")),
      p("Or enter this code on the verification page:"),
      `<p style="margin:0 0 16px 0;font-size:32px;font-weight:800;letter-spacing:8px;">{{otp}}</p>`,
      small("The link and code expire in 24 hours. If you didn't create an account, ignore this email."),
    ].join("\n"),
    sample: { name: "Asha", verifyUrl: "https://example.com/verify-email?token=demo", otp: "482913" },
  },
  password_reset: {
    label: "Password reset",
    description: "Sent when someone asks to reset their password.",
    subject: "Reset your {{siteName}} password",
    bodyHtml: [
      h("Reset your password"),
      p("Hi {{name}}, use the button below to choose a new password."),
      p(emailButton("{{resetUrl}}", "Choose a new password")),
      small("This link expires in 1 hour. If you didn't ask for a reset, you can ignore this email."),
    ].join("\n"),
    sample: { name: "Asha", resetUrl: "https://example.com/reset-password?token=demo" },
  },
  staff_invite: {
    label: "Staff invite",
    description: "Sent when an admin adds a staff member.",
    subject: "You've been invited to review campaigns on {{siteName}}",
    bodyHtml: [
      h("Join the review team"),
      p("Hi {{name}}, {{invitedBy}} added you as a staff reviewer on {{siteName}}."),
      p("Set a password to activate your account:"),
      p(emailButton("{{inviteUrl}}", "Set my password")),
      small("This invite expires in 72 hours."),
    ].join("\n"),
    sample: { name: "Jordan", invitedBy: "Site Admin", inviteUrl: "https://example.com/reset-password?token=demo" },
  },
  campaign_submitted: {
    label: "Campaign submitted (creator)",
    description: "Confirms to the creator that their campaign is waiting for review.",
    subject: "“{{title}}” is with our reviewers",
    bodyHtml: [
      h("Submitted for review"),
      p("Hi {{name}}, we've received <strong>{{title}}</strong>. A staff member will review it shortly."),
      p("It's locked for editing while it's in review. We'll email you as soon as there's a decision."),
      p(emailButton("{{dashboardUrl}}", "View campaign")),
    ].join("\n"),
    sample: { name: "Asha", title: "Student Council 2026", dashboardUrl: "https://example.com/dashboard" },
  },
  campaign_submitted_staff: {
    label: "Campaign submitted (staff)",
    description: "Tells staff and admins that a campaign is waiting in the review queue.",
    subject: "New campaign to review: {{title}}",
    bodyHtml: [
      h("A campaign is waiting for review"),
      p("<strong>{{title}}</strong> was submitted by {{creatorName}}."),
      p(emailButton("{{reviewUrl}}", "Open review")),
    ].join("\n"),
    sample: { title: "Student Council 2026", creatorName: "Asha", reviewUrl: "https://example.com/staff/queue/x" },
  },
  campaign_approved: {
    label: "Campaign approved",
    description: "Sent to the creator with the public link.",
    subject: "Approved: “{{title}}” is ready to share",
    bodyHtml: [
      h("Your election is approved"),
      p("Hi {{name}}, <strong>{{title}}</strong> passed review. Voting opens {{startsAt}}."),
      p("Share this link with your voters:"),
      p(`<a href="{{publicUrl}}" style="color:#5b2ee6;font-weight:700;word-break:break-all;">{{publicUrl}}</a>`),
      p(emailButton("{{dashboardUrl}}", "Get the QR code and embed")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      startsAt: "12 Jan 2026, 09:00 IST",
      publicUrl: "https://example.com/elections/student-council-2026",
      dashboardUrl: "https://example.com/dashboard",
    },
  },
  campaign_rejected: {
    label: "Campaign rejected",
    description: "Sent to the creator with the reviewer's reason.",
    subject: "“{{title}}” wasn't approved",
    bodyHtml: [
      h("Your campaign wasn't approved"),
      p("Hi {{name}}, a reviewer couldn't approve <strong>{{title}}</strong>. Here's why:"),
      quote("{{reason}}"),
      p("You can edit the campaign and submit it again."),
      p(emailButton("{{dashboardUrl}}", "Edit campaign")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      reason: "Candidate photos must show the candidate's face.",
      dashboardUrl: "https://example.com/dashboard",
    },
  },
  changes_requested: {
    label: "Changes requested",
    description: "Sent to the creator when a reviewer asks for edits.",
    subject: "A few changes needed on “{{title}}”",
    bodyHtml: [
      h("A reviewer asked for changes"),
      p("Hi {{name}}, <strong>{{title}}</strong> is nearly there. The reviewer said:"),
      quote("{{comment}}"),
      p("Make the edits and submit again — your campaign keeps its place in the queue history."),
      p(emailButton("{{editUrl}}", "Make changes")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      comment: "Please add a manifesto for Mei Lin.",
      editUrl: "https://example.com/dashboard",
    },
  },
  election_started: {
    label: "Election started",
    description: "Sent to the creator when voting opens.",
    subject: "Voting is open: {{title}}",
    bodyHtml: [
      h("Voting is open"),
      p("Hi {{name}}, <strong>{{title}}</strong> is live until {{endsAt}}. Remind your voters:"),
      p(emailButton("{{publicUrl}}", "Open the ballot")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      endsAt: "14 Jan 2026, 18:00 IST",
      publicUrl: "https://example.com/elections/student-council-2026",
    },
  },
  election_closed: {
    label: "Election closed",
    description: "Sent to the creator when voting ends, with a results summary.",
    subject: "Results are in: {{title}}",
    bodyHtml: [
      h("Voting has closed"),
      p("Hi {{name}}, <strong>{{title}}</strong> closed with {{totalVotes}} votes."),
      "{{{summaryHtml}}}",
      p(emailButton("{{resultsUrl}}", "See full results")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      totalVotes: "312",
      summaryHtml:
        '<ol style="margin:0 0 16px 18px;padding:0;"><li><strong>Priya Raman</strong> — 164 (53%)</li><li>Tomás Okafor — 101 (32%)</li></ol>',
      resultsUrl: "https://example.com/elections/student-council-2026/results",
    },
  },
  election_suspended: {
    label: "Election suspended",
    description: "Sent to the creator when an administrator suspends their election.",
    subject: "“{{title}}” has been suspended",
    bodyHtml: [
      h("Your election was suspended"),
      p("Hi {{name}}, an administrator suspended <strong>{{title}}</strong>. It's hidden from voters for now. Reason:"),
      quote("{{reason}}"),
      p("If you think this is a mistake, reply to this email."),
      p(emailButton("{{dashboardUrl}}", "View campaign")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      reason: "We received reports of misleading candidate information.",
      dashboardUrl: "https://example.com/dashboard",
    },
  },
  election_reinstated: {
    label: "Election reinstated",
    description: "Sent to the creator when a suspension is lifted.",
    subject: "“{{title}}” is back",
    bodyHtml: [
      h("Your election is back"),
      p("Hi {{name}}, the suspension on <strong>{{title}}</strong> has been lifted. Its status is now: {{status}}."),
      p(emailButton("{{dashboardUrl}}", "View campaign")),
    ].join("\n"),
    sample: {
      name: "Asha",
      title: "Student Council 2026",
      status: "Live",
      dashboardUrl: "https://example.com/dashboard",
    },
  },
};

export const TEMPLATE_KEYS = Object.keys(DEFAULT_TEMPLATES) as TemplateKey[];
