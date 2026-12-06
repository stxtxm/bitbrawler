import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const perf = vi.hoisted(() => ({ low: false }));

vi.mock('../../hooks/useLowPerformanceMode', () => ({
  useLowPerformanceMode: () => perf.low,
}));

import { GoldenWisp } from '../../components/GoldenWisp';

describe('GoldenWisp', () => {
  beforeEach(() => {
    perf.low = false;
  });

  it('se rend en sprite pixel doré avec son halo', () => {
    const { container } = render(<GoldenWisp onTap={vi.fn()} />);

    const wisp = screen.getByTestId('golden-wisp');
    const canvas = container.querySelector('canvas');

    expect(wisp.tagName).toBe('BUTTON');
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute('data-glow', 'on');
    expect(wisp).toHaveAttribute('data-low-perf', 'false');
    expect(wisp).not.toHaveClass('golden-wisp-low-perf');
  });

  it('appelle onTap au clic et stoppe la propagation vers la scène', () => {
    const onTap = vi.fn();
    const onParentClick = vi.fn();

    render(
      <div onClick={onParentClick}>
        <GoldenWisp onTap={onTap} />
      </div>,
    );

    fireEvent.click(screen.getByTestId('golden-wisp'));

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it('stoppe aussi la propagation du pointerdown (tap)', () => {
    const onParentPointerDown = vi.fn();

    render(
      <div onPointerDown={onParentPointerDown}>
        <GoldenWisp onTap={vi.fn()} />
      </div>,
    );

    fireEvent.pointerDown(screen.getByTestId('golden-wisp'));

    expect(onParentPointerDown).not.toHaveBeenCalled();
  });

  it('désactive la pulsation continue en mode basse performance', () => {
    perf.low = true;

    render(<GoldenWisp onTap={vi.fn()} />);

    const wisp = screen.getByTestId('golden-wisp');
    expect(wisp).toHaveAttribute('data-low-perf', 'true');
    expect(wisp).toHaveClass('golden-wisp-low-perf');
  });
});
