import type { Spell } from "../sim/spells/spell"

// ترجع دالة تعطيك التعويذة المحددة الآن
export function createSpellbar(spells: Spell[]): () => Spell {
    const bar = document.getElementById("spellbar") as HTMLElement
    let selected = 0

    const buttons = spells.map((spell, i) => {
        const b = document.createElement("button")
        b.textContent = spell.name
        b.addEventListener("pointerdown", () => { selected = i; mark() })
        bar.appendChild(b)
        return b
    })

    // يلوّن المحدد فقط
    function mark() {
        buttons.forEach((b, i) => b.classList.toggle("active", i === selected))
    }
    mark()
    return () => spells[selected]!
}