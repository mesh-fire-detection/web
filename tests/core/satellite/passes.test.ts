import { describe, expect, it } from 'vitest'

import { nextPass, tleFreshness } from '@core/satellite/passes'
import { parseTleCatalog } from '@core/satellite/tle'

/** NORBY's element set from firmware-satellite/catalog/tle.txt, epoch 2026-11-12. */
const NORBY = `NORBY
1 46494U 20068J   26316.81742473  .00019601  00000-0  29789-3 0  9992
2 46494  97.8504 346.5247 0007008  77.3750 282.8286 15.54586691339255`

const EPOCH_MS = Date.UTC(2026, 10, 12, 19, 37)
const BERLIN = { latitude: 52.52, longitude: 13.405, altitudeM: 40 }

function norby() {
    const [tle] = parseTleCatalog(NORBY, EPOCH_MS)
    if (tle === undefined) throw new Error('fixture TLE did not parse')
    return tle
}

describe('TLE freshness', () => {
    it('follows the firmware: stale after seven days, unusable after thirty', () => {
        const epoch = EPOCH_MS / 1000
        expect(tleFreshness(epoch, EPOCH_MS + 6 * 86_400_000)).toBe('fresh')
        expect(tleFreshness(epoch, EPOCH_MS + 8 * 86_400_000)).toBe('stale')
        expect(tleFreshness(epoch, EPOCH_MS + 31 * 86_400_000)).toBe('expired')
    })
})

describe('next pass', () => {
    it('finds a polar LEO pass over a mid-latitude station within two days', () => {
        const pass = nextPass(norby(), BERLIN, EPOCH_MS)
        expect(pass).not.toBeNull()
        if (pass === null) return
        expect(pass.inView).toBe(false)
        expect(pass.aos).toBeGreaterThan(EPOCH_MS)
        expect(pass.aos).toBeLessThan(EPOCH_MS + 48 * 3_600_000)
        // A LEO pass lasts minutes, not hours.
        expect(pass.los - pass.aos).toBeGreaterThan(60_000)
        expect(pass.los - pass.aos).toBeLessThan(20 * 60_000)
        expect(pass.maximumElevation).toBeGreaterThanOrEqual(0)
        expect(pass.maximumElevation).toBeLessThanOrEqual(90)
    })

    it('reports a pass in progress from now until LOS', () => {
        const upcoming = nextPass(norby(), BERLIN, EPOCH_MS)
        if (upcoming === null) throw new Error('expected a pass')
        const middle = Math.round((upcoming.aos + upcoming.los) / 2)
        const current = nextPass(norby(), BERLIN, middle)
        expect(current).toMatchObject({ aos: middle, inView: true })
        expect(Math.abs((current?.los ?? 0) - upcoming.los)).toBeLessThanOrEqual(2000)
    })
})
