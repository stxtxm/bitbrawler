# UI / UX Guidelines — Bitbrawler

Référence pour toute modification d'interface (composants, styles, interactions).
Objectif : une UI cohérente, accessible et mobile-first sur tout l'écran —
modales, onglets, panneaux, toasts.

## Design tokens — `src/styles/_variables.scss`

Toujours utiliser les tokens existants, jamais de valeurs magiques en dur quand
un token existe.

| Token | Usage |
|---|---|
| `$surface-0..3` | Niveaux de surface (fond → carte → modale) |
| `$accent-gold` | Accent principal (CTA, onglet actif, focus) |
| `$accent-danger/success/info/orange/purple` | Sémantiques (erreurs, succès, info, warning, rareté) |
| `$dur-instant/fast/slow` | Durées de transition standardisées |
| `$ease-out-back`, `$ease-out-quart` | Courbes d'animation (back = pop, quart = naturel) |
| `$shadow-sm/md/lg` | Ombres portées homogènes |
| `$focus-ring` | Anneau de focus visible uniforme |

Breakpoints (mobile-first) : `mobile` ≤600px, `small-mobile` ≤380px,
`tablet`, `desktop` ≥601px. Sur mobile, respecter `env(safe-area-inset-*)`.

## Primitives partagées — `src/components/ui/`

| Composant | Rôle |
|---|---|
| `ModalShell` | Overlay + `role="dialog"` + `aria-modal` + focus trap + Échap + fermeture au clic overlay + scroll lock. **Toute modale passe par lui.** |
| `ModalHeader` | Titre + bouton close standardisé (`aria-label`) + contenu `leading` optionnel. |
| `EmptyState` | État vide : icône optionnelle, titre, sous-texte, action. |
| `LoadingState` | Indicateur de chargement (`role="status"`, `aria-live="polite"`). |

## Hooks UI — `src/hooks/`

| Hook | Rôle |
|---|---|
| `useFocusTrap` | Trap de focus dans un conteneur (ignore les `disabled`). |
| `useEscapeKey` | Ferme au clavier Échap (utilisé pour les surcouches internes : confirm, lootbox…). |
| `useModalScrollLock` | `body { overflow: hidden }` pendant la durée de vie du composant. |
| `useRovingTabs` | Pattern ARIA tabs complet : `tablist`, flèches ←/→, Home/End, roving tabindex, `tabpanel`/`aria-controls`. **Toute barre d'onglets l'utilise.** |

## Règles

### Accessibilité
- Toute modale : `ModalShell` (jamais de `role="dialog"` à la main).
- Toute barre d'onglets : `useRovingTabs` + `role="tablist"/"tab"/"tabpanel"`.
- Tout élément cliquable custom (cartes, lignes) : `:focus-visible` visible et
  cible tactile ≥ 44px sur mobile (`min-height`/`min-width` ou padding).
- Feedback d'état via `role="status"`/`aria-live`, pas par la couleur seule.

### Style
- Surfaces : préférer les gradients/surfaces `linear-gradient(180deg, …)`
  plutôt que des aplats — le style « néon sur noir » vient du contraste
  d'élévation, pas de couleurs criardes.
- Onglets actifs : accent `$accent-gold` + glow léger (`text-shadow`/`box-shadow`
  à ~0.2 opacité max) — jamais de plein bloc criard.
- Notifications : fond sombre unifié + bordure gauche colorée par type
  (`$accent-*`) ; le texte reste clair, seule l'icône/bordure porte la couleur.
- Micro-interactions : transitions ≤ `$dur-slow`, `transform`/`opacity`/`box-shadow`
  uniquement (pas de `transition: all`), `:active { transform: translateY(1px) }`
  pour le feedback tactile.
- `@include hoverable` obligatoire autour des `:hover` custom (le hover tactile
  persiste après le tap sur mobile).
- `prefers-reduced-motion` est géré globalement dans `base/_animations.scss` —
  ne pas ajouter de `animation`/`transition` qui contournerait le verrou.

### Mobile (Pixel-first)
- Cibles tactiles ≥ 44px.
- Modales = bottom-sheet sur mobile (`_containers.scss`), safe-area en bas.
- Zones scrollables : `overscroll-behavior: contain` + scrollbar discrète
  (styles déjà centralisés).

## Tests

- Tout nouveau composant `ui/` ou hook → test Vitest/RTL dans
  `src/test/components/` ou `src/test/unit/`.
- Vérifier : rendu, labels ARIA, Échap, fermeture, scroll lock, navigation
  clavier des onglets.
