import { palette , skycolor, backdrop} from "./palette";
import { World } from "../sim/world";
import { material, type materialid } from "../sim/material";
import { PH,PW } from "../sim/player";
import { BEAM_FADE, BOLT_FADE, type Cast } from "../sim/spells/cast";
import { type Element, type SpellEffect } from "../sim/spells/spell"
import { AIM } from "../sim/spells/aim"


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
const VIEW_W = 213, VIEW_H = 120   // حجم النافذة بالخلايا
const CAMERA_LAG = 0.08            // نسبة الاقتراب في كل tick
const DEAD_W = 20, DEAD_H = 12     // منطقة الوسط
const FOG_HIDE = 4   // كلما زاد اختفى اللاعب في ضباب أخف
// محور واحد: يقترب من الهدف إن تجاوز منطقة الوسط، ولا يخرج عن العالم
function follow(cam: number, target: number, half: number, max: number): number {
    const d = target - cam
    const over = Math.abs(d) - half
    if (over > 0) cam += Math.sign(d) * over * CAMERA_LAG
    return Math.max(0, Math.min(max, cam))
}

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
    private camx = 0
    private camy = 0
    private ox = 0   // الكاميرا مقرّبة لعدد صحيح
    private oy = 0
    private readonly lasthp: number[] = []  // صحة كل لاعب في الرسم السابق
    private readonly flash: number[] = []   // ما بقي من الوميض
    private shake = 0                       // ما بقي من الاهتزاز

    constructor(world:World){
        this.world = world
        this.canvas = document.getElementById("pixel") as HTMLCanvasElement;

        this.canvas.width = VIEW_W;
        this.canvas.height = VIEW_H;

        const fit = () => {
            const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H)
            this.canvas.style.width = `${Math.floor(VIEW_W * scale)}px`
            this.canvas.style.height = `${Math.floor(VIEW_H * scale)}px`
        }
        fit()
        addEventListener("resize", fit) // عند تدوير الهاتف

        
        const ctx = this.canvas.getContext("2d");
        
        if (!ctx) {
            throw new Error("Unable to get the 2D canvas context");
        }
        
        this.ctx = ctx
        this.imagedata = this.ctx.createImageData(VIEW_W, VIEW_H)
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

    private drawArrow() {
        const p = this.world.players[1]
        if (!p || p.hp === 0) return

        // -1 أو 1 إن كان خارج النافذة على هذا المحور، و0 إن لم يكن
        const dx = p.x + PW <= this.ox ? -1 : p.x >= this.ox + VIEW_W ? 1 : 0
        const dy = p.y + PH <= this.oy ? -1 : p.y >= this.oy + VIEW_H ? 1 : 0
        if (dx === 0 && dy === 0) return // ظاهر، فلا سهم

        // رأس السهم: مركز الخصم محصورًا داخل النافذة بهامش 2
        const x = Math.max(this.ox + 2, Math.min(this.ox + VIEW_W - 3, p.x + (PW >> 1)))
        const y = Math.max(this.oy + 2, Math.min(this.oy + VIEW_H - 3, p.y + (PH >> 1)))

        for (let a = 0; a < 5; a++) {
            if (dx !== 0 && dy !== 0) { // قطري: مثلث في الزاوية
                for (let b = 0; b < 5 - a; b++)
                    this.put(x - dx * a, y - dy * b, 255, 0, 200)
            } else {                    // مستقيم: يتسع كلما ابتعدنا عن الرأس
                for (let s = -(a >> 1); s <= a >> 1; s++)
                    this.put(x - dx * a + (dx === 0 ? s : 0), y - dy * a + (dy === 0 ? s : 0), 255, 0, 200)
            }
        }
    }

    private drawPlayers(tick: number) {
        const w = this.world.width
        const gas = this.world.firstgascells

        this.world.players.forEach((p, n) => {
            const hit = this.flash[n]! > 0
            const zap = p.shock > 0 && (tick & 4) !== 0
            const r = 255
            const g = hit ? 255 : zap ? 225 : 0
            const b = hit ? 255 : zap ? 240 : 200

            for (let dy = 0; dy < PH; dy++)
                for (let dx = 0; dx < PW; dx++) {
                    const x = p.x + dx, y = p.y + dy
                    // 256 = ظاهر تمامًا، 0 = مختفٍ
                    const alpha = 256 - (gas[y * w + x] as number) * FOG_HIDE
                    if (alpha > 0) this.blend(x, y, r, g, b, alpha)
                }
        })
    }

    private updateCamera(steps: number) {
        const p = this.world.players[0]
        if (!p) return
        const tx = p.x + PW / 2 - VIEW_W / 2
        const ty = p.y + PH / 2 - VIEW_H / 2
        for (let s = 0; s < steps; s++) {
            this.camx = follow(this.camx, tx, DEAD_W / 2, this.world.width - VIEW_W)
            this.camy = follow(this.camy, ty, DEAD_H / 2, this.world.height - VIEW_H)
        }
        this.ox = Math.round(this.camx)
        this.oy = Math.round(this.camy)
    }
    // يقرأ الصحة فقط: إن نقصت فومض، وإن كان الضرر كبيرًا فاهتز
    private feel(steps: number) {
        this.shake = Math.max(0, this.shake - steps)
        this.world.players.forEach((p, n) => {
            const lost = (this.lasthp[n] ?? p.hp) - p.hp
            this.lasthp[n] = p.hp
            this.flash[n] = Math.max(0, (this.flash[n] ?? 0) - steps)
            if (lost <= 0) return
            this.flash[n] = 6
            const visible = p.x + PW > this.ox && p.x < this.ox + VIEW_W &&
                p.y + PH > this.oy && p.y < this.oy + VIEW_H
            if (lost >= 8 && (n === 0 || visible)) this.shake = 10
        })
        if (this.shake === 0) return
        const a = this.shake > 5 ? 2 : 1 // يخف في النصف الثاني
        this.ox += this.shake & 2 ? a : -a
        this.oy += this.shake & 1 ? a : -a
        // لا نخرج عن العالم
        this.ox = Math.max(0, Math.min(this.world.width - VIEW_W, this.ox))
        this.oy = Math.max(0, Math.min(this.world.height - VIEW_H, this.oy))
    }
    // بكسل بإحداثيات العالم، ويُهمل إن كان خارج النافذة
    private put(x: number, y: number, r: number, g: number, b: number) {
        const vx = x - this.ox, vy = y - this.oy
        if (vx < 0 || vx >= VIEW_W || vy < 0 || vy >= VIEW_H) return
        const p = (vy * VIEW_W + vx) * 4
        this.imagedata.data[p] = r
        this.imagedata.data[p + 1] = g
        this.imagedata.data[p + 2] = b
        this.imagedata.data[p + 3] = 255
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
    render(tick: number, aim?: { x: number; y: number }) {
        const w = this.world.width
        const steps = Math.min(6, tick - this.lasttick)
        this.lasttick = tick
        this.updateCamera(steps)
        this.feel(steps)
        const gas = this.world.firstgascells

        for (let vy = 0; vy < VIEW_H; vy++) {
            const y = vy + this.oy
            for (let vx = 0; vx < VIEW_W; vx++) {
                const x = vx + this.ox
                const i = y * w + x              // موضع الخلية في العالم
                const p = (vy * VIEW_W + vx) * 4 // موضع البكسل في النافذة
                const id = this.world.cells[i] as materialid
                const c = id === material.empty ? backdrop(vx, vy, this.ox, this.oy) : palette(id)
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
                    if (open && Math.random() < 0.02) this.spark(x, y - 1, FIRE_SPARK)
                }
                if (this.world.charge[i] !== 0) { // ماء مكهرب
                    const h = hash(i, tick >> 2) & 15
                    if (h === 0) { r = 255; g = 225; b = 240 }
                    else if (h < 4) { r = 235; g = 70; b = 150 }
                    if (open && Math.random() < 0.03) this.spark(x, y - 1, ZAP_SPARK)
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
        this.drawCasts(tick)
        if (aim) this.drawAim(aim.x, aim.y)
        this.drawArrow()
        this.ctx.putImageData(this.imagedata, 0, 0)
    }
    private drawCasts(tick: number) {
        for (const c of this.world.casts) {
            const s = c.spell
            if (s.form === "wall") continue
            if (c.fade > 0) {
                if (s.element === "lightning") this.drawBolt(c)
                else this.drawBeam(c)
                continue
            }
            // الانفجار ليس له amount، فنحسب له القوة × القوة ليكبر حجم الكرة مع قوته
            const sum = (list: SpellEffect[]) =>
                list.reduce((t, e) => t + (e.type === "explode" ? e.power * e.power : e.amount), 0)
            const amount = Math.max(sum(s.on.impact), sum(s.on.expire))
            const full = Math.max(3, Math.min(20, Math.floor(Math.sqrt(amount))))

            const elapsed = s.castTime + s.startDelay - c.wait
            const progress = s.castTime > 0 ? Math.min(1, elapsed / s.castTime) : 1
            const size = Math.max(1, Math.round(full * progress))

            this.drawOrb(c, size, tick)
        }
    }
    // يمزج اللون مع ما تحته (a من 0 إلى 255)
    private blend(x: number, y: number, r: number, g: number, b: number, a: number) {
        const vx = x - this.ox, vy = y - this.oy
        if (vx < 0 || vx >= VIEW_W || vy < 0 || vy >= VIEW_H) return
        const p = (vy * VIEW_W + vx) * 4
        const d = this.imagedata.data
        d[p] = d[p]! + (((r - d[p]!) * a) >> 8)
        d[p + 1] = d[p + 1]! + (((g - d[p + 1]!) * a) >> 8)
        d[p + 2] = d[p + 2]! + (((b - d[p + 2]!) * a) >> 8)
    }

    private disk(x: number, y: number, r: number, red: number, green: number, blue: number, a: number) {
        for (let dy = -r; dy <= r; dy++)
            for (let dx = -r; dx <= r; dx++)
                if (dx * dx + dy * dy <= r * r + r) this.blend(x + dx, y + dy, red, green, blue, a)
    }

    private drawOrb(c: Cast, size: number, tick: number) {
        const element = c.spell.element
        const [r, g, b] = elementColor[element]
        const radius = Math.max(1, size >> 1)
        const moving = c.wait === 0

        if (moving) { // الذيل
            const len = radius * 3 + 4
            for (let k = len; k > 0; k -= 2) {
                const left = 1 - k / len
                this.disk(c.x - Math.round(c.dx * k / AIM), c.y - Math.round(c.dy * k / AIM),
                    Math.round(radius * left), r, g, b, Math.round(60 + 140 * left))
            }
        }
        if (element === "earth") {
            for (let dy = -radius; dy <= radius; dy++)
                for (let dx = -radius; dx <= radius; dx++) {
                    if (dx * dx + dy * dy > radius * radius + radius) continue
                    const s = (noise(dx, dy) >> 3) + (dx + dy < 0 ? 25 : -20)
                    this.put(c.x + dx, c.y + dy, r + s, g + s, b + s)
                }
            return
        }
        this.disk(c.x, c.y, radius + 3, r, g, b, 50)
        this.disk(c.x, c.y, radius + 1, r, g, b, 90)
        const edge = radius + 1
        for (let dy = -edge; dy <= edge; dy++)
            for (let dx = -edge; dx <= edge; dx++) {
                const flicker = element === "fire" ? ((hash(dx + (tick >> 3), dy) & 3) - 1) * radius : 0
                if (dx * dx + dy * dy <= radius * radius + flicker) this.put(c.x + dx, c.y + dy, r + 30, g + 30, b + 30)
            }
        this.disk(c.x, c.y, radius >> 1, r + 170, g + 170, b + 170, 255)

        if (moving && element === "fire" && Math.random() < 0.4) this.spark(c.x, c.y, FIRE_SPARK)
        if (moving && element === "water" && Math.random() < 0.2) this.spark(c.x, c.y, DROP_SPARK)
    }
    private drawAim(ax: number, ay: number) {
        const p = this.world.players[0]
        if (!p || p.hp === 0 || (ax === 0 && ay === 0)) return
        const cx = p.x + (PW >> 1), cy = p.y + (PH >> 1)
        for (let k = 0; k < 5; k++) {
            const d = 12 + k * 6 // بُعد النقطة بالخلايا
            this.put(cx + Math.round(ax * d / AIM), cy + Math.round(ay * d / AIM), 255, 255, 255)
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
        for (let y = cy - r; y <= cy + r; y++)
            for (let x = cx - r; x <= cx + r; x++)
                this.put(x, y, red, green, blue)
    }

    private drawBeam(c: Cast) {
        const [r, g, b] = elementColor[c.spell.element]
        const edge = Math.ceil((c.fade * 3) / BEAM_FADE)
        const n = Math.max(1, Math.abs(c.x - c.sx), Math.abs(c.y - c.sy))
        const w = this.world.width
        const path = c.paths?.[0] // الشعاع المنحني يحفظ خلاياه
        const line = (size: number, red: number, green: number, blue: number) => {
            if (path) {
                for (const i of path) this.square(i % w, Math.floor(i / w), size, red, green, blue)
                return
            }
            for (let k = 0; k <= n; k++)
                this.square(c.sx + Math.round((c.x - c.sx) * k / n),
                    c.sy + Math.round((c.y - c.sy) * k / n), size, red, green, blue)
        }
        line(edge, r, g, b)
        line(edge >> 1, r + 170, g + 170, b + 170)
    }
}
