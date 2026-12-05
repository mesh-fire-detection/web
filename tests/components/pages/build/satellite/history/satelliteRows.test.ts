import { describe, expect, it } from 'vitest'

import {
    catalogueRows,
    heardRows,
    satnogsUrl,
} from '@components/pages/build/satellite/history/satelliteRows'
import type { HeardProfile } from '@core/api/satellite'
import { SATELLITE_CATALOG } from '@core/satellite/catalog'
import { parseTleCatalog } from '@core/satellite/tle'

const NORBY_TLE = `NORBY
1 46494U 20068J   26316.81742473  .00019601  00000-0  29789-3 0  9992
2 46494  97.8504 346.5247 0007008  77.3750 282.8286 15.54586691339255`
const EPOCH_MS = Date.UTC(2026, 10, 12, 19, 37)
const STATION = { latitude: 52.52, longitude: 13.405, altitudeM: 40 }

const heard = (profileId: string, packets: number, errors = 0): HeardProfile => ({
    profileId,
    packets,
    errors,
    firstHeardAt: packets > 0 ? '2026-10-27T11:58:01.873Z' : null,
    lastHeardAt: packets > 0 ? '2026-10-27T11:58:50.379Z' : null,
    bestRssiDbm: packets > 0 ? -119 : null,
    bestSnrDb: packets > 0 ? -9.75 : null,
})

describe('catalogue rows', () => {
    it('lists every catalogue satellite, not everything in orbit', () => {
        const rows = catalogueRows([], null, [], EPOCH_MS)
        expect(rows.map((row) => row.norad)).toEqual(SATELLITE_CATALOG.map((sat) => sat.norad))
        expect(rows.every((row) => row.pass === 'noTle' && row.tle === null)).toBe(true)
    })

    it('says when a location is missing, and predicts a pass once there is one', () => {
        const tles = parseTleCatalog(NORBY_TLE, EPOCH_MS)
        const withoutLocation = catalogueRows(tles, null, [], EPOCH_MS)
        const norby = withoutLocation.find((row) => row.norad === 46_494)
        expect(norby).toMatchObject({ pass: 'noLocation', tle: { freshness: 'fresh', ageDays: 0 } })

        const withLocation = catalogueRows(tles, STATION, [], EPOCH_MS)
        const pass = withLocation.find((row) => row.norad === 46_494)?.pass
        expect(typeof pass).toBe('object')
    })

    it('does not predict from a TLE the receiver would refuse', () => {
        const tles = parseTleCatalog(NORBY_TLE, EPOCH_MS)
        const rows = catalogueRows(tles, STATION, [], EPOCH_MS + 40 * 86_400_000)
        expect(rows.find((row) => row.norad === 46_494)).toMatchObject({
            pass: 'noTle',
            tle: { freshness: 'expired' },
        })
    })

    it('adds valid packets across a satellite’s profiles and marks temporary NORAD IDs', () => {
        const rows = catalogueRows(
            [],
            null,
            [heard('norby-2-forum', 2), heard('norby-2-satnogs', 3, 4)],
            EPOCH_MS
        )
        expect(rows.find((row) => row.norad === 57_179)?.packets).toBe(5)
        expect(rows.find((row) => row.name === 'Coconut')?.temporaryNorad).toBe(true)
        expect(satnogsUrl(57_179)).toBe('https://db.satnogs.org/satellite/57179')
    })
})

describe('heard rows', () => {
    it('counts a profile as heard only with a valid packet, and keeps uncatalogued ones', () => {
        const rows = heardRows([
            heard('cstp-2-2', 2, 3),
            heard('kosar-1-5', 0, 5),
            heard('retired-profile', 1),
        ])
        expect(rows.map((row) => [row.profileId, row.satellite?.name ?? null])).toEqual([
            ['cstp-2-2', 'CSTP-2.2'],
            ['retired-profile', null],
        ])
    })
})
