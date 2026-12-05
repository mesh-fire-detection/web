import { create, fromBinary, toBinary } from '@bufbuild/protobuf'
import { Mesh, Portnums } from '@meshtastic/protobufs'
import { describe, expect, it } from 'vitest'

import {
    capabilitiesRequest,
    kindFromCapabilities,
    readCapabilities,
} from '@core/nearby/transport/capabilities'

const NODE = 0x7f_b6_df_30
// eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- MFD's private port is not in the enum
const PORT = 288 as Portnums.PortNum

/** The node's answer as it comes over USB: a packet from itself on the private port. */
function answer(payload: readonly number[], from = NODE, portnum = PORT): Uint8Array {
    const packet = create(Mesh.MeshPacketSchema, {
        from,
        to: NODE,
        payloadVariant: {
            case: 'decoded',
            value: create(Mesh.DataSchema, {
                portnum,
                payload: new Uint8Array(payload),
            }),
        },
    })
    return toBinary(
        Mesh.FromRadioSchema,
        create(Mesh.FromRadioSchema, {
            payloadVariant: { case: 'packet', value: packet },
        })
    )
}

describe('capabilitiesRequest', () => {
    it('asks the node itself on the private port for a reply', () => {
        const request = fromBinary(Mesh.ToRadioSchema, capabilitiesRequest(NODE)).payloadVariant
        if (request.case !== 'packet' || request.value.payloadVariant.case !== 'decoded') {
            throw new Error('not a packet')
        }
        expect(request.value.to).toBe(NODE)
        expect(request.value.id).toBeGreaterThan(0)
        expect(request.value.payloadVariant.value).toMatchObject({
            portnum: PORT,
            wantResponse: true,
        })
    })
})

describe('readCapabilities', () => {
    it('reads the flags from the node’s own answer only', () => {
        expect(readCapabilities(answer([1, 0b101]), NODE)).toBe(0b101)
        expect(readCapabilities(answer([1, 1], 0x12_34), NODE)).toBeNull()
        expect(
            readCapabilities(answer([1, 1], NODE, Portnums.PortNum.TEXT_MESSAGE_APP), NODE)
        ).toBeNull()
        expect(readCapabilities(answer([2, 1]), NODE)).toBeNull()
        expect(readCapabilities(answer([1]), NODE)).toBeNull()
        expect(readCapabilities(new Uint8Array([0xff, 0x00]), NODE)).toBeNull()
    })
})

describe('kindFromCapabilities', () => {
    it('makes a Notecard cellular, Wi-Fi MQTT a Wi-Fi gateway, a fire sensor a sensor, and the rest a base', () => {
        expect(kindFromCapabilities(0b001)).toBe('cellular')
        expect(kindFromCapabilities(0b111)).toBe('cellular')
        expect(kindFromCapabilities(0b1001)).toBe('cellular')
        expect(kindFromCapabilities(0b1000)).toBe('wifi')
        expect(kindFromCapabilities(0b1100)).toBe('wifi')
        expect(kindFromCapabilities(0b010)).toBe('sensor')
        expect(kindFromCapabilities(0b100)).toBe('sensor')
        expect(kindFromCapabilities(0)).toBe('base')
        expect(kindFromCapabilities(null)).toBe('base')
    })
})
