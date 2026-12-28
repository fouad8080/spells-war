import { material,type materialid } from "../sim/material";

type rgb = [number,number,number];
const palettetable :Record<materialid,rgb> = {
    [material.empty]:[140, 253, 232],
    [material.sand]:[230, 200, 100],
    [material.wall]:[13,133,142],
    [material.water]:[40, 90, 220],
    [material.fog]:[110,110,110],
    [material.stone]: [122, 122, 130],
    [material.wood]:[147, 89, 50],
    [material.steam]:[235, 235, 235],
    [material.flame]:[255, 150, 30],
    [material.waterwall]: [90, 150, 255],
    [material.firewall]: [255, 90, 40],
    [material.ice]: [180, 230, 255],
    [material.lava]: [230, 60, 10],
}

export function palette(id:materialid){
    return palettetable[id]
}

// سماء الغسق من الأعلى إلى الأفق
const SKY: rgb[] = [
    [38, 24, 72], [72, 36, 104], [128, 52, 112],
    [196, 84, 96], [240, 140, 80], [255, 184, 104],
]
export const HORIZON = 200 // ارتفاع اللون الأخير، قرب سطح الرمل

// يُحسب مرة واحدة: لون لكل ارتفاع من 0 إلى HORIZON
const SKYTABLE: rgb[] = Array.from({ length: HORIZON + 1 }, (_, y): rgb => {
    const t = y * (SKY.length - 1) / HORIZON
    const k = Math.min(Math.floor(t), SKY.length - 2)
    const f = t - k
    const a = SKY[k]!, b = SKY[k + 1]!
    const mix = (i: 0 | 1 | 2) => Math.round(a[i] + (b[i] - a[i]) * f)
    return [mix(0), mix(1), mix(2)]
})

export function skycolor(y: number): rgb {
    return SKYTABLE[Math.min(y, HORIZON)]!
}

const REF_OY = 126 // ارتفاع الكاميرا المعتاد فوق الرمل
const FARCOLOR: rgb = [150, 74, 108]
const NEARCOLOR: rgb = [104, 48, 88]

// خط قمم كل طبقة، يُحسب مرة واحدة
function ridge(base: number, amp: number, len: number, phase: number) {
    return Int16Array.from({ length: 512 }, (_, x) => Math.round(
        base + amp * Math.sin(x / len + phase) + amp / 2 * Math.sin(x / (len * 0.37) + phase * 3)))
}
const FAR = ridge(40, 10, 31, 1)
const NEAR = ridge(56, 10, 23, 4)

// لون الخلية الفارغة: البعيدة تتحرك بخُمس سرعة الكاميرا، والقريبة بخُمسيها
export function backdrop(vx: number, vy: number, ox: number, oy: number): rgb {
    const dy = oy - REF_OY
    if (vy >= NEAR[vx + ((ox * 2 / 5) | 0)]! - ((dy * 2 / 5) | 0)) return NEARCOLOR
    if (vy >= FAR[vx + ((ox / 5) | 0)]! - ((dy / 5) | 0)) return FARCOLOR
    return skycolor(oy + vy)
}