import type { HeardProfile } from '@core/api/satellite'
import {
    type CatalogProfile,
    type CatalogSatellite,
    SATELLITE_CATALOG,
} from '@core/satellite/catalog'
import {
    nextPass,
    type ObserverLocation,
    type PredictedPass,
    type TleFreshness,
    tleFreshness,
} from '@core/satellite/passes'
import type { SatelliteTle } from '@core/satellite/tle'

/** SatNOGS hands out IDs from 90000 to objects not yet in the public catalogue. */
const TEMPORARY_NORAD = 90_000

export type CatalogueRow = {
    readonly norad: number
    readonly name: string
    readonly temporaryNorad: boolean
    readonly profiles: readonly CatalogProfile[]
    readonly tle: { readonly ageDays: number; readonly freshness: TleFreshness } | null
    readonly pass: PredictedPass | 'none' | 'noLocation' | 'noTle'
    readonly packets: number
}

export type HeardRow = HeardProfile & {
    readonly satellite: CatalogSatellite | null
}

const satelliteByProfile = new Map(
    SATELLITE_CATALOG.flatMap((satellite) =>
        satellite.profiles.map((profile) => [profile.id, satellite] as const)
    )
)

export const satnogsUrl = (norad: number): `https://${string}` =>
    `https://db.satnogs.org/satellite/${String(norad)}`

export function catalogueRows(
    tles: readonly SatelliteTle[],
    location: ObserverLocation | null,
    heard: readonly HeardProfile[],
    now: number
): readonly CatalogueRow[] {
    const tleByNorad = new Map(tles.map((tle) => [tle.norad, tle]))
    const packetsByProfile = new Map(heard.map((profile) => [profile.profileId, profile.packets]))
    return SATELLITE_CATALOG.map((satellite) => {
        const tle = tleByNorad.get(satellite.norad) ?? null
        const freshness = tle === null ? null : tleFreshness(tle.epoch, now)
        let pass: CatalogueRow['pass'] = 'noTle'
        if (tle !== null && freshness !== 'expired') {
            pass = location === null ? 'noLocation' : (nextPass(tle, location, now) ?? 'none')
        }
        return {
            norad: satellite.norad,
            name: satellite.name,
            temporaryNorad: satellite.norad >= TEMPORARY_NORAD,
            profiles: satellite.profiles,
            tle:
                tle === null || freshness === null
                    ? null
                    : {
                          ageDays: Math.max(0, Math.floor((now / 1000 - tle.epoch) / 86_400)),
                          freshness,
                      },
            pass,
            packets: satellite.profiles.reduce(
                (total, profile) => total + (packetsByProfile.get(profile.id) ?? 0),
                0
            ),
        }
    })
}

/** Profiles with at least one valid packet; failures alone do not count as heard. */
export function heardRows(heard: readonly HeardProfile[]): readonly HeardRow[] {
    return heard
        .filter((profile) => profile.packets > 0)
        .map((profile) => ({
            ...profile,
            satellite: satelliteByProfile.get(profile.profileId) ?? null,
        }))
}
