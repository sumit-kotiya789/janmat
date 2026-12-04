// npm run seed:admin — creates or updates the admin account from ADMIN_* env vars.
import "dotenv/config";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";
import { emailSchema, passwordSchema } from "../src/lib/validators";

async function main() {
  const name = process.env.ADMIN_NAME?.trim() || "Site Admin";
  const email = emailSchema.parse(process.env.ADMIN_EMAIL);
  const pw = passwordSchema.safeParse(process.env.ADMIN_PASSWORD);
  if (!pw.success) {
    throw new Error(`ADMIN_PASSWORD does not meet the password policy: ${pw.error.issues[0]?.message}`);
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing && existing.role === "CREATOR") {
    throw new Error(`${email} is an organiser account. Choose a different ADMIN_EMAIL.`);
  }

  const passwordHash = await hashPassword(pw.data);
  const admin = await db.user.upsert({
    where: { email },
    create: { name, email, passwordHash, role: "ADMIN", emailVerifiedAt: new Date() },
    update: {
      name,
      passwordHash,
      role: "ADMIN",
      isActive: true,
      failedLogins: 0,
      lockedUntil: null,
      emailVerifiedAt: existing?.emailVerifiedAt ?? new Date(),
      sessionVersion: { increment: 1 },
    },
  });
  await db.auditLog.create({
    data: {
      actorRole: "SYSTEM",
      action: existing ? "admin.reseeded" : "admin.seeded",
      entityType: "User",
      entityId: admin.id,
    },
  });
  console.log(`✔ Admin ${existing ? "updated" : "created"}: ${admin.email} — sign in at /admin/login`);
}

main()
  .catch((err) => {
    console.error(`✖ ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
