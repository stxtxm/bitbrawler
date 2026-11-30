import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useRovingTabs, type RovingTabsOptions } from '../../hooks/useRovingTabs';

function TabsHarness<T extends string>({
    tabs,
    activeTab,
    onChange,
    isDisabled,
    idPrefix = 't',
}: RovingTabsOptions<T>) {
    const { listRef, handleKeyDown, getTabProps } = useRovingTabs<T>({
        tabs,
        activeTab,
        onChange,
        isDisabled,
        idPrefix,
    });
    return (
        <div ref={listRef} role="tablist" onKeyDown={handleKeyDown}>
            {tabs.map((tab) => (
                <button key={tab} type="button" {...getTabProps(tab)}>
                    {tab}
                </button>
            ))}
        </div>
    );
}

describe('useRovingTabs', () => {
    it('moves to the next tab with ArrowRight and activates it', () => {
        const onChange = vi.fn();
        render(<TabsHarness tabs={['a', 'b', 'c']} activeTab="a" onChange={onChange} />);
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
        expect(onChange).toHaveBeenCalledWith('b');
    });

    it('wraps around with ArrowLeft from the first tab', () => {
        const onChange = vi.fn();
        render(<TabsHarness tabs={['a', 'b', 'c']} activeTab="a" onChange={onChange} />);
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft' });
        expect(onChange).toHaveBeenCalledWith('c');
    });

    it('jumps to first/last with Home/End', () => {
        const onChange = vi.fn();
        render(<TabsHarness tabs={['a', 'b', 'c']} activeTab="b" onChange={onChange} />);
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' });
        expect(onChange).toHaveBeenCalledWith('c');
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Home' });
        expect(onChange).toHaveBeenCalledWith('a');
    });

    it('skips disabled tabs during keyboard navigation', () => {
        const onChange = vi.fn();
        render(
            <TabsHarness
                tabs={['a', 'b', 'c']}
                activeTab="a"
                onChange={onChange}
                isDisabled={(tab) => tab === 'b'}
            />,
        );
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
        expect(onChange).toHaveBeenCalledWith('c');
    });

    it('sets roving tabindex and ARIA wiring on tabs', () => {
        render(<TabsHarness tabs={['a', 'b']} activeTab="a" onChange={vi.fn()} />);
        const tabA = screen.getByRole('tab', { name: 'a' });
        const tabB = screen.getByRole('tab', { name: 'b' });
        expect(tabA).toHaveAttribute('tabindex', '0');
        expect(tabA).toHaveAttribute('aria-selected', 'true');
        expect(tabB).toHaveAttribute('tabindex', '-1');
        expect(tabB).toHaveAttribute('aria-selected', 'false');
        expect(tabA).toHaveAttribute('aria-controls', 't-panel-a');
        expect(tabA).toHaveAttribute('id', 't-tab-a');
    });

    it('ignores unrelated keys', () => {
        const onChange = vi.fn();
        render(<TabsHarness tabs={['a', 'b']} activeTab="a" onChange={onChange} />);
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Enter' });
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Tab' });
        expect(onChange).not.toHaveBeenCalled();
    });
});
