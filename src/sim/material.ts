export const material ={
    empty:0,
    sand:1,
    water:2,
    wall:3,
    fog:4,
    stone:5,
    wood:6,
    steam:7,
    flame:8,
    waterwall:9,
    firewall:10,
    ice:11,
    lava:12,
} as const;

export type materialid = (typeof material)[keyof typeof material]


export const kind = { 
    none: 0,
    walls:1,
    powder: 2,
    liquid: 3,
    solid: 4,
    gas:5
    
} as const

export type kindid = (typeof kind)[keyof typeof kind]
export const kindOf : Record<materialid, kindid>= {
    [ material.empty ]: kind.none,
    [ material.sand ]: kind.powder,
    [ material.water ]: kind.liquid, 
    [ material.wall ]: kind.walls,
    [material.fog] : kind.gas,
    [material.stone] : kind.solid,
    [material.wood] : kind.solid,
    [material.steam] : kind.gas,
    [material.flame]: kind.powder,   
    [material.waterwall]: kind.walls,
    [material.firewall]: kind.walls,
    [material.ice]: kind.solid,
    [material.lava]: kind.liquid,
}