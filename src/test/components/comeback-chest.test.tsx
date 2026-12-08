import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ComebackChest } from '../../components/lootbox/ComebackChest';
import { ITEM_ASSETS } from '../../data/itemAssets';
import type { PixelItemAsset } from '../../types/Item';

const NOW = Date.UTC(2026, 0, 2, 12, 0, 0);
const HOUR = 3_600_000;
const CHARACTER_ID = 'hero-1';
const CLAIM_KEY = `bitbrawler_comeback_claim_${CHARACTER_ID}`;

const reward: PixelItemAsset = ITEM_ASSETS[0];

describe('ComebackChest', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('ne s’affiche pas sans absence mesurable', () => {
    const { container } = render(
      <ComebackChest lastActive={undefined} now={NOW} onClaim={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('ne s’affiche pas pour une absence trop courte', () => {
    const { container } = render(
      <ComebackChest lastActive={NOW - HOUR} now={NOW} onClaim={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('affiche la durée d’absence et le bonus obtenu', () => {
    render(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 26 * HOUR}
        now={NOW}
        onClaim={vi.fn()}
      />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/1 j 2 h/)).toBeInTheDocument();
    expect(screen.getByText(/rare/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ouvrir le coffret/i })).toBeInTheDocument();
  });

  it('mémorise le coffret réclamé et prévient le parent', () => {
    const onClaim = vi.fn();
    const { rerender } = render(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 26 * HOUR}
        now={NOW}
        onClaim={onClaim}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /ouvrir le coffret/i }));

    expect(onClaim).toHaveBeenCalledTimes(1);
    expect(onClaim).toHaveBeenCalledWith(expect.objectContaining({ minRarity: 'rare' }));
    expect(window.localStorage.getItem(CLAIM_KEY)).toBe(String(NOW - 26 * HOUR));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 26 * HOUR}
        now={NOW}
        onClaim={onClaim}
      />
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('propose un nouveau coffret après une absence plus récente', () => {
    render(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 26 * HOUR}
        now={NOW}
        onClaim={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /ouvrir le coffret/i }));

    render(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 4 * HOUR}
        now={NOW}
        onClaim={vi.fn()}
      />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('affiche la récompense sans bouton de réclamation', () => {
    render(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 26 * HOUR}
        now={NOW}
        reward={reward}
        onClaim={vi.fn()}
      />
    );
    expect(screen.getByText(reward.name)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ouvrir le coffret/i })).not.toBeInTheDocument();
  });

  it('permet de reporter le coffret', () => {
    const onClose = vi.fn();
    render(
      <ComebackChest
        characterId={CHARACTER_ID}
        lastActive={NOW - 26 * HOUR}
        now={NOW}
        onClaim={vi.fn()}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /plus tard/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(CLAIM_KEY)).toBeNull();
  });
});
