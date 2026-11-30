import type { PostCardData } from './serialize'

// Client-side events used to keep mounted feeds in sync with actions taken
// on a post card (e.g. saving a post from the Feed should update the Saved tab
// without a full page refresh).
export const POST_SAVE_TOGGLED = 'kitakits:post-save-toggled'

export interface PostSaveToggledDetail {
  postId: number
  saved: boolean
}

// Fired when a post is deleted anywhere in the app — every mounted list
// (feeds, saved tab, discover, media walls, open sheets) drops the card
// instantly, including posts past the server-rendered first page that
// router.refresh() reconciliation can't reach.
export const POST_DELETED = 'kitakits:post-deleted'

export interface PostDeletedDetail {
  postId: number
}

// Fired when a post's content changes (edit, comment count shift) — mounted
// cards patch in place with the fresh hydrated data.
export const POST_UPDATED = 'kitakits:post-updated'

export interface PostUpdatedDetail {
  post: PostCardData
}

export function emitPostDeleted(postId: number) {
  window.dispatchEvent(new CustomEvent<PostDeletedDetail>(POST_DELETED, { detail: { postId } }))
}

export function emitPostUpdated(post: PostCardData) {
  window.dispatchEvent(new CustomEvent<PostUpdatedDetail>(POST_UPDATED, { detail: { post } }))
}

// Action requests — gesture surfaces (double-tap, long-press menus) ask the
// owning button to run its toggle so its optimistic state and server
// reconciliation stay the single source of truth.
export const POST_LIKE_REQUESTED = 'kitakits:post-like-requested'
export const POST_SAVE_REQUESTED = 'kitakits:post-save-requested'

export interface PostActionRequestedDetail {
  postId: number
}

export function emitPostLikeRequested(postId: number) {
  window.dispatchEvent(
    new CustomEvent<PostActionRequestedDetail>(POST_LIKE_REQUESTED, { detail: { postId } }),
  )
}

export function emitPostSaveRequested(postId: number) {
  window.dispatchEvent(
    new CustomEvent<PostActionRequestedDetail>(POST_SAVE_REQUESTED, { detail: { postId } }),
  )
}

// Server-pushed live events — the chat-server relays these over the app-wide
// socket and ChatProvider re-dispatches them as window events, so any
// component can subscribe without a context dependency.
export const LIVE_EVENT = 'kitakits:live'

export type LiveEventDetail =
  | { type: 'badges' }
  | { type: 'feed:new'; authorId: number }
  | { type: 'feed:delete'; postId: number; authorId: number }
  | { type: 'feed:update'; postId: number; authorId: number }
  | { type: 'video:status'; videoId: number; status: string }
  | { type: 'videoke:update'; roomId: number }
  | { type: 'videoke:invite'; roomId: number; roomName: string; from: string }
  | { type: 'videoke:request'; roomId: number; roomName: string; from: string }
  | { type: 'cards:update'; roomId: number }
  | { type: 'cards:invite'; roomId: number; roomName: string; from: string }
  | { type: 'cards:request'; roomId: number; roomName: string; from: string }
  | { type: 'nhie:update'; roomId: number }
  | { type: 'nhie:invite'; roomId: number; roomName: string; from: string }
  | { type: 'nhie:request'; roomId: number; roomName: string; from: string }
  | { type: 'spin:update'; roomId: number }
  | { type: 'spin:invite'; roomId: number; roomName: string; from: string }
  | { type: 'spin:request'; roomId: number; roomName: string; from: string }

// Lightweight toast hints — any client component can fire one and the
// ToastHost mounted in the app layout renders it.
export const TOAST_EVENT = 'kitakits:toast'

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent<{ message: string }>(TOAST_EVENT, { detail: { message } }))
}
