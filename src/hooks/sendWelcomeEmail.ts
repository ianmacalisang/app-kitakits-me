import type { CollectionAfterChangeHook } from 'payload'

import { emailLayout, emailParagraph, escapeHtml, resolveEmailBaseUrl } from '../lib/email'

export const sendWelcomeEmail: CollectionAfterChangeHook = async ({ doc, req, operation }) => {
  if (operation !== 'create') return
  if (typeof doc?.email !== 'string' || !doc.email) return

  const brand = req.payload.email?.defaultFromName || 'Kitakits'
  const name = typeof doc.name === 'string' ? doc.name : ''
  const username = typeof doc.username === 'string' ? doc.username : ''
  const baseURL = resolveEmailBaseUrl(req)
  const safeName = escapeHtml(name)
  const safeUsername = escapeHtml(username)

  const greeting = `Hi${name ? ` ${name}` : ''}, your account is ready${
    username ? ` — your handle is @${username}` : ''
  }.`
  const steps =
    'Finish setting up your profile, share your link, and start connecting with the community.'

  try {
    await req.payload.sendEmail({
      to: doc.email,
      subject: `Welcome to ${brand}`,
      text: [
        `Welcome to ${brand}!`,
        '',
        greeting,
        steps,
        ...(baseURL ? ['', `Open ${brand}: ${baseURL}/login`] : []),
        '',
        `— The ${brand} team`,
      ].join('\n'),
      html: emailLayout({
        brand,
        baseURL,
        preheader: 'Your account is ready — set up your profile and start connecting.',
        heading: `Welcome to ${brand}${name ? `, ${name}` : ''}!`,
        body: emailParagraph(
          `Hi${safeName ? ` ${safeName}` : ''}, your account is ready${
            safeUsername ? ` — your handle is <strong>@${safeUsername}</strong>` : ''
          }. ${steps}`,
        ),
        cta: baseURL ? { href: `${baseURL}/login`, label: `Open ${brand}` } : undefined,
        fineprint: `You received this email because you created a ${brand} account.`,
      }),
    })
  } catch (err) {
    // Email delivery must never block or fail a registration.
    req.payload.logger.error({ err, msg: 'Failed to send welcome email' })
  }
}
