import { useEffect, useRef } from 'react'
import {
    AmbientLight,
    Box3,
    Color,
    DirectionalLight,
    Group,
    Mesh,
    MeshStandardMaterial,
    PerspectiveCamera,
    Scene,
    Vector3,
    WebGLRenderer,
} from 'three'
import type { BufferGeometry } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'

import { Canvas } from '@components/shared/primitives/Layout'

import type { PartId, ResolvedPart } from './models'

/** Each part's colour, from the colour tokens. */
const PART_COLOR: Readonly<Record<PartId, string>> = {
    bracket: '--part_base',
    base: '--part_base',
    gasket: '--part_gasket',
    lid: '--part_lid',
    solar: '--part_solar',
    antennaGasket: '--part_gasket',
}

/** Millimetres between neighbouring parts when fully spread. */
const SPREAD_GAP = 28
/** Seconds for one turn of the model, and for the parts to come together. */
const TURN_SECONDS = 24
const ASSEMBLE_SECONDS = 3.5

/** Fast at first, settling gently into place. */
const easeOut = (t: number) => 1 - (1 - t) ** 3

const loader = new STLLoader()
const cache = new Map<string, Promise<BufferGeometry>>()

/** A model's geometry, read once per URL and shared after that. */
function loadGeometry(url: string): Promise<BufferGeometry> {
    let pending = cache.get(url)
    if (!pending) {
        pending = loader.loadAsync(url)
        cache.set(url, pending)
    }
    return pending
}

/**
 * A copy of the geometry, turned into place and centred on the vertical axis.
 * Stacked parts rest their lowest point at zero; the antenna gasket stands on
 * edge, facing the end wall, centred on its own middle.
 */
function placeGeometry(source: BufferGeometry, mount: ResolvedPart['mount']): BufferGeometry {
    const geometry = source.clone()
    if (mount === 'stack_flipped') geometry.rotateY(Math.PI)
    else if (mount === 'antenna_hole') geometry.rotateX(Math.PI / 2)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox ?? new Box3()
    const center = box.getCenter(new Vector3())
    geometry.translate(-center.x, -center.y, mount === 'antenna_hole' ? -center.z : -box.min.z)
    geometry.computeBoundingBox()
    geometry.computeVertexNormals()
    return geometry
}

/** A part's resting place, and which way and how far it travels when spread. */
type Placed = { mesh: Mesh; axis: 'y' | 'z'; rest: number; travel: number }

function token(name: string): Color {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return new Color(value || '#888')
}

type Stage = {
    renderer: WebGLRenderer
    scene: Scene
    camera: PerspectiveCamera
    controls: OrbitControls
    /** Turns about the vertical axis. */
    turntable: Group
    /** STL space: Z up, millimetres. */
    model: Group
}

function createStage(host: HTMLDivElement): Stage {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    host.append(renderer.domElement)

    const scene = new Scene()
    scene.add(new AmbientLight(0xff_ff_ff, 1.1))
    const key = new DirectionalLight(0xff_ff_ff, 2.2)
    key.position.set(120, 220, 160)
    scene.add(key)
    const rim = new DirectionalLight(0xff_ff_ff, 0.8)
    rim.position.set(-160, 80, -120)
    scene.add(rim)

    const camera = new PerspectiveCamera(35, 1, 1, 5000)
    camera.position.set(220, 180, 260)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    // The wheel scrolls the page; zoom would trap it over the stage.
    controls.enableZoom = false

    const turntable = new Group()
    const model = new Group()
    model.rotation.x = -Math.PI / 2
    turntable.add(model)
    scene.add(turntable)

    return { renderer, scene, camera, controls, turntable, model }
}

export function EnclosureScene({
    parts,
    turning,
    spread,
    assembly,
    label,
    onLoad,
    onAssembled,
}: {
    parts: readonly ResolvedPart[]
    /** Whether the model turns on its own. */
    turning: boolean
    /** 0 when assembled, 1 when fully spread; set by hand with the slider. */
    spread: number
    /** Changing it puts the parts back apart and assembles them again. */
    assembly: number
    label: string
    onLoad: (state: 'loading' | 'ready' | 'failed') => void
    /** The parts have come together. */
    onAssembled: () => void
}) {
    const hostRef = useRef<HTMLDivElement>(null)
    const stageRef = useRef<Stage | null>(null)
    const meshesRef = useRef<Placed[]>([])
    // `progress` runs 0 → 1 while the parts come together; null when at rest.
    const motionRef = useRef<{
        turning: boolean
        spread: number
        progress: number | null
    }>({
        turning,
        spread: 1,
        progress: null,
    })
    const onAssembledRef = useRef(onAssembled)
    onAssembledRef.current = onAssembled
    const onLoadRef = useRef(onLoad)
    onLoadRef.current = onLoad

    // The renderer, camera and frame loop live as long as the page.
    useEffect(() => {
        const host = hostRef.current
        if (!host) return
        const stage = createStage(host)
        stageRef.current = stage

        const resize = () => {
            const { clientWidth, clientHeight } = host
            stage.renderer.setSize(clientWidth, clientHeight)
            stage.camera.aspect = clientWidth / Math.max(clientHeight, 1)
            stage.camera.updateProjectionMatrix()
        }
        resize()
        const observer = new ResizeObserver(resize)
        observer.observe(host)

        let last = performance.now()
        let frame = requestAnimationFrame(function tick(now) {
            const seconds = Math.min((now - last) / 1000, 0.1)
            last = now
            const state = motionRef.current
            if (state.turning) {
                stage.turntable.rotation.y += (seconds / TURN_SECONDS) * Math.PI * 2
            }
            if (state.progress !== null && meshesRef.current.length > 0) {
                state.progress = Math.min(state.progress + seconds / ASSEMBLE_SECONDS, 1)
                state.spread = 1 - easeOut(state.progress)
                if (state.progress === 1) {
                    state.progress = null
                    onAssembledRef.current()
                }
            }
            for (const { mesh, axis, rest, travel } of meshesRef.current) {
                mesh.position[axis] = rest + travel * state.spread
            }
            stage.controls.update()
            stage.renderer.render(stage.scene, stage.camera)
            frame = requestAnimationFrame(tick)
        })

        return () => {
            cancelAnimationFrame(frame)
            observer.disconnect()
            stage.controls.dispose()
            stage.renderer.dispose()
            stage.renderer.domElement.remove()
            stageRef.current = null
        }
    }, [])

    useEffect(() => {
        motionRef.current.turning = turning
    }, [turning])

    // The slider moves the parts by hand, and stops an assembly under way.
    useEffect(() => {
        motionRef.current.progress = null
        motionRef.current.spread = spread
    }, [spread])

    // Assemble again: the parts go back apart and come together.
    useEffect(() => {
        motionRef.current.spread = 1
        motionRef.current.progress = 0
    }, [assembly])

    // Swap in the models for the chosen variant, which then assemble. Keyed on
    // the file list, so a new array naming the same files changes nothing.
    const files = parts.map((part) => part.url ?? '-').join('|')
    const partsRef = useRef(parts)
    partsRef.current = parts
    useEffect(() => {
        const stage = stageRef.current
        if (!stage || !files) return
        let cancelled = false
        const show = async () => {
            onLoadRef.current('loading')
            const present = partsRef.current.filter(
                (part): part is ResolvedPart & { url: string } => part.url !== null
            )
            try {
                const loaded = await Promise.all(
                    present.map(async (part) => ({
                        part,
                        source: await loadGeometry(part.url),
                    }))
                )
                if (cancelled) return
                clearModel(stage, meshesRef.current)
                const placed = placeParts(stage, loaded)
                meshesRef.current = placed.meshes
                // The assembled case's middle sits at the centre of the view.
                stage.model.position.y = -placed.top / 2
                if (placed.stacked > 0) frameModel(stage, placed.height)
                motionRef.current.spread = 1
                motionRef.current.progress = 0
                onLoadRef.current('ready')
            } catch {
                if (!cancelled) onLoadRef.current('failed')
            }
        }
        void show()
        return () => {
            cancelled = true
        }
    }, [files])

    return <Canvas ref={hostRef} ariaLabel={label} className='enclosure_canvas' role='img' />
}

function clearModel(stage: Stage, meshes: readonly Placed[]) {
    for (const { mesh } of meshes) {
        stage.model.remove(mesh)
        mesh.geometry.dispose()
        ;(mesh.material as MeshStandardMaterial).dispose()
    }
}

/**
 * Stack the parts bottom to top, each resting on the one before, and set the
 * antenna gasket against the base's end wall over its hole. When spread, the
 * stack opens out evenly above and below its middle, so it stays centred.
 */
function placeParts(
    stage: Stage,
    loaded: readonly { part: ResolvedPart; source: BufferGeometry }[]
): { meshes: Placed[]; stacked: number; top: number; height: number } {
    let top = 0
    let stacked = 0
    let base: { halfLength: number; hole: ResolvedPart['hole'] } | null = null
    const meshes = loaded.map(({ part, source }): Placed => {
        const geometry = placeGeometry(source, part.mount)
        const box = geometry.boundingBox ?? new Box3()
        const material = new MeshStandardMaterial({
            color: token(PART_COLOR[part.id]),
            roughness: 0.65,
            metalness: 0.05,
        })
        const mesh = new Mesh(geometry, material)
        stage.model.add(mesh)

        const hole = base?.hole
        if (hole && base && part.mount === 'antenna_hole') {
            const rest = hole.wall * (base.halfLength + box.max.y)
            mesh.position.set(hole.x ?? 0, rest, hole.height)
            return { mesh, axis: 'y', rest, travel: hole.wall * SPREAD_GAP * 1.5 }
        }

        if (part.id === 'base') base = { halfLength: box.max.y, hole: part.hole }
        // An inset part sinks into the one below until their tops are flush.
        const rest = part.mount === 'stack_inset' ? top - box.max.z : top
        top = Math.max(top, rest + box.max.z)
        const travel = stacked * SPREAD_GAP
        stacked += 1
        mesh.position.z = rest
        return { mesh, axis: 'z', rest, travel }
    })
    const shift = (SPREAD_GAP * Math.max(stacked - 1, 0)) / 2
    const centred = meshes.map((placed) =>
        placed.axis === 'z' ? { ...placed, travel: placed.travel - shift } : placed
    )
    return { meshes: centred, stacked, top, height: top + shift * 2 }
}

/** Aim the camera at the centre, far enough back to see the stack spread. */
function frameModel(stage: Stage, height: number) {
    const box = new Box3().setFromObject(stage.model)
    const size = box.getSize(new Vector3())
    // Far enough that the longest side, plus room for the spread, fits the view.
    const fit = Math.max(size.x, size.z + SPREAD_GAP * 2, height)
    // On a narrow stage the width, not the height, is what has to fit.
    const halfView =
        Math.tan(((stage.camera.fov / 2) * Math.PI) / 180) * Math.min(stage.camera.aspect, 1)
    const reach = (fit / 2 / halfView) * 0.9
    const direction = stage.camera.position.clone().sub(stage.controls.target).normalize()
    stage.controls.target.set(0, 0, 0)
    stage.camera.position.copy(direction.multiplyScalar(reach))
    stage.controls.update()
}
