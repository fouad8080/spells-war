import { material,type materialid } from "./material";


export class World {
    readonly height : number;
    readonly width : number;
    readonly cells : Uint8Array;
    readonly moved : Uint8Array;
    readonly sleeping : Uint8Array;

    constructor(width:number,height:number) {
        this.width = width;
        this.height = height;
        this.cells = new Uint8Array(width*height);
        this.moved = new Uint8Array(width*height);
        this.sleeping = new Uint8Array(width*height);
    }

    isBounds(x:number,y:number):boolean{
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    get(x:number,y:number){
        if(!this.isBounds(x,y)) return material.wall;
        return this.cells[y*this.width +x] as materialid;
    }
    
    set(x:number,y:number,id:materialid){
        if(!this.isBounds(x,y)) return;
        this.cells[y*this.width +x]=id;
        this.moved[y*this.width +x]=0;
    }

    ismoved(x:number,y:number) :boolean{
        if(this.moved[y*this.width +x]===1) return true
        return false
    }

    isSleeping(x:number,y:number,id:materialid){
        if(this.moved[y*this.width +x]===1) return true
        return false
    }

    donemoves(){
        this.moved.fill(0)
    }
    
    sleep(x:number,y:number){
        this.moved[y*this.width +x]=1
    }

    wake(x:number,y:number){
        this.sleeping[y*this.width +x]=0
        this.sleeping[y+1*this.width +x]=0
        this.sleeping[y-1*this.width +x]=0
        this.sleeping[y*this.width +x+1]=0
        this.sleeping[y*this.width +x-1]=0
        this.sleeping[y+1*this.width +x-1]=0
        this.sleeping[y+1*this.width +x+1]=0
        this.sleeping[y-1*this.width +x+1]=0
        this.sleeping[y-1*this.width +x-1]=0
        
    }

    move(x:number,y:number,ch_x:number,ch_y:number){
        this.set(ch_x,ch_y,this.get(x,y))
        this.moved[ch_y*this.width +ch_x]=1;
        this.wake(ch_x,ch_y)
        this.set(x,y,material.empty)
    }
}