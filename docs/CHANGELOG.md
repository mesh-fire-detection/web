# Changelog

Notable changes to the web application are recorded here by version. How
releases are cut is in [RELEASING.md](RELEASING.md).

## Unreleased

### Added

- **Signal on each link of a node's path** (#46): under the Network tab, a word,
  the numbers and when it was measured, for the radio link to the gateway and a
  Notecard gateway's cellular or Wi-Fi link. A link nothing measured says so.
  The gateway's signal needs backend 0.12.

## 0.15.0 — 2026-12-17

### Added

- **More of the case at `/assemble`**: the base with the large antenna hole
  (EAL), the sensor base (ES) and the brackets (BA, BAL). The antenna gasket
  finds each base's hole.
- **`/parts` follows PARTS.md**: all 28 parts at their current paths, marked
  modeled when their file has a model.

## 0.14.0 — 2026-12-17

### Added

- **Node enclosure in 3D at `/assemble`**: the case's STL models from the
  hardware repository come together along one axis. Pick a variant by its
  code from PARTS.md, or by size, antenna hole, particle sensor and inserts.
- **Parts list at `/parts`**: every printed part by its code, as in the
  hardware repository's PARTS.md. Both pages stay out of the nav.
- **Satellite page**: stored packet history and a list of satellites.

### Changed

- Every pull request needs a passing `ci` check, and a deploy ships only a
  commit that passed it.

## 0.13.0 — 2026-12-04

Needs backend 0.8.1 with a firmware build published: the Firmware page no
longer bundles a UF2 and installs the one the backend serves.

### Added

- **Set up a node from the Firmware page**: after a USB update, a signed-in
  member can write the private channel and radio settings to the node and
  register it, from `/v1/me/joining`. The page installs the build the backend
  publishes at `/v1/firmware`, checked against its SHA-256.

### Changed

- **Pages load on first visit**: the first screen downloads 384 kB of
  JavaScript instead of 820 kB.
- **The map accepts every node type** the backend sends, satellite, orbital
  and test included.

### Security

- Updated `cross-spawn` and `brace-expansion` for published advisories.

## 0.12.0 — 2026-12-04

Shows the battery trend with backend 0.8.0; works with older backends, which
send none.

### Changed

- **The node list shows each node's firmware**: the version, marked when it
  is one of our published builds, with the build under it. The column sorts,
  with nodes that never reported their firmware last.
- **Power shows which way the charge moves and how fast**, `↑ 61% · +8%/h` or
  `↓ 61% · −2%/h`, in place of **Charging**. Under 1 % an hour it is left out,
  and plugged in has none: a charger holds the voltage still.
- **A battery level a browser sent says so**, `75% · 29 min ago · via
browser`, so an offline node with a newer level than its last heard time no
  longer looks contradictory.

## 0.11.0 — 2026-12-04

Needs backend 0.7.0, which accepts the new types.

### Added

- **Satellite, Orbital and Test nodes.** Satellite reaches the internet over a
  commercial satellite network and counts as a gateway; Orbital relays between
  ground nodes through low-orbit satellites and counts as a base; Test is for
  the company's own trials. They are in the node list, its type filter and the
  node editor, and Connect knows them by name: `MFD Satellite xxxx` / `MFDA`,
  `MFD Orbital xxxx` / `MFDO`, each with its own icon.

## 0.10.0 — 2026-12-04

Needs nothing new from the backend.

### Changed

- **The node list shows each node's type** (Base, Cellular, Sensor, Vision,
  Wi-Fi), as its people chose it, in place of the roles worked out from what
  it sent. The filter and sorting go by type too, and the address says
  `?type=cellular`; links that say `?role=` now show the whole list.

## 0.9.0 — 2026-12-04

Needs backend 0.6.0, which accepts the `wifi` node type.

### Added

- **Wi-Fi nodes**: a gateway that forwards the mesh over its own Wi-Fi is a
  type of its own, named `MFD WiFi xxxx` / `MFDW`. It shows as Wi-Fi in the
  node list, filters and Connect, with a Wi-Fi icon, and counts as a gateway.

## 0.8.0 — 2026-12-04

Needs nothing new from the backend.

### Changed

- **A node's page** is split into tabs: Overview, Sensors, Power, Network and
  Details. The open tab is in the address (`?tab=power`), so it can be shared.
  **Open in Connect** is a primary button at the top. Readings and history
  cover the last 30 days everywhere.
- **Readings**: on a wide screen the tiles and their history sit side by side,
  with the chart in view while the tiles scroll. On a phone the tiles are
  compact, two to a row, and a tile's history opens right under its row. Each
  sensor group says once when it last measured; the mini graphs in the tiles
  are gone.
- **Account** is split into tabs: Profile, Sign-in, Nodes, Updates and Danger
  zone. Updates is one checkbox. Your nodes link to their pages.
- **Tabs** that do not fit on a row go into a **More** menu at its end, as on
  GitHub; the open tab always stays on the row.
- **Sign in** and **Join** are left-aligned at one form's width, with
  full-width buttons.
- Pages that open straight into a form, tool or tabs (sign-in, join, account,
  `/nodes`, a node's page) have half the space above their content.
- On `/build`, the Qty and Price columns no longer move when the node type
  changes.
- The footer shows the contact address.

### Fixed

- Coming back from Google with the browser's Back button no longer leaves the
  sign-in button spinning.

## 0.7.0 — 2026-11-25

Needs nothing new from the backend.

### Changed

- **Account** is laid out as settings: titled groups of rows, each with what
  the setting is on the left and its value or action on the right, stacking
  on phones. Your nodes show as a table.
- Search and filter bars stay on one line: the help text under the search
  fields on `/nodes` and the node table is gone. `/nodes` uses the standard
  page width.
- The footer's **signup** is its own full-width row, with the button beside
  the email field.
- `/design` shows the whole UI kit, section by section.

### Added

- `npm run dev:live` runs the site locally against the live API, through a
  dev-server proxy. Sign-ins send real email and writes are real.

## 0.6.0 — 2026-11-19

Needs backend 0.5.0 for the Expected line and server-clock ages; works
without them. Released after it.

### Added

- `/nodes`, a node's page and its connection path **stay current** without a
  reload: they ask again every minute while in view, on returning to the tab,
  and when this browser has sent new readings. Ages keep counting, and
  **Updated 1 min ago** says how fresh each page is.
- While a node of yours is connected on **Connect a Node**, its readings go to
  the server every minute, from any page, not only when you open its page or
  Account.
- Ages of server data count from the **server's clock**, so a computer whose
  clock is wrong no longer shows wrong ages. Needs the backend release that
  exposes its `Date` header; without it, ages use this computer's clock as
  before.
- **Expected** on a node's page: how often the node reports, whether that is
  its setting or what it has been doing, when it turns late, and its cellular
  delay. Needs the backend release that gives each node its own interval.
- A page whose **sign-in expires** while open now signs out and sends you to
  sign in, then back, instead of quietly showing data that stopped updating.

### Fixed

- An offline node's status reads **last via** its path, not **via**, since it
  is no longer being heard that way.
- An offline node no longer reads **Plugged in**, **Charging** or **Battery
  low** from its last report. Power shows the level it last reported and how
  long ago, such as `100% · 3 h ago`, on `/nodes` and on its page.

## 0.5.0 — 2026-11-18

Needs backend 0.4.0 for status, how a node was heard, and power. Released
after it.

### Changed

- **Readings** on a node's page and on Connect a Node are one panel: sensor
  groups first, then Power, each tile with a sparkline of its history, and the
  history chart under them. Only what a node has reported gets a tile.
- Node status is **Online**, **Late** or **Offline**, by when the node was last
  heard by any path, including a browser. Beside it, how: `via browser` (for
  its people and admins), `via` a named gateway, or a gateway's own Wi-Fi or
  Cellular.
- The **Battery** column on `/nodes` is **Power**: plugged in and a battery
  level together, such as `Plugged in · 95%`, `Battery low · 12%` or `Plugged in
· No battery`. The Battery tile on a node's page agrees with it.

### Added

- A node connected on **Connect a Node** stays connected while you use the
  rest of the site. The header shows it on every other page and links back,
  and `/nodes` and the node's page mark it **Connected here**. Connect now
  opens in the same tab.
- **Open node page** on a registered node's details on Connect a Node, for
  members.
- **Power source** in a node's edit form: Battery, Solar and battery, or Always
  plugged in, for boards that cannot tell USB is connected.
- Readable names for the particle counts, sorted by size.

### Fixed

- A voltage just under zero no longer shows as `-0 V`.

## 0.4.0 — 2026-11-17

Needs backend 0.3.1 for Connection path routes timed per way in. Released
after it.

### Added

- **Battery history** on a node's page and on Connect a Node: the Battery and
  Voltage tiles open their history like a sensor tile, with a chart, the
  average change per day, and for a falling battery the days left at that
  rate. A voltage shows the charge it stands for, such as 3.88 V (≈ 69 %), and
  its drain is given in battery percent too. Readings on external power are
  left out of the drain.
- `LineChart` in the UI kit: one series over time, with a readout that follows
  the pointer, and a break in the line where data is missing.
- Battery and Voltage entries in the sensor guide.

### Fixed

- **Connection path**: each route's "Last used" and its radio step now show when
  this node's readings last went that way, not when the gateway was last used
  by anyone. The duplicate time on the gateway's internet step is gone (needs
  backend 0.3.1 for routes timed per way in).

### Changed

- **Connection path** and **Nearby nodes** cover the last 30 days.

## 0.3.0 — 2026-11-09

Needs backend 0.3.0 for roles, connections and the Connection path. Released
after it.

### Added

- Node roles on `/nodes`: the Type column and filter become Role, and a node
  can have several, such as Gateway and Sensor (#27). Old `?type=` links
  still work.
- On a node's page: its roles, and **Connects via**, with each connection's
  network and when it was last used (#27).
- **Connection path** on a node's page: each route its readings took to Mesh
  Fire Detection in the last 7 days, in its own card, newest first and three
  at a time (#30).
- **Nearby nodes** on a node's page, laid out as on Connect a Node, each
  linking to its page (#30).
- `RouteTrail` in the UI kit, with an example on `/design`, and a Wi-Fi
  icon (#30).

### Changed

- Every section of a node's page sits in its own tile, as on Connect a Node
  (#30).
- The header shows Map, Connect and About, with Nodes after Map for members.
  Build is left to the Build a Node button, and Connect is marked as opening
  in a new tab (#31).

## 0.2.1 — 2026-11-08

### Changed

- The header shows Map, Build and About; Coverage and Open Problems are
  linked from the footer instead (#12).
- Signed-in people see Nodes in the header (#13).

## 0.2.0 — 2026-11-08

The first tagged release. 0.1.2 was never released, and until now every merge
to `main` deployed, so most of this was already live.

### Added

- Satellite receiver page with connection, receiver controls, packet history,
  tracking, and range results.
- UI kit gallery at `/design` with interactive component examples.
- `/nodes`, the list of registered nodes for signed-in people, with filters
  kept in the URL, and `/nodes/:id`, where the people on a node see its
  details and edit it. Sign-in says why when a members-only page sent you.
- Nodes on your account are backed up: `/account` and `/nodes/:id` copy readings,
  connections, faults and settings saved by `/connect` to the server.
- `/account` shows when you joined, lets you add or remove Google, lists where
  you are signed in with a way to end any session or all of them, and lets you
  delete your account after saying what happens to your nodes.

### Changed

- The site deploys when a GitHub Release is published, not on every merge to
  `main` (#21), and the footer shows which release it is.
- Satellite controls use shared UI kit components, and the contribution rules
  require shared UI contracts for interface work.
- Coverage calculations are hidden while a numeric input is empty.
- `/connect` calls what it connects nodes, as the rest of the site does, and
  labels Meshtastic's `!a1b2c3d4` the mesh ID. Saved nodes carry over.
- Adding nodes to your account registers them, and `/account` lists them with
  the ID the server gave them. `/connect` keeps each node's hardware ID and
  sends it with the type its name implies.
- About and Privacy say node positions are shown to within about a kilometre.

### Fixed

- Keyboard focus remains visible on fields with validation errors.
- Scrollable tables in blog articles have an accessible label.

## 0.1.1

### Added

- Metric and imperial unit preferences for distances and lengths.
- A dual-vendor parts catalogue for bill-of-materials cost estimates.
- Real page shells for known routes, plus sitemap and robots generation.

### Changed

- Internal navigation uses native links, with header navigation derived from the
  shared route configuration.
- Updated Base node cost and parts documentation.

### Fixed

- Improved keyboard focus handling in the navigation drawer.
- Corrected the bill-of-materials table footer and interactive pointer cursors.
- Ignored transient MapLibre source errors.
