import { palette } from "./palette";
import { World } from "../sim/world";
import { material, type materialid } from "../sim/material";
import { PH,PW } from "../sim/player";
import { BEAM_FADE, BOLT_FADE, type Cast } from "../sim/spells/cast";
import { type Element } from "../sim/spells/spell";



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

const MAXSPARKS = 300
// أنواع الشرارة
const FIRE_SPARK = 0, ZAP_SPARK = 1, DROP_SPARK = 2

const fire: [number, number, number][] = [
    [255, 220, 80], [255, 150, 30], [235, 90, 20], [180, 45, 15],
]
const elementColor: Record<Element, [number, number, number]> = {
    water: [40, 90, 220], fire: [255, 150, 30], earth: [122, 122, 130], lightning: [235, 70, 150],
}
export class Renderer {
    private readonly canvas : HTMLCanvasElement
    private readonly ctx : CanvasRenderingContext2D 
    private readonly imagedata : ImageData 
    private readonly world:World
    private readonly shade : Int8Array      // ظل كل خلية، يُحسب مرة واحدة
    private readonly sx = new Float32Array(MAXSPARKS)
    private readonly sy = new Float32Array(MAXSPARKS)
    private readonly life = new Uint8Array(MAXSPARKS)
    private readonly vx = new Float32Array(MAXSPARKS)
    private readonly vy = new Float32Array(MAXSPARKS)
    private readonly type = new Uint8Array(MAXSPARKS)
    private readonly watercasts = new Set<Cast>()   // لنعرف متى اصطدمت
    private readonly splashed = new WeakSet<Cast>() // حتى لا يتكرر رذاذ الشعاع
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
    private drawPlayers(tick: number) {
        for (const p of this.world.players) {
            const flash = p.shock > 0 && (tick & 4) !== 0
            const color = flash ? [255, 225, 240, 255] : [255, 0, 200, 255]
            for (let dy = 0; dy < PH; dy++)
                for (let dx = 0; dx < PW; dx++) {
                    const i = ((p.y + dy) * this.world.width + p.x + dx) * 4
                    this.imagedata.data.set(color, i)
                }
        }
    }
    private spark(x: number, y: number, type: number) {
        const k = this.nextspark
        this.nextspark = (k + 1) % MAXSPARKS
        this.sx[k] = x; this.sy[k] = y; this.type[k] = type
        const rx = Math.random() - 0.5
        if (type === ZAP_SPARK) {          // سريعة وقصيرة في كل اتجاه
            this.vx[k] = rx * 3; this.vy[k] = (Math.random() - 0.5) * 3
            this.life[k] = 4 + Math.floor(Math.random() * 7)
        } else if (type === DROP_SPARK) {  // قطرة تقفز ثم تسقط
            this.vx[k] = rx * 1.6; this.vy[k] = -(0.5 + Math.random() * 1.2)
            this.life[k] = 15 + Math.floor(Math.random() * 15)
        } else {                           // نار تصعد
            this.vx[k] = 0; this.vy[k] = -0.4
            this.life[k] = 20 + Math.floor(Math.random() * 25)
        }
    }

    private splashes() {
        const alive = new Set(this.world.casts)
        const burst = (c: Cast) => { for (let n = 0; n < 25; n++) this.spark(c.x, c.y, DROP_SPARK) }
        for (const c of alive) {
            if (c.spell.element !== "water" || c.spell.form === "wall") continue
            if (c.spell.form === "projectile") this.watercasts.add(c)
            else if (c.fade > 0 && !this.splashed.has(c)) { this.splashed.add(c); burst(c) }
        }
        for (const c of this.watercasts) {
            if (alive.has(c)) continue
            if (c.wait === 0) burst(c) // الملغاة أثناء الإنشاء لا ترش
            this.watercasts.delete(c)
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

            const amp = variation[id] as number
            if (amp > 0) {
                const s = (this.shade[i]! * amp) >> 7
                r += s; g += s; b += s
            }
            const open = steps > 0 && i >= w && this.world.cells[i - w] === material.empty

            if (this.world.burning[i] !== 0) {
                const f = fire[hash(i, tick >> 2) & 3]!
                r = f[0]; g = f[1]; b = f[2]
                if (open && Math.random() < 0.02) this.spark(i % w, Math.floor(i / w) - 1, FIRE_SPARK)
            }
            if (this.world.charge[i] !== 0) { // ماء مكهرب: وميض وشرارات
                const h = hash(i, tick >> 2) & 15
                if (h === 0) { r = 255; g = 225; b = 240 }
                else if (h < 4) { r = 235; g = 70; b = 150 }
                if (open && Math.random() < 0.03) this.spark(i % w, Math.floor(i / w) - 1, ZAP_SPARK)
            }
            const a = gas[i] as number
            if (a > 0) {
                const gascolor = palette(this.world.gastype[i] as materialid)
                r += ((gascolor[0] - r) * a) >> 8
                g += ((gascolor[1] - g) * a) >> 8
                b += ((gascolor[2] - b) * a) >> 8
            }
            this.imagedata.data[p] = r
            this.imagedata.data[p + 1] = g
            this.imagedata.data[p + 2] = b
            this.imagedata.data[p + 3] = 255
        }
        this.drawPlayers(tick)
        this.splashes()
        for (const p of this.world.players) // شرارات المكهرب
            if (p.shock > 0 && steps > 0 && Math.random() < 0.6)
                this.spark(p.x + Math.floor(Math.random() * PW),
                    p.y + Math.floor(Math.random() * PH), ZAP_SPARK)
        for (let k = 0; k < MAXSPARKS; k++) {
            const type = this.type[k]!
            for (let s = 0; s < steps && this.life[k]! > 0; s++) {
                this.life[k]!--
                if (type === DROP_SPARK) this.vy[k]! += 0.12 // جاذبية
                const shake = type === ZAP_SPARK ? 2 : type === FIRE_SPARK ? 0.8 : 0
                this.sx[k]! += this.vx[k]! + (Math.random() - 0.5) * shake
                this.sy[k]! += this.vy[k]!
            }
            const left = this.life[k]!
            if (left === 0) continue
            const x = Math.round(this.sx[k]!), y = Math.round(this.sy[k]!)
            if (this.world.get(x, y) !== material.empty) continue
            const c: [number, number, number] =
                type === ZAP_SPARK ? (left & 1 ? [255, 225, 240] : [235, 70, 150])
                : type === DROP_SPARK ? [150, 210, 255]
                : fire[left > 28 ? 0 : left > 14 ? 1 : 3]!
            this.square(x, y, 0, c[0], c[1], c[2])
        }
        this.drawCasts()
        
        this.ctx.putImageData(this.imagedata, 0, 0)
    }
    private drawCasts() {
        
        const W = this.world.width, H = this.world.height
        for (const c of this.world.casts) {
            const s = c.spell
            if (s.form === "wall") continue // لم يُنفذ بعد
                if (c.fade > 0) {
                    if (c.paths) this.drawBolt(c)
                    else this.drawBeam(c)
                    continue
                }
            // الكثافة: الأكبر بين خلايا الاصطدام وخلايا انتهاء المدى
            const sum = (list: { amount: number }[]) => list.reduce((t, e) => t + e.amount, 0)
            const amount = Math.max(sum(s.on.impact), sum(s.on.expire))
            const full = Math.max(3, Math.min(20, Math.floor(Math.sqrt(amount))))

            // التقدم في الإنشاء من 0 إلى 1
            const elapsed = s.castTime + s.startDelay - c.wait
            const progress = s.castTime > 0 ? Math.min(1, elapsed / s.castTime) : 1
            const size = Math.max(1, Math.round(full * progress))

            const base = elementColor[s.element]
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

    private drawBolt(c: Cast) {
        if (c.fade < 10 && c.fade & 2) return // يرمش قبل الاختفاء
        const w = this.world.width
        const thick = c.fade > BOLT_FADE / 2 ? 1 : 0
        c.paths!.forEach((cells, n) => {
            for (const i of cells)
                this.square(i % w, Math.floor(i / w), n === 0 ? thick : 0, 235, 70, 150)
        })
        for (const i of c.paths![0]!) // قلب أبيض للخط الرئيسي
            this.square(i % w, Math.floor(i / w), 0, 255, 225, 240)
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
        const [r, g, b] = elementColor[c.spell.element]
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
