import { create, fromBinary, toBinary } from '@bufbuild/protobuf'
import { Admin, Channel, Config, Mesh } from '@meshtastic/protobufs'
import { describe, expect, it } from 'vitest'

import type { JoiningSettings } from '@core/api/joining'
import {
    readSnapshot,
    setupApplied,
    setupFrames,
    setupNames,
    setupResult,
    type NodeSnapshot,
    type SetupKind,
} from '@core/nearby/transport/setup'

const NODE = 0x80_2c_f6_4c
const KEY = new Uint8Array(32).map((_, index) => index + 1)
const SETTINGS: JoiningSettings = {
    channel: { name: 'MFD', psk: btoa(String.fromCodePoint(...KEY)) },
    lora: { region: 'US', modemPreset: 'LONG_FAST' },
}
const NONCE = 42

const fromRadio = (payloadVariant: Mesh.FromRadio['payloadVariant']): Uint8Array =>
    toBinary(Mesh.FromRadioSchema, create(Mesh.FromRadioSchema, { payloadVariant }))

/** The dump a node on the public default channel sends, with one secondary channel. */
type Overrides = {
    readonly owner?: { readonly longName: string; readonly shortName: string }
    readonly primary?: { readonly name: string; readonly psk: Uint8Array }
}

const PUBLIC_PSK = new Uint8Array([1])
const POSITION = create(Channel.ModuleSettingsSchema, { positionPrecision: 13 })

function dump(overrides: Overrides = {}) {
    return [
        fromRadio({
            case: 'myInfo',
            value: create(Mesh.MyNodeInfoSchema, {
                myNodeNum: NODE,
                deviceId: new Uint8Array([0xf1, 0x05, 0x60, 0x44]),
            }),
        }),
        fromRadio({
            case: 'nodeInfo',
            value: create(Mesh.NodeInfoSchema, {
                num: NODE,
                user: create(Mesh.UserSchema, {
                    id: '!802cf64c',
                    longName: 'MFD Node f64c',
                    shortName: 'MFDN',
                    hwModel: Mesh.HardwareModel.RAK4631,
                    ...overrides.owner,
                }),
            }),
        }),
        fromRadio({
            case: 'metadata',
            value: create(Mesh.DeviceMetadataSchema, { firmwareVersion: '2.7.26.a8fad14' }),
        }),
        fromRadio({
            case: 'config',
            value: create(Config.ConfigSchema, {
                payloadVariant: {
                    case: 'lora',
                    value: create(Config.Config_LoRaConfigSchema, {
                        region: Config.Config_LoRaConfig_RegionCode.UNSET,
                        hopLimit: 5,
                        txPower: 20,
                    }),
                },
            }),
        }),
        fromRadio({
            case: 'config',
            value: create(Config.ConfigSchema, {
                payloadVariant: {
                    case: 'device',
                    value: create(Config.Config_DeviceConfigSchema, { nodeInfoBroadcastSecs: 900 }),
                },
            }),
        }),
        fromRadio({
            case: 'channel',
            value: create(Channel.ChannelSchema, {
                index: 0,
                role: Channel.Channel_Role.PRIMARY,
                settings: create(Channel.ChannelSettingsSchema, {
                    psk: PUBLIC_PSK,
                    moduleSettings: POSITION,
                    ...overrides.primary,
                }),
            }),
        }),
        fromRadio({
            case: 'channel',
            value: create(Channel.ChannelSchema, {
                index: 1,
                role: Channel.Channel_Role.SECONDARY,
                settings: create(Channel.ChannelSettingsSchema, { name: 'Public' }),
            }),
        }),
        fromRadio({ case: 'configCompleteId', value: NONCE }),
    ]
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

function snapshotOf(frames: readonly Uint8Array[], nonce = NONCE): NodeSnapshot {
    let snapshot = EMPTY
    for (const frame of frames) snapshot = readSnapshot(snapshot, frame, nonce)
    return snapshot
}

/** The node as it reports itself before setup. */
const before = (): NodeSnapshot => snapshotOf(dump())

/** The admin messages setup would send to that node. */
const adminFor = (kind: SetupKind) => adminOf(setupFrames(before(), kind, SETTINGS))

/** The admin messages inside the frames setup would send. */
const adminOf = (frames: readonly Uint8Array[]) =>
    frames.map((frame) => {
        const packet = fromBinary(Mesh.ToRadioSchema, frame).payloadVariant
        if (packet.case !== 'packet' || packet.value.payloadVariant.case !== 'decoded') {
            throw new Error('not an admin packet')
        }
        expect(packet.value.to).toBe(NODE)
        return fromBinary(Admin.AdminMessageSchema, packet.value.payloadVariant.value.payload)
            .payloadVariant
    })

describe('setupNames', () => {
    it('names each kind as the naming rules say, from the mesh ID’s last four digits', () => {
        expect(setupNames('base', NODE)).toEqual({ longName: 'MFD Base f64c', shortName: 'MFDB' })
        expect(setupNames('sensor', 0x7d_25_8b_79)).toEqual({
            longName: 'MFD Sensor 8b79',
            shortName: 'MFDS',
        })
        expect(setupNames('cellular', 0x0a)).toEqual({
            longName: 'MFD Cellular 000a',
            shortName: 'MFDC',
        })
        expect(setupNames('vision', NODE).shortName).toBe('MFDV')
        expect(setupNames('wifi', 0x75_70_2a_34)).toEqual({
            longName: 'MFD WiFi 2a34',
            shortName: 'MFDW',
        })
    })
})

describe('readSnapshot', () => {
    it('collects the identity, settings and channels until its own dump completes', () => {
        const frames = dump()
        const partial = snapshotOf(frames.slice(0, -1))
        expect(partial.complete).toBe(false)
        expect(snapshotOf(frames, NONCE + 1).complete).toBe(false)

        const snapshot = snapshotOf(frames)
        expect(snapshot.complete).toBe(true)
        expect(snapshot.myNodeNum).toBe(NODE)
        expect(snapshot.owner?.longName).toBe('MFD Node f64c')
        expect(snapshot.firmware).toBe('2.7.26.a8fad14')
        expect(snapshot.channels.size).toBe(2)
        expect(readSnapshot(snapshot, new Uint8Array([0xff, 0x00]), NONCE)).toBe(snapshot)
    })
})

describe('setupFrames', () => {
    it('writes channel, radio, role and name in one edit transaction, keeping the rest', () => {
        const admin = adminFor('base')

        expect(admin.map((message) => message.case)).toEqual([
            'beginEditSettings',
            'setOwner',
            'setChannel',
            'setChannel',
            'setConfig',
            'setConfig',
            'commitEditSettings',
        ])
        const [, owner, primary, secondary, device, lora] = admin
        expect(owner?.case === 'setOwner' && owner.value).toMatchObject({
            id: '!802cf64c',
            longName: 'MFD Base f64c',
            shortName: 'MFDB',
            hwModel: Mesh.HardwareModel.RAK4631,
        })
        if (primary?.case !== 'setChannel') throw new Error('primary channel')
        expect(primary.value.index).toBe(0)
        expect(primary.value.role).toBe(Channel.Channel_Role.PRIMARY)
        expect(primary.value.settings).toMatchObject({
            name: 'MFD',
            psk: KEY,
            uplinkEnabled: false,
            downlinkEnabled: false,
        })
        expect(primary.value.settings?.moduleSettings?.positionPrecision).toBe(13)
        expect(secondary?.case === 'setChannel' && secondary.value).toMatchObject({
            index: 1,
            role: Channel.Channel_Role.DISABLED,
        })
        if (device?.case !== 'setConfig' || device.value.payloadVariant.case !== 'device') {
            throw new Error('device config')
        }
        expect(device.value.payloadVariant.value).toMatchObject({
            role: Config.Config_DeviceConfig_Role.CLIENT,
            nodeInfoBroadcastSecs: 900,
        })
        if (lora?.case !== 'setConfig' || lora.value.payloadVariant.case !== 'lora') {
            throw new Error('lora config')
        }
        expect(lora.value.payloadVariant.value).toMatchObject({
            region: Config.Config_LoRaConfig_RegionCode.US,
            usePreset: true,
            modemPreset: Config.Config_LoRaConfig_ModemPreset.LONG_FAST,
            channelNum: 0,
            txEnabled: true,
            hopLimit: 5,
            txPower: 20,
        })
    })

    it('makes a sensor a SENSOR and lets only a cellular or Wi-Fi gateway uplink', () => {
        const sensor = adminFor('sensor')
        const device = sensor.find(
            (message) =>
                message.case === 'setConfig' && message.value.payloadVariant.case === 'device'
        )
        expect(
            device?.case === 'setConfig' &&
                device.value.payloadVariant.case === 'device' &&
                device.value.payloadVariant.value.role
        ).toBe(Config.Config_DeviceConfig_Role.SENSOR)

        for (const kind of ['cellular', 'wifi'] as const) {
            const channel = adminFor(kind).find((message) => message.case === 'setChannel')
            expect(channel?.case === 'setChannel' && channel.value.settings?.uplinkEnabled).toBe(
                true
            )
        }
        const base = adminFor('base').find((message) => message.case === 'setChannel')
        expect(base?.case === 'setChannel' && base.value.settings?.uplinkEnabled).toBe(false)
    })

    it('refuses a node that has not reported its number', () => {
        expect(() => setupFrames(EMPTY, 'base', SETTINGS)).toThrow()
    })
})

describe('setupApplied', () => {
    it('accepts the node only once it reports the written channel, radio and name', () => {
        expect(setupApplied(before(), 'base', SETTINGS)).toBe(false)

        const written = snapshotOf(
            dump({
                owner: { longName: 'MFD Base f64c', shortName: 'MFDB' },
                primary: { name: 'MFD', psk: KEY },
            })
        )
        const lora = create(Config.Config_LoRaConfigSchema, {
            region: Config.Config_LoRaConfig_RegionCode.US,
            txEnabled: true,
        })
        expect(setupApplied({ ...written, lora }, 'base', SETTINGS)).toBe(true)
        expect(setupApplied({ ...written, lora }, 'sensor', SETTINGS)).toBe(false)
        expect(
            setupApplied({ ...written, lora: { ...lora, txEnabled: false } }, 'base', SETTINGS)
        ).toBe(false)
    })
})

describe('setupResult', () => {
    it('reports what registration needs', () => {
        expect(setupResult(before())).toEqual({
            nodeNum: NODE,
            name: 'MFD Node f64c',
            hardware: 'RAK4631',
            firmware: '2.7.26.a8fad14',
            hardwareId: 'f1056044',
        })
        expect(setupResult(EMPTY)).toBeNull()
    })
})
