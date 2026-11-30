import { type CSSProperties, type ReactNode } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useModalScrollLock } from '../../hooks/useModalScrollLock';

export interface ModalShellProps {
    children: ReactNode;
    /** Fermeture au clic sur l'overlay et à la touche Échap. */
    onClose?: () => void;
    /** false = modale non dismissible (pas de clic-overlay ni Escape). */
    dismissible?: boolean;
    /** Modale en animation de sortie : plus de focus trap ni Escape. */
    closing?: boolean;
    /** Libellé accessible quand pas de `labelledBy` (recommandé : id du titre visible). */
    label?: string;
    labelledBy?: string;
    overlayClassName?: string;
    modalClassName?: string;
    modalStyle?: CSSProperties;
}

/**
 * Shell de modale unifié : overlay `.retro-modal-overlay`, panneau
 * `.retro-modal` avec `role="dialog"`/`aria-modal`, focus trap + Échap via
 * `useFocusTrap`, et verrou de scroll du body.
 *
 * L'animation de sortie reste pilotée par `useModalExitTransition` côté
 * parent : passer `closing` pour jouer la transition inverse.
 */
export function ModalShell({
    children,
    onClose,
    dismissible = true,
    closing = false,
    label,
    labelledBy,
    overlayClassName = '',
    modalClassName = '',
    modalStyle,
}: ModalShellProps) {
    const modalRef = useFocusTrap<HTMLDivElement>(
        !closing,
        dismissible ? onClose : undefined,
    );

    useModalScrollLock(true);

    const overlayClasses = [
        'retro-modal-overlay',
        overlayClassName,
        closing ? 'closing' : '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div
            className={overlayClasses}
            onClick={dismissible ? onClose : undefined}
        >
            <div
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-label={labelledBy ? undefined : label}
                aria-labelledby={labelledBy}
                className={`retro-modal ${modalClassName}`.trim()}
                style={modalStyle}
                onClick={(event) => event.stopPropagation()}
            >
                {children}
            </div>
        </div>
    );
}
