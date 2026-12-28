import { material, type materialid } from "./material";

export type MaterialInfo = {
    burnTime: number        // 0 = لا تحترق
    spreadChance: number    // 1 من N في كل خطوة
    burnResult: materialid
    conductive: boolean
    startsBurning: boolean 
    heatSlow: number 
}

const inert: MaterialInfo = { burnTime: 0, spreadChance: 0, burnResult: material.empty, conductive: false , startsBurning: false , heatSlow: 1}

export const materialinfo: Record<materialid, MaterialInfo> = {
    [material.empty]: inert,
    [material.sand]: { ...inert, conductive: true  },
    [material.water]: { ...inert, conductive: true  },
    [material.wall]: inert,
    [material.fog]: inert,
    [material.stone]: inert,
    [material.wood]: { ...inert, burnTime: 180, spreadChance: 20 },
    [material.steam]: inert,
    [material.flame]: { ...inert, burnTime: 100, spreadChance:1,burnResult: material.empty, startsBurning: true },
     [material.waterwall]: { ...inert, conductive: true },
    [material.firewall]: { ...inert, burnTime: 255, spreadChance:1,burnResult: material.empty, startsBurning: true },
    [material.ice]: { ...inert, heatSlow: 100 },
    [material.lava]: { ...inert, heatSlow: 100 },
}