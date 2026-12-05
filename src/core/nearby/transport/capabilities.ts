import { create, fromBinary, toBinary } from '@bufbuild/protobuf'
import { Mesh, type Portnums } from '@meshtastic/protobufs'

import type { SetupKind } from '@core/nearby/transport/setup'

/*
 * Asks a node what hardware it found, so setup can tell its kind. MFD firmware
 * answers its own client on a private port with a version byte and flags
 * (firmware/src/mesh/MeshFireCapabilities.h); older builds stay silent.
 */

// MFD's own port is not in Meshtastic's enum; protobuf enums are open, so the number travels as is.
// eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- private port number, see above
const CAPABILITIES_PORT = 288 as Portnums.PortNum
const CAPABILITIES_VERSION = 1
const HAS_NOTECARD = 1
const HAS_ENVIRONMENT_SENSOR = 1 << 1
const HAS_PARTICULATE_SENSOR = 1 << 2
const HAS_WIFI_GATEWAY = 1 << 3

/** The request: an empty packet to the node itself that wants a reply. */
export function capabilitiesRequest(myNodeNum: number): Uint8Array {
    const packet = create(Mesh.MeshPacketSchema, {
        to: myNodeNum,
        id: 1 + Math.floor(Math.random() * 0x7f_ff_ff_fe),
        payloadVariant: {
            case: 'decoded',
            value: create(Mesh.DataSchema, {
                portnum: CAPABILITIES_PORT,
                wantResponse: true,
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

/** The flags in the node's own answer, or null for any other frame. */
export function readCapabilities(bytes: Uint8Array, myNodeNum: number): number | null {
    let payload: Mesh.FromRadio['payloadVariant']
    try {
        payload = fromBinary(Mesh.FromRadioSchema, bytes).payloadVariant
    } catch {
        return null
    }
    if (payload.case !== 'packet' || payload.value.from !== myNodeNum) return null
    const data = payload.value.payloadVariant
    if (data.case !== 'decoded' || data.value.portnum !== CAPABILITIES_PORT) return null
    const [version, flags] = data.value.payload
    return version === CAPABILITIES_VERSION && flags !== undefined ? flags : null
}

/**
 * A Notecard makes a cellular gateway, Wi-Fi with MQTT a Wi-Fi gateway, a fire
 * sensor a sensor node, and anything else, a silent node included, is a base.
 * Vision is never detected.
 */
export function kindFromCapabilities(flags: number | null): SetupKind {
    if (flags === null) return 'base'
    if (flags & HAS_NOTECARD) return 'cellular'
    if (flags & HAS_WIFI_GATEWAY) return 'wifi'
    if (flags & (HAS_ENVIRONMENT_SENSOR | HAS_PARTICULATE_SENSOR)) return 'sensor'
    return 'base'
}
