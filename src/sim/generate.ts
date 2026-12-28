import { material } from "./material"
import type { World } from "./world"

// مولّد أرقام صحيح: البذرة نفسها تعطي السلسلة نفسها
export function makerng(seed: number) {
    let s = seed >>> 0
    return (): number => {
        s = (s + 0x6d2b79f5) >>> 0
        let t = Math.imul(s ^ (s >>> 15), s | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return (t ^ (t >>> 14)) >>> 0
    }
}

// خط متموج: قيمة عشوائية كل spacing عمودًا، وبينهما تدرّج
function wave(rng: () => number, width: number, spacing: number, min: number, max: number) {
    const out = new Int16Array(width)
    const pick = () => min + (rng() % (max - min + 1))
    let a = pick()
    for (let x0 = 0; x0 < width; x0 += spacing) {
        const b = pick()
        for (let x = 0; x < spacing && x0 + x < width; x++)
            out[x0 + x] = a + Math.trunc((b - a) * x / spacing)
        a = b
    }
    return out
}

export function generatedesert(world: World, seed: number) {
    const rng = makerng(seed)
    const surface = wave(rng, world.width, 48, 170, 210) // y سطح الرمل
    const thick = wave(rng, world.width, 132, 18, 120)      // سمك الرمل

    // فرق خلية واحدة على الأكثر بين عمودين، حتى لا ينهال الرمل
    for (let x = 1; x < world.width; x++)
        surface[x] = Math.max(surface[x - 1]! - 1, Math.min(surface[x - 1]! + 1, surface[x]!))

    for (let x = 0; x < world.width; x++) {
        const top = surface[x]!, rock = top + thick[x]!
        for (let y = top; y < world.height; y++)
            world.set(x, y, y < rock ? material.sand : material.stone)
    }
}