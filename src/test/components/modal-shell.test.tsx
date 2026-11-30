import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModalShell } from '../../components/ui/ModalShell';
import { ModalHeader } from '../../components/ui/ModalHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';

function renderShell(props: Partial<Parameters<typeof ModalShell>[0]> = {}) {
    const onClose = vi.fn();
    render(
        <ModalShell onClose={onClose} labelledBy="test-title" {...props}>
            <h2 id="test-title">TITLE</h2>
            <button>Inside</button>
        </ModalShell>,
    );
    return { onClose };
}

afterEach(() => {
    document.body.classList.remove('modal-open');
});

describe('ModalShell', () => {
    it('renders a labelled dialog', () => {
        renderShell();
        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('aria-labelledby', 'test-title');
    });

    it('calls onClose on Escape', () => {
        const { onClose } = renderShell();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not call onClose on Escape while closing', () => {
        const { onClose } = renderShell({ closing: true });
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('calls onClose on overlay click but not on inner click', () => {
        const { onClose } = renderShell();
        fireEvent.click(screen.getByText('Inside'));
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('ignores overlay click and Escape when not dismissible', () => {
        const { onClose } = renderShell({ dismissible: false });
        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
        expect(onClose).not.toHaveBeenCalled();
    });

    it('locks body scroll while mounted and releases it on unmount', () => {
        const { unmount } = render(
            <ModalShell onClose={vi.fn()} label="Test">
                <p>content</p>
            </ModalShell>,
        );
        expect(document.body.classList.contains('modal-open')).toBe(true);
        unmount();
        expect(document.body.classList.contains('modal-open')).toBe(false);
    });

    it('uses aria-label when no labelledBy is provided', () => {
        render(
            <ModalShell onClose={vi.fn()} label="My dialog">
                <p>content</p>
            </ModalShell>,
        );
        expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'My dialog');
    });
});

describe('ModalHeader', () => {
    it('renders title and a labelled close button', () => {
        const onClose = vi.fn();
        render(<ModalHeader title="INVENTORY" titleId="inv-title" onClose={onClose} />);
        expect(screen.getByRole('heading', { name: 'INVENTORY' })).toHaveAttribute('id', 'inv-title');
        fireEvent.click(screen.getByRole('button', { name: 'Close inventory' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('renders leading content before the title', () => {
        render(
            <ModalHeader
                title="SETTINGS"
                onClose={vi.fn()}
                leading={<button>BACK</button>}
            />,
        );
        expect(screen.getByRole('button', { name: 'BACK' })).toBeInTheDocument();
    });
});

describe('EmptyState', () => {
    it('renders title, subtitle and action', () => {
        render(
            <EmptyState
                title="NOTHING HERE"
                subtitle="yet"
                action={<button>GO</button>}
            />,
        );
        expect(screen.getByText('NOTHING HERE')).toBeInTheDocument();
        expect(screen.getByText('yet')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'GO' })).toBeInTheDocument();
    });
});

describe('LoadingState', () => {
    it('renders a polite status with the label', () => {
        render(<LoadingState label="LOADING DATA..." />);
        const status = screen.getByRole('status');
        expect(status).toHaveTextContent('LOADING DATA...');
    });
});
