import { apiRequest, type ApiResult } from '@core/api/client'

/*
 * The satellite receiver's packet history kept by the backend
 * (docs/specs/satellite-history.md). Reading is public; uploading a
 * browser's copy needs a signed-in member.
 */

export type StoredPacket = {
    readonly id: number
    readonly heardAt: string
    /** `packet` is CRC-valid; `error` is a failed reception with no trusted payload. */
    readonly kind: 'packet' | 'error'
    readonly status: number
    readonly profileId: string
    readonly mode: string | null
    readonly frequencyHz: number
    readonly bandwidthHz: number | null
    readonly spreadingFactor: number | null
    readonly codingRate: number | null
    readonly syncWord: string | null
    readonly rssiDbm: number | null
    readonly snrDb: number | null
    readonly frequencyErrorHz: number | null
    readonly lengthBytes: number
    readonly payloadHex: string
    readonly source: 'station' | 'browser'
    /** The collector's name; null for a browser's upload. */
    readonly station: string | null
    readonly board: string | null
}

export type PacketPage = {
    readonly packets: readonly StoredPacket[]
    /** Pass as `before` for the next page; null on the last. */
    readonly next: number | null
}

export type HeardProfile = {
    readonly profileId: string
    readonly packets: number
    readonly errors: number
    readonly firstHeardAt: string | null
    readonly lastHeardAt: string | null
    readonly bestRssiDbm: number | null
    readonly bestSnrDb: number | null
}

export type PacketKindFilter = 'packet' | 'error' | 'all'

export type HistoryUploadResult = {
    readonly inserted: number
    readonly duplicates: number
    readonly skipped: number
}

/** The most records one upload may carry. */
export const MAX_UPLOAD_RECORDS = 500

export function fetchSatellitePackets(
    kind: PacketKindFilter,
    before: number | null = null
): Promise<ApiResult<PacketPage>> {
    const query = new URLSearchParams({ kind, limit: '100' })
    if (before !== null) query.set('before', String(before))
    return apiRequest<PacketPage>(`/v1/satellite/packets?${query.toString()}`)
}

export async function fetchHeardProfiles(): Promise<ApiResult<readonly HeardProfile[]>> {
    const result = await apiRequest<{ profiles: HeardProfile[] }>('/v1/satellite/heard')
    return result.ok ? { ok: true, data: result.data.profiles } : result
}

/** The receiver's own `pkt` and `rx_err` records; the same record twice is stored once. */
export function uploadSatelliteRecords(
    board: string | null,
    records: readonly Readonly<Record<string, unknown>>[]
): Promise<ApiResult<HistoryUploadResult>> {
    return apiRequest<HistoryUploadResult>('/v1/satellite/packets', {
        method: 'POST',
        body: { ...(board && { board: board.slice(0, 40) }), records },
    })
}
