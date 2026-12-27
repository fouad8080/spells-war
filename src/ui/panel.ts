import { SLOTS, type createStore } from "./store"
import { createCreator } from "./creator"

const FORMS = { projectile: "قذيفة", beam: "شعاع", wall: "جدار" }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = "") {
    const e = document.createElement(tag)
    e.textContent = text
    parent.appendChild(e)
    return e
}

export function createPanel(store: ReturnType<typeof createStore>, onChange: () => void) {
    const openButton = el("button", document.body, "☰")
    openButton.id = "panel-open"

    const panel = el("div", document.body)
    panel.id = "panel"
    panel.hidden = true

    const tabs = el("div", panel)
    tabs.className = "panel-tabs"
    const assignTab = el("button", tabs, "وضع")
    const createTab = el("button", tabs, "إنشاء")
    const closeButton = el("button", tabs, "✕")

    const assign = el("div", panel)
    assign.className = "panel-assign"
    const slots = el("div", assign)
    slots.className = "panel-slots"
    const hint = el("p", assign)
    hint.className = "panel-hint"
    const list = el("div", assign)
    list.className = "panel-list"

    const create = el("div", panel)
    create.className = "cr"
    const creator = createCreator(create, store, onChange)

    let picked: number | undefined

    function render() {
        slots.replaceChildren()
        for (let i = 0; i < SLOTS; i++) {
            const spell = store.slot(i)
            const b = el("button", slots)
            b.className = "slot"
            b.dataset.element = spell?.element ?? ""
            el("small", b, `خانة ${i + 1}`)
            el("b", b, spell?.name ?? "فارغة")
            b.addEventListener("click", () => {
                if (picked === undefined) return
                store.setSlot(i, picked)
                onChange()
                render()
            })
        }
        slots.classList.toggle("ready", picked !== undefined)
        hint.textContent = picked === undefined ? "اختر تعويذة" : "اضغط الخانة التي تريدها"
        list.replaceChildren()
        for (const { id, spell } of store.list()) {
            const b = el("button", list)
            b.className = "card"
            b.dataset.element = spell.element
            b.classList.toggle("active", id === picked)
            el("b", b, spell.name)
            el("small", b, `${FORMS[spell.form]}، الكلفة ${spell.castTime}`)
            b.addEventListener("click", () => { picked = id; render() })
        }
    }

    function show(tab: "assign" | "create") {
        assign.hidden = tab !== "assign"
        create.hidden = tab !== "create"
        assignTab.classList.toggle("active", tab === "assign")
        createTab.classList.toggle("active", tab === "create")
    }

    openButton.addEventListener("click", () => { panel.hidden = false; show("assign"); render() })
    closeButton.addEventListener("click", () => { panel.hidden = true })
    assignTab.addEventListener("click", () => { show("assign"); render() })
    createTab.addEventListener("click", () => { show("create"); creator.render() })
}
