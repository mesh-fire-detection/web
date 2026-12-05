/**
 * The last release this site knew of when it was built. The backend publishes
 * the build to install at `/v1/firmware`; once that answers, its build is the
 * current one (`notePublishedRelease`) and this is only the fallback.
 */
export const MFD_RELEASE = { version: '2.7.26', commit: 'be90257' } as const

/**
 * Commits of the Mesh Fire Detection firmware fork. Meshtastic reports its
 * version as `major.minor.patch.commit`, so a build of ours is recognised by
 * the commit it was built from. Every commit of the fork is listed, not only
 * releases, since nodes run builds made between releases too. Add new ones
 * with `git log --format=%h --abbrev=7 54e0d8d0a..main` in the firmware repo.
 */
const MFD_BUILDS: ReadonlySet<string> = new Set([
    MFD_RELEASE.commit,
    'be90257', // feat: add RAK3312 and RAK3112 build profiles
    'e9716db', // fix: stop logging the MQTT password
    '1162b73', // fix: detect a node's fire sensors in its capabilities
    '1826210', // feat: report a Wi-Fi MQTT gateway in the node's capabilities
    'b06232e', // feat: announce a node's status in the first 15 minutes after boot
    'd171ac0', // feat: report a node's Notecard and fire sensors to its own client
    'a8fad14', // feat: add the Notecard gateway, MFD node names and a release workflow
    '7d798c3', // feat: configure Mesh Fire Detection firmware
])

type Release = { readonly version: string; readonly commit: string }

const published: { current: Release | null } = { current: null }

/** Records the build the backend publishes, so its nodes count as ours and current. */
export function notePublishedRelease(release: Release): void {
    published.current = { version: release.version, commit: release.commit.toLowerCase() }
}

const isOurCommit = (build: string): boolean =>
    MFD_BUILDS.has(build.slice(0, 7)) ||
    (published.current !== null && build.startsWith(published.current.commit.slice(0, 7)))

export type Firmware = {
    readonly version: string
    readonly build: string
    readonly ours: boolean
}

export function parseFirmware(raw: string): Firmware | null {
    const text = raw.trim()
    if (!text) return null
    const match = /^(\d+\.\d+\.\d+)\.([0-9a-f]{7,})$/i.exec(text)
    if (!match?.[1] || !match[2]) return { version: text, build: '', ours: false }
    const build = match[2].toLowerCase()
    return { version: match[1], build, ours: isOurCommit(build) }
}

export type FirmwareUpdate = 'current' | 'outdated' | 'other' | 'unknown'

/** Progress of rebooting a node into its UF2 bootloader from the Firmware page. */
export type DfuState =
    | 'idle'
    | 'rebooting'
    | 'bootloader'
    | 'selecting'
    | 'fetching'
    | 'writing'
    | 'done'
    | 'busy'
    | 'timeout'
    | 'failed'
    | 'wrongDrive'
    | 'unpublished'

/** Whether a node's reported firmware is the current release, an older build of ours, or not ours. */
export function firmwareUpdate(
    raw: string,
    release: Release = published.current ?? MFD_RELEASE
): FirmwareUpdate {
    const firmware = parseFirmware(raw)
    if (!firmware) return 'unknown'
    if (!firmware.ours) return 'other'
    return firmware.version === release.version && firmware.build.startsWith(release.commit)
        ? 'current'
        : 'outdated'
}

export type NodeKind =
    'base' | 'cellular' | 'orbital' | 'satellite' | 'sensor' | 'vision' | 'wifi' | 'test'

/** The word after `MFD ` in a long name; `Node` is the firmware's name for a Base. */
const NAME_KINDS: Readonly<Record<string, NodeKind>> = {
    base: 'base',
    node: 'base',
    cellular: 'cellular',
    sensor: 'sensor',
    vision: 'vision',
    wifi: 'wifi',
    satellite: 'satellite',
    orbital: 'orbital',
    test: 'test',
}

const SHORT_KINDS: Readonly<Record<string, NodeKind>> = {
    MFDB: 'base',
    MFDN: 'base',
    MFDC: 'cellular',
    MFDS: 'sensor',
    MFDV: 'vision',
    MFDW: 'wifi',
    MFDA: 'satellite',
    MFDO: 'orbital',
    MFDT: 'test',
}

/**
 * Our firmware names a node `MFD Sensor xxxx` or `MFD Node xxxx` (short `MFDS`/
 * `MFDN`); builders name other kinds the same way, e.g. `MFD Test` for a bench
 * node. Peers do not report their firmware, so this name is the only sign of
 * ours and of the node's kind; a node renamed outside the pattern is missed.
 */
export function mfdKind(node: {
    readonly name: string
    readonly shortName: string
}): NodeKind | null {
    const word = /^MFD (\w+)/i.exec(node.name)?.[1]?.toLowerCase()
    return (
        (word === undefined ? undefined : NAME_KINDS[word]) ??
        SHORT_KINDS[node.shortName.trim()] ??
        null
    )
}

export function isMfdNode(node: {
    readonly name: string
    readonly shortName: string
    readonly firmware?: string
}): boolean {
    return parseFirmware(node.firmware ?? '')?.ours ?? mfdKind(node) !== null
}
