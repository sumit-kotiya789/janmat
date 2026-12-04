// Election-law freeze (pure, unit-tested). Sections 126 and 126A of the Representation of the People Act
// ban publishing opinion-poll and exit-poll results around polling, so admins set a window per state:
// inside it nobody can vote in that state's elections and no counts or results are shown anywhere.

export type FreezeWindow = { frozenFrom: Date | string | null; frozenUntil: Date | string | null };

/** Prisma select for the fields `isFrozen` needs, reached through an election's seat. */
export const FREEZE_SELECT = { frozenFrom: true, frozenUntil: true } as const;

export function isFrozen(w: FreezeWindow | null | undefined, now: Date = new Date()): boolean {
  if (!w?.frozenFrom || !w.frozenUntil) return false;
  const t = now.getTime();
  return t >= new Date(w.frozenFrom).getTime() && t < new Date(w.frozenUntil).getTime();
}

export const FROZEN_MESSAGE = "Voting and results are paused in this state for the election silence period.";
