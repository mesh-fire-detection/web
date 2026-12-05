import { useEffect, useMemo, useState } from 'react'

import { utcTime } from '@components/pages/build/satellite/history/PacketHistory'
import {
    type CatalogueRow,
    catalogueRows,
    type HeardRow,
    heardRows,
    satnogsUrl,
} from '@components/pages/build/satellite/history/satelliteRows'
import { ExternalLink } from '@components/shared/navigation/ExternalLink'
import { type Column, DataTable } from '@components/shared/page/DataTable'
import { Row, Stack } from '@components/shared/primitives/Layout'
import { Text } from '@components/shared/typography/Text'
import { Button } from '@components/shared/widgets/Action'
import { Badge } from '@components/shared/widgets/Badge'
import type { HeardProfile } from '@core/api/satellite'
import { satelliteListContent as copy } from '@core/content/build/satellite/history/satelliteList'
import { decimal } from '@core/format/format'
import type { ObserverLocation } from '@core/satellite/passes'
import type { SatelliteTle } from '@core/satellite/tle'

type View = 'catalogue' | 'heard'
const VIEWS: readonly View[] = ['catalogue', 'heard']
const TLE_KIND = { fresh: 'live', stale: 'warn', expired: 'dead' } as const
const MINUTE_MS = 60_000

function NoradLink({ norad, temporary }: { readonly norad: number; readonly temporary: boolean }) {
    return (
        <Stack gap={0}>
            <ExternalLink
                href={satnogsUrl(norad)}
                accessibleLabel={`${copy.satnogs} ${String(norad)}`}
            >
                <Text as='span' mono size='xs'>
                    {norad}
                </Text>
            </ExternalLink>
            {temporary ? (
                <Text size='2xs' tone='faint'>
                    {copy.temporaryNorad}
                </Text>
            ) : null}
        </Stack>
    )
}

function passText(pass: CatalogueRow['pass']): string {
    if (typeof pass === 'string') return copy.pass[pass]
    const elevation = `${copy.maximumElevation} ${decimal(pass.maximumElevation, 0)}°`
    return pass.inView
        ? `${copy.pass.inView} · ${elevation}`
        : `${utcTime(new Date(pass.aos).toISOString())} · ${elevation}`
}

const CATALOGUE_COLUMNS: readonly Column<CatalogueRow>[] = [
    {
        key: 'satellite',
        header: copy.columns.satellite,
        render: (row) => <Text size='sm'>{row.name}</Text>,
    },
    {
        key: 'norad',
        header: copy.columns.norad,
        render: (row) => <NoradLink norad={row.norad} temporary={row.temporaryNorad} />,
    },
    {
        key: 'profiles',
        header: copy.columns.profiles,
        render: (row) => (
            <Stack gap={0}>
                {row.profiles.map((profile) => (
                    <Text
                        key={profile.id}
                        mono
                        size='xs'
                        tone={profile.enabled ? 'default' : 'faint'}
                    >
                        {`${decimal(profile.frequencyHz / 1_000_000, 4)} MHz · BW ${decimal(profile.bandwidthHz / 1000, 1)} · SF${String(profile.spreadingFactor)} · ${profile.confidence}`}
                    </Text>
                ))}
            </Stack>
        ),
    },
    {
        key: 'tle',
        header: copy.columns.tle,
        render: (row) =>
            row.tle === null ? (
                <Text size='xs' tone='faint'>
                    {copy.tle.missing}
                </Text>
            ) : (
                <Badge kind={TLE_KIND[row.tle.freshness]} size='xs'>
                    {`${copy.tle[row.tle.freshness]} · ${String(row.tle.ageDays)} ${copy.days}`}
                </Badge>
            ),
    },
    {
        key: 'nextPass',
        header: copy.columns.nextPass,
        render: (row) => (
            <Text mono size='xs' tone={typeof row.pass === 'string' ? 'faint' : 'default'}>
                {passText(row.pass)}
            </Text>
        ),
    },
    {
        key: 'packets',
        header: copy.columns.packets,
        align: 'end',
        render: (row) => (
            <Text mono size='xs' tone={row.packets > 0 ? 'live' : 'faint'}>
                {row.packets}
            </Text>
        ),
    },
]

const optionalTime = (iso: string | null) => (iso === null ? '—' : utcTime(iso))
const optionalMeasure = (value: number | null, unit: string) =>
    value === null ? '—' : `${decimal(value, 1)} ${unit}`

const HEARD_COLUMNS: readonly Column<HeardRow>[] = [
    {
        key: 'satellite',
        header: copy.columns.satellite,
        render: (row) => (
            <Stack gap={0}>
                <Text size='sm'>{row.satellite?.name ?? copy.uncatalogued}</Text>
                <Text mono size='2xs' tone='faint'>
                    {row.profileId}
                </Text>
            </Stack>
        ),
    },
    {
        key: 'norad',
        header: copy.columns.norad,
        render: (row) =>
            row.satellite === null ? (
                '—'
            ) : (
                <NoradLink norad={row.satellite.norad} temporary={row.satellite.norad >= 90_000} />
            ),
    },
    ...(
        [
            ['packets', (row: HeardRow) => String(row.packets)],
            ['errors', (row: HeardRow) => String(row.errors)],
            ['firstHeard', (row: HeardRow) => optionalTime(row.firstHeardAt)],
            ['lastHeard', (row: HeardRow) => optionalTime(row.lastHeardAt)],
            ['bestRssi', (row: HeardRow) => optionalMeasure(row.bestRssiDbm, 'dBm')],
            ['bestSnr', (row: HeardRow) => optionalMeasure(row.bestSnrDb, 'dB')],
        ] as const
    ).map(([key, value]): Column<HeardRow> => ({
        key,
        header: copy.columns[key],
        align: key === 'firstHeard' || key === 'lastHeard' ? 'start' : 'end',
        render: (row) => (
            <Text mono size='xs'>
                {value(row)}
            </Text>
        ),
    })),
]

export function SatelliteList({
    heard,
    tles,
    location,
    tleBusy,
    tleError,
    onFetchTles,
}: {
    readonly heard: readonly HeardProfile[] | 'failed' | null
    readonly tles: readonly SatelliteTle[]
    readonly location: ObserverLocation | null
    readonly tleBusy: boolean
    readonly tleError: boolean
    readonly onFetchTles: () => void
}) {
    const [view, setView] = useState<View>('catalogue')
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        const timer = window.setInterval(() => {
            setNow(Date.now())
        }, MINUTE_MS)
        return () => {
            window.clearInterval(timer)
        }
    }, [])
    const profiles = useMemo<readonly HeardProfile[]>(
        () => (heard === null || heard === 'failed' ? [] : heard),
        [heard]
    )
    const catalogue = useMemo(
        () => catalogueRows(tles, location, profiles, now),
        [tles, location, profiles, now]
    )
    const heardList = heardRows(profiles)

    return (
        <Stack gap={3}>
            <Text size='lg' weight={600}>
                {copy.title}
            </Text>
            <Text size='sm' tone='muted'>
                {copy.lede}
            </Text>
            <Row gap={2} role='group' ariaLabel={copy.title}>
                {VIEWS.map((option) => (
                    <Button
                        key={option}
                        size='sm'
                        variant={view === option ? 'primary' : 'secondary'}
                        pressed={view === option}
                        onClick={() => {
                            setView(option)
                        }}
                    >
                        {`${copy.views[option]} (${String(option === 'catalogue' ? catalogue.length : heardList.length)})`}
                    </Button>
                ))}
                {view === 'catalogue' ? (
                    <Button size='sm' variant='ghost' disabled={tleBusy} onClick={onFetchTles}>
                        {tleBusy ? copy.fetchingTles : copy.fetchTles}
                    </Button>
                ) : null}
            </Row>
            {view === 'catalogue' && tleError ? (
                <Text size='xs' tone='warn'>
                    {copy.tleFailed}
                </Text>
            ) : null}
            {view === 'heard' && heard === 'failed' ? (
                <Text size='sm' tone='warn'>
                    {copy.heardFailed}
                </Text>
            ) : null}
            {view === 'catalogue' ? (
                <DataTable
                    dense
                    label={copy.views.catalogue}
                    columns={CATALOGUE_COLUMNS}
                    rows={catalogue}
                    getRowKey={(row) => String(row.norad)}
                />
            ) : (
                <DataTable
                    dense
                    label={copy.views.heard}
                    columns={HEARD_COLUMNS}
                    rows={heardList}
                    getRowKey={(row) => row.profileId}
                    emptyContent={
                        <Text size='sm' tone='faint'>
                            {copy.emptyHeard}
                        </Text>
                    }
                />
            )}
        </Stack>
    )
}
