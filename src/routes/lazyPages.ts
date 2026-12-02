import { lazy } from 'react'

const homeImporter = () => import('../pages/HomePage')
const characterCreationImporter = () => import('../pages/CharacterCreation')
const rankingsImporter = () => import('../pages/Rankings')
const loginImporter = () => import('../pages/Login')
const arenaImporter = () => import('../pages/Arena')
const notFoundImporter = () => import('../pages/NotFound')

export const canPrefetch = () => {
  if (typeof navigator === 'undefined') return true
  return navigator.onLine !== false
}

export const HomePage = lazy(homeImporter)
export const CharacterCreation = lazy(characterCreationImporter)
export const Rankings = lazy(rankingsImporter)
export const Login = lazy(loginImporter)
export const Arena = lazy(arenaImporter)
export const NotFound = lazy(notFoundImporter)

const achievementsImporter = () => import('../pages/Achievements')

export const Achievements = lazy(achievementsImporter)

export const prefetchArena = () => (canPrefetch() ? arenaImporter() : Promise.resolve())

const allImporters = [
  homeImporter,
  characterCreationImporter,
  rankingsImporter,
  loginImporter,
  arenaImporter,
  notFoundImporter,
  achievementsImporter,
]

// Charge tous les chunks de pages pendant que le navigateur est inactif : la
// navigation entre menus n'affiche plus l'écran LOADING (Suspense) et la
// transition `pageEnter` se joue directement. Appelé une fois par App.tsx.
export const prefetchAllPages = () =>
  canPrefetch()
    ? Promise.allSettled(allImporters.map((load) => load()))
    : Promise.resolve([])

export const scheduleIdlePrefetch = (): (() => void) => {
  if (typeof window === 'undefined') return () => {}
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => { void prefetchAllPages() }, { timeout: 4000 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(() => { void prefetchAllPages() }, 1500)
  return () => window.clearTimeout(id)
}
