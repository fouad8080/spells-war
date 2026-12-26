import { MAX_FUEL, MAX_MANA, type Player } from "../sim/player"

// ترجع دالة تحدّث الشريطين، وتُستدعى كل إطار
export function createHud(player: Player): () => void {
    const hud = document.createElement("div")
    hud.id = "hud"
    document.body.appendChild(hud)

    function bar(color: string, max: number, read: () => number) {
        const track = document.createElement("div") // الخلفية
        const fill = document.createElement("i")    // الجزء الملوّن
        fill.style.background = color
        track.appendChild(fill)
        hud.appendChild(track)
        let last = -1
        return () => {
            const v = read()
            if (v === last) return // لا نلمس الصفحة إن لم تتغير
            last = v
            fill.style.width = `${(v / max) * 100}%`
        }
    }

    const mana = bar("#3d9bff", MAX_MANA, () => player.mana)
    const fuel = bar("orange", MAX_FUEL, () => player.fuel)
    return () => { mana(); fuel() }
}