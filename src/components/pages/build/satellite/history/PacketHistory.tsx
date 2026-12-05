import type { UploadState } from '@components/pages/build/satellite/history/useHistoryUpload'
import type { useStoredHistory } from '@components/pages/build/satellite/history/useStoredHistory'
import { type Column, DataTable } from '@components/shared/page/DataTable'
import { Row, Stack } from '@components/shared/primitives/Layout'
import { Text } from '@components/shared/typography/Text'
import { Button } from '@components/shared/widgets/Action'
import { Badge } from '@components/shared/widgets/Badge'
import type { PacketKindFilter, StoredPacket } from '@core/api/satellite'
import { packetHistoryContent as copy } from '@core/content/build/satellite/history/packetHistory'
import { decimal, signed } from '@core/format/format'

const FILTERS: readonly PacketKindFilter[] = ['packet', 'error', 'all']

/** UTC to the second, as the receiver's own records are compared. */
export function utcTime(iso: string): string {
    return `${iso.slice(0, 10)} ${iso.slice(11, 19)}`
}

const measure = (value: number | null, unit: string, places: number, withSign = false) =>
    value === null ? '—' : `${withSign ? signed(value, places) : decimal(value, places)} ${unit}`

const COLUMNS: readonly Column<StoredPacket>[] = [
    {
        key: 'time',
        header: copy.columns.time,
        render: (packet) => (
            <Text mono size='xs'>
                {utcTime(packet.heardAt)}
            </Text>
        ),
    },
    {
        key: 'kind',
        header: copy.columns.kind,
        render: (packet) => (
            <Badge kind={packet.kind === 'packet' ? 'live' : 'warn'} size='xs'>
                {packet.kind === 'packet'
                    ? copy.kinds.packet
                    : `${copy.kinds.error} ${String(packet.status)}`}
            </Badge>
        ),
    },
    {
        key: 'satellite',
        header: copy.columns.satellite,
        render: (packet) => (
            <Text mono size='xs'>
                {packet.profileId}
            </Text>
        ),
    },
    {
        key: 'frequency',
        header: copy.columns.frequency,
        align: 'end',
        render: (packet) => (
            <Text mono size='xs'>
                {measure(packet.frequencyHz / 1_000_000, 'MHz', 4)}
            </Text>
        ),
    },
    {
        key: 'rssi',
        header: copy.columns.rssi,
        align: 'end',
        render: (packet) => (
            <Text mono size='xs'>
                {measure(packet.rssiDbm, 'dBm', 1)}
            </Text>
        ),
    },
    {
        key: 'snr',
        header: copy.columns.snr,
        align: 'end',
        render: (packet) => (
            <Text mono size='xs'>
                {measure(packet.snrDb, 'dB', 1)}
            </Text>
        ),
    },
    {
        key: 'offset',
        header: copy.columns.offset,
        align: 'end',
        render: (packet) => (
            <Text mono size='xs'>
                {measure(packet.frequencyErrorHz, 'Hz', 0, true)}
            </Text>
        ),
    },
    {
        key: 'length',
        header: copy.columns.length,
        align: 'end',
        render: (packet) => (
            <Text mono size='xs'>
                {packet.kind === 'packet' ? `${String(packet.lengthBytes)} B` : '—'}
            </Text>
        ),
    },
    {
        key: 'station',
        header: copy.columns.station,
        render: (packet) => (
            <Text size='xs' tone='muted'>
                {packet.station ?? `${packet.board ?? '—'} (${copy.browser})`}
            </Text>
        ),
    },
]

function uploadNote(
    connected: boolean,
    signedIn: boolean,
    upload: UploadState
): { readonly text: string; readonly tone: 'muted' | 'warn' | 'live' } {
    if (!connected) return { text: copy.upload.disconnected, tone: 'muted' }
    if (!signedIn) return { text: copy.upload.signedOut, tone: 'muted' }
    switch (upload.status) {
        case 'uploading': {
            return { text: copy.upload.uploading, tone: 'muted' }
        }
        case 'failed': {
            return { text: copy.upload.failed, tone: 'warn' }
        }
        case 'uploaded': {
            return { text: `${copy.upload.uploaded}: +${String(upload.inserted)}`, tone: 'live' }
        }
        case 'idle': {
            return { text: copy.upload.waiting, tone: 'muted' }
        }
    }
}

export function PacketHistory({
    history,
    connected,
    signedIn,
    upload,
}: {
    readonly history: ReturnType<typeof useStoredHistory>
    readonly connected: boolean
    readonly signedIn: boolean
    readonly upload: UploadState
}) {
    const note = uploadNote(connected, signedIn, upload)
    return (
        <Stack gap={3}>
            <Text size='lg' weight={600}>
                {copy.title}
            </Text>
            <Text size='sm' tone='muted'>
                {copy.lede}
            </Text>
            <div role='status' aria-live='polite'>
                <Text size='xs' tone={note.tone}>
                    {note.text}
                </Text>
            </div>
            <Row gap={2} role='group' ariaLabel={copy.title}>
                {FILTERS.map((filter) => (
                    <Button
                        key={filter}
                        size='sm'
                        variant={history.kind === filter ? 'primary' : 'secondary'}
                        pressed={history.kind === filter}
                        onClick={() => {
                            history.setKind(filter)
                        }}
                    >
                        {copy.filters[filter]}
                    </Button>
                ))}
                <Button size='sm' variant='ghost' onClick={history.refresh}>
                    {copy.refresh}
                </Button>
            </Row>
            {history.status === 'failed' ? (
                <Text size='sm' tone='warn'>
                    {copy.failed}
                </Text>
            ) : (
                <DataTable
                    dense
                    label={copy.title}
                    columns={COLUMNS}
                    rows={history.packets}
                    getRowKey={(packet) => String(packet.id)}
                    emptyContent={
                        <Text size='sm' tone='faint'>
                            {history.status === 'loading' ? copy.loading : copy.empty}
                        </Text>
                    }
                />
            )}
            {history.hasMore ? (
                <Row gap={2}>
                    <Button
                        size='sm'
                        variant='secondary'
                        disabled={history.loadingMore}
                        onClick={() => {
                            void history.more()
                        }}
                    >
                        {copy.more}
                    </Button>
                </Row>
            ) : null}
        </Stack>
    )
}
