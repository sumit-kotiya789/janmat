export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** `{{var}}` → HTML-escaped, `{{{var}}}` → raw. Unknown variables render as empty strings. */
export function interpolate(template: string, vars: Record<string, string | number>, escape = true) {
  return template
    .replace(/\{\{\{\s*(\w+)\s*\}\}\}/g, (_, k: string) => String(vars[k] ?? ""))
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => {
      const v = String(vars[k] ?? "");
      return escape ? escapeHtml(v) : v;
    });
}

/** Plain-text alternative for clients that don't render HTML. Keeps link targets. */
export function htmlToText(html: string) {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, (_, href: string, label: string) => `${label} (${href})`)
    .replace(/<(br|\/p|\/h1|\/li|\/div|\/tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}
