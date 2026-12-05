import type { SatellitePacketHistoryContent } from '@core/content/types'

export const packetHistoryContent = {
    title: 'Packet history',
    lede: 'Every packet record the receivers have uploaded, newest first, in UTC. A valid packet was decoded under a profile; it does not by itself identify the satellite. Failed receptions are kept apart and carry no payload.',
    filters: { packet: 'Valid packets', error: 'Failed receptions', all: 'All' },
    columns: {
        time: 'Heard (UTC)',
        kind: 'Result',
        satellite: 'Profile',
        frequency: 'Frequency',
        rssi: 'RSSI',
        snr: 'SNR',
        offset: 'Freq. error',
        length: 'Length',
        station: 'Station',
    },
    kinds: { packet: 'Packet', error: 'Failed' },
    browser: 'browser',
    empty: 'Nothing recorded yet.',
    loading: 'Loading history…',
    failed: 'The history could not be loaded.',
    more: 'Older records',
    refresh: 'Refresh',
    upload: {
        signedOut: 'Sign in to add this receiver’s packets to the shared history.',
        waiting: 'Packets from this receiver are added to the shared history.',
        uploading: 'Adding packets to the shared history…',
        uploaded: 'Shared history updated',
        failed: 'Packets could not be added to the shared history; they are sent again on the next history replay.',
        disconnected: 'Connect a receiver to add its packets; the history below is shared.',
    },
} as const satisfies SatellitePacketHistoryContent
