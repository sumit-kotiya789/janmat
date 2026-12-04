import sanitizeHtml from "sanitize-html";

/**
 * Admin-edited email bodies: keep the inline-styled markup email clients need, drop scripts,
 * event handlers, iframes and non-http(s)/mailto links. {{var}} placeholders pass through untouched.
 */
export function sanitizeEmailHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      "img",
      "span",
      "div",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
      "h1",
      "h2",
      "center",
    ],
    allowedAttributes: {
      "*": ["style", "align", "width", "height", "bgcolor", "role", "cellpadding", "cellspacing", "border"],
      a: ["href", "target", "rel", "style"],
      img: ["src", "alt", "width", "height", "style"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
  });
}
