import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'

import { NavHit } from '@components/shared/navigation/NavHit'
import { Pressable } from '@components/shared/primitives/Pressable'
import { Text } from '@components/shared/typography/Text'
import { Icon } from '@components/shared/widgets/Icon'

export type TabOption<T extends string> = {
    readonly value: T
    readonly label: string
}

/** Every tab the page has; the first is where the page opens. */
type Tabs<T extends string> = readonly [TabOption<T>, ...TabOption<T>[]]

/** The open tab, read from `?tab=`; anything unknown opens the first. */
export function useTab<T extends string>(tabs: Tabs<T>): T {
    const [params] = useSearchParams()
    const requested = params.get('tab')
    return (tabs.find((tab) => tab.value === requested) ?? tabs[0]).value
}

/**
 * How many tabs fit beside the More button, from the widths of a hidden copy of the row.
 * Null when they all fit, or before anything could be measured.
 */
function fitting(nav: HTMLElement, measure: HTMLElement): number | null {
    const available = nav.clientWidth
    const [more, ...tabs] = [...measure.children].map(
        (child) => child.getBoundingClientRect().width
    )
    if (available === 0 || more === undefined) return null
    let all = 0
    for (const width of tabs) all += width
    if (all <= available) return null
    let used = more
    let count = 0
    for (const width of tabs) {
        if (used + width > available) break
        used += width
        count += 1
    }
    return Math.max(1, count)
}

function TabLabel({ children }: { readonly children: string }) {
    return (
        <Text as='span' mono size='xs' tone='inherit' weight={600}>
            {children}
        </Text>
    )
}

const MORE = 'More'

/**
 * The sections of one page, as links that keep the open tab in the address. Tabs that do
 * not fit on the row move into a More menu at its end; the open tab always stays on the
 * row, in place of the last one that fits.
 */
export function TabNav<T extends string>({
    label,
    tabs,
    current,
}: {
    readonly label: string
    readonly tabs: Tabs<T>
    readonly current: T
}) {
    const { pathname } = useLocation()
    const menuId = useId()
    const navRef = useRef<HTMLElement>(null)
    const measureRef = useRef<HTMLDivElement>(null)
    const moreRef = useRef<HTMLButtonElement>(null)
    const [fit, setFit] = useState<number | null>(null)
    /** The tab that was open when the menu opened: choosing another closes it. */
    const [openedOn, setOpenedOn] = useState<T | null>(null)
    const open = openedOn === current

    useEffect(() => {
        const nav = navRef.current
        const measure = measureRef.current
        if (nav === null || measure === null || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(() => {
            setFit(fitting(nav, measure))
        })
        // The copy too: when the font arrives its tabs widen while the row keeps its size.
        observer.observe(nav)
        observer.observe(measure)
        return () => {
            observer.disconnect()
        }
    }, [])

    useEffect(() => {
        if (!open) return
        const onPointer = (event: PointerEvent) => {
            if (event.target instanceof Node && navRef.current?.contains(event.target)) return
            setOpenedOn(null)
        }
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return
            setOpenedOn(null)
            moreRef.current?.focus()
        }
        document.addEventListener('pointerdown', onPointer)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('pointerdown', onPointer)
            document.removeEventListener('keydown', onKey)
        }
    }, [open])

    const first = tabs.slice(0, fit ?? tabs.length)
    const row = first.some((tab) => tab.value === current)
        ? first
        : [...first.slice(0, -1), ...tabs.filter((tab) => tab.value === current)]
    const rest = tabs.filter((tab) => !row.includes(tab))

    const link = (tab: TabOption<T>, className: string) => (
        <NavHit
            activeClassName='tab_nav_item_on'
            className={className}
            current={tab.value === current}
            key={tab.value}
            replace
            to={tab === tabs[0] ? pathname : `${pathname}?tab=${tab.value}`}
        >
            <TabLabel>{tab.label}</TabLabel>
        </NavHit>
    )

    return (
        <nav aria-label={label} className='tab_nav' ref={navRef}>
            <div className='tab_nav_row'>
                {row.map((tab) => link(tab, 'tab_nav_item'))}
                {rest.length === 0 ? null : (
                    <Pressable
                        ariaControls={menuId}
                        ariaExpanded={open}
                        className='tab_nav_item tab_nav_more'
                        onActivate={() => {
                            setOpenedOn(open ? null : current)
                        }}
                        ref={moreRef}
                    >
                        <TabLabel>{MORE}</TabLabel>
                        <Icon name='chevron' size={14} />
                    </Pressable>
                )}
            </div>
            {open && rest.length > 0 ? (
                <div className='tab_nav_menu' id={menuId}>
                    {rest.map((tab) => link(tab, 'tab_nav_menu_item'))}
                </div>
            ) : null}
            {/* A hidden copy of the whole row, to measure what fits: More first, then the tabs. */}
            <div aria-hidden className='tab_nav_measure' ref={measureRef}>
                <span className='tab_nav_item tab_nav_more'>
                    <TabLabel>{MORE}</TabLabel>
                    <Icon name='chevron' size={14} />
                </span>
                {tabs.map((tab) => (
                    <span className='tab_nav_item' key={tab.value}>
                        <TabLabel>{tab.label}</TabLabel>
                    </span>
                ))}
            </div>
        </nav>
    )
}
