import { World } from "./world";

import { kind, kindOf, type kindid } from "./material";

import { liqudestep } from "./matrialstep/waterstep";
import { powderstep } from "./matrialstep/powderstep";
import { cleargaz,gasstep } from "./matrialstep/gasstep";
import { solidstepall } from "./matrialstep/solidstep";
import { rebuilddirty } from "./matrialstep/solidstep";
import { firestep } from "./matrialstep/firestep";
import { reactionstep } from "./matrialstep/reactionstep";
import { caststep } from "./spells/cast";
import { heatstep } from "./heat";
import { chargestep } from "./spells/bolt";




function sleepfunc(world:World){
    for (let y = 0; y < world.chunksPercol*world.chunksPerRow; y++) {
                world.sleep(y)
    }
}

export const RESTART_DELAY = 60

function roundstep(world: World) {
    if (world.restartIn > 0) {
        if (--world.restartIn === 0) world.reset()
        return
    }
    if (world.players.every(p => p.hp > 0)) return
    const alive = world.players.filter(p => p.hp > 0)
    for (const p of alive) p.shield = true
    world.winner = alive.length === 1 ? alive[0]! : null
    world.restartIn = RESTART_DELAY
}
const totals: Record<string, number> = {}
function timed(name: string, fn: () => void) {
    const t = performance.now()
    fn()
    totals[name] = (totals[name] ?? 0) + performance.now() - t
}
export function step(world:World,tick:number){
    let chunkid=(x:number,y:number)=>{return y*world.chunksPerRow+ x}
    
    world.donemoves()
    
    
    let elementx =(chunkx:number,x:number)=> {return chunkx * world.chunkwidth + x}
    let elementy =(chunky:number,y:number)=> {return chunky * world.chunkheight + y}
    let check =(chunkx:number,chunky:number,x:number,y:number,k:kindid):boolean=>{
        return kindOf[world.get(elementx(chunkx,x),elementy(chunky,y))] === k
    }
    
    timed("move", () => {for (let chunky = world.chunksPercol-1; chunky >=0 ; chunky--) {
        for (let chunkx = 0; chunkx < world.chunksPerRow; chunkx++) {

            if(!world.issleep(chunkid(chunkx,chunky))){
                for(let y= world.chunkheight-1;y>=0;y--){
                    if(tick % 2 === 1 ){
                        for(let x= 0;x<world.chunkwidth;x++){
                           
                            if(!world.ismoved(elementx(chunkx,x),elementy(chunky,y))){
                                if(check(chunkx,chunky,x,y,kind.powder)){
                                    powderstep(world,elementx(chunkx,x),elementy(chunky,y),tick)
                                }
                                if(check(chunkx,chunky,x,y,kind.liquid)){
                                    liqudestep(world,elementx(chunkx,x),elementy(chunky,y),tick)
                                }
                            }
                        }
                    }
                    else{
                        for(let x= world.chunkwidth-1;x >= 0;x--){
                            if(!world.ismoved(elementx(chunkx,x),elementy(chunky,y))){
                                if(check(chunkx,chunky,x,y,kind.powder)){
                                    powderstep(world,elementx(chunkx,x),elementy(chunky,y),tick)
                                }
                                if(check(chunkx,chunky,x,y,kind.liquid)){
                                    liqudestep(world,elementx(chunkx,x),elementy(chunky,y),tick)
                                }
                            }
                        }
                    }
                }
            }
        }
    } })
    firestep(world, tick);
    timed("cast", () => caststep(world, tick))
    reactionstep(world,tick);
    chargestep(world);
    timed("heat", () => heatstep(world, tick))
    timed("rebuild", () => rebuilddirty(world))
    timed("solid", () => solidstepall(world))
    timed("gas", () => gasstep(world))
    cleargaz(world,tick);
    sleepfunc(world);
    for (const p of world.players) p.update(world)
    roundstep(world)
    if (tick % 600 === 599) { // كل 5 ثوانٍ لعب
        const parts = Object.entries(totals).map(([k, v]) => `${k} ${(v / 600).toFixed(2)}`)
        const awake = world.idle.filter(v => v < 2).length
        console.log(parts.join(" | "), `| awake ${awake}/${world.idle.length}`)
        for (const k in totals) totals[k] = 0
    }
}