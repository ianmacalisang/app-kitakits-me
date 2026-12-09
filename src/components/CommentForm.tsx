import { useRef, useState, useTransition } from 'react'

import { createComment } from '@/actions/comments'
import { getChatMutuals } from '@/actions/chat'
import { MENTION_RE } from '@/lib/mentions'
import type { MutualHead } from '@/lib/mutuals'

import { Avatar } from './Avatar'
import { Spinner } from './Spinner'

// One fetch covers essentially every roster — same cap the tag sheet uses.
const ROSTER_LIMIT = 200
const MAX_SUGGESTIONS = 6

// The mention being typed at the caret — `@` preceded by start-of-text or a
// non-word char, followed only by username characters up to the caret.
// Anything else (emails, `@` mid-word) isn't a mention.
const mentionAt = (
  value: string,
  caret: number,
): { start: number; caret: number; query: string } | null => {
  const before = value.slice(0, caret)
  const at = before.lastIndexOf('@')
  if (at === -1 || (at > 0 && /[\w@]/.test(before[at - 1]))) return null
  const query = before.slice(at + 1)
  if (!/^[a-zA-Z0-9_]{0,30}$/.test(query)) return null
  return { start: at, caret, query }
}

// Text spans that look like mentions.
const mentionRanges = (value: string) =>
  [...value.matchAll(MENTION_RE)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    username: m[1] ?? '',
  }))

export function CommentForm({
  postId,
  parentId,
  replyToId,
  placeholder = 'Write a comment…',
  onSubmittedAction,
  className = '',
}: {
  postId: number
  parentId?: number
  // The specific comment answered — set when replying to a reply, which
  // still parents under the thread root but notifies that reply's author.
  replyToId?: number
  placeholder?: string
  onSubmittedAction: () => void
  className?: string
}) {
  const [content, setContent] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)

  // Active @-mention token + lazy-loaded mutual roster for suggestions.
  const [mention, setMention] = useState<{ start: number; caret: number; query: string } | null>(
    null,
  )
  const [mutuals, setMutuals] = useState<MutualHead[] | null>(null)
  const [highlight, setHighlight] = useState(0)
  // Escape dismissal is scoped to the token's start index — otherwise the
  // next keystroke or caret move inside the same token would just reopen
  // the picker. Leaving the token (or starting a new '@') clears it.
  const [dismissed, setDismissed] = useState<number | null>(null)
  // Usernames inserted via the picker — their `@username` spans are
  // committed entities (Facebook-style): the caret can't split one and
  // Backspace/Delete removes it whole. Text typed to look like a mention
  // stays plain editable text.
  const pickedRef = useRef<Set<string>>(new Set())

  const committedRanges = (value: string) =>
    mentionRanges(value).filter((r) => pickedRef.current.has(r.username))

  // Typing resets the highlight; a caret move alone (onSelect, also fired by
  // the picker's arrow keys) just re-evaluates whether a mention is active.
  const track = (value: string, caret: number, resetHighlight = true) => {
    const raw = mentionAt(value, caret)
    if (raw === null) setDismissed(null)
    // A committed token under the caret isn't a query — the picker only
    // assists tokens still being typed.
    const committed =
      raw !== null && committedRanges(value).some((r) => r.start === raw.start)
    const next = raw && !committed && raw.start !== dismissed ? raw : null
    setMention(next)
    if (resetHighlight) setHighlight(0)
    // The roster loads on first '@' — after that the picker filters
    // client-side, so typing costs no extra requests.
    if (next && mutuals === null) {
      getChatMutuals(1, ROSTER_LIMIT)
        .then((res) => setMutuals(res.items))
        .catch(() => setMutuals([]))
    }
  }

  const q = mention?.query.toLowerCase() ?? ''
  const suggestions = (mutuals ?? [])
    .filter(
      (m) => !q || m.name.toLowerCase().includes(q) || m.username.toLowerCase().includes(q),
    )
    .slice(0, MAX_SUGGESTIONS)
  const open = mention !== null && (mutuals === null || suggestions.length > 0)

  const pick = (user: MutualHead) => {
    if (!mention) return
    pickedRef.current.add(user.username)
    const next = `${content.slice(0, mention.start)}@${user.username} ${content.slice(mention.caret)}`
    const pos = mention.start + user.username.length + 2
    setContent(next)
    setMention(null)
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.setSelectionRange(pos, pos)
    })
  }

  const removeMention = (range: { start: number; end: number }) => {
    setContent(content.slice(0, range.start) + content.slice(range.end))
    setMention(null)
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.setSelectionRange(range.start, range.start)
    })
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Atomic delete: Backspace right after a committed mention (or Delete
    // right before one) removes the whole token in one press. Typed
    // queries aren't committed, so Backspace edits them normally.
    const el = e.currentTarget
    const collapsed = el.selectionStart === el.selectionEnd
    if (collapsed && (e.key === 'Backspace' || e.key === 'Delete')) {
      const caret = el.selectionStart ?? 0
      const range = committedRanges(content).find((r) =>
        e.key === 'Backspace' ? r.end === caret : r.start === caret,
      )
      if (range) {
        e.preventDefault()
        removeMention(range)
        return
      }
    }
    if (!open) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggestions.length === 0) return
      e.preventDefault()
      setHighlight((h) =>
        e.key === 'ArrowDown'
          ? (h + 1) % suggestions.length
          : (h - 1 + suggestions.length) % suggestions.length,
      )
    } else if ((e.key === 'Enter' || e.key === 'Tab') && suggestions.length > 0) {
      e.preventDefault()
      pick(suggestions[Math.min(highlight, suggestions.length - 1)])
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setDismissed(mention?.start ?? null)
      setMention(null)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim()) return
    startTransition(async () => {
      const result = await createComment(postId, content, parentId, replyToId)
      if (result.error) {
        setError(result.error)
      } else {
        setContent('')
        setError(null)
        setMention(null)
        onSubmittedAction()
      }
    })
  }

  return (
    <div className={`relative ${className}`}>
      {open && (
        <div className="absolute bottom-full left-0 right-0 z-10 mb-2 overflow-hidden rounded-2xl border border-neutral-200/60 bg-white/95 shadow-lg backdrop-blur-sm">
          {mutuals === null ? (
            <div className="flex items-center justify-center px-4 py-3">
              <Spinner />
            </div>
          ) : (
            <ul className="max-h-56 overflow-y-auto py-1">
              {suggestions.map((user, i) => (
                <li key={user.id}>
                  <button
                    type="button"
                    // mousedown so the pick lands before the input blurs.
                    onMouseDown={(e) => {
                      e.preventDefault()
                      pick(user)
                    }}
                    onMouseEnter={() => setHighlight(i)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                      i === highlight ? 'bg-accent-500/10' : ''
                    }`}
                  >
                    <Avatar src={user.avatarUrl} name={user.name} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{user.name}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        @{user.username}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          ref={inputRef}
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            track(e.target.value, e.target.selectionStart ?? e.target.value.length)
          }}
          onSelect={(e) => {
            const el = e.currentTarget
            const start = el.selectionStart ?? 0
            // Committed mentions are atomic: a collapsed caret landing
            // inside one selects the whole token — the next keypress
            // replaces it wholesale.
            if (start === el.selectionEnd) {
              const range = committedRanges(content).find(
                (r) => start > r.start && start < r.end,
              )
              if (range) {
                el.setSelectionRange(range.start, range.end)
                return
              }
            }
            track(content, start, false)
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => setMention(null)}
          placeholder={placeholder}
          enterKeyHint="send"
          maxLength={1000}
          className="w-full rounded-full border border-neutral-200/60 bg-white/60 px-4 py-2 text-sm outline-none backdrop-blur-sm transition-all placeholder:text-neutral-400 focus:border-accent-400 focus:bg-white/80 focus:ring-4 focus:ring-accent-500/10"
        />
        <button
          type="submit"
          disabled={pending || !content.trim()}
          className="btn-primary shrink-0 rounded-full px-4 py-2 text-sm"
        >
          Post
        </button>
      </form>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
