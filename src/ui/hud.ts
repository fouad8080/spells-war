import { MAX_FUEL, MAX_MANA,MAX_HP, type Player } from "../sim/player"
import { World } from "../sim/world"
// ترجع دالة تحدّث الشريطين، وتُستدعى كل إطار
export function createHud(world: World, player: Player, enemy: Player): () => void {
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

    const hp = bar("#e5484d", MAX_HP, () => player.hp)
    const mana = bar("#3d9bff", MAX_MANA, () => player.mana)
    const fuel = bar("orange", MAX_FUEL, () => player.fuel)
    const enemyHp = bar("#a855f7", MAX_HP, () => enemy.hp)
        const msg = document.createElement("div")
    msg.style.cssText = "position:fixed;top:35%;left:0;right:0;text-align:center;font:bold 32px sans-serif;color:white;text-shadow:0 0 4px black;pointer-events:none;z-index:20"
    document.body.appendChild(msg)
    return () => {
        hp(); mana(); fuel(); enemyHp()
        const text = world.restartIn === 0 ? ""
            : world.winner === player ? "فزت!" : world.winner === enemy ? "خسرت" : "تعادل"
        if (msg.textContent !== text) msg.textContent = text
    }

}