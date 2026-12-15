export const material ={
    empty:0,
    sand:1,
    water:2,
    wall:3,
    fog:4
} as const;

export type materialid = (typeof material)[keyof typeof material]