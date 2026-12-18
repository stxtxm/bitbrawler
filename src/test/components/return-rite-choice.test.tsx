import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReturnRiteChoice } from '../../components/arena/ReturnRiteChoice';
import { getReturnRiteDefinition } from '../../utils/returnRites';
import type { ReturnRiteDefinition } from '../../utils/returnRites';

const offers = (): ReturnRiteDefinition[] => [
  getReturnRiteDefinition('fervor'),
  getReturnRiteDefinition('spoils'),
  getReturnRiteDefinition('momentum'),
];

describe('ReturnRiteChoice', () => {
  it('affiche les trois cartes avec nom, icône et description', () => {
    render(<ReturnRiteChoice offers={offers()} selectedId={null} onSelect={vi.fn()} />);

    expect(screen.getByRole('group', { name: /rite/i })).toBeInTheDocument();
    for (const rite of offers()) {
      const card = screen.getByTestId(`return-rite-${rite.id}`);
      expect(card).toHaveTextContent(rite.name);
      expect(card).toHaveTextContent(rite.description);
      expect(card).toHaveAttribute('data-rarity', rite.rarity);
      expect(card).toHaveAttribute('aria-pressed', 'false');
    }
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('marque la carte sélectionnée', () => {
    render(<ReturnRiteChoice offers={offers()} selectedId="spoils" onSelect={vi.fn()} />);

    expect(screen.getByTestId('return-rite-spoils')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('return-rite-fervor')).toHaveAttribute('aria-pressed', 'false');
  });

  it('appelle onSelect au clic', async () => {
    const onSelect = vi.fn();
    render(<ReturnRiteChoice offers={offers()} selectedId={null} onSelect={onSelect} />);

    await userEvent.click(screen.getByTestId('return-rite-momentum'));

    expect(onSelect).toHaveBeenCalledWith('momentum');
  });

  it('reste utilisable au clavier', async () => {
    const onSelect = vi.fn();
    render(<ReturnRiteChoice offers={offers()} selectedId="fervor" onSelect={onSelect} />);

    await userEvent.tab();
    expect(screen.getByTestId('return-rite-fervor')).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(onSelect).toHaveBeenCalledWith('fervor');
  });

  it('ne rend rien sans offres', () => {
    const { container } = render(<ReturnRiteChoice offers={[]} selectedId={null} onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
