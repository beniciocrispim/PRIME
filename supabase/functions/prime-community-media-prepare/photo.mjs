// Codec is injected so Node tests and Deno use exactly the same pinned jpeg-js.
const MAX_INPUT=3_000_000, MAX_PIXELS=3_686_400, MAX_OUTPUT=1_500_000
const ok=(condition,err)=>{if(!condition)throw Error(err)}
// Parse JPEG segment framing before decoding. Reject multiple frames, unusual coding,
// trailing payload, missing scan/end and malformed lengths. Only baseline/progressive 8-bit.
export function jpegStructure(bytes,{sanitized=false}={}){
 ok(bytes instanceof Uint8Array&&bytes.length>=32&&bytes.length<=MAX_INPUT&&bytes[0]===0xff&&bytes[1]===0xd8,'photo_format')
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 let p=2,frame=null,scan=false,scans=0,segments=0,entropy=0
 for(;p<bytes.length;){
  if(scan){
   if(bytes[p]!==255){entropy++;p++;continue}
   if(p+1>=bytes.length)throw Error('photo_truncated')
   const next=bytes[p+1]
   if(next===0){entropy++;p+=2;continue}
   if(next>=0xd0&&next<=0xd7){p+=2;continue}
   scan=false
  }
  ok(++segments<=1024&&bytes[p++]===0xff,'photo_marker')
  while(bytes[p]===255)p++
  const marker=bytes[p++]
  if(marker===0xd9){ok(p===bytes.length&&frame&&scans>0&&entropy>0,'photo_end');return frame}
  ok(marker!==0&&marker!==0xd8&&p+2<=bytes.length,'photo_marker')
  const len=d.getUint16(p);ok(len>=2&&p+len<=bytes.length,'photo_segment')
  const payload=p+2
  if(marker===0xc0||marker===0xc2){
   ok(!frame&&len>=11&&bytes[payload]===8,'photo_frame')
   const height=d.getUint16(payload+1),width=d.getUint16(payload+3),channels=bytes[payload+5]
   ok(width>0&&height>0&&Math.max(width,height)<=1920&&width*height<=MAX_PIXELS&&[1,3].includes(channels)&&len===8+3*channels,'photo_dimensions')
   frame={width,height}
  }else if(marker===0xda){
   ok(frame&&len>=8&&++scans<=16,'photo_scan');scan=true
  }else if(marker>=0xe0&&marker<=0xef||marker===0xfe){
   if(sanitized)ok(marker===0xe0&&len===16&&String.fromCharCode(...bytes.subarray(payload,payload+5))==='JFIF\0','photo_metadata')
  }else{
   ok([0xdb,0xc4,0xdd].includes(marker),'photo_unsupported_marker')
  }
  p+=len
 }
 throw Error('photo_truncated')
}
function resize(data,width,height,max=1280){
 const scale=Math.min(1,max/Math.max(width,height)),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale))
 if(w===width&&h===height)return {data,width,height}
 const output=new Uint8Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const a=(Math.min(height-1,Math.floor((y+.5)*height/h))*width+Math.min(width-1,Math.floor((x+.5)*width/w)))*4
   output.set(data.subarray(a,a+4),(y*w+x)*4)
 }
 return {data:output,width:w,height:h}
}
export function sanitizePhoto(bytes,codec,expected){
 const parsed=jpegStructure(bytes)
 if(expected)ok(bytes.length===expected.size&&parsed.width===expected.width&&parsed.height===expected.height,'photo_metadata_mismatch')
 const decoded=codec.decode(bytes,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:4,maxMemoryUsageInMB:80})
 ok(decoded.width===parsed.width&&decoded.height===parsed.height&&decoded.data?.length===parsed.width*parsed.height*4,'photo_decode')
 // Explicit construction: discard comments, EXIF, ICC, XMP and every input container byte.
 const pixels=resize(decoded.data,decoded.width,decoded.height)
 let clean
 for(const quality of [82,72,62]){
  clean=new Uint8Array(codec.encode(pixels,quality).data)
  if(clean.length<=MAX_OUTPUT)break
 }
 ok(clean&&clean.length<=MAX_OUTPUT,'photo_output_size')
 const actual=jpegStructure(clean,{sanitized:true})
 ok(actual.width===pixels.width&&actual.height===pixels.height,'photo_output')
 const check=codec.decode(clean,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:4,maxMemoryUsageInMB:80})
 ok(check.width===actual.width&&check.height===actual.height&&check.data.length===actual.width*actual.height*4,'photo_output_decode')
 return {bytes:clean,mime:'image/jpeg',size:clean.length,...actual}
}
