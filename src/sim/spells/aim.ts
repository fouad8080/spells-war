import type { Dir } from "./cast"

export const AIM = 256 // طول متجه التصويب = خلية واحدة
export type Ray = { x: number; y: number; ex: number; ey: number }

// الموضع التالي (لا يعدّل الأصل)
export function rayNext(r: Ray, dx: number, dy: number): Ray {
    const ex = r.ex + dx, ey = r.ey + dy
    const mx = (ex + 128) >> 8, my = (ey + 128) >> 8 // -1 أو 0 أو 1
    return { x: r.x + mx, y: r.y + my, ex: ex - mx * AIM, ey: ey - my * AIM }
}

// أقرب اتجاه من الثمانية، بأعداد صحيحة
export function snap8(dx: number, dy: number): [Dir, Dir] {
    const s = (v: number, o: number): Dir =>
        Math.abs(v) * 1000 <= Math.abs(o) * 414 ? 0 : v > 0 ? 1 : -1
    return [s(dx, dy), s(dy, dx)]
}

// تدوير 45 درجة (side = 1 أو -1). و181/256 ≈ 0.707
export function turn45(dx: number, dy: number, side: number): [number, number] {
    if (side === 0) return [dx, dy]
    return [((dx - side * dy) * 181 / AIM) | 0, ((dy + side * dx) * 181 / AIM) | 0]
}