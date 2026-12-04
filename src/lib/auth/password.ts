import { hash, verify } from "@node-rs/argon2";

// Argon2id (the library default) with OWASP's recommended minimum: 19 MiB, 2 iterations, 1 lane.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

// Verified against when the account doesn't exist, so response time doesn't reveal which emails are registered.
let dummyHash: Promise<string> | undefined;

export function hashPassword(password: string) {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string | null | undefined, password: string) {
  try {
    return await verify(passwordHash ?? (await (dummyHash ??= hash("not-a-real-password-1", OPTIONS))), password).then(
      (ok) => ok && Boolean(passwordHash),
    );
  } catch {
    return false;
  }
}
