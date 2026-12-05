import { useEffect, useRef, useState } from 'react'

import { MAX_UPLOAD_RECORDS, uploadSatelliteRecords } from '@core/api/satellite'
import type { ReceiverEntry, ReceiverLog } from '@core/satellite/records'

export type UploadState =
    | { readonly status: 'idle' | 'uploading' | 'failed' }
    | { readonly status: 'uploaded'; readonly inserted: number }

/** Lets a history replay finish arriving before it is sent as one batch. */
const SETTLE_MS = 1500

/**
 * Packet records the backend keeps: `pkt` and `rx_err` with the board's
 * wall-clock time. A record from a boot that was never synced has no time and
 * stays local, like CAD and diagnostics.
 */
export function uploadableRecords(
    entries: readonly ReceiverEntry[],
    sent: ReadonlySet<number>
): readonly ReceiverEntry[] {
    return entries.filter(
        (entry) =>
            (entry.type === 'pkt' || entry.type === 'rx_err') &&
            typeof entry.fields['time'] === 'number' &&
            !sent.has(entry.id)
    )
}

/**
 * Adds the connected receiver's packets to the shared history while the
 * visitor is signed in. Each record is sent once per page session; the
 * backend also ignores a record it already has, so a replay costs nothing.
 * A failed batch is not queued: the next replay or packet sends it again.
 */
export function useHistoryUpload({
    log,
    board,
    enabled,
    onUploaded,
}: {
    readonly log: ReceiverLog
    readonly board: string
    readonly enabled: boolean
    readonly onUploaded: () => void
}): UploadState {
    const [state, setState] = useState<UploadState>({ status: 'idle' })
    const sentRef = useRef<Set<number>>(new Set())
    const onUploadedRef = useRef(onUploaded)

    useEffect(() => {
        onUploadedRef.current = onUploaded
    }, [onUploaded])

    useEffect(() => {
        if (!enabled) return
        const pending = uploadableRecords(log.entries, sentRef.current)
        if (pending.length === 0) return
        const timer = window.setTimeout(() => {
            void (async () => {
                setState({ status: 'uploading' })
                let inserted = 0
                for (let start = 0; start < pending.length; start += MAX_UPLOAD_RECORDS) {
                    const batch = pending.slice(start, start + MAX_UPLOAD_RECORDS)
                    const result = await uploadSatelliteRecords(
                        board || null,
                        batch.map((entry) => entry.fields)
                    )
                    if (!result.ok) {
                        setState({ status: 'failed' })
                        return
                    }
                    for (const entry of batch) sentRef.current.add(entry.id)
                    inserted += result.data.inserted
                }
                setState({ status: 'uploaded', inserted })
                if (inserted > 0) onUploadedRef.current()
            })()
        }, SETTLE_MS)
        return () => {
            window.clearTimeout(timer)
        }
    }, [log.entries, board, enabled])

    return state
}
