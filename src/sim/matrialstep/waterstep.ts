import { material } from "../material"
import { World } from "../world"



const frane = 400

// أبعد خلية فارغة على صف الخلية في الاتجاه dir (حتى frane)، وتتوقف عند أول عائق.
// تعيد cellx إن لم تجد شيئًا.
function chekingvoid(world: World, cellx: number, celly: number, dir: number): number {
    let steps = cellx
    for (let i = cellx + dir; world.get(i, celly) === material.empty && Math.abs(i - cellx) <= frane; i += dir) steps = i
    return steps
}

// أول خلية على الطريق (حتى frane) يكون تحتها فراغ، بشرط أن كل خلية قبلها على الصف فارغة.
// أي: مكان سأسقط فيه. تعيد cellx إن لم تجد.
function chekingdownvoid(world: World, cellx: number, celly: number, dir: number): number {
    for (let i = cellx + dir; world.get(i, celly) === material.empty && Math.abs(i - cellx) <= frane; i += dir) {
        if (world.get(i, celly + 1) === material.empty) return i
    }
    return cellx
}

// محاولة حركة أفقية واحدة في الاتجاه dir. تعيد true إن تحركت الخلية.
// المضغوطة (فوقها ماء) تذهب إلى أبعد خلية فارغة، وغير المضغوطة تذهب فقط إلى مكان تسقط فيه.
function flow(world: World, x: number, y: number, first: number, pressured: boolean): void {
    // 1) السفلي أولًا، في الجهتين (x تعني: لم أجد)
    const a = chekingdownvoid(world, x, y, first)
    const b = chekingdownvoid(world, x, y, -first)
    let target = a
    if (b !== x && (a === x || Math.abs(b - x) < Math.abs(a - x))) target = b

    // 2) الجانبي ثانيًا، للمضغوطة فقط
    if (target === x && pressured) {
        target = chekingvoid(world, x, y, first)
        if (target === x) target = chekingvoid(world, x, y, -first)
    }

    if (target !== x) world.move(x, y, target, y)
}

const LAVA_DELAY = 4

export function liqudestep(world: World, x: number, y: number, tick: number): void {
    let turn = tick
    if (world.get(x, y) === material.lava) {
        if (tick % LAVA_DELAY !== 0) {
            world.wake(world.chunkid(x, y)) // حتى لا تنام وهي تنتظر دورها
            return
        }
        turn = tick / LAVA_DELAY // وإلا كان tick زوجيًا دائمًا
    }

    // 1) سقوط عمودي
    if (world.get(x, y + 1) === material.empty) {
        world.move(x, y, x, y + 1)
        return
    }

    // 2) انزلاق قطري (قبل الأفقي)
    const right = world.get(x + 1, y + 1) === material.empty
    const left = world.get(x - 1, y + 1) === material.empty
    if (right && left) {
        world.move(x, y, (x + turn) % 2 === 1 ? x + 1 : x - 1, y + 1)
        return
    }
    if (right) {
        world.move(x, y, x + 1, y + 1)
        return
    }
    if (left) {
        world.move(x, y, x - 1, y + 1)
        return
    }

    // 3) أفقي: حركة واحدة على الأكثر في الخطوة
    const pressured = world.get(x, y - 1) === material.water
    const first = (x + turn) % 2 === 1 ? 1 : -1
    flow(world, x, y, first, pressured)
}