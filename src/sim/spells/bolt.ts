import { material, type materialid } from "../material"
import { materialinfo } from "../materialinfo"
import type { World } from "../world"
import { playerAt, type Player } from "../player"
import { rayNext, turn45 } from "./aim"

export const CHARGE_TIME = 90

export type Path = { cells: number[]; x: number; y: number; hit: boolean; player?: Player };


function hash(a: number, b: number, c: number): number {
    const h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0
    return Math.imul(h ^ (h >>> 13), 1103515245) >>> 16
}

// خط متعرج يقف عند أول عائق. branches = null يعني: هذا فرع، لا يتفرع
function walk(world: World, x: number, y: number, ax: number, ay: number, length: number,
    seed: number, branches: Path[] | null): Path {
    const cells: number[] = []
    let left = 0, turn = 0, side = 0, ex = 0, ey = 0
    let dx = ax, dy = ay
    const at = playerAt(world, x, y)
    if (at) return { cells, x, y, hit: true, player: at }
    for (let n = 0; n < length; n++) {
        if (left === 0) { // مقطع جديد
            if (branches && n > 0) {
                const b = hash(x, y, seed + 1)
                if (b % 3 === 0) {
                    const [bx, by] = turn45(ax, ay, b & 4 ? 1 : -1)
                    branches.push(walk(world, x, y, bx, by, 8 + (b >> 3) % 16, seed + 2, null))
                }
            }
            const h = hash(x, y, seed)
            left = 3 + h % 4
            turn = (h >> 4) % 3 - 1
            if (Math.abs(side + turn * left) > 8) turn = -turn
            side += turn * left
            ;[dx, dy] = turn45(ax, ay, turn)
        }
        const r = rayNext({ x, y, ex, ey }, dx, dy)
        ex = r.ex; ey = r.ey; left--
        if (r.x === x && r.y === y) continue // لم نغادر الخلية بعد
        const player = playerAt(world, r.x, r.y)
        if (player) return { cells, x, y, hit: true, player }
        if (world.get(r.x, r.y) !== material.empty) return { cells, x, y, hit: true }
        x = r.x; y = r.y
        cells.push(y * world.width + x)
    }
    return { cells, x, y, hit: false }
}

export function boltpaths(world: World, x: number, y: number, dx: number, dy: number,
    range: number, tick: number): Path[] {
    const branches: Path[] = []
    const main = walk(world, x, y, dx, dy, range, tick, branches)
    return [main, ...branches]
}

// يشحن الموصلات المتصلة بالنهايات. amount سقف مشترك
export function electrify(world: World, points: { x: number; y: number }[], amount: number, heat: number) {
    const w = world.width
    const found: number[] = []
    const seen = new Set<number>()
    const visit = (x: number, y: number) => {
        if (!world.isBounds(x, y)) return
        const i = y * w + x
        const m = world.cells[i] as materialid
        if (m === material.wood) world.ignite(x, y)
        if (found.length >= amount || seen.has(i) || !materialinfo[m].conductive) return
        seen.add(i)
        found.push(i)
    }
    for (const p of points)
        for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) visit(p.x + dx, p.y + dy)
    for (let k = 0; k < found.length; k++) {
        const i = found[k]!
        const x = i % w, y = Math.floor(i / w)
        visit(x, y - 1); visit(x - 1, y); visit(x + 1, y); visit(x, y + 1)
        world.charge[i] = CHARGE_TIME
    }
    if (found.length > 0) {
        world.chargeleft = CHARGE_TIME
        world.chargeheat = heat
    }
}

export function chargestep(world: World) {
    if (world.chargeleft === 0) return // لا شحنة: لا كلفة
    world.chargeleft--
    const { charge, cells, moved, width: w, height: h } = world

    // 1) ماء تحرك ولامس مشحونًا يأخذ الوقت المتبقي
    const joined: number[] = [], times: number[] = []
    for (let i = 0; i < cells.length; i++) {
        if (charge[i] !== 0 || !moved[i] || cells[i] !== material.water) continue
        const x = i % w, y = Math.floor(i / w)
        const t = Math.max(
            x > 0 ? charge[i - 1]! : 0, x < w - 1 ? charge[i + 1]! : 0,
            y > 0 ? charge[i - w]! : 0, y < h - 1 ? charge[i + w]! : 0)
        if (t > 0) { joined.push(i); times.push(t) }
    }
    joined.forEach((i, k) => { charge[i] = times[k]! })

    // 2) العدّ التنازلي، وعند الصفر تأتي الحرارة
    for (let i = 0; i < cells.length; i++) {
        const c = charge[i]!
        if (c === 0) continue
        charge[i] = c - 1
        if (c === 1) {
            const t = Math.min(2000, Math.max(-500, world.temp[i]! + world.chargeheat))
            world.settemp(i % w, Math.floor(i / w), t)
        }
    }
}