import { clone, create, fromBinary, toBinary } from '@bufbuild/protobuf'
import { Admin, Channel, Config, Mesh, Portnums } from '@meshtastic/protobufs'

import type { JoiningSettings } from '@core/api/joining'
import { configurationRequest } from '@core/nearby/protocol'
import {
    capabilitiesRequest,
    kindFromCapabilities,
    readCapabilities,
} from '@core/nearby/transport/capabilities'
import {
    BAUD_RATE,
    createFrameDecoder,
    encodeFrame,
    serialApi,
    USB_VENDORS,
    wakeBytes,
    type SerialPort,
} from '@core/nearby/transport/serial'

/*
 * Sets a node up to join the network over USB: the private channel, the radio
 * settings, its role and the name for its kind. Writes from the local client
 * need no session key, and one edit transaction saves them together; the node
 * restarts to apply the radio change, then reports again so the result can be
 * read back rather than assumed.
 */

export type SetupKind = 'base' | 'cellular' | 'sensor' | 'vision' | 'wifi'

/** A kind the builder picked, or `auto` to ask the node what hardware it has. */
export type SetupChoice = SetupKind | 'auto'

/** The word after `MFD ` and the short name each kind takes, as the naming rules say. */
const KIND_NAMES: Readonly<Record<SetupKind, readonly [string, string]>> = {
    base: ['Base', 'MFDB'],
    cellular: ['Cellular', 'MFDC'],
    sensor: ['Sensor', 'MFDS'],
    vision: ['Vision', 'MFDV'],
    wifi: ['WiFi', 'MFDW'],
}

/** `MFD Base f64c` / `MFDB`: the last four hex digits of the mesh ID, as the firmware names nodes. */
export function setupNames(
    kind: SetupKind,
    nodeNum: number
): { readonly longName: string; readonly shortName: string } {
    const [word, shortName] = KIND_NAMES[kind]
    const suffix = (nodeNum >>> 0).toString(16).padStart(8, '0').slice(-4)
    return { longName: `MFD ${word} ${suffix}`, shortName }
}

/** What the node reported in one configuration dump. Channel keys stay in memory only. */
export type NodeSnapshot = {
    readonly myNodeNum: number | null
    readonly deviceId: Uint8Array
    readonly owner: Mesh.User | null
    readonly firmware: string
    readonly device: Config.Config_DeviceConfig | null
    readonly lora: Config.Config_LoRaConfig | null
    readonly channels: ReadonlyMap<number, Channel.Channel>
    readonly complete: boolean
}

const EMPTY: NodeSnapshot = {
    myNodeNum: null,
    deviceId: new Uint8Array(0),
    owner: null,
    firmware: '',
    device: null,
    lora: null,
    channels: new Map(),
    complete: false,
}

/** Folds one FromRadio frame into the snapshot; frames that do not parse are console noise. */
export function readSnapshot(
    snapshot: NodeSnapshot,
    bytes: Uint8Array,
    nonce: number
): NodeSnapshot {
    let payload: Mesh.FromRadio['payloadVariant']
    try {
        payload = fromBinary(Mesh.FromRadioSchema, bytes).payloadVariant
    } catch {
        return snapshot
    }
    if (payload.case === 'myInfo') {
        return {
            ...snapshot,
            myNodeNum: payload.value.myNodeNum,
            deviceId: payload.value.deviceId,
        }
    }
    if (payload.case === 'nodeInfo') {
        return payload.value.num === snapshot.myNodeNum && payload.value.user
            ? { ...snapshot, owner: payload.value.user }
            : snapshot
    }
    if (payload.case === 'metadata') {
        return { ...snapshot, firmware: payload.value.firmwareVersion }
    }
    if (payload.case === 'config') {
        const config = payload.value.payloadVariant
        if (config.case === 'device') return { ...snapshot, device: config.value }
        if (config.case === 'lora') return { ...snapshot, lora: config.value }
        return snapshot
    }
    if (payload.case === 'channel') {
        const channels = new Map(snapshot.channels)
        channels.set(payload.value.index, payload.value)
        return { ...snapshot, channels }
    }
    // Packets, logs and everything else the dump carries are not settings.
    return payload.case === 'configCompleteId' && payload.value === nonce
        ? { ...snapshot, complete: true }
        : snapshot
}

type AdminVariant = Admin.AdminMessage['payloadVariant']
/** One admin message, typed to its variant: checked against the whole union, `value` resolves to deprecated fields. */
type Variant<Case extends AdminVariant['case']> = Extract<AdminVariant, { case: Case }>

function adminFrame(myNodeNum: number, payloadVariant: AdminVariant) {
    const admin = create(Admin.AdminMessageSchema, { payloadVariant })
    const packet = create(Mesh.MeshPacketSchema, {
        to: myNodeNum,
        payloadVariant: {
            case: 'decoded',
            value: create(Mesh.DataSchema, {
                portnum: Portnums.PortNum.ADMIN_APP,
                payload: toBinary(Admin.AdminMessageSchema, admin),
            }),
        },
    })
    return new Uint8Array(
        toBinary(
            Mesh.ToRadioSchema,
            create(Mesh.ToRadioSchema, {
                payloadVariant: { case: 'packet', value: packet },
            })
        )
    )
}

const decodeKey = (base64: string): Uint8Array =>
    Uint8Array.from(atob(base64), (character) => character.codePointAt(0) ?? 0)

/** Only a gateway forwards the channel to the server; nothing comes back down. */
const uplinkFor = (kind: SetupKind): boolean => kind === 'cellular' || kind === 'wifi'

const roleFor = (kind: SetupKind): Config.Config_DeviceConfig_Role =>
    kind === 'sensor'
        ? Config.Config_DeviceConfig_Role.SENSOR
        : Config.Config_DeviceConfig_Role.CLIENT

/**
 * Every admin message the setup sends, in order, inside one edit transaction.
 * Settings the node already had are kept; only what joining needs changes.
 */
export function setupFrames(
    snapshot: NodeSnapshot,
    kind: SetupKind,
    settings: JoiningSettings
): Uint8Array[] {
    const nodeNum = snapshot.myNodeNum
    if (nodeNum === null) throw new Error('The node has not reported its number')
    const frame = (variant: AdminVariant) => adminFrame(nodeNum, variant)
    const names = setupNames(kind, nodeNum)
    const primary = snapshot.channels.get(0)

    // Copies of what the node reported, so fields setup does not own survive.
    const owner = snapshot.owner ? clone(Mesh.UserSchema, snapshot.owner) : create(Mesh.UserSchema)
    owner.longName = names.longName
    owner.shortName = names.shortName

    const channelSettings = primary?.settings
        ? clone(Channel.ChannelSettingsSchema, primary.settings)
        : create(Channel.ChannelSettingsSchema)
    channelSettings.name = settings.channel.name
    channelSettings.psk = decodeKey(settings.channel.psk)
    channelSettings.uplinkEnabled = uplinkFor(kind)
    channelSettings.downlinkEnabled = false
    const channel = create(Channel.ChannelSchema, {
        index: 0,
        role: Channel.Channel_Role.PRIMARY,
        settings: channelSettings,
    })
    const disabled: Channel.Channel[] = []
    for (const entry of snapshot.channels.values()) {
        if (entry.index === 0 || entry.role === Channel.Channel_Role.DISABLED) continue
        disabled.push(
            create(Channel.ChannelSchema, {
                index: entry.index,
                role: Channel.Channel_Role.DISABLED,
            })
        )
    }
    const device = snapshot.device
        ? clone(Config.Config_DeviceConfigSchema, snapshot.device)
        : create(Config.Config_DeviceConfigSchema)
    device.role = roleFor(kind)

    const lora = snapshot.lora
        ? clone(Config.Config_LoRaConfigSchema, snapshot.lora)
        : create(Config.Config_LoRaConfigSchema)
    lora.region = Config.Config_LoRaConfig_RegionCode.US
    lora.usePreset = true
    lora.modemPreset = Config.Config_LoRaConfig_ModemPreset.LONG_FAST
    lora.channelNum = 0
    lora.txEnabled = true

    const begin: Variant<'beginEditSettings'> = {
        case: 'beginEditSettings',
        value: true,
    }
    const ownerChange: Variant<'setOwner'> = { case: 'setOwner', value: owner }
    const channelChanges: Variant<'setChannel'>[] = [channel, ...disabled].map((value) => ({
        case: 'setChannel',
        value,
    }))
    const configChanges: Variant<'setConfig'>[] = [
        create(Config.ConfigSchema, {
            payloadVariant: { case: 'device', value: device },
        }),
        create(Config.ConfigSchema, {
            payloadVariant: { case: 'lora', value: lora },
        }),
    ].map((value) => ({ case: 'setConfig', value }))
    const commit: Variant<'commitEditSettings'> = {
        case: 'commitEditSettings',
        value: true,
    }

    return [begin, ownerChange, ...channelChanges, ...configChanges, commit].map((variant) =>
        frame(variant)
    )
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
    a.length === b.length && a.every((byte, index) => byte === b[index])

/** Whether the node now runs with what setup wrote, read back after its restart. */
export function setupApplied(
    snapshot: NodeSnapshot,
    kind: SetupKind,
    settings: JoiningSettings
): boolean {
    const primary = snapshot.channels.get(0)?.settings
    const names = snapshot.myNodeNum === null ? null : setupNames(kind, snapshot.myNodeNum)
    return (
        names !== null &&
        primary?.name === settings.channel.name &&
        sameBytes(primary.psk, decodeKey(settings.channel.psk)) &&
        snapshot.lora?.region === Config.Config_LoRaConfig_RegionCode.US &&
        snapshot.lora.txEnabled &&
        snapshot.owner?.longName === names.longName &&
        snapshot.owner.shortName === names.shortName
    )
}

/** What registration needs from the node, in the shape `/v1/me/nodes` takes. */
export type SetupResult = {
    readonly nodeNum: number
    readonly name: string
    readonly hardware: string | null
    readonly firmware: string | null
    readonly hardwareId: string | null
}

const toHex = (bytes: Uint8Array): string =>
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export function setupResult(snapshot: NodeSnapshot): SetupResult | null {
    if (snapshot.myNodeNum === null || snapshot.owner === null) return null
    const hwModel = snapshot.owner.hwModel
    return {
        nodeNum: snapshot.myNodeNum,
        name: snapshot.owner.longName,
        hardware:
            (Mesh.HardwareModel as Readonly<Record<number, string | undefined>>)[hwModel] ?? null,
        firmware: snapshot.firmware || null,
        hardwareId: snapshot.deviceId.length > 0 ? toHex(snapshot.deviceId) : null,
    }
}

/* ---- The USB exchange ---- */

/** A full configuration dump takes a few seconds on a busy node. */
const DUMP_TIMEOUT_MS = 20_000
/** The node answers at once; firmware without the answer stays silent. */
const CAPABILITIES_TIMEOUT_MS = 3000
/** Gap between admin frames, so the firmware's serial queue never overflows. */
const FRAME_GAP_MS = 150
/** The node restarts to apply the radio settings, then enumerates again. */
const RESTART_WAIT_MS = 5000
const RESTART_TIMEOUT_MS = 60_000

const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
        setTimeout(resolve, ms)
    })

async function quietly(step: () => Promise<unknown>): Promise<void> {
    try {
        await step()
    } catch {
        // A restarting node drops off USB, so releasing it may fail.
    }
}

type Link = {
    readonly snapshot: () => Promise<NodeSnapshot>
    readonly capabilities: (myNodeNum: number) => Promise<number | null>
    readonly send: (frames: readonly Uint8Array[]) => Promise<void>
    readonly close: () => Promise<void>
}

async function openLink(port: SerialPort): Promise<Link> {
    await port.open({ baudRate: BAUD_RATE })
    if (!port.readable || !port.writable) {
        await port.close()
        throw new DOMException('Serial port is not readable', 'NotSupportedError')
    }
    const reader = port.readable.getReader()
    const writer = port.writable.getWriter()
    let listener: ((payload: Uint8Array) => void) | undefined
    const decode = createFrameDecoder((payload) => listener?.(payload))
    const reading = (async () => {
        try {
            for (;;) {
                const { value, done } = await reader.read()
                if (done) break
                decode(value)
            }
        } catch {
            // Closing or unplugging ends the stream.
        }
    })()
    await writer.write(wakeBytes())

    return {
        async snapshot() {
            const nonce = 1 + Math.floor(Math.random() * 0xff_ff_fe)
            let current = EMPTY
            const done = new Promise<NodeSnapshot>((resolve, reject) => {
                const timer = setTimeout(() => {
                    reject(new DOMException('The node did not report its settings', 'TimeoutError'))
                }, DUMP_TIMEOUT_MS)
                listener = (payload) => {
                    current = readSnapshot(current, payload, nonce)
                    if (!current.complete) return
                    clearTimeout(timer)
                    resolve(current)
                }
            })
            await writer.write(encodeFrame(configurationRequest(nonce)))
            return done
        },
        async capabilities(myNodeNum) {
            const answer = new Promise<number | null>((resolve) => {
                const timer = setTimeout(() => {
                    resolve(null)
                }, CAPABILITIES_TIMEOUT_MS)
                listener = (payload) => {
                    const flags = readCapabilities(payload, myNodeNum)
                    if (flags === null) return
                    clearTimeout(timer)
                    resolve(flags)
                }
            })
            await writer.write(encodeFrame(capabilitiesRequest(myNodeNum)))
            return answer
        },
        async send(frames) {
            for (const frame of frames) {
                await writer.write(encodeFrame(frame))
                await sleep(FRAME_GAP_MS)
            }
        },
        async close() {
            listener = undefined
            await quietly(() => reader.cancel())
            await reading
            reader.releaseLock()
            writer.releaseLock()
            await quietly(() => port.close())
        },
    }
}

async function readOnce(port: SerialPort): Promise<NodeSnapshot> {
    const link = await openLink(port)
    try {
        return await link.snapshot()
    } finally {
        await link.close()
    }
}

/** The same board after its restart: Chrome may hand back a new port object for it. */
async function reopened(port: SerialPort): Promise<SerialPort> {
    const info = port.getInfo()
    const ports = (await serialApi()?.getPorts()) ?? []
    return (
        ports.find(
            (entry) =>
                entry.getInfo().usbVendorId === info.usbVendorId &&
                entry.getInfo().usbProductId === info.usbProductId
        ) ?? port
    )
}

export type SetupStep = 'reading' | 'detecting' | 'writing' | 'restarting' | 'checking'

/** Progress of setting a node up from the Firmware page, failures included. */
export type NodeSetupState =
    | 'idle'
    | 'selecting'
    | 'loading'
    | SetupStep
    | 'registering'
    | 'done'
    | 'unavailable'
    | 'busy'
    | 'timeout'
    | 'mismatch'
    | 'unregistered'
    | 'failed'

/**
 * Lets the builder choose the node, then asks for the settings, tells the
 * node's kind when asked to, writes them and reads them back after the
 * restart. Resolves null when the chooser is cancelled; rejects with a
 * `TimeoutError` when the node stops answering, or an `OperationError` when it
 * answers with other settings than were written.
 */
export async function setUpSerialNode(
    choice: SetupChoice,
    loadSettings: () => Promise<JoiningSettings>,
    onStep: (step: SetupStep) => void
): Promise<(SetupResult & { readonly kind: SetupKind }) | null> {
    const serial = serialApi()
    if (!serial) return null
    let port: SerialPort
    try {
        port = await serial.requestPort({
            filters: USB_VENDORS.map((usbVendorId) => ({ usbVendorId })),
        })
    } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') return null
        throw error
    }

    // After the chooser, so the click's user activation is spent on it, not on a fetch.
    const settings = await loadSettings()
    onStep('reading')
    const link = await openLink(port)
    let kind: SetupKind
    try {
        const before = await link.snapshot()
        if (choice === 'auto' && before.myNodeNum !== null) {
            onStep('detecting')
            kind = kindFromCapabilities(await link.capabilities(before.myNodeNum))
        } else {
            kind = choice === 'auto' ? 'base' : choice
        }
        onStep('writing')
        await link.send(setupFrames(before, kind, settings))
    } finally {
        await link.close()
    }

    onStep('restarting')
    const deadline = Date.now() + RESTART_TIMEOUT_MS
    await sleep(RESTART_WAIT_MS)
    for (;;) {
        try {
            onStep('checking')
            const after = await readOnce(await reopened(port))
            const result = setupResult(after)
            if (result !== null && setupApplied(after, kind, settings)) return { ...result, kind }
            if (Date.now() > deadline) {
                throw new DOMException('The node reports other settings', 'OperationError')
            }
        } catch (error) {
            if (error instanceof DOMException && error.name === 'OperationError') throw error
            if (Date.now() > deadline) {
                throw new DOMException('The node did not come back', 'TimeoutError')
            }
        }
        onStep('restarting')
        await sleep(2000)
    }
}
