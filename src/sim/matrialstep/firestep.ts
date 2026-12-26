import type { materialid } from "../material";
import { materialinfo } from "../materialinfo";
import type { World } from "../world";


const FIRE_HEAT = 600 // تحت 1000، فلا تصهر الحجر

export function firestep(world: World, tick: number) {
    const w = world.width
    const ignitions: number[] = []   // تُشعل بعد الحلقة

    const trySpread = (j: number) => {
        const info = materialinfo[world.cells[j] as materialid]
        if (info.burnTime === 0 || world.burning[j] !== 0) return
        const hash = Math.imul((j * 73856093) ^ (tick * 19349663), 0x5bd1e995) >>> 16
        if (info.spreadChance > 0 && hash % info.spreadChance === 0) ignitions.push(j)
    }

    for (let i = 0; i < world.burning.length; i++) {
        const left = world.burning[i]!
        if (left === 0) continue
        const x = i % w
        const y = Math.floor(i / w)
        world.wake(world.chunkid(x, y))   // ← هذا
        if (world.temp[i]! < FIRE_HEAT) world.settemp(x, y, FIRE_HEAT)
        if (x > 0) trySpread(i - 1)
        if (x + 1 < w) trySpread(i + 1)
        if (y > 0) trySpread(i - w)
        if (y + 1 < world.height) trySpread(i + w)

        world.burning[i] = left - 1
        if (left === 1) world.set(x, y, materialinfo[world.cells[i] as materialid].burnResult)
    }

    for (const j of ignitions) world.ignite(j % w, Math.floor(j / w))
}