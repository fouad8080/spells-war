import { MAX_MANA } from "../player"

import raw from "./spells.json"

const ELEMENTS = ["water", "fire", "earth", "lightning"] as const
export type Element = (typeof ELEMENTS)[number]
export type Pattern = "circle" | "spray"
export type SpawnEffect = { type: "spawn"; spread: number; amount: number; element?: Element; heat?: number }
export type ExplodeEffect = { type: "explode"; power: number }
export type SpellEffect = SpawnEffect | ExplodeEffect
export const MIN_HEAT = -500
export const MAX_HEAT = 2000
export const MAX_EFFECTS = 2
export const TICKS_PER_SECOND = 120 // يطابق secend في main.ts
export const MAX_DELAY = 10 * TICKS_PER_SECOND
export const LIMITS = {
    spread: [1, 10], amount: [1, 400], heat: [MIN_HEAT, MAX_HEAT],
    startDelay: [0, MAX_DELAY], range: [1, 300], speed: [1, 6],
    width: [1, 80], height: [1, 6], distance: [5, 100], duration: [10, 300], 
    power: [2, 20],
} as const
export const MOTIONS = ["straight", "arc", "bounce", "boomerang", "pierce"] as const
export type Motion = (typeof MOTIONS)[number]
const MOTION_COST: Record<Motion, number> = { straight: 0, arc: 0, bounce: 2, boomerang: 2, pierce: 4 }
export type Events = { impact: SpellEffect[]; expire: SpellEffect[] }

type Base = { name: string; element: Element; castTime: number; startDelay: number; }

export type Spell = Base & (
    | { form: "projectile"; speed: number; range: number; on: Events; motion?: Motion }
    | { form: "beam"; range: number; on: Events; motion?: Motion }
    | { form: "wall"; width: number; height: number; distance: number; duration: number;  on: { expire: SpellEffect[] } }
)

function fail(msg: string): never { throw new Error(`spell: ${msg}`) }

function obj(v: unknown, at: string): Record<string, unknown> {
    if (typeof v !== "object" || v === null || Array.isArray(v)) fail(`${at} must be an object`)
    return v as Record<string, unknown>
}
function int(v: unknown, min: number, at: string): number {
    if (typeof v !== "number" || !Number.isInteger(v) || v < min) fail(`${at} must be an integer >= ${min}`)
    return v
}// عدد صحيح بين حدّين
function limited(v: unknown, min: number, max: number, at: string): number {
    const n = int(v, min, at)
    if (n > max) fail(`${at} must be <= ${max}`)
    return n
}
function oneOf<T extends string>(v: unknown, list: readonly T[], at: string): T {
    if (!list.includes(v as T)) fail(`${at} must be one of ${list.join(", ")}`)
    return v as T
}
function effects(v: unknown, at: string): SpellEffect[] {
    if (!Array.isArray(v)) fail(`${at} must be a list`)
    if (v.length > MAX_EFFECTS) fail(`${at} must have at most ${MAX_EFFECTS} effects`)
    return v.map((item: unknown): SpellEffect => {
        const o = obj(item, at)
        const type = oneOf(o.type, ["spawn", "explode"], `${at}.type`)
        if (type === "explode") return { type, power: limited(o.power, ...LIMITS.power, `${at}.power`) }
        return {
            type,
            spread: limited(o.spread, ...LIMITS.spread, `${at}.spread`),
            amount: limited(o.amount, ...LIMITS.amount, `${at}.amount`),
            ...(o.element === undefined ? {} : { element: oneOf(o.element, ELEMENTS, `${at}.element`) }),
            ...(o.heat === undefined ? {} : { heat: limited(o.heat, ...LIMITS.heat, `${at}.heat`) }),
        }
    })
}

function readSpell(data: unknown): Spell {
    const o = obj(data, "entry")
    const name = o.name
    if (typeof name !== "string" || name === "") fail("name is missing")
    const base: Base = {
        name,
        element: oneOf(o.element, ELEMENTS, `${name}.element`),
        castTime: 0, // يُحسب في parseSpell
        startDelay: limited(o.startDelay, ...LIMITS.startDelay, `${name}.startDelay`),
    }
    const form = oneOf(o.form, ["projectile", "beam", "wall"], `${name}.form`)
        if (base.element === "lightning" && form !== "beam") fail(`${name}.form must be beam for lightning`)
    if (form === "wall") {
        const on = { expire: effects(obj(o.on, `${name}.on`).expire, `${name}.expire`) }
        const permanent = base.element === "earth" // دائم: بلا مدة ولا expire
        if (permanent && on.expire.length > 0) fail(`${name}.expire must be empty for earth`)
                return {
            ...base, form, on,
            width: limited(o.width, ...LIMITS.width, `${name}.width`),
            height: limited(o.height, ...LIMITS.height, `${name}.height`),
            distance: limited(o.distance, ...LIMITS.distance, `${name}.distance`),
            duration: permanent ? 0 : limited(o.duration, ...LIMITS.duration, `${name}.duration`),
        }
    }
    const e = obj(o.on, `${name}.on`)
    const on: Events = { impact: effects(e.impact, `${name}.impact`), expire: effects(e.expire, `${name}.expire`) }
        const range = limited(o.range, ...LIMITS.range, `${name}.range`)
    const motion = o.motion === undefined ? "straight" : oneOf(o.motion, MOTIONS, `${name}.motion`)
    if (base.element === "lightning" && motion !== "straight") fail(`${name}.motion must be straight for lightning`)
    const move = motion === "straight" ? {} : { motion }
    if (form === "beam") return { ...base, form, range, on, ...move }
    return { ...base, form, range, on, ...move, speed: limited(o.speed, ...LIMITS.speed, `${name}.speed`) }
}

export function parseSpell(data: unknown): Spell {
    const s = readSpell(data)
    const cost = spellCost(s)
    if (cost > MAX_MANA) fail(`${s.name} costs more than ${MAX_MANA}`)
    return { ...s, castTime: cost }
}

export const spells: Spell[] = (raw as unknown[]).map(parseSpell)

export function spellCost(s: Spell): number {
    let cost: number
    let list: SpellEffect[]
    if (s.form === "wall") {
        cost = s.element === "earth"
            ? 6 + Math.ceil(s.width * s.height / 20)
            : 6 + Math.ceil(s.width * s.height / 50) + Math.ceil(s.duration / 30)
        list = s.on.expire
    } else {
        cost = (s.form === "beam" ? 5 : 2) + Math.ceil(s.range / 40)
        if (s.form === "projectile") cost += Math.ceil(s.speed / 2)
        cost += MOTION_COST[s.motion ?? "straight"]
        list = [...s.on.impact, ...s.on.expire]
    }
    for (const e of list)
        cost += e.type === "explode"
            ? Math.ceil(e.power * e.power / 25)
            : Math.ceil(e.amount / 50) + Math.ceil(Math.abs(e.heat ?? 0) / 100)
    cost += Math.ceil(s.startDelay / (2 * TICKS_PER_SECOND)) // +1 لكل ثانيتين
    return cost
}