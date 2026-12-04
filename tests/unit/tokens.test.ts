import { describe, expect, it } from "vitest";
import { LOCKOUT_MS, MAX_FAILED_LOGINS, nextLockout } from "@/lib/auth/login";
import { MAX_OTP_ATTEMPTS, tokenState } from "@/lib/auth/tokens";
import { checkCsrf } from "@/lib/csrf";
import { issueFormToken, verifyFormToken } from "@/lib/voting/form-token";
import { issueVoterToken, verifyVoterToken } from "@/lib/voting/voter-token";

describe("login lockout", () => {
  it(`locks the account for 15 minutes after ${MAX_FAILED_LOGINS} failed attempts`, () => {
    const t = new Date("2026-06-01T12:00:00Z");
    expect(nextLockout(MAX_FAILED_LOGINS - 2, t)).toEqual({ failedLogins: MAX_FAILED_LOGINS - 1, lockedUntil: null });
    expect(nextLockout(MAX_FAILED_LOGINS - 1, t)).toEqual({
      failedLogins: 0,
      lockedUntil: new Date(t.getTime() + LOCKOUT_MS),
    });
  });
});

const now = new Date("2026-06-01T12:00:00Z");
const later = (ms: number) => new Date(now.getTime() + ms);

describe("tokenState (email verification, password reset, invites)", () => {
  const rec = { expiresAt: later(60_000), usedAt: null, attempts: 0 };

  it("accepts a fresh token", () => expect(tokenState(rec, now)).toBe("ok"));
  it("rejects missing tokens", () => expect(tokenState(null, now)).toBe("missing"));
  it("rejects used tokens", () => expect(tokenState({ ...rec, usedAt: now }, now)).toBe("used"));
  it("rejects expired tokens, including exactly at expiry", () => {
    expect(tokenState(rec, later(60_000))).toBe("expired");
    expect(tokenState(rec, later(120_000))).toBe("expired");
  });
  it("locks after too many wrong OTP attempts", () => {
    expect(tokenState({ ...rec, attempts: MAX_OTP_ATTEMPTS - 1 }, now)).toBe("ok");
    expect(tokenState({ ...rec, attempts: MAX_OTP_ATTEMPTS }, now)).toBe("locked");
  });
});

describe("ballot form token", () => {
  const t = now.getTime();

  it("round-trips the election id and issue time", () => {
    expect(verifyFormToken(issueFormToken("el_1", t), t + 5_000)).toEqual({ electionId: "el_1", issuedAt: t });
  });

  it("rejects tampering with the election, timestamp or signature", () => {
    const [id, ts, mac] = issueFormToken("el_1", t).split(".");
    expect(verifyFormToken(`el_2.${ts}.${mac}`, t)).toBeNull();
    expect(verifyFormToken(`${id}.${t - 60_000}.${mac}`, t)).toBeNull(); // back-dating to beat the min-time check
    expect(verifyFormToken(`${id}.${ts}.${mac!.slice(0, -2)}xx`, t)).toBeNull();
    expect(verifyFormToken("garbage", t)).toBeNull();
    expect(verifyFormToken("a.b.c.d", t)).toBeNull();
  });

  it("expires after 24 hours and rejects tokens from the future", () => {
    const token = issueFormToken("el_1", t);
    expect(verifyFormToken(token, t + 24 * 3_600_000)).not.toBeNull();
    expect(verifyFormToken(token, t + 24 * 3_600_000 + 1)).toBeNull();
    expect(verifyFormToken(issueFormToken("el_1", t + 5 * 60_000), t)).toBeNull();
  });
});

describe("voter cookie", () => {
  it("verifies its own signature and returns the anonymous id", () => {
    const token = issueVoterToken();
    expect(verifyVoterToken(token)).toBe(token.split(".")[0]);
  });

  it("gives every browser a different id", () => {
    expect(issueVoterToken()).not.toBe(issueVoterToken());
  });

  it("rejects forged, truncated and empty values", () => {
    const token = issueVoterToken();
    const [id] = token.split(".");
    expect(verifyVoterToken(`${id}.forged-signature`)).toBeNull();
    expect(verifyVoterToken(`${crypto.randomUUID()}.${token.split(".")[1]}`)).toBeNull(); // signature from another id
    expect(verifyVoterToken(id)).toBeNull();
    expect(verifyVoterToken("")).toBeNull();
    expect(verifyVoterToken(undefined)).toBeNull();
  });
});

describe("CSRF", () => {
  const base = {
    cookieToken: "tok",
    headerToken: "tok",
    origin: "http://localhost:3000",
    host: "localhost:3000",
    appUrl: "http://localhost:3000",
  };

  it("accepts a matching double-submit token from our origin", () => expect(checkCsrf(base).ok).toBe(true));
  it("accepts requests without an Origin header when the token matches", () =>
    expect(checkCsrf({ ...base, origin: null }).ok).toBe(true));
  it("rejects a missing or mismatched token", () => {
    expect(checkCsrf({ ...base, headerToken: null }).ok).toBe(false);
    expect(checkCsrf({ ...base, cookieToken: undefined }).ok).toBe(false);
    expect(checkCsrf({ ...base, headerToken: "other" }).ok).toBe(false);
  });
  it("rejects cross-origin requests even with a token", () => {
    expect(checkCsrf({ ...base, origin: "https://evil.example" }).reason).toBe("cross-origin");
    expect(checkCsrf({ ...base, origin: "not a url" }).ok).toBe(false);
  });
});
