import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { World } from "./world"
import { step } from "./step"
import { material } from "./material"

// step() يطبع في الـ console كل 60 خطوة (أدوات القياس المؤقتة)، فنكتمها هنا
beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {})
})
afterEach(() => {
    vi.restoreAllMocks()
})

// ---------- أدوات مساعدة ----------

function run(world: World, steps: number, startTick = 0): void {
    for (let t = startTick; t < startTick + steps; t++) step(world, t)
}

function fill(world: World, x0: number, y0: number, x1: number, y1: number, id: typeof material[keyof typeof material]): void {
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) world.set(x, y, id)
    }
}

function count(world: World, id: number): number {
    let n = 0
    for (let i = 0; i < world.cells.length; i++) if (world.cells[i] === id) n++
    return n
}

function columnHeights(world: World, id: number): number[] {
    const h: number[] = new Array(world.width).fill(0)
    for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
            if (world.get(x, y) === id) h[x] = h[x]! + 1
        }
    }
    return h
}

// أكبر فرق بين عمودين متجاورين فيهما ماء (كما في measure)
function maxNeighbourDiff(heights: number[]): number {
    let m = 0
    for (let x = 1; x < heights.length; x++) {
        const a = heights[x - 1]!
        const b = heights[x]!
        if (a > 0 && b > 0) m = Math.max(m, Math.abs(a - b))
    }
    return m
}

// عدد الخلايا التي تغيّر محتواها فعلًا في خطوة واحدة (السكون الحقيقي = 0).
// لا نعتمد على علامات world.moved لأنها قد تُرفع بلا تغيير فعلي.
function changedInStep(world: World, tick: number): number {
    const before = world.cells.slice()
    step(world, tick)
    let n = 0
    for (let i = 0; i < world.cells.length; i++) if (before[i] !== world.cells[i]) n++
    return n
}

function snapshot(world: World): string {
    return world.cells.join("")
}

// ---------- قواعد يجب أن تصح دائمًا ----------

describe("الماء: قواعد الأمان", () => {
    it("خلية ماء وحيدة تسقط إلى القاع", () => {
        const w = new World(5, 10)
        w.set(2, 0, material.water)
        run(w, 20)
        // على القاع ينتشر جانبيًا، فلا نفترض أنه بقي في العمود 2: يكفي أن يكون في الصف الأخير
        let inBottomRow = 0
        for (let x = 0; x < w.width; x++) if (w.get(x, 9) === material.water) inBottomRow++
        expect(inBottomRow).toBe(1)
        expect(count(w, material.water)).toBe(1)
    })

    it("عدد خلايا الماء ثابت بعد كتلة وخطوات كثيرة", () => {
        const w = new World(60, 30)
        fill(w, 20, 5, 39, 14, material.water)
        const before = count(w, material.water)
        run(w, 500)
        expect(count(w, material.water)).toBe(before)
    })

    it("الماء لا يقفز فوق جدار (يتوقف عند أول عائق)", () => {
        const w = new World(12, 5)
        w.set(3, 4, material.water)
        w.set(4, 4, material.wall)
        // الخلية 5 على اليمين فارغة، ولا يجوز أن يصلها الماء
        for (let t = 0; t < 100; t++) {
            step(w, t)
            expect(w.get(4, 4)).toBe(material.wall)
            expect(w.get(5, 4)).not.toBe(material.water)
        }
        expect(count(w, material.water)).toBe(1)
    })

    it("الماء لا يخرج من الشبكة ولا يدخل الجدار", () => {
        const w = new World(8, 4)
        fill(w, 0, 0, 7, 1, material.water)
        fill(w, 3, 3, 3, 3, material.wall)
        const before = count(w, material.water)
        run(w, 300)
        expect(count(w, material.water)).toBe(before)
        expect(w.get(3, 3)).toBe(material.wall)
    })

    it("بإعداد main.ts الفعلي (8970 خلية): عدد الماء لا يتغير بعد 1500 خطوة", () => {
        const w = new World(720, 210)
        fill(w, 111, 10, 409, 39, material.water)
        const before = count(w, material.water)
        run(w, 1500)
        expect(count(w, material.water)).toBe(before)
    }, 60000)

    it("الحتمية: التشغيل مرتين بالإعداد نفسه يعطي الشبكة نفسها", () => {
        const make = () => {
            const w = new World(40, 20)
            fill(w, 10, 2, 25, 8, material.water)
            fill(w, 5, 9, 8, 12, material.sand)
            return w
        }
        const a = make()
        const b = make()
        run(a, 400)
        run(b, 400)
        expect(snapshot(a)).toBe(snapshot(b))
    })
})

describe("الرمل", () => {
    it("حبة رمل تسقط إلى القاع", () => {
        const w = new World(5, 10)
        w.set(2, 0, material.sand)
        run(w, 20)
        expect(w.get(2, 9)).toBe(material.sand)
    })

    it("عدد الرمل ثابت", () => {
        const w = new World(40, 20)
        fill(w, 15, 0, 24, 5, material.sand)
        const before = count(w, material.sand)
        run(w, 300)
        expect(count(w, material.sand)).toBe(before)
    })
})

// ---------- الهدف: السطح يستوي (هذان يفشلان حاليًا، وهما يصفان المشكلة) ----------

describe("الماء: الاستواء (الهدف)", () => {
    function settledBlock(): World {
        const w = new World(60, 30)
        fill(w, 20, 10, 39, 19, material.water) // 200 خلية تسقط وتنتشر على 60 عمودًا
        return w
    }

    it("بعد وقت كافٍ لا يزيد فرق الارتفاع بين عمودين متجاورين عن 1", () => {
        const w = settledBlock()
        run(w, 3000)
        const diff = maxNeighbourDiff(columnHeights(w, material.water))
        expect(diff).toBeLessThanOrEqual(1)
    })

    it("بإعداد main.ts الفعلي (720×210، كتلة 300×30): السطح مستوٍ بعد 1500 خطوة (لا كثبان)", () => {
        const w = new World(720, 210)
        fill(w, 111, 10, 409, 39, material.water) // نفس main.ts: (x من 101 إلى 399) + 10، (y من 0 إلى 29) + 10 = 8970 خلية
        run(w, 1500)
        const heights = columnHeights(w, material.water)
        expect(maxNeighbourDiff(heights)).toBeLessThanOrEqual(1)
        // الكثبان: الفرق بين أعلى عمود وأدنى عمود فيه ماء (المثالي هنا نحو 12 إلى 13 لكل عمود)
        const used = heights.filter(h => h > 0)
        expect(Math.max(...used) - Math.min(...used)).toBeLessThanOrEqual(2)
    }, 60000)

    it("بعد وقت كافٍ لا تتحرك أي خلية (الماء ساكن)", () => {
        const w = settledBlock()
        run(w, 3000)
        expect(changedInStep(w, 3000)).toBe(0)
    })
})

// ---------- حالات طرف البحيرة (ظهرت في main.ts الفعلي) ----------

describe("الماء: الخلايا المعزولة", () => {
    it("خلية ماء وحيدة على القاع تستقر ولا تقفز بلا نهاية", () => {
        // بعيدة عن الجدارين (أبعد من مدى القفز 20) وإلا قد تستقر عند الجدار بالصدفة
        const w = new World(200, 10)
        w.set(100, 0, material.water)
        run(w, 200)
        expect(changedInStep(w, 200)).toBe(0)
    })

    it("بإعداد main.ts الفعلي: بعد 3000 خطوة لا تتحرك أي خلية", () => {
        const w = new World(720, 210)
        fill(w, 111, 10, 409, 39, material.water)
        run(w, 3000)
        expect(changedInStep(w, 3000)).toBe(0)
    }, 120000)
})