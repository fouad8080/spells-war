import { material } from "../material"
import { World } from "../world"


export function cleargaz(world: World,tick:number) : void{
    const GAS_DECAY_EVERY =10;
    if (tick % GAS_DECAY_EVERY !== 7) return
    const g = world.firstgascells;
    const t = world.gastype;
    const amount =1;
    for (let i = 0; i < world.firstgascells.length; i++) {
            if(g[i]>0){
                g[i] = g[i] > amount ? g[i] - amount : 0;
                if(g[i]===0) t[i]=0
            }
    }
}
// يحسب تدفق زوج واحد (a, b) من الحالة القديمة ويكتب النتيجة في النسخة الجديدة
  function gasflow(world: World, ax: number, ay: number, bx: number, by: number): void {
    // خارج الحدود تعيد get جدارًا، فينعكس الغاز دون شرط إضافي
    if (world.get(ax, ay) !== material.empty || world.get(bx, by) !== material.empty) return

    const w = world.width
    const a = ay * w + ax
    const b = by * w + bx
    const ca = world.firstgascells[a] as number   // القديمة
    const cb = world.firstgascells[b] as number

    const flow = Math.abs(ca - cb) >> 2           // ربع الفرق (عدد صحيح)
    if (flow === 0) return

    const from = ca > cb ? a : b                  // الأكبر تعطي
    const to = ca > cb ? b : a                    // الأصغر تأخذ
    const next = world.secendgascells
    next[from] = (next[from] as number) - flow
    next[to] = (next[to] as number) + flow
    
    if(world.gastype[to] === 0) world.gastype[to] = world.gastype[from]

    world.wake(world.chunkid(ax, ay))             // تدفق: أيقظ القطعتين فقط
    world.wake(world.chunkid(bx, by))
}

// مرور واحد على العالم كله: يقرأ من firstgascells ويكتب في secendgascells ثم ينسخ
export function gasstep(world: World): void {
    
    const cw = world.chunkwidth
    const ch = world.chunkheight
    const perRow = world.chunksPerRow
    const total = perRow * world.chunksPercol

    // لقطة لحالة اليقظة في بداية الخطوة، لأن gasflow توقظ قطعًا أثناء الحساب
    const awake: boolean[] = []
    let any = false
    for (let c = 0; c < total; c++) {
        const a = !world.issleep(c)
        awake.push(a)
        if (a) any = true
    }
    if (!any) return                               // كل القطع نائمة: لا عمل ولا نسخ

    const next = world.secendgascells
    next.set(world.firstgascells)

    for (let cy = 0; cy < world.chunksPercol; cy++) {
        for (let cx = 0; cx < perRow; cx++) {
            const c = cy * perRow + cx
            if (!awake[c]) continue

            const x0 = cx * cw
            const y0 = cy * ch

            // أزواج داخل القطعة (ومنها الأزواج نحو يمينها وأسفلها)
            for (let y = y0; y < y0 + ch; y++) {
                for (let x = x0; x < x0 + cw; x++) {
                    if (world.get(x, y) !== material.empty && world.getgastype(x, y) !== 0) continue
                    gasflow(world, x, y, x + 1, y)
                    gasflow(world, x, y, x, y + 1)
                }
            }

            // الزوج الذي تملكه خلية في قطعة نائمة على يسار هذه القطعة
            if (cx > 0 && !awake[c - 1]) {
                for (let y = y0; y < y0 + ch; y++) {
                    if (world.get(x0 - 1, y) === material.empty) gasflow(world, x0 - 1, y, x0, y)
                }
            }
            // وعلى أعلاها
            if (cy > 0 && !awake[c - perRow]) {
                for (let x = x0; x < x0 + cw; x++) {
                    if (world.get(x, y0 - 1) === material.empty) gasflow(world, x, y0 - 1, x, y0)
                }
            }
        }
    }
    world.firstgascells.set(next)
}