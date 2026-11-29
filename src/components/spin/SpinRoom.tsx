'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'

import {
  endSpinRoom,
  getSpinRoom,
  inviteToSpin,
  leaveSpinRoom,
  rematchSpin,
  respondSpinInvite,
  spinBottle,
  spinChoose,
  spinNext,
  spinPrompt,
  spinResolve,
  spinSkipTurn,
  startSpin,
} from '@/actions/spin'
import { MutualInvitePicker } from '@/components/MutualInvitePicker'
import { LIVE_EVENT, type LiveEventDetail, toast } from '@/lib/events'
import type { SpinRoomData } from '@/lib/spinRooms'
import { CUSTOM_PROMPT_MAX } from '@/lib/spin'
import type { MutualHead } from '@/lib/mutuals'

import { Avatar } from '../Avatar'
import { ProfileLink } from '../ProfileLink'
import { Spinner } from '../Spinner'
import { useChat } from '../chat/ChatProvider'
import {
  BottleIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  MicIcon,
  QuestionIcon,
  StarIcon,
  UsersIcon,
  XIcon,
} from '../icons'
import { SpinMic } from './SpinMic'

// The live Spin the Bottle circle — seated players ring the bottle, which
// rotates to point at whoever it lands on. Turn order walks the seats;
// phases (spin → pick truth/dare → prompt → resolve) are derived from the
// game state. Room state refreshes on spin:* LIVE_EVENTs pushed over the
// app-wide socket; own mutations apply the room the action returns.
export function SpinRoom({
  initial,
  mutuals,
  viewerId,
}: {
  initial: SpinRoomData
  mutuals: MutualHead[]
  viewerId: number
}) {
  const router = useRouter()
  const chat = useChat()
  const [room, setRoomState] = useState(initial)
  // User ids currently holding the mic — reported by SpinMic (LiveKit).
  const [micIds, setMicIds] = useState<number[]>([])
  const [pending, startTransition] = useTransition()
  const [actBusy, setActBusy] = useState(false)
  const [customText, setCustomText] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // The bottle — seat i sits at angle (i/N)·360° clockwise from the top, and
  // the icon points up at 0°, so landing on a seat means rotating to its
  // angle. Three-plus extra turns make it read as a real spin. The angle
  // updates inside setRoom (an async callback, not render) — every state
  // change in the room flows through it. When the target clears (next
  // spin), the bottle stays put until it lands again.
  const [bottleAngle, setBottleAngle] = useState(() => {
    const tgt = initial.game.target
    if (!tgt || initial.game.players.length === 0) return 0
    const idx = initial.game.players.findIndex((p) => p.user.id === tgt.id)
    return idx === -1 ? 0 : (idx / initial.game.players.length) * 360
  })

  const setRoom = useCallback((r: SpinRoomData) => {
    setRoomState(r)
    setActBusy(false)
    const tgt = r.game.target
    if (!tgt || r.game.players.length === 0) return
    const idx = r.game.players.findIndex((p) => p.user.id === tgt.id)
    if (idx === -1) return
    const dest = (idx / r.game.players.length) * 360
    setBottleAngle((prev) => prev + 1080 + (((dest - prev) % 360) + 360) % 360)
  }, [])

  // Debounced — one room write fans out several live events, and own
  // mutations already apply the room their action returned.
  const refresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current)
    refreshTimer.current = setTimeout(() => {
      getSpinRoom(initial.id)
        .then((r) => {
          if (r) setRoom(r)
          // Lost access — let the server re-render this route, which swaps
          // the room for the ask-to-join gate.
          else router.refresh()
        })
        .catch(() => {})
    }, 250)
  }, [initial.id, setRoom, router])

  useEffect(
    () => () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current)
    },
    [],
  )

  // Re-verify on mount — a router-cache/bfcache render can carry room data
  // the viewer no longer has rights to (e.g. they left on another tab).
  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const onLive = (e: Event) => {
      const detail = (e as CustomEvent<LiveEventDetail>).detail
      // A knock arrives as spin:request (host-targeted) — it changes the
      // host-visible "Asking to join" list, so it refreshes the room too.
      if (
        (detail?.type === 'spin:update' || detail?.type === 'spin:request') &&
        detail.roomId === initial.id
      )
        refresh()
    }
    window.addEventListener(LIVE_EVENT, onLive)
    return () => window.removeEventListener(LIVE_EVENT, onLive)
  }, [initial.id, refresh])

  const isHost = room.hostId === viewerId
  const isMember = room.members.some((m) => m.id === viewerId)
  const isInvitee = room.invites.some((i) => i.user.id === viewerId)
  const ended = room.status === 'ended'
  const game = room.game
  const playing = game.state === 'playing'
  const finished = game.state === 'finished'
  const me = game.players.find((p) => p.user.id === viewerId) ?? null
  const mySpin = playing && game.phase === 'spinning' && me?.isTurn === true
  const myChoice = playing && game.phase === 'choosing' && me?.isTarget === true
  const myPromptTurn = playing && game.phase === 'prompting' && me?.isTurn === true
  const myResolve = playing && game.phase === 'performing' && me?.isTarget === true
  const turnOwner = game.players.find((p) => p.isTurn) ?? null
  // The seat after the current spinner — they (or the host) advance the game
  // once the exchange resolves, matching the server's nextSeat rule.
  const nextOwner = useMemo(() => {
    const n = game.players.length
    if (n === 0) return null
    return game.players[(game.turnSeat + 1) % n] ?? null
  }, [game.players, game.turnSeat])

  const act = useCallback(
    (promise: Promise<{ ok: true; room?: SpinRoomData } | { ok: false; error: string }>) => {
      startTransition(async () => {
        const res = await promise
        if (!res.ok) {
          toast(res.error)
          refresh()
        } else if (res.room) setRoom(res.room)
      })
    },
    [setRoom, refresh],
  )

  // One-tap game buttons (spin/choose/resolve) — a short busy window avoids
  // double taps; on error the circle may have moved on, so resync.
  const tap = (promise: ReturnType<typeof spinBottle>) => {
    if (actBusy) return
    setActBusy(true)
    startTransition(async () => {
      const res = await promise
      setActBusy(false)
      if (!res.ok) {
        toast(res.error)
        refresh()
      } else if (res.room) {
        setRoom(res.room)
      }
    })
  }

  const callPrompt = (text?: string) => {
    act(spinPrompt(room.id, text))
    setCustomText('')
  }

  const leave = () => {
    if (isHost && !window.confirm('Leaving ends the room for everyone. End it?')) return
    startTransition(async () => {
      const res = isHost ? await endSpinRoom(room.id) : await leaveSpinRoom(room.id)
      if (!res.ok) {
        toast(res.error)
        return
      }
      router.push('/hangouts/spin')
    })
  }

  const respond = (accept: boolean) => {
    startTransition(async () => {
      let res = await respondSpinInvite(room.id, accept)
      if (!res.ok && accept && res.busyHangout) {
        const where = res.busyHangout.name ? `“${res.busyHangout.name}”` : 'another hangout'
        if (window.confirm(`You're already in ${where}. Leave it and join this circle?`)) {
          res = await respondSpinInvite(room.id, accept, true)
        }
      }
      if (!res.ok) {
        toast(res.error)
        return
      }
      if (!accept) router.push('/hangouts/spin')
      else if (res.room) setRoom(res.room)
    })
  }

  const onlineIds = useMemo(() => new Set(chat?.online.map((u) => u.id) ?? []), [chat?.online])

  const onSpeakers = useCallback((ids: number[]) => setMicIds(ids), [])

  const firstName = (h: MutualHead | null | undefined) => h?.name.split(' ')[0] ?? 'Someone'

  const ticker = !playing
    ? null
    : game.phase === 'spinning'
      ? turnOwner
        ? `${turnOwner.user.name} is spinning the bottle…`
        : 'Waiting for the next spin.'
      : game.phase === 'choosing'
        ? `The bottle pointed at ${firstName(game.target)} — picking truth or dare.`
        : game.phase === 'prompting'
          ? `${firstName(turnOwner?.user)} is preparing a ${game.choice ?? 'prompt'} for ${firstName(game.target)}…`
          : game.phase === 'performing'
            ? `${firstName(game.target)} is on the spot.`
            : 'The exchange is settled — bottle moves on.'

  // Invited but not yet a member — gate the room behind the invite.
  if (!isMember && isInvitee) {
    const inviter = room.invites.find((i) => i.user.id === viewerId)?.invitedBy ?? null
    return (
      // Fill the content area between the top nav (pt-24) and bottom dock
      // (pb-28) so the invite card lands dead-center, not just near the top.
      <div className="flex min-h-[calc(100dvh-13rem)] items-center justify-center">
        <div className="glass w-full max-w-md overflow-hidden rounded-3xl p-0 text-center">
          <div className="relative bg-gradient-to-br from-cyan-500 via-sky-700 to-indigo-950 px-6 py-8 text-white">
            <span
              aria-hidden
              className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
            />
            <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/40 backdrop-blur-sm">
              <BottleIcon className="h-8 w-8 rotate-[30deg]" />
            </span>
          </div>
          <div className="p-6">
            <h1 className="text-xl font-bold tracking-tight">{room.name}</h1>
            <p className="mt-1 text-sm text-neutral-500">
              {inviter ? `${inviter.name} invited you` : "You've been invited"} — join to play.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => respond(false)}
                className="rounded-full bg-black/5 px-5 py-2 text-sm font-semibold text-neutral-600 transition hover:bg-black/10 disabled:opacity-60 dark:bg-white/10 dark:text-neutral-300"
              >
                Decline
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => respond(true)}
                className="btn-primary flex items-center gap-2 rounded-full px-5 py-2 text-sm"
              >
                {pending && <Spinner className="h-4 w-4" />}
                Join circle
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div>
      {/* Header — gradient hero matching the lobby and invite card */}
      <header className="bleed-x relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-500 via-sky-700 to-indigo-950 p-4 text-white shadow-lg shadow-sky-900/25 sm:p-5">
        <span
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:radial-gradient(ellipse_at_top_left,black_30%,transparent_80%)]"
        />
        <BottleIcon
          aria-hidden
          className="absolute right-5 top-4 h-5 w-5 rotate-[30deg] text-white/25"
        />
        <BottleIcon
          aria-hidden
          className="absolute bottom-4 right-16 h-4 w-4 -rotate-45 text-white/20"
        />
        <div className="relative flex items-center gap-3.5">
          <Link
            href="/hangouts/spin"
            aria-label="Back to Spin the Bottle"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur-sm transition hover:bg-white/25"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </Link>
          {room.host ? (
            <ProfileLink username={room.host.username} className="shrink-0">
              <Avatar src={room.host.avatarUrl} name={room.host.name} size="md" />
            </ProfileLink>
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/40 backdrop-blur-sm">
              <BottleIcon className="h-5 w-5 rotate-[30deg]" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <span className="truncate">{room.name}</span>
              {playing && (
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-red-200 ring-1 ring-red-300/40">
                  <span className="h-1 w-1 animate-pulse rounded-full bg-red-400" />
                  Game {game.round}
                </span>
              )}
            </h1>
            <p className="flex items-center gap-1 text-xs text-white/75">
              <UsersIcon className="h-3 w-3" />
              {room.members.length} {room.members.length === 1 ? 'player' : 'players'}
              {room.host?.name ? ` · hosted by ${room.host.name}` : ''}
            </p>
          </div>
          {isMember && !ended && (
            <button
              type="button"
              onClick={leave}
              disabled={pending}
              className="shrink-0 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white ring-1 ring-white/30 backdrop-blur-sm transition hover:bg-white/25 disabled:opacity-60"
            >
              {isHost ? 'End room' : 'Leave'}
            </button>
          )}
        </div>
      </header>

      {/* Members */}
      <section className="glass bleed-x mb-4 rounded-3xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
            In the circle
          </p>
          {isMember && !ended && (
            <MutualInvitePicker
              members={room.members}
              invitees={room.invites.map((i) => i.user)}
              mutuals={mutuals}
              onInvite={async (id) => {
                const res = await inviteToSpin(room.id, [id])
                if (res.ok && res.room) setRoom(res.room)
                return res
              }}
            />
          )}
        </div>
        {/* Join requests — members who knocked while the door was shut.
            Letting them in goes through the normal invite path. */}
        {isHost && !ended && (room.requests ?? []).length > 0 && (
          <div className="mb-3 rounded-2xl bg-black/[0.04] p-3 dark:bg-white/5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
              Asking to join
            </p>
            <ul className="flex flex-col gap-2">
              {(room.requests ?? []).map((r) => (
                <li key={r.id} className="flex items-center gap-2.5">
                  <ProfileLink username={r.username} className="shrink-0">
                    <Avatar src={r.avatarUrl} name={r.name} size="sm" />
                  </ProfileLink>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => act(inviteToSpin(room.id, [r.id]))}
                    className="btn-primary shrink-0 rounded-full px-3.5 py-1.5 text-xs"
                  >
                    Let in
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {room.members.map((m) => (
            <div key={m.id} className="flex flex-col items-center gap-1">
              <ProfileLink username={m.username} className="relative">
                <Avatar src={m.avatarUrl} name={m.name} size="md" />
                {m.id === room.hostId ? (
                  <span
                    title="Host"
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-amber-950 ring-2 ring-white dark:ring-neutral-900"
                  >
                    <StarIcon className="h-2.5 w-2.5" />
                  </span>
                ) : m.id !== viewerId ? (
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-neutral-900 ${
                      onlineIds.has(m.id) ? 'bg-emerald-500' : 'bg-neutral-300'
                    }`}
                  />
                ) : null}
                {micIds.includes(m.id) && (
                  <span
                    title="On the mic"
                    className="absolute -bottom-0.5 -left-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-neutral-900"
                  >
                    <MicIcon className="h-2.5 w-2.5" />
                  </span>
                )}
              </ProfileLink>
              <span className="max-w-16 truncate text-[11px] text-neutral-600 dark:text-neutral-300">
                {m.name.split(' ')[0]}
                {m.id === room.hostId ? ' · host' : ''}
              </span>
            </div>
          ))}
          {room.invites.map((i) => (
            <div key={i.user.id} className="flex flex-col items-center gap-1 opacity-60">
              <ProfileLink
                username={i.user.username}
                className="rounded-full border-2 border-dashed border-neutral-300 p-0.5 dark:border-neutral-600"
              >
                <Avatar src={i.user.avatarUrl} name={i.user.name} size="md" />
              </ProfileLink>
              <span className="max-w-16 truncate text-[11px] text-neutral-500">
                {i.user.name.split(' ')[0]} · invited
              </span>
            </div>
          ))}
        </div>
      </section>

      {ended && (
        <div className="glass bleed-x mb-4 rounded-2xl px-4 py-3 text-center text-sm font-medium text-neutral-500">
          This room has ended.
        </div>
      )}

      {/* The circle — dark panel holding the seated players and the bottle */}
      <section className="relative mb-4 overflow-hidden rounded-3xl bg-neutral-950 text-white shadow-xl shadow-black/25 ring-1 ring-white/10">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/4 h-48 w-48 rounded-full bg-cyan-500/25 blur-3xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 right-1/4 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl"
        />

        <div className="relative px-4 pb-5 pt-5 sm:px-6">
          {game.state === 'lobby' ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <span className="relative mb-1 flex h-24 w-24 items-center justify-center rounded-full bg-white/5 ring-1 ring-white/15">
                <BottleIcon className="h-10 w-10 rotate-[30deg] text-white/40" />
              </span>
              <p className="text-sm font-medium text-white/60">
                {isHost
                  ? room.members.length >= 2
                    ? 'The circle is set — start when everyone’s in.'
                    : 'Invite a mutual to form a circle — you need at least 2 players.'
                  : 'Waiting for the host to start.'}
              </p>
              {isHost && !ended && (
                <button
                  type="button"
                  disabled={pending || room.members.length < 2}
                  onClick={() => act(startSpin(room.id))}
                  className="btn-primary mt-1 flex items-center gap-2 rounded-full px-5 py-2 text-sm disabled:opacity-50"
                >
                  {pending ? <Spinner className="h-4 w-4" /> : null}
                  Start the game
                </button>
              )}
            </div>
          ) : (
            <>
              {/* The circle — vignetted panel: seats on the rim, bottle in
                  the middle rotating to wherever it landed. */}
              <div className="relative rounded-[2rem] bg-[radial-gradient(130%_110%_at_50%_0%,rgba(14,116,144,0.25),rgba(30,58,95,0.4)_52%,rgba(8,14,32,0.7))] px-3 pb-6 pt-5 ring-1 ring-inset ring-cyan-300/15 sm:px-5">
                <div className="relative mx-auto aspect-square w-full max-w-[21rem]">
                  {/* The felt ring the bottle sits on */}
                  <span
                    aria-hidden
                    className="absolute inset-[14%] rounded-full bg-[radial-gradient(circle_at_50%_35%,rgba(34,211,238,0.12),rgba(8,47,73,0.35)_60%,rgba(2,6,23,0.5))] ring-1 ring-inset ring-cyan-200/10"
                  />

                  {/* The bottle — rotates to the landed seat; the neck is
                      the pointer. */}
                  <span
                    aria-hidden
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                  >
                    <span
                      className="block transition-transform ease-[cubic-bezier(0.15,0.8,0.2,1)] duration-[1400ms]"
                      style={{ transform: `rotate(${bottleAngle}deg)` }}
                    >
                      <svg viewBox="0 0 40 80" className="h-24 w-12 drop-shadow-lg sm:h-28 sm:w-14">
                        <rect
                          x="15"
                          y="1"
                          width="10"
                          height="7"
                          rx="2"
                          className="fill-amber-500"
                        />
                        <path
                          d="M15 8h10v9c0 2.5 8 5 8 11v42a8 8 0 0 1-8 8H15a8 8 0 0 1-8-8V28c0-6 8-8.5 8-11z"
                          className="fill-cyan-700/90"
                        />
                        <rect
                          x="11"
                          y="36"
                          width="18"
                          height="26"
                          rx="4"
                          className="fill-white/15"
                        />
                      </svg>
                    </span>
                  </span>

                  {/* Seats — even spacing around the rim. The turn holder's
                      pod pulses; the landed seat glows rose. */}
                  {game.players.map((p, i) => {
                    const rad = ((i / game.players.length) * 360 - 90) * (Math.PI / 180)
                    const left = 50 + 47 * Math.cos(rad)
                    const top = 50 + 47 * Math.sin(rad)
                    return (
                      <div
                        key={p.user.id}
                        className="absolute flex flex-col items-center"
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                      >
                        <ProfileLink username={p.user.username} className="relative">
                          <Avatar src={p.user.avatarUrl} name={p.user.name} size="md" />
                          {p.isTurn && playing && (
                            <span className="absolute -inset-0.5 animate-pulse rounded-full ring-2 ring-cyan-400" />
                          )}
                          {p.isTarget && playing && (
                            <span className="absolute -inset-0.5 rounded-full ring-2 ring-rose-400" />
                          )}
                          {p.user.id === room.hostId && (
                            <span
                              title="Host"
                              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-amber-950 ring-2 ring-cyan-950/60"
                            >
                              <StarIcon className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </ProfileLink>
                        <span
                          className={`mt-1 max-w-16 truncate text-[11px] ${
                            p.isTarget && playing
                              ? 'font-semibold text-rose-300'
                              : p.isTurn && playing
                                ? 'font-semibold text-cyan-300'
                                : 'text-white/65'
                          }`}
                        >
                          {p.user.name.split(' ')[0]}
                        </span>
                      </div>
                    )
                  })}
                </div>

                {/* Under the circle — the phase card and action buttons */}
                <div className="mt-5 flex flex-col items-center gap-3">
                  {finished ? (
                    <>
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-400/15 ring-1 ring-cyan-300/40">
                        <BottleIcon className="h-8 w-8 rotate-[30deg] text-cyan-300" />
                      </span>
                      <p className="text-center text-sm font-semibold text-white">
                        The bottle rests — not enough players left to keep spinning.
                      </p>
                      {isHost && !ended && (
                        <button
                          type="button"
                          disabled={pending || room.members.length < 2}
                          onClick={() => act(rematchSpin(room.id))}
                          className="btn-primary flex items-center gap-2 rounded-full px-5 py-2 text-sm disabled:opacity-50"
                        >
                          {pending ? <Spinner className="h-4 w-4" /> : null}
                          Spin again
                        </button>
                      )}
                    </>
                  ) : game.phase === 'spinning' ? (
                    mySpin ? (
                      <button
                        type="button"
                        disabled={actBusy || pending}
                        onClick={() => tap(spinBottle(room.id))}
                        className="btn-primary flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold disabled:opacity-50"
                      >
                        {actBusy ? <Spinner className="h-4 w-4" /> : null}
                        Spin the bottle
                      </button>
                    ) : (
                      <div className="flex flex-col items-center gap-2.5">
                        <p className="text-center text-sm font-medium text-white/60">
                          {turnOwner
                            ? `${turnOwner.user.name} is spinning the bottle…`
                            : 'Waiting for the next spin.'}
                        </p>
                        {isHost && turnOwner && turnOwner.user.id !== viewerId && (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => act(spinSkipTurn(room.id))}
                            className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/70 ring-1 ring-white/15 transition hover:bg-white/15 disabled:opacity-50"
                          >
                            Skip {turnOwner.user.name.split(' ')[0]}’s turn
                          </button>
                        )}
                      </div>
                    )
                  ) : game.phase === 'choosing' ? (
                    myChoice ? (
                      <div className="flex flex-col items-center gap-2.5">
                        <p className="text-center text-sm font-semibold text-white">
                          The bottle picked you — truth or dare?
                        </p>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={actBusy || pending}
                            onClick={() => tap(spinChoose(room.id, 'truth'))}
                            className="flex items-center gap-1.5 rounded-full bg-sky-500/20 px-5 py-2 text-sm font-bold text-sky-200 ring-1 ring-sky-400/40 transition hover:bg-sky-500/30 disabled:opacity-50"
                          >
                            <QuestionIcon className="h-4 w-4" />
                            Truth
                          </button>
                          <button
                            type="button"
                            disabled={actBusy || pending}
                            onClick={() => tap(spinChoose(room.id, 'dare'))}
                            className="flex items-center gap-1.5 rounded-full bg-rose-500/20 px-5 py-2 text-sm font-bold text-rose-200 ring-1 ring-rose-400/40 transition hover:bg-rose-500/30 disabled:opacity-50"
                          >
                            <BottleIcon className="h-4 w-4" />
                            Dare
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-center text-sm font-medium text-white/60">
                        The bottle pointed at {firstName(game.target)} — they’re picking truth or
                        dare.
                      </p>
                    )
                  ) : game.phase === 'prompting' ? (
                    myPromptTurn ? (
                      <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
                        <p className="text-center text-sm font-semibold text-white">
                          Give {firstName(game.target)} a {game.choice ?? 'prompt'} — write one or
                          draw from the deck.
                        </p>
                        <div className="flex w-full gap-2">
                          <input
                            value={customText}
                            onChange={(e) => setCustomText(e.target.value)}
                            maxLength={CUSTOM_PROMPT_MAX}
                            placeholder={`Your ${game.choice ?? 'truth'} here…`}
                            className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2 text-sm text-white outline-none ring-1 ring-white/15 placeholder:text-white/35 focus:ring-cyan-400/60"
                          />
                          <button
                            type="button"
                            disabled={pending || !customText.trim()}
                            onClick={() => callPrompt(customText)}
                            className="btn-primary shrink-0 rounded-full px-4 py-2 text-sm disabled:opacity-50"
                          >
                            Send
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => callPrompt()}
                          className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white/80 ring-1 ring-white/15 transition hover:bg-white/15 disabled:opacity-50"
                        >
                          Draw from the deck
                        </button>
                      </div>
                    ) : (
                      <p className="text-center text-sm font-medium text-white/60">
                        {firstName(turnOwner?.user)} is preparing a {game.choice ?? 'prompt'} for{' '}
                        {firstName(game.target)}…
                      </p>
                    )
                  ) : (
                    <>
                      {/* The prompt card — the truth question or dare the
                          landed player has to perform. */}
                      <div className="w-full max-w-md rounded-3xl bg-white/[0.06] px-5 py-5 text-center ring-1 ring-white/10">
                        <p
                          className={`text-[10px] font-bold uppercase tracking-widest ${
                            game.prompt?.kind === 'dare' ? 'text-rose-300/70' : 'text-sky-300/70'
                          }`}
                        >
                          {game.prompt?.kind === 'dare' ? 'Dare' : 'Truth'} for{' '}
                          {firstName(game.target)}
                        </p>
                        <p className="mt-1.5 text-lg font-bold leading-snug text-white">
                          {game.prompt?.text}
                        </p>
                        {game.prompt?.by && (
                          <p className="mt-1 text-[11px] text-white/40">
                            {game.prompt.source === 'custom' ? 'written' : 'drawn'} by{' '}
                            {game.prompt.by.name.split(' ')[0]}
                          </p>
                        )}
                      </div>
                      {game.phase === 'performing' ? (
                        myResolve ? (
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              disabled={actBusy || pending}
                              onClick={() => tap(spinResolve(room.id, 'done'))}
                              className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-5 py-2 text-sm font-bold text-emerald-200 ring-1 ring-emerald-400/40 transition hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              <CheckIcon className="h-4 w-4" />
                              Did it
                            </button>
                            <button
                              type="button"
                              disabled={actBusy || pending}
                              onClick={() => tap(spinResolve(room.id, 'pass'))}
                              className="flex items-center gap-1.5 rounded-full bg-white/10 px-5 py-2 text-sm font-bold text-white/80 ring-1 ring-white/20 transition hover:bg-white/15 disabled:opacity-50"
                            >
                              <XIcon className="h-4 w-4" />
                              Pass
                            </button>
                          </div>
                        ) : (
                          <p className="rounded-full bg-black/40 px-3.5 py-1.5 text-center text-xs font-medium text-white/60 ring-1 ring-white/10">
                            {firstName(game.target)} is on the spot — did they do it?
                          </p>
                        )
                      ) : (
                        <>
                          <p className="rounded-full bg-cyan-500/20 px-3.5 py-1.5 text-center text-xs font-medium text-cyan-200 ring-1 ring-cyan-400/40">
                            {game.outcome === 'done'
                              ? `${firstName(game.target)} did it!`
                              : `${firstName(game.target)} passed on that one.`}
                          </p>
                          {(nextOwner?.user.id === viewerId || isHost) && (
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => act(spinNext(room.id))}
                              className="btn-primary flex items-center gap-2 rounded-full px-5 py-2 text-sm disabled:opacity-50"
                            >
                              {pending ? <Spinner className="h-4 w-4" /> : null}
                              {nextOwner?.user.id === viewerId
                                ? 'Your spin — hand the bottle over'
                                : 'Next spin'}
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Spectator note — members not seated this game */}
              {playing && !me && (
                <p className="mt-4 text-center text-xs text-white/40">
                  Watching this game — the next round seats you.
                </p>
              )}
            </>
          )}
        </div>

        {/* Circle bar — voice mic plus the room state line */}
        <div className="relative flex items-center justify-between gap-2 border-t border-white/10 bg-white/[0.04] px-4 py-3">
          <p className="min-w-0 flex-1 truncate text-xs text-white/50">
            {ended
              ? 'Game over.'
              : playing
                ? `Game ${game.round} · ${ticker ?? 'in play'}`
                : finished
                  ? `Game ${game.round} finished`
                  : 'Spin the Bottle · truth or dare — no winners, just laughs'}
          </p>
          {isMember && !ended && <SpinMic roomId={room.id} onSpeakers={onSpeakers} />}
        </div>
      </section>

      {/* How to play — a little rules card under the circle, tucked away by
          default; first-timers can flip it open. */}
      <section className="glass bleed-x mb-4 overflow-hidden rounded-3xl">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
          aria-expanded={guideOpen}
        >
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
            <QuestionIcon className="h-3.5 w-3.5" />
            How to play Spin the Bottle
          </p>
          <ChevronDownIcon
            className={`h-4 w-4 text-neutral-400 transition-transform ${guideOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {guideOpen && (
          <ol className="flex flex-col gap-2.5 border-t border-black/5 px-4 py-3.5 text-[13px] leading-snug text-neutral-600 dark:border-white/10 dark:text-neutral-300">
            <Rule n={1}>
              Everyone sits in a circle. On your turn, <b>spin the bottle</b> — it lands on
              someone (never yourself).
            </Rule>
            <Rule n={2}>
              Whoever the bottle points at picks <b>Truth or Dare</b> — spill a secret or take the
              challenge.
            </Rule>
            <Rule n={3}>
              The spinner supplies the prompt — <b>draw one from the deck</b> or write your own.
              Keep it fun, keep it clean.
            </Rule>
            <Rule n={4}>
              The landed player <b>does it or passes</b> — then the bottle moves to the next
              seat. No winners, no elimination — just laughs.
            </Rule>
          </ol>
        )}
      </section>
    </div>
  )
}

// One numbered step in the "how to play" list.
function Rule({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/10 text-[10px] font-bold text-cyan-600">
        {n}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}
