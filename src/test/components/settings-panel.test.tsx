import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SettingsPanel } from '../../components/arena/SettingsPanel';

const renderSettings = (overrides: Partial<Parameters<typeof SettingsPanel>[0]> = {}) => {
  const props: Parameters<typeof SettingsPanel>[0] = {
    settingsView: 'main',
    autoModeEnabled: false,
    autoModeUpdating: false,
    soundEnabled: true,
    deleteStep: 'idle',
    deletePending: false,
    combinedHistory: [],
    isOfflineMode: false,
    combatSpeed: 1,
    telemetryEnabled: false,
    onSelectCombatSpeed: vi.fn(),
    onClose: vi.fn(),
    onToggleAutoMode: vi.fn(),
    onToggleSound: vi.fn(),
    onToggleTelemetry: vi.fn(),
    onDeleteCharacter: vi.fn(),
    onOpenLogs: vi.fn(),
    onOpenMedals: vi.fn(),
    onOpenCompendium: vi.fn(),
    onOpenPass: vi.fn(),
    onOpenCompanion: vi.fn(),
    onOpenNotes: vi.fn(),
    onReturnToMain: vi.fn(),
    onSetDeleteStep: vi.fn(),
    ...overrides,
  };
  render(<SettingsPanel {...props} />);
  return props;
};

describe('SettingsPanel — patch notes', () => {
  it('ouvre les patch notes depuis le menu des réglages', () => {
    const props = renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Patch notes' }));
    expect(props.onOpenNotes).toHaveBeenCalledTimes(1);
  });

  it('affiche la liste des notes dans la vue PATCH NOTES', () => {
    renderSettings({ settingsView: 'notes' });
    // Titre de l'en-tête de la feuille de réglages.
    expect(screen.getByText('PATCH NOTES')).toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
  });
});
