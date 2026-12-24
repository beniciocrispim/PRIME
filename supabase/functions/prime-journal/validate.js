import { Input, BufferSource, MP4, WEBM, EncodedPacketSink } from 'npm:mediabunny@1.66.8'
import jpeg from 'npm:jpeg-js@0.4.4'
import { readPacket } from './packet.js'
export async function validate(bytes) {
  const { meta, files } = readPacket(bytes)
  for (const [i, data] of files.entries()) {
    const m = meta.assets[i]
    if (m.type === 'image/jpeg') {
      const im = jpeg.decode(data, {
        maxResolutionInMP: 4,
        maxMemoryUsageInMB: 64,
        tolerantDecoding: false,
        useTArray: true,
      })
      if (im.exifBuffer || im.comments?.length || Math.max(im.width, im.height) > 1920)
        throw Error('photo')
    } else {
      const input = new Input({
        formats: [m.type === 'video/mp4' ? MP4 : WEBM],
        source: new BufferSource(data),
      })
      try {
        const track = await input.getPrimaryVideoTrack()
        if (!track || !['avc', 'vp8', 'vp9', 'av1'].includes(await track.getCodec()))
          throw Error('codec')
        const w = await track.getDisplayWidth(),
          h = await track.getDisplayHeight(),
          seconds = await input.computeDuration()
        if (!(
          w > 0 &&
          h > 0 &&
          w * h <= 8294400 &&
          seconds >= 0.1 &&
          seconds <= 60.1 &&
          Math.abs(seconds - m.duration) < 0.4
        ))
          throw Error('duration')
        if (!(await new EncodedPacketSink(track).getFirstPacket())?.byteLength) throw Error('empty')
      } finally {
        input.dispose()
      }
    }
  }
  return meta.kind
}
