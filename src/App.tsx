import { Suspense, useEffect, useState } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useGame } from './context/GameContext'
import { useAppHeight } from './hooks/useAppHeight'
import { useOnlineStatus } from './hooks/useOnlineStatus'
import { useStreakLadderSubmission } from './hooks/useStreakLadderSubmission'
import { initClickSound } from './hooks/useSound'
import { HomePage, CharacterCreation, Rankings, Login, Arena, NotFound, Achievements, scheduleIdlePrefetch } from './routes/lazyPages'
import LoadingScreen from './components/LoadingScreen'
import { ActiveXpMilestoneToast } from './components/ActiveXpMilestoneToast'
import { MedalUnlockToast } from './components/MedalUnlockToast'
import { PushOptInBanner } from './components/PushOptInBanner'
import { PushNotificationManager } from './components/push/PushNotificationManager'
import { useActiveXpMilestones } from './hooks/useActiveXpMilestones'
import { buildPushSubscriptionUpdate } from './hooks/usePushReminders'
import { getActiveXp } from './utils/xpUtils'
import type { SerializedPushSubscription } from './utils/pushNotifications'
import { isPushSupported } from './utils/pushNotifications'
import { readPushInvitationDismissed, resolvePushInvitation } from './utils/pushOptIn'
import { initTelemetry, setTelemetryLevel } from './utils/telemetry'

function App() {
  useEffect(() => { initClickSound() }, [])
  // Publie --app-h (visualViewport) : coque stable malgré barre d'URL / clavier.
  useAppHeight()
  const { activeCharacter, loading, dbAvailable, lastUnlockedMedal, clearMedalNotification, updatePushSubscription } = useGame()
  const characterKey = activeCharacter?.id ?? activeCharacter?.seed
  const { lastUnlockedMilestone, dismiss: dismissMilestone } = useActiveXpMilestones(
    characterKey,
    activeCharacter ? getActiveXp(activeCharacter) : 0,
  )
  useStreakLadderSubmission()
  const isOnline = useOnlineStatus()
  const { pathname } = useLocation()
  const [pushInvitationDismissed, setPushInvitationDismissed] = useState(readPushInvitationDismissed)

  // Anonymous retention telemetry (#1230): one session_start per page load,
  // and the player's level attached to every event. Inert until the character
  // is loaded so the first payload already carries the level.
  useEffect(() => {
    setTelemetryLevel(activeCharacter?.level)
  }, [activeCharacter?.level])

  useEffect(() => {
    if (loading) return
    initTelemetry({ level: activeCharacter?.level })
  }, [loading, activeCharacter?.level])

  // Précharge les autres pages après le premier rendu (transitions sans LOADING).
  useEffect(() => {
    if (loading) return
    return scheduleIdlePrefetch()
  }, [loading])

  const handlePushSubscribe = (subscription: SerializedPushSubscription | null) =>
    updatePushSubscription(buildPushSubscriptionUpdate(subscription))

  const handlePushInvitationDismiss = () => setPushInvitationDismissed(true)

  const pushInvitation = resolvePushInvitation({
    hasCharacter: !!activeCharacter,
    supported: isPushSupported(),
    permission: typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
    subscribed: !!activeCharacter?.pushSubscribed,
    dismissed: pushInvitationDismissed,
    inArena: pathname === '/arena',
  })

  if (loading) {
    return <LoadingScreen />
  }

  const canAutoRedirect = !!activeCharacter

  return (
    <div className="App">
      <Suspense fallback={
        <LoadingScreen />
      }>
        <Routes>
          <Route
            path="/"
            element={activeCharacter && canAutoRedirect ? <Navigate to="/arena" /> : <HomePage />}
          />
          <Route path="/create-character" element={<CharacterCreation />} />
          <Route
            path="/login"
            element={
              activeCharacter && canAutoRedirect ? (
                <Navigate to="/arena" />
              ) : (
                <Login />
              )
            }
          />
          <Route
            path="/arena"
            element={
              activeCharacter ? (
                <Arena />
              ) : (
                (isOnline && dbAvailable) ? <Navigate to="/login" /> : <Navigate to="/" />
              )
            }
          />
          <Route path="/rankings" element={<Rankings />} />
          <Route path="/achievements" element={<Achievements />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>

      {pushInvitation === 'banner' && (
        <PushOptInBanner
          onSubscribe={handlePushSubscribe}
          onDismiss={handlePushInvitationDismiss}
        />
      )}

      <PushNotificationManager
        character={activeCharacter}
        onSubscriptionChange={handlePushSubscribe}
        open={pushInvitation === 'modal'}
        onClose={handlePushInvitationDismiss}
      />

      {lastUnlockedMedal && (
        <MedalUnlockToast
          medal={lastUnlockedMedal}
          onDismiss={clearMedalNotification}
        />
      )}

      {lastUnlockedMilestone && (
        <ActiveXpMilestoneToast
          milestone={lastUnlockedMilestone}
          onDismiss={dismissMilestone}
        />
      )}
    </div>
  )
}

export default App
