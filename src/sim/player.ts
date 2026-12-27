import { material, kind } from "./material"
import type { World } from "./world"
import type { Dir } from "./spells/cast"

export const PW = 6, PH = 12
export const MAX_FUEL = 180   // 3 ثوانٍ
const REFILL = 2       // يمتلئ في 1.5 ثانية
const STEP_UP = 2
export const MAX_MANA = 40
export const MAX_HP = 1000
export const SHOCK_TIME = 90
export const FIRE_DAMAGE = 5
export const LAVA_DAMAGE = 10
export const HEAT_EVERY = 30
export const BURN_TIME = 200
export const CHARGED_DAMAGE = 10
export const STONE_PER_DAMAGE = 10
export const STONE_MAX = 20
export const BURY_CELLS = 18
export const BURY_DAMAGE = 5
export const BURY_EVERY = 100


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

// أي لاعب يشغل هذه الخلية؟
export function playerAt(world: World, x: number, y: number): Player | undefined {
    return world.players.find(p => x >= p.x && x < p.x + PW && y >= p.y && y < p.y + PH)
}
export class Player {
    x: number
    y: number
    fuel = MAX_FUEL
    inputX: Dir = 0
    inputY: Dir = 0
    castReadyAt = 0
    mana = MAX_MANA
    hp = MAX_HP
    private manaTick = 0
    shock = 0 // ما بقي من التكهرب
    stun = 0  // ما بقي من الشلل
    private shockDamage = 0
    burn = 0             // ما بقي من الاشتعال
    private heatWait = 0 // حتى الضربة التالية
    private buryWait = 0
    shield = false // الفائز بين الجولتين
    private readonly spawnX: number
    private readonly spawnY: number


    constructor(x: number, y: number) {
        this.x = x
        this.y = y
        this.spawnX = x
        this.spawnY = y
    }

    reset() {
        this.x = this.spawnX; this.y = this.spawnY
        this.hp = MAX_HP; this.mana = MAX_MANA; this.fuel = MAX_FUEL
        this.manaTick = this.castReadyAt = this.shock = this.stun = this.shockDamage = 0
        this.burn = this.heatWait = this.buryWait = 0
        this.shield = false
    }

    onGround(world: World) {
        return !free(world, this.x, this.y + PH, PW, 1)
    }

    // كل مصادر الضرر تمر من هنا
    damage(amount: number) {
        if (this.shield) return
        this.hp = Math.max(0, this.hp - amount)
    }
    // إصابة برق: تجدد التكهرب، ولا تعيد الشلل حتى ينتهي
    zap(cost: number) {
        if (this.shield) return
        if (this.shock === 0) this.stun = SHOCK_TIME
        this.shock = SHOCK_TIME
        this.shockDamage = cost >> 1
    }
    // النار والصهارة داخل الجسم وبكسل حوله
        // ما يلمسه اللاعب: داخل الجسم وبكسل حوله
    private burnStep(world: World) {
        let touch = 0, wet = false, charged = false
        for (let y = this.y - 1; y <= this.y + PH; y++)
            for (let x = this.x - 1; x <= this.x + PW; x++) {
                if (!world.isBounds(x, y)) continue
                const i = y * world.width + x
                const m = world.cells[i]
                if (world.charge[i]! > 0) charged = true
                if (m === material.lava) touch = LAVA_DAMAGE
                else if (m === material.flame || m === material.firewall || world.burning[i]! > 0)
                    touch = Math.max(touch, FIRE_DAMAGE)
                else if (m === material.water || m === material.waterwall) wet = true
            }
        if (charged && this.shock === 0) {
            this.damage(CHARGED_DAMAGE)
            this.zap(CHARGED_DAMAGE)
        }
        if (touch > 0) this.burn = BURN_TIME
        else if (wet) this.burn = 0
        else if (this.burn > 0) this.burn--

        if (this.heatWait > 0) this.heatWait--
        const amount = touch || (this.burn > 0 ? FIRE_DAMAGE : 0)
        if (amount > 0 && this.heatWait === 0) {
            this.damage(amount)
            this.heatWait = HEAT_EVERY
        }
    }

    private buryStep(world: World) {
        let n = 0
        for (let y = this.y; y < this.y + PH; y++)
            for (let x = this.x; x < this.x + PW; x++) {
                const m = world.get(x, y)
                if (m === material.stone || m === material.sand || m === material.ice || m === material.wood) n++
            }
        if (this.buryWait > 0) this.buryWait--
        if (n >= BURY_CELLS && this.buryWait === 0) {
            this.damage(BURY_DAMAGE)
            this.buryWait = BURY_EVERY
        }
    }

    update(world: World) {
        if (this.stun > 0) this.stun--
        if (this.shock > 0 && --this.shock === 0) this.damage(this.shockDamage)
        if (this.mana < MAX_MANA && ++this.manaTick >= MANA_EVERY) {
            this.mana++
            this.manaTick = 0
        }
        const frozen = this.stun > 0 || this.hp === 0
        const inputX = frozen ? 0 : this.inputX
        const inputY = frozen ? 0 : this.inputY
        const flying = inputY === -1 && this.fuel > 0
        if (flying) this.fuel--
        if (inputX !== 0) this.moveX(world, inputX)
        if (flying) this.moveY(world, -1)
        else {
            this.moveY(world, 1)
            if (inputY === 1) this.moveY(world, 1) // نزول أسرع
        }
        if (inputY !== -1 && this.onGround(world))
            this.fuel = Math.min(MAX_FUEL, this.fuel + REFILL)
        this.burnStep(world)
        this.buryStep(world)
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