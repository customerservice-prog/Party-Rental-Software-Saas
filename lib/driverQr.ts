// QR version 6-L, byte mode, fixed mask 0. Public driver-login URL only.
// 136 data codewords in two blocks of 68, 18 Reed-Solomon symbols per block.
// Reject oversize content rather than truncating or encoding a different URL.
export function driverQrMatrix(value:string):boolean[][]|null{
 const bytes=Array.from(new TextEncoder().encode(value));if(bytes.length>134)return null;
 const bits:number[]=[];function push(v:number,len:number){for(let i=len-1;i>=0;i--)bits.push((v>>>i)&1)}
 push(4,4);push(bytes.length,8);for(const b of bytes)push(b,8);push(0,Math.min(4,1088-bits.length));while(bits.length%8)bits.push(0);
 const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((v,b)=>(v<<1)|b,0));for(let n=0;data.length<136;n++)data.push(n%2?17:236);
 function mul(x:number,y:number){let z=0;for(let i=7;i>=0;i--){z=((z<<1)^((z>>>7)*0x11d))&255;z^=((y>>>i)&1)*x;}return z;}
 const divisor=new Array<number>(18).fill(0);divisor[17]=1;let root=1;for(let i=0;i<18;i++){for(let j=0;j<18;j++){divisor[j]=mul(divisor[j],root);if(j+1<18)divisor[j]^=divisor[j+1];}root=mul(root,2);}
 function rem(block:number[]){const r=new Array<number>(18).fill(0);for(const b of block){const factor=b^r.shift()!;r.push(0);for(let i=0;i<18;i++)r[i]^=mul(divisor[i],factor);}return r;}
 const a=data.slice(0,68),b=data.slice(68),ea=rem(a),eb=rem(b),words:number[]=[];for(let i=0;i<68;i++)words.push(a[i],b[i]);for(let i=0;i<18;i++)words.push(ea[i],eb[i]);
 const size=41,m=Array.from({length:size},()=>new Array<boolean>(size).fill(false)),f=Array.from({length:size},()=>new Array<boolean>(size).fill(false));
 function set(x:number,y:number,v:boolean){if(x>=0&&y>=0&&x<size&&y<size){m[y][x]=v;f[y][x]=true;}}
 for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4);}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(34+dx,34+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 const bit=(i:number)=>((0x77c4>>>i)&1)!==0;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(size-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,size-15+i,bit(i));set(8,size-8,true);
 let k=0;for(let right=size-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<size;vert++){const y=((right+1)&2)===0?size-1-vert:vert;for(let j=0;j<2;j++){const x=right-j;if(f[y][x])continue;const v=k<words.length*8&&((words[k>>>3]>>>(7-(k&7)))&1)!==0;m[y][x]=v!==((x+y)%2===0);k++;}}}
 return m;
}
