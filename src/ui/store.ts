import { parseSpell, type Spell } from "../sim/spells/spell"
import raw from "../sim/spells/spells.json"



export const SLOTS = 4
const KEY = "spells-war.library"
const VERSION = 1 // رفعه يعيد المكتبة إلى الافتراضية

type Item = { id: number; data: unknown }
type Saved = { version: number; nextId: number; items: Item[]; slots: (number | null)[] }
type Disk = Pick<Storage, "getItem" | "setItem">

function defaults(): Saved {
    const items = (raw as unknown[]).map((data, i) => ({ id: i + 1, data }))
    return { version: VERSION, nextId: items.length + 1, items, slots: items.slice(0, SLOTS).map(x => x.id) }
}

function load(disk: Disk): Saved {
    const text = disk.getItem(KEY)
    if (text !== null) {
        try {
            const s = JSON.parse(text) as Saved
            if (s.version === VERSION && Array.isArray(s.items) && Array.isArray(s.slots)) return s
        } catch { /* نص تالف */ }
        disk.setItem(`${KEY}.backup`, text) // لا نضيّع القديم
    }
    const fresh = defaults()
    disk.setItem(KEY, JSON.stringify(fresh))
    return fresh
}

export function createStore(disk: Disk = localStorage) {
    const saved = load(disk)
    const write = () => disk.setItem(KEY, JSON.stringify(saved))
    const find = (id: number | null | undefined) => saved.items.find(x => x.id === id)

    // غير الصالحة تُخفى وتبقى محفوظة
    function valid(item: Item): Spell | undefined {
        try { return parseSpell(item.data) }
        catch (err) { console.warn(err); return undefined }
    }

    return {
        list(): { id: number; spell: Spell }[] {
            return saved.items.flatMap(item => {
                const spell = valid(item)
                return spell ? [{ id: item.id, spell }] : []
            })
        },
        slot(i: number): Spell | undefined {
            const item = find(saved.slots[i])
            return item && valid(item)
        },
        slotId: (i: number) => saved.slots[i] ?? undefined,
        setSlot(i: number, id: number) {
            if (i < 0 || i >= SLOTS || !find(id)) return
            saved.slots[i] = id
            write()
        },
                // الخانة التي فيها التعويذة تفرغ
        remove(id: number) {
            const at = saved.items.findIndex(x => x.id === id)
            if (at < 0) return
            saved.items.splice(at, 1)
            saved.slots = saved.slots.map(s => (s === id ? null : s))
            write()
        },
        // بلا id: تعويذة جديدة. ترمي خطأ إن لم تجتز الفحص
        save(data: unknown, id?: number): number {
            const spell = parseSpell(data)
            const item = find(id)
            if (id !== undefined && !item) throw new Error(`store: no spell ${id}`)
            const target = item ?? { id: saved.nextId++, data: spell }
            target.data = spell
            if (!item) saved.items.push(target)
            write()
            return target.id
        },
    }
}