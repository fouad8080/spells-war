import { kind, material,kindOf, type materialid } from "../material";
import { bodystate } from "../body";
import type { World } from "../world";
import { playerAt ,STONE_MAX ,STONE_PER_DAMAGE} from "../player";

// مصفوفة زيارة دائمة: كل استعمال يأخذ رقمًا جديدًا، فلا نحتاج إلى تصفيرها أو حجزها
let marks = new Int32Array(0)
let stamp = 0
function newmark(world: World): number {
    if (marks.length !== world.cells.length) marks = new Int32Array(world.cells.length)
    return ++stamp
}
// هل تلمس القطعة جدارًا أو حد العالم؟ (getkind تُرجع walls خارج العالم)
function touchesWall(world:World,cells:number[]):boolean{
    for (const i of cells) {
        const x = i % world.width
        const y = Math.floor(i / world.width)
        if(world.getkind(x,y-1)===kind.walls || world.getkind(x,y+1)===kind.walls ||
           world.getkind(x-1,y)===kind.walls || world.getkind(x+1,y)===kind.walls) return true
    }
    return false
}

// أصغر رقم خلية في القطعة (حلقة، لا spread، حتى لا نخاف من القطع الكبيرة)
function smallest(cells:number[]):number{
    let m = cells[0]!
    for (const i of cells) if(i < m) m = i
    return m
}

export function rebuild(world: World, id: number) {
    const group = world.groups[id]
    if (!group) return
    const mark = newmark(world)
    const pieces: number[][] = []

    for (const i of group.cells)
        if (world.groupid[i] === id && marks[i] !== mark)
            pieces.push(fill(world, i, j => world.groupid[j] === id, marks, mark))

    if (pieces.length === 0) { world.removegroup(id); return }

    // أصغر خلية لكل قطعة تُحسب مرة واحدة، لا عند كل مقارنة
    const low = new Map(pieces.map(p => [p, smallest(p)]))
    pieces.sort((a, b) => low.get(a)! - low.get(b)!)

    const first = pieces[0]!
    const fe = edges(world, first)
    group.cells = first
    group.top = fe.top
    group.bottom = fe.bottom
    group.anchored = touchesWall(world, first)
    group.dirty = false

    for (let k = 1; k < pieces.length; k++) {
        const p = pieces[k]!
        const pe = edges(world, p)
        world.creategroup(p, touchesWall(world, p), pe.top, pe.bottom, false)
    }
}

// cells: فهارس داخل العالم، و mat مادة صلبة
export function placesolid(world: World, cells: number[], mat: materialid) {
    for (const i of cells) world.set(i % world.width, Math.floor(i / world.width), mat)
    world.creategroup(cells, false, [], [], true)
}


// يعيد حساب كل المجموعات المعلَّمة، مرة واحدة في الخطوة
export function rebuilddirty(world:World){
    const n = world.groups.length      // نثبّت العدد: المجموعات الجديدة dirty عندها false أصلًا
    for (let id = 1; id < n; id++) {
        if(world.groups[id]?.dirty) rebuild(world,id)
    }
}

export function fill(world: World, start: number, match: (i: number) => boolean,
    visited: Uint8Array | Int32Array, mark = 1): number[] {
    const w = world.width
    const cells: number[] = []
    const stack: number[] = [start]
    visited[start] = mark

    const visit = (j: number) => {
        if (visited[j] !== mark && match(j)) {
            visited[j] = mark
            stack.push(j)
        }
    }

    while (stack.length > 0) {
        const i = stack.pop()!
        cells.push(i)
        const x = i % w
        const y = Math.floor(i / w)
        if (y > 0) visit(i - w)
        if (y + 1 < world.height) visit(i + w)
        if (x > 0) visit(i - 1)
        if (x + 1 < w) visit(i + 1)
    }
    return cells
}




function edges(world: World, cells: number[]): { top: number[], bottom: number[] } {
    const mark = newmark(world)
    for (const i of cells) marks[i] = mark
    const top: number[] = []
    const bottom: number[] = []
    for (const i of cells) {
        if (marks[i - world.width] !== mark) top.push(i)
        if (marks[i + world.width] !== mark) bottom.push(i)
    }
    return { top, bottom }
}

export function buildgroups(world: World) {
    const visited = new Uint8Array(world.width * world.height)

    for (let i = 0; i < world.cells.length; i++) {
        const mat = world.cells[i] as materialid
        if (kindOf[mat] !== kind.solid || visited[i] === 1) continue

        const cells = fill(world, i, j => world.cells[j] === mat, visited)
        const { top, bottom } = edges(world, cells)
        world.creategroup(cells, touchesWall(world, cells), top, bottom, false)
    }
}

// خطوة واحدة لمجموعة واحدة: تنزل خلية إن كان كل ما تحت حافتها السفلية فراغًا أو سائلًا
export function solidstep(world:World,id:number){
    const g = world.groups[id]
    if(!g || g.anchored) return
    const w = world.width

    // 1) فحص ما تحت الحافة السفلية، وتسجيل مواضع الماء المُزاح
    let wallhit = false
    let blocked = false
    const watertargets:number[] = []
    const liquids: materialid[] = []
    const floats = world.cells[g.cells[0]!] === material.ice
    for (const b of g.bottom) {
        const k = world.getkind(b % w, Math.floor(b / w) + 1)
        if(k === kind.walls) wallhit = true
        else if(k === kind.liquid && !floats){
            let t = b
            while(world.groupid[t - w] === id) t -= w   // أعلى خلية في عمودها
            watertargets.push(t)
            liquids.push(world.get(b % w, Math.floor(b / w) + 1) as materialid) 
        }
        else if(k !== kind.none) blocked = true
    }
    if(wallhit){ g.anchored = true; g.state = bodystate.settled; g.hit = undefined; return }
    if(blocked){ g.state = bodystate.settled; g.hit = undefined; return }
    g.state = bodystate.falling
    
    for (const b of g.bottom) {
        let t = b
        while (world.groupid[t - w] === id) t -= w   // أعلى خلية في العمود
        const below = world.temp[b + w]!
        for (let i = b; i >= t; i -= w) {
            world.temp[i + w] = world.temp[i]!
            world.markheat(i + w)
        }
        world.temp[t] = below
        world.markheat(t)
    }
    const heat = g.cells.map(i => world.burning[i]!)
    // 2) نصفّر رقم المجموعة للحافة العليا أولًا، حتى لا تظنها set إزالة من الخارج
    for (const t of g.top) world.groupid[t] = 0

    // بعد g.state = bodystate.falling مباشرة
    

    // في آخر الدالة، بعد تحديث الفهارس
    


    // 3) الكتابة على الحواف فقط
    const mat = world.get(g.cells[0]! % w, Math.floor(g.cells[0]! / w)) as materialid
    for (const t of g.top) world.set(t % w, Math.floor(t / w), material.empty)
    for (const b of g.bottom) world.set(b % w, Math.floor(b / w) + 1, mat)
    watertargets.forEach((t, i) => world.set(t % w, Math.floor(t / w), liquids[i]!))

    // 4) رقم المجموعة للحافة السفلى الجديدة بعد الكتابة (سطر التصفير القديم يُحذف من هنا)
    for (const b of g.bottom) world.groupid[b + w] = id

            // 4) تحديث الفهارس حسابيًا بلا set
    for (let k = 0; k < g.cells.length; k++) g.cells[k]! += w
    for (let k = 0; k < g.top.length; k++) g.top[k]! += w
    for (let k = 0; k < g.bottom.length; k++) g.bottom[k]! += w
    for (let k = 0; k < g.cells.length; k++) world.burning[g.cells[k]!] = heat[k]!

    // 5) الحجر الساقط يضر كل لاعب مرة
    if (mat !== material.stone) return
    for (const b of g.bottom) {
        const p = playerAt(world, b % w, Math.floor(b / w))
        if (!p) continue
        g.hit ??= new Set()
        if (g.hit.has(p)) continue
        g.hit.add(p)
        p.damage(Math.min(STONE_MAX, Math.floor(g.cells.length / STONE_PER_DAMAGE)))
    }
}

// يعالج كل المجموعات غير المُرسَّاة، الأسفل أولًا (ترتيب حتمي)
export function solidstepall(world:World){
    const ids:number[] = []
    const lowest = new Map<number,number>()
    for (const g of world.groups) {
        if(!g || g.anchored) continue
        let m = 0
        for (const b of g.bottom) if(b > m) m = b
        ids.push(g.id)
        lowest.set(g.id, m)
    }
    ids.sort((a,b)=> (lowest.get(b)! - lowest.get(a)!) || (a - b))
    for (const id of ids) solidstep(world,id)
}