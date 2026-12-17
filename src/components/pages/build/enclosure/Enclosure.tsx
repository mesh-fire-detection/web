import { useEffect, useMemo, useState } from 'react'

import { Page } from '@components/layout/Page'
import { SegmentedField } from '@components/shared/forms/ChoiceFields'
import { SelectField, SliderField } from '@components/shared/forms/NumericFields'
import { Container, Row, Section, Stack } from '@components/shared/primitives/Layout'
import { Text } from '@components/shared/typography/Text'
import { Button } from '@components/shared/widgets/Action'
import { Badge } from '@components/shared/widgets/Badge'
import { enclosureContent } from '@core/content/build/enclosure'

import { EnclosureScene } from './EnclosureScene'
import { baseCode, isModeled, resolveParts, VARIANTS, type EnclosureOptions } from './models'

const INITIAL: EnclosureOptions = {
    size: 'base',
    antenna: 'base',
    sensor: 'none',
    inserts: 'none',
}

/** The chosen variant is kept by its code, so a reload opens the same case. */
const STORAGE_KEY = 'enclosure.variant'

const readStored = (): EnclosureOptions => {
    try {
        const code = window.localStorage.getItem(STORAGE_KEY)
        return VARIANTS.find((options) => baseCode(options) === code) ?? INITIAL
    } catch {
        return INITIAL
    }
}

const writeStored = (options: EnclosureOptions): void => {
    try {
        window.localStorage.setItem(STORAGE_KEY, baseCode(options))
    } catch {
        // Private mode and quota errors leave the in-memory choice intact.
    }
}

type Choice = { readonly options: readonly { readonly value: string; readonly label: string }[] }

const optionLabel = (choice: Choice, value: string) =>
    choice.options.find((option) => option.value === value)?.label

/** EAL — Base · Large hole · Open bottom: the code, the size, then each option chosen. */
function variantLabel(options: EnclosureOptions) {
    const { choices, missing } = enclosureContent
    const words = [
        optionLabel(choices.size, options.size),
        options.antenna === 'large' ? optionLabel(choices.antenna, 'large') : undefined,
        options.sensor === 'open' ? optionLabel(choices.sensor, 'open') : undefined,
        options.inserts === 'inserts' ? optionLabel(choices.inserts, 'inserts') : undefined,
    ].filter(Boolean)
    const modeled = isModeled(options) ? '' : ` (${missing})`
    return `${baseCode(options)} — ${words.join(' · ')}${modeled}`
}

const VARIANT_OPTIONS = VARIANTS.map((options) => ({
    value: baseCode(options),
    label: variantLabel(options),
}))

export function EnclosurePage() {
    const copy = enclosureContent
    const [options, setOptions] = useState<EnclosureOptions>(readStored)
    const [turning, setTurning] = useState(true)
    const [spread, setSpread] = useState(1)
    const [assembly, setAssembly] = useState(0)
    const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>('loading')

    useEffect(() => {
        writeStored(options)
    }, [options])

    const parts = useMemo(() => resolveParts(options, import.meta.env.BASE_URL), [options])
    const empty = parts.every((part) => part.url === null)
    const status = empty
        ? copy.missing
        : load === 'failed'
          ? copy.failed
          : load === 'loading'
            ? copy.loading
            : null

    const choose = <K extends keyof EnclosureOptions>(key: K) => {
        return (value: EnclosureOptions[K]) => {
            setOptions((current) => ({ ...current, [key]: value }))
        }
    }

    return (
        <Page title={copy.title} eyebrow={copy.eyebrow} lede={copy.lede}>
            <Stack gap={0} className='enclosure_stage'>
                <EnclosureScene
                    label={copy.title}
                    onLoad={setLoad}
                    assembly={assembly}
                    onAssembled={() => {
                        setSpread(0)
                    }}
                    parts={parts}
                    turning={turning}
                    spread={spread}
                />
                {status ? (
                    <Text
                        className='enclosure_status'
                        role='status'
                        size='sm'
                        tone={load === 'failed' ? 'dead' : 'muted'}
                    >
                        {status}
                    </Text>
                ) : null}
            </Stack>
            <Section space='md'>
                <Container>
                    <Stack gap={6}>
                        <SelectField
                            label={copy.variant}
                            onChange={(code) => {
                                const next = VARIANTS.find((variant) => baseCode(variant) === code)
                                if (next) setOptions(next)
                            }}
                            options={VARIANT_OPTIONS}
                            value={baseCode(options)}
                        />
                        <Row gap={5} align='end'>
                            <SegmentedField
                                label={copy.choices.size.label}
                                onChange={choose('size')}
                                options={copy.choices.size.options}
                                value={options.size}
                            />
                            <SegmentedField
                                label={copy.choices.antenna.label}
                                onChange={choose('antenna')}
                                options={copy.choices.antenna.options}
                                value={options.antenna}
                            />
                            <SegmentedField
                                label={copy.choices.sensor.label}
                                onChange={choose('sensor')}
                                options={copy.choices.sensor.options}
                                value={options.sensor}
                            />
                            <SegmentedField
                                label={copy.choices.inserts.label}
                                onChange={choose('inserts')}
                                options={copy.choices.inserts.options}
                                value={options.inserts}
                            />
                        </Row>

                        <Row gap={5} align='end'>
                            <Button
                                onClick={() => {
                                    setAssembly((count) => count + 1)
                                }}
                            >
                                {copy.motion.assemble}
                            </Button>
                            <Button
                                onClick={() => {
                                    setTurning((current) => !current)
                                }}
                                pressed={turning}
                                variant='secondary'
                            >
                                {turning ? copy.motion.stop : copy.motion.turn}
                            </Button>
                            <Stack gap={0} grow>
                                <SliderField
                                    format={(value) => `${String(Math.round(value * 100))}%`}
                                    label={copy.explode}
                                    max={1}
                                    min={0}
                                    onChange={setSpread}
                                    step={0.01}
                                    value={spread}
                                />
                            </Stack>
                        </Row>

                        <Stack gap={3}>
                            <Text size='sm' weight={600}>
                                {copy.partsTitle}
                            </Text>
                            <Row gap={3}>
                                {parts.map((part) => (
                                    <Badge key={part.id} kind={part.url ? 'live' : 'warn'}>
                                        {part.url
                                            ? `${copy.parts[part.id]} · ${part.name}`
                                            : `${copy.parts[part.id]} · ${part.name} · ${copy.missing}`}
                                    </Badge>
                                ))}
                            </Row>
                            <Text size='xs' tone='faint'>
                                {copy.source}
                            </Text>
                        </Stack>
                    </Stack>
                </Container>
            </Section>
        </Page>
    )
}
