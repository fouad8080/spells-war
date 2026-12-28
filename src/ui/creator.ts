import { LIMITS, MAX_EFFECTS, TICKS_PER_SECOND, type Element, type SpellEffect , MOTIONS} from "../sim/spells/spell"
import { MAX_MANA } from "../sim/player"
import { SLOTS, type createStore } from "./store"
import { ELEMENT_NAMES, FORM_NAMES, newDraft, newEffect, fromSpell, toSpell, fields, events, formOf, draftCost, draftName, type Field , MOTION_NAMES} from "./draft"

function el<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = "") {
    const e = document.createElement(tag)
    e.textContent = text
    parent.appendChild(e)
    return e
}

const ELEMENTS = Object.keys(ELEMENT_NAMES) as Element[]
const EVENT_NAMES = { impact: "عند الاصطدام", expire: "عند انتهاء المدى أو المدة" }
const FIELD_NAMES: Record<Field, string> = {
    speed: "السرعة", range: "المدى", width: "العرض", height: "السمك",
    distance: "البعد", duration: "المدة", startDelay: "تأخير البدء",
}
const seconds = (v: number) => `${(v / TICKS_PER_SECOND).toFixed(2)} ث`

export function createCreator(root: HTMLElement, store: ReturnType<typeof createStore>, onChange: () => void) {
    let d = newDraft()
    let id: number | undefined
    let message = ""
    let updateFooter = () => {}
    root.dir = "rtl"

    const takenNames = () => store.list().filter(x => x.id !== id).map(x => x.spell.name)

    function chips<T>(parent: HTMLElement, options: [T, string][], current: T, pick: (v: T) => void) {
        const row = el("div", parent)
        row.className = "cr-chips"
        for (const [value, label] of options) {
            const b = el("button", row, label)
            b.classList.toggle("active", value === current)
            b.addEventListener("click", () => { pick(value); message = ""; render() })
        }
    }

    // لا يعيد الرسم أثناء السحب
    function slider(parent: HTMLElement, label: string, [min, max]: readonly [number, number], step: number,
        value: number, set: (v: number) => void, show: (v: number) => string = String) {
        const row = el("label", parent)
        row.className = "cr-row"
        el("span", row, label)
        const input = el("input", row)
        input.type = "range"
        input.min = String(min)
        input.max = String(max)
        input.step = String(step)
        input.value = String(value)
        const out = el("b", row, show(value))
        input.addEventListener("input", () => {
            const v = Number(input.value)
            set(v)
            out.textContent = show(v)
            updateFooter()
        })
    }

    function effectBox(parent: HTMLElement, list: SpellEffect[], e: SpellEffect, i: number) {
        const box = el("div", parent)
        box.className = "cr-box"
        chips(box, [["spawn", "مادة"], ["explode", "انفجار"]] as [SpellEffect["type"], string][], e.type, v => {
            if (v !== e.type) list[i] = v === "explode" ? { type: "explode", power: 6 } : newEffect()
        })
        if (e.type === "explode") {
            const boom = e
            slider(box, "القوة", LIMITS.power, 1, boom.power, v => { boom.power = v })
        } else {
            const s = e
            const options: [Element | undefined, string][] = [[undefined, "مثلها"], ...ELEMENTS.map(x => [x, ELEMENT_NAMES[x]] as [Element, string])]
            chips(box, options, s.element, v => { if (v) s.element = v; else delete s.element })
            slider(box, "الكمية", LIMITS.amount, 1, s.amount, v => { s.amount = v })
            if ((s.element ?? d.element) !== "lightning")
                slider(box, "التباعد", LIMITS.spread, 1, s.spread, v => { s.spread = v })
            slider(box, "الحرارة", LIMITS.heat, 50, s.heat ?? 0, v => { if (v) s.heat = v; else delete s.heat })
        }
        el("button", box, "إزالة التأثير").addEventListener("click", () => { list.splice(i, 1); render() })
    }

    function render() {
        root.replaceChildren()

        const loads = el("div", root)
        loads.className = "cr-chips"
        const fresh = el("button", loads, "جديدة")
        fresh.classList.toggle("active", id === undefined)
        fresh.addEventListener("click", () => { d = newDraft(); id = undefined; message = ""; render() })
        for (let i = 0; i < SLOTS; i++) {
            const spell = store.slot(i)
            const b = el("button", loads, spell?.name ?? "—")
            b.disabled = !spell
            b.classList.toggle("active", !!spell && store.slotId(i) === id)
            b.addEventListener("click", () => {
                if (!spell) return
                d = fromSpell(spell); id = store.slotId(i); message = ""; render()
            })
        }

        const cols = el("div", root)
        cols.className = "cr-cols"
        const shape = el("div", cols)
        chips(shape, ELEMENTS.map(x => [x, ELEMENT_NAMES[x]] as [Element, string]), d.element, v => { d.element = v })
        const forms = d.element === "lightning" ? (["beam"] as const) : (["projectile", "beam", "wall"] as const)
        chips(shape, forms.map(f => [f, FORM_NAMES[f]] as [typeof f, string]), formOf(d), v => { d.form = v })
                if (formOf(d) !== "wall" && d.element !== "lightning")
            chips(shape, MOTIONS.map(m => [m, MOTION_NAMES[m]] as [typeof m, string]), d.motion, v => { d.motion = v })
        for (const f of fields(d))
            slider(shape, FIELD_NAMES[f], LIMITS[f], f === "startDelay" ? 30 : 1, d[f], v => { d[f] = v },
                f === "startDelay" || f === "duration" ? seconds : String)

        const effects = el("div", cols)
        if (events(d).length === 0) el("p", effects, "جدار الأرض بلا تأثيرات")
        for (const event of events(d)) {
            const list = d[event]
            el("h4", effects, EVENT_NAMES[event])
            list.forEach((e, i) => effectBox(effects, list, e, i))
            if (list.length < MAX_EFFECTS)
                el("button", effects, "+ تأثير").addEventListener("click", () => { list.push(newEffect()); render() })
        }

        const footer = el("div", root)
        footer.className = "cr-footer"
        const name = el("input", footer)
        name.value = d.name
        name.placeholder = draftName({ ...d, name: "" }, takenNames())
        name.addEventListener("input", () => { d.name = name.value })
        const cost = el("b", footer)
        const save = el("button", footer, "احفظ")
        save.addEventListener("click", () => {
            try {
                const final = draftName(d, takenNames())
                id = store.save(toSpell(d, final), id)
                d.name = final
                message = "حُفظت"
                onChange()
            } catch (err) {
                message = String(err)
            }
            render()
        })
        if (id !== undefined) {
            let armed = false
            const remove = el("button", footer, "حذف")
            remove.addEventListener("click", () => {
                if (!armed) { armed = true; remove.textContent = "اضغط ثانية"; return }
                store.remove(id!)
                d = newDraft(); id = undefined; message = "حُذفت"
                onChange()
                render()
            })
        }
        el("span", footer, message)

        updateFooter = () => {
            const value = draftCost(d)
            cost.textContent = `الكلفة ${value} / ${MAX_MANA}`
            cost.classList.toggle("over", value > MAX_MANA)
            save.disabled = value > MAX_MANA
        }
        updateFooter()
    }

    return { render }
}