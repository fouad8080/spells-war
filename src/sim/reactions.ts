import { material, type materialid } from "./material"

const N = 32
export const FIRE = 31 // ليست مادة، وأرقام المواد تبقى أقل منه
export type Reactant = materialid | typeof FIRE

export type Effect =
    | { type: "extinguish" }
    | { type: "become"; id: materialid }
    | { type: "vapor"; chance: number }
    | { type: "ignite" } 

export type Reaction = {
    a: Reactant          // البادئ: ضع الأندر هنا
    b: Reactant
    chance: number       // 1 من chance
    aOut: readonly Effect[]
    bOut: readonly Effect[]
}

const reactions: readonly Reaction[] = [
    { a: FIRE, b: material.water, chance: 10,
        aOut: [{ type: "extinguish" }],
        bOut: [{ type: "become", id: material.empty }] },
    { a: material.flame, b: material.water, chance: 10,
        aOut: [{ type: "become", id: material.empty }],
        bOut: [{ type: "vapor", chance: 3 }] },
    { a: material.firewall, b: material.water, chance: 10,
        aOut: [{ type: "become", id: material.empty }],
        bOut: [{ type: "vapor", chance: 3 }] },
    { a: material.lava, b: material.wood, chance: 1,
        aOut: [],
        bOut: [{ type: "ignite" }] },
]

const table = new Array<Reaction | undefined>(N * N)
export const starts = new Uint8Array(N)

for (const r of reactions) {
    if (r.a >= N || r.b >= N) throw new Error("reactant id too big")
    if (table[r.a * N + r.b]) throw new Error("duplicate reaction")
    table[r.a * N + r.b] = r
    table[r.b * N + r.a] = r
    starts[r.a] = 1
}

export const findReaction = (a: Reactant, b: Reactant) => table[a * N + b]