const MAX_BYTES=20_000_000, MAX_ELEMENTS=100_000
class InvalidVideo extends Error { constructor(message){super(message);this.name='InvalidVideo'} }
const assert=(ok,message)=>{if(!ok)throw new InvalidVideo(message)}
const integer=(n)=>Number.isSafeInteger(n)&&n>=0
const text=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n))
function mp4(b){
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);let count=0
 const u32=p=>d.getUint32(p),u16=p=>d.getUint16(p)
 const boxes=(start,end)=>{
  const out=[]
  for(let p=start;p<end;){
   assert(++count<=MAX_ELEMENTS&&end-p>=8,'mp4_box')
   let size=u32(p),h=8
   const type=text(b,p+4,4)
   if(size===1){assert(end-p>=16,'mp4_box');size=Number(d.getBigUint64(p+8));h=16}
   if(size===0)size=end-p
   assert(integer(size)&&size>=h&&size<=end-p,'mp4_box')
   out.push({type,start:p,p:p+h,end:p+size});p+=size
  }
  return out
 }
 const child=x=>boxes(x.p,x.end)
 const one=(a,t)=>{const x=a.filter(v=>v.type===t);assert(x.length===1,'mp4_'+t);return x[0]}
 const need=(x,n)=>assert(x.end-x.p>=n,'mp4_'+x.type)
 const timing=x=>{need(x,20);const v=b[x.p];assert(v===0||v===1,'mp4_timing');if(v===1)need(x,32)
  const scale=u32(x.p+(v?20:12)),duration=v?Number(d.getBigUint64(x.p+24)):u32(x.p+16)
  assert(scale>0&&integer(duration)&&duration>0,'mp4_timing');return duration/scale*1000}
 const top=boxes(0,b.length),ftyp=one(top,'ftyp');need(ftyp,8)
 assert(top[0]===ftyp&&!['heic','heix','hevc','hevx','mif1','msf1','avif','avis','qt  '].includes(text(b,ftyp.p,4)),'mp4_brand')
 const moov=child(one(top,'moov')),mdats=top.filter(x=>x.type==='mdat'&&x.end>x.p)
 assert(mdats.length&&!top.some(x=>x.type==='moof')&&!moov.some(x=>x.type==='mvex'),'mp4_fragmented_or_empty')
 const movieDuration=timing(one(moov,'mvhd'))
 const videos=[]
 for(const trak of moov.filter(x=>x.type==='trak')){
  const t=child(trak),m=child(one(t,'mdia')),hdlr=one(m,'hdlr');need(hdlr,12)
  const handler=text(b,hdlr.p+8,4);assert(['vide','soun'].includes(handler),'mp4_track_type')
  const duration=timing(one(m,'mdhd')),st=child(one(child(one(m,'minf')),'stbl'))
  const samples=one(st,'stsd');need(samples,8);assert(u32(samples.p+4)===1,'mp4_sample_descriptions')
  const entry=one(boxes(samples.p+8,samples.end),handler==='vide'?'avc1':'mp4a')
  const stsz=one(st,'stsz');need(stsz,12);const fixed=u32(stsz.p+4),n=u32(stsz.p+8)
  assert(n>0&&n<=MAX_ELEMENTS&&(fixed?stsz.p+12===stsz.end:stsz.p+12+n*4===stsz.end),'mp4_sample_sizes')
  const size=i=>fixed||u32(stsz.p+12+i*4)
  const stts=one(st,'stts');need(stts,8);const nt=u32(stts.p+4)
  assert(nt>0&&nt<=MAX_ELEMENTS&&stts.p+8+nt*8===stts.end,'mp4_timestamps')
  let timed=0, ticks=0;for(let i=0;i<nt;i++){const c=u32(stts.p+8+i*8),t=u32(stts.p+12+i*8);assert(c&&t,'mp4_timestamps');timed+=c;ticks+=c*t}
  assert(timed===n&&Number.isSafeInteger(ticks),'mp4_sample_count')
  const mdhd=one(m,'mdhd'),scale=u32(mdhd.p+(b[mdhd.p]===1?20:12))
  assert(Math.abs(ticks/scale*1000-duration)<=Math.max(100,duration*.02),'mp4_duration_mismatch')
  const chunks=st.filter(x=>x.type==='stco'||x.type==='co64');assert(chunks.length===1,'mp4_chunk_offsets')
  const c=chunks[0],wide=c.type==='co64'?8:4;need(c,8);const nc=u32(c.p+4)
  assert(nc>0&&nc<=n&&c.p+8+nc*wide===c.end,'mp4_chunk_offsets')
  const sc=one(st,'stsc');need(sc,8);const nr=u32(sc.p+4);assert(nr>0&&nr<=nc&&sc.p+8+nr*12===sc.end,'mp4_chunks')
  const runs=[];for(let i=0;i<nr;i++){let p=sc.p+8+i*12;const first=u32(p),samples=u32(p+4);assert(first>0&&first<=nc&&samples>0&&u32(p+8)===1&&(!i?first===1:first>runs[i-1].first),'mp4_chunks');runs.push({first,samples})}
  let sample=0,run=0,previousEnd=0,keyframe=false
  for(let i=0;i<nc;i++){if(run+1<nr&&runs[run+1].first===i+1)run++
   const offset=wide===8?Number(d.getBigUint64(c.p+8+i*wide)):u32(c.p+8+i*wide);assert(integer(offset)&&offset>=previousEnd,'mp4_chunk_overlap')
   let length=0;for(let j=0;j<runs[run].samples;j++){assert(sample<n,'mp4_sample_count');const len=size(sample++);assert(len>0,'mp4_empty_sample');if(handler==='vide'){
     let p=offset+length,end=p+len;assert(end<=b.length&&end-p>4,'mp4_avc_sample')
     let slice=false
     while(p<end){assert(end-p>=4,'mp4_avc_nal');const n=u32(p);p+=4;assert(n>0&&p+n<=end,'mp4_avc_nal')
      const h=b[p],type=h&31;assert((h&128)===0&&type>0&&type<=12,'mp4_avc_nal')
      if(type===1||type===5)slice=true;if(type===5)keyframe=true;p+=n
     }
     assert(slice,'mp4_avc_no_slice')
    }
    length+=len;assert(length<=MAX_BYTES,'mp4_sample_size')}
   assert(mdats.some(x=>offset>=x.p&&offset+length<=x.end),'mp4_sample_bounds');previousEnd=offset+length
  }
  assert(sample===n,'mp4_sample_count')
  if(handler==='vide'){
   assert(keyframe,'mp4_avc_keyframe');need(entry,78);const width=u16(entry.p+24),height=u16(entry.p+26)
   const avcc=one(boxes(entry.p+78,entry.end),'avcC');need(avcc,7);assert(b[avcc.p]===1&&(b[avcc.p+4]&3)===3,'mp4_avc_config')
   videos.push({width,height,duration_ms:Math.max(duration,movieDuration),codec:'avc1'})
  }
 }
 assert(videos.length===1,'mp4_video_tracks')
 return {...videos[0],mime:'video/mp4'}
}
function webm(b){
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);let count=0
 function vint(p,end,id=false){
  assert(p<end,'webm_vint');let mask=128,n=1;while(n<=8&&!(b[p]&mask)){mask>>=1;n++}
  assert(n<=(id?4:8)&&p+n<=end,'webm_vint')
  let v=BigInt(id?b[p]:b[p]&~mask);for(let i=1;i<n;i++)v=(v<<8n)+BigInt(b[p+i])
  const unknown=!id&&v===((1n<<BigInt(7*n))-1n)
  assert(unknown||v<=BigInt(Number.MAX_SAFE_INTEGER),'webm_vint');return {v:Number(v),n,unknown}
 }
 function elements(s,e,allow=false){const out=[];for(let p=s;p<e;){assert(++count<=MAX_ELEMENTS,'webm_elements');const id=vint(p,e,true),size=vint(p+id.n,e),start=p+id.n+size.n
  assert(!size.unknown||(allow&&id.v===0x18538067),'webm_unknown_size');const end=size.unknown?e:start+size.v;assert(end<=e,'webm_bounds');out.push({id:id.v,p:start,end});p=end}return out}
 const children=x=>elements(x.p,x.end),one=(a,id)=>{const r=a.filter(x=>x.id===id);assert(r.length===1,'webm_element_'+id.toString(16));return r[0]}
 const uint=x=>{assert(x.end>x.p&&x.end-x.p<=6,'webm_uint');let y=0;for(let p=x.p;p<x.end;p++)y=y*256+b[p];return y}
 const optional=(a,id)=>a.find(x=>x.id===id)
 const top=elements(0,b.length,true),header=children(one(top,0x1a45dfa3)),doctype=one(header,0x4282)
 assert(text(b,doctype.p,doctype.end-doctype.p)==='webm','webm_doctype')
 const seg=children(one(top,0x18538067)),info=children(one(seg,0x1549a966)),ts=optional(info,0x2ad7b1),scale=ts?uint(ts):1_000_000
 assert(scale>=1_000&&scale<=1_000_000_000,'webm_timescale')
 const dur=optional(info,0x4489);let duration=0
 if(dur){const n=dur.end-dur.p;assert(n===4||n===8,'webm_duration');duration=(n===4?d.getFloat32(dur.p):d.getFloat64(dur.p))*scale/1e6;assert(Number.isFinite(duration)&&duration>0,'webm_duration')}
 const tracks=new Map();let video
 for(const t of children(one(seg,0x1654ae6b)).filter(x=>x.id===0xae)){
  const a=children(t),num=uint(one(a,0xd7)),type=uint(one(a,0x83)),codec=one(a,0x86),codecName=text(b,codec.p,codec.end-codec.p),def=optional(a,0x23e383)
  assert(num>0&&!tracks.has(num)&&[1,2].includes(type),'webm_track')
  const tr={num,type,codec:codecName,default_ms:def?uint(def)/1e6:0,count:0,last:-1,minGap:Infinity}
  if(type===1){assert(!video&&['V_VP8','V_VP9'].includes(codecName),'webm_codec');const v=children(one(a,0xe0));Object.assign(tr,{width:uint(one(v,0xb0)),height:uint(one(v,0xba))});video=tr}
  else assert(['A_OPUS','A_VORBIS'].includes(codecName),'webm_codec')
  tracks.set(num,tr)
 }
 assert(video,'webm_video_track')
 let endMs=0,firstVideo=Infinity,videoKey=false
 for(const cl of seg.filter(x=>x.id===0x1f43b675)){
  const a=children(cl),base=uint(one(a,0xe7))
  for(const el of a){
   if(el.id!==0xa3&&el.id!==0xa0)continue
   const group=el.id===0xa0?children(el):null,block=group?one(group,0xa1):el
   const v=vint(block.p,block.end),p=block.p+v.n;assert(!v.unknown&&block.end-p>3,'webm_block')
   const track=tracks.get(v.v);assert(track,'webm_track_reference')
   const flags=b[p+2];assert((flags&6)===0,'webm_lacing_unsupported')
   const ms=(base+d.getInt16(p))*scale/1e6;assert(ms>=0&&ms>=track.last,'webm_timestamp')
   if(track.last>=0&&ms>track.last)track.minGap=Math.min(track.minGap,ms-track.last)
   track.last=ms;track.count++
   if(track===video){
    firstVideo=Math.min(firstVideo,ms)
    const payload=p+3
    if(track.codec==='V_VP8'){
     assert(block.end-payload>=3,'webm_vp8_header')
     if((b[payload]&1)===0){assert(block.end-payload>=10&&b[payload+3]===0x9d&&b[payload+4]===1&&b[payload+5]===0x2a,'webm_vp8_keyframe');assert((d.getUint16(payload+6,true)&0x3fff)===video.width&&(d.getUint16(payload+8,true)&0x3fff)===video.height,'webm_vp8_dimensions');videoKey=true}
    }else{
     assert(block.end-payload>=2&&(b[payload]>>6)===2,'webm_vp9_header')
     // Profiles 0–2 store show_existing_frame/frame_type in this first byte.
     const profile=((b[payload]>>5)&1)+((b[payload]>>3)&2)
     assert(profile<3,'webm_vp9_profile')
     const existing=(b[payload]&8)!==0,inter=(b[payload]&4)!==0
     if(!existing&&!inter){
      assert(block.end-payload>=4&&b[payload+1]===0x49&&b[payload+2]===0x83&&b[payload+3]===0x42,'webm_vp9_keyframe');videoKey=true
     }
    }
   }
   const bd=group&&optional(group,0x9b);endMs=Math.max(endMs,ms+(bd?uint(bd)*scale/1e6:track.default_ms||0))
  }
 }
 assert(video.count>0&&firstVideo<=1000&&videoKey,'webm_video_empty')
 for(const t of tracks.values()){assert(t.count>0,'webm_track_empty');endMs=Math.max(endMs,t.last+(t.default_ms|| (Number.isFinite(t.minGap)?t.minGap:0)))}
 assert(endMs>0&&(duration===0||Math.abs(endMs-duration)<=Math.max(250,duration*.05)),'webm_duration_mismatch')
 return {mime:'video/webm',width:video.width,height:video.height,duration_ms:Math.max(endMs,duration),codec:video.codec}
}
export function validateVideo(bytes,{kind='short',expected}={}){
 try{
  assert(bytes instanceof Uint8Array&&bytes.length>=32&&bytes.length<=MAX_BYTES,'video_size')
  const meta=text(bytes,4,4)==='ftyp'?mp4(bytes):bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3?webm(bytes):null
  assert(meta,'video_format')
  const out={...meta,size:bytes.length,duration_ms:Math.ceil(meta.duration_ms)}
  assert(integer(out.width)&&integer(out.height)&&out.width>0&&out.height>0&&Math.max(out.width,out.height)<=4096,'video_dimensions')
  assert(out.duration_ms>0&&out.duration_ms<=(kind==='story'?30_000:60_000),'video_duration')
  if(expected){assert(out.mime===expected.mime&&out.size===expected.size,'video_metadata_mismatch');assert((out.width===expected.width&&out.height===expected.height)||(out.width===expected.height&&out.height===expected.width),'video_dimensions_mismatch');assert(Math.abs(out.duration_ms-expected.duration_ms)<=Math.max(250,out.duration_ms*.03),'video_duration_mismatch')}
  return {valid:true,...out,validation:'container-structure-v1',moderated:false}
 }catch(e){return {valid:false,error:e instanceof InvalidVideo?e.message:'video_invalid',moderated:false}}
}
