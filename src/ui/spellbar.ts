import type { Spell } from "../sim/spells/spell"
import { SLOTS } from "./store"

export function createSpellbar(slot: (i: number) => Spell | undefined) {
    const bar = document.getElementById("spellbar") as HTMLElement
    let selected = 0
    let cache: (Spell | undefined)[] = []

    const buttons = Array.from({ length: SLOTS }, (_, i) => {
        const b = document.createElement("button")
        b.addEventListener("pointerdown", () => { selected = i; mark() })
        bar.appendChild(b)
        return b
    })

    function mark() {
        buttons.forEach((b, i) => b.classList.toggle("active", i === selected))
    }
    // تُستدعى بعد تغيير الخانات
    function refresh() {
        cache = buttons.map((b, i) => {
            const spell = slot(i)
            b.textContent = spell?.name ?? "—"
            return spell
        })
        mark()
    }
    refresh()
    return { current: () => cache[selected], refresh }
}