import { material,type materialid } from "./material"
import { materialinfo } from "./materialinfo";
import { MIN_HEAT, MAX_HEAT, type Element, type SpellEffect  } from "./spells/spell"
import type { World } from "./world"
import { placesolid } from "./matrialstep/solidstep"
import { electrify } from "./spells/bolt"
import { explode } from "./spells/explode"


const R = 40;
const offsets: [number, number][] = []
for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++)
        if (dx * dx + dy * dy <= R * R) offsets.push([dx, dy])
offsets.sort((a, b) =>
    (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0])

// "عشوائية" ثابتة: الموضع نفسه يعطي الرقم نفسه
function hash(x: number, y: number): number {
    const h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
    return Math.imul(h ^ (h >>> 13), 1274126177) >>> 16
}

// أي مادة يضعها كل عنصر
const elementMaterial: Record<Element, materialid> = {
    water: material.water,
    fire: material.flame,
    earth: material.stone,
    lightning: material.empty,
}

export function place(world: World, x: number, y: number, element: Element): boolean {
    if (world.get(x, y) !== material.empty) return false
    const m = elementMaterial[element]
    world.set(x, y, m)
    if (materialinfo[m].startsBurning) world.ignite(x, y)
    return true
}


// يغيّر حرارة أقرب amount خلية من المركز
function applyheat(world: World, cx: number, cy: number, amount: number, heat: number) {
    for (let k = 0; k < amount; k++) {
        const [dx, dy] = offsets[k]!
        const x = cx + dx, y = cy + dy
        if (!world.isBounds(x, y)) continue
        const t = world.temp[y * world.width + x]! + heat
        world.settemp(x, y, Math.max(MIN_HEAT, Math.min(MAX_HEAT, t)))
    }
}

// يسري في الموصلات المتصلة، ويعيد الخلايا المكهربة


// عنصر التأثير إن وُجد، وإلا عنصر التعويذة

export function spawn(world: World, cx: number, cy: number, element: Element, effect: SpellEffect) {
    if (effect.type === "explode") { explode(world, cx, cy, effect.power); return [] }
    let left = effect.amount
    const el = effect.element ?? element
    if (el === "lightning") { electrify(world, [{ x: cx, y: cy }], effect.amount, effect.heat ?? 0); return [] }
    if (effect.heat) applyheat(world, cx, cy, effect.amount, effect.heat)
    const stones: number[] = [] // يوضع الحجر دفعة واحدة في النهاية

    for (const [dx, dy] of offsets) {
        if (left === 0) break // break لا return، حتى نصل إلى placesolid
        const x = cx + dx, y = cy + dy
        if (hash(x, y) % effect.spread !== 0) continue // 1 = دائرة ممتلئة
        if (el === "earth") {
            if (world.get(x, y) !== material.empty) continue
            stones.push(y * world.width + x)
            left--
            continue
        }
        if (el === "fire" && world.get(x, y) === material.water) {
            // معكوس عمدًا حتى لا يرتبط بفلتر spread
            if (hash(y + 101, x) % 3 === 0) {
                world.set(x, y, material.empty)
                world.setgas(x, y, 200, material.steam)
            }
            left--
            continue
        }
        if (!place(world, x, y, el)) continue
        left--
    }
    if (stones.length > 0) placesolid(world, stones, material.stone)
    return []
}