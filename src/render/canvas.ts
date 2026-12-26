import { palette } from "./palette";
import { World } from "../sim/world";
import { material, type materialid } from "../sim/material";
import { PH,PW } from "../sim/player";
import { BEAM_FADE, type Cast } from "../sim/spells/cast";


// هاش صحيح: (x, y) ← عدد 32 بت. الموضع نفسه يعطي الناتج نفسه دائمًا (لا عشوائية)
function hash(x: number, y: number): number {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return (h ^ (h >>> 16)) >>> 0
}

// ضجيج من -128 إلى 127 لموضع معيّن
function noise(x: number, y: number): number {
    return (hash(x, y) & 255) - 128
}

// مدى التفاوت لكل مادة: 0 = بلا تنويع، وإلا يُضاف ±القيمة تقريبًا إلى قنوات اللون
const variation = new Uint8Array(256)



variation[material.stone] = 14
variation[material.sand] = 12     // قيمة افتراضية مني
variation[material.water] = 10     // أخف، لأن الماء يبدو أنظف بتنويع قليل
variation[material.wood]=20
variation[material.waterwall] = 10
variation[material.lava] = 16

const MAXSPARKS = 200
const fire: [number, number, number][] = [
    [255, 220, 80], [255, 150, 30], [235, 90, 20], [180, 45, 15],
]

export class Renderer {
    private readonly canvas : HTMLCanvasElement
    private readonly ctx : CanvasRenderingContext2D 
    private readonly imagedata : ImageData 
    private readonly world:World
    private readonly shade : Int8Array      // ظل كل خلية، يُحسب مرة واحدة
    private readonly sx = new Float32Array(MAXSPARKS)
    private readonly sy = new Float32Array(MAXSPARKS)
    private readonly life = new Uint8Array(MAXSPARKS)
    private nextspark = 0
    private lasttick = 0


    constructor(world:World){
        this.world = world
        this.canvas = document.getElementById("pixel") as HTMLCanvasElement;

        this.canvas.width = world.width;
        this.canvas.height = world.height;

        const fit = () => {
            // الأصغر من النسبتين، كي لا يخرج شيء من الشاشة
            const scale = Math.min(innerWidth / world.width, innerHeight / world.height)
            this.canvas.style.width = `${Math.floor(world.width * scale)}px`
            this.canvas.style.height = `${Math.floor(world.height * scale)}px`
        }
        fit()
        addEventListener("resize", fit) // عند تدوير الهاتف

        
        const ctx = this.canvas.getContext("2d");
        
        if (!ctx) {
            throw new Error("Unable to get the 2D canvas context");
        }
        
        this.ctx = ctx
        this.imagedata = this.ctx.createImageData(world.width,world.height)
        ctx.imageSmoothingEnabled = false

        // نبني الظلال: ثلث ناعم + ثلثان خشن (بقع 4×4)
        this.shade = new Int8Array(world.width * world.height)
        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                const fine = noise(x, y)
                const coarse = noise(x >> 0, y >> 0)
                this.shade[y * world.width + x] = ((fine + coarse * 2) / 3) | 0
            }
        }
    }
    private drawPlayers() {
        for (const p of this.world.players)
            for (let dy = 0; dy < PH; dy++)
                for (let dx = 0; dx < PW; dx++) {
                    const i = ((p.y + dy) * this.world.width + p.x + dx) * 4
                    this.imagedata.data.set([255, 0, 200, 255], i)
                }
    }
    
    render(tick: number) {
        
        const w = this.world.width
        const steps = Math.min(6, tick - this.lasttick)
        this.lasttick = tick
        const gas = this.world.firstgascells
        for (let i = 0; i < this.world.cells.length; i++) {
            const p = i * 4
            const id = this.world.cells[i] as materialid
            const c = palette(id)
            let r = c[0], g = c[1], b = c[2]

            // تنويع اللون: يُطبَّق على المواد التي مداها أكبر من صفر فقط
            const amp = variation[id] as number
            if (amp > 0) {
                const s = (this.shade[i]! * amp) >> 7     // نحو ±amp
                r += s
                g += s
                b += s
            }

            
            
            if (this.world.burning[i] !== 0) {
                const f = fire[hash(i, tick >> 2) & 3]!
                r = f[0]; g = f[1]; b = f[2]

                if (steps > 0 && i >= w && this.world.cells[i - w] === material.empty && Math.random() < 0.02) {
                    const k = this.nextspark
                    this.nextspark = (k + 1) % MAXSPARKS
                    this.sx[k] = i % w
                    this.sy[k] = Math.floor(i / w) - 1
                    this.life[k] = 20 + Math.floor(Math.random() * 25)
                }
            }
            const a = gas[i] as number          // كمية الغاز 0..255
            
            if (a > 0) {
                const gascolor = palette(this.world.gastype[i] as materialid)
                // مزج: لون + (لون الغاز - لون) * كمية/256 (إزاحة بدل القسمة)
                r += ((gascolor[0]  - r) * a) >> 8
                g += ((gascolor[1] - g) * a) >> 8
                b += ((gascolor[2] - b) * a) >> 8
            }

            

            this.imagedata.data[p] = r
            this.imagedata.data[p + 1] = g
            this.imagedata.data[p + 2] = b
            this.imagedata.data[p + 3] = 255
        }
        for (let k = 0; k < MAXSPARKS; k++) {
            for (let s = 0; s < steps && this.life[k]! > 0; s++) {
                this.life[k]!--
                this.sy[k]! -= 0.4
                this.sx[k]! += (Math.random() - 0.5) * 0.8
            }
            const left = this.life[k]!
            if (left === 0) continue
            const x = Math.round(this.sx[k]!)
            const y = Math.round(this.sy[k]!)
            if (this.world.get(x, y) !== material.empty) continue
            const c = fire[left > 28 ? 0 : left > 14 ? 1 : 3]!
            const p = (y * w + x) * 4
            this.imagedata.data[p] = c[0]
            this.imagedata.data[p + 1] = c[1]
            this.imagedata.data[p + 2] = c[2]
        }
        this.drawCasts()
        this.drawPlayers()
        this.ctx.putImageData(this.imagedata, 0, 0)
    }
    private drawCasts() {
        const W = this.world.width, H = this.world.height
        for (const c of this.world.casts) {
            const s = c.spell
            if (s.form === "wall") continue // لم يُنفذ بعد
            if (c.fade > 0) { this.drawBeam(c); continue } // أصاب: ارسم الخط
            // الكثافة: الأكبر بين خلايا الاصطدام وخلايا انتهاء المدى
            const sum = (list: { amount: number }[]) => list.reduce((t, e) => t + e.amount, 0)
            const amount = Math.max(sum(s.on.impact), sum(s.on.expire))
            const full = Math.max(3, Math.min(20, Math.floor(Math.sqrt(amount))))

            // التقدم في الإنشاء من 0 إلى 1
            const elapsed = s.castTime + s.startDelay - c.wait
            const progress = s.castTime > 0 ? Math.min(1, elapsed / s.castTime) : 1
            const size = Math.max(1, Math.round(full * progress))

            const base = palette(s.element === "fire" ? material.flame : material.water)
            const r = size >> 1
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (dx * dx + dy * dy > r * r + r) continue // خارج الدائرة
                    const x = c.x + dx, y = c.y + dy
                    if (x < 0 || x >= W || y < 0 || y >= H) continue
                    const p = (y * W + x) * 4
                    this.imagedata.data[p] = base[0] + 60
                    this.imagedata.data[p + 1] = base[1] + 60
                    this.imagedata.data[p + 2] = base[2] + 60
                }
            }
        }
    }
        // مربع صغير نصف قطره r، مع تجاهل ما خرج من العالم
    private square(cx: number, cy: number, r: number, red: number, green: number, blue: number) {
        const W = this.world.width, H = this.world.height
        for (let y = cy - r; y <= cy + r; y++)
            for (let x = cx - r; x <= cx + r; x++) {
                if (x < 0 || x >= W || y < 0 || y >= H) continue
                this.imagedata.data.set([red, green, blue, 255], (y * W + x) * 4)
            }
    }

    private drawBeam(c: Cast) {
        const [r, g, b] = palette(c.spell.element === "fire" ? material.flame : material.water)
        const edge = Math.ceil((c.fade * 3) / BEAM_FADE) // 3 ثم 2 ثم 1
        const n = Math.max(Math.abs(c.x - c.sx), Math.abs(c.y - c.sy))

        // الحافة أولًا بلون العنصر
        for (let k = 0; k <= n; k++)
            this.square(c.sx + c.dx * k, c.sy + c.dy * k, edge, r, g, b)
        // ثم القلب الساطع فوقها (المصفوفة تقصّ ما فوق 255)
        for (let k = 0; k <= n; k++)
            this.square(c.sx + c.dx * k, c.sy + c.dy * k, edge >> 1, r + 170, g + 170, b + 170)
    }
}
