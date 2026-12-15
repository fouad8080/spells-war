import { palette } from "./palette";
import { World } from "../sim/world";
import { type materialid } from "../sim/material";






export class Renderer {
    private readonly canvas : HTMLCanvasElement
    private readonly ctx : CanvasRenderingContext2D 
    private readonly imagedata : ImageData 
    private readonly world:World
    constructor(world:World){
        this.world = world
        this.canvas = document.getElementById("pixel") as HTMLCanvasElement;

        this.canvas.width = world.width;
        this.canvas.height = world.height;

        this.canvas.style.width = `${world.width}px`;
        this.canvas.style.height = `${world.height}px`;

        
        const ctx = this.canvas.getContext("2d");
        
        if (!ctx) {
            throw new Error("Unable to get the 2D canvas context");
        }
        
        this.ctx = ctx
        this.imagedata = this.ctx.createImageData(world.width,world.height)
    }
    
    render(){
        for (let x = 0; x < this.world.cells.length; x++) {
            const p=x*4;
            const colors= palette(this.world.cells[x] as materialid)
            this.imagedata.data[ p ] = colors[0]
            this.imagedata.data[p + 1 ] = colors[1]
            this.imagedata.data[p + 2 ] = colors[2]
            this.imagedata.data[p + 3 ] = 255
        }
        
        this.ctx.putImageData(this.imagedata, 0, 0)
    }
}