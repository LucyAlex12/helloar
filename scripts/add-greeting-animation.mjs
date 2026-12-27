import fs from 'node:fs';
import path from 'node:path';

const files = [
  'public/models/characters/Business_Female_02.glb',
  'public/models/characters/Business_Male_01.glb',
  'public/models/characters/omalucy.glb',
];
const boneNames = {
  spine: ['Bip01 Spine', 'Spine'], chest: ['Bip01 Spine2', 'Spine02', 'Spine01'],
  shoulder: ['Bip01 R Clavicle', 'RightShoulder'], upper: ['Bip01 R UpperArm', 'RightArm'],
  fore: ['Bip01 R Forearm', 'RightForeArm'], hand: ['Bip01 R Hand', 'RightHand'],
  head: ['Bip01 Head', 'Head', 'head'],
};
const times = [0, .2, .4, .6, .8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.6];
function multiply(a,b){const[ax,ay,az,aw]=a,[bx,by,bz,bw]=b;return[ax*bw+aw*bx+ay*bz-az*by,ay*bw+aw*by+az*bx-ax*bz,az*bw+aw*bz+ax*by-ay*bx,aw*bw-ax*bx-ay*by-az*bz];}
function eulerXYZ([x,y,z]){const c1=Math.cos(x/2),c2=Math.cos(y/2),c3=Math.cos(z/2),s1=Math.sin(x/2),s2=Math.sin(y/2),s3=Math.sin(z/2);return[s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3+s1*s2*c3,c1*c2*c3-s1*s2*s3];}
function pose(k,t){const waving=t<2.4;switch(k){case'spine':return[0,0,Math.sin(t*1.15)*.018];case'chest':return[Math.sin(t*1.5)*.012,0,Math.sin(t*.8)*.012];case'head':return[Math.sin(t*.8)*.012,Math.sin(t*.45)*.025,0];case'shoulder':return waving?[-.85,0,-.25]:[Math.sin(t)*.018,0,0];case'upper':return waving?[-1.05,0,-.28+Math.sin(t*9)*.12]:[Math.sin(t*1.3)*.02,0,0];case'fore':return waving?[0,0,Math.sin(t*9)*.25]:[0,0,0];case'hand':return waving?[0,0,Math.sin(t*9)*.12]:[0,0,0];default:return[0,0,0];}}
function readGlb(b){if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2)throw Error('Expected GLB 2.0');let o=12,j=null,bin=null;while(o<b.length){const n=b.readUInt32LE(o),type=b.readUInt32LE(o+4),chunk=b.subarray(o+8,o+8+n);if(type===0x4e4f534a)j=JSON.parse(chunk.toString('utf8').trim());else if(type===0x004e4942)bin=Buffer.from(chunk);o+=8+n;}if(!j||!bin)throw Error('GLB JSON/BIN missing');return{json:j,bin};}
function writeGlb(j,bin){const jb=Buffer.from(JSON.stringify(j)),jp=(4-jb.length%4)%4,bp=(4-bin.length%4)%4,pj=Buffer.concat([jb,Buffer.alloc(jp,0x20)]),pb=Buffer.concat([bin,Buffer.alloc(bp)]),total=12+8+pj.length+8+pb.length,h=Buffer.alloc(12);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(total,8);const jh=Buffer.alloc(8),bh=Buffer.alloc(8);jh.writeUInt32LE(pj.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(pb.length);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([h,jh,pj,bh,pb]);}
function add(file){const{json:j,bin}=readGlb(fs.readFileSync(file));j.animations??=[];if(j.animations.some(a=>a.name==='Hello Greeting')){j.animations.sort((a,b)=>(a.name==='Hello Greeting'?-1:0)-(b.name==='Hello Greeting'?-1:0));console.log(file+': Hello Greeting moved to first animation');fs.writeFileSync(file,writeGlb(j,bin));return;}const nodes=j.nodes??[],selected={};for(const[k,names]of Object.entries(boneNames)){const i=nodes.findIndex(n=>names.includes(n.name));if(i>=0)selected[k]=i;}for(const k of['shoulder','upper','fore','hand'])if(selected[k]===undefined)throw Error(file+': missing required '+k+' bone');let binary=Buffer.from(bin);const align=()=>{const p=(4-binary.length%4)%4;if(p)binary=Buffer.concat([binary,Buffer.alloc(p)]);};const addAccessor=(values,type,count,min,max)=>{align();const offset=binary.length,data=Buffer.alloc(values.length*4);values.forEach((v,i)=>data.writeFloatLE(v,i*4));binary=Buffer.concat([binary,data]);const view=(j.bufferViews??=[]).push({buffer:0,byteOffset:offset,byteLength:data.length})-1;const a={bufferView:view,componentType:5126,count,type};if(min)a.min=min;if(max)a.max=max;return(j.accessors??=[]).push(a)-1;};const input=addAccessor(times,'SCALAR',times.length,[0],[2.6]),samplers=[],channels=[];for(const[k,i]of Object.entries(selected)){const base=nodes[i].rotation??[0,0,0,1],values=[];for(const t of times)values.push(...multiply(base,eulerXYZ(pose(k,t))));const output=addAccessor(values,'VEC4',times.length),sampler=samplers.push({input,output,interpolation:'LINEAR'})-1;channels.push({sampler,target:{node:i,path:'rotation'}});}j.animations.push({name:'Hello Greeting',samplers,channels});j.buffers??=[{byteLength:bin.length}];j.buffers[0].byteLength=binary.length;fs.writeFileSync(file,writeGlb(j,binary));console.log(file+': added Hello Greeting ('+channels.length+' bones)');}
for(const f of files)add(path.resolve(f));
