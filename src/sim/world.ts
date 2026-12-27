import { material,type materialid ,kind,kindOf} from "./material";
import { bodystate, type Body } from "./body";
import { materialinfo } from "./materialinfo";
import { type Reactant,FIRE } from "./reactions";
import type { Cast } from "./spells/cast"
import type { Player } from "./player"



export const AMBIENT = 20
export class World {
    readonly height : number;
    readonly width : number;
    readonly cells : Uint8Array;
    readonly moved : Uint8Array;
    readonly chunkwidth : number;
    readonly chunkheight : number;
    readonly idle : Uint8Array;
    readonly chunksPerRow :number
    readonly chunksPercol:number;
    readonly firstgascells: Uint8Array;
    readonly secendgascells: Uint8Array;
    readonly gastype: Uint8Array;
    readonly groupid: Uint16Array;          // رقم مجموعة كل خلية، 0 = لا مجموعة
    readonly groups: (Body | undefined)[];  // الفهرس = رقم المجموعة، الفهرس 0 غير مستعمل
    private freeids: number[] = [];         // أرقام محرَّرة، آخر محرَّر يُستعمل أولًا
    readonly burning: Uint8Array;
    readonly done: Uint8Array;
    readonly temp: Int16Array;
    readonly hot: Uint8Array;
    readonly charge: Uint8Array;
    chargeleft = 0
    chargeheat = 0
    casts: Cast[] = [];
    players: Player[] = []
    restartIn = 0 // 0 = الجولة جارية
    winner: Player | null = null
    scene: (w: World) => void = () => {}

    constructor(width:number,height:number) {
        this.width = width;
        this.height = height;
        this.cells = new Uint8Array(width*height);
        this.moved = new Uint8Array(width*height);
        this.burning = new Uint8Array(width*height);
        this.firstgascells = new Uint8Array(width*height);
        this.secendgascells = new Uint8Array(width*height);
        this.gastype = new Uint8Array(width*height);
        this.groupid = new Uint16Array(width*height);
        this.done = new Uint8Array(width*height);
        this.temp = new Int16Array(width*height).fill(20);
        this.charge = new Uint8Array(width*height);
        this.groups = [undefined];
        this.chunkheight = 36;
        this.chunkwidth = 40;
        this.chunksPerRow = Math.floor(width/this.chunkwidth);
        this.chunksPercol = Math.floor(height/this.chunkheight);
        this.hot = new Uint8Array(this.chunksPerRow * this.chunksPercol);
        if( width % this.chunkwidth !== 0 || height % this.chunkheight  !== 0) console.error("the dimantion of world is not dividable") ;
        
        this.idle = new Uint8Array(Math.floor((width/this.chunkwidth)*(height/this.chunkheight)));
    }

   

    reset() {
        for (const a of [this.cells, this.moved, this.burning, this.firstgascells, this.secendgascells,
            this.gastype, this.groupid, this.done, this.charge, this.idle, this.hot]) a.fill(0)
        this.temp.fill(AMBIENT)
        this.groups.length = 1
        this.freeids.length = 0
        this.chargeleft = this.chargeheat = this.restartIn = 0
        this.casts = []
        this.winner = null
        this.scene(this)
        for (const p of this.players) p.reset()
    }

    isBounds(x:number,y:number):boolean{
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    

    get(x:number,y:number){
        if(!this.isBounds(x,y)) return material.wall;
        return this.cells[y*this.width +x] as materialid;
    }
    getkind(x:number,y:number){
        if(!this.isBounds(x,y)) return kind.walls;
        return kindOf[this.get(x, y ) ]
    }
    getgasamount(x: number, y: number): number {
    if (!this.isBounds(x, y)) return 0;
    return this.firstgascells[y * this.width + x] as number;
    }

    getgastype(x: number, y: number): number {
        if (!this.isBounds(x, y)) return 0;
        return this.gastype[y * this.width + x] as number;
    }

    

    

    set(x: number, y: number, id: materialid) {
        if (!this.isBounds(x, y)) return;
        const i = y * this.width + x;
        const c = this.chunkid(x, y);
        this.wake(this.chunkid(x, y));


        if (kindOf[this.cells[i] as materialid] === kind.liquid || kindOf[id] === kind.liquid) this.wakerow(c)
        else this.wakeneighbor(c)
        
        if(this.getkind(x,y)=== kind.solid){
            const group = this.getgroup(x,y)
            if (group !== 0) {
                this.groupid[y * this.width + x] = 0   // الخلية لم تعد من المجموعة
                const g = this.groups[group]
                if (g) g.dirty = true 
            }
        }

        // جدار يزول: نعيد فحص المجموعات الملاصقة له
        if (kindOf[this.cells[i] as materialid] === kind.walls && kindOf[id] !== kind.walls) {
            for (const n of [this.getgroup(x, y - 1), this.getgroup(x, y + 1),
                             this.getgroup(x - 1, y), this.getgroup(x + 1, y)]) {
                const g = this.groups[n]   // 0 = لا مجموعة، وتعطي undefined
                if (g) g.dirty = true
            }
        }
        this.cells[i] = id;
        this.moved[i] = 0;
        this.burning[i] = 0;
        this.charge[i] = 0;
    }
    setgas(x: number, y: number, amount: number,type: number) {
        if (!this.isBounds(x, y)) return;
        const i = y * this.width + x;
        if (this.cells[i] !== material.empty) return;   // الغاز في الفراغ فقط
        this.wake(this.chunkid(x, y));
        this.wakeneighbor(this.chunkid(x, y));
        // نقص القيمة بين 0 و255 حتى لا تلتف Uint8Array
        const a = Math.max(0, Math.min(255, Math.floor(amount)));
        this.firstgascells[i] = a;
         // لا نوع في خلية بلا غاز
        this.gastype[y * this.width + x] = type;
        if (a === 0) this.gastype[i] = 0;              
    }
    ismoved(x:number,y:number) :boolean{
        if(this.moved[y*this.width +x]===1) return true
        return false
    }

    donemoves(){
        this.moved.fill(0)
    }
    ignite(x: number, y: number) {
        if (!this.isBounds(x, y)) return;
        const i = y * this.width + x;
        const info = materialinfo[this.cells[i] as materialid];
        if (info.burnTime === 0 || this.burning[i] !== 0) return;
        this.burning[i] = info.burnTime;
    }
        move(x:number,y:number,ch_x:number,ch_y:number){
        const from = y*this.width + x, to = ch_y*this.width + ch_x
        const burn = this.burning[from]!
        const charge = this.charge[from]!              // الشحنة تسيل مع الماء
        this.set(ch_x,ch_y,this.get(x,y))
        this.burning[to] = burn
        this.charge[to] = charge
        this.moved[to] = 1
        this.set(x,y,material.empty)
        this.swaptemp(x, y, ch_x, ch_y)
    }

    swaptemp(x1: number, y1: number, x2: number, y2: number) {
        const a = y1 * this.width + x1, b = y2 * this.width + x2
        const heat = this.temp[a]!
        this.temp[a] = this.temp[b]!
        this.temp[b] = heat
        this.markheat(a)
        this.markheat(b)
    }

    chunkid(x:number,y:number) {
        return Math.floor(y / this.chunkheight) * this.chunksPerRow + Math.floor(x / this.chunkwidth)
    }

    wakeneighbor(chunk: number) {
        const cx = chunk % this.chunksPerRow
        const cy = Math.floor(chunk / this.chunksPerRow)
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = cx + dx
                const ny = cy + dy
                // خارج العالم: تجاهل (هذا يمنع إيقاظ صف آخر بالخطأ عند حدّ العمود)
                if (nx < 0 || nx >= this.chunksPerRow || ny < 0 || ny >= this.chunksPercol) continue
                this.wake(ny * this.chunksPerRow + nx)
            }
        }
    }
    
    wakerow(chunk: number) {
        const start = Math.floor(chunk / this.chunksPerRow) * this.chunksPerRow
        for (let c = start; c < start + this.chunksPerRow; c++) this.wake(c)
        this.wakeneighbor(chunk)   // أعلاها وأسفلها كما كان
    }

    issleep(chunk:number){
        if (this.idle[chunk]<2) return false
        return true
    }

    sleep(chunk:number){
        if(this.idle[chunk]<2) this.idle[chunk]+=1
    }

    wake(chunk:number){
        this.idle[chunk]=0
    }

    getgroup(x:number,y:number):number{
        if(!this.isBounds(x,y)) return 0;
        return this.groupid[y*this.width+x] as number;
    }

    // ينشئ مجموعة من خلايا (فهارس مطلقة) ويعيد رقمها
    creategroup(cells:number[],anchored:boolean,top:number[],bottom:number[],dirty:boolean):number{
        const id = this.freeids.pop() ?? this.groups.length;
        if(id > 65535) throw new Error("too many groups");
        this.groups[id] = { id, cells, anchored, state: bodystate.falling ,top,bottom,dirty};
        for (const i of cells) this.groupid[i] = id;
        return id;
    }

    // يحذف مجموعة: يصفّر أرقام خلاياها ويحرّر رقمها
    removegroup(id:number){
        const g = this.groups[id];
        if(!g) return;
        for (const i of g.cells) this.groupid[i] = 0;
        this.groups[id] = undefined;
        this.freeids.push(id);
    }
    // كل ما يمكن أن يتفاعل في هذه الخلية. out مصفوفة نعيد استعمالها
    reactantsAt(x: number, y: number, out: Reactant[]) {
        out.length = 0
        if (!this.isBounds(x, y)) return out
        const i = y * this.width + x
        out.push(this.cells[i] as materialid)                               // المادة
        if (this.burning[i]! > 0) out.push(FIRE)                            // النار
        return out
    }

    extinguish(x: number, y: number) {
        if (!this.isBounds(x, y)) return
        this.burning[y * this.width + x] = 0
        this.wake(this.chunkid(x, y))
    }

    markheat(i: number) {
        if (this.temp[i] === AMBIENT) return
        this.hot[this.chunkid(i % this.width, Math.floor(i / this.width))] = 1
    }
    settemp(x: number, y: number, value: number) {
        if (!this.isBounds(x, y)) return
        const i = y * this.width + x
        this.temp[i] = value
        this.markheat(i)
    }
}