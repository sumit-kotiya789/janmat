/** Same normalisation for stored search text and queries: NFC, lower case, no zero-width joiners, single spaces. */
export function normalizeSearch(s: string) {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[​-‍﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
