export const SITE_NAME = "Janmat";
export const SITE_TAGLINE = "Public opinion polls for every Vidhan Sabha seat";
/** Unofficial-platform notice shown in the footer, on embeds and on the about page. */
export const DISCLAIMER =
  "Unofficial public opinion platform. Not an official election and not connected with the Election Commission of India. Results reflect only the people who chose to vote here.";
/** Elections are scheduled in Indian Standard Time. */
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const MIN_CANDIDATES = 2;
export const MAX_CANDIDATES = 50;
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export const CREATOR_COOKIE = "ink_session";
export const STAFF_COOKIE = "ink_staff_session";
export const VOTER_COOKIE = "voter_token";
export const CSRF_COOKIE = "ink_csrf";
export const CSRF_HEADER = "x-csrf-token";

/**
 * Satellite imagery for the seat map (/seats): a {z}/{x}/{y} or {z}/{y}/{x} raster template. Esri World
 * Imagery needs no key; check the provider's terms before launch. src/proxy.ts allows this origin in the CSP.
 */
export const SATELLITE_TILES =
  process.env.NEXT_PUBLIC_SATELLITE_TILES ||
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const SATELLITE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_SATELLITE_ATTRIBUTION ||
  'Imagery © <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>, Maxar, Earthstar Geographics';

export const PARTY_COLORS = ["#5b2ee6", "#ffb627", "#0fa98d", "#ef6f6c", "#3b82f6", "#d946ef", "#16a34a", "#f97316"];
