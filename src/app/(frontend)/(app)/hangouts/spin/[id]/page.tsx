import { notFound, redirect } from 'next/navigation'

import { getChatMutuals } from '@/actions/chat'
import { getSpinGate, getSpinRoom } from '@/actions/spin'
import { SpinGate } from '@/components/spin/SpinGate'
import { SpinRoom } from '@/components/spin/SpinRoom'
import { getCurrentUser } from '@/lib/auth'

export const metadata = { title: 'Spin the Bottle' }

export default async function SpinRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const roomId = Number((await params).id)
  if (!Number.isInteger(roomId) || roomId <= 0) notFound()

  const [user, room] = await Promise.all([getCurrentUser(), getSpinRoom(roomId)])
  if (!user) redirect('/login')

  // Members and invitees land in the room; everyone else gets the knock
  // gate — coming back (or first entry) needs the host's permission.
  if (!room) return <SpinGate roomId={roomId} gate={await getSpinGate(roomId)} />

  // The invite picker pages client-side — give it the full first 200.
  const mutuals = await getChatMutuals(1, 200)

  return <SpinRoom initial={room} mutuals={mutuals.items} viewerId={user.id} />
}
