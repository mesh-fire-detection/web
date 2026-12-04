import type { ReactNode } from 'react'
import { Link as RouterLink, NavLink as RouterNavLink } from 'react-router-dom'

import { opensInNewTab } from '@core/config/routes'
import { cx } from '@core/format/cx'

type NavHitProperties = {
    readonly to: string
    readonly children: ReactNode
    readonly className?: string | undefined
    readonly activeClassName?: string | undefined
    readonly end?: boolean | undefined
    readonly accessibleLabel?: string | undefined
    /**
     * Set when the caller decides what is current, as tabs held in the query do:
     * the route alone would mark every tab of the page as current.
     */
    readonly current?: boolean | undefined
    /** Replaces this history entry rather than adding one. */
    readonly replace?: boolean | undefined
}

/**
 * In-app navigation as a real `<a href>`. React Router handles the client
 * transition; middle-click, copy-link, and crawlers see a normal URL.
 */
export const NavHit = ({
    to,
    children,
    className,
    activeClassName,
    end = false,
    accessibleLabel,
    current,
    replace = false,
}: NavHitProperties) => {
    if (current !== undefined) {
        return (
            <RouterLink
                aria-current={current ? 'page' : undefined}
                aria-label={accessibleLabel}
                className={cx(className, current && activeClassName)}
                replace={replace}
                to={to}
            >
                {children}
            </RouterLink>
        )
    }
    const newTab = opensInNewTab(to)
    return (
        <RouterNavLink
            aria-label={accessibleLabel}
            className={({ isActive }) => cx(className, isActive && activeClassName)}
            end={end}
            replace={replace}
            to={to}
            target={newTab ? '_blank' : undefined}
            rel={newTab ? 'noopener' : undefined}
        >
            {children}
        </RouterNavLink>
    )
}
