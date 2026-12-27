import './style.css'
import { World } from './sim/world'
import { step } from './sim/step'
import { Renderer } from './render/canvas'
import { material } from './sim/material';
import { buildgroups } from './sim/matrialstep/solidstep';
import { pressCast } from './sim/spells/cast';
import { spells } from './sim/spells/spell';
import { createSpellbar } from './ui/spellbar';
import { createJoystick } from './ui/joystick';
import { Player } from './sim/player';
import { createHud } from './ui/hud';



const Height =180;
const Width =320;


const limitmove =100;

const secend = 1000/60;

let accumulator = 0;

let ticks =0;

const world = new World(Width,Height)

const renderer = new Renderer(world)
world.scene = w => {
    for (let y = 30; y < 100; y++)
        for (let x = 140; x < 200; x++) {
            w.set(x, y, material.sand)
            w.set(x + 100, y, material.ice)
            w.set(x + 100, y - 20, material.wood)
        }
    for (let i = 0; i < w.cells.length; i++) {
        const x = i % Width, y = Math.floor(i / Width)
        if (w.cells[i] === material.lava) w.settemp(x, y, 1200)
        if (w.cells[i] === material.ice) w.settemp(x, y, -300)
    }
    buildgroups(w)
    w.set(105, 5, material.empty)
}
world.reset()
let thistime = 0; 




const dqt=document.getElementById("score")as HTMLElement





const currentSpell = createSpellbar(spells)

// مؤقت حتى تأتي العصا: لمس العالم يلقي نحو اليسار
const player = new Player(80, 20)
world.players.push(player)   // بدل السطر القديم
const dummy = new Player(40, 20)
world.players.push(dummy)
const updateHud = createHud(world,player, dummy)


createJoystick("stick", "knob", {
    release: (dx, dy) => pressCast(world, currentSpell(), player, dx, dy, ticks),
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

buildgroups(world) 


function frame(now:number){
    if(thistime >= 1){
        accumulator +=Math.min(limitmove,now - thistime) ;
        
        // داخل frame:
        const t0 = performance.now()
        renderer.render(ticks)
        total += performance.now() - t0
        frames++
        if (frames === 300) {
            if (dqt) dqt.textContent = `render: ${(total / 300).toFixed(2)} ms | step: ${stepAvg.toFixed(2)} ms`
            total = 0
            frames = 0
        }
        
        while (accumulator>secend) {
            updateHud()
            const s0 = performance.now()
            step(world, ticks++)
            stepTotal += performance.now() - s0
            stepCount++
            if (stepCount === 300) {
                stepAvg = stepTotal / 300
                stepTotal = 0
                stepCount = 0
            }
            accumulator-=secend;
            
        }
    }
    thistime = now
    requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
const rect = document.getElementById("pixel")!.getBoundingClientRect()
dqt.textContent = `screen ${innerWidth}x${innerHeight} | game ${Math.round(rect.width)}x${Math.round(rect.height)} at ${Math.round(rect.x)},${Math.round(rect.y)}`
