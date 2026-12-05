'use client'

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

import { getChatTicket } from '@/actions/chat'
import { LIVE_EVENT, toast } from '@/lib/events'

export interface ChatUser {
  id: number
  name: string
  username: string
  avatarUrl: string | null
}

export interface ChatMessage {
  id: number
  from: number
  body: string
  ts: number
}

export interface RoomState {
  key: string
  peer: ChatUser | null
  messages: ChatMessage[]
  peerInRoom: boolean
  peerTyping: boolean
  /** Last time the peer left (0 = they're here). Drives the "left" notice. */
  peerLeftAt: number
  /** Peer messages received while the room wasn't open. */
  unread: number
  ended: boolean
}

export interface PendingInvite {
  room: string
  from: ChatUser
}

type ChatStatus = 'disabled' | 'connecting' | 'online' | 'offline'

interface ChatContextValue {
  enabled: boolean
  status: ChatStatus
  self: ChatUser | null
  online: ChatUser[]
  rooms: Map<string, RoomState>
  incoming: PendingInvite[]
  outgoing: Map<string, ChatUser>
  activeRoom: string | null
  /** Set when a peer accepts one of our outgoing invites — drives a toast. */
  acceptedAlert: { room: string; user: ChatUser } | null
  /** Chat dropdown visibility — kept here so banners can open it app-wide. */
  menuOpen: boolean
  setMenuOpen: (open: boolean) => void
  invite: (to: number) => void
  accept: (room: string) => void
  decline: (room: string) => void
  join: (room: string) => void
  send: (room: string, body: string) => void
  typing: (room: string) => void
  leave: (room: string) => void
  openRoom: (room: string | null) => void
  clearAcceptedAlert: () => void
}

const ChatContext = createContext<ChatContextValue | null>(null)

export const useChat = () => useContext(ChatContext)

const WS_URL = process.env.NEXT_PUBLIC_CHAT_WS_URL ?? ''

// Frames queued while the socket is reconnecting are capped — a user typing
// through an outage shouldn't replay a wall of stale messages on return.
const OUTBOX_MAX = 50

// Owns the single WebSocket connection for the whole app session. Mounted in
// the (app) layout above AppNav so invites can ping the user on any page.
// All state lives in this client boundary — nothing is persisted server-side.
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const enabled = Boolean(WS_URL)

  const wsRef = useRef<WebSocket | null>(null)
  const retriesRef = useRef(0)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // One auto-expiry timer per room for the "peer is typing" flag — the wire
  // only carries "started typing", the client derives the stop.
  const typingTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  // Mutable mirrors used inside the WS handler — state values would churn
  // the connect effect's deps and force a reconnect on every change.
  const selfIdRef = useRef<number | null>(null)
  const activeRoomRef = useRef<string | null>(null)
  // Mirror of `outgoing` for the same reason — the handler reads it to tell
  // "accepted invite" apart from a plain rejoin on `joined`.
  const outgoingRef = useRef(new Map<string, ChatUser>())
  // Debounce for mutuals:refresh — a batch follow (onboarding) emits one
  // event per edge, but only one reconnect is needed.
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Set once auth:ok lands; frames sent before that would be dropped
  // server-side anyway (it ignores everything from unauthed sockets).
  const authedRef = useRef(false)
  const outboxRef = useRef<Record<string, unknown>[]>([])

  const [status, setStatus] = useState<ChatStatus>(enabled ? 'connecting' : 'disabled')
  const [self, setSelf] = useState<ChatUser | null>(null)
  const [onlineMap, setOnlineMap] = useState<Map<number, ChatUser>>(new Map())
  const [rooms, setRooms] = useState<Map<string, RoomState>>(new Map())
  const [incoming, setIncoming] = useState<PendingInvite[]>([])
  const [outgoing, setOutgoing] = useState<Map<string, ChatUser>>(new Map())
  const [activeRoom, setActiveRoom] = useState<string | null>(null)
  const [menuOpen, setMenuOpenState] = useState(false)
  const [acceptedAlert, setAcceptedAlert] = useState<{
    room: string
    user: ChatUser
  } | null>(null)

  const patchRoom = useCallback((key: string, patch: Partial<RoomState>) => {
    setRooms((prev) => {
      const room = prev.get(key)
      if (!room) return prev
      const next = new Map(prev)
      next.set(key, { ...room, ...patch })
      return next
    })
  }, [])

  // Fully sever a room on this client — list tile, unread count, and buffer
  // all go, and an open view of it backs out to the roster.
  const dropRoom = useCallback((key: string) => {
    setRooms((prev) => {
      if (!prev.has(key)) return prev
      const next = new Map(prev)
      next.delete(key)
      return next
    })
    if (activeRoomRef.current === key) {
      activeRoomRef.current = null
      setActiveRoom(null)
    }
  }, [])

  const clearTyping = useCallback(
    (key: string) => {
      const timer = typingTimersRef.current.get(key)
      if (timer) {
        clearTimeout(timer)
        typingTimersRef.current.delete(key)
      }
      patchRoom(key, { peerTyping: false })
    },
    [patchRoom],
  )

  // Latest rooms map for WS callbacks that need a synchronous peek (e.g.
  // openRoom's read watermark) — state values would stale inside handlers.
  const roomsRef = useRef(rooms)
  useEffect(() => {
    roomsRef.current = rooms
  }, [rooms])

  const send_ = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current
    if (ws?.readyState === WebSocket.OPEN && authedRef.current) {
      ws.send(JSON.stringify(payload))
      return
    }
    // Queue frames until the socket re-auths — a message typed mid-reconnect
    // should deliver, not vanish. Typing pings are dropped: they'd arrive
    // stale anyway.
    if (payload.type === 'typing') return
    const outbox = outboxRef.current
    if (outbox.length < OUTBOX_MAX) outbox.push(payload)
  }, [])

  const handleMessage = useCallback(
    (raw: MessageEvent) => {
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(String(raw.data))
      } catch {
        return
      }

      switch (msg.type) {
        case 'auth:ok': {
          retriesRef.current = 0
          authedRef.current = true
          setStatus('online')
          setSelf(msg.self as ChatUser)
          selfIdRef.current = (msg.self as ChatUser).id
          setOnlineMap(new Map((msg.online as ChatUser[]).map((u) => [u.id, u])))
          // Flush the outbox — the server has already re-added this socket to
          // its rooms by the time auth:ok arrives, so queued msgs land
          // normally.
          const queued = outboxRef.current
          outboxRef.current = []
          const ws = wsRef.current
          if (ws?.readyState === WebSocket.OPEN) {
            for (const frame of queued) ws.send(JSON.stringify(frame))
          }
          break
        }
        case 'presence:join': {
          const user = msg.user as ChatUser
          setOnlineMap((prev) => new Map(prev).set(user.id, user))
          break
        }
        case 'presence:leave': {
          const id = Number(msg.userId)
          setOnlineMap((prev) => {
            if (!prev.has(id)) return prev
            const next = new Map(prev)
            next.delete(id)
            return next
          })
          break
        }
        case 'invite': {
          const invite = { room: String(msg.room), from: msg.from as ChatUser }
          setIncoming((prev) =>
            prev.some((i) => i.room === invite.room) ? prev : [...prev, invite],
          )
          break
        }
        case 'invite:sent': {
          const room = String(msg.room)
          const next = new Map(outgoingRef.current).set(room, msg.to as ChatUser)
          outgoingRef.current = next
          setOutgoing(next)
          break
        }
        case 'invite:declined':
        case 'invite:expired':
        case 'invite:cancelled': {
          const room = String(msg.room)
          setIncoming((prev) => prev.filter((i) => i.room !== room))
          const outgoingInvite = outgoingRef.current.get(room)
          if (outgoingInvite) {
            const next = new Map(outgoingRef.current)
            next.delete(room)
            outgoingRef.current = next
            setOutgoing(next)
            // Only the inviter holds an `outgoing` entry for this room, so
            // the toast can't fire on the decliner's own echo. Prefer the
            // `by` name from the frame; fall back to who we invited.
            if (msg.type === 'invite:declined') {
              const by = (msg.by as ChatUser | undefined)?.name || outgoingInvite.name
              toast(`${by} declined your chat request`)
            }
          }
          break
        }
        case 'joined': {
          const key = String(msg.room)
          const incomingPeer = msg.peer as ChatUser | null
          setRooms((prev) => {
            const next = new Map(prev)
            const existing = next.get(key)
            // A bare {id} placeholder (peer offline) must not clobber real
            // info a previous `joined` already gave us.
            const peer = incomingPeer?.name ? incomingPeer : (existing?.peer ?? incomingPeer)
            const history = (msg.history as ChatMessage[]) ?? existing?.messages ?? []
            // History replayed on join/reconnect. The server counts peer
            // messages past our read watermark; fall back to "new-to-this-
            // buffer" for older server builds that don't send `unread`.
            const seen = new Set((existing?.messages ?? []).map((m) => m.id))
            const replayedUnread =
              typeof msg.unread === 'number'
                ? msg.unread
                : history.filter((m) => !seen.has(m.id) && m.from !== selfIdRef.current).length
            const newUnread = key === activeRoomRef.current ? 0 : replayedUnread
            next.set(key, {
              key,
              peer,
              messages: history,
              // Server reports whether the peer actually has sockets in the
              // room; default true so an older server build still works.
              peerInRoom: msg.peerIn !== false,
              peerTyping: false,
              peerLeftAt: msg.peerIn === false ? Date.now() : 0,
              unread: newUnread,
              ended: false,
            })
            return next
          })
          setIncoming((prev) => prev.filter((i) => i.room !== key))
          // `joined` for a room we still have a pending outgoing invite on =
          // the peer just accepted it. Surface an alert unless we're already
          // looking at that room. (Stale entries can't false-positive: the
          // entry is deleted here on the first join and invites die with it.)
          const acceptedBy = outgoingRef.current.get(key)
          if (acceptedBy) {
            const next = new Map(outgoingRef.current)
            next.delete(key)
            outgoingRef.current = next
            setOutgoing(next)
            if (key !== activeRoomRef.current) {
              const alertUser = incomingPeer?.name ? incomingPeer : acceptedBy
              setAcceptedAlert({ room: key, user: alertUser })
            }
          }
          break
        }
        case 'msg': {
          const key = String(msg.room)
          const viewing = key === activeRoomRef.current
          const entry: ChatMessage = {
            id: Number(msg.id),
            from: Number(msg.from),
            body: String(msg.body ?? ''),
            ts: Number(msg.ts ?? Date.now()),
          }
          const isNew = !roomsRef.current
            .get(key)
            ?.messages.some((m) => m.id === entry.id)
          setRooms((prev) => {
            const room = prev.get(key)
            if (!room || room.messages.some((m) => m.id === entry.id)) return prev
            const fromPeer = entry.from !== selfIdRef.current
            const next = new Map(prev)
            next.set(key, {
              ...room,
              messages: [...room.messages, entry],
              unread: viewing ? 0 : room.unread + (fromPeer ? 1 : 0),
            })
            return next
          })
          // Advance the server-side read watermark while the room is open so
          // a rejoin/reload doesn't recount this as unread.
          if (viewing && isNew) send_({ type: 'read', room: key, upTo: entry.id })
          // A delivered message supersedes any in-flight typing flag.
          clearTyping(key)
          break
        }
        case 'read:sync': {
          // Another of our sockets marked this room read — mirror the count
          // unless we're the one looking at it.
          const key = String(msg.room)
          if (key !== activeRoomRef.current) {
            patchRoom(key, { unread: Number(msg.unread ?? 0) })
          }
          break
        }
        case 'typing': {
          const key = String(msg.room)
          patchRoom(key, { peerTyping: true })
          const timers = typingTimersRef.current
          if (timers.has(key)) clearTimeout(timers.get(key))
          timers.set(
            key,
            setTimeout(() => clearTyping(key), 3_000),
          )
          break
        }
        case 'peer:joined': {
          patchRoom(String(msg.room), { peerInRoom: true, peerLeftAt: 0 })
          break
        }
        case 'peer:left': {
          const key = String(msg.room)
          // The server broadcasts our own `leave` back to our sockets before
          // detaching them — every tab severs the room locally, not just the
          // one the button was pressed on.
          if (Number(msg.userId) === selfIdRef.current) {
            dropRoom(key)
            break
          }
          patchRoom(key, {
            peerInRoom: false,
            peerTyping: false,
            peerLeftAt: Date.now(),
          })
          break
        }
        case 'room:ended': {
          patchRoom(String(msg.room), { ended: true, peerInRoom: false, peerTyping: false })
          break
        }
        // Server-pushed live events (relayed via chat-server's /emit) — fan
        // out as a window event so badges, feeds, and video cards refresh
        // instantly without a context dependency.
        case 'badges':
        case 'feed:new':
        case 'feed:delete':
        case 'feed:update':
        case 'video:status': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          break
        }
        case 'videoke:update': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          break
        }
        case 'videoke:invite': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'a videoke'
          toast(`${from} invited you to ${roomName} hangout`)
          break
        }
        case 'videoke:request': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'your videoke'
          toast(`${from} asked to join ${roomName} hangout`)
          break
        }
        case 'cards:update': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          break
        }
        case 'cards:invite': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'a card game'
          toast(`${from} invited you to ${roomName} hangout`)
          break
        }
        case 'cards:request': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'your card table'
          toast(`${from} asked to join ${roomName} hangout`)
          break
        }
        case 'nhie:update': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          break
        }
        case 'nhie:invite': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'a Never Have I Ever'
          toast(`${from} invited you to ${roomName} hangout`)
          break
        }
        case 'nhie:request': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'your NHIE circle'
          toast(`${from} asked to join ${roomName} hangout`)
          break
        }
        case 'spin:update': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          break
        }
        case 'spin:invite': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'a Spin the Bottle'
          toast(`${from} invited you to ${roomName} hangout`)
          break
        }
        case 'spin:request': {
          window.dispatchEvent(new CustomEvent(LIVE_EVENT, { detail: msg }))
          const from = typeof msg.from === 'string' && msg.from ? msg.from : 'Someone'
          const roomName =
            typeof msg.roomName === 'string' && msg.roomName ? msg.roomName : 'your Spin the Bottle'
          toast(`${from} asked to join ${roomName} hangout`)
          break
        }
        case 'mutuals:refresh': {
          // A follow edge involving us changed — our ticket's mutuals claim is
          // stale. Closing the socket drops into the normal reconnect path,
          // which mints a fresh ticket before re-authing.
          if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
          refreshTimerRef.current = setTimeout(() => {
            refreshTimerRef.current = null
            wsRef.current?.close()
          }, 750)
          break
        }
        case 'error': {
          // Surface server rejections (rate limit, peer went offline,
          // non-mutual) — a silently-dropped invite looks like a dead button.
          if (typeof msg.message === 'string' && msg.message) toast(msg.message)
          break
        }
      }
    },
    [patchRoom, dropRoom, clearTyping, send_],
  )

  useEffect(() => {
    const typingTimers = typingTimersRef.current
    if (!enabled) return

    // Per-run cancellation — a shared ref resets on StrictMode remount, so a
    // stale mount's in-flight ticket fetch would still open its socket and
    // every server push (toasts included) would land twice. `connecting`
    // closes the same hole inside one mount: a visibilitychange or retry
    // firing while getChatTicket is still in flight must not spawn a second
    // socket.
    let cancelled = false
    let connecting = false

    // Recursive connect-with-backoff loop — declared inside the effect so the
    // retry timeouts and the visibility handler share this exact instance.
    const connect = () => {
      if (cancelled || connecting) return
      connecting = true

      getChatTicket()
        .then(({ ticket }) => {
          connecting = false
          if (cancelled) return
          const ws = new WebSocket(WS_URL)
          wsRef.current = ws

          ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', ticket }))
          ws.onmessage = handleMessage
          ws.onclose = () => {
            if (wsRef.current === ws) wsRef.current = null
            if (cancelled) return
            authedRef.current = false
            setStatus('connecting')
            setOnlineMap(new Map())
            // Pending invites die server-side the moment we go fully offline
            // and are never replayed on reconnect — keeping them would leave
            // "Waiting…" buttons disabled and Accept banners that no-op. (If a
            // second tab kept us online, re-inviting just re-acks via
            // `invite:sent`, so clearing is safe either way.)
            outgoingRef.current = new Map()
            setOutgoing(new Map())
            setIncoming([])
            setAcceptedAlert(null)
            // Keep room buffers visible across a reconnect — the server
            // replays history on `joined`, presence repopulates on auth:ok.
            setRooms((prev) => {
              const next = new Map(prev)
              for (const [key, room] of next) {
                next.set(key, { ...room, peerInRoom: false, peerTyping: false })
              }
              return next
            })
            for (const timer of typingTimersRef.current.values()) clearTimeout(timer)
            typingTimersRef.current.clear()
            const attempt = retriesRef.current++
            // 50–100% jitter so a fleet reconnecting after a server restart
            // doesn't retry in lockstep.
            const delay = Math.min(30_000, 1_000 * 2 ** attempt) * (0.5 + Math.random() * 0.5)
            retryTimerRef.current = setTimeout(connect, delay)
          }
          ws.onerror = () => ws.close()
        })
        .catch(() => {
          connecting = false
          if (cancelled) return
          setStatus('offline')
          const attempt = retriesRef.current++
          const delay = Math.min(30_000, 1_000 * 2 ** attempt) * (0.5 + Math.random() * 0.5)
          retryTimerRef.current = setTimeout(connect, delay)
        })
    }

    connect()

    const onVisible = () => {
      // Waking the tab with a dead socket reconnects immediately instead of
      // waiting out the backoff.
      if (!document.hidden && !wsRef.current) {
        retriesRef.current = 0
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
        connect()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
      for (const timer of typingTimers.values()) clearTimeout(timer)
      typingTimers.clear()
      wsRef.current?.close()
      wsRef.current = null
      outboxRef.current = []
      authedRef.current = false
    }
  }, [enabled, handleMessage])

  const invite = useCallback((to: number) => send_({ type: 'invite', to }), [send_])
  const accept = useCallback((room: string) => send_({ type: 'accept', room }), [send_])
  const decline = useCallback(
    (room: string) => {
      // Optimistic — the server also echoes `invite:declined` back, but
      // dropping the banner now keeps Decline snappy on a slow socket.
      setIncoming((prev) => prev.filter((i) => i.room !== room))
      send_({ type: 'decline', room })
    },
    [send_],
  )
  const join = useCallback((room: string) => send_({ type: 'join', room }), [send_])
  const send = useCallback(
    (room: string, body: string) => send_({ type: 'msg', room, body }),
    [send_],
  )
  const typing = useCallback((room: string) => send_({ type: 'typing', room }), [send_])
  const leave = useCallback(
    (room: string) => {
      // Optimistic sever — the server also echoes `peer:left` back to our
      // sockets, but dropping now removes the tile/unread instantly even if
      // the frame is queued behind a reconnect.
      dropRoom(room)
      send_({ type: 'leave', room })
    },
    [dropRoom, send_],
  )
  const openRoom = useCallback(
    (room: string | null) => {
      activeRoomRef.current = room
      setActiveRoom(room)
      // Opening counts as reading — clear locally and report the watermark so
      // the server stops counting this history on later `joined` replays.
      if (room) {
        patchRoom(room, { unread: 0 })
        const lastId = roomsRef.current.get(room)?.messages.at(-1)?.id ?? 0
        if (lastId > 0) send_({ type: 'read', room, upTo: lastId })
      }
    },
    [patchRoom, send_],
  )

  // Closing the menu backs out of any open room — a hidden room would keep
  // auto-marking its messages read and the nav badge would never bump.
  const setMenuOpen = useCallback((open: boolean) => {
    if (!open) {
      activeRoomRef.current = null
      setActiveRoom(null)
    }
    setMenuOpenState(open)
  }, [])

  const clearAcceptedAlert = useCallback(() => setAcceptedAlert(null), [])

  const value: ChatContextValue = {
    enabled,
    status,
    self,
    online: [...onlineMap.values()],
    rooms,
    incoming,
    outgoing,
    activeRoom,
    acceptedAlert,
    menuOpen,
    setMenuOpen,
    invite,
    accept,
    decline,
    join,
    send,
    typing,
    leave,
    openRoom,
    clearAcceptedAlert,
  }

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}
