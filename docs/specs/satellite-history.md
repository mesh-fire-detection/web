# Satellite Packet History and Satellite List

Status: implemented on `feature/satellite-history` (web, backend,
firmware-satellite). Not deployed. Extends [satellite.md](satellite.md), which
describes the live, USB/Bluetooth part of `/satellite`.

## Problem

Packets the receiver decodes are visible only while a browser is connected. The
board keeps a bounded LittleFS journal that older records fall out of, and the
Raspberry Pi collectors (`car.local`, `cube.local`) append to a local
`~/satellite-logs/satellite.jsonl` nobody else can see. There is no single place
that says what we have heard, from which satellite profile, and at which
station.

The page also lists satellites only from the board's `profile` records, so
without a board there is no list at all.

## Packet history

### What is stored

Only firmware packet records:

| Firmware record                   | Stored as  | Meaning                                         |
| --------------------------------- | ---------- | ----------------------------------------------- |
| `pkt` with `st == 0`              | `packet`   | CRC-valid LoRa packet under the profile's radio |
| `rx_err`, or `pkt` with `st != 0` | `error`    | Header/CRC/read failure; payload is not trusted |
| `cad`, `hb`, `stats`, others      | not stored | Activity and diagnostics, not packets           |

Older firmware wrote failures as `pkt` with a negative `st` (`-7` CRC mismatch,
`-24` timeout); those count as `error`. A CAD hit is never a packet. A valid
packet still does not identify a satellite (SPEC §5): rows carry the profile
under which it was received, not a confirmed spacecraft.

Records without a wall-clock `time` (board clock never synced for that boot) are
skipped: they cannot be placed on a timeline or deduplicated across uploaders.
Records more than five minutes in the future or before 2020 are also skipped.

### Deduplication

The same board record reaches the backend several ways: history replay on every
connect, the Pi collector, a browser on the same board. A row is unique on
`(heardAt, contentHash)`, where `heardAt` is the record's `time` and
`contentHash` is SHA-256 over the kind, status, boot, uptime, profile,
frequency, RSSI, SNR, frequency error and payload hex. Repeated uploads report
`duplicates` and change nothing.

### Who may upload

- **Station collectors** (Pi, Hermes host): `POST /v1/ingest/satellite` with a
  per-station bearer token. An admin registers a station
  (`POST /v1/satellite/stations { id, name }`) and receives the token once; only
  its SHA-256 is stored. Rotating issues a new token; disabling refuses uploads.
- **Browsers**: `POST /v1/satellite/packets` for any signed-in member, with the
  board's Bluetooth/USB name as `board`. Rows record who uploaded them.

Both take `{ board?, records: [...] }`, up to 500 raw firmware records per
request (512 KiB), and answer `{ inserted, duplicates, skipped }`.

### Who may read

`GET /v1/satellite/packets` and `GET /v1/satellite/heard` are public, like the
network map: amateur-band downlink packets, profile and signal metrics. No
station coordinates are stored or returned. Station names are shown.

`GET /v1/satellite/packets?kind=packet|error|all&before=<id>&limit=<n>` returns
newest first, at most 500 per page, with `next` for the following page.

### Upload paths

- The page uploads `pkt`/`rx_err` records after a history replay and as live
  packets arrive, when the visitor is signed in. Failures are shown and retried
  on the next replay; nothing is queued in the browser.
- `firmware-satellite/tools/satellite_ble_collector.py --upload-url …
--upload-token-file …` posts new records (after its own `(boot, t, type)`
  check) in batches. Without the flag the collector behaves as before. Records
  that fail to upload are retried on the next batch; on restart, the existing
  log is not re-sent (use `--upload-backfill` once to send it).

## Satellite list

Not "everything in orbit": tens of thousands of objects, almost none of which
this receiver can decode. Two layers:

1. **Catalogue**: the satellites in the receiver's profile catalogue
   (`firmware-satellite/catalog/satellites.json`, snapshot in
   `src/core/satellite/catalog.ts`): name, NORAD, profiles with frequency,
   BW/SF/CR, confidence. TLE freshness from the TLEs this browser has fetched
   (fresh < 7 days, stale < 30, unusable after). Next pass above 0° in the
   next 48 h for the location saved on this page, computed in the browser with
   `satellite.js` (SGP4). Without a location or TLE, the cell says so.
2. **Heard**: from `GET /v1/satellite/heard`, per profile: valid packets,
   errors, first/last heard, best RSSI/SNR. Profiles not in the catalogue (old
   history, removed profiles) still appear under their profile ID.

Each NORAD links to its SatNOGS DB page. NORAD IDs from 90000 up are temporary
SatNOGS IDs and are labelled as such.

The catalogue snapshot is regenerated from the firmware repository when the
catalogue changes:

```bash
node config/build/satelliteCatalog.mjs ../firmware-satellite/catalog/satellites.json
```

## Not done

- No automatic payload decoding or satellite identification.
- Station coordinates are not stored server-side, so next pass uses the
  browser's saved location, not each Pi's.
- No retention policy: rows are kept (backend SPEC, Retention).
