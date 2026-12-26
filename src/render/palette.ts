import { material,type materialid } from "../sim/material";

type rgb = [number,number,number];
const palettetable :Record<materialid,rgb> = {
    [material.empty]:[10, 10, 10],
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