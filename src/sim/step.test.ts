import { describe, it, expect } from "vitest";
import { World } from "./world";
import { material } from "./material";
import {  buildgroups  ,placesolid} from "./matrialstep/solidstep";
import { step ,RESTART_DELAY} from "./step";
import { FIRE,findReaction } from "./reactions";
import { type Spell } from "./spells/spell"
import { pressCast, caststep } from "./spells/cast"
import { Player ,MAX_HP,CHARGED_DAMAGE} from "./player";
import { firestep } from "./matrialstep/firestep";
import { spawn } from "./spawn";
import { rebuilddirty,solidstepall } from "./matrialstep/solidstep";
import { powderstep } from "./matrialstep/powderstep";
import { heatstep } from "./heat"
import { reactionstep } from "./matrialstep/reactionstep";
import { type Cast, type Dir } from './spells/cast'
import { parseSpell, spellCost } from './spells/spell'
import { rayNext,snap8 ,AIM} from "./spells/aim";
import { createStore } from "../ui/store"
import {  spells } from "../sim/spells/spell"
import { newDraft, fromSpell, toSpell, draftCost, draftName } from "../ui/draft"
import { explode } from "./spells/explode"
import { skycolor, HORIZON} from "../render/palette";



describe("fire", () => {
    it("stone does not ignite", () => {
        const w = new World(40, 36)
        w.set(5, 5, material.stone)
        w.ignite(5, 5)
        expect(w.burning[5 * 40 + 5]).toBe(0)
    })
    it("wood burns out after 180 steps", () => {
        const w = new World(40, 36)
        w.set(5, 5, material.wood)
        w.ignite(5, 5)
        for (let t = 0; t < 179; t++) step(w, t)
        expect(w.get(5, 5)).toBe(material.wood)
        step(w, 179)
        expect(w.get(5, 5)).toBe(material.empty)
    })
    it("fire falls with its cell", () => {
        const w = new World(40, 36)
        placesolid(w, [5 * 40 + 10], material.wood)
        w.ignite(10, 5)
        step(w, 0)
        expect(w.burning[6 * 40 + 10]).toBe(179)
        expect(w.burning[5 * 40 + 10]).toBe(0)
    })
    it("burning the middle splits the beam", () => {
        const w = new World(40, 36)
        for (let x = 10; x < 15; x++) w.set(x, 5, material.wood)
        buildgroups(w)
        w.burning[5 * 40 + 12] = 1
        step(w, 0)
        expect(w.groups.filter(g => g !== undefined).length).toBe(2)
    })
    it('reaction lookup and reactants', () => {
        expect(findReaction(FIRE, material.water)).toBeDefined()
        expect(findReaction(material.water, FIRE)).toBe(findReaction(FIRE, material.water))
        expect(findReaction(material.sand, material.water)).toBeUndefined()

        const w = new World(320, 180)
        w.set(5, 5, material.wood)
        w.ignite(5, 5)
        expect(w.reactantsAt(5, 5, [])).toEqual([material.wood, FIRE])
        w.extinguish(5, 5)
        expect(w.reactantsAt(5, 5, [])).toEqual([material.wood])
    })
})





// الصف السفلي من عالم 40×36 (قطعة واحدة)
const Y = 35
const WOOD = 10
const WATER = 11
const MAX = 100 // أقل من burnTime (180): أي انطفاء قبلها ليس احتراقًا طبيعيًا

const burning = (w: World, x: number) => w.burning[Y * w.width + x]!

// خشبة | ماء | جدار
function scene() {
    const w = new World(40, 36)
    w.set(WOOD, Y, material.wood)
    w.set(WATER, Y, material.water)
    w.set(WATER + 1, Y, material.wall)
    return w
}

// يشغّل حتى تنطفئ الخشبة، ويعيد رقم الخطوة (MAX = لم تنطفئ)
function runUntilOut(w: World) {
    for (let t = 0; t < MAX; t++) {
        step(w, t)
        if (burning(w, WOOD) === 0) return t
    }
    return MAX
}

// إثبات أن المشهد بدأ فعلًا قبل الحكم على نتيجته
function igniteWood(w: World) {
    w.ignite(WOOD, Y)
    expect(burning(w, WOOD)).toBeGreaterThan(0)
}

describe("fire + water", () => {
    it("keeps burning without water", () => {
        const w = scene()
        w.set(WATER, Y, material.empty)
        igniteWood(w)

        expect(runUntilOut(w)).toBe(MAX)
        expect(w.get(WOOD, Y)).toBe(material.wood)
    })

    it("does not react with water that is not touching", () => {
        const w = scene()
        w.set(WATER, Y, material.empty)
        // ماء محبوس بين جدارين بعيدًا عن الخشبة
        w.set(19, Y, material.wall)
        w.set(20, Y, material.water)
        w.set(21, Y, material.wall)
        igniteWood(w)

        expect(runUntilOut(w)).toBe(MAX)
        expect(w.get(20, Y)).toBe(material.water)
    })
    
})

const spell: Spell = {
    name: "t", element: "water", form: "projectile",
    castTime: 5, startDelay: 10, speed: 2, range: 50,
    on: { impact: [], expire: [] },
}

function setup() {
    const w = new World(320, 180)
    const p = new Player(100, 50)
    return { w, p }
}
const run = (w: World, n: number) => { for (let i = 0; i < n; i++) caststep(w,2) }

describe("cast", () => {
    it("يتبع اللاعب أثناء الإنشاء ثم ينفصل", () => {
        const { w, p } = setup()
        pressCast(w, spell, p, 1, 0, 0)
        expect(w.casts[0]!.x).toBe(109)
        p.x = 120
        run(w, 5)
        p.x = 140
        run(w, 1)
        expect(w.casts[0]!.x).toBe(129)
    })


    it("فاصل الإلقاء لكل لاعب", () => {
        const { w, p } = setup()
        const q = new Player(200, 50)
        expect(pressCast(w, spell, p, 1, 0, 0)).toBe(true)
        expect(pressCast(w, spell, p, 1, 0, 0)).toBe(false) // اللاعب نفسه ينتظر
        expect(pressCast(w, spell, q, 1, 0, 0)).toBe(true)  // الآخر لا ينتظر
    })

    it("يُرفض بلا مانا كافية", () => {
        const { w, p } = setup()
        p.mana = 4
        expect(pressCast(w, spell, p, 1, 0, 0)).toBe(false)
        expect(p.mana).toBe(4)
        expect(p.castReadyAt).toBe(0)
    })
        
    it("الجدار يثبت ثم يتحلل بالعدد نفسه", () => {
        const { w, p } = setup()
        const count = (m: number) => w.cells.filter(v => v === m).length
        pressCast(w, { name: "w", element: "water", form: "wall", castTime: 0, startDelay: 0, width: 20, height: 2, distance: 20, duration: 10, on: { expire: [] } }, p, 1, 0, 0)
        run(w, 9)
        expect(count(material.waterwall)).toBe(40)
        run(w, 1)
        expect(count(material.waterwall)).toBe(0)
        expect(count(material.water)).toBe(40)
        expect(w.casts.length).toBe(0)
    })
    it("جدار النار يبقى مشتعلًا حتى آخر مدته", () => {
        const { w, p } = setup()
        pressCast(w, { name: "f", element: "fire", form: "wall", castTime: 0, startDelay: 0, width: 20, height: 2, distance: 20, duration: 300, on: { expire: [] } }, p, 1, 0, 0)
        for (let t = 0; t < 299; t++) { caststep(w,t); firestep(w, t) }
        expect(w.cells.filter(v => v === material.firewall).length).toBe(40)
        expect(w.burning[56 * w.width + 129]).toBeGreaterThan(0)
    })
    it("fire blast in water consumes amount and makes steam", () => {
    const w = new World(40, 36)
    for (let y = 20; y < 36; y++)
        for (let x = 0; x < 40; x++) w.set(x, y, material.water)
    const count = (a: Uint8Array, id: number) => a.filter(c => c === id).length
    const before = count(w.cells, material.water)

    spawn(w, 20, 19, "fire", { type: "spawn", spread: 1, amount: 50 })

    const removed = before - count(w.cells, material.water)
    expect(removed).toBeGreaterThan(0)
    expect(count(w.gastype, material.steam)).toBe(removed)
    expect(count(w.cells, material.flame)).toBeGreaterThan(0)
    expect(count(w.cells, material.flame)).toBeLessThan(50)
    })
    it("stone sinking in lava keeps the lava", () => {
    const w = new World(40, 36)
    for (let y = 30; y < 36; y++)
        for (let x = 0; x < 40; x++) w.set(x, y, material.lava)
    const cells: number[] = []
    for (let y = 26; y < 28; y++)
        for (let x = 10; x < 14; x++) cells.push(y * 40 + x)
    placesolid(w, cells, material.stone)
    rebuilddirty(w)
    for (let i = 0; i < 10; i++) solidstepall(w)

    const count = (id: number) => w.cells.filter(c => c === id).length
    expect(count(material.lava)).toBe(240)
    expect(count(material.water)).toBe(0)
    expect(count(material.stone)).toBe(8)
    expect(w.get(10, 35)).toBe(material.stone)
    })
    it("temperature moves with matter", () => {
        const w = new World(40, 36)
        w.set(0, 0, material.water)
        w.temp[0] = 5
        w.move(0, 0, 0, 1)
        expect([w.temp[0], w.temp[40]]).toEqual([20, 5])

        const top = 26 * 40 + 10
        placesolid(w, [top, top + 40], material.stone)
        w.temp[top] = 500
        rebuilddirty(w)
        solidstepall(w)
        expect([w.temp[top], w.temp[top + 40]]).toEqual([20, 500])
    })
    it("sinking sand keeps its temperature", () => {
        const w = new World(40, 36)
        w.set(0, 35, material.water)
        w.set(1, 35, material.water)
        w.set(0, 34, material.sand)
        w.temp[34 * 40] = 500
        powderstep(w, 0, 34, 0)
        expect(w.get(0, 35)).toBe(material.sand)
        expect([w.temp[34 * 40], w.temp[35 * 40]]).toEqual([20, 500])
    })
    it("heat spreads, then cools and the chunk turns off", () => {
        const w = new World(80, 36)
        w.settemp(39, 10, 1000)
        heatstep(w, 0)
        expect(w.temp[10 * 80 + 39]).toBe(509)
        expect(w.temp[10 * 80 + 38]).toBe(141)
        expect(w.hot[1]).toBe(1) // القطعة المجاورة استيقظت
        for (let t = 1; t < 6000; t++) heatstep(w, t)
        expect(w.temp.every(v => v === 20)).toBe(true)
        expect(w.hot.every(v => v === 0)).toBe(true)
    })

    it("lava exchanges heat slowly", () => {
        const w = new World(40, 36)
        w.set(10, 10, material.lava)
        w.settemp(10, 10, 1000)
        heatstep(w, 4) // ليس دور الصهارة: تفقد درجة فقط
        expect(w.temp[10 * 40 + 10]).toBe(999)
    })
    it("water freezes into a group, melts, and boils", () => {
        const w = new World(40, 36)
        w.set(10, 35, material.water); w.settemp(10, 35, -100)
        heatstep(w, 0)
        expect(w.get(10, 35)).toBe(material.ice)
        expect(w.getgroup(10, 35)).toBeGreaterThan(0)
        w.settemp(10, 35, 50); heatstep(w, 4)
        expect(w.get(10, 35)).toBe(material.water)
        w.settemp(10, 35, 500); heatstep(w, 8)
        expect(w.getgastype(10, 35)).toBe(material.steam)
    })

    it("stone melts, lava hardens, ice floats", () => {
        const w = new World(40, 36)
        w.set(10, 10, material.stone); w.settemp(10, 10, 2000)
        w.set(30, 10, material.lava); w.settemp(30, 10, 500)
        heatstep(w, 0)
        expect(w.get(10, 10)).toBe(material.lava)
        expect(w.get(30, 10)).toBe(material.stone)
        w.set(5, 35, material.water)
        placesolid(w, [34 * 40 + 5], material.ice)
        rebuilddirty(w); solidstepall(w)
        expect(w.get(5, 34)).toBe(material.ice)
    })
})
describe('استهلاك الحرارة', () => {
    // قطعة واحدة 40×36، و tick = 0 يفحصها
    const x = 20, y = 18, i = y * 40 + x

    it('الذوبان يصرف الحرارة', () => {
        const world = new World(40, 36)
        world.set(x, y, material.ice)
        world.settemp(x, y, 50)

        heatstep(world, 0)

        expect(world.get(x, y)).toBe(material.water)
        expect(world.temp[i]).toBe(1)
    })

    it('التبخر يصرف 80 درجة', () => {
        const world = new World(40, 36)
        world.set(x, y, material.water)
        world.settemp(x, y, 200)

        heatstep(world, 0)

        expect(world.get(x, y)).toBe(material.empty)
        expect(world.getgastype(x, y)).toBe(material.steam)
        expect(world.temp[i]).toBe(29) // 109 بعد الانتشار، ثم ناقص 80
    })
    it('تأثير heat يذيب الجليد ولا يتجاوز الحد', () => {
        const world = new World(40, 36)
        const i = 18 * 40 + 20
        world.set(20, 18, material.ice)
        spawn(world, 20, 18, 'water', { type: 'spawn', spread: 1, amount: 1, heat: 2000 })
        expect(world.temp[i]).toBe(2000)

        heatstep(world, 0)
        expect(world.get(20, 18)).toBe(material.water)
    })
    it('الصهارة تتحرك مرة كل 4 ticks', () => {
        const world = new World(40, 36)
        world.set(20, 5, material.lava)
        for (const t of [1, 2, 3]) step(world, t)
        expect(world.get(20, 5)).toBe(material.lava)
        step(world, 4)
        expect(world.get(20, 6)).toBe(material.lava)
    })

    it('الصهارة المستقرة تنام', () => {
        const world = new World(40, 36)
        world.set(20, 35, material.lava)
        for (let t = 1; t <= 8; t++) step(world, t)
        expect(world.issleep(0)).toBe(true)
    })
    it('الصهارة تشعل الخشب الملاصق', () => {
        const world = new World(40, 36)
        world.set(20, 35, material.lava)
        world.set(21, 35, material.wood)
        reactionstep(world, 1)
        expect(world.burning[35 * 40 + 21]).toBeGreaterThan(0)
        expect(world.get(20, 35)).toBe(material.lava)
    })
    it('الخشب المشتعل يذيب الجليد البارد', () => {
        const world = new World(40, 36)
        world.set(20, 18, material.ice)
        world.settemp(20, 18, -50) // بلا نار يبقى جليدًا بعد هذا الفحص
        world.set(21, 18, material.wood)
        world.ignite(21, 18)

        firestep(world, 0)
        expect(world.temp[18 * 40 + 21]).toBe(600)

        heatstep(world, 0)
        expect(world.get(20, 18)).toBe(material.water)
    })
})
describe('عنصر الأرض', () => {
    const earthWall = {
        name: 'earth wall', element: 'earth', form: 'wall',
        castTime: 0, startDelay: 0, width: 10, height: 3, distance: 10,
        on: { expire: [] },
    }

    // إلقاء جاهز بلا لاعب ولا انتظار، يتجه يمينًا
    function launch(world: World, data: unknown, x: number, y: number) {
        const dx: Dir = 1, dy: Dir = 0
        const ex=2,ey=3
        const c: Cast = {
            spell: parseSpell(data), owner: {} as Player,
            x, y, dx, dy,ex,ey, sx: x, sy: y,
            wait: 0, traveled: 0, fade: 0, age: 0, cells: [],
            bounces:3,pierced:19
        }
        world.casts.push(c)
    }

    const stones = (world: World) =>
        world.cells.filter(m => m === material.stone).length

    it('الكلفة حسب كمية الحجر، وتأثير expire مرفوض', () => {
        expect(spellCost(parseSpell(earthWall))).toBe(8) // 6 + 30/20 للأعلى
        const bad = { ...earthWall, on: { expire: [{ type: 'spawn', spread: 1, amount: 1 }] } }
        expect(() => parseSpell(bad)).toThrow('expire')
    })

    it('الجدار يضع حجرًا، ويسقط، ويبقى', () => {
        const world = new World(40, 36)
        launch(world, earthWall, 5, 10) // الأعمدة 15..17 والصفوف 5..14
        caststep(world,2)
        expect(stones(world)).toBe(30)
        expect(world.casts.length).toBe(0) // انتهى الإلقاء فور البناء

        for (let t = 1; t <= 400; t++) step(world, t)
        expect(world.get(15, 5)).toBe(material.empty)
        expect(world.get(15, 35)).toBe(material.stone)
        expect(stones(world)).toBe(30)
    })

    
    

    it("damage: ينقص ولا ينزل تحت الصفر", () => {
        const p = new Player(0, 0)
        p.damage(30)
        expect(p.hp).toBe(MAX_HP - 30)
        p.damage(999)
        expect(p.hp).toBe(0)
    })
    

    
    it("التكهرب: شلل، ثم ضرر إضافي، والتجديد لا يعيد الشلل", () => {
        const world = new World(320, 180)
        const p = new Player(40, 50)
        p.inputX = 1
        p.zap(21)
        p.update(world)
        expect(p.x).toBe(40)
        for (let i = 1; i < 30; i++) p.update(world)
        p.zap(21)
        expect([p.stun, p.shock]).toEqual([60, 90])
        for (let i = 0; i < 89; i++) p.update(world)
        expect(p.hp).toBe(MAX_HP)
        p.update(world)
        expect(p.hp).toBe(MAX_HP - 10)
    })
    it("النار: ضربة فورية، ثم اشتعال 200 tick", () => {
        const world = new World(320, 180)
        const p = new Player(40, 50)
        world.set(46, 55, material.flame)
        p.update(world)
        expect(p.hp).toBe(MAX_HP - 5)
        world.set(46, 55, material.empty)
        for (let i = 0; i < 250; i++) p.update(world)
        expect([p.hp, p.burn]).toEqual([MAX_HP - 35, 0])
    })

    it("الصهارة تضر 10، والماء يطفئ", () => {
        const world = new World(320, 180)
        const p = new Player(40, 50)
        world.set(46, 55, material.lava)
        p.update(world)
        expect(p.hp).toBe(MAX_HP - 10)
        world.set(46, 55, material.water)
        p.update(world)
        expect(p.burn).toBe(0)
    })
    it("الماء المكهرب يصعق مرة، ثم نصف الضرر بعد التكهرب", () => {
        const world = new World(320, 180)
        const p = new Player(40, 50)
        world.set(46, 55, material.water)
        world.charge[55 * world.width + 46] = 90
        p.update(world)
        p.update(world)
        expect(p.hp).toBe(MAX_HP - CHARGED_DAMAGE)
        expect(p.stun).toBeGreaterThan(0)
        world.set(46, 55, material.empty)
        for (let i = 0; i < 90; i++) p.update(world)
        expect(p.hp).toBe(MAX_HP - CHARGED_DAMAGE - (CHARGED_DAMAGE >> 1))
    })

    it("الحجر الساقط يضر مرة واحدة", () => {
        const world = new World(320, 180)
        const p = new Player(40, 50)
        world.players.push(p)
        const cells: number[] = []
        for (let y = 39; y < 49; y++)
            for (let x = 40; x < 50; x++) cells.push(y * world.width + x)
        placesolid(world, cells, material.stone)
        for (let i = 0; i < 8; i++) { rebuilddirty(world); solidstepall(world) }
        expect(p.hp).toBe(MAX_HP - 10)
    })

    it("الدفن يبدأ عند ربع الجسم", () => {
        const world = new World(320, 180)
        const a = new Player(40, 50), b = new Player(100, 50)
        for (let n = 0; n < 18; n++) world.set(40 + (n % 6), 55 + Math.floor(n / 6), material.sand)
        for (let n = 0; n < 17; n++) world.set(100 + (n % 6), 55 + Math.floor(n / 6), material.sand)
        a.update(world)
        b.update(world)
        expect([a.hp, b.hp]).toEqual([MAX_HP - 5, MAX_HP])
    })
    
    it("الجولة: الفائز محمي، ثم يعاد كل شيء", () => {
        const world = new World(320, 180)
        world.scene = w => w.set(10, 170, material.wall)
        const a = new Player(40, 50), b = new Player(100, 50)
        world.players.push(a, b)
        world.set(200, 100, material.stone)
        b.damage(MAX_HP)
        step(world, 0)
        expect(world.winner).toBe(a)
        a.damage(10)
        expect(a.hp).toBe(MAX_HP)
        for (let t = 1; t <= RESTART_DELAY; t++) step(world, t)
        expect([b.hp, b.x, b.y, world.restartIn]).toEqual([MAX_HP, 100, 50, 0])
        expect(world.get(200, 100)).toBe(material.empty)
        expect(world.get(10, 170)).toBe(material.wall)
    })
})



const fx = { type: "spawn" as const, spread: 3, amount: 40 }
const ball: Spell = { name: "w", element: "water", form: "projectile", castTime: 0,
    startDelay: 0, speed: 3, range: 60, on: { impact: [fx], expire: [fx] } }
const zap: Spell = { name: "z", element: "lightning", form: "beam", castTime: 0,
    startDelay: 0, range: 100, on: { impact: [{ ...fx, heat: 500 }], expire: [] } }

// مباراة قصيرة بزوايا مائلة، ترجع صورة كاملة عن الحالة
function match() {
    const w = new World(160, 90)
    for (let x = 0; x < 160; x++) w.set(x, 80, material.wall)
    const a = new Player(20, 68), b = new Player(110, 68)
    w.players.push(a, b)
    let accepted = 0, sawWater = false
    for (let t = 0; t < 300; t++) {
        if (t === 0 && pressCast(w, ball, a, 247, -66, t)) accepted++
        if (t === 10 && pressCast(w, ball, b, -247, -66, t)) accepted++
        if (t === 100 && pressCast(w, zap, a, 254, 31, t)) accepted++
        step(w, t)
        if (w.cells.includes(material.water)) sawWater = true
    }
    const state = JSON.stringify([w.cells, w.temp, w.charge, w.burning,
        [a, b].map(p => [p.x, p.y, p.hp, p.mana])])
    return { accepted, sawWater, state }
}

describe("التصويب الحر والحتمية", () => {
    it("الشعاع المائل يصل إلى الخلية المحسوبة", () => {
        let r = { x: 0, y: 0, ex: 0, ey: 0 }
        for (let i = 0; i < 100; i++) r = rayNext(r, 247, -66)
        expect([r.x, r.y]).toEqual([96, -26])
    })
    it("الجدار يقرّب إلى ثمانية اتجاهات", () => {
        expect(snap8(247, -66)).toEqual([1, 0])
        expect(snap8(181, 181)).toEqual([1, 1])
    })
    it("نفس المدخلات تعطي نفس الحالة", () => {
        const one = match(), two = match()
        expect(one.accepted).toBe(3)   // الإلقاءات حدثت فعلًا
        expect(one.sawWater).toBe(true) // وظهر الماء في العالم
        expect(two.state).toBe(one.state)
    })
})



const hit = { type: "spawn", spread: 1, amount: 100 }
const make = (impact: unknown[]) => ({
    name: "t", element: "water", form: "projectile",
    castTime: 999, startDelay: 0, speed: 3, range: 120,
    on: { impact, expire: [] },
})

describe("parseSpell", () => {
    it("castTime = cost", () => {
        expect(parseSpell(make([hit])).castTime).toBe(9)
        expect(parseSpell(make([hit, hit])).castTime).toBe(11)
    })
    it("rejects 3 effects", () => {
        expect(() => parseSpell(make([hit, hit, hit]))).toThrow("at most 2")
    })
    it("startDelay adds cost", () => {
        const at = (startDelay: number) => parseSpell({ ...make([hit]), startDelay })
        expect(at(240).castTime).toBe(10)
        expect(at(241).castTime).toBe(11)
        expect(at(1200).castTime).toBe(14)
        expect(() => at(1201)).toThrow("<= 1200")
    })
})


function disk() {
    const m = new Map<string, string>()
    return {
        m,
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => { m.set(k, v) },
    }
}

describe("store", () => {
    it("first run copies spells.json", () => {
        const s = createStore(disk())
        expect(s.slot(0)?.name).toBe("water ball")
        expect(s.slot(3)?.name).toBe("fire beam")
    })
    it("saved spell and slot survive reload", () => {
        const d = disk()
        const a = createStore(d)
        const id = a.save({ ...a.slot(0)!, name: "mine" })
        a.setSlot(1, id)
        expect(createStore(d).slot(1)?.name).toBe("mine")
    })
    it("invalid spell is hidden but kept", () => {
        const d = disk()
        createStore(d)
        const key = "spells-war.library"
        d.m.set(key, d.m.get(key)!.replace("water ball", ""))
        const s = createStore(d)
        expect(s.slot(0)).toBeUndefined()
        expect(JSON.parse(d.m.get(key)!).items).toHaveLength(s.list().length + 1)
    })
    it("range limit", () => {
        expect(() => parseSpell({ ...make([hit]), range: 301 })).toThrow("<= 300")
    })
        it("remove empties the slot and survives reload", () => {
        const d = disk()
        const a = createStore(d)
        const id = a.save({ ...a.slot(0)!, name: "temp" })
        a.setSlot(2, id)
        a.remove(id)
        const b = createStore(d)
        expect(b.slot(2)).toBeUndefined()
        expect(b.list().some(x => x.id === id)).toBe(false)
        expect(b.slot(0)?.name).toBe("water ball")
    })
})



describe("draft", () => {
    it("every spell survives a round trip", () => {
        for (const s of spells) expect(parseSpell(toSpell(fromSpell(s), s.name))).toEqual(s)
    })
    it("new draft cost", () => expect(draftCost(newDraft())).toBe(9))
    it("lightning is always a beam", () => {
        expect(toSpell({ ...newDraft(), element: "lightning", form: "wall" }, "x").form).toBe("beam")
    })
    it("auto name", () => expect(draftName(newDraft(), ["ماء قذيفة 1"])).toBe("ماء قذيفة 2"))
    it("motion cost", () => {
        const cost = (motion: string) => parseSpell({ ...make([hit]), motion }).castTime
        expect(cost("arc")).toBe(9)
        expect(cost("bounce")).toBe(11)
        expect(cost("pierce")).toBe(13)
        expect(() => parseSpell({ ...make([hit]), element: "lightning", form: "beam", motion: "arc" })).toThrow("straight")
    })
})


function fly(motion: string, wall?: { x: number; width: number }) {
    const world = new World(320, 180)
    const p = new Player(40, 90)
    world.players.push(p)
    if (wall)
        for (let y = 0; y < 180; y++)
            for (let x = wall.x; x < wall.x + wall.width; x++) world.set(x, y, material.stone)
    const spell = parseSpell({
        name: "t", element: "water", form: "projectile", startDelay: 0, speed: 3, range: 120, motion,
        on: { impact: [{ type: "spawn", spread: 1, amount: 100 }], expire: [] },
    })
    expect(pressCast(world, spell, p, AIM, 0, 0)).toBe(true)
    const cast = world.casts[0]!
    const path: string[] = []
    for (let k = 0; k < 500 && world.casts.length > 0; k++) {
        caststep(world)
        path.push(`${cast.x},${cast.y}`)
    }
    return { p, cast, path }
}

describe("motion", () => {
    it("arc falls and repeats exactly", () => {
        const a = fly("arc")
        expect(a.cast.dy).toBeGreaterThan(0)
        expect(fly("arc").path).toEqual(a.path)
    })
    it("bounce turns back", () => expect(fly("bounce", { x: 100, width: 1 }).cast.bounces).toBe(1))
    it("pierce crosses a thin wall", () => {
        const { cast } = fly("pierce", { x: 80, width: 3 })
        expect(cast.pierced).toBe(3)
        expect(cast.x).toBeGreaterThan(82)
    })
    it("boomerang hits its caster", () => {
        const { p } = fly("boomerang")
        expect(p.hp).toBe(new Player(0, 0).hp - 11)
    })
    it("motion survives a round trip", () => {
        const s = toSpell({ ...newDraft(), motion: "arc" }, "x")
        expect(toSpell(fromSpell(parseSpell(s)), "x")).toEqual(s)
    })
})

describe("explode", () => {
    it("breaks by material", () => {
        const w = new World(120, 72)
        w.set(68, 36, material.sand)
        w.set(52, 36, material.stone) // بعد 8: خارج نصف القطر 5
        w.set(60, 40, material.stone) // بعد 4: داخله
        w.set(60, 30, material.wall)
        explode(w, 60, 36, 10)
        expect(w.get(68, 36)).toBe(material.empty)
        expect(w.get(52, 36)).toBe(material.stone)
        expect(w.get(60, 40)).toBe(material.empty)
        expect(w.get(60, 30)).toBe(material.wall)
    })
    it("damages near players only", () => {
        const w = new World(120, 72)
        const near = new Player(60, 30), far = new Player(10, 30)
        w.players.push(near, far)
        explode(w, 60, 36, 10)
        expect(near.hp).toBe(980)
        expect(far.hp).toBe(1000)
    })
})




describe("skycolor", () => {
    it("لون القمة ولون الأفق", () => {
        expect(skycolor(0)).toEqual([38, 24, 72])
        expect(skycolor(HORIZON)).toEqual([255, 184, 104])
        expect(skycolor(287)).toEqual([255, 184, 104])
    })
    it("بين لونين: خليط منهما", () => {
        expect(skycolor(20)).toEqual([55, 30, 88])
    })
})