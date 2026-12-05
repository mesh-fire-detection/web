// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PacketHistory } from '@components/pages/build/satellite/history/PacketHistory'
import { SatelliteList } from '@components/pages/build/satellite/history/SatelliteList'
import type { UploadState } from '@components/pages/build/satellite/history/useHistoryUpload'
import { useStoredHistory } from '@components/pages/build/satellite/history/useStoredHistory'
import type { StoredPacket } from '@core/api/satellite'

import { json, stubApi } from '../../../../../support/api'

const PACKET: StoredPacket = {
    id: 2,
    heardAt: '2026-10-27T11:58:01.873Z',
    kind: 'packet',
    status: 0,
    profileId: 'cstp-2-2',
    mode: 'auto',
    frequencyHz: 437_050_000,
    bandwidthHz: 62_500,
    spreadingFactor: 7,
    codingRate: 5,
    syncWord: '0x12',
    rssiDbm: -119,
    snrDb: -9.75,
    frequencyErrorHz: 8048,
    lengthBytes: 59,
    payloadHex: 'A2EA',
    source: 'station',
    station: 'cube.local',
    board: 'MFDR_1234',
}
const FAILURE: StoredPacket = {
    ...PACKET,
    id: 1,
    kind: 'error',
    status: -7,
    lengthBytes: 0,
    payloadHex: '',
    source: 'browser',
    station: null,
}
const HEARD = {
    profiles: [
        {
            profileId: 'cstp-2-2',
            packets: 1,
            errors: 1,
            firstHeardAt: PACKET.heardAt,
            lastHeardAt: PACKET.heardAt,
            bestRssiDbm: -119,
            bestSnrDb: -9.75,
        },
    ],
}

function Sections({
    upload = { status: 'idle' },
    connected = false,
    signedIn = false,
}: {
    readonly upload?: UploadState
    readonly connected?: boolean
    readonly signedIn?: boolean
}) {
    const history = useStoredHistory()
    return (
        <>
            <PacketHistory
                history={history}
                connected={connected}
                signedIn={signedIn}
                upload={upload}
            />
            <SatelliteList
                heard={history.heard}
                tles={[]}
                location={null}
                tleBusy={false}
                tleError={false}
                onFetchTles={vi.fn()}
            />
        </>
    )
}

afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
})

describe('packet history section', () => {
    it('shows stored packets without a receiver, and filters failed receptions apart', async () => {
        const fetchMock = stubApi({
            'GET /v1/satellite/packets': [
                json({ packets: [PACKET], next: null }),
                json({ packets: [FAILURE], next: null }),
            ],
            'GET /v1/satellite/heard': json(HEARD),
        })
        render(<Sections />)

        const table = await screen.findByRole('table', { name: 'Packet history' })
        const row = within(table).getByText('2026-10-27 11:58:01').closest('tr')
        expect(row).not.toBeNull()
        const cells = within(row as HTMLElement)
        expect(cells.getByText('Packet')).toBeTruthy()
        expect(cells.getByText('cstp-2-2')).toBeTruthy()
        expect(cells.getByText('437.0500 MHz')).toBeTruthy()
        expect(cells.getByText('-119.0 dBm')).toBeTruthy()
        expect(cells.getByText('+8048 Hz')).toBeTruthy()
        expect(cells.getByText('cube.local')).toBeTruthy()
        expect(screen.getByText(/Connect a receiver to add its packets/u)).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'Failed receptions' }))
        expect(await screen.findByText('Failed -7')).toBeTruthy()
        expect(screen.getByText('MFDR_1234 (browser)')).toBeTruthy()
        const urls = fetchMock.mock.calls.map(([input]) => input)
        expect(urls.some((url) => url.includes('kind=packet'))).toBe(true)
        expect(urls.some((url) => url.includes('kind=error'))).toBe(true)
    })

    it('says so when the history cannot be loaded', async () => {
        stubApi({ 'GET /v1/satellite/packets': 'offline', 'GET /v1/satellite/heard': 'offline' })
        render(<Sections connected signedIn upload={{ status: 'failed' }} />)
        expect(await screen.findByText('The history could not be loaded.')).toBeTruthy()
        expect(screen.getByText(/could not be added to the shared history/u)).toBeTruthy()
    })
})

describe('satellite list section', () => {
    it('lists the catalogue with SatNOGS links, and heard satellites from the history', async () => {
        stubApi({
            'GET /v1/satellite/packets': json({ packets: [], next: null }),
            'GET /v1/satellite/heard': json(HEARD),
        })
        render(<Sections />)

        const catalogue = screen.getByRole('table', { name: 'Catalogue' })
        expect(within(catalogue).getByText('Coconut')).toBeTruthy()
        expect(within(catalogue).getAllByText('No TLE').length).toBeGreaterThan(10)
        const link = within(catalogue).getByRole('link', { name: 'SatNOGS 61775' })
        expect(link.getAttribute('href')).toBe('https://db.satnogs.org/satellite/61775')

        const heardButton = await screen.findByRole('button', { name: 'Heard (1)' })
        fireEvent.click(heardButton)
        const heard = screen.getByRole('table', { name: 'Heard' })
        expect(within(heard).getByText('CSTP-2.2')).toBeTruthy()
        expect(within(heard).getByText('-119.0 dBm')).toBeTruthy()
    })
})
