import './style.css'
import { World } from './sim/world'
import { step } from './sim/step'
import { Renderer } from './render/canvas'
import { material } from './sim/material';
import { buildgroups } from './sim/matrialstep/solidstep';


const Height =180;
const Width =320;


const limitmove =100;

const secend = 1000/60;

let accumulator = 0;

let ticks =0;

const world = new World(Width,Height)

const renderer = new Renderer(world)

let thistime = 0; 
for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) { 
        if(x>100 && x<400 && y>90 && y<200){
            world.set(x, y, material.water)
            
        } 
    }
    
}

for (let y = 10; y < 50; y++)
    for (let x = 120; x < 300; x++) world.set(x, y, material.flame)
world.ignite(130, 12)

const dqt=document.getElementById("score")as HTMLElement





let total = 0
let frames = 0

let stepTotal = 0
let stepCount = 0
let stepAvg = 0

buildgroups(world) 
world.set(105, 5, material.empty)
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

