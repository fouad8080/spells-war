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





function sleepfunc(world:World){
    for (let y = 0; y < world.chunksPercol*world.chunksPerRow; y++) {
                world.sleep(y)
    }
}


export function step(world:World,tick:number){
    let chunkid=(x:number,y:number)=>{return y*world.chunksPerRow+ x}
    
    world.donemoves()
    
    
    let elementx =(chunkx:number,x:number)=> {return chunkx * world.chunkwidth + x}
    let elementy =(chunky:number,y:number)=> {return chunky * world.chunkheight + y}
    let check =(chunkx:number,chunky:number,x:number,y:number,k:kindid):boolean=>{
        return kindOf[world.get(elementx(chunkx,x),elementy(chunky,y))] === k
    }
    
    for (let chunky = world.chunksPercol-1; chunky >=0 ; chunky--) {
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
    } 
    firestep(world, tick);
    caststep(world)
    reactionstep(world,tick);
    heatstep(world, tick);
    rebuilddirty(world);
    solidstepall(world);                 
    gasstep(world);
    cleargaz(world,tick);
    sleepfunc(world);
    for (const p of world.players) p.update(world)
}