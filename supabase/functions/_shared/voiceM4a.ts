import { validateAudio } from "./voiceAudio.ts";

// Remux supported, validated mono AAC-LC ADTS frames into an ISO BMFF M4A file.
// No transcoding or label-only extension change. Unsupported AAC profiles,
// inconsistent format, multiple raw data blocks, and CRC frames fail closed.
const rates = [96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
const bytes = (...values: number[]) => Uint8Array.from(values);
const zeros = (size: number) => new Uint8Array(size);
const str = (value: string) => new TextEncoder().encode(value);
const u16 = (value:number) => bytes(value>>>8,value);
const u32 = (value:number) => bytes(value>>>24,value>>>16,value>>>8,value);
function join(...parts: Uint8Array[]): Uint8Array {
  const full=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let offset=0;for(const part of parts){full.set(part,offset);offset+=part.length;}return full;
}
function box(name:string,...parts:Uint8Array[]) {
  const payload=join(...parts);
  return join(u32(payload.length+8),str(name),payload);
}
function full(name:string,flags:number,...parts:Uint8Array[]) {
  return box(name,u32(flags),...parts);
}
function descriptor(tag:number,...parts:Uint8Array[]) {
  const payload=join(...parts);
  if(payload.length>=128)throw new Error("Unsupported AAC descriptor.");
  return join(bytes(tag,payload.length),payload);
}
const matrix=join(u32(0x10000),zeros(12),u32(0x10000),zeros(12),u32(0x40000000));
export function remuxAacToM4a(audio:Uint8Array):Uint8Array {
  validateAudio(audio);
  const index=(audio[2]>>2)&15;
  const sampleRate=rates[index];
  if(!sampleRate||sampleRate>48000)throw new Error("Unsupported AAC rate.");
  const frames:Uint8Array[]=[];
  for(let offset=0;offset<audio.length;){
    const length=((audio[offset+3]&3)<<11)|(audio[offset+4]<<3)|(audio[offset+5]>>5);
    const profile=(audio[offset+2]>>6)&3;
    if(profile!==1||((audio[offset+2]>>2)&15)!==index||(audio[offset+1]&1)!==1||(audio[offset+6]&3)!==0)throw new Error("Unsupported AAC framing.");
    frames.push(audio.subarray(offset+7,offset+length)); offset+=length;
  }
  const duration=frames.length*1024;
  const movieDuration=Math.ceil(duration*1000/sampleRate);
  const audioSpecificConfig=bytes((2<<3)|(index>>1),((index&1)<<7)|(1<<3));
  const esds=full("esds",0,descriptor(3,u16(1),zeros(1),descriptor(4,bytes(0x40,0x15),zeros(3),u32(64000),u32(32000),descriptor(5,audioSpecificConfig)),descriptor(6,bytes(2))));
  const mp4a=box("mp4a",zeros(6),u16(1),zeros(8),u16(1),u16(16),zeros(4),u32(sampleRate*65536),esds);
  const ftyp=box("ftyp",str("M4A "),u32(0),str("M4A "),str("isom"),str("mp42"));
  const mdat=box("mdat",...frames);
  const mvhd=full("mvhd",0,zeros(8),u32(1000),u32(movieDuration),u32(0x10000),u16(0x100),zeros(10),matrix,zeros(24),u32(2));
  const tkhd=full("tkhd",7,zeros(8),u32(1),zeros(4),u32(movieDuration),zeros(8),zeros(4),u16(0x100),zeros(2),matrix,zeros(8));
  const mdhd=full("mdhd",0,zeros(8),u32(sampleRate),u32(duration),u16(0x55c4),zeros(2));
  const hdlr=full("hdlr",0,zeros(4),str("soun"),zeros(12),str("SoundHandler\0"));
  const dinf=box("dinf",full("dref",0,u32(1),full("url ",1)));
  const stbl=box("stbl",
    full("stsd",0,u32(1),mp4a),
    full("stts",0,u32(1),u32(frames.length),u32(1024)),
    full("stsc",0,u32(1),u32(1),u32(frames.length),u32(1)),
    full("stsz",0,u32(0),u32(frames.length),...frames.map(f=>u32(f.length))),
    full("stco",0,u32(1),u32(ftyp.length+8))
  );
  const minf=box("minf",full("smhd",0,zeros(4)),dinf,stbl);
  const moov=box("moov",mvhd,box("trak",tkhd,box("mdia",mdhd,hdlr,minf)));
  return join(ftyp,mdat,moov);
}
