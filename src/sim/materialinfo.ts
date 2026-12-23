import { material, type materialid } from "./material";

export type MaterialInfo = {
    burnTime: number        // 0 = لا تحترق
    spreadChance: number    // 1 من N في كل خطوة
    burnResult: materialid
    conductive: boolean
}

const inert: MaterialInfo = { burnTime: 0, spreadChance: 0, burnResult: material.empty, conductive: false }

export const materialinfo: Record<materialid, MaterialInfo> = {
    [material.empty]: inert,
    [material.sand]: inert,
    [material.water]: { ...inert, conductive: true },
    [material.wall]: inert,
    [material.fog]: inert,
    [material.stone]: inert,
    [material.wood]: { ...inert, burnTime: 180, spreadChance: 20 },
    [material.steam]: inert,
    [material.flame]: { ...inert, burnTime: 30, burnResult: material.empty },
}