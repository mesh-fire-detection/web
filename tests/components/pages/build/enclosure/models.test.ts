import { describe, expect, it } from 'vitest'

import {
    baseCode,
    isModeled,
    resolveParts,
    VARIANTS,
    type EnclosureOptions,
} from '@components/pages/build/enclosure/models'

const BASE: EnclosureOptions = {
    size: 'base',
    antenna: 'base',
    sensor: 'none',
    inserts: 'none',
}

const names = (options: EnclosureOptions) =>
    Object.fromEntries(resolveParts(options, '/').map((part) => [part.id, part.name]))

const urls = (options: EnclosureOptions) =>
    Object.fromEntries(resolveParts(options, '/').map((part) => [part.id, part.url]))

describe('resolveParts', () => {
    it('names each part by its code in PARTS.md', () => {
        expect(names(BASE)).toEqual({
            bracket: 'BA_001',
            base: 'E_001',
            gasket: 'G_001',
            lid: 'L_001',
            solar: 'SP_001',
            antennaGasket: 'GA_001',
        })
        expect(
            names({
                size: 'large',
                antenna: 'large',
                sensor: 'open',
                inserts: 'inserts',
            })
        ).toEqual({
            bracket: 'BAL_001',
            base: 'ELALSI_001',
            gasket: 'GL_001',
            lid: 'LL_001',
            solar: 'SPL_001',
            antennaGasket: 'GA_001',
        })
    })

    it.each([
        [{ antenna: 'large' }, 'EAL_001'],
        [{ sensor: 'open' }, 'ES_001'],
        [{ inserts: 'inserts' }, 'EI_001'],
        [{ size: 'large', sensor: 'open' }, 'ELS_001'],
        [{ antenna: 'large', sensor: 'open', inserts: 'inserts' }, 'EALSI_001'],
    ] as const)('names the base for %o %s', (change, name) => {
        expect(names({ ...BASE, ...change })['base']).toBe(name)
    })

    it('loads the base case by name, and marks the rest not modeled yet', () => {
        expect(urls(BASE)).toEqual({
            bracket: '/models/enclosure/BA_001.stl',
            base: '/models/enclosure/E_001.stl',
            gasket: '/models/enclosure/G_001.stl',
            lid: '/models/enclosure/L_001.stl',
            solar: '/models/enclosure/SP_001.stl',
            antennaGasket: '/models/enclosure/GA_001.stl',
        })
        expect(urls({ ...BASE, size: 'large' })).toMatchObject({
            base: null,
            lid: null,
        })
    })

    it.each([
        [{}, { wall: 1, height: 21 }],
        [{ antenna: 'large' }, { wall: 1, height: 15.25, x: 1.7 }],
        [{ sensor: 'open' }, { wall: -1, height: 21 }],
    ] as const)('gives the base %o its antenna hole', (change, hole) => {
        const base = resolveParts({ ...BASE, ...change }, '/').find((part) => part.id === 'base')
        expect(base?.hole).toEqual(hole)
    })
})

describe('VARIANTS', () => {
    it('lists every base code in the order of PARTS.md', () => {
        expect(VARIANTS.map((variant) => baseCode(variant))).toEqual([
            'E',
            'EL',
            'EAL',
            'ELAL',
            'ES',
            'ELS',
            'EALS',
            'ELALS',
            'EI',
            'ELI',
            'EALI',
            'ELALI',
            'ESI',
            'ELSI',
            'EALSI',
            'ELALSI',
        ])
        expect(
            VARIANTS.filter((variant) => isModeled(variant)).map((variant) => baseCode(variant))
        ).toEqual(['E', 'EAL', 'ES'])
    })
})
