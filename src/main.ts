
import { World } from './sim/world'
import { step } from './sim/step'
import { Renderer } from './render/canvas'
import { material } from './sim/material';



const Height =210;
const Width =720;


const limitmove =100;

const secend = 1000/60;

let accumulator = 0;

let ticks =0;

const world = new World(Width,Height)

const renderer = new Renderer(world)

let thistime = 0; 

for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) { 
        if(x>100 && x<400  && y<30){
            world.set(x+10,y+10,material.water)
        } 
    }
    
}


function frame(now:number){
    if(thistime >= 1){
        accumulator +=Math.min(limitmove,now - thistime) ;
        
        renderer.render();
        while (accumulator>secend) {
            
            step(world,ticks++);
            accumulator-=secend;
            
        }
    }
    thistime = now
    requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

