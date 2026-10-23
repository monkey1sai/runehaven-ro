import { ARCH } from '../../config/archStudy';
export type Point = [number,number];
// Closed slab intersection, shared by LOS and swept-radius pillar collision.
function intersects(a:Point,b:Point,rect:readonly number[]):boolean {
 let lo=0,hi=1;
 for(let axis=0;axis<2;axis++){
  const d=b[axis]-a[axis];if(d===0){if(a[axis]<rect[axis]||a[axis]>rect[axis+2])return false;}
  else {const t1=(rect[axis]-a[axis])/d,t2=(rect[axis+2]-a[axis])/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false;}
 }return true;
}
const expanded=()=>[ARCH.cover[0]-ARCH.radius,ARCH.cover[1]-ARCH.radius,ARCH.cover[2]+ARCH.radius,ARCH.cover[3]+ARCH.radius];
function distanceToSegment(p:Point,a:Point,b:Point){const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;const t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);}
export class SpatialStudy {
 #positions=new Map<string,Point>();#directions=new Map<string,Point>();
 constructor(actors:{id:string;position:Point}[]){
  for(const a of actors){const p=a.position;if(!Array.isArray(p)||p.length!==2||!p.every(Number.isSafeInteger)||!this.inBounds(p)||intersects(p,p,expanded())||this.#positions.has(a.id)||[...this.#positions.values()].some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<=2*ARCH.radius))throw new Error('Invalid spatial fixture');this.#positions.set(a.id,[...p]);this.#directions.set(a.id,[0,0]);}
 }
 private inBounds(p:Point){return p[0]>=ARCH.radius&&p[1]>=ARCH.radius&&p[0]<=ARCH.width-ARCH.radius&&p[1]<=ARCH.height-ARCH.radius;}
 setDirection(id:string,d:Point){if(!this.#positions.has(id)||!Array.isArray(d)||d.length!==2||!d.every(v=>v===-1||v===0||v===1)||Math.abs(d[0])+Math.abs(d[1])>1)return false;this.#directions.set(id,[d[0],d[1]]);return true;}
 /** Pure swept query; no eligibility callback is allowed to move an actor. */
 previewShift(id:string,d:Point,distance:number):Point|undefined {
  const start=this.#positions.get(id);
  if(!start||d.length!==2||!d.every(v=>v===-1||v===0||v===1)||Math.abs(d[0])+Math.abs(d[1])!==1||!Number.isSafeInteger(distance)||distance<100||distance>4000)return;
  let p:Point=[...start];
  for(let travelled=100;travelled<=distance;travelled+=100){
   const next:Point=[p[0]+d[0]*100,p[1]+d[1]*100];
   if(!this.inBounds(next)||intersects(p,next,expanded())||[...this.#positions].some(([other,q])=>other!==id&&distanceToSegment(q,p,next)<=2*ARCH.radius))break;
   p=next;
  }
  return p[0]===start[0]&&p[1]===start[1]?undefined:p;
 }
 shift(id:string,d:Point,distance:number):Point|undefined {
  const p=this.previewShift(id,d,distance);if(!p)return;
  this.#positions.set(id,[...p]);this.#directions.set(id,[0,0]);return [...p];
 }
 step(canMove:(id:string)=>boolean):string[]{
  const moved:string[]=[];
  for(const [id,p] of this.#positions){if(!canMove(id))continue;const d=this.#directions.get(id)!;if(!d[0]&&!d[1])continue;
   const next:Point=[p[0]+d[0]*ARCH.speed*ARCH.stepMs/1000,p[1]+d[1]*ARCH.speed*ARCH.stepMs/1000];
   if(!this.inBounds(next)||intersects(p,next,expanded())||[...this.#positions].some(([other,q])=>other!==id&&distanceToSegment(q,p,next)<=2*ARCH.radius))continue;
   this.#positions.set(id,next);moved.push(id);
  }return moved;
 }
 eligibility(a:string,b:string,range:number):string|undefined {const p=this.#positions.get(a),q=this.#positions.get(b);if(!p||!q)return 'position';if(Math.hypot(p[0]-q[0],p[1]-q[1])>range)return 'range';if(intersects(p,q,ARCH.cover))return 'line-of-sight';}
 snapshot(){return {positions:Object.fromEntries([...this.#positions].map(([id,p])=>[id,[...p]])),directions:Object.fromEntries([...this.#directions].map(([id,p])=>[id,[...p]]))};}
}
