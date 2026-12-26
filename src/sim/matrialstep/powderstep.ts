import { material,kind } from "../material"
import { World } from "../world"



export function powderstep(world :World,x:number , y:number ,tick:number):void{
    if ( world.get( x, y+1) === material.empty){
        world.move(x,y,x,y+1)
    }
    
    else if (world.get(x+1, y+1) === material.empty && world.get(x-1 , y+1) === material.empty){
        if((x+tick) % 2 === 1 ){
            world.move(x,y,x+1,y+1)
        }
        else{
            world.move(x,y,x-1,y+1)
        }
        
    }
    else if (world.get(x+1, y+1) === material.empty ){
        world.move(x,y,x+1,y+1)

    }
    else if (world.get(x-1, y+1) === material.empty ){
        world.move(x,y,x-1,y+1)

    }
    if(world.get(x,y) === material.sand && world.getkind(x,y+1) === kind.liquid){
        const matrial= world.get(x,y+1)
        world.set(x,y+1,material.sand)
        world.set(x,y,matrial);
        world.swaptemp(x, y, x, y + 1)
        return
    }
}