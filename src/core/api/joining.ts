import { apiRequest, apiUrl, type ApiResult } from '@core/api/client'
import { notePublishedRelease } from '@core/nearby/firmware'

/** The build the backend publishes for the Firmware page, as `/v1/firmware` describes it. */
export type FirmwareRelease = {
    readonly build: string
    readonly version: string
    readonly commit: string
    readonly board: string
    readonly fileName: string
    readonly size: number
    readonly sha256: string
}

/** The private channel and radio settings every node shares; members only. */
export type JoiningSettings = {
    readonly channel: { readonly name: string; readonly psk: string }
    readonly lora: { readonly region: 'US'; readonly modemPreset: 'LONG_FAST' }
}

const cache: { release: Promise<ApiResult<FirmwareRelease>> | undefined } = { release: undefined }

async function askRelease(): Promise<ApiResult<FirmwareRelease>> {
    const result = await apiRequest<{ firmware: FirmwareRelease }>('/v1/firmware')
    if (!result.ok) {
        cache.release = undefined
        return result
    }
    notePublishedRelease(result.data.firmware)
    return { ok: true, data: result.data.firmware }
}

/**
 * The published build, asked once per page load: it changes only with a
 * deploy. A failed answer is not kept, so the next caller asks again.
 */
export function fetchFirmwareRelease(): Promise<ApiResult<FirmwareRelease>> {
    cache.release ??= askRelease()
    return cache.release
}

export const firmwareFileUrl = (fileName: string): string =>
    apiUrl(`/v1/firmware/${encodeURIComponent(fileName)}`)

/** Never stored: the key is written to the node and dropped with the page. */
export function fetchJoiningSettings(): Promise<ApiResult<JoiningSettings>> {
    return apiRequest<JoiningSettings>('/v1/me/joining')
}
