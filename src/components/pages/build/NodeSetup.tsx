import { useState } from 'react'

import { useSession } from '@components/app/SessionProvider'
import { SegmentedField } from '@components/shared/forms/ChoiceFields'
import { Row, Stack } from '@components/shared/primitives/Layout'
import { Heading } from '@components/shared/typography/Heading'
import { Text } from '@components/shared/typography/Text'
import type { Tone } from '@components/shared/typography/Text'
import { Button, TextLink } from '@components/shared/widgets/Action'
import { Icon } from '@components/shared/widgets/Icon'
import { fetchJoiningSettings } from '@core/api/joining'
import { addMyNodes } from '@core/api/people'
import { firmwareContent } from '@core/content/build/firmware'
import { serialSupport } from '@core/nearby/transport/serial'
import type { NodeSetupState, SetupChoice } from '@core/nearby/transport/setup'

const copy = firmwareContent.setup

const KINDS: readonly SetupChoice[] = ['auto', 'base', 'sensor', 'cellular', 'wifi', 'vision']

const STATE_TONE: Readonly<Record<NodeSetupState, Tone>> = {
    idle: 'muted',
    selecting: 'muted',
    loading: 'muted',
    reading: 'muted',
    detecting: 'muted',
    writing: 'muted',
    restarting: 'muted',
    checking: 'muted',
    registering: 'muted',
    done: 'live',
    unavailable: 'warn',
    busy: 'warn',
    timeout: 'warn',
    mismatch: 'warn',
    unregistered: 'warn',
    failed: 'warn',
}

const IDLE: ReadonlySet<NodeSetupState> = new Set([
    'idle',
    'done',
    'unavailable',
    'busy',
    'timeout',
    'mismatch',
    'unregistered',
    'failed',
])

/** An open port rejects with InvalidStateError; the rest are setUpSerialNode's own. */
const FAILURES: Readonly<Record<string, NodeSetupState>> = {
    InvalidStateError: 'busy',
    TimeoutError: 'timeout',
    OperationError: 'mismatch',
    NotAllowedError: 'unavailable',
}

function failure(error: unknown): NodeSetupState {
    return (error instanceof DOMException ? FAILURES[error.name] : undefined) ?? 'failed'
}

/**
 * Sets a node up over USB with the channel the server gives a member, then
 * registers it to them with its kind, picked or told by the node. The key is never kept: it goes from the
 * answer to the node and is dropped with the request.
 */
function useNodeSetup() {
    const [state, setState] = useState<NodeSetupState>('idle')
    const [kind, setKind] = useState<SetupChoice>('auto')
    const [done, setDone] = useState<string | null>(null)

    const run = async () => {
        setDone(null)
        setState('selecting')
        try {
            const { setUpSerialNode } = await import('@core/nearby/transport/setup')
            const result = await setUpSerialNode(
                kind,
                async () => {
                    setState('loading')
                    const settings = await fetchJoiningSettings()
                    if (!settings.ok) {
                        throw new DOMException('No channel settings', 'NotAllowedError')
                    }
                    return settings.data
                },
                setState
            )
            if (result === null) {
                setState('idle')
                return
            }
            const { kind: type, ...node } = result
            setDone(`${copy.kinds[type]}: ${node.name}`)
            setState('registering')
            const registered = await addMyNodes([{ ...node, type }])
            setState(registered.ok ? 'done' : 'unregistered')
        } catch (error) {
            setState(failure(error))
        }
    }

    return { state, kind, setKind, done, busy: !IDLE.has(state), run }
}

export function NodeSetup() {
    const { session } = useSession()
    const { state, kind, setKind, done, busy, run } = useNodeSetup()
    const signedIn = session.status === 'signed_in'
    const usable = serialSupport() === 'available'
    return (
        <Stack gap={4}>
            <Stack gap={2}>
                <Heading level={2} size='md'>
                    {copy.title}
                </Heading>
                <Text size='sm' tone='muted' measure={82}>
                    {copy.lede}
                </Text>
            </Stack>
            <Stack gap={2}>
                <SegmentedField
                    label={copy.kindLabel}
                    value={kind}
                    options={KINDS.map((value) => ({ value, label: copy.kinds[value] }))}
                    onChange={setKind}
                />
                <Text size='xs' tone='faint'>
                    {copy.kindNote}
                </Text>
            </Stack>
            <Stack gap={2}>
                <Row gap={3}>
                    <Button
                        variant='usb'
                        iconBefore={<Icon name='usb' />}
                        disabled={!signedIn || !usable || busy}
                        onClick={() => {
                            void run()
                        }}
                    >
                        {copy.action}
                    </Button>
                </Row>
                {signedIn || session.status === 'loading' ? null : (
                    <Text size='xs' tone='faint'>
                        {copy.signIn}{' '}
                        <TextLink size='xs' to='/sign-in?next=/firmware'>
                            {copy.signInLink}
                        </TextLink>
                    </Text>
                )}
                <div className='firmware_status'>
                    <div className='firmware_status_space' aria-hidden='true'>
                        {Object.entries(copy.states).map(([key, message]) => (
                            <Text key={key} size='xs'>
                                {message}
                            </Text>
                        ))}
                    </div>
                    <div role='status'>
                        <Text size='xs' tone={STATE_TONE[state]}>
                            {copy.states[state]}
                            {state === 'done' && done !== null ? ` ${done}` : ''}
                        </Text>
                    </div>
                </div>
            </Stack>
        </Stack>
    )
}
