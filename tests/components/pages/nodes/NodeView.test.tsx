// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SessionProvider } from '@components/app/SessionProvider'
import { UnitsProvider } from '@components/app/UnitsProvider'
import { NodePage } from '@components/pages/nodes/NodeView'

import { json, MEMBER, sentBodies, stubApi } from '../../../support/api'

import { BENCH, GATE, minutesAgo, RIDGE } from './fixtures'

afterEach(cleanup)

const SESSION = 'GET /v1/auth/get-session'
const SIGNED_IN = json({ session: {}, user: MEMBER })
const NO_READINGS = json({ from: '', to: '', truncated: false, readings: [] })
const NO_METRICS = json({ from: '', to: '', truncated: false, metrics: [] })

const Where = () => (
    <div data-testid='where'>{`${useLocation().pathname}${useLocation().search}`}</div>
)

function renderAt(path: string) {
    render(
        <MemoryRouter initialEntries={[path]}>
            <SessionProvider>
                <UnitsProvider>
                    <Routes>
                        <Route element={<NodePage />} path='/nodes/:id' />
                        <Route element={<Where />} path='*' />
                    </Routes>
                </UnitsProvider>
            </SessionProvider>
        </MemoryRouter>
    )
}

describe('Node view', () => {
    it('sends a signed-out visitor to sign in and back', async () => {
        stubApi({ [SESSION]: json(null) })
        renderAt('/nodes/sen-01')

        const where = await screen.findByTestId('where')
        expect(where.textContent).toBe('/sign-in?next=%2Fnodes%2Fsen-01&why=members')
    })

    it('shows someone else’s node approximately, with no details and no editing', async () => {
        const user = userEvent.setup()
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': NO_METRICS,
        })
        renderAt('/nodes/sen-01?tab=details')

        // The first page this file renders: importing it can take a while under a full run.
        expect(
            await screen.findByRole(
                'heading',
                { level: 1, name: 'Ridge sensor' },
                { timeout: 10_000 }
            )
        ).toBeDefined()
        expect(screen.getByText('about 47.4365° N, 121.7695° W')).toBeDefined()
        expect(
            screen.getByText(
                'Shown to within about a kilometre. Exact positions are for the people on a node.'
            )
        ).toBeDefined()
        expect(screen.queryByRole('button', { name: 'Edit node' })).toBeNull()
        expect(screen.queryByRole('heading', { name: 'Details' })).toBeNull()
        expect(screen.queryByText('Yours')).toBeNull()
        expect(screen.queryByRole('heading', { name: 'Owners' })).toBeNull()
        expect(screen.queryByRole('link', { name: 'Open in Connect' })).toBeNull()

        await user.click(screen.getByRole('link', { name: 'Sensors' }))
        expect(await screen.findByRole('heading', { name: 'Sensors' })).toBeDefined()
        expect(screen.getByText('No data from this node in the last 30 days.')).toBeDefined()
    })

    it('fills the /connect view from the server, with the latest reading and its history', async () => {
        const user = userEvent.setup()
        const temperature = 'environmentMetrics.temperature'
        const api = stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/metrics': json({
                from: '',
                to: '',
                truncated: false,
                metrics: [
                    { batteryPct: 88, voltage: 4.02, uptimeS: 60, recordedAt: minutesAgo(5) },
                ],
            }),
            'GET /v1/nodes/sen-01/readings': [
                json({ from: '', to: '', truncated: true, readings: [] }),
                json({
                    from: '',
                    to: '',
                    truncated: false,
                    readings: [
                        { metric: temperature, value: 11.5, recordedAt: minutesAgo(120) },
                        { metric: temperature, value: 12.25, recordedAt: minutesAgo(5) },
                    ],
                }),
            ],
        })
        renderAt('/nodes/sen-01?tab=sensors')
        const tiles = () =>
            screen
                .getAllByRole('button')
                .map((button) => button.getAttribute('aria-label'))
                .filter((label) =>
                    ['Temperature', 'Battery', 'Voltage', 'IAQ'].includes(label ?? '')
                )

        expect(await screen.findAllByText('12.25 °C')).not.toHaveLength(0)
        expect(screen.queryByText('Signal')).toBeNull()
        // Only what the node reported, and power has a tab of its own.
        expect(tiles()).toEqual(['Temperature'])
        await user.click(screen.getByRole('button', { name: 'Temperature' }))
        expect(screen.getByText('2 readings')).toBeDefined()
        expect(screen.getByText('From the Mesh Fire Detection server.')).toBeDefined()

        await user.click(screen.getByRole('link', { name: 'Power' }))
        expect(screen.getAllByText('88 %')).not.toHaveLength(0)
        expect(tiles()).toEqual(['Battery', 'Voltage'])
        // A truncated range is missing its newest rows, so it asks for a shorter one,
        // and the tabs share what was loaded.
        const readingCalls = api.mock.calls.filter(([url]) => url.includes('/readings'))
        expect(readingCalls).toHaveLength(2)
    })

    it('shows a gateway without sensors as power only, with no battery and no -0 V', async () => {
        // A gateway on USB with its battery gone: 101 stored as 100, voltage just under zero.
        const metrics = [3, 2, 1].map((minutes) => ({
            batteryPct: 100,
            voltage: -0.001,
            uptimeS: 60,
            recordedAt: minutesAgo(minutes * 5),
        }))
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({
                node: {
                    ...RIDGE,
                    power: {
                        pluggedIn: true,
                        charging: false,
                        batteryPct: null,
                        battery: 'none',
                        at: minutesAgo(5),
                    },
                },
            }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': json({ from: '', to: '', truncated: false, metrics }),
        })
        renderAt('/nodes/sen-01?tab=power')

        expect(await screen.findByRole('heading', { name: 'History · Battery' })).toBeDefined()
        expect(
            screen.getByText('Select any tile to see its history in the chart below.')
        ).toBeDefined()
        expect(screen.getByText('No battery')).toBeDefined()
        expect(screen.getByText('No battery connected, or it is flat')).toBeDefined()
        expect(document.body.textContent).not.toContain('-0 V')
        // Sensors it never reported are left out.
        await userEvent.setup().click(screen.getByRole('link', { name: 'Sensors' }))
        expect(screen.queryByText('Environment · BME680')).toBeNull()
        expect(screen.queryByText('Particles · PMSA003I')).toBeNull()
        expect(screen.queryByRole('button', { name: 'Temperature' })).toBeNull()
    })

    it('on a wide screen, keeps the history beside the tiles rather than under one', async () => {
        const user = userEvent.setup()
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1400)
        const metrics = Array.from({ length: 3 }, (_, hour) => ({
            batteryPct: 80 - hour,
            voltage: 4 - hour * 0.01,
            uptimeS: 60,
            recordedAt: minutesAgo((3 - hour) * 60),
        }))
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': json({ from: '', to: '', truncated: false, metrics }),
        })
        renderAt('/nodes/sen-01?tab=power')

        const voltage = await screen.findByRole('button', { name: 'Voltage' })
        await user.click(voltage)

        const history = document.querySelector(
            `#${CSS.escape(voltage.getAttribute('aria-controls') ?? '')}`
        )
        expect(history?.closest('.nearby_split_chart')).not.toBeNull()
        expect(voltage.nextElementSibling).toBeNull()
        expect(screen.getAllByRole('heading', { name: 'History · Voltage' })).toHaveLength(1)
        vi.restoreAllMocks()
    })

    it('charts battery history and how fast it drains when the battery tile is picked', async () => {
        const user = userEvent.setup()
        // 80 % falling to 74 % over 12 hours: 12 % a day, about 6 days left.
        const metrics = Array.from({ length: 13 }, (_, hour) => ({
            batteryPct: 80 - hour * 0.5,
            voltage: 4 - hour * 0.01,
            uptimeS: 60,
            recordedAt: minutesAgo((12 - hour) * 60 + 1),
        }))
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': json({ from: '', to: '', truncated: false, metrics }),
        })
        renderAt('/nodes/sen-01?tab=power')

        await user.click(await screen.findByRole('button', { name: 'Battery' }))
        expect(screen.getByRole('heading', { name: 'History · Battery' })).toBeDefined()
        expect(screen.getByRole('img', { name: 'Chart of Battery' })).toBeDefined()
        expect(screen.getByText('13 readings')).toBeDefined()
        expect(screen.getByText('−12 % a day')).toBeDefined()
        expect(screen.getByText(/reaches 0 % in about 6\.2 days/)).toBeDefined()

        const voltage = screen.getByRole('button', { name: 'Voltage' })
        await user.click(voltage)
        expect(screen.getByRole('heading', { name: 'History · Voltage' })).toBeDefined()
        // The history opens right after the tile picked, and the tile says so.
        const history = voltage.nextElementSibling
        expect(history?.id).toBe(voltage.getAttribute('aria-controls'))
        expect(
            within(history as HTMLElement).getByRole('heading', { name: 'History · Voltage' })
        ).toBeDefined()
        expect(screen.getByRole('button', { name: 'Battery' }).hasAttribute('aria-controls')).toBe(
            false
        )
        expect(screen.getByText('−0.24 V a day')).toBeDefined()
        // 4.00 V (≈ 82 %) to 3.88 V (≈ 69 %) in 12 hours: about 25 % a day.
        expect(screen.getByText(/By voltage, that is about −24\.8 % a day/)).toBeDefined()
        expect(screen.getByText('Latest 3.88 V (≈ 69 %) ·', { exact: false })).toBeDefined()
    })

    it('opens more details, with server telemetry and what this browser saved', async () => {
        const user = userEvent.setup()
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': json({
                from: '',
                to: '',
                truncated: false,
                metrics: [
                    { batteryPct: null, voltage: null, uptimeS: 60, recordedAt: minutesAgo(5) },
                ],
            }),
        })
        renderAt('/nodes/sen-01?tab=details')

        await user.click(await screen.findByRole('button', { name: 'More details' }))

        expect(screen.getByText('Other reported telemetry')).toBeDefined()
        expect(screen.getByText(/60 s/u)).toBeDefined()
        expect(screen.getByText('This browser has not connected to this node.')).toBeDefined()
        expect(screen.queryByText('Connections and faults')).toBeNull()
    })

    it('shows the people on a node what browsers recorded, kept on the server', async () => {
        const user = userEvent.setup()
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/n-0001': json({ node: BENCH }),
            'GET /v1/nodes/n-0001/readings': NO_READINGS,
            'GET /v1/nodes/n-0001/metrics': NO_METRICS,
            'GET /v1/nodes/n-0001/events': json({
                events: [{ kind: 'restarted', at: minutesAgo(5) }],
            }),
        })
        renderAt('/nodes/n-0001?tab=details')

        await user.click(await screen.findByRole('button', { name: 'More details' }))

        expect(screen.getByText('BNCH')).toBeDefined()
        expect(screen.getByText('Client')).toBeDefined()
        expect(await screen.findByText('Node restarted')).toBeDefined()
    })

    it('says what the network knows, and links to the map and to Connect', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/n-0001': json({ node: BENCH }),
            'GET /v1/nodes/n-0001/readings': NO_READINGS,
            'GET /v1/nodes/n-0001/metrics': NO_METRICS,
        })
        renderAt('/nodes/n-0001')

        expect(await screen.findByText('Not in use')).toBeDefined()
        expect(screen.getByRole('link', { name: 'View on map' }).getAttribute('href')).toBe(
            '/map?nodes=n-0001'
        )
        expect(screen.getByRole('link', { name: 'Open in Connect' }).getAttribute('href')).toBe(
            '/connect'
        )
    })

    it('draws the path to the server and lists the nodes around it', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': NO_METRICS,
            'GET /v1/nodes/sen-01/path': json({
                deliveries: [
                    {
                        gateway: { id: 'cel-01', name: 'Truck Road Gate' },
                        hops: 2,
                        lastAt: minutesAgo(1),
                        signal: null,
                        connections: [
                            { via: 'notecard', network: 'cellular', lastUsedAt: minutesAgo(1) },
                        ],
                    },
                ],
                nearby: [
                    {
                        node: {
                            id: 'sen-02',
                            name: 'Lower sensor',
                            meshId: '!a1b20002',
                            hardware: 'RAK4631',
                            firmware: null,
                            batteryPct: 92,
                        },
                        hears: { snr: 4, rssi: null, at: minutesAgo(30) },
                        heardBy: null,
                    },
                ],
            }),
        })
        renderAt('/nodes/sen-01?tab=network')

        expect(
            await screen.findByLabelText(
                'Ridge sensor, Radio · passed along by 2 nodes to Truck Road Gate, Cellular (Notecard) to Notehub (Blues cloud), Internet to Mesh Fire Detection'
            )
        ).toBeDefined()
        expect(screen.getByRole('link', { name: 'Truck Road Gate' }).getAttribute('href')).toBe(
            '/nodes/cel-01'
        )
        expect(screen.getByRole('link', { name: 'Lower sensor' })).toBeDefined()
        expect(screen.getByText('Good · 4 dB')).toBeDefined()
        expect(screen.getByText('Battery 92 %')).toBeDefined()
    })

    it('times each route by the way this node’s data went, newest first', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': NO_METRICS,
            'GET /v1/nodes/sen-01/path': json({
                deliveries: [
                    {
                        gateway: { id: 'cel-01', name: 'Truck Road Gate' },
                        hops: 0,
                        lastAt: minutesAgo(2),
                        signal: null,
                        connections: [
                            { via: 'notecard', network: 'cellular', lastUsedAt: minutesAgo(2) },
                            { via: 'mqtt', network: 'wifi', lastUsedAt: minutesAgo(3 * 24 * 60) },
                        ],
                    },
                ],
                nearby: [],
            }),
        })
        renderAt('/nodes/sen-01?tab=network')

        const cellular = await screen.findByText('Through Truck Road Gate · Cellular (Notecard)')
        const wifi = screen.getByText('Through Truck Road Gate · Wi-Fi')
        expect(screen.getByText('Last used 2 min ago')).toBeDefined()
        expect(screen.getByText('Last used 3 d ago')).toBeDefined()
        expect(screen.getAllByText('2 min ago')).toHaveLength(1)
        expect(screen.getAllByText('3 d ago')).toHaveLength(1)
        expect(
            cellular.compareDocumentPosition(wifi) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
    })

    it('shows how strong each link on the path was, and when it was measured', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': NO_METRICS,
            'GET /v1/nodes/sen-01/path': json({
                deliveries: [
                    {
                        gateway: { id: 'cel-01', name: 'Truck Road Gate' },
                        hops: 0,
                        lastAt: minutesAgo(2),
                        signal: { snr: -10.5, rssi: -97, at: minutesAgo(4) },
                        connections: [
                            {
                                via: 'notecard',
                                network: 'cellular',
                                lastUsedAt: minutesAgo(2),
                                signal: {
                                    quality: 'good',
                                    bars: 3,
                                    maxBars: 4,
                                    rssi: -78,
                                    at: minutesAgo(5 * 60),
                                },
                            },
                        ],
                    },
                ],
                nearby: [],
            }),
        })
        renderAt('/nodes/sen-01?tab=network')

        const lora = await screen.findByText('Fair signal')
        expect(lora.parentElement?.textContent).toBe(
            'Fair signal · -10.5 dB · -97 dBm · measured 4 min ago'
        )
        expect(screen.getByText('Good signal').parentElement?.textContent).toBe(
            'Good signal · 3 of 4 bars · -78 dBm · measured 5 h ago'
        )
        expect(screen.queryByText('Signal not measured')).toBeNull()
    })

    it('says a link was not measured rather than guessing', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/sen-01': json({ node: RIDGE }),
            'GET /v1/nodes/sen-01/readings': NO_READINGS,
            'GET /v1/nodes/sen-01/metrics': NO_METRICS,
            'GET /v1/nodes/sen-01/path': json({
                deliveries: [
                    {
                        gateway: { id: 'cel-01', name: 'Truck Road Gate' },
                        hops: 2,
                        lastAt: minutesAgo(2),
                        signal: null,
                        connections: [{ via: 'mqtt', network: 'wifi', lastUsedAt: minutesAgo(2) }],
                    },
                ],
                nearby: [],
            }),
        })
        renderAt('/nodes/sen-01?tab=network')

        // The radio link and the gateway's Wi-Fi, but not the internet beyond them.
        expect(await screen.findAllByText('Signal not measured')).toHaveLength(2)
    })

    it('shows what a node does and how it connects, most recent first', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/cel-01': json({ node: GATE }),
            'GET /v1/nodes/cel-01/readings': NO_READINGS,
            'GET /v1/nodes/cel-01/metrics': NO_METRICS,
        })
        renderAt('/nodes/cel-01')

        expect(await screen.findByText('Gateway, Sensor')).toBeDefined()
        expect(screen.getByText('Notecard · Cellular, 2 min ago')).toBeDefined()
        expect(screen.getByText('MQTT · Wi-Fi, not used yet')).toBeDefined()
    })

    it('works out roles from the chosen type when the backend does not send them', async () => {
        const { roles: _roles, connections: _connections, ...older } = GATE
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/cel-01': json({ node: older }),
            'GET /v1/nodes/cel-01/readings': NO_READINGS,
            'GET /v1/nodes/cel-01/metrics': NO_METRICS,
        })
        renderAt('/nodes/cel-01')

        expect(await screen.findByText('Gateway')).toBeDefined()
    })

    it('gives the people on a node its details and editing, and saves their changes', async () => {
        const user = userEvent.setup()
        const saved = { ...BENCH, name: 'Bench node 2', type: 'sensor' as const }
        const api = stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/n-0001': json({ node: BENCH }),
            'GET /v1/nodes/n-0001/readings': NO_READINGS,
            'GET /v1/nodes/n-0001/metrics': NO_METRICS,
            'PATCH /v1/nodes/n-0001': json({ node: saved }),
        })
        renderAt('/nodes/n-0001?tab=details')

        expect(await screen.findByText('Yours')).toBeDefined()
        expect(screen.getByText('0a1b2c3d4e5f6a7b')).toBeDefined()
        expect(screen.getByText('On the shelf above the bench.')).toBeDefined()
        expect(screen.getByRole('heading', { name: 'Owners' })).toBeDefined()
        expect(screen.getByText('Grace Hopper')).toBeDefined()

        await user.click(screen.getByRole('button', { name: 'Edit node' }))
        expect(screen.queryByLabelText('Firmware')).toBeNull()
        expect(screen.getByText(/not a GPS reading from the node; anything/u)).toBeDefined()
        const name = screen.getByLabelText('Name')
        await user.clear(name)
        await user.type(name, 'Bench node 2')
        await user.selectOptions(screen.getByLabelText('Type'), 'sensor')
        await user.click(screen.getByRole('button', { name: 'Save' }))

        expect(await screen.findByText('Saved.')).toBeDefined()
        expect(screen.getByRole('heading', { level: 1, name: 'Bench node 2' })).toBeDefined()
        expect(sentBodies(api, '/v1/nodes/n-0001')).toEqual([
            {
                name: 'Bench node 2',
                type: 'sensor',
                position: [-121.7861, 47.4402],
                elevationM: 187,
                antennaHeightM: null,
                deployedOn: null,
                note: 'On the shelf above the bench.',
                exactPosition: false,
                powerSource: null,
            },
        ])
    })

    it('names a bad field without calling the server', async () => {
        const user = userEvent.setup()
        const api = stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/n-0001': json({ node: BENCH }),
            'GET /v1/nodes/n-0001/readings': NO_READINGS,
            'GET /v1/nodes/n-0001/metrics': NO_METRICS,
        })
        renderAt('/nodes/n-0001?tab=details')

        await user.click(await screen.findByRole('button', { name: 'Edit node' }))
        await user.clear(screen.getByLabelText('Latitude'))
        await user.type(screen.getByLabelText('Latitude'), '95')
        await user.click(screen.getByRole('button', { name: 'Save' }))

        expect(await screen.findByText('Enter a latitude between -90 and 90.')).toBeDefined()
        expect(sentBodies(api, '/v1/nodes/n-0001')).toEqual([])
    })

    it('opens on the overview, and shows each tab’s own part', async () => {
        const user = userEvent.setup()
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/n-0001': json({ node: BENCH }),
            'GET /v1/nodes/n-0001/readings': NO_READINGS,
            'GET /v1/nodes/n-0001/metrics': NO_METRICS,
        })
        renderAt('/nodes/n-0001')

        expect(await screen.findByText('Connects via')).toBeDefined()
        expect(screen.queryByRole('heading', { name: 'Owners' })).toBeNull()
        await user.click(screen.getByRole('link', { name: 'Details' }))

        expect(screen.getByRole('heading', { name: 'Owners' })).toBeDefined()
        expect(screen.queryByText('Connects via')).toBeNull()
    })

    it('says a node it cannot see is not found', async () => {
        stubApi({
            [SESSION]: SIGNED_IN,
            'GET /v1/nodes/n-0009': json(
                { error: { code: 'not_found', message: 'Node not found' } },
                404
            ),
        })
        renderAt('/nodes/n-0009')

        expect(await screen.findByText('Node not found')).toBeDefined()
        expect(screen.getByRole('link', { name: 'All nodes' }).getAttribute('href')).toBe('/nodes')
    })
})
