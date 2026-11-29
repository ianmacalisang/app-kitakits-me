import { getSpinLobby } from '@/actions/spin'
import { SpinLobby } from '@/components/spin/SpinLobby'

export const metadata = { title: 'Spin the Bottle' }

export default async function SpinLobbyPage() {
  const lobby = await getSpinLobby()
  return <SpinLobby initial={lobby} />
}
