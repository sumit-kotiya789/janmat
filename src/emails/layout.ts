/** Branded, table-based responsive wrapper. Inline styles only — email clients ignore <style> unevenly. */
export function emailLayout(bodyHtml: string, opts: { preheader?: string; appUrl: string; siteName: string }) {
  const { preheader = "", appUrl, siteName } = opts;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${siteName}</title>
</head>
<body style="margin:0;padding:0;background:#f6f5fc;font-family:'Public Sans',Segoe UI,Helvetica,Arial,sans-serif;color:#16123a;">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5fc;padding:32px 12px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 8px 18px 8px;">
        <a href="${appUrl}" style="text-decoration:none;color:#16123a;font-size:24px;font-weight:800;letter-spacing:.5px;">
          <span style="display:inline-block;width:14px;height:14px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#5b2ee6;margin-right:8px;vertical-align:middle;"></span>${siteName}
        </a>
      </td></tr>
      <tr><td style="background:#ffffff;border-radius:16px;padding:32px 28px;border:1px solid #e4e1f3;font-size:16px;line-height:1.6;">
        ${bodyHtml}
      </td></tr>
      <tr><td style="padding:18px 8px;font-size:12px;line-height:1.5;color:#6b6790;">
        You're receiving this because of activity on your ${siteName} account.<br>
        ${siteName} runs unofficial public opinion polls for Vidhan Sabha seats. It is not connected with the Election Commission of India.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Bulletproof-ish button for email clients. */
export const emailButton = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:#5b2ee6;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px;">${label}</a>`;
