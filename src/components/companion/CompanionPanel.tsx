import { memo } from 'react'

export interface CompanionPanelProps {
  companion: unknown
  unlockedCompanions: string[]
  onSelect: (id: string) => void
  onFeed: () => void
}

export const CompanionPanel = memo(function CompanionPanel({
  companion,
  unlockedCompanions,
  onSelect,
  onFeed,
}: CompanionPanelProps) {
  void companion
  void unlockedCompanions
  void onSelect

  return (
    <div className="companion-panel" data-testid="companion-panel">
      <div className="companion-empty">COMPANION SYSTEM COMING SOON</div>
      <button type="button" className="button settings-link" onClick={onFeed} disabled>
        FEED
      </button>
    </div>
  )
})
