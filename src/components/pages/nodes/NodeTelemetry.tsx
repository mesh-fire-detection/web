import { useEffect, useState } from 'react'

import { backUpConnectedNodes } from '@components/account/nodeBackup'
import { FirmwareUpdate } from '@components/build/FirmwareUpdate'
import { ReadingsPanel, SensorGuide } from '@components/pages/build/nearby/NodeReadings'
import { isCurrent } from '@components/pages/nodes/listing'
import { MoreDetails } from '@components/pages/nodes/MoreDetails'
import { serverNode } from '@components/pages/nodes/serverNode'
import { Box, Stack } from '@components/shared/primitives/Layout'
import { Text } from '@components/shared/typography/Text'
import { fetchDeviceMetrics, fetchReadings, type Node } from '@core/api/nodes'
import { nodeContent } from '@core/content/nodes/node'
import {
    EXPECTED_SENSOR_METRICS,
    isSensorMetric,
    POWER_METRICS,
    SUMMARY_METRICS,
} from '@core/nearby/metrics'
import type { NearbyNode } from '@core/nearby/model'

const copy = nodeContent.readings

/** What the server stored for a node, shaped as `/connect` sees one. */
export type ServerReadings = {
    readonly nearby: NearbyNode | 'failed' | null
    /** Counts the backups that brought something new, so the view reloads to show it. */
    readonly backups: number
}

/**
 * Loads a node's readings once for every tab of its page. If this browser has
 * readings from the node, they are backed up first and the view reloads.
 */
export function useServerReadings(node: Node): ServerReadings {
    const [nearby, setNearby] = useState<NearbyNode | 'failed' | null>(null)
    const [backups, setBackups] = useState(0)

    useEffect(() => {
        if (!node.mine) return
        let current = true
        void backUpConnectedNodes().then((stored) => {
            if (current && stored > 0) setBackups((count) => count + 1)
        })
        return () => {
            current = false
        }
    }, [node.mine])

    useEffect(() => {
        let current = true
        void Promise.all([fetchReadings(node.id), fetchDeviceMetrics(node.id)]).then(
            ([readings, metrics]) => {
                if (!current) return
                // The node changes when it reports, so this reloads with it; a failed
                // reload keeps the readings already shown.
                setNearby((previous) =>
                    readings.ok && metrics.ok
                        ? serverNode(node, readings.data, metrics.data)
                        : previous === null || previous === 'failed'
                          ? 'failed'
                          : previous
                )
            }
        )
        return () => {
            current = false
        }
    }, [node, backups])

    return { nearby, backups }
}

/** Loading, or could not load: said the same way on every tab that needs readings. */
export function ReadingsStatus({ nearby }: { readonly nearby: 'failed' | null }) {
    return (
        <Text role='status' tone='muted'>
            {nearby === null ? copy.loading : copy.failed}
        </Text>
    )
}

const has = (node: NearbyNode, metric: string) =>
    node.readings[metric] !== undefined || (node.history[metric]?.length ?? 0) > 0

/** The sensor tiles and their history, with what each reading means. */
export function SensorsView({ nearby }: { readonly nearby: NearbyNode }) {
    /** Null until someone picks a tile: the history opens on the first sensor reported. */
    const [picked, setPicked] = useState<string | null>(null)
    const active =
        picked ??
        EXPECTED_SENSOR_METRICS.find((metric) => has(nearby, metric)) ??
        EXPECTED_SENSOR_METRICS[0]

    return (
        <Stack gap={4} minWidth0>
            <ReadingsPanel
                node={nearby}
                title={copy.sensors}
                part='sensors'
                empty={copy.empty}
                active={active}
                onSelect={setPicked}
                history={{ source: 'server', samples: nearby.history[active] ?? [] }}
                footnote={copy.range}
            />
            <Box tone='surface' padding={5} radius='md'>
                <SensorGuide active={active} />
            </Box>
        </Stack>
    )
}

/** Battery and voltage, with their history: what the server worked out about power. */
export function PowerView({ node, nearby }: { readonly node: Node; readonly nearby: NearbyNode }) {
    const [picked, setPicked] = useState<string | null>(null)
    const active = picked ?? POWER_METRICS.find((metric) => has(nearby, metric)) ?? POWER_METRICS[0]

    return (
        <ReadingsPanel
            node={nearby}
            title={copy.power}
            part='power'
            empty={copy.powerEmpty}
            power={node.power}
            offline={!isCurrent(node)}
            active={active}
            onSelect={setPicked}
            history={{ source: 'server', samples: nearby.history[active] ?? [] }}
            footnote={copy.range}
        />
    )
}

/** Firmware, other telemetry and what browsers recorded: the rest of what a node reports. */
export function ReportedDetails({
    node,
    nearby,
    backups,
}: {
    readonly node: Node
    readonly nearby: NearbyNode
    readonly backups: number
}) {
    const other = Object.values(nearby.readings).filter(
        (reading) => !isSensorMetric(reading.metric) && !SUMMARY_METRICS.has(reading.metric)
    )
    return (
        <Stack gap={4} minWidth0>
            {node.mine ? (
                <Box tone='surface' padding={5} radius='md'>
                    <FirmwareUpdate firmware={nearby.firmware} />
                </Box>
            ) : null}
            <MoreDetails node={node} nearby={nearby} other={other} refresh={backups} />
        </Stack>
    )
}
