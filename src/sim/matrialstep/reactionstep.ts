import { findReaction, starts, FIRE, type Effect, type Reactant } from "../reactions"
import type { World } from "../world"
import { material } from "../material"


const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const
const mine: Reactant[] = []
const theirs: Reactant[] = []

function apply(world: World, x: number, y: number, effects: readonly Effect[], tick: number) {
    const k = y * world.width + x
    for (const e of effects) {
        if (e.type === "extinguish") world.extinguish(x, y)
        else if (e.type === "become") world.set(x, y, e.id)
        else if (e.type === "ignite") world.ignite(x, y)
        else if (roll(k, k, tick, e.chance)) {
            world.set(x, y, material.empty)          // الغاز لا يُكتب إلا في فارغ
            world.setgas(x, y, 200, material.steam)
        }
    }
}

// احتمال حتمي: الزوج نفسه في الخطوة نفسها يعطي النتيجة نفسها
function roll(i: number, j: number, tick: number, chance: number) {
    const h = Math.imul((Math.min(i, j) * 73856093) ^ (Math.max(i, j) * 83492791) ^ (tick * 19349663), 0x5bd1e995) >>> 16
    return h % chance === 0
}

// يعيد true إن وقع تفاعل
function tryPair(world: World, x: number, y: number, nx: number, ny: number, tick: number) {
    const i = y * world.width + x
    const j = ny * world.width + nx
    if (world.done[j]) return false
    world.reactantsAt(nx, ny, theirs)
    for (const a of mine) for (const b of theirs) {
        const r = findReaction(a, b)
        if (!r || !roll(i, j, tick, r.chance)) continue
        const straight = r.a === a
        apply(world, x, y, straight ? r.aOut : r.bOut,tick)
        apply(world, nx, ny, straight ? r.bOut : r.aOut,tick)
        world.done[j] = 1
        return true
    }
    return false
}

export function reactionstep(world: World, tick: number) {
    world.done.fill(0)
    for (let c = 0; c < world.chunksPerRow * world.chunksPercol; c++) {
        if (world.issleep(c)) continue   // البادئ فقط، أما الجار فيُفحص ولو كان نائمًا
        const x0 = (c % world.chunksPerRow) * world.chunkwidth
        const y0 = Math.floor(c / world.chunksPerRow) * world.chunkheight
        for (let y = y0 + world.chunkheight - 1; y >= y0; y--) {
            for (let x = x0; x < x0 + world.chunkwidth; x++) {
                const i = y * world.width + x
                if (world.done[i] || !(starts[world.cells[i]!] || (world.burning[i] && starts[FIRE]))) continue
                world.reactantsAt(x, y, mine)
                for (const [dx, dy] of DIRS) {
                    const nx = x + dx, ny = y + dy
                    if (world.isBounds(nx, ny) && tryPair(world, x, y, nx, ny, tick)) break
                }
                world.done[i] = 1
            }
        }
    }
}