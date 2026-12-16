import { World } from "./world";
import {material } from "./material";



function powderstep(world :World,x:number , y:number ,tick:number):void{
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
}


function pressuretest(world:World,y1:number,y2:number){
    let first_pressure=0;
    let secend_pressure=0;
    
    for (let x = 0; x < world.width; x++) {
        if(world.get(x,y1)===material.water) first_pressure++;
        if(world.get(x,y2)===material.water) secend_pressure++;
    }

    const Difrent_Pressure=Math.floor(Math.abs(secend_pressure-first_pressure)/2);
    
    let counter=0;

    for (let x = 0; x < world.width; x++) {
        if(counter<=Difrent_Pressure){
            if(first_pressure > secend_pressure){
                if(world.get(x,y1)===material.water){
                    world.set(x,y1,material.empty)


                    counter++;
                }
                if(world.get(x+Difrent_Pressure,y2)===material.water){
                    for (let i = Difrent_Pressure; i >= 0; i--) {
                        world.set(i,y2,material.water)
                    }

                }
            }
            else{
                if(world.get(x,y2)===material.water){
                    world.set(x,y2,material.empty)


                    counter++;
                }
                if(world.get(x+Difrent_Pressure,y1)===material.water){
                    for (let i = Difrent_Pressure; i >= 0; i--) {
                        world.set(i,y1,material.water)
                    }

                }
            }  
        }

        else x=world.width
    }
}

const frane = 400

// أبعد خلية فارغة على صف الخلية في الاتجاه dir (حتى frane)، وتتوقف عند أول عائق.
// تعيد cellx إن لم تجد شيئًا.
function chekingvoid(world: World, cellx: number, celly: number, dir: number): number {
    let steps = cellx
    for (let i = cellx + dir; world.get(i, celly) === material.empty && Math.abs(i - cellx) <= frane; i += dir) steps = i
    return steps
}

// أول خلية على الطريق (حتى frane) يكون تحتها فراغ، بشرط أن كل خلية قبلها على الصف فارغة.
// أي: مكان سأسقط فيه. تعيد cellx إن لم تجد.
function chekingdownvoid(world: World, cellx: number, celly: number, dir: number): number {
    for (let i = cellx + dir; world.get(i, celly) === material.empty && Math.abs(i - cellx) <= frane; i += dir) {
        if (world.get(i, celly + 1) === material.empty) return i
    }
    return cellx
}

// محاولة حركة أفقية واحدة في الاتجاه dir. تعيد true إن تحركت الخلية.
// المضغوطة (فوقها ماء) تذهب إلى أبعد خلية فارغة، وغير المضغوطة تذهب فقط إلى مكان تسقط فيه.
function sidestep(world: World, x: number, y: number, dir: number, pressured: boolean): boolean {
    
    const target = pressured ? chekingvoid(world, x, y, dir) : chekingdownvoid(world, x, y, dir)
    if (target === x) return false
    world.move(x, y, target, y)
    return true
}

function liqudestep(world: World, x: number, y: number, tick: number): void {
    // 1) سقوط عمودي
    if (world.get(x, y + 1) === material.empty) {
        world.move(x, y, x, y + 1)
        return
    }

    // 2) انزلاق قطري (قبل الأفقي)
    const right = world.get(x + 1, y + 1) === material.empty
    const left = world.get(x - 1, y + 1) === material.empty
    if (right && left) {
        world.move(x, y, (x + tick) % 2 === 1 ? x + 1 : x - 1, y + 1)
        return
    }
    if (right) {
        world.move(x, y, x + 1, y + 1)
        return
    }
    if (left) {
        world.move(x, y, x - 1, y + 1)
        return
    }

    // 3) أفقي: الاتجاه الأول يتبدل حسب (x+tick)، وحركة واحدة على الأكثر في الخطوة
    const pressured = world.get(x, y - 1) === material.water
    const first = (x + tick) % 2 === 1 ? 1 : -1
    if (sidestep(world, x, y, first, pressured)) return
    sidestep(world, x, y, -first, pressured)
}

function measure(world: World): void {
    const counts = new Uint16Array(world.width)

    for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
            if (world.get(x, y) === material.water) {
                counts[x] = counts[x]! + 1
            }
        }
    }

    let max = 0
    let min = world.height + 1
    let maxDiff = 0

    for (let x = 0; x < world.width; x++) {
        const c = counts[x]!
        if (c > max) max = c
        if (c > 0 && c < min) min = c

        if (x > 0) {
            const prev = counts[x - 1]!
            if (c > 0 && prev > 0) {
                const d = Math.abs(c - prev)
                if (d > maxDiff) maxDiff = d
            }
        }
    }

    console.log("max", max, "min", min, "maxDiff", maxDiff)
}
export function step(world:World,tick:number){
    let element = 0;
    let minx=world.width-1;
    let miny=world.height-1;
    let maxx=0;
    let maxy=0;
    let waternum=0;
    if (tick % 60 === 0) {
        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                if(world.ismoved(x,y)){
                    if(x<minx) minx=x;
                    if(x>maxx) maxx=x;
                    if(y<miny) miny=y;
                    if(y>maxy) maxy=y;
                    
                    element++;
                }
                if(world.get(x,y)===material.water) waternum++;
            }
        }
        console.log(element);
        console.log("water cells number",waternum);
        console.log("minx",minx,"maxx",maxx,"miny",miny,"maxy",maxy);
        
    } 
    world.donemoves()
    
    if (tick % 60 === 0) measure(world)
    
    for(let y= world.height-1;y>=0;y--){
        if(tick % 2 === 1 ){
            for(let x= 0;x<world.width;x++){
                if(!world.ismoved(x,y)){
                    if(world.get(x,y)===material.sand){
                        powderstep(world,x,y,tick)
                    }
                    if(world.get(x,y)===material.water){
                        liqudestep(world,x,y,tick)
                    }
                }
            }
        }
        else{
            for(let x= world.width-1;x >= 0;x--){
                if(!world.ismoved(x,y)){
                    if(world.get(x,y)===material.sand){
                        powderstep(world,x,y,tick)
                    }
                    if(world.get(x,y)===material.water){
                        liqudestep(world,x,y,tick)
                    }
                }
            }
        }
    }
}