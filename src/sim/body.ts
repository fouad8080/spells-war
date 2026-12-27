import type { Player } from "./player"


// حالة المجموعة الصلبة: تسقط أو مستقرة
export const bodystate = {
    falling: 0,
    settled: 1,
} as const

export type bodystateid = (typeof bodystate)[keyof typeof bodystate]

// مجموعة صلبة: خلايا متصلة من نفس المادة تتحرك معًا.
// cells: فهارس مطلقة (y * width + x)
// anchored: تلمس جدارًا أو حد العالم، فلا تُعالَج أبدًا
export type Body = {
    id: number
    cells: number[]
    anchored: boolean
    state: bodystateid
    top: number[]
    bottom: number[]
    dirty:boolean
    hit?: Set<Player>   // من أصابتهم في هذا السقوط
}
