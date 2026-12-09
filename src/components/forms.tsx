'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState } from 'react'

import {
  changePassword,
  checkUsername,
  login,
  register,
  requestPasswordReset,
  resetPassword,
} from '@/actions/auth'
import { updateProfile } from '@/actions/users'
import { toast } from '@/lib/events'

import { CheckIcon, EyeIcon, EyeOffIcon } from './icons'
import { LegalLink } from './LegalLink'
import { Spinner } from './Spinner'

const inputClass = 'glass-input'

const labelClass = 'mb-0.5 block text-sm font-medium text-neutral-600'

const submitClass =
  'btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm'

const errorClass =
  'rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm text-red-600'

const successClass =
  'rounded-xl border border-accent-500/25 bg-accent-500/10 px-3 py-2 text-sm text-accent-700'

const hintClass = 'mt-1.5 text-xs'

function PasswordField({
  id,
  name = 'password',
  label = 'Password',
  autoComplete,
  minLength,
  hint,
  defaultValue,
  invalid,
  onChange,
  enterKeyHint,
}: {
  id: string
  name?: string
  label?: string
  autoComplete: string
  minLength?: number
  hint?: React.ReactNode
  defaultValue?: string
  invalid?: boolean
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send'
}) {
  const [show, setShow] = useState(false)

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          enterKeyHint={enterKeyHint}
          defaultValue={defaultValue}
          onChange={onChange}
          aria-invalid={invalid}
          className={`${inputClass} pr-11`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-neutral-400 transition-colors hover:text-neutral-600"
        >
          {show ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
        </button>
      </div>
      {hint}
    </div>
  )
}

export function LoginForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(login, {})

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoFocus
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="you@example.com"
          defaultValue={state.values?.email}
          className={inputClass}
        />
      </div>
      <PasswordField
        id="password"
        autoComplete="current-password"
        defaultValue={state.values?.password}
        enterKeyHint="go"
      />
      <div className="-mt-1 flex items-center justify-between">
        <label
          htmlFor="remember"
          className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-neutral-600"
        >
          <input
            id="remember"
            name="remember"
            type="checkbox"
            defaultChecked
            className="h-3.5 w-3.5 rounded border-neutral-300 accent-accent-600"
          />
          Remember me
        </label>
        <Link
          href="/forgot-password"
          className="text-xs font-medium text-accent-700 hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={submitClass}>
        {pending && <Spinner className="h-4 w-4 text-white" />}
        {pending ? 'Logging in…' : 'Log in'}
      </button>
      <p className="text-center text-sm text-neutral-500">
        Wala pang account?{' '}
        <Link href="/register" className="font-semibold text-accent-700 hover:underline">
          Sumali — libre
        </Link>
      </p>
    </form>
  )
}

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, {})

  if (state.success) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className={successClass}>
          If an account exists for that email, a reset link is on its way. Check your inbox — and
          the spam folder.
        </p>
        <p className="text-center text-sm text-neutral-500">
          <Link href="/login" className="font-medium text-accent-700 hover:underline">
            Back to log in
          </Link>
        </p>
      </div>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoFocus
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="you@example.com"
          className={inputClass}
        />
      </div>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={submitClass}>
        {pending && <Spinner className="h-4 w-4 text-white" />}
        {pending ? 'Sending…' : 'Send reset link'}
      </button>
      <p className="text-center text-sm text-neutral-500">
        Remembered it?{' '}
        <Link href="/login" className="font-medium text-accent-700 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  )
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPassword, {})
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const confirmMismatch = confirm.length > 0 && confirm !== password

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        if (password !== confirm) e.preventDefault()
      }}
    >
      <input type="hidden" name="token" value={token} />
      <PasswordField
        id="password"
        autoComplete="new-password"
        minLength={8}
        enterKeyHint="next"
        onChange={(e) => setPassword(e.target.value)}
        hint={<p className={`${hintClass} text-neutral-400`}>At least 8 characters.</p>}
      />
      <PasswordField
        id="confirmPassword"
        name="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        enterKeyHint="go"
        onChange={(e) => setConfirm(e.target.value)}
        invalid={confirmMismatch}
        hint={
          confirm.length > 0 ? (
            <p className={`${hintClass} ${confirmMismatch ? 'text-red-600' : 'text-accent-600'}`}>
              {confirmMismatch ? 'Passwords do not match.' : 'Passwords match.'}
            </p>
          ) : undefined
        }
      />
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={submitClass}>
        {pending && <Spinner className="h-4 w-4 text-white" />}
        {pending ? 'Resetting…' : 'Reset password'}
      </button>
      <p className="text-center text-sm text-neutral-500">
        Remembered it?{' '}
        <Link href="/login" className="font-medium text-accent-700 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  )
}

export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/

type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken'

// Debounced availability check. `skip` (e.g. the user's current username)
// reports 'idle' without hitting the server.
function useUsernameStatus(username: string, skip = false): UsernameStatus {
  const [checked, setChecked] = useState<{ username: string; available: boolean } | null>(null)

  useEffect(() => {
    if (skip || !USERNAME_PATTERN.test(username)) return
    const timer = setTimeout(() => {
      void checkUsername(username)
        .then((available) => setChecked({ username, available }))
        .catch(() => {})
    }, 400)
    return () => clearTimeout(timer)
  }, [username, skip])

  if (skip || !username) return 'idle'
  if (!USERNAME_PATTERN.test(username)) return 'invalid'
  if (checked?.username !== username) return 'checking'
  return checked.available ? 'available' : 'taken'
}

const usernameHint = (status: UsernameStatus, username: string) =>
  ({
    idle: '3–30 characters — letters, numbers, and underscores.',
    invalid: 'Only letters, numbers, and underscores — 3–30 characters.',
    checking: 'Checking availability…',
    available: `@${username} is available.`,
    taken: `@${username} is already taken.`,
  })[status]

const usernameHintClass = (status: UsernameStatus) =>
  status === 'available'
    ? 'text-accent-600'
    : status === 'taken' || status === 'invalid'
      ? 'text-red-600'
      : 'text-neutral-400'

export function RegisterForm({
  next,
  initialUsername,
}: {
  next?: string
  initialUsername?: string
}) {
  const [state, formAction, pending] = useActionState(register, {})
  const [username, setUsername] = useState(initialUsername ?? '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const confirmMismatch = confirm.length > 0 && confirm !== password
  const usernameStatus = useUsernameStatus(username)

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        if (password !== confirm || usernameStatus === 'taken') e.preventDefault()
      }}
    >
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          Name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          autoFocus
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="next"
          maxLength={80}
          placeholder="Juan Dela Cruz"
          defaultValue={state.values?.name}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="username" className={labelClass}>
          Username
        </label>
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-[15px] text-neutral-400"
          >
            @
          </span>
          <input
            id="username"
            name="username"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoCorrect="off"
            enterKeyHint="next"
            pattern="[a-zA-Z0-9_]{3,30}"
            minLength={3}
            maxLength={30}
            placeholder="juandc"
            defaultValue={state.values?.username ?? initialUsername}
            onChange={(e) => setUsername(e.target.value)}
            aria-invalid={usernameStatus === 'taken' || usernameStatus === 'invalid'}
            aria-describedby="username-hint"
            className={`${inputClass} pl-8`}
          />
        </div>
        <div
          id="username-hint"
          className={`${hintClass} flex items-center gap-1 ${usernameHintClass(usernameStatus)}`}
        >
          {usernameStatus === 'checking' && <Spinner className="h-3 w-3" />}
          {usernameStatus === 'available' && <CheckIcon className="h-3.5 w-3.5" />}
          <span>{usernameHint(usernameStatus, username)}</span>
        </div>
      </div>
      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="you@example.com"
          defaultValue={state.values?.email}
          className={inputClass}
        />
      </div>
      <PasswordField
        id="password"
        autoComplete="new-password"
        minLength={8}
        enterKeyHint="next"
        defaultValue={state.values?.password}
        onChange={(e) => setPassword(e.target.value)}
        hint={<p className={`${hintClass} text-neutral-400`}>At least 8 characters.</p>}
      />
      <PasswordField
        id="confirmPassword"
        name="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        enterKeyHint="go"
        defaultValue={state.values?.confirmPassword}
        onChange={(e) => setConfirm(e.target.value)}
        invalid={confirmMismatch}
        hint={
          confirm.length > 0 ? (
            <p className={`${hintClass} ${confirmMismatch ? 'text-red-600' : 'text-accent-600'}`}>
              {confirmMismatch ? 'Passwords do not match.' : 'Passwords match.'}
            </p>
          ) : undefined
        }
      />
      <label
        htmlFor="agreeTerms"
        className="flex cursor-pointer items-start gap-2.5 text-xs font-medium text-neutral-600"
      >
        <input
          id="agreeTerms"
          name="agreeTerms"
          type="checkbox"
          required
          className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-neutral-300 accent-accent-600"
        />
        <span>
          I agree to the{' '}
          <LegalLink href="/terms" className="font-semibold text-accent-700 hover:underline">
            Terms of Service
          </LegalLink>{' '}
          and{' '}
          <LegalLink href="/privacy" className="font-semibold text-accent-700 hover:underline">
            Privacy Policy
          </LegalLink>
          .
        </span>
      </label>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={submitClass}>
        {pending && <Spinner className="h-4 w-4 text-white" />}
        {pending ? 'Creating account…' : 'Create account'}
      </button>
      <p className="text-center text-sm text-neutral-500">
        May account ka na?{' '}
        <Link href="/login" className="font-semibold text-accent-700 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  )
}

export function EditProfileForm({
  initial,
}: {
  initial: { name: string; username: string; bio: string; website: string }
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(updateProfile, {})
  const [values, setValues] = useState(initial)
  // Last-saved values — the baseline for the dirty check and "Discard".
  const [saved, setSaved] = useState(initial)
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    if (state.success) setSaved(values)
  }

  useEffect(() => {
    if (!state.success) return
    toast('Profile updated')
    router.refresh()
  }, [state, router])

  const set = (key: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }))

  const unchangedUsername = values.username === saved.username
  const usernameStatus = useUsernameStatus(values.username, unchangedUsername)
  const usernameBlocked = usernameStatus === 'taken' || usernameStatus === 'invalid'
  const dirty = (Object.keys(values) as (keyof typeof values)[]).some(
    (k) => values[k].trim() !== saved[k].trim(),
  )

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        if (!dirty || usernameBlocked) e.preventDefault()
      }}
    >
      <div>
        <label htmlFor="name" className={labelClass}>
          Display name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={80}
          autoComplete="name"
          value={values.name}
          onChange={set('name')}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="username" className={labelClass}>
          Username
        </label>
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-[15px] text-neutral-400"
          >
            @
          </span>
          <input
            id="username"
            name="username"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            pattern="[a-zA-Z0-9_]{3,30}"
            minLength={3}
            maxLength={30}
            value={values.username}
            onChange={set('username')}
            aria-invalid={usernameBlocked}
            aria-describedby="username-hint"
            className={`${inputClass} pl-8`}
          />
        </div>
        <div
          id="username-hint"
          className={`${hintClass} flex items-center gap-1 ${
            unchangedUsername ? 'text-neutral-400' : usernameHintClass(usernameStatus)
          }`}
        >
          {usernameStatus === 'checking' && <Spinner className="h-3 w-3" />}
          {usernameStatus === 'available' && <CheckIcon className="h-3.5 w-3.5" />}
          <span>
            {unchangedUsername
              ? `Your profile link: /@${saved.username}`
              : usernameHint(usernameStatus, values.username)}
          </span>
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="bio" className={labelClass}>
            Bio
          </label>
          <span
            className={`text-[11px] tabular-nums ${
              values.bio.length >= 280 ? 'text-amber-600' : 'text-neutral-400'
            }`}
          >
            {values.bio.length}/300
          </span>
        </div>
        <textarea
          id="bio"
          name="bio"
          rows={3}
          maxLength={300}
          value={values.bio}
          onChange={set('bio')}
          placeholder="A line or two about you"
          className={`${inputClass} resize-none`}
        />
      </div>
      <div>
        <label htmlFor="website" className={labelClass}>
          Website
        </label>
        <input
          id="website"
          name="website"
          type="text"
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          value={values.website}
          onChange={set('website')}
          placeholder="https://"
          className={inputClass}
        />
      </div>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        {dirty && (
          <button
            type="button"
            onClick={() => setValues(saved)}
            disabled={pending}
            className="rounded-xl border border-black/10 bg-white/60 px-4 py-2.5 text-sm font-medium text-neutral-700 transition hover:bg-white/90 disabled:opacity-50"
          >
            Discard
          </button>
        )}
        <button
          type="submit"
          disabled={pending || !dirty || usernameBlocked}
          className={`${submitClass} disabled:opacity-50`}
        >
          {pending && <Spinner className="h-4 w-4 text-white" />}
          {pending ? 'Saving…' : dirty ? 'Save changes' : 'No changes'}
        </button>
      </div>
    </form>
  )
}

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(changePassword, {})
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const confirmMismatch = confirm.length > 0 && confirm !== password

  // React resets the uncontrolled inputs after each submit — clear the
  // mirrored values too so the match hint doesn't go stale.
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    setPassword('')
    setConfirm('')
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        if (password !== confirm) e.preventDefault()
      }}
    >
      <PasswordField
        id="currentPassword"
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
      />
      <PasswordField
        id="newPassword"
        name="newPassword"
        label="New password"
        autoComplete="new-password"
        minLength={8}
        onChange={(e) => setPassword(e.target.value)}
        hint={<p className={`${hintClass} text-neutral-400`}>At least 8 characters.</p>}
      />
      <PasswordField
        id="confirmNewPassword"
        name="confirmNewPassword"
        label="Confirm new password"
        autoComplete="new-password"
        onChange={(e) => setConfirm(e.target.value)}
        invalid={confirmMismatch}
        hint={
          confirm.length > 0 ? (
            <p className={`${hintClass} ${confirmMismatch ? 'text-red-600' : 'text-accent-600'}`}>
              {confirmMismatch ? 'Passwords do not match.' : 'Passwords match.'}
            </p>
          ) : undefined
        }
      />
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className={successClass}>
          Password updated.
        </p>
      )}
      <button type="submit" disabled={pending} className={submitClass}>
        {pending && <Spinner className="h-4 w-4 text-white" />}
        {pending ? 'Updating…' : 'Update password'}
      </button>
    </form>
  )
}
