import { material, kind, kindOf } from "../material"
import { PW, PH } from "../player"
import type { World } from "../world"

const DAMAGE_PER_POWER = 2 // أقصى ضرر = القوة × 2

export function explode(world: World, cx: number, cy: number, power: number) {
    const r2 = power * power
    for (let dy = -power; dy <= power; dy++)
        for (let dx = -power; dx <= power; dx++) {
            const x = cx + dx, y = cy + dy
            const m = world.get(x, y) // خارج العالم = wall
            let reach = 0 // 0 = لا ينكسر
            if (m === material.wood || kindOf[m] === kind.powder) reach = power
            else if (m === material.stone || m === material.ice) reach = power >> 1
            if (reach > 0 && dx * dx + dy * dy <= reach * reach) world.set(x, y, material.empty)
        }

    for (const p of world.players) {
        // المسافة من المركز إلى أقرب خلية في جسم اللاعب
        const dx = Math.max(p.x - cx, 0, cx - (p.x + PW - 1))
        const dy = Math.max(p.y - cy, 0, cy - (p.y + PH - 1))
        const d2 = dx * dx + dy * dy
        if (d2 < r2) p.damage(Math.ceil(power * DAMAGE_PER_POWER * (r2 - d2) / r2))
    }
}