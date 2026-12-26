import { material, kind } from "./material"
import type { World } from "./world"
import type { Dir } from "./spells/cast"

export const PW = 6, PH = 12
export const MAX_FUEL = 180   // 3 ثوانٍ
const REFILL = 2       // يمتلئ في 1.5 ثانية
const STEP_UP = 2
export const MAX_MANA = 40
const MANA_EVERY = 1   // نقطة كل ربع ثانية
// هل المستطيل خالٍ مما يوقف اللاعب؟
function free(world: World, x: number, y: number, w: number, h: number): boolean {
    for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) {
            const k = world.getkind(i, j)
            if (k === kind.walls || k === kind.solid) return false
            if (k === kind.powder && world.get(i, j) !== material.flame) return false
        }
    return true
}

export class Player {
    x: number
    y: number
    fuel = MAX_FUEL
    inputX: Dir = 0
    inputY: Dir = 0
    castReadyAt = 0
    mana = MAX_MANA
    private manaTick = 0

    constructor(x: number, y: number) {
        this.x = x
        this.y = y
    }

    onGround(world: World) {
        return !free(world, this.x, this.y + PH, PW, 1)
    }

    update(world: World) {
        if (this.mana < MAX_MANA && ++this.manaTick >= MANA_EVERY) {
            this.mana++
            this.manaTick = 0
        }
        const flying = this.inputY === -1 && this.fuel > 0
        if (flying) this.fuel--
        if (this.inputX !== 0) this.moveX(world, this.inputX)
        if (flying) this.moveY(world, -1)
        else {
            this.moveY(world, 1)
            if (this.inputY === 1) this.moveY(world, 1) // نزول أسرع
        }
        if (this.inputY !== -1 && this.onGround(world))
            this.fuel = Math.min(MAX_FUEL, this.fuel + REFILL)
        
    }

    // نفحص الحافة الأمامية فقط، فيستطيع المدفون أن يخرج
    private moveY(world: World, dy: Dir) {
        const edge = dy > 0 ? this.y + PH : this.y - 1
        if (free(world, this.x, edge, PW, 1)) this.y += dy
    }

    private moveX(world: World, dx: Dir) {
        const edge = dx > 0 ? this.x + PW : this.x - 1
        const maxUp = this.onGround(world) ? STEP_UP : 0
        for (let up = 0; up <= maxUp; up++) {
            if (free(world, edge, this.y - up, 1, PH) && free(world, this.x, this.y - up, PW, up)) {
                this.x += dx
                this.y -= up
                return
            }
        }
    }
}