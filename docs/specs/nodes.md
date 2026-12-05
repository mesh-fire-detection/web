# Nodes

Status: implemented at `/nodes` and `/nodes/:id`. Tracks web#5; the decisions
behind it are backend#11, backend#15 and backend `docs/plans/nodes.md`.

## Staying current

`/nodes`, a node's page and its path keep themselves current without a reload:

- They ask the server again every minute while the tab is in view, at once on
  coming back to the tab or back online, and as soon as this browser has copied
  new readings there. A hidden tab asks nothing.
- A refresh that fails keeps what is shown; only a first load shows the error.
  Data that has not changed keeps its place, so nothing below it reloads.
- Ages keep counting, and **Updated 1 min ago** says how fresh the page is.
- A node's page holds its refreshes while its edit form is open.
- If the session ends while a page is open, the next refresh is refused. The
  site checks the session once, then signs out and sends the person to sign in
  with **You were signed out**, and back to the same page afterwards. A refusal
  the session check does not confirm changes nothing.
- Ages of server data count from the server's clock, read from each response's
  `Date` header, so a computer whose clock is wrong still shows a node heard
  just now as **just now**. What `/connect` heard itself counts from this
  browser's clock, which stamped it.
- **Expected** on a node's page says when the server expects to hear it and
  when it turns late: `Every 30 min, as set on the node · late after 1 h 15 min
· cellular delay 2 min`. The interval is the one set on the node, how often
  it has been reporting when that disagrees, or assumed; the backend works it
  out (backend `docs/SPEC.md`, Node status).
- **Present tense only while heard.** Plugged in, charging, a low battery and
  `via` describe a node now, so an offline node gets none of them: Power shows
  the level it last reported and when, and its path reads `last via Ridge
gateway`. Late nodes keep them; they are still being heard, just slowly.

## Who sees it

Signed-in people only. Signed out, both routes send the person to sign in,
which says **That page is for members. Sign in to see it.**, and bring them
back afterwards with their filters intact. The anonymous view of the network
is the map, which stays open.

Every signed-in person sees every registered node. Disabled nodes appear only
for the people on them and admins, because the API leaves them out for anyone
else. A person sees **Yours** on their own. Only the people on a node and
admins see who else is on it, in **Owners** on the node page, by display name;
nobody else sees names or counts, and no email or account ID appears.

## Positions

The pages show the position the API gives and take none from anywhere else.
That is the centre of a cell about 1 km across, marked **about**, unless the
node is yours or its people chose to show it exactly. The node page says so
under the facts.

## The list, `/nodes`

- Columns: node (name, ID and position), type (the one its people chose), status,
  firmware (version, with the build under it), power, last heard.
  Every column sorts; status puts offline first, and last heard pressed twice
  puts the quietest first, never-heard nodes before all others.
- Power says **Plugged in**, the charge trend and **Battery low** only while a
  node is heard: they are about now. The trend shows which way the charge moves
  and how fast, `↑ 61% · +8%/h` or `↓ 61% · −2%/h`, from the backend's
  `trendPctPerHour`; under 1 % an hour it is left out, and plugged in has none,
  since a charger holds the voltage still. A backend older than 0.8 sends no
  trend, and a rising voltage then still says **Charging**. A level a browser
  sent ends in **via browser**: a browser reading does not make a node heard, so
  an offline node can show a newer level than its last heard time. An offline node shows the battery level it last
  reported and how long ago, such as `100% · 3 h ago`, and its page's Battery
  tile drops "external power" the same way.
- Filters: **Show** (all or yours), **Type**, **Status**, and a search over ID
  and name. Filters and sort live in the URL (`mine=1`, `type`, `status`, `q`,
  `sort`, `dir=desc`), so a view survives a reload and can be shared. Changes
  replace the history entry rather than adding one.
- **View these nodes on the map** links to `/map?nodes=<id>,<id>` with the rows
  the filters left, skipping any without a position. `/map` does not read this
  parameter yet, so for now the link opens the whole map.
- Empty states: nothing registered, none of yours (both point at `/connect`),
  and no matches (offers **Clear filters**).
- **Connected here** marks a node this tab holds a radio connection to now.

## One node, `/nodes/:id`

- **Use**: **Live in the field** (heard, not offline), **Quiet** (heard before,
  now offline) or **Not in use** (never heard, or disabled), with **Yours** and
  **Disabled** marks, and **Connected here** while this tab holds a radio
  connection to it. Otherwise it says so if this browser has connected the
  node before.
- **View on map** links to `/map?nodes=<id>` when the node has a position.
  **Open in Connect**, for the people on the node, opens `/connect` as it is.
- Identity, none of it typed in: mesh ID, type, hardware, firmware, build, last
  heard and network status.
- `/connect`'s own components filled from the server (`serverNode.ts`): battery
  and charging, sensor grid, statistics for the selected metric, the sensor
  guide, other telemetry and, for the node's people, sensor status and the
  firmware update guide. They read the last 7 days, or a shorter range if that
  would be cut off. Signal and nearest nodes stay on `/connect`: the API has no
  per-node neighbours yet. Live connections never appear here.
- **Deployment record**: recorded position, elevation, antenna height and
  deployment date. These are typed in to keep track of a node while deploying
  it, and the page says they are not a GPS reading. What the node reports of
  itself is shown apart, in **Details**.
- **More details**, closed until asked for, as on `/connect`: other telemetry
  from the server, then the short name, last connection, settings and activity
  this browser saved, if it has connected the node. Connections, restarts, faults,
  the short name and settings come from the server for the node's people; the
  packet-by-packet activity log only ever exists in the browser.
- **Owners**, for the people on the node and admins: display names and when each
  added the node. Anyone who connects a node can add it to their account, so an
  owner here means someone who has reached the node, not someone verified.
- **Details**, for the people on the node and admins: exact recorded position
  and elevation, whether members see it exactly, hardware ID, note, the node's
  last report of itself, and when it was registered.
- **Edit node**, for the same people: name and type, the deployment record, the
  exact-position opt-in, and a note. Fields the server would refuse are named
  before anything is sent. Firmware cannot be edited: it is recorded from what a
  connected node reports. The mesh ID and enabling are admin-only and not on
  this page yet.
- An unknown node and one the person may not see look the same: **Node not
  found**.

## Not yet

- A deployment tool for entering the deployment record in the field.
- Showing whether a node is attached to this computer right now.
- Hiding a node (backend#12, later).
- Admin controls for the mesh ID and enabling.
- Units: the edit form takes metres whatever the unit setting.

## Backing up what a browser saved

While this tab is connected to a node and you are signed in, what `/connect`
saved in this browser is copied to the server once a minute, on whatever page
you are on, and pages showing nodes ask the server again as soon as something
new arrives. Opening `/account` or your own node's page copies it too. Only
nodes on your account are sent: adding a node to an account is the deliberate
act. The browser keeps its copy.

- **Sent:** saved readings, connections, restarts, malformed packets, the short
  name and settings from the newest connection. Most nodes without a set clock
  have only the time this browser received a reading, and those are sent too; the
  server skips a reading it already has (`backend/docs/SPEC.md`).
- **Not sent:** the activity log's per-packet lines; connection names and ports;
  unit choice; anything from `/satellite`.
- **Limits:** one visit makes at most 20 requests of up to 2,000 readings each, and
  a longer history finishes on later visits. A cursor per node and metric in
  `localStorage` (`mfd:node-backup:v1`) says how far it got. If the cursor is lost,
  the next visit sends everything again and the server skips the repeats.
- **Never live:** uploads raise no alerts and do not mark a node as heard. Anyone on
  a node can upload for it, so each row records who sent it.
