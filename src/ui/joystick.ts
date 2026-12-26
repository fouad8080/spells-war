import type { Dir } from "../sim/spells/cast"

const DEAD = 15 // سحبة أقصر من هذا = إلغاء
const MAX = 45  // أبعد ما يصله المقبض

// يقرر محورًا واحدًا. 0.414 = ظل 22.5 درجة، أي نصف القطاع
function toDir(v: number, other: number): Dir {
    if (Math.abs(v) <= Math.abs(other) * 0.414) return 0
    return v > 0 ? 1 : -1
}

type Handler = (dx: Dir, dy: Dir) => void


export function createJoystick(
        baseId: string, knobId: string,
        on: { move?: Handler; release?: Handler },
    ) {
    const base = document.getElementById(baseId)!
    const knob = document.getElementById(knobId)!
    let finger: number | null = null // الإصبع الذي نتتبعه
    let x = 0, y = 0                 // بعده عن المركز

    function track(e: PointerEvent) {
        const r = base.getBoundingClientRect()
        x = e.clientX - (r.left + r.width / 2)
        y = e.clientY - (r.top + r.height / 2)
        const len = Math.hypot(x, y)
        const k = len > MAX ? MAX / len : 1 // لا يخرج المقبض من الدائرة
        knob.style.transform = `translate(${x * k}px, ${y * k}px)`
        if (len > DEAD) on.move?.(toDir(x, y), toDir(y, x))
        else on.move?.(0, 0)
    }
    function reset() {
        finger = null
        knob.style.transform = ""
        on.move?.(0, 0)
    }

    base.addEventListener("pointerdown", e => {
        if (finger !== null) return
        finger = e.pointerId
        base.setPointerCapture(e.pointerId) // تابعه ولو خرج من الدائرة
        track(e)
        
    })
    base.addEventListener("pointermove", e => { if (e.pointerId === finger) track(e) })
    base.addEventListener("pointerup", e => {
        if (e.pointerId !== finger) return
        track(e)
        
        if (Math.hypot(x, y) > DEAD) on.release?.(toDir(x, y), toDir(y, x))
        reset()
    })
    base.addEventListener("pointercancel", reset)
}