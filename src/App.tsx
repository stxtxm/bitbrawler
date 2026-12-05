import { Suspense, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useGame } from './context/GameContext'
import { useAppHeight } from './hooks/useAppHeight'
import { useOnlineStatus } from './hooks/useOnlineStatus'
import { useStreakLadderSubmission } from './hooks/useStreakLadderSubmission'
import { initClickSound } from './hooks/useSound'
import { HomePage, CharacterCreation, Rankings, Login, Arena, NotFound, Achievements, scheduleIdlePrefetch } from './routes/lazyPages'
import LoadingScreen from './components/LoadingScreen'
import { MedalUnlockToast } from './components/MedalUnlockToast'
import { PushOptInBanner } from './components/PushOptInBanner'
import { buildPushSubscriptionUpdate } from './hooks/usePushReminders'
import type { SerializedPushSubscription } from './utils/pushNotifications'
import { isPushSupported } from './utils/pushNotifications'
import { initTelemetry, setTelemetryLevel } from './utils/telemetry'

function App() {
  useEffect(() => { initClickSound() }, [])
  // Publie --app-h (visualViewport) : coque stable malgré barre d'URL / clavier.
  useAppHeight()
  const { activeCharacter, loading, dbAvailable, lastUnlockedMedal, clearMedalNotification, updatePushSubscription } = useGame()
  useStreakLadderSubmission()
  const isOnline = useOnlineStatus()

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

  const handlePushSubscribe = (subscription: SerializedPushSubscription) => {
    updatePushSubscription(buildPushSubscriptionUpdate(subscription))
  }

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

      {activeCharacter && isPushSupported() && (
        <PushOptInBanner onSubscribe={handlePushSubscribe} />
      )}

      {lastUnlockedMedal && (
        <MedalUnlockToast
          medal={lastUnlockedMedal}
          onDismiss={clearMedalNotification}
        />
      )}
    </div>
  )
}

export default App
