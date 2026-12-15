import { material,type materialid } from "../sim/material";

type rgb = [number,number,number];
const palettetable :Record<materialid,rgb> = {
    [material.empty]:[10, 10, 10],
    [material.sand]:[230, 200, 100],
    [material.wall]:[13,133,142],
    [material.water]:[40, 90, 220],
    [material.fog]:[50,10,10],
    
}

export function palette(id:materialid){
    return palettetable[id]
}