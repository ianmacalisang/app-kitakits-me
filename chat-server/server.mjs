/**
 * Kitakits ephemeral chat — standalone WebSocket service.
 *
 * Holds ALL chat state in process memory: presence, pending invites, room
 * membership, and a small per-room replay buffer. Nothing touches a database —
 * clients authenticate with a short-lived signed "chat ticket" minted by the
 * main app's getChatTicket() server action (HS256 JWT carrying the user's
 * identity + mutual-follow ids). Run it next to the Next app as a second
 * service (Coolify/Traefik upgrades wss:// natively).
 *
 * Env:
 *   WS_PORT            listen port (default 3001)
 *   CHAT_TICKET_SECRET HS256 secret shared with the app (falls back to PAYLOAD_SECRET)
 *   ALLOWED_ORIGIN     comma-separated browser origins allowed to upgrade
 */

import http from 'node:http'

import { jwtVerify } from 'jose'
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.WS_PORT || 3001)
const SECRET = process.env.CHAT_TICKET_SECRET || process.env.PAYLOAD_SECRET || ''
const ORIGINS = (process.env.ALLOWED_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const SECRET_BYTES = new TextEncoder().encode(SECRET)

const AUTH_TIMEOUT_MS = Number(process.env.CHAT_AUTH_TIMEOUT_MS || 5_000)
const INVITE_TTL_MS = Number(process.env.CHAT_INVITE_TTL_MS || 120_000)
const PURGE_GRACE_MS = Number(process.env.CHAT_PURGE_GRACE_MS || 60_000)
const KEEPALIVE_MS = Number(process.env.CHAT_KEEPALIVE_MS || 30_000)
const BUFFER_MAX = 100
const BODY_MAX = 2_000
const MUTUALS_MAX = 500
const EMIT_SECRET = process.env.LIVE_EMIT_SECRET || ''
const EMIT_MAX_TARGETS = 10_000
const EMIT_BODY_MAX = 64 * 1024

/** @type {Map<number, {info: object, mutuals: Set<number>, sockets: Set<import('ws').WebSocket>}>} */
const online = new Map()

/** @type {Map<string, {key: string, members: Set<number>, info: Map<number, object>, sockets: Map<number, Set<import('ws').WebSocket>>, buffer: object[], seq: number, readUpTo: Map<number, number>, purgeTimer: NodeJS.Timeout | null}>} */
const rooms = new Map()

/** @type {Map<string, {from: number, to: number, timer: NodeJS.Timeout}>} */
const pending = new Map()

// Reverse index: userId → online userIds who have userId in their mutuals.
// Lets presence fan-out hit only interested sockets instead of scanning the
// whole `online` map per disconnect. Kept in sync on auth (mutuals can
// change between tickets) and on last-socket close.
/** @type {Map<number, Set<number>>} */
const watchers = new Map()

const addWatchers = (userId, mutuals) => {
  for (const m of mutuals) {
    let set = watchers.get(m)
    if (!set) watchers.set(m, (set = new Set()))
    set.add(userId)
  }
}

const removeWatchers = (userId, mutuals) => {
  for (const m of mutuals) {
    const set = watchers.get(m)
    if (!set) continue
    set.delete(userId)
    if (set.size === 0) watchers.delete(m)
  }
}

// Room index: userId → keys of rooms they belong to, so reconnect rejoin is
// O(the user's rooms) rather than a scan of every live room. Entries only
// disappear with the room itself (leaving marks `left`, not removal).
/** @type {Map<number, Set<string>>} */
const roomsByUser = new Map()

const indexRoom = (room) => {
  for (const m of room.members) {
    let set = roomsByUser.get(m)
    if (!set) roomsByUser.set(m, (set = new Set()))
    set.add(room.key)
  }
}

const dropRoom = (room) => {
  for (const m of room.members) {
    const set = roomsByUser.get(m)
    if (!set) continue
    set.delete(room.key)
    if (set.size === 0) roomsByUser.delete(m)
  }
}

const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`)

const send = (ws, msg) => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg))
}

// Pre-serialized send for fan-out paths — broadcasts serialize once instead
// of once per socket (a 10k-target /emit would otherwise stringify the same
// payload thousands of times on a single event loop).
const sendRaw = (ws, raw) => {
  if (ws.readyState === ws.OPEN) ws.send(raw)
}

const sendToUser = (userId, msg) => {
  const entry = online.get(userId)
  if (!entry) return
  const raw = JSON.stringify(msg)
  for (const ws of entry.sockets) sendRaw(ws, raw)
}

// Per-socket fixed-window buckets — in-process only, matching the app's
// lib/rate-limit approach.
const allow = (ws, key, limit, windowMs) => {
  const now = Date.now()
  if (!ws.rl) ws.rl = new Map()
  const bucket = ws.rl.get(key)
  if (!bucket || bucket.resetAt <= now) {
    ws.rl.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  bucket.count += 1
  return bucket.count <= limit
}

const publicInfo = (user) => ({
  id: user.id,
  name: user.name,
  username: user.username,
  avatarUrl: user.avatarUrl ?? null,
})

const onlineMutualsOf = (userId, mutuals) => {
  const list = []
  for (const id of mutuals) {
    const entry = online.get(id)
    if (entry) list.push(entry.info)
  }
  return list
}

// Fan-out goes to both sets: the joiner's mutuals AND online users who have
// the joiner in theirs. The 500-cap on the ticket claim can truncate either
// side asymmetrically — someone not in the joiner's list may still see the
// joiner in their online roster (auth:ok populates from *their* mutuals), so
// they need the join/leave to stay consistent.
const broadcastPresenceJoin = (user) => {
  const entry = online.get(user.id)
  if (!entry) return
  const raw = JSON.stringify({ type: 'presence:join', user: entry.info })
  const targets = new Set([...entry.mutuals, ...(watchers.get(user.id) ?? [])])
  for (const mutualId of targets) {
    if (mutualId === user.id) continue
    const target = online.get(mutualId)
    if (!target) continue
    for (const ws of target.sockets) sendRaw(ws, raw)
  }
}

const broadcastPresenceLeave = (userId) => {
  const set = watchers.get(userId)
  if (!set || set.size === 0) return
  const raw = JSON.stringify({ type: 'presence:leave', userId })
  for (const uid of set) {
    const entry = online.get(uid)
    if (!entry) continue
    for (const ws of entry.sockets) sendRaw(ws, raw)
  }
}

const broadcastToRoom = (room, msg) => {
  const raw = JSON.stringify(msg)
  for (const set of room.sockets.values()) {
    for (const ws of set) sendRaw(ws, raw)
  }
}

const userHasSocketInRoom = (room, userId) => (room.sockets.get(userId)?.size ?? 0) > 0

// Peer messages past the member's read watermark — sent on `joined` so a
// rejoin or reconnect doesn't recount history the user already had open.
const roomUnread = (room, userId) => {
  const upto = room.readUpTo.get(userId) ?? 0
  let n = 0
  for (const m of room.buffer) {
    if (m.from !== userId && m.id > upto) n += 1
  }
  return n
}

const addSocketToRoom = (room, ws) => {
  const set = room.sockets.get(ws.user.id) ?? new Set()
  set.add(ws)
  room.sockets.set(ws.user.id, set)
  ws.rooms.add(room.key)
  if (room.purgeTimer) {
    clearTimeout(room.purgeTimer)
    room.purgeTimer = null
  }
}

const schedulePurge = (room) => {
  if (room.purgeTimer) return
  room.purgeTimer = setTimeout(() => {
    broadcastToRoom(room, { type: 'room:ended', room: room.key })
    dropRoom(room)
    rooms.delete(room.key)
  }, PURGE_GRACE_MS)
}

const maybePurgeRoom = (room) => {
  // No live sockets — hold the buffer briefly for reconnects, then drop it.
  let anySockets = false
  for (const set of room.sockets.values()) {
    if (set.size > 0) {
      anySockets = true
      break
    }
  }
  if (!anySockets) schedulePurge(room)
}

const detachFromRooms = (ws) => {
  const userId = ws.user?.id
  for (const key of ws.rooms) {
    const room = rooms.get(key)
    if (!room) continue
    room.sockets.get(userId)?.delete(ws)
    if (userId != null && !userHasSocketInRoom(room, userId)) {
      broadcastToRoom(room, { type: 'peer:left', room: key, userId })
    }
    maybePurgeRoom(room)
  }
  ws.rooms.clear()
}

const expirePendingFor = (userId) => {
  // Invites are meaningless once either side is fully offline.
  for (const [key, invite] of pending) {
    if (invite.from !== userId && invite.to !== userId) continue
    clearTimeout(invite.timer)
    pending.delete(key)
    const other = invite.from === userId ? invite.to : invite.from
    sendToUser(other, { type: 'invite:cancelled', room: key })
  }
}

const activateRoom = (key, memberIds) => {
  let room = rooms.get(key)
  if (!room) {
    room = {
      key,
      members: new Set(memberIds),
      info: new Map(),
      sockets: new Map(),
      buffer: [],
      seq: 0,
      readUpTo: new Map(),
      purgeTimer: null,
    }
    rooms.set(key, room)
    indexRoom(room)
  }
  return room
}

// The other member's public info + live membership for a `joined` frame —
// live presence first, then whatever the room remembers from activation
// (peer may be offline on reconnect), then a renderable placeholder.
const roomPeer = (room, selfId) => {
  const peerId = [...room.members].find((m) => m !== selfId)
  if (peerId == null) return { peer: null, peerIn: false }
  return {
    peer: online.get(peerId)?.info ??
      room.info.get(peerId) ?? { id: peerId, name: 'Someone', username: '', avatarUrl: null },
    peerIn: userHasSocketInRoom(room, peerId),
  }
}

const handleAuth = async (ws, ticket) => {
  // No shared secret configured — fail loudly instead of letting the auth
  // timer reap the socket 5s later with no explanation.
  if (!SECRET) {
    send(ws, { type: 'error', code: 'server', message: 'Chat service is misconfigured.' })
    ws.close(4002, 'no secret configured')
    return
  }
  if (ws.user || typeof ticket !== 'string') return
  try {
    const { payload } = await jwtVerify(ticket, SECRET_BYTES, { algorithms: ['HS256'] })
    const id = Number(payload.uid)
    if (!Number.isInteger(id) || id <= 0) throw new Error('bad uid')

    const mutuals = Array.isArray(payload.mutuals)
      ? payload.mutuals.filter((m) => Number.isInteger(m)).slice(0, MUTUALS_MAX)
      : []

    ws.user = {
      id,
      name: String(payload.name ?? 'User').slice(0, 120),
      username: String(payload.username ?? '').slice(0, 60),
      avatarUrl: typeof payload.avatarUrl === 'string' ? payload.avatarUrl.slice(0, 500) : null,
    }
    ws.mutuals = new Set(mutuals)
    clearTimeout(ws.authTimer)

    let entry = online.get(id)
    const firstSocket = !entry
    if (!entry) {
      entry = { info: publicInfo(ws.user), mutuals: ws.mutuals, sockets: new Set() }
      online.set(id, entry)
      addWatchers(id, ws.mutuals)
    } else {
      // Latest ticket wins — a second tab authing with a fresher mutuals list
      // must update the entry the invite check and presence broadcasts read,
      // otherwise the stale first-auth snapshot lingers for the entry's life.
      // The watcher index diffs the same way: drop stale edges, add new ones.
      removeWatchers(
        id,
        [...entry.mutuals].filter((m) => !ws.mutuals.has(m)),
      )
      addWatchers(
        id,
        [...ws.mutuals].filter((m) => !entry.mutuals.has(m)),
      )
      entry.info = publicInfo(ws.user)
      entry.mutuals = ws.mutuals
    }
    entry.sockets.add(ws)

    send(ws, {
      type: 'auth:ok',
      self: entry.info,
      online: onlineMutualsOf(id, ws.mutuals),
    })
    if (firstSocket) broadcastPresenceJoin(ws.user)

    // Seamless reconnect: rejoin rooms this user is still a member of and
    // replay their buffers (inside the grace window). roomsByUser scopes this
    // to their rooms instead of scanning every live room.
    for (const key of roomsByUser.get(id) ?? []) {
      const room = rooms.get(key)
      // Left rooms are deleted outright, so anything still indexed rejoins.
      if (!room) continue
      addSocketToRoom(room, ws)
      room.info.set(id, entry.info)
      const { peer, peerIn } = roomPeer(room, id)
      send(ws, {
        type: 'joined',
        room: room.key,
        peer,
        peerIn,
        history: room.buffer,
        unread: roomUnread(room, id),
      })
      broadcastToRoom(room, { type: 'peer:joined', room: room.key, userId: id })
    }
  } catch {
    send(ws, { type: 'error', code: 'auth', message: 'Invalid or expired chat ticket.' })
    ws.close(4003, 'auth failed')
  }
}

const handleInvite = (ws, to) => {
  const from = ws.user.id
  const target = Number(to)
  if (!Number.isInteger(target) || target === from) return
  if (!allow(ws, 'invite', 10, 60_000)) {
    return send(ws, { type: 'error', code: 'rate', message: 'Too many invites — slow down.' })
  }
  if (!ws.mutuals.has(target)) {
    return send(ws, {
      type: 'error',
      code: 'forbidden',
      message: 'You can only chat mutual follows.',
    })
  }
  const targetEntry = online.get(target)
  if (!targetEntry || !targetEntry.mutuals.has(from)) {
    return send(ws, { type: 'error', code: 'offline', message: 'They are not online right now.' })
  }

  const key = pairKey(from, target)

  // Existing room — invite doubles as a rejoin for the sender.
  const room = rooms.get(key)
  if (room?.members.has(from)) {
    addSocketToRoom(room, ws)
    room.info.set(from, publicInfo(ws.user))
    const { peer, peerIn } = roomPeer(room, from)
    send(ws, {
      type: 'joined',
      room: key,
      peer,
      peerIn,
      history: room.buffer,
      unread: roomUnread(room, from),
    })
    return
  }

  // Mutual invites collapse: an invite back auto-accepts the pending one.
  const existing = pending.get(key)
  if (existing && existing.from === target && existing.to === from) {
    clearTimeout(existing.timer)
    pending.delete(key)
    return activateForPair(key, target, from)
  }
  if (existing) {
    return send(ws, { type: 'invite:sent', room: key, to: targetEntry.info })
  }

  const timer = setTimeout(() => {
    pending.delete(key)
    sendToUser(from, { type: 'invite:expired', room: key })
    sendToUser(target, { type: 'invite:expired', room: key })
  }, INVITE_TTL_MS)

  pending.set(key, { from, to: target, timer })
  for (const socket of targetEntry.sockets) {
    send(socket, { type: 'invite', room: key, from: publicInfo(ws.user) })
  }
  send(ws, { type: 'invite:sent', room: key, to: targetEntry.info })
}

const activateForPair = (key, a, b) => {
  const room = activateRoom(key, [a, b])
  for (const uid of [a, b]) {
    const entry = online.get(uid)
    if (!entry) continue
    room.info.set(uid, entry.info)
    for (const socket of entry.sockets) {
      addSocketToRoom(room, socket)
      const { peer, peerIn } = roomPeer(room, uid)
      send(socket, {
        type: 'joined',
        room: key,
        peer,
        peerIn,
        history: room.buffer,
        unread: roomUnread(room, uid),
      })
    }
  }
}

const handleAccept = (ws, key) => {
  const invite = pending.get(key)
  if (!invite || invite.to !== ws.user.id) return
  clearTimeout(invite.timer)
  pending.delete(key)
  activateForPair(key, invite.from, invite.to)
}

const handleDecline = (ws, key) => {
  const invite = pending.get(key)
  if (!invite || invite.to !== ws.user.id) return
  clearTimeout(invite.timer)
  pending.delete(key)
  const payload = { type: 'invite:declined', room: key, by: publicInfo(ws.user) }
  sendToUser(invite.from, payload)
  // Echo to the decliner's own sockets — the banner lives in their `incoming`
  // list, which only clears on this frame (covers their other tabs too).
  sendToUser(ws.user.id, payload)
}

const handleJoin = (ws, key) => {
  const room = rooms.get(key)
  if (!room || !room.members.has(ws.user.id)) return
  addSocketToRoom(room, ws)
  room.info.set(ws.user.id, ws.user)
  const { peer, peerIn } = roomPeer(room, ws.user.id)
  send(ws, {
    type: 'joined',
    room: key,
    peer,
    peerIn,
    history: room.buffer,
    unread: roomUnread(room, ws.user.id),
  })
  broadcastToRoom(room, { type: 'peer:joined', room: key, userId: ws.user.id })
}

// Read watermark — the client reports the last message id it had on screen.
// Kept on the room (server-side) so reloads and other tabs/devices recount
// only what genuinely arrived after that point.
const handleRead = (ws, key, upTo) => {
  const room = rooms.get(key)
  const upto = Number(upTo)
  if (!room || !room.members.has(ws.user.id) || !Number.isFinite(upto)) return
  const current = room.readUpTo.get(ws.user.id) ?? 0
  if (upto <= current) return
  room.readUpTo.set(ws.user.id, upto)
  // Fan the recomputed count to every in-room socket of this user — the
  // sender's own badge and their other tabs/devices stay in sync.
  const raw = JSON.stringify({
    type: 'read:sync',
    room: key,
    unread: roomUnread(room, ws.user.id),
  })
  for (const socket of room.sockets.get(ws.user.id) ?? []) sendRaw(socket, raw)
}

const handleMessage = (ws, key, body) => {
  const room = rooms.get(key)
  if (!room || !userHasSocketInRoom(room, ws.user.id)) {
    return send(ws, { type: 'error', code: 'forbidden', message: 'You are not in this room.' })
  }
  // No sockets on the other end — sending into a room nobody is in just
  // buffers messages nobody will read until a rejoin that may never come.
  const peerId = [...room.members].find((m) => m !== ws.user.id)
  if (peerId != null && !userHasSocketInRoom(room, peerId)) {
    return send(ws, {
      type: 'error',
      code: 'peer:left',
      message: "They left the chat — the message wasn't delivered.",
    })
  }
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text || text.length > BODY_MAX) return
  if (!allow(ws, 'msg', 12, 5_000)) {
    return send(ws, { type: 'error', code: 'rate', message: 'Sending too fast.' })
  }

  const entry = { id: ++room.seq, from: ws.user.id, body: text, ts: Date.now() }
  room.buffer.push(entry)
  if (room.buffer.length > BUFFER_MAX) room.buffer.shift()
  broadcastToRoom(room, { type: 'msg', room: key, ...entry })
}

const handleTyping = (ws, key) => {
  // Pure relay — no state kept server-side; receivers time it out after ~3s
  // and a real message clears it anyway. Throttled so a chatty client can't
  // amplify keystrokes into broadcast spam.
  const room = rooms.get(key)
  if (!room || !userHasSocketInRoom(room, ws.user.id)) return
  if (!allow(ws, 'typing', 6, 3_000)) return
  for (const [memberId, set] of room.sockets) {
    if (memberId === ws.user.id) continue
    for (const socket of set) send(socket, { type: 'typing', room: key, userId: ws.user.id })
  }
}

const handleLeave = (ws, key) => {
  const room = rooms.get(key)
  if (!room || !room.members.has(ws.user.id)) return
  // Leaving ends the chat for BOTH sides — announce it to every socket still
  // attached (the leaver's too, so their other tabs sever), then drop the
  // room outright. `peer:left` fires first so clients can order the notice;
  // `room:ended` is what actually kills it.
  broadcastToRoom(room, { type: 'peer:left', room: key, userId: ws.user.id })
  broadcastToRoom(room, { type: 'room:ended', room: key })
  for (const set of room.sockets.values()) {
    for (const socket of set) socket.rooms.delete(key)
  }
  if (room.purgeTimer) clearTimeout(room.purgeTimer)
  dropRoom(room)
  rooms.delete(key)
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('ok')
    return
  }

  // Server-to-server push — the app POSTs { type, to: [userId, ...], ...data }
  // here to fan a live event out to every connected socket of those users
  // (badge bumps, new-post hints, video status). No DB: just a relay.
  if (req.method === 'POST' && req.url === '/emit') {
    if (!EMIT_SECRET || req.headers.authorization !== `Bearer ${EMIT_SECRET}`) {
      res.writeHead(401)
      res.end()
      return
    }
    let raw = ''
    let tooBig = false
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > EMIT_BODY_MAX && !tooBig) {
        tooBig = true
        res.writeHead(413)
        res.end()
        req.destroy()
      }
    })
    req.on('end', () => {
      if (tooBig) return
      let msg
      try {
        msg = JSON.parse(raw)
      } catch {
        res.writeHead(400)
        res.end()
        return
      }
      const to = Array.isArray(msg?.to)
        ? [...new Set(msg.to.filter((id) => Number.isInteger(id) && id > 0))].slice(
            0,
            EMIT_MAX_TARGETS,
          )
        : []
      if (typeof msg?.type !== 'string' || to.length === 0) {
        res.writeHead(400)
        res.end()
        return
      }
      delete msg.to
      const frame = JSON.stringify(msg)
      let delivered = 0
      for (const id of to) {
        const entry = online.get(id)
        if (!entry) continue
        delivered += entry.sockets.size
        for (const ws of entry.sockets) sendRaw(ws, frame)
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, delivered }))
    })
    return
  }

  res.writeHead(404)
  res.end()
})

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 })

server.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin ?? ''
  if (ORIGINS.length > 0 && !ORIGINS.includes(origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
    socket.destroy()
    return
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
})

wss.on('connection', (ws) => {
  ws.isAlive = true
  ws.rooms = new Set()
  ws.user = null
  ws.mutuals = new Set()
  ws.on('pong', () => {
    ws.isAlive = true
  })

  ws.authTimer = setTimeout(() => {
    if (!ws.user) ws.close(4001, 'auth timeout')
  }, AUTH_TIMEOUT_MS)

  ws.on('message', (raw) => {
    let msg
    try {
      msg = JSON.parse(raw.toString())
    } catch {
      return
    }
    if (typeof msg?.type !== 'string') return

    if (msg.type === 'auth') return void handleAuth(ws, msg.ticket)
    if (!ws.user) return

    switch (msg.type) {
      case 'invite':
        return handleInvite(ws, msg.to)
      case 'accept':
        return handleAccept(ws, String(msg.room ?? ''))
      case 'decline':
        return handleDecline(ws, String(msg.room ?? ''))
      case 'join':
        return handleJoin(ws, String(msg.room ?? ''))
      case 'msg':
        return handleMessage(ws, String(msg.room ?? ''), msg.body)
      case 'typing':
        return handleTyping(ws, String(msg.room ?? ''))
      case 'read':
        return handleRead(ws, String(msg.room ?? ''), msg.upTo)
      case 'leave':
        return handleLeave(ws, String(msg.room ?? ''))
    }
  })

  ws.on('close', () => {
    clearTimeout(ws.authTimer)
    const user = ws.user
    if (!user) return

    const entry = online.get(user.id)
    entry?.sockets.delete(ws)
    const fullyOffline = !entry || entry.sockets.size === 0
    if (fullyOffline) {
      online.delete(user.id)
      if (entry) removeWatchers(user.id, entry.mutuals)
      broadcastPresenceLeave(user.id)
      expirePendingFor(user.id)
    }
    detachFromRooms(ws)
  })
})

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate()
      continue
    }
    ws.isAlive = false
    ws.ping()
  }
}, KEEPALIVE_MS).unref()

server.listen(PORT, () => {
  console.log(`[chat] ws listening on :${PORT}`)
  if (!SECRET)
    console.warn('[chat] WARNING: CHAT_TICKET_SECRET/PAYLOAD_SECRET unset — all auth will fail')
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const ws of wss.clients) ws.close(1001, 'server shutting down')
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 2_000).unref()
  })
}
