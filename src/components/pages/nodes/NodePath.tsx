import { Fragment, type ReactNode, useState } from 'react'

import { useLive, useNow } from '@components/app/Live'
import { Age, NodeTag } from '@components/pages/build/nearby/Indicators'
import { minutesSince } from '@components/pages/nodes/listing'
import { RouteLeg, RouteStop, RouteTrail } from '@components/shared/page/Timeline'
import { Box, Row, Stack } from '@components/shared/primitives/Layout'
import { Heading } from '@components/shared/typography/Heading'
import { Text } from '@components/shared/typography/Text'
import { Button, TextLink } from '@components/shared/widgets/Action'
import { Badge } from '@components/shared/widgets/Badge'
import { Icon, type IconName } from '@components/shared/widgets/Icon'
import { fetchNodePath, type Node, type NodeConnection, type NodePath } from '@core/api/nodes'
import { nearbyDetailsContent as peerWords } from '@core/content/build/nearby/nodeDetails'
import { nodeContent } from '@core/content/nodes/node'
import { nodesContent } from '@core/content/nodes/nodes'
import { sinceMinutes } from '@core/format/format'
import { isMfdNode } from '@core/nearby/firmware'
import {
    formatNumber,
    metricLabel,
    SIGNAL_TONE,
    type SignalQuality,
    signalQuality,
} from '@core/nearby/metrics'

const words = nodeContent.path
const connectionWords = nodesContent.connections

type Stop = { readonly label: string; readonly to?: string }
/** How strong a link was when it was last measured, which is not when it was last used. */
type LinkSignal = {
    readonly quality: SignalQuality | null
    readonly numbers: readonly string[]
    readonly at: string
}
type Link = {
    readonly label: string
    readonly at: string | null
    readonly icon?: IconName
    /** Null when nothing measured it; left off a link with no radio, such as USB. */
    readonly signal?: LinkSignal | null
}
/** One route, read top to bottom: a stop, then a link and a stop, and so on. */
type Route = {
    readonly key: string
    /** What sets this route apart: the gateway it went through, or the browser. */
    readonly title: string
    /** When this node's data last went this whole way. */
    readonly at: string | null
    readonly start: Stop
    readonly legs: readonly (readonly [Link, Stop])[]
}

const ago = (at: string | null, now: number): string =>
    at === null ? connectionWords.never : sinceMinutes(minutesSince(at, now))

function hopsLabel(hops: number | null): string {
    if (hops === null) return words.unknownHops
    if (hops === 0) return words.direct
    return hops === 1 ? words.oneHop : `${words.relayedBy} ${String(hops)} ${words.hops}`
}

/** The gateway's reading of this node, there only when it heard the node directly. */
function loraSignal(signal: NodePath['deliveries'][number]['signal']): LinkSignal | null {
    if (signal === null) return null
    return {
        quality: signalQuality(signal.snr),
        numbers: [
            formatNumber(signal.snr, 'dB'),
            ...(signal.rssi === null ? [] : [formatNumber(signal.rssi, 'dBm')]),
        ],
        at: signal.at,
    }
}

/** The Notecard's reading of its network. An MQTT gateway reports none. */
function networkSignal({ signal }: NodeConnection): LinkSignal | null {
    if (signal === undefined) return null
    const { bars, maxBars, rssi } = signal
    return {
        quality: signal.quality,
        numbers: [
            ...(bars === null
                ? []
                : [`${String(bars)} ${words.barsOf} ${String(maxBars)} ${words.bars}`]),
            ...(rssi === null ? [] : [formatNumber(rssi, 'dBm')]),
        ],
        at: signal.at,
    }
}

const NETWORK_ICON = { wifi: 'wifi', cellular: 'cell', satellite: 'radio' } as const

/**
 * "Cellular (Notecard)", or "Wi-Fi" for the gateway's own internet, with its
 * icon. `at` is left off when the route's first leg already says it.
 */
function gatewayLink(connection: NodeConnection, at: string | null): Link {
    const signal = networkSignal(connection)
    if (connection.via !== 'notecard') {
        return { label: connectionWords.network.wifi, at, icon: 'wifi', signal }
    }
    return connection.network === null
        ? { label: words.notecard, at, signal }
        : {
              label: `${connectionWords.network[connection.network]} (${words.notecard})`,
              at,
              icon: NETWORK_ICON[connection.network],
              signal,
          }
}

/** The gateway's legs to Mesh Fire Detection: through the message relay or Notehub. */
function serverLegs(
    connection: NodeConnection,
    at: string | null
): readonly (readonly [Link, Stop])[] {
    const relay = connection.via === 'notecard' ? words.notehub : words.broker
    return [
        [gatewayLink(connection, at), { label: relay }],
        [{ label: words.internet, at: null }, { label: words.server }],
    ]
}

/** Newest first, so the routes in use now come before the ones a node used to take. */
function routesFor(node: Node, path: NodePath): Route[] {
    return allRoutes(node, path).toSorted((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
}

function allRoutes(node: Node, path: NodePath): Route[] {
    const routes = path.deliveries.flatMap((delivery) => {
        const self = delivery.gateway.id === node.id
        return delivery.connections.map((connection) => {
            // Each connection is timed by this node's own packets that way, so the
            // radio leg of a route is as recent as the route, not the gateway.
            const at = connection.lastUsedAt ?? (self ? null : delivery.lastAt)
            const mesh: readonly (readonly [Link, Stop])[] = self
                ? []
                : [
                      [
                          {
                              label: `${words.lora} · ${hopsLabel(delivery.hops)}`,
                              at,
                              icon: 'radio',
                              signal: loraSignal(delivery.signal),
                          },
                          {
                              label: delivery.gateway.name,
                              to: `/nodes/${encodeURIComponent(delivery.gateway.id)}`,
                          },
                      ],
                  ]
            const link = gatewayLink(connection, at).label
            return {
                key: `${delivery.gateway.id}-${connection.via}`,
                title: self
                    ? `${words.fromGateway} · ${link}`
                    : `${words.through} ${delivery.gateway.name} · ${link}`,
                at,
                start: { label: self ? words.self : node.name },
                legs: [...mesh, ...serverLegs(connection, self ? at : null)],
            }
        })
    })
    const browser = node.connections.find((connection) => connection.via === 'browser')
    return browser === undefined
        ? routes
        : [
              ...routes,
              {
                  key: 'browser',
                  title: words.fromBrowser,
                  at: browser.lastUsedAt,
                  start: { label: node.name },
                  legs: [
                      [
                          {
                              label: connectionWords.via.browser,
                              at: browser.lastUsedAt,
                              icon: 'usb',
                          },
                          { label: words.connect },
                      ],
                      [{ label: words.internet, at: null }, { label: words.server }],
                  ],
              },
          ]
}

function StopLabel({ stop }: { readonly stop: Stop }) {
    return stop.to === undefined ? (
        <Text as='span' size='sm' weight={600}>
            {stop.label}
        </Text>
    ) : (
        <TextLink size='sm' to={stop.to}>
            {stop.label}
        </TextLink>
    )
}

/** The route as one sentence, for screen readers. */
const describe = (route: Route): string =>
    [route.start.label, ...route.legs.map(([link, stop]) => `${link.label} to ${stop.label}`)].join(
        ', '
    )

/** "Good signal · -6.5 dB · -90 dBm · measured 5 min ago", or that nothing measured it. */
function SignalLine({ signal, now }: { readonly signal: LinkSignal | null; readonly now: number }) {
    if (signal === null) {
        return (
            <Text as='span' size='xs' tone='faint'>
                {words.noSignal}
            </Text>
        )
    }
    const { quality, numbers, at } = signal
    return (
        <Text as='span' size='xs' tone='muted'>
            {quality === null ? null : (
                <>
                    <Text as='span' size='xs' tone={SIGNAL_TONE[quality]}>
                        {peerWords.quality[quality]} {words.signal}
                    </Text>
                    {' · '}
                </>
            )}
            {[...numbers, `${words.measured} ${ago(at, now)}`].join(' · ')}
        </Text>
    )
}

/** One route in its own card: what sets it apart and when it was used, then the trail. */
function RouteCard({ route, now }: { readonly route: Route; readonly now: number }) {
    return (
        <Box tone='surface-2' padding={4} radius='md'>
            <Stack gap={3}>
                <Row gap={2} justify='between'>
                    <Text as='span' size='sm' weight={600}>
                        {route.title}
                    </Text>
                    <Text as='span' size='xs' tone='faint'>
                        {words.lastUsed} {ago(route.at, now)}
                    </Text>
                </Row>
                <RouteTrail label={describe(route)}>
                    <RouteStop>
                        <StopLabel stop={route.start} />
                    </RouteStop>
                    {route.legs.map(([link, stop], index) => (
                        <Fragment key={`${route.key}-${String(index)}`}>
                            <RouteLeg
                                detail={
                                    link.signal === undefined ? undefined : (
                                        <SignalLine now={now} signal={link.signal} />
                                    )
                                }
                                icon={link.icon}
                                meta={link.at === null ? undefined : ago(link.at, now)}
                            >
                                {link.label}
                            </RouteLeg>
                            <RouteStop end={index === route.legs.length - 1}>
                                <StopLabel stop={stop} />
                            </RouteStop>
                        </Fragment>
                    ))}
                </RouteTrail>
            </Stack>
        </Box>
    )
}

/** Each way this node's data has reached Mesh Fire Detection, newest first. */
const VISIBLE_ROUTES = 3

function Diagram({ routes, now }: { readonly routes: readonly Route[]; readonly now: number }) {
    const [expanded, setExpanded] = useState(false)
    if (routes.length === 0) {
        return (
            <Text size='sm' tone='muted'>
                {words.none}
            </Text>
        )
    }
    const shown = expanded ? routes : routes.slice(0, VISIBLE_ROUTES)
    return (
        <Stack gap={3}>
            {shown.map((route) => (
                <RouteCard key={route.key} now={now} route={route} />
            ))}
            {routes.length > VISIBLE_ROUTES ? (
                <Button
                    size='sm'
                    variant='ghost'
                    ariaExpanded={expanded}
                    onClick={() => {
                        setExpanded(!expanded)
                    }}
                >
                    {expanded ? words.fewerRoutes : `${words.allRoutes} (${String(routes.length)})`}
                </Button>
            ) : null}
        </Stack>
    )
}

type Nearby = NodePath['nearby'][number]

const VISIBLE = 5

/** The signal badge, as /connect shows it: how well this node hears the other one. */
function SignalBadge({ entry }: { readonly entry: Nearby }) {
    const signal = entry.hears ?? entry.heardBy
    if (signal === null) return null
    const quality = signalQuality(signal.snr)
    return (
        <Badge kind='neutral' size='xs' mono={false} uppercase={false}>
            <Icon name='radio' size={14} />
            <Text as='span' size='xs' tone={SIGNAL_TONE[quality]}>
                {peerWords.quality[quality]} · {formatNumber(signal.snr, 'dB')}
                {signal.rssi === null ? '' : ` · ${formatNumber(signal.rssi, 'dBm')}`}
                {entry.hears === null ? ` · ${words.nearby.theyHear}` : ''}
            </Text>
        </Badge>
    )
}

/** One neighbour laid out like a /connect peer, its name linking to its page. */
function NearbyRow({ entry }: { readonly entry: Nearby }) {
    const { node } = entry
    const times = [entry.hears?.at, entry.heardBy?.at]
        .filter((at) => at !== undefined)
        .map((at) => Date.parse(at))
    const heard = times.length === 0 ? undefined : Math.max(...times)
    return (
        <div className='nearby_peer'>
            <NodeTag
                num={Number.parseInt(node.meshId.slice(1), 16)}
                ours={isMfdNode({ name: node.name, shortName: '', firmware: node.firmware ?? '' })}
                size='sm'
            />
            <Text size='sm' weight={600} className='nearby_peer_name'>
                <TextLink to={`/nodes/${encodeURIComponent(node.id)}`}>{node.name}</TextLink>
            </Text>
            <Text size='2xs' tone='faint' className='nearby_peer_meta'>
                {node.hardware ?? ''}
                {heard === undefined || node.hardware === null ? null : ' · '}
                {heard === undefined ? null : (
                    <span>
                        {peerWords.lastHeard} <Age time={heard} />
                    </span>
                )}
            </Text>
            <div className='nearby_peer_link'>
                <SignalBadge entry={entry} />
            </div>
            {node.batteryPct === null ? null : (
                <Text size='xs' tone='muted' className='nearby_peer_readings'>
                    {metricLabel('deviceMetrics.batteryLevel')} {node.batteryPct} %
                </Text>
            )}
        </div>
    )
}

/** Strongest first, five at a time, as /connect lists a node's peers. */
function NearbyList({ nearby }: { readonly nearby: readonly Nearby[] }) {
    const [expanded, setExpanded] = useState(false)
    return nearby.length === 0 ? (
        <Text size='sm' tone='faint'>
            {words.nearby.none}
        </Text>
    ) : (
        <Stack gap={3}>
            <div className='nearby_peers'>
                {(expanded ? nearby : nearby.slice(0, VISIBLE)).map((entry) => (
                    <NearbyRow key={entry.node.id} entry={entry} />
                ))}
            </div>
            {nearby.length > VISIBLE ? (
                <Button
                    size='sm'
                    variant='ghost'
                    ariaExpanded={expanded}
                    onClick={() => {
                        setExpanded(!expanded)
                    }}
                >
                    {expanded
                        ? peerWords.showFewer
                        : `${peerWords.showAll} (${String(nearby.length)})`}
                </Button>
            ) : null}
        </Stack>
    )
}

/** Path to the server and the nodes around it, from backend `/v1/nodes/:id/path`. */
/** A titled box: what it shows, said once, then the thing itself. */
function Part({
    title,
    lede,
    children,
}: {
    readonly title: string
    readonly lede: string
    readonly children: ReactNode
}) {
    return (
        <Box tone='surface' padding={5} radius='md'>
            <Stack gap={3}>
                <Stack gap={1}>
                    <Heading level={2} size='sm'>
                        {title}
                    </Heading>
                    <Text size='sm' tone='muted'>
                        {lede}
                    </Text>
                </Stack>
                {children}
            </Stack>
        </Box>
    )
}

/** The routes a node's readings took, and the nodes around it. */
export function NodePathView({ node }: { readonly node: Node }) {
    const { live } = useLive(`path:${node.id}`, () => fetchNodePath(node.id))
    const clock = useNow(15_000)

    return (
        <>
            <Part lede={words.lede} title={words.title}>
                {live.kind === 'loading' ? (
                    <Text role='status' size='sm' tone='muted'>
                        {words.loading}
                    </Text>
                ) : live.kind === 'failed' ? (
                    <Text size='sm' tone='muted'>
                        {words.failed}
                    </Text>
                ) : (
                    <Diagram now={Math.max(clock, live.at)} routes={routesFor(node, live.data)} />
                )}
            </Part>
            {live.kind === 'ready' ? (
                <Part lede={words.nearby.lede} title={words.nearby.title}>
                    <NearbyList nearby={live.data.nearby} />
                </Part>
            ) : null}
        </>
    )
}
