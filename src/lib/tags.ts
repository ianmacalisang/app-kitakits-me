// Cap on mutuals tagged in one post — keeps the "with …" line readable and
// the notification fan-out bounded. Enforced in the Posts collection; kept in
// a leaf module so client components can share it.
export const MAX_TAGGED_USERS = 10
