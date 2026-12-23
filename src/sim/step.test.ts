import { describe, it, expect } from "vitest";
import { World } from "./world";
import { material } from "./material";
import {  buildgroups  ,placesolid} from "./matrialstep/solidstep";
import { step } from "./step";
import { FIRE,findReaction } from "./reactions";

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
    it("puts out the fire and removes the water, with no steam", () => {
        const w = scene()
        igniteWood(w)
        expect(w.get(WATER, Y)).toBe(material.water)

        expect(runUntilOut(w)).toBeLessThan(MAX)

        expect(w.get(WATER, Y)).toBe(material.empty)
        expect(w.get(WOOD, Y)).toBe(material.wood)
        expect(w.getgasamount(WATER, Y)).toBe(0)
    })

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

    it("is deterministic", () => {
        const a = scene()
        const b = scene()
        igniteWood(a)
        igniteWood(b)

        const ta = runUntilOut(a)
        const tb = runUntilOut(b)

        expect(ta).toBeLessThan(MAX) // التفاعل وقع فعلًا
        expect(tb).toBe(ta)
        expect(Array.from(b.cells)).toEqual(Array.from(a.cells))
        expect(Array.from(b.burning)).toEqual(Array.from(a.burning))
    })

    it("reacts even if the chunk was asleep when ignited", () => {
        const w = scene()
        w.idle.fill(2)
        expect(w.issleep(0)).toBe(true)
        igniteWood(w)

        expect(runUntilOut(w)).toBeLessThan(MAX)
        expect(w.get(WATER, Y)).toBe(material.empty)
    })
})
describe("flame", () => {
    function lit() {
        const w = new World(40, 36)
        w.set(10, 35, material.flame)
        w.ignite(10, 35)
        expect(w.burning[35 * 40 + 10]).toBeGreaterThan(0)
        return w
    }

    it("dies after its lifetime", () => {
        const w = lit()
        for (let t = 0; t < 30; t++) step(w, t)
        expect(w.get(10, 35)).toBe(material.empty)
    })

    it("is removed by water, water stays", () => {
        const w = lit();
        w.set(11, 35, material.water);
        w.set(12, 35, material.wall);
        step(w, 0);
        expect(w.get(10, 35)).toBe(material.empty);
        expect(w.get(11, 35)).toBe(material.water);
    })
})