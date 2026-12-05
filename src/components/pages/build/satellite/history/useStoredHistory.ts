import { useCallback, useEffect, useState } from 'react'

import {
    fetchHeardProfiles,
    fetchSatellitePackets,
    type HeardProfile,
    type PacketKindFilter,
    type StoredPacket,
} from '@core/api/satellite'

type PacketsState = {
    /** Which request this answers; a different key means it is still loading. */
    readonly key: string
    readonly status: 'ready' | 'failed'
    readonly packets: readonly StoredPacket[]
    readonly next: number | null
}

type HeardState = {
    readonly version: number
    readonly profiles: readonly HeardProfile[] | 'failed'
}

/** The backend's packet history and per-profile summary, refreshed on demand. */
export function useStoredHistory() {
    const [kind, setKind] = useState<PacketKindFilter>('packet')
    const [version, setVersion] = useState(0)
    const [page, setPage] = useState<PacketsState | null>(null)
    const [heard, setHeard] = useState<HeardState | null>(null)
    const [loadingMore, setLoadingMore] = useState(false)
    const key = `${kind}:${String(version)}`

    useEffect(() => {
        let current = true
        void fetchSatellitePackets(kind).then((result) => {
            if (!current) return
            setPage(
                result.ok
                    ? { key, status: 'ready', packets: result.data.packets, next: result.data.next }
                    : { key, status: 'failed', packets: [], next: null }
            )
        })
        return () => {
            current = false
        }
    }, [kind, key])

    useEffect(() => {
        let current = true
        void fetchHeardProfiles().then((result) => {
            if (current) setHeard({ version, profiles: result.ok ? result.data : 'failed' })
        })
        return () => {
            current = false
        }
    }, [version])

    const refresh = useCallback(() => {
        setVersion((value) => value + 1)
    }, [])

    const more = useCallback(async () => {
        const before = page?.next ?? null
        if (before === null) return
        const pageKey = page?.key
        setLoadingMore(true)
        const result = await fetchSatellitePackets(kind, before)
        setLoadingMore(false)
        if (!result.ok) return
        setPage((previous) =>
            previous !== null && previous.key === pageKey
                ? {
                      ...previous,
                      packets: [...previous.packets, ...result.data.packets],
                      next: result.data.next,
                  }
                : previous
        )
    }, [kind, page])

    const loaded = page?.key === key ? page : null
    return {
        kind,
        setKind,
        status: loaded?.status ?? 'loading',
        /** Kept from the previous answer while a refresh loads, so the table does not flash. */
        packets: loaded?.packets ?? (page?.key.startsWith(`${kind}:`) === true ? page.packets : []),
        hasMore: loaded?.next !== null && loaded !== null,
        loadingMore,
        more,
        heard: heard?.profiles ?? null,
        refresh,
    }
}
