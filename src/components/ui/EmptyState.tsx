import type { ReactNode } from 'react';

export interface EmptyStateProps {
    /** Message principal (ex. « NO FIGHTERS REGISTERED YET »). */
    title: string;
    subtitle?: string;
    /** Icône ou visuel optionnel au-dessus du titre. */
    icon?: ReactNode;
    /** Action(s) affichée(s) sous le texte (généralement un bouton). */
    action?: ReactNode;
    className?: string;
}

/** État vide standardisé : icône optionnelle, titre, sous-texte, action. */
export function EmptyState({ title, subtitle, icon, action, className = '' }: EmptyStateProps) {
    return (
        <div className={`empty-state ui-empty-state ${className}`.trim()} role="status">
            {icon && <div className="ui-empty-state__icon" aria-hidden="true">{icon}</div>}
            <p>{title}</p>
            {subtitle && <p className="sub-text">{subtitle}</p>}
            {action}
        </div>
    );
}
