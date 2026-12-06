import type { CollectionAfterChangeHook } from 'payload'

import { sendPushToUser, type PushPayload } from '../lib/push'
import { mailHtmlToText } from '../lib/sanitize'

const idOf = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value)
  if (typeof value === 'object' && value !== null) {
    return Number((value as { id: number | string }).id)
  }
  return null
}

// Fires on every message create. Pushes go to every thread participant except
// the sender and deep-link straight into the mailbox thread. Best-effort:
// failures log but never roll back the message write.
export const sendPushForMessage: CollectionAfterChangeHook = async ({
  doc,
  req,
  operation,
}) => {
  if (operation !== 'create') return

  const threadId = idOf(doc.thread)
  const senderId = idOf(doc.sender)
  if (!threadId) return

  const thread = await req.payload
    .findByID({ collection: 'threads', id: threadId, depth: 0, req })
    .catch(() => null)
  if (!thread) return

  const recipients = (Array.isArray(thread.participants) ? thread.participants : [])
    .map(idOf)
    .filter((id): id is number => id !== null && id !== senderId)
  if (!recipients.length) return

  // Signed-in senders get their profile name; guests carry senderName.
  let senderName = 'Someone'
  if (senderId) {
    const sender = await req.payload
      .findByID({ collection: 'users', id: senderId, depth: 0, req })
      .catch(() => null)
    if (sender) senderName = sender.name || sender.username || senderName
  } else if (typeof doc.senderName === 'string' && doc.senderName.trim()) {
    senderName = doc.senderName.trim()
  }

  // Body is sanitized HTML — strip tags for the lock-screen preview. The
  // sender goes in the title (the OS already brands it with the app name);
  // attachment-only mail announces the files instead of an empty preview.
  const snippet = mailHtmlToText(String(doc.body ?? '')).slice(0, 140)
  const attachments = Array.isArray(doc.attachments) ? doc.attachments.length : 0
  const message: PushPayload = {
    title: senderName,
    body: snippet
      ? snippet
      : attachments === 1
        ? 'sent you an attachment'
        : attachments > 1
          ? `sent you ${attachments} attachments`
          : 'sent you a message',
    url: `/mailbox/${threadId}`,
  }

  await Promise.all(
    recipients.map((recipientId) =>
      sendPushToUser(req.payload, recipientId, 'mail', message).catch((err) => {
        req.payload.logger.error({ err, msg: 'Push send failed', messageId: doc.id })
      }),
    ),
  )
}
