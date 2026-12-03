import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CompanionPanel } from '../../components/companion/CompanionPanel'

describe('CompanionPanel', () => {
  it('renders placeholder and disabled feed button', () => {
    render(
      <CompanionPanel
        companion={null}
        unlockedCompanions={[]}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
      />,
    )

    expect(screen.getByTestId('companion-panel')).toBeInTheDocument()
    expect(screen.getByText('COMPANION SYSTEM COMING SOON')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'FEED' })).toBeDisabled()
  })
})
