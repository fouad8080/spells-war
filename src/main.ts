import './style.css'
import { World } from './sim/world'
import { step } from './sim/step'
import { Renderer } from './render/canvas'
import { material } from './sim/material';
import { buildgroups } from './sim/matrialstep/solidstep';
import { pressCast } from './sim/spells/cast';
import { createStore } from './ui/store';
import { createSpellbar } from './ui/spellbar';
import { createJoystick } from './ui/joystick';
import { Player } from './sim/player';
import { createHud } from './ui/hud';
import { AIM, snap8 } from './sim/spells/aim';
import { createPanel } from './ui/panel';
import { TICKS_PER_SECOND } from './sim/spells/spell';
import { generatedesert, makerng } from './sim/generate';

const Height = 288;
const Width = 480;


const limitmove =100;

const secend = 1000/TICKS_PER_SECOND;

let accumulator = 0;

let ticks =0;

const world = new World(Width,Height)

const renderer = new Renderer(world)
let seed = Date.now() >>> 0   // خارج sim، فهذا مسموح
let shownseed = seed
world.scene = w => {
    shownseed = seed
    generatedesert(w, seed)
    seed = makerng(seed)()    // بذرة الجولة التالية
    for (let i = 0; i < w.cells.length; i++) {
        const x = i % Width, y = Math.floor(i / Width)
        if (w.cells[i] === material.lava) w.settemp(x, y, 1200)
        if (w.cells[i] === material.ice) w.settemp(x, y, -300)
    }
    buildgroups(w)
}
world.reset()
let thistime = 0; 




const dqt=document.getElementById("score")as HTMLElement





const store = createStore()
const spellbar = createSpellbar(i => store.slot(i))
createPanel(store, spellbar.refresh)
// مؤقت حتى تأتي العصا: لمس العالم يلقي نحو اليسار
const player = new Player(80, 20)
world.players.push(player)   // بدل السطر القديم
const dummy = new Player(40, 20)
world.players.push(dummy)
const updateHud = createHud(world,player, dummy)


const aim = { x: 0, y: 0 } // للرسم فقط، لا يدخل المحاكاة

createJoystick("stick", "knob", {
    aim: (x, y) => {
        if (spellbar.current()?.form === "wall") {
            const [wx, wy] = snap8(x, y)
            x = wx * AIM; y = wy * AIM
        }
        aim.x = x; aim.y = y
    },
    release: (dx, dy) => {
        const spell = spellbar.current()
        if (spell) pressCast(world, spell, player, dx, dy, ticks)
    },
})


createJoystick("move", "moveknob", {
    move: (dx, dy) => { player.inputX = dx; player.inputY = dy },
})

// pointerup لأن المتصفح لا يسمح بملء الشاشة عند بداية اللمس
addEventListener("pointerup", async e => {
    if (e.pointerType !== "touch" || document.fullscreenElement) return
    try {
        await document.documentElement.requestFullscreen()
        // lock غير موجودة في أنواع TypeScript، فنصفها بأنفسنا
        const o = screen.orientation as ScreenOrientation & { lock(v: "landscape"): Promise<void> }
        await o.lock("landscape")
    } catch (err) {
        console.warn(err) // متصفح لا يدعمه: تستمر اللعبة
    }
})

let total = 0
let frames = 0

let stepTotal = 0
let stepCount = 0
let stepAvg = 0

let stepMax = 0


function frame(now: number) {
    if (thistime >= 1) {
        accumulator += Math.min(limitmove, now - thistime)

        const t0 = performance.now()
        renderer.render(ticks, aim)
        total += performance.now() - t0 // وقت الرسم
        frames++
        if (frames === 300) {
            if (dqt) dqt.textContent = `render: ${(total / 300).toFixed(2)} ms | step: ${stepAvg.toFixed(2)} ms | max: ${stepMax.toFixed(1)} ms | seed ${shownseed}`
            total = 0
            frames = 0
            stepMax = 0
        }

        while (accumulator > secend) {
            updateHud()
            const s0 = performance.now()
            step(world, ticks++)
            const took = performance.now() - s0 // وقت خطوة واحدة
            stepTotal += took
            stepMax = Math.max(stepMax, took)
            stepCount++
            if (stepCount === 300) {
                stepAvg = stepTotal / 300
                stepTotal = 0
                stepCount = 0
            }
            accumulator -= secend
        }
    }
    thistime = now
    requestAnimationFrame(frame)
}

requestAnimationFrame(frame)
const rect = document.getElementById("pixel")!.getBoundingClientRect()
dqt.textContent = `screen ${innerWidth}x${innerHeight} | game ${Math.round(rect.width)}x${Math.round(rect.height)} at ${Math.round(rect.x)},${Math.round(rect.y)}`
