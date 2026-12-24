import {test} from 'node:test'
import assert from 'node:assert/strict'
import jpeg from 'jpeg-js'
import {sanitizePhoto,jpegStructure} from '../supabase/functions/prime-community-media-prepare/photo.mjs'
import {validDerivative,validOriginal,validHash} from '../supabase/functions/_shared/community-media-http.mjs'
const photo=(width=64,height=48)=>Buffer.from(jpeg.encode({width,height,data:new Uint8Array(width*height*4).fill(180)},80).data)
test('real decode/raster re-encode strips EXIF, ICC, XMP and comment metadata',()=>{
 const source=photo()
 const segment=(marker,payload)=>{const b=Buffer.from(payload);return Buffer.concat([Buffer.from([255,marker,0,b.length+2]),b])}
 const embedded=Buffer.concat([source.subarray(0,2),segment(0xe1,'Exif\0\0PRIVATE_GPS'),segment(0xe2,'ICC_PROFILE\0PRIVATE_PROFILE'),segment(0xe1,'http://ns.adobe.com/xap/1.0/\0PRIVATE_XMP'),segment(0xfe,'PRIVATE_COMMENT'),source.subarray(2)])
 const result=sanitizePhoto(embedded,jpeg,{size:embedded.length,width:64,height:48})
 assert.equal(result.width,64);assert.equal(result.height,48);assert.equal(result.mime,'image/jpeg')
 assert.equal(Buffer.from(result.bytes).includes(Buffer.from('PRIVATE_')),false)
 assert.deepEqual(jpegStructure(result.bytes,{sanitized:true}),{width:64,height:48})
 assert.equal(jpeg.decode(result.bytes).data.length,64*48*4)
})
test('reject truncated JPEGs, misleading MIME/malformed segments and trailing polyglot bytes',()=>{
 const source=photo()
 for(const invalid of [source.subarray(0,source.length-1),Buffer.concat([source,Buffer.from('<script>bad')]),Buffer.from([255,216,...new Array(200).fill(0),255,217])]){
  assert.throws(()=>sanitizePhoto(invalid,jpeg))
 }
 const inflated=Buffer.from(source),frame=inflated.indexOf(Buffer.from([255,192]));inflated.writeUInt16BE(65000,frame+5)
 assert.throws(()=>sanitizePhoto(inflated,jpeg))
 assert.throws(()=>sanitizePhoto(source,jpeg,{size:source.length,width:1,height:1}))
})
test('derivative path is independent of owner, restricted to exact submission ID and supported output',()=>{
 const submission='aaaaaaaa-1111-1111-1111-111111111111',owner='bbbbbbbb-1111-1111-1111-111111111111',asset='cccccccc-1111-1111-1111-111111111111',object='dddddddd-1111-1111-1111-111111111111'
 const src={path:owner+'/'+asset+'.jpg',asset_id:asset,object_id:object,object_version:'v0',mime:'image/jpeg',size:1000,media_kind:'photo'}
 assert.equal(validOriginal(src,owner),true)
 assert.equal(validOriginal(src,submission),false)
 assert.equal(validDerivative({...src,path:submission+'.jpg'},submission),true)
 assert.equal(validDerivative(src,submission),false)
 assert.equal(validDerivative({...src,path:submission+'.mp4',mime:'video/mp4'},submission),false)
 assert.equal(validHash('1'.repeat(64)),true)
})
