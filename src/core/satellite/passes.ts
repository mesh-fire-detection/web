import {
    degreesToRadians,
    ecfToLookAngles,
    eciToEcf,
    gstime,
    propagate,
    radiansToDegrees,
    twoline2satrec,
    type GeodeticLocation,
    type SatRec,
} from 'satellite.js'

import type { SatelliteTle } from '@core/satellite/tle'

/*
 * Pass prediction in the browser, for the satellite list when no receiver is
 * connected. The receiver computes its own schedule (SGP4 on the board); this
 * is the same model, run here so the page can say when each catalogue
 * satellite next rises over the location saved on this page.
 */

export type ObserverLocation = {
    readonly latitude: number
    readonly longitude: number
    readonly altitudeM: number
}

export type PredictedPass = {
    /** Unix milliseconds. AOS is `from` when the satellite is already up. */
    readonly aos: number
    readonly los: number
    readonly maximumElevation: number
    readonly inView: boolean
}

/** Matches the firmware (SPEC §4): stale after seven days, unusable after thirty. */
export type TleFreshness = 'fresh' | 'stale' | 'expired'

const MINUTE_MS = 60_000
const SEARCH_HOURS = 48
const STEP_MS = MINUTE_MS

export function tleFreshness(epochSeconds: number, now: number): TleFreshness {
    const ageDays = (now / 1000 - epochSeconds) / 86_400
    if (ageDays > 30) return 'expired'
    return ageDays > 7 ? 'stale' : 'fresh'
}

function elevationAt(satrec: SatRec, observer: GeodeticLocation, at: number): number | null {
    const date = new Date(at)
    const state = propagate(satrec, date)
    if (state === null) return null
    const angles = ecfToLookAngles(observer, eciToEcf(state.position, gstime(date)))
    return radiansToDegrees(angles.elevation)
}

/** The crossing between a time below the horizon and one above it, to the second. */
function crossing(
    satrec: SatRec,
    observer: GeodeticLocation,
    below: number,
    above: number
): number {
    let low = below
    let high = above
    while (Math.abs(high - low) > 1000) {
        const middle = Math.round((low + high) / 2)
        const elevation = elevationAt(satrec, observer, middle) ?? -90
        if (elevation >= 0) high = middle
        else low = middle
    }
    return high
}

/**
 * The next time the satellite is above the horizon within two days, or the
 * pass in progress. Null when it does not rise in that window or the TLE
 * cannot be propagated (a decayed object, a damaged element set).
 */
export function nextPass(
    tle: SatelliteTle,
    location: ObserverLocation,
    from: number
): PredictedPass | null {
    const satrec = twoline2satrec(tle.line1, tle.line2)
    const observer: GeodeticLocation = {
        latitude: degreesToRadians(location.latitude),
        longitude: degreesToRadians(location.longitude),
        height: location.altitudeM / 1000,
    }
    const end = from + SEARCH_HOURS * 60 * MINUTE_MS
    const startElevation = elevationAt(satrec, observer, from)
    if (startElevation === null) return null

    let aos: number | null = startElevation >= 0 ? from : null
    let maximumElevation = aos === null ? -90 : startElevation
    let previous = from
    for (let at = from + STEP_MS; at <= end; at += STEP_MS) {
        const elevation = elevationAt(satrec, observer, at)
        if (elevation === null) return null
        if (aos === null) {
            if (elevation >= 0) {
                aos = crossing(satrec, observer, previous, at)
                maximumElevation = elevation
            }
        } else if (elevation < 0) {
            return {
                aos,
                los: crossing(satrec, observer, at, previous),
                maximumElevation,
                inView: aos === from,
            }
        } else {
            maximumElevation = Math.max(maximumElevation, elevation)
        }
        previous = at
    }
    return aos === null ? null : { aos, los: end, maximumElevation, inView: aos === from }
}
