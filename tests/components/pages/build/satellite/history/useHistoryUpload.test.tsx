// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
    uploadableRecords,
    useHistoryUpload,
} from '@components/pages/build/satellite/history/useHistoryUpload'
import { appendLine, EMPTY_LOG, type ReceiverLog } from '@core/satellite/records'

import { json, sentBodies, stubApi } from '../../../../../support/api'

const TIME = Date.UTC(2026, 9, 27, 11, 58)

function logOf(...records: readonly Record<string, unknown>[]): ReceiverLog {
    let log = EMPTY_LOG
    for (const record of records) log = appendLine(log, JSON.stringify(record), TIME).log
    return log
}

const pkt = (t: number, extra: Record<string, unknown> = {}) => ({
    type: 'pkt',
    t,
    boot: 171,
    time: TIME + t,
    st: 0,
    len: 2,
    rssi: -119,
    snr: -9.75,
    df: 80,
    freq: 437.05,
    profile: 'cstp-2-2',
    hex: 'A2EA',
    ...extra,
})

describe('uploadable records', () => {
    it('keeps timed packet and failure records only', () => {
        const log = logOf(
            pkt(1),
            { type: 'rx_err', t: 2, boot: 171, time: TIME + 2, st: -7, profile: 'cstp-2-2' },
            { type: 'cad', t: 3, boot: 171, time: TIME + 3, result: 'detected' },
            { type: 'hb', t: 4, boot: 171 },
            pkt(5, { time: undefined })
        )
        expect(uploadableRecords(log.entries, new Set()).map((entry) => entry.type)).toEqual([
            'pkt',
            'rx_err',
        ])
        const [first] = log.entries
        expect(uploadableRecords(log.entries, new Set([first?.id ?? 0]))).toHaveLength(1)
    })
})

describe('history upload', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it('sends a settled replay once, with the board name, and reports what was new', async () => {
        const fetchMock = stubApi({
            'POST /v1/satellite/packets': json({ inserted: 2, duplicates: 0, skipped: 0 }),
        })
        const onUploaded = vi.fn()
        const log = logOf(pkt(1), pkt(2))
        const { result, rerender } = renderHook(
            ({ current }: { current: ReceiverLog }) =>
                useHistoryUpload({ log: current, board: 'MFDR_1234', enabled: true, onUploaded }),
            { initialProps: { current: log } }
        )
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000)
        })
        expect(result.current).toEqual({ status: 'uploaded', inserted: 2 })
        expect(onUploaded).toHaveBeenCalledTimes(1)
        expect(sentBodies(fetchMock, '/v1/satellite/packets')).toEqual([
            {
                board: 'MFDR_1234',
                records: [
                    expect.objectContaining({ t: 1, type: 'pkt' }),
                    expect.objectContaining({ t: 2, type: 'pkt' }),
                ],
            },
        ])

        // A heartbeat later changes the log but adds nothing to send.
        rerender({ current: appendLine(log, '{"type":"hb","t":9,"boot":171}', TIME).log })
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000)
        })
        expect(sentBodies(fetchMock, '/v1/satellite/packets')).toHaveLength(1)
    })

    it('sends nothing while signed out', async () => {
        const fetchMock = stubApi({})
        renderHook(() =>
            useHistoryUpload({ log: logOf(pkt(1)), board: '', enabled: false, onUploaded: vi.fn() })
        )
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000)
        })
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('reports a failed upload so the next replay can try again', async () => {
        stubApi({ 'POST /v1/satellite/packets': 'offline' })
        const { result } = renderHook(() =>
            useHistoryUpload({ log: logOf(pkt(1)), board: '', enabled: true, onUploaded: vi.fn() })
        )
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000)
        })
        expect(result.current).toEqual({ status: 'failed' })
    })
})
