import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RebirthConfirmModal } from '../../components/prestige/RebirthConfirmModal';
import { KEEP_ON_REBIRTH } from '../../data/rebirth';
import { REBIRTH_LOST_FIELDS, type RebirthPreview } from '../../utils/rebirthUtils';

const makePreview = (overrides: Partial<RebirthPreview> = {}): RebirthPreview => ({
  embersToGain: 14,
  multiplierBefore: 1.4,
  multiplierAfter: 2.8,
  kept: [...KEEP_ON_REBIRTH],
  lost: [...REBIRTH_LOST_FIELDS],
  ...overrides,
});

const renderModal = (props: Partial<Parameters<typeof RebirthConfirmModal>[0]> = {}) => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <RebirthConfirmModal
      preview={makePreview()}
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />
  );
  return { ...view, onConfirm, onCancel };
};

describe('RebirthConfirmModal', () => {
  it('rend un dialogue accessible relié à son titre', () => {
    renderModal();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'rebirth-confirm-title');
    expect(screen.getByRole('heading', { name: 'REBIRTH' })).toHaveAttribute(
      'id',
      'rebirth-confirm-title'
    );
  });

  it('affiche le niveau cible, les Soul Embers et le multiplicateur avant → après', () => {
    renderModal();

    expect(screen.getByTestId('rebirth-level')).toHaveTextContent('NIVEAU→1');
    expect(screen.getByTestId('rebirth-embers')).toHaveTextContent('+14');
    expect(screen.getByTestId('rebirth-multiplier')).toHaveTextContent('×1.4 → ×2.8');
  });

  it('affiche le niveau actuel quand il est fourni', () => {
    renderModal({ level: 40 });

    expect(screen.getByTestId('rebirth-level')).toHaveTextContent('NIVEAU40→1');
  });

  it('formate proprement un multiplicateur entier', () => {
    renderModal({
      preview: makePreview({ multiplierBefore: 1, multiplierAfter: 2 }),
    });

    expect(screen.getByTestId('rebirth-multiplier')).toHaveTextContent('×1 → ×2');
  });

  it('liste ce qui est conservé et ce qui est perdu', () => {
    renderModal();

    const kept = screen.getByTestId('rebirth-kept');
    expect(kept).toHaveTextContent('Compendium');
    expect(kept).toHaveTextContent('Médailles');
    expect(kept).toHaveTextContent('Hall of Fame');
    expect(kept).toHaveTextContent('historique');

    const lost = screen.getByTestId('rebirth-lost');
    expect(lost).toHaveTextContent('Niveau');
    expect(lost).toHaveTextContent('Stats');
    expect(lost).toHaveTextContent('Équipement');
    expect(lost).toHaveTextContent('vendu en essence');
    expect(lost).toHaveTextContent('quotidiens');
  });

  it('ne montre que les catégories réellement conservées', () => {
    renderModal({
      preview: makePreview({ kept: ['codex'] }),
    });

    const kept = screen.getByTestId('rebirth-kept');
    expect(kept).toHaveTextContent('Compendium');
    expect(kept).not.toHaveTextContent('Médailles');
    expect(kept).not.toHaveTextContent('Hall of Fame');
  });

  it('confirme en deux temps : Rebirth arme, Confirmer déclenche onConfirm', () => {
    const { onConfirm } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/définitive/i);

    fireEvent.click(screen.getByRole('button', { name: 'CONFIRMER' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('annule sans jamais appeler onConfirm, même après armement', () => {
    const { onCancel, onConfirm } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }));
    fireEvent.click(screen.getByRole('button', { name: 'ANNULER' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'REBIRTH' })).toBeInTheDocument();
  });

  it('ferme via le bouton croix et via Échap', () => {
    const { onCancel } = renderModal();

    fireEvent.click(
      screen.getByRole('button', { name: 'Fermer la confirmation de rebirth' })
    );
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('désactive les boutons pendant pending', () => {
    renderModal({ pending: true });

    expect(screen.getByRole('button', { name: 'ANNULER' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'REBIRTH' })).toBeDisabled();
  });

  it('désactive Confirmer si pending arrive après armement', () => {
    const preview = makePreview();
    const onConfirm = vi.fn();
    const { rerender } = render(
      <RebirthConfirmModal preview={preview} onConfirm={onConfirm} onCancel={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }));

    rerender(
      <RebirthConfirmModal
        preview={preview}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
        pending
      />
    );

    const confirm = screen.getByRole('button', { name: 'CONFIRMER' });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('verrouille les interactions pendant la fermeture', () => {
    const { onCancel } = renderModal({ closing: true });

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'ANNULER' }));

    expect(onCancel).not.toHaveBeenCalled();
  });
});
