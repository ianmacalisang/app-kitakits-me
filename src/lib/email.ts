import type { PayloadRequest } from 'payload'

export const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

// Base URL for links embedded in transactional emails. Server actions pass the
// real request origin through req.context.baseUrl; config.serverURL
// (NEXT_PUBLIC_APP_URL) is the fallback for contexts without a request.
export const resolveEmailBaseUrl = (req?: PayloadRequest): string =>
  (typeof req?.context.baseUrl === 'string' && req.context.baseUrl) ||
  req?.payload.config.serverURL ||
  ''

// Paragraph helper — keeps call sites free of repeated inline styles.
export const emailParagraph = (html: string, opts?: { muted?: boolean }): string =>
  `<p style="margin:0 0 16px;font-size:${opts?.muted ? '14' : '15'}px;line-height:1.6;color:${
    opts?.muted ? '#525252' : '#262626'
  }">${html}</p>`

export interface EmailLayoutOptions {
  /** Brand/app name shown in the header and footer. */
  brand: string
  /** Resolves the logo <img> URL and is forwarded to CTA/fallback links. */
  baseURL?: string
  /** Inbox preview snippet — hidden inside the message body. */
  preheader: string
  heading: string
  /** HTML content of the card; the only option that is NOT escaped. */
  body: string
  cta?: { href: string; label: string }
  /** Small-print reason line in the footer ("You received this because…"). */
  fineprint?: string
}

// Shared shell for transactional emails: hidden preheader, centered card on a
// light canvas, dark logo tile + wordmark up top, charcoal CTA, muted footer.
// Every option is escaped except `body`, which is HTML by contract — callers
// escape their own interpolations inside it.
export const emailLayout = ({
  brand,
  baseURL,
  preheader,
  heading,
  body,
  cta,
  fineprint,
}: EmailLayoutOptions): string => {
  const safeBrand = escapeHtml(brand)
  const logoImg = baseURL
    ? `<img src="${escapeHtml(baseURL)}/icons/icon-192.png" width="36" height="36" alt="${safeBrand}" style="display:inline-block;vertical-align:middle;border-radius:9px" />`
    : ''
  const ctaBlock = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px auto 4px">
        <tr>
          <td align="center" style="border-radius:12px;background:#141414">
            <a href="${escapeHtml(cta.href)}" style="display:inline-block;padding:13px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(cta.label)}</a>
          </td>
        </tr>
      </table>`
    : ''

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5">
    <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">
      ${escapeHtml(preheader)}${'&zwnj;&nbsp;'.repeat(24)}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5">
      <tr>
        <td align="center" style="padding:40px 16px;font-family:'Poppins','Segoe UI','Helvetica Neue',Arial,sans-serif">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
            <tr>
              <td align="center" style="padding:0 0 20px">
                ${logoImg}<span style="display:inline-block;vertical-align:middle;${
                  logoImg ? 'margin-left:10px;' : ''
                }font-size:17px;font-weight:600;letter-spacing:-0.01em;color:#141414">${safeBrand}</span>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;border:1px solid #e5e5e7;border-radius:16px;padding:32px">
                <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;letter-spacing:-0.01em;color:#141414">${escapeHtml(
                  heading,
                )}</h1>
                ${body}
                ${ctaBlock}
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:24px 16px 0;font-size:12px;line-height:1.6;color:#a3a3a3">
                ${fineprint ? `${escapeHtml(fineprint)}<br />` : ''}${safeBrand} &mdash; a minimal social network.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}
