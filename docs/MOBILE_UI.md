# Mobile UI — coque PWA, transitions, sprites, overlay d'équipement

> Référence pour tout agent qui touche au layout, aux modales, aux sprites ou à
> l'inventaire. **Lire avant de modifier un fichier listé ici.** Les tests de
> garde sont dans `src/test/unit/mobile-shell.test.ts` et
> `src/test/unit/sprite-polish.test.ts` : s'ils cassent, c'est presque
> toujours le code qu'il faut corriger, pas le test.

## 1. Coque bord à bord (« ça fait app native »)

**Bug corrigé (2026-12)** : sur Pixel 9A en PWA, un cadre noir entourait
l'app. Cause : sur mobile, `.App` avait 6px de padding, `.container` 94% de
largeur + marge, et `.retro-container` une bordure blanche 2px.

**Où ça vit** : `src/styles/base/_mobile-shell.scss`, importé **en dernier**
par `src/styles/main.scss` pour gagner sur les règles de page.

**Hauteur de l'app (`--app-h`)** : `useAppHeight()` (`src/hooks/useAppHeight.ts`,
appelé par `App.tsx`) publie la hauteur réellement visible de `visualViewport`
en px sur `:root`, et pose `keyboard-open` quand le clavier virtuel est ouvert.
C'est la source unique de vérité : `100vh` ment sous la barre d'URL Chrome,
`100dvh` ne suit pas le clavier, et `visualViewport` gère les deux. Toujours
écrire les hauteurs en cascade `100vh; 100dvh; var(--app-h, 100dvh)` pour les
navigateurs sans `dvh`. Ne jamais définir `--app-h` en CSS (une valeur `dvh`
dans une custom property rend la déclaration invalide au lieu de retomber sur
le fallback).

| Règle | Pourquoi |
|---|---|
| `.App { padding: 0 }` en mobile | plus de bande noire autour |
| `.App > .container…` : `width:100%`, `margin:0`, `border:0`, `border-radius:0` | le bord de l'écran *est* le cadre |
| padding du conteneur = `max(8px, var(--safe-top))`… | encoche + barre de gestes Android |
| arène / classement / PWA : `height: 100dvh` puis `height: var(--app-h, 100dvh)` | pas de scroll global, vue verrouillée |
| `html, body { overflow: hidden }` en mobile | un seul propriétaire de scroll : le `.container` de la page |
| nav basse = onglets pleine largeur, `padding-bottom: var(--safe-bottom)` | barre de gestes absorbée par la nav, pas par la page |
| `html.keyboard-open` masque `.arena-bottom-tabs` | le clavier ne doit pas passer sous la nav |

### Faire une nouvelle page
```tsx
<div className="container retro-container ma-page">…</div>
```
Rien d'autre. **Ne pas** remettre de `padding`, `margin`, `width: 9x%`,
`border` ou `height: calc(100dvh - Npx)` en mobile sur `.App`/`.container` :
la coque gère déjà safe-area et hauteur. Si la page doit être verrouillée
(pas de scroll global), ajouter sa classe à la liste
`.App > .container.arena-container, .App > .container.rankings-page` de
`_mobile-shell.scss`.

### Hiérarchie de l'arène : la scène d'abord
Dans l'arène PVE (le cœur du jeu), `.scene-box.scene-box-pve` est le contenu
principal : il prend la hauteur libre (`flex: 1 1 auto`, `min-height` en
`svh`), et la colonne de stats passe en zone secondaire défilable
(`.stats-panel-pve { overflow-y: auto }`). Le panneau boost idle reste en 2
colonnes compactes. Ne jamais redonner à un panneau secondaire une hauteur
fixe qui écrase la scène.

### Couleur système (barre de statut Android)
Une seule source : `$app-bg` dans `src/styles/_variables.scss` (exposée en
`--app-bg`) = couleur du **haut** du dégradé de `.retro-container` (ce qui est
sous la barre de statut). La coque ne surcharge **pas** le fond des pages :
la palette « dark fantasy » reste maîtresse. Elle doit être **identique** à :
- `theme_color` et `background_color` de `public/manifest.json`
- `<meta name="theme-color">` de `index.html`

Le test `mobile-shell.test.ts` vérifie l'égalité. Changer les trois ensemble.
`viewport-fit=cover` dans `index.html` est obligatoire (sinon `env(safe-area-*)`
vaut 0).

## 2. Modales

**Contrat de géométrie (toutes les modales)** : en mobile, `.retro-modal` est
bornée par `calc(var(--app-h, 100dvh) - safe-top - safe-bottom - 16px)` et
scrolle en interne ; l'overlay a un padding safe-area. Une modale ne touche
jamais l'encoche ni la barre de gestes, et ne s'étend jamais sous le clavier.

- **Grands panneaux** (inventaire, réglages, patch notes) = **bottom-sheet**
  pleine largeur en mobile (`align-items: flex-end` sur l'overlay), en-tête et
  onglets fixes, corps défilable (`.inventory-body`, `.settings-body`…). Pour
  qu'un nouveau panneau suive, ajouter sa classe d'overlay à la liste
  `.inventory-overlay, .settings-overlay, .home-notes-overlay` de
  `_mobile-shell.scss` et son corps à la liste de scroll.
- **Petites modales** (succès, erreur, connexion) restent centrées.
- **Overlay de combat** : `max-height: 100%` dans un overlay paddé safe-area.
- **Pas de `backdrop-filter`** sur les overlays mobiles : le flou recompose la
  scène idle animée à chaque frame. Le voile à 90% d'opacité suffit.
- Sortie animée : `useModalExitTransition` (classe `closing`, 220 ms).

### Popup « retour en jeu » (offline gains)
Vit dans la scène (`.idle-offline-notification`). Sur mobile il est ancré aux
4 bords de la scène (`inset: 6px`), sans `translate(-50%, -50%)` ni
`min-width: 80vw`, et scrolle si le contenu dépasse. La scène est petite sur un
écran court : le popup doit s'y adapter, jamais l'inverse.

## 3. Transitions et fluidité

| Mécanisme | Fichier | Règle |
|---|---|---|
| Entrée de page `pageEnter` | `base/_animations.scss`, `base/_layout.scss` | le keyframe finit sur `transform: none` (un `translateY(0)` résiduel ferait du conteneur le repère des `position: fixed`) |
| Préchargement des pages | `src/routes/lazyPages.ts` → `scheduleIdlePrefetch()` appelé par `App.tsx` | toutes les pages sont chargées en idle après le 1er rendu : plus d'écran LOADING entre menus. Nouvelle page lazy → l'ajouter à `allImporters` |
| Changement de mode PVE/PVP/BOSS | `Arena.tsx` pose `data-mode`, `_mobile-shell.scss` | glissement 6px **sans opacité** (jamais de fondu au noir sur l'arène, cf. commit e51ce779) ; **un keyframe par mode** : changer `animation-name` relance l'animation **sans démonter** (l'état idle, le canvas et les timers survivent). Ne pas utiliser `key={mode}` (remonterait tout) |
| Retour tactile | `_mobile-shell.scss` | `:active` → `brightness(0.85)` sous `(hover: none)` ; pour les effets hover, utiliser le mixin `hoverable` |
| Mouvement réduit | partout | toute nouvelle animation doit avoir un repli `prefers-reduced-motion: reduce` |

Perf : préférer animer `transform`/`opacity`. Éviter les `box-shadow` / `filter`
animés en boucle infinie sur des éléments toujours visibles de l'arène.

**Boucles de rendu** : `ProceduralTerrain` / `BiomeTerrain` peignent **une**
frame statique quand la scène démarre en pause (PVP : le décor doit rester
visible), puis arrêtent complètement leur boucle rAF (`animated={false}` ou
onglet caché). La boucle redémarre via `startLoopRef` au retour. Une boucle qui
continue de redessiner un canvas immobile vide la batterie d'un Pixel pour
rien : toujours couper, pas seulement sauter l'avancement.

## 4. Sprites (persos, monstres, boss)

Tous passent par `PixelGridCanvas` (`src/components/sprite/PixelGridCanvas.tsx`).
La fonction pure `polishSprite()` (`src/components/sprite/spritePolish.ts`) applique une finition à **chaque** sprite :

- **Contour** : une case transparente voisine (4-connexité, pas les
  diagonales) d'un pixel *clair* devient sombre teintée (`OUTLINE_MIX`). Un
  voisin déjà sombre (`luma ≤ DARK_LUMA`) n'est pas re-détouré → pas de double
  trait sur les sprites déjà dessinés avec contour.
- **Volume** : pixel dont le voisin du haut est vide → éclairci (`RIM_LIGHT`) ;
  voisin du bas vide → assombri (`BOTTOM_SHADE`).

Règles :
- Régler l'intensité via les 4 constantes en tête de `spritePolish.ts`, pas ailleurs.
- **Toute** modification du rendu des sprites → bumper `SPRITE_RENDER_REV`
  (la sonde `check-deploy-freshness` du watchdog s'en sert) + mettre à jour le
  test `sprite-polish.test.ts`.
- Un seul canvas hors-écran partagé (`getScratch`) : ne pas recréer de
  `<canvas>` par frame.
- Les grilles de monstres (`src/data/monsterAssets.ts`) n'ont plus besoin
  d'un contour peint à la main : le contour automatique s'en charge.

## 5. Overlay d'équipement (inventaire)

Le style des slots équipés vit dans le bloc **« Loadout v2 »** à la fin de
`src/styles/pages/_arena-equipment.scss`, préfixé `.inventory-modal` (gagne
sur les anciennes définitions dupliquées de `_arena-inventory.scss`). **Éditer
ce bloc uniquement.**

- Slot = grille 3 lignes : libellé / icône d'item (32px) / nom.
- Slot vide : glyphe en filigrane centré + « EMPTY ».
- Bouton × **dans** le slot (coin haut-droit), cible tactile 24px.
- Lueur de rareté via `--slot-glow` (aussi sur la grille d'objets).
- `PixelItemIcon` en `size={32}` dans l'inventaire (échelle entière ×4).
- Emoji d'icône : jamais `line-height: 0` (débordait sur le libellé).

## 6. Vérifier visuellement

Les tests jsdom ne voient pas le CSS. Pour un changement visuel, faire une
capture au format Pixel 9A (412×915, DPR 2.625) avec Playwright
(`isMobile: true`) contre `npm run dev`, perso injecté dans
`localStorage['bitbrawler_active_char']` et requêtes `supabase.co` bloquées
(mode hors ligne — **jamais** de perso de test en base de prod).
