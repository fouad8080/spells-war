import { spellCost, type Element, type Spell, type SpellEffect ,type Motion} from "../sim/spells/spell"



export const ELEMENT_NAMES: Record<Element, string> = { water: "ماء", fire: "نار", earth: "أرض", lightning: "برق" }
export const FORM_NAMES: Record<Spell["form"], string> = { projectile: "قذيفة", beam: "شعاع", wall: "جدار" }
export const MOTION_NAMES: Record<Motion, string> = { straight: "مستقيم", arc: "قوس", bounce: "ارتداد", boomerang: "عائد", pierce: "مخترق" }


// تحتفظ بكل الحقول، فلا تضيع قيمك عند تبديل الشكل
export type Draft = {
    name: string; element: Element; form: Spell["form"]; startDelay: number
    speed: number; range: number
    width: number; height: number; distance: number; duration: number
    impact: SpellEffect[]; expire: SpellEffect[]
    motion: Motion
}
export type Field = "speed" | "range" | "width" | "height" | "distance" | "duration" | "startDelay"

export const newEffect = (): SpellEffect => ({ type: "spawn", spread: 1, amount: 100 })
const copy = (list: SpellEffect[]) => list.map(e => ({ ...e }))

export function newDraft(): Draft {
    return {
        name: "", element: "water", form: "projectile", startDelay: 0,
        speed: 3, range: 120, width: 20, height: 3, distance: 20, duration: 90,
        impact: [newEffect()], expire: [],motion: "straight",
    }
}

export function fromSpell(s: Spell): Draft {
    const d: Draft = { ...newDraft(), name: s.name, element: s.element, form: s.form, startDelay: s.startDelay, impact: [], expire: copy(s.on.expire) }
    if (s.form === "wall") {
        d.width = s.width; d.height = s.height; d.distance = s.distance
        if (s.element !== "earth") d.duration = s.duration
    } else {
        d.range = s.range
        d.impact = copy(s.on.impact)
        d.motion = s.motion ?? "straight"
        if (s.form === "projectile") d.speed = s.speed
    }
    return d
}

// البرق شعاع دائمًا
export const formOf = (d: Draft): Spell["form"] => (d.element === "lightning" ? "beam" : d.form)

export function fields(d: Draft): Field[] {
    const form = formOf(d)
    if (form === "beam") return ["range", "startDelay"]
    if (form === "projectile") return ["speed", "range", "startDelay"]
    const wall: Field[] = ["width", "height", "distance", "startDelay"]
    return d.element === "earth" ? wall : [...wall, "duration"]
}

export function events(d: Draft): ("impact" | "expire")[] {
    if (formOf(d) !== "wall") return ["impact", "expire"]
    return d.element === "earth" ? [] : ["expire"]
}

export function toSpell(d: Draft, name: string): Spell {
    const base = { name, element: d.element, castTime: 0, startDelay: d.startDelay }
    const form = formOf(d)
    if (form === "wall") {
        const earth = d.element === "earth"
        return {
            ...base, form, width: d.width, height: d.height, distance: d.distance,
            duration: earth ? 0 : d.duration, on: { expire: earth ? [] : copy(d.expire) },
        }
    }
    const on = { impact: copy(d.impact), expire: copy(d.expire) }
    const move = d.motion === "straight" || d.element === "lightning" ? {} : { motion: d.motion }
    if (form === "beam") return { ...base, form, range: d.range, on, ...move }
    return { ...base, form, range: d.range, speed: d.speed, on, ...move }
}

export const draftCost = (d: Draft): number => spellCost(toSpell(d, "x"))

export function draftName(d: Draft, taken: string[]): string {
    if (d.name.trim()) return d.name.trim()
    const base = `${ELEMENT_NAMES[d.element]} ${FORM_NAMES[formOf(d)]}`
    let n = 1
    while (taken.includes(`${base} ${n}`)) n++
    return `${base} ${n}`
}