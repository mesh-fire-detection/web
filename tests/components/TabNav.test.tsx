// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TabNav, useTab } from '@components/shared/navigation/TabNav'

const TABS = [
    { value: 'one', label: 'One' },
    { value: 'two', label: 'Two' },
    { value: 'three', label: 'Three' },
    { value: 'four', label: 'Four' },
    { value: 'five', label: 'Five' },
] as const

/** jsdom lays nothing out: the row is 300px wide, More 70px and each tab 80px. */
const observers: (() => void)[] = []
beforeEach(() => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            private readonly callback: () => void
            constructor(callback: () => void) {
                this.callback = callback
                observers.push(callback)
            }
            observe() {
                queueMicrotask(this.callback)
            }
            disconnect() {}
        }
    )
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
        this: HTMLElement
    ) {
        return this.classList.contains('tab_nav') ? 300 : 0
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
    ) {
        return { width: this.classList.contains('tab_nav_more') ? 70 : 80 } as DOMRect
    })
})
afterEach(() => {
    cleanup()
    observers.length = 0
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

function Page() {
    const tab = useTab(TABS)
    return (
        <>
            <TabNav current={tab} label='Sections' tabs={TABS} />
            <div data-testid='open'>{tab}</div>
        </>
    )
}

async function renderAt(path: string) {
    render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route element={<Page />} path='/page' />
            </Routes>
        </MemoryRouter>
    )
    await act(async () => {})
}

const row = () =>
    within(screen.getByRole('navigation', { name: 'Sections' }))
        .getAllByRole('link')
        .map((link) => link.textContent)

describe('TabNav', () => {
    it('keeps what fits on the row and puts the rest under More', async () => {
        const user = userEvent.setup()
        await renderAt('/page')

        expect(row()).toEqual(['One', 'Two'])
        const more = screen.getByRole('button', { name: 'More' })
        expect(more.getAttribute('aria-expanded')).toBe('false')

        await user.click(more)
        expect(more.getAttribute('aria-expanded')).toBe('true')
        expect(row()).toEqual(['One', 'Two', 'Three', 'Four', 'Five'])

        await user.click(screen.getByRole('link', { name: 'Four' }))
        expect(screen.getByTestId('open').textContent).toBe('four')
        // The open tab takes the last place on the row, and the menu closes.
        expect(row()).toEqual(['One', 'Four'])
        expect(screen.getByRole('link', { name: 'Four' }).getAttribute('aria-current')).toBe('page')
    })

    it('opens with a tab from the menu already on the row', async () => {
        await renderAt('/page?tab=five')

        expect(row()).toEqual(['One', 'Five'])
    })

    it('closes the menu on Escape and on a click outside it', async () => {
        const user = userEvent.setup()
        await renderAt('/page')
        const more = screen.getByRole('button', { name: 'More' })

        await user.click(more)
        await user.keyboard('{Escape}')
        expect(more.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(more)

        await user.click(more)
        await user.click(screen.getByTestId('open'))
        expect(more.getAttribute('aria-expanded')).toBe('false')
    })
})
