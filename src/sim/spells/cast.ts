import { material, kind ,type materialid} from "../material"
import {type Spell ,spellCost , type Element} from "./spell"
import type { World } from "../world"
import { spawn } from "../spawn"
import { PW, PH, playerAt, type Player } from "../player"
import { place } from "../spawn"
import { materialinfo } from "../materialinfo"
import { placesolid } from "../matrialstep/solidstep"
import { boltpaths, electrify } from "./bolt"

export const BOLT_FADE = 30


export type Dir = -1 | 0 | 1

export type Cast = { spell: Spell; owner: Player; x: number; y: number; dx: Dir; dy: Dir; wait: number; traveled: number; sx: number; sy: number; fade: number,age: number; cells: number[] ,paths?: number[][]}
export const BEAM_FADE = 10

const CAST_GAP = 30
const OUT = 3 // المسافة خارج الجسم

// نقطة الخروج: خارج الجسم في اتجاه التصويب
function origin(p: Player, dx: Dir, dy: Dir) {
    return {
        x: dx < 0 ? p.x - 1 - OUT : dx > 0 ? p.x + PW + OUT : p.x + (PW >> 1),
        y: dy < 0 ? p.y - 1 - OUT : dy > 0 ? p.y + PH + OUT : p.y + (PH >> 1),
    }
}

// لا جدار ولا صلب من حافة الجسم حتى نقطة الخروج
function clear(world: World, x: number, y: number, dx: Dir, dy: Dir): boolean {
    for (let k = 0; k <= OUT; k++) {
        if (world.getkind(x - dx * k, y - dy * k) === kind.walls) return false
    }
    return true
}

export function pressCast(world: World, spell: Spell, owner: Player, dx: Dir, dy: Dir, tick: number): boolean {
    if (owner.hp === 0 || owner.stun > 0 || tick < owner.castReadyAt || (dx === 0 && dy === 0)) return false
    const o = origin(owner, dx, dy)
    if (!clear(world, o.x, o.y, dx, dy)) return false // لا يُحتسب فاصل الإلقاء
    const cost = spellCost(spell)
    if (owner.mana < cost) return false
    owner.mana -= cost
    owner.castReadyAt = tick + spell.castTime + CAST_GAP
    world.casts.push({ spell, owner, ...o, dx, dy, wait: spell.castTime + spell.startDelay, traveled: 0, sx: o.x, sy: o.y, fade: 0,age: 0, cells: []})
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
        if ((e.element ?? s.element) === "lightning") electrify(world, paths, e.amount, e.heat ?? 0)
        else if (main.hit) spawn(world, main.x, main.y, s.element, e)
    }
    if (!main.hit) for (const e of s.on.expire) spawn(world, main.x, main.y, s.element, e)
    c.x = main.x; c.y = main.y
}


// ترجع true حين ينتهي الإلقاء
function advance(world: World, c: Cast, tick: number): boolean {
    const s = c.spell
    if (s.form === "wall") return wallstep(world, c, s)
    if (s.form === "beam" && s.element === "lightning") { strike(world, c, s, tick); return true }
    const steps = s.form === "beam" ? s.range : s.speed
    if (s.form === "beam") { c.sx = c.x; c.sy = c.y } // بداية الشعاع
    for (let i = 0; i < steps; i++) {
        const nx = c.x + c.dx, ny = c.y + c.dy
        const target = playerAt(world, c.x, c.y) ?? playerAt(world, nx, ny)
        if (target || world.get(nx, ny) !== material.empty) {
            target?.damage(spellCost(s))
            for (const e of s.on.impact) c.cells.push(...spawn(world, c.x, c.y, s.element, e))
            return true
        }
        c.x = nx
        c.y = ny
        c.traveled++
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


