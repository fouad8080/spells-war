import { MAX_MANA } from "../player"

import raw from "./spells.json"

const ELEMENTS = ["water", "fire", "earth", "lightning"] as const
export type Element = (typeof ELEMENTS)[number]
export type Pattern = "circle" | "spray"
export type SpellEffect = { type: "spawn"; spread: number; amount: number; element?: Element; heat?: number }
export const MIN_HEAT = -500
export const MAX_HEAT = 2000
export type Events = { impact: SpellEffect[]; expire: SpellEffect[] }

type Base = { name: string; element: Element; castTime: number; startDelay: number; }

export type Spell = Base & (
    | { form: "projectile"; speed: number; range: number; on: Events }
    | { form: "beam"; range: number; on: Events }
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
    return v.map((item: unknown) => {
        const o = obj(item, at)
        return {
            type: oneOf(o.type, ["spawn"], `${at}.type`),
            spread: limited(o.spread, 1, 10, `${at}.spread`),
            amount: limited(o.amount, 1, 400, `${at}.amount`),
            ...(o.element === undefined ? {} : { element: oneOf(o.element, ELEMENTS, `${at}.element`) }),
            ...(o.heat === undefined ? {} : { heat: limited(o.heat, MIN_HEAT, MAX_HEAT, `${at}.heat`) }),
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
        castTime: int(o.castTime, 0, `${name}.castTime`),
        startDelay: int(o.startDelay, 0, `${name}.startDelay`),
    }
    const form = oneOf(o.form, ["projectile", "beam", "wall"], `${name}.form`)
        if (base.element === "lightning" && form !== "beam") fail(`${name}.form must be beam for lightning`)
    if (form === "wall") {
        const on = { expire: effects(obj(o.on, `${name}.on`).expire, `${name}.expire`) }
        const permanent = base.element === "earth" // دائم: بلا مدة ولا expire
        if (permanent && on.expire.length > 0) fail(`${name}.expire must be empty for earth`)
        return {
            ...base, form, on,
            width: limited(o.width, 1, 80, `${name}.width`),
            height: limited(o.height, 1, 6, `${name}.height`),
            distance: limited(o.distance, 5, 100, `${name}.distance`),
            duration: permanent ? 0 : limited(o.duration, 10, 300, `${name}.duration`),
        }
    }
    const e = obj(o.on, `${name}.on`)
    const on: Events = { impact: effects(e.impact, `${name}.impact`), expire: effects(e.expire, `${name}.expire`) }
    const range = limited(o.range, 1, 300, `${name}.range`)
    if (form === "beam") return { ...base, form, range, on }
    return { ...base, form, range, on, speed: limited(o.speed, 1, 6, `${name}.speed`) }
}

export function parseSpell(data: unknown): Spell {
    const s = readSpell(data)
    if (spellCost(s) > MAX_MANA) fail(`${s.name} costs more than ${MAX_MANA}`)
    return s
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
        list = [...s.on.impact, ...s.on.expire]
    }
    for (const e of list) cost += Math.ceil(e.amount / 50) + Math.ceil(Math.abs(e.heat ?? 0) / 100)
    return cost
}