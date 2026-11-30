import type { ReactNode } from 'react';

export interface ModalHeaderProps {
    title: string;
    /** id passé à l'`h2` pour `aria-labelledby` du ModalShell. */
    titleId?: string;
    onClose: () => void;
    /** Libellé du bouton fermer (défaut : « Close <title> »). */
    closeLabel?: string;
    /** Contenu avant le titre (ex. bouton retour des sous-vues settings). */
    leading?: ReactNode;
    className?: string;
    titleClassName?: string;
    closeClassName?: string;
}

/**
 * En-tête de modale standardisé : titre pixel + bouton fermer accessible.
 * Les classes par défaut reprennent le style `.inventory-header` existant ;
 * passer `className`/`titleClassName`/`closeClassName` pour un skin dédié.
 */
export function ModalHeader({
    title,
    titleId,
    onClose,
    closeLabel,
    leading,
    className = 'inventory-header',
    titleClassName = 'inventory-title',
    closeClassName = 'inventory-close',
}: ModalHeaderProps) {
    return (
        <div className={className}>
            <div className="modal-header-titles">
                {leading}
                <h2 className={titleClassName} id={titleId}>
                    {title}
                </h2>
            </div>
            <button
                type="button"
                className={closeClassName}
                onClick={onClose}
                aria-label={closeLabel ?? `Close ${title.toLowerCase()}`}
            >
                ×
            </button>
        </div>
    );
}
