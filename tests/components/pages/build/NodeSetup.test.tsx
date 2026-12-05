// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useSession } from '@components/app/SessionProvider'
import { NodeSetup } from '@components/pages/build/NodeSetup'
import { fetchJoiningSettings, type JoiningSettings } from '@core/api/joining'
import { addMyNodes } from '@core/api/people'
import { setUpSerialNode, type SetupKind } from '@core/nearby/transport/setup'

vi.mock('@components/app/SessionProvider', () => ({ useSession: vi.fn() }))
vi.mock('@core/api/joining', () => ({ fetchJoiningSettings: vi.fn() }))
vi.mock('@core/api/people', () => ({ addMyNodes: vi.fn() }))
vi.mock('@core/nearby/transport/serial', () => ({
    serialSupport: () => 'available',
}))
vi.mock('@core/nearby/transport/setup', () => ({ setUpSerialNode: vi.fn() }))

const SETTINGS: JoiningSettings = {
    channel: { name: 'MFD', psk: 'a2V5' },
    lora: { region: 'US', modemPreset: 'LONG_FAST' },
}
const RESULT = {
    nodeNum: 0x80_2c_f6_4c,
    name: 'MFD Base f64c',
    hardware: 'RAK4631',
    firmware: '2.7.26.a8fad14',
    hardwareId: 'f1056044',
    kind: 'base' as const,
}

function signedIn(status: 'signed_in' | 'signed_out') {
    vi.mocked(useSession).mockReturnValue({
        session:
            status === 'signed_in'
                ? {
                      status,
                      user: {
                          id: 'u1',
                          name: 'Pavel',
                          email: 'p@example.org',
                          role: 'user',
                      },
                  }
                : { status, reason: null },
    } as unknown as ReturnType<typeof useSession>)
}

const renderSetup = () =>
    render(
        <MemoryRouter>
            <NodeSetup />
        </MemoryRouter>
    )

/** Runs the real settings callback, as setUpSerialNode does after the port is chosen. */
function setUpWith(result: (Omit<typeof RESULT, 'kind'> & { kind: SetupKind }) | null) {
    vi.mocked(setUpSerialNode).mockImplementation(async (_kind, loadSettings) => {
        await loadSettings()
        return result
    })
}

beforeEach(() => {
    signedIn('signed_in')
    vi.mocked(fetchJoiningSettings).mockResolvedValue({
        ok: true,
        data: SETTINGS,
    })
})

afterEach(() => {
    cleanup()
    vi.resetAllMocks()
})

describe('Node setup', () => {
    it('asks a signed-out builder to sign in and keeps the action off', () => {
        signedIn('signed_out')
        renderSetup()
        expect(screen.getByRole('button', { name: 'Set up node' }).hasAttribute('disabled')).toBe(
            true
        )
        expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
            '/sign-in?next=/firmware'
        )
    })

    it('sets up the chosen kind and registers the node with it', async () => {
        setUpWith({ ...RESULT, name: 'MFD Sensor f64c', kind: 'sensor' })
        vi.mocked(addMyNodes).mockResolvedValue({ ok: true, data: [] })
        renderSetup()
        fireEvent.click(screen.getByRole('button', { name: 'Sensor' }))
        fireEvent.click(screen.getByRole('button', { name: 'Set up node' }))

        expect(
            await within(screen.getByRole('status')).findByText(
                'Set up and registered as Sensor: MFD Sensor f64c'
            )
        ).toBeDefined()
        expect(vi.mocked(setUpSerialNode).mock.calls[0]?.[0]).toBe('sensor')
        expect(fetchJoiningSettings).toHaveBeenCalledOnce()
        const { kind: _kind, ...node } = RESULT
        expect(addMyNodes).toHaveBeenCalledWith([
            { ...node, name: 'MFD Sensor f64c', type: 'sensor' },
        ])
    })

    it('lets the node tell its kind unless one is picked', async () => {
        setUpWith({ ...RESULT, name: 'MFD Cellular f64c', kind: 'cellular' })
        vi.mocked(addMyNodes).mockResolvedValue({ ok: true, data: [] })
        renderSetup()
        fireEvent.click(screen.getByRole('button', { name: 'Set up node' }))

        expect(
            await within(screen.getByRole('status')).findByText(
                'Set up and registered as Cellular: MFD Cellular f64c'
            )
        ).toBeDefined()
        expect(vi.mocked(setUpSerialNode).mock.calls[0]?.[0]).toBe('auto')
        expect(vi.mocked(addMyNodes).mock.calls[0]?.[0][0]?.type).toBe('cellular')
    })

    it('says so when the node is set up but registering fails', async () => {
        setUpWith(RESULT)
        vi.mocked(addMyNodes).mockResolvedValue({
            ok: false,
            error: 'unreachable',
        })
        renderSetup()
        fireEvent.click(screen.getByRole('button', { name: 'Set up node' }))
        expect(
            await within(screen.getByRole('status')).findByText(/registering it failed/)
        ).toBeDefined()
    })

    it('stops before touching the node when the server gives no channel', async () => {
        vi.mocked(fetchJoiningSettings).mockResolvedValue({
            ok: false,
            error: 'unreachable',
        })
        setUpWith(RESULT)
        renderSetup()
        fireEvent.click(screen.getByRole('button', { name: 'Set up node' }))
        expect(
            await within(screen.getByRole('status')).findByText(
                /could not give out the private channel/
            )
        ).toBeDefined()
        expect(addMyNodes).not.toHaveBeenCalled()
    })

    it('reports other settings after the restart without registering', async () => {
        vi.mocked(setUpSerialNode).mockRejectedValue(
            new DOMException('The node reports other settings', 'OperationError')
        )
        renderSetup()
        fireEvent.click(screen.getByRole('button', { name: 'Set up node' }))
        expect(
            await within(screen.getByRole('status')).findByText(/restarted with other settings/)
        ).toBeDefined()
        expect(addMyNodes).not.toHaveBeenCalled()
    })

    it('returns to idle when the port chooser is cancelled', async () => {
        setUpWith(null)
        renderSetup()
        fireEvent.click(screen.getByRole('button', { name: 'Set up node' }))
        await vi.waitFor(() => {
            expect(
                screen.getByRole('button', { name: 'Set up node' }).hasAttribute('disabled')
            ).toBe(false)
        })
        expect(screen.getByRole('status').textContent).toBe('')
        expect(addMyNodes).not.toHaveBeenCalled()
    })
})
