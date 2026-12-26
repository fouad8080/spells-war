import { AMBIENT, type World } from "./world"
import { materialinfo } from "./materialinfo"
import type { materialid } from "./material"
import { material } from "./material"
import { placesolid } from "./matrialstep/solidstep"



let buf = new Int16Array(0)

export function heatstep(world: World, tick: number) {
    const turn = Math.floor(tick / 4)
    // ربع القطع في كل tick
    for (let c = tick % 4; c < world.hot.length; c += 4)
        if (world.hot[c]) updatechunk(world, c, turn)
}

function updatechunk(world: World, c: number, turn: number) {
    const { temp, cells, hot, width: w, height: h, chunkwidth: cw, chunkheight: ch, chunksPerRow: cols } = world
    const cx = c % cols, cy = Math.floor(c / cols)
    if (buf.length !== cw * ch) buf = new Int16Array(cw * ch)

    // 1. احسب في buf، حتى لا يؤثر ترتيب المرور
    let k = 0
    for (let y = cy * ch; y < (cy + 1) * ch; y++)
        for (let x = cx * cw; x < (cx + 1) * cw; x++) {
            const i = y * w + x, t = temp[i]!
            let next = t
            if (turn % materialinfo[cells[i] as materialid].heatSlow === 0) {
                // خارج الحافة = حرارة الخلية نفسها (معزولة)
                const sum = (x > 0 ? temp[i - 1]! : t) + (x < w - 1 ? temp[i + 1]! : t)
                    + (y > 0 ? temp[i - w]! : t) + (y < h - 1 ? temp[i + w]! : t)
                next += Math.trunc((sum - 4 * t) / 8) // نصف المسافة إلى متوسط الجيران
            }
            if (next > AMBIENT) next--
            else if (next < AMBIENT) next++
            buf[k++] = next
        }

    // 2. انسخ النتيجة، ولاحظ أي حافة ما زالت حارة أو باردة
        let warm = false, left = false, right = false, up = false, down = false
    const ice: number[] = [], rock: number[] = []
    k = 0
    for (let dy = 0; dy < ch; dy++)
        for (let dx = 0; dx < cw; dx++) {
            const v = buf[k++]!
            const i = (cy * ch + dy) * w + cx * cw + dx
            temp[i] = v
            transition(world, i, v, ice, rock) // قبل continue، فالجليد قد يذوب عند 20
            if (v === AMBIENT) continue
            warm = true
            if (dx === 0) left = true
            if (dx === cw - 1) right = true
            if (dy === 0) up = true
            if (dy === ch - 1) down = true
        }
    // دفعة واحدة، و rebuild يقسمها إلى قطع متصلة
    if (ice.length) placesolid(world, ice, material.ice)
    if (rock.length) placesolid(world, rock, material.stone)
    hot[c] = warm ? 1 : 0
    if (left && cx > 0) hot[c - 1] = 1
    if (right && cx < cols - 1) hot[c + 1] = 1
    if (up && cy > 0) hot[c - cols] = 1
    if (down && cy < world.chunksPercol - 1) hot[c + cols] = 1
}
const BOIL_COST = 80
const MELTED_TEMP = 1 // فوق 0 حتى لا يتجمد من جديد فورًا

function transition(world: World, i: number, t: number, ice: number[], rock: number[]) {
    const x = i % world.width, y = Math.floor(i / world.width)
    const m = world.cells[i]
    if (m === material.water) {
        if (t <= 0) ice.push(i)
        else if (t >= 100) {
            world.set(x, y, material.empty)
            world.setgas(x, y, 200, material.steam)
            world.settemp(x, y, t - BOIL_COST) // التبخر يصرف حرارة
        }
    }
    else if (m === material.ice && t > 5) {
        world.set(x, y, material.water)
        world.settemp(x, y, MELTED_TEMP) // الذوبان يصرف حرارة
    }
    else if (m === material.stone && t >= 1000) world.set(x, y, material.lava)
    else if (m === material.lava && t < 700) rock.push(i)
}