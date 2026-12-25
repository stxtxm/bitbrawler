import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SettingsPanel } from '../../components/arena/SettingsPanel';
import { KEEP_ON_REBIRTH } from '../../data/rebirth';
import { REBIRTH_LOST_FIELDS, type RebirthPreview } from '../../utils/rebirthUtils';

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
    juiceIntensity: 'default' as const,
    telemetryEnabled: false,
    combatCoachEnabled: true,
    onSelectCombatSpeed: vi.fn(),
    onSelectJuiceIntensity: vi.fn(),
    onClose: vi.fn(),
    onToggleAutoMode: vi.fn(),
    onToggleSound: vi.fn(),
    onToggleTelemetry: vi.fn(),
    onToggleCombatCoach: vi.fn(),
    onDeleteCharacter: vi.fn(),
    onOpenLogs: vi.fn(),
    onOpenMedals: vi.fn(),
    onOpenCompendium: vi.fn(),
    onOpenPass: vi.fn(),
    onOpenCompanion: vi.fn(),
    onOpenNotes: vi.fn(),
    onOpenRebirth: vi.fn(),
    onConfirmRebirth: vi.fn(),
    onCancelRebirth: vi.fn(),
    onReturnToMain: vi.fn(),
    onSetDeleteStep: vi.fn(),
    ...overrides,
  };
  render(<SettingsPanel {...props} />);
  return props;
};

const makeRebirthPreview = (): RebirthPreview => ({
  embersToGain: 14,
  multiplierBefore: 1.4,
  multiplierAfter: 2.8,
  kept: [...KEEP_ON_REBIRTH],
  lost: [...REBIRTH_LOST_FIELDS],
});

describe('SettingsPanel — combat feel', () => {
  it('affiche le dial COMBAT FEEL avec les trois intensités', () => {
    renderSettings({ juiceIntensity: 'default' });

    expect(screen.getByText('COMBAT FEEL')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Combat feel' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Combat feel off' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Combat feel default' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Combat feel strong' })).toHaveAttribute('aria-checked', 'false');
  });

  it('sélectionne une intensité depuis le dial', () => {
    const props = renderSettings({ juiceIntensity: 'strong' });

    fireEvent.click(screen.getByRole('radio', { name: 'Combat feel off' }));

    expect(props.onSelectJuiceIntensity).toHaveBeenCalledWith('off');
  });
});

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

describe('SettingsPanel — Pixel Rebirth', () => {
  it("affiche l'entrée au niveau 40 et ouvre la vue rebirth", () => {
    const props = renderSettings({ characterLevel: 40 });

    fireEvent.click(screen.getByRole('button', { name: 'Pixel Rebirth' }));

    expect(props.onOpenRebirth).toHaveBeenCalledTimes(1);
  });

  it("masque l'entrée sous le niveau 40", () => {
    renderSettings({ characterLevel: 39 });

    expect(screen.queryByRole('button', { name: 'Pixel Rebirth' })).not.toBeInTheDocument();
  });

  it('affiche la modale de confirmation dans la vue rebirth', () => {
    renderSettings({
      settingsView: 'rebirth',
      characterLevel: 40,
      rebirthPreview: makeRebirthPreview(),
    });

    expect(screen.getByRole('dialog')).toHaveAttribute(
      'aria-labelledby',
      'rebirth-confirm-title',
    );
    expect(screen.getByTestId('rebirth-embers')).toHaveTextContent('+14');
  });

  it('déclenche onConfirmRebirth une seule fois après la confirmation en deux temps', () => {
    const props = renderSettings({
      settingsView: 'rebirth',
      characterLevel: 40,
      rebirthPreview: makeRebirthPreview(),
    });

    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }));
    fireEvent.click(screen.getByRole('button', { name: 'CONFIRMER' }));

    expect(props.onConfirmRebirth).toHaveBeenCalledTimes(1);
  });

  it('bloque les clics pendant la confirmation', () => {
    renderSettings({
      settingsView: 'rebirth',
      characterLevel: 40,
      rebirthPreview: makeRebirthPreview(),
      rebirthPending: true,
    });

    expect(screen.getByRole('button', { name: 'REBIRTH' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'ANNULER' })).toBeDisabled();
  });

  it("laisse l'annulation disponible et revient aux réglages", () => {
    const props = renderSettings({
      settingsView: 'rebirth',
      characterLevel: 40,
      rebirthPreview: makeRebirthPreview(),
    });

    fireEvent.click(screen.getByRole('button', { name: 'ANNULER' }));

    expect(props.onCancelRebirth).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsPanel — guide de combat', () => {
  it('affiche le switch activé par défaut et déclenche la bascule', () => {
    const props = renderSettings({ combatCoachEnabled: true });

    const toggle = screen.getByRole('switch', { name: 'Guide de combat' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('GUIDE DE COMBAT')).toBeInTheDocument();
    expect(screen.getByText('1 conseil après une défaite')).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(props.onToggleCombatCoach).toHaveBeenCalledTimes(1);
  });

  it('reflète la valeur désactivée', () => {
    renderSettings({ combatCoachEnabled: false });

    expect(screen.getByRole('switch', { name: 'Guide de combat' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });
});

describe('SettingsPanel — autopilot inventaire', () => {
  it('affiche le switch et déclenche la bascule', () => {
    const props = renderSettings({
      autopilotEnabled: false,
      onToggleAutopilot: vi.fn(),
    });

    const toggle = screen.getByRole('switch', { name: 'Inventory autopilot' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(props.onToggleAutopilot).toHaveBeenCalledTimes(1);
  });

  it('masque le switch si le callback n’est pas fourni', () => {
    renderSettings();
    expect(screen.queryByRole('switch', { name: 'Inventory autopilot' })).not.toBeInTheDocument();
  });
});
