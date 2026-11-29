// Spin the Bottle — truth-or-dare party game. Seated players take turns
// spinning: the bottle lands on a random seat other than the spinner's, the
// landed player picks Truth or Dare, the spinner supplies a prompt of that
// kind (deck draw or custom), and the landed player marks it done or
// passes. Casual by design — no elimination, no winner; the host can
// reshuffle seats with a rematch.
//
// Turn phases are derivable — no phase field needed:
//   target === null                 → the turn owner is spinning
//   target set, choice === null     → the landed player is picking Truth or Dare
//   choice set, prompt === null     → the turn owner is supplying the prompt
//   prompt set, outcome === null    → the landed player is performing it
//   outcome set                     → resolved; the next seat spins
//
// Pure functions only — no Payload imports — so the whole game is unit-
// testable.

export const CUSTOM_PROMPT_MAX = 140

export type SpinChoice = 'truth' | 'dare'
export type SpinOutcome = 'done' | 'pass'

export interface SpinPrompt {
  text: string
  /** Spinner who supplied it (deck draws still record them as the caller). */
  by: number | null
  source: 'deck' | 'custom'
  kind: SpinChoice
}

export interface SpinState {
  /** User ids in seat order — the turn rotation walks this list. */
  seats: number[]
  /** Index into seats of the player whose spin it is. */
  turnSeat: number
  /** Seat owner the bottle landed on — null while awaiting a spin. */
  target: number | null
  /** The landed player's pick — null until they choose. */
  choice: SpinChoice | null
  prompt: SpinPrompt | null
  /** The landed player's verdict — null until they resolve it. */
  outcome: SpinOutcome | null
  /** Deck keys ("truth:0" / "dare:3") already drawn this game. */
  usedPrompts: string[]
}

export const turnOwnerId = (state: SpinState): number | null =>
  state.seats[state.turnSeat] ?? null

// Next seat index after fromSeat (wrapping). No elimination, so the next
// seat is always playable — null only means the circle emptied out.
export const nextSeat = (state: SpinState, fromSeat: number): number | null =>
  state.seats.length === 0 ? null : (fromSeat + 1) % state.seats.length

// A one-seat (or empty) circle can't spin — the room action flips the game
// to 'finished' when a leave drains it.
export const isFinished = (state: SpinState): boolean => state.seats.length < 2

// Fisher–Yates with an injectable RNG so tests can pin the shuffle.
export const shuffled = <T>(items: T[], rng: () => number = Math.random): T[] => {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// Seat order is already shuffled by the caller (fair first spin).
export const dealGame = (seats: number[]): SpinState => ({
  seats: [...seats],
  turnSeat: 0,
  target: null,
  choice: null,
  prompt: null,
  outcome: null,
  usedPrompts: [],
})

// The turn owner spins — awaiting-spin phase only. The bottle lands on a
// random seat other than the spinner's; a self-land is just a respin, so
// the pool skips it outright.
export const applySpin = (
  state: SpinState,
  userId: number,
  rng: () => number = Math.random,
): SpinState | null => {
  if (state.seats.length < 2) return null
  if (state.seats[state.turnSeat] !== userId) return null
  if (state.target !== null) return null
  const pool = state.seats.map((_, i) => i).filter((i) => state.seats[i] !== userId)
  const target = state.seats[pool[Math.floor(rng() * pool.length)]]
  return { ...state, target }
}

// The landed player picks Truth or Dare.
export const applyChoice = (
  state: SpinState,
  userId: number,
  choice: SpinChoice,
): SpinState | null => {
  if (choice !== 'truth' && choice !== 'dare') return null
  if (state.target === null || state.target !== userId) return null
  if (state.choice !== null) return null
  return { ...state, choice }
}

const deckFor = (kind: SpinChoice): readonly string[] =>
  kind === 'truth' ? TRUTH_PROMPTS : DARE_PROMPTS

const deckKey = (kind: SpinChoice, idx: number) => `${kind}:${idx}`

// The turn owner draws a prompt of the chosen kind — no repeats until the
// deck recycles (a casual game can easily outlast one deck).
export const pickDeckPrompt = (
  state: SpinState,
  by: number | null,
  rng: () => number = Math.random,
): { state: SpinState; prompt: SpinPrompt } | null => {
  const kind = state.choice
  if (kind === null || state.prompt) return null
  const deck = deckFor(kind)
  const used = new Set(state.usedPrompts)
  let pool = deck.map((_, i) => i).filter((i) => !used.has(deckKey(kind, i)))
  if (pool.length === 0) pool = deck.map((_, i) => i)
  const idx = pool[Math.floor(rng() * pool.length)]
  const prompt: SpinPrompt = { text: deck[idx], by, source: 'deck', kind }
  return {
    state: { ...state, prompt, usedPrompts: [...state.usedPrompts, deckKey(kind, idx)] },
    prompt,
  }
}

// The turn owner writes their own truth/dare instead of drawing.
export const setCustomPrompt = (
  state: SpinState,
  text: string,
  by: number,
): SpinState | null => {
  if (state.choice === null || state.prompt) return null
  return { ...state, prompt: { text, by, source: 'custom', kind: state.choice } }
}

// The landed player closes the exchange — they did it, or they passed.
export const applyOutcome = (
  state: SpinState,
  userId: number,
  outcome: SpinOutcome,
): SpinState | null => {
  if (outcome !== 'done' && outcome !== 'pass') return null
  if (!state.prompt || state.target !== userId) return null
  if (state.outcome !== null) return null
  return { ...state, outcome }
}

// The reveal is acknowledged — clear the exchange and hand the bottle to
// the next seat.
export const advanceSpin = (state: SpinState): SpinState | null => {
  if (state.outcome === null) return null
  const turnSeat = nextSeat(state, state.turnSeat) ?? state.turnSeat
  return { ...state, turnSeat, target: null, choice: null, prompt: null, outcome: null }
}

// Host skips an idle spinner. Only legal while awaiting the spin — once the
// bottle lands, the exchange belongs to the landed player to resolve.
export const skipSpin = (state: SpinState): SpinState | null => {
  if (state.target !== null) return null
  const turnSeat = nextSeat(state, state.turnSeat)
  if (turnSeat === null || turnSeat === state.turnSeat) return null
  return { ...state, turnSeat }
}

// A member leaving mid-game: drop their seat. An unresolved exchange dies
// with the leaver — the bottle was on them, or they were the spinner mid-
// prompt — so the new turn owner simply spins again. A resolved exchange
// keeps its target for the reveal even if they walked.
export const removePlayer = (
  state: SpinState,
  userId: number,
): { state: SpinState; reset: boolean } => {
  const seatIdx = state.seats.indexOf(userId)
  if (seatIdx === -1) return { state, reset: false }
  const seats = state.seats.filter((id) => id !== userId)

  // Keep turnSeat pointing at its occupant; if the leaver held the turn the
  // seat index now lands on whoever slid into the slot (or wraps).
  const turnOwner = state.seats[state.turnSeat]
  const turnSeat =
    turnOwner === userId
      ? seatIdx % Math.max(1, seats.length)
      : Math.max(0, seats.indexOf(turnOwner))

  const involved =
    state.target !== null && (state.target === userId || turnOwner === userId)
  const reset = involved && state.outcome === null

  const next: SpinState = {
    seats,
    turnSeat,
    target: reset ? null : state.target,
    choice: reset ? null : state.choice,
    prompt: reset ? null : state.prompt,
    outcome: reset ? null : state.outcome,
    usedPrompts: state.usedPrompts,
  }
  return { state: next, reset }
}

// The decks — Truth questions and Dare challenges, Taglish and Pinoy-
// flavored to match the app's voice. Keep additions PG-13: cheeky is fine,
// explicit isn't.
export const TRUTH_PROMPTS = [
  'Ano ang pinaka-nakakahiyang ginawa mo sa harap ng crush mo?',
  'Sino ang huli mong tiningnan ang profile sa app na ’to?',
  'Ano ang lie na sinabi mo this week?',
  'Kailan ka huling nag-ghost ng tao?',
  'Ano ang pinaka-cheesy na message na pinadala mo?',
  'Sino sa circle ang gusto mong makasama sa isang road trip?',
  'Ano ang guilty pleasure mong kanta?',
  'May crush ka ba ngayon? Kernel lang, sino?',
  'Nag-stalk ka na ba ng ex? I-confess.',
  'Ano ang pinaka-awkward na first date mo?',
  'Ano ang pinaka-weird na laman ng search history mo?',
  'Sino sa group ang pinaka-likely maging famous?',
  'Ano ang talent na meron ka na hindi alam ng karamihan?',
  'Umiyak ka na ba sa isang movie o series? Alin?',
  'Sino ang pinaka-inaasar mo sa mga mutuals mo?',
  'Ano ang pet peeve mo sa group chats?',
  'Ano ang food na kaya mong kainin every day?',
  'Sino ang last person na na-miss mo?',
  'Sinong celebrity ang pinaka-crush mo?',
  'Nagpanggap ka na bang busy para hindi sumama sa lakad?',
  'Ano ang pinaka-random na fact na alam mo?',
  'Kung may isang bagay kang babaguhin sa sarili mo, ano?',
  'Ano ang pinaka-malaking nagastos mo in one day?',
  'Nag-sleep talk ka na ba? Ano raw ang sabi mo?',
  'Sino ang unang crush mo ever?',
  'Ano ang lie na sinabi mo sa magulang mo na hanggang ngayon hindi pa rin nila alam?',
  'Nag-double text ka na ba sa taong hindi ka mine-message pabalik?',
  'Ano ang pinaka-matagal mong nakatulog sa isang araw?',
  'Sino sa circle ang pinaka-madalas mong i-chat?',
  'Ano ang pinaka-nakakatawang nickname na tinawag sa’yo?',
] as const

export const DARE_PROMPTS = [
  'Kumanta ng chorus ng paborito mong kanta ngayon',
  'Gumawa ng dramatic reading ng last text message mo',
  'Mag-pose ng model pose hanggang sa next spin',
  'Sabihin ang alphabet nang pabaligtad hangga’t kaya mo',
  'Gayahin ang isang tao sa circle — hulaan nila kung sino',
  'Kumanta ng birthday song sa kahit sino — kahit hindi birthday',
  'Gumawa ng tongue twister nang tatlong beses, mabilis',
  'Mag-joke ka — dapat may tumawa, kahit isa lang',
  'I-lip sync ang isang sikat na teleserye line',
  'Gumawa ng commercial para sa huling kinain mo',
  'Mag-Tagalog lang hanggang sa next turn mo',
  'Gayahin ang tawa ng isang tao sa call',
  'Mag-air guitar ng 30 seconds',
  'Ikuwento ang pinaka-weird mong panaginip',
  'Gumawa ng beatbox hanggang kaya',
  'I-describe ang sarili mo in three words, dramatic voice',
  'Sabihin ang full name mo nang backwards',
  'Mag-impersonate ng barker o kundoktor sa jeep',
  'Kumanta ng jingle ng isang sikat na brand',
  'Gumawa ng sound effects ng 10 seconds',
  'Mag-promise nang sobrang dramatic — parang sa teleserye',
  'I-rap ang laman ng ref mo ngayon',
  'Mag-whisper lang hanggang sa next turn',
  'Gumawa ng weather report para sa mood mo ngayon',
  'I-describe ang taong nasa tabi mo nang hindi binabanggit ang pangalan',
  'Mag-pretend na DJ ka ng radio at i-shoutout ang circle',
  'Kumanta ng "Happy Birthday" na napakadramatic',
  'Gumawa ng breaking news report tungkol sa isang tao sa circle',
  'Mag-salita nang may accent hanggang sa next turn mo',
  'I-dedicate ang isang kanta sa isang tao sa circle',
] as const
