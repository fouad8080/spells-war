import { material, kind ,type materialid} from "../material"
import {type Spell ,spellCost , type Element} from "./spell"
import type { World } from "../world"
import { spawn } from "../spawn"
import { PW, PH, playerAt, type Player } from "../player"
import { place } from "../spawn"
import { materialinfo } from "../materialinfo"
import { placesolid } from "../matrialstep/solidstep"
import { boltpaths, electrify } from "./bolt"
import { AIM, rayNext, snap8 } from "./aim"


export const BOLT_FADE = 30
const GRAVITY = 16, GRAVITY_EVERY = 8, MAX_BOUNCES = 3, PIERCE_CELLS = 8
const BOOMERANG_OVERSHOOT = 8 // يعود متجاوزًا نقطة الخروج حتى يبلغ صاحبه

export type Dir = -1 | 0 | 1

export type Cast = { spell: Spell; owner: Player; x: number; y: number; dx: number, dy: number,ex: number, ey: number; wait: number; traveled: number; sx: number; sy: number; fade: number,age: number; cells: number[] ,paths?: number[][]; bounces: number; pierced: number}
export const BEAM_FADE = 10

const CAST_GAP = 30
const OUT = 3 // المسافة خارج الجسم

// نقطة الخروج: خارج الجسم في اتجاه التصويب
// من مركز الجسم على خط التصويب حتى نخرج من حوله
function origin(p: Player, dx: number, dy: number) {
    let r = { x: p.x + (PW >> 1), y: p.y + (PH >> 1), ex: 0, ey: 0 }
    while (r.x > p.x - 1 - OUT && r.x < p.x + PW + OUT &&
           r.y > p.y - 1 - OUT && r.y < p.y + PH + OUT)
        r = rayNext(r, dx, dy)
    return r
}

// لا جدار من نقطة الخروج رجوعًا نحو الجسم
function clear(world: World, x: number, y: number, dx: number, dy: number): boolean {
    let r = { x, y, ex: 0, ey: 0 }
    for (let k = 0; k <= OUT; k++) {
        if (world.getkind(r.x, r.y) === kind.walls) return false
        r = rayNext(r, -dx, -dy)
    }
    return true
}

export function pressCast(world: World, spell: Spell, owner: Player, dx: number, dy: number, tick: number): boolean {
    if (owner.hp === 0 || owner.stun > 0 || tick < owner.castReadyAt || (dx === 0 && dy === 0)) return false
    if (spell.form === "wall") { // الجدار يبقى 8 اتجاهات
        const [wx, wy] = snap8(dx, dy)
        dx = wx * AIM; dy = wy * AIM
    }
    const o = origin(owner, dx, dy)
    
    if (!clear(world, o.x, o.y, dx, dy)) return false // لا يُحتسب فاصل الإلقاء
    const cost = spellCost(spell)
    if (owner.mana < cost) return false
    owner.mana -= cost
    owner.castReadyAt = tick + spell.castTime + CAST_GAP
    world.casts.push({ spell, owner, ...o, dx, dy, wait: spell.castTime + spell.startDelay, traveled: 0, sx: o.x, sy: o.y, fade: 0,age: 0, cells: [], bounces: 0, pierced: 0})
    return true
}
const wallMaterial: Record<Element, materialid> = { water: material.waterwall, fire: material.firewall, earth: material.stone ,lightning: material.empty}

function wallstep(world: World, c: Cast, s: Extract<Spell, { form: "wall" }>): boolean {
    const m = wallMaterial[s.element]
        if (c.age === 0) { // البناء مرة واحدة
        c.x += c.dx * s.distance
        c.y += c.dy * s.distance
        const ty = c.dx !== 0 && c.dy !== 0 ? 0 : c.dy
        for (let t = 0; t < s.height; t++)
            for (let k = 0; k < s.width; k++) {
                const a = k - (s.width >> 1)
                const x = c.x - c.dy * a + c.dx * t, y = c.y + c.dx * a + ty * t
                if (world.get(x, y) !== material.empty) continue
                c.cells.push(y * world.width + x) // نتذكر الموضع
                if (s.element === "earth") continue // الحجر يوضع بعد الحلقة
                world.set(x, y, m)
                if (materialinfo[m].startsBurning) world.ignite(x, y)
            }
        if (s.element === "earth") {
            if (c.cells.length > 0) placesolid(world, c.cells, m)
            return true // انتهى الإلقاء، والحجر يبقى
        }
    }
    const info = materialinfo[m]
    if (info.startsBurning)
        for (const i of c.cells) if (world.cells[i] === m) world.burning[i] = info.burnTime

    if (++c.age < s.duration) return false
    for (const i of c.cells) { // التحلل إلى العنصر
        const x = i % world.width, y = Math.floor(i / world.width)
        if (world.get(x, y) !== m) continue
        world.set(x, y, material.empty)
        place(world, x, y, s.element)
    }
    for (const e of s.on.expire) spawn(world, c.x, c.y, s.element, e)
    return true
}

function strike(world: World, c: Cast, s: Extract<Spell, { form: "beam" }>, tick: number) {
    const paths = boltpaths(world, c.x, c.y, c.dx, c.dy, s.range, tick)
    const main = paths[0]!
    c.paths = paths.map(p => p.cells);
    // كل لاعب يتضرر مرة واحدة لكل إلقاء
    for (const p of new Set(paths.map(p => p.player))) {
        p?.damage(spellCost(s))
        p?.zap(spellCost(s))
    }
    for (const e of s.on.impact) {
        if (e.type === "spawn" && (e.element ?? s.element) === "lightning") electrify(world, paths, e.amount, e.heat ?? 0)
        else if (main.hit) spawn(world, main.x, main.y, s.element, e)
    }
    if (!main.hit) for (const e of s.on.expire) spawn(world, main.x, main.y, s.element, e)
    c.x = main.x; c.y = main.y
}


// ترجع true حين ينتهي الإلقاء
function advance(world: World, c: Cast, tick: number): boolean {
    const s = c.spell
    if (s.form === "wall") {
        c.dx = Math.sign(c.dx); c.dy = Math.sign(c.dy) // wallstep تحتاج -1/0/1
        return wallstep(world, c, s)
    }
    if (s.form === "beam" && s.element === "lightning") { strike(world, c, s, tick); return true }
        const motion = s.motion ?? "straight"
    const steps = s.form === "beam" ? s.range : s.speed
    if (s.form === "beam") { c.sx = c.x; c.sy = c.y } // بداية الشعاع
    let path: number[] | undefined
    if (s.form === "beam" && motion !== "straight") c.paths = [path = []]
    const turnAt = Math.max(1, (s.range >> 1) - BOOMERANG_OVERSHOOT)

    for (let i = 0; i < steps; i++) {
        const n = rayNext(c, c.dx, c.dy)
        const target = playerAt(world, c.x, c.y) ?? playerAt(world, n.x, n.y)
        let move = true
        if (target || world.get(n.x, n.y) !== material.empty) {
            if (!target && motion === "bounce" && c.bounces < MAX_BOUNCES) {
                const flipX = world.get(n.x, c.y) !== material.empty
                const flipY = world.get(c.x, n.y) !== material.empty
                if (flipX || !flipY) c.dx = -c.dx
                if (flipY || !flipX) c.dy = -c.dy
                c.bounces++
                move = false
            } else if (!target && motion === "pierce" && c.pierced < PIERCE_CELLS && world.isBounds(n.x, n.y)) {
                c.pierced++
            } else {
                target?.damage(spellCost(s))
                for (const e of s.on.impact) c.cells.push(...spawn(world, c.x, c.y, s.element, e))
                return true
            }
        }
        if (move) Object.assign(c, n)
        c.traveled++
        if (motion === "boomerang" && c.traveled === turnAt) { c.dx = -c.dx; c.dy = -c.dy }
        if (motion === "arc" && c.traveled % GRAVITY_EVERY === 0) c.dy = Math.min(AIM, c.dy + GRAVITY)
        path?.push(c.y * world.width + c.x)
        if (c.traveled >= s.range) {
            for (const e of s.on.expire) c.cells.push(...spawn(world, c.x, c.y, s.element, e))
            return true
        }
    }
    return false
}

export function caststep(world: World, tick = 0) {
    world.casts = world.casts.filter(c => {
        if (c.fade > 0) return --c.fade > 0 // أصاب، وينتظر الاختفاء
        if (c.wait > c.spell.startDelay) { // قيد الإنشاء: يتبع اللاعب
            Object.assign(c, origin(c.owner, c.dx, c.dy))
            c.wait--
            // عند الانفصال: إن صار داخل جدار تفشل
            return c.wait > c.spell.startDelay || clear(world, c.x, c.y, c.dx, c.dy)
        }
        if (c.wait > 0) { c.wait--; return true }
        const done = advance(world, c, tick)
        if (done && c.spell.form === "beam") {
            c.fade = c.spell.element === "lightning" ? BOLT_FADE : BEAM_FADE
            return true
        }
        return !done
    })
}


