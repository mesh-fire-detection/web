/**
 * Which STL file is each part of the enclosure, for each choice of the four
 * switches. Files are named as in the hardware repository's PARTS.md, by the
 * part's code and version, <CODE>_001.stl, and served from
 * public/models/enclosure/. A name missing from AVAILABLE is shown as not
 * modeled yet: copy its STL into that folder and add its name below.
 */

export type EnclosureOptions = {
    readonly size: 'base' | 'large'
    readonly antenna: 'base' | 'large'
    readonly sensor: 'open' | 'none'
    readonly inserts: 'inserts' | 'none'
}

export type PartId = 'bracket' | 'base' | 'gasket' | 'lid' | 'solar' | 'antennaGasket'

/**
 * Where a part goes: on top of the part before it (turned over first when it
 * is printed upside down), set into a recess in its top so the two are flush,
 * or against the base's end wall over the antenna hole.
 */
type Mount = 'stack' | 'stack_flipped' | 'stack_inset' | 'antenna_hole'

type Part = {
    readonly id: PartId
    readonly mount: Mount
    /** The part's file name, without .stl, for these options. */
    readonly name: (options: EnclosureOptions) => string
}

/** The large size adds L to a code. */
const large = (options: EnclosureOptions) => (options.size === 'large' ? 'L' : '')

/** A base's code: E, then L for large, AL for the large antenna hole, S for the sensor, I for inserts. */
export const baseCode = (options: EnclosureOptions) =>
    [
        'E',
        large(options),
        options.antenna === 'large' ? 'AL' : '',
        options.sensor === 'open' ? 'S' : '',
        options.inserts === 'inserts' ? 'I' : '',
    ].join('')

/** Every base variant, in the order of PARTS.md: E, EL, EAL, ELAL, ES … ELALSI. */
export const VARIANTS: readonly EnclosureOptions[] = (['none', 'inserts'] as const).flatMap(
    (inserts) =>
        (['none', 'open'] as const).flatMap((sensor) =>
            (['base', 'large'] as const).flatMap((antenna) =>
                (['base', 'large'] as const).map((size) => ({
                    size,
                    antenna,
                    sensor,
                    inserts,
                }))
            )
        )
)

/** The first version of a part: its code from PARTS.md and _001. */
const file = (code: string) => `${code}_001`

/** Bottom to top: each stacked part sits on the one before it. */
const PARTS: readonly Part[] = [
    {
        id: 'bracket',
        mount: 'stack',
        name: (options) => file(`BA${large(options)}`),
    },
    { id: 'base', mount: 'stack', name: (options) => file(baseCode(options)) },
    {
        id: 'gasket',
        mount: 'stack',
        name: (options) => file(`G${large(options)}`),
    },
    {
        id: 'lid',
        mount: 'stack_flipped',
        name: (options) => file(`L${large(options)}`),
    },
    {
        id: 'solar',
        // The panel sits in the 2.6 mm recess on the lid's top.
        mount: 'stack_inset',
        name: (options) => file(`SP${large(options)}`),
    },
    { id: 'antennaGasket', mount: 'antenna_hole', name: () => file('GA') },
]

/**
 * The antenna hole in a base: which end wall (+Y or −Y), its centre's height
 * in mm, and how far its centre is off the wall's middle along X, when it is.
 */
type AntennaHole = { readonly wall: 1 | -1; readonly height: number; readonly x?: number }

/**
 * The names with an STL in public/models/enclosure, and for bases where their
 * antenna hole is. Only the small case is drawn so far.
 */
const AVAILABLE: ReadonlyMap<string, AntennaHole | null> = new Map<string, AntennaHole | null>([
    ['E_001', { wall: 1, height: 21 }],
    // The large N-type hole is lower and 1.7 mm off the middle.
    ['EAL_001', { wall: 1, height: 15.25, x: 1.7 }],
    // The sensor case has its hole in the other end wall.
    ['ES_001', { wall: -1, height: 21 }],
    ['BA_001', null],
    ['BAL_001', null],
    ['G_001', null],
    ['L_001', null],
    ['SP_001', null],
    ['GA_001', null],
])

/** Whether this base variant has a model. */
export const isModeled = (options: EnclosureOptions) => AVAILABLE.has(file(baseCode(options)))

export type ResolvedPart = {
    readonly id: PartId
    readonly mount: Mount
    readonly name: string
    /** Null when this variant has no model yet. */
    readonly url: string | null
    readonly hole?: AntennaHole
}

/** Each part with its file name and the URL of its model for these options. */
export function resolveParts(options: EnclosureOptions, base: string): readonly ResolvedPart[] {
    return PARTS.map(({ id, mount, name: nameFor }) => {
        const name = nameFor(options)
        if (!AVAILABLE.has(name)) return { id, mount, name, url: null }
        const url = `${base}models/enclosure/${name}.stl`
        const hole = AVAILABLE.get(name)
        return hole ? { id, mount, name, url, hole } : { id, mount, name, url }
    })
}
