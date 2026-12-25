// Small images. Those with EXIF data name the maker of the camera, SPYCAM.
import { crc32, deflateSync } from 'node:zlib'

const data = (...lines) => Buffer.from(lines.join(''), 'base64')

/** 60 by 30, red on the left, blue on the right. EXIF turns it by 90 degrees: red is on top. */
export const JPEG = data(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4QBURXhpZgAATU0AKgAAAAgAAwEPAAIAAAAHAAAAMgESAAMAAAABAAYAAIglAAQA',
  'AAABAAAAOgAAAABTUFlDQU0AAAABAAEAAgAAAAJOAAAAAAAAAP/bAEMADQkKCwoIDQsKCw4ODQ8TIBUTEhITJxweFyAu',
  'KTEwLiktLDM6Sj4zNkY3LC1AV0FGTE5SU1IyPlphWlBgSlFST//bAEMBDg4OExETJhUVJk81LTVPT09PT09PT09PT09P',
  'T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT//AABEIAB4APAMBIgACEQEDEQH/xAAfAAABBQEBAQEB',
  'AQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHB',
  'FVLR8CQzYnKCCQoWFxgZGiUmJygpKjQ1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoOEhYaHiImK',
  'kpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4eLj5OXm5+jp6vHy8/T19vf4+fr/xAAf',
  'AQADAQEBAQEBAQEBAAAAAAAAAQIDBAUGBwgJCgv/xAC1EQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIy',
  'gQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4',
  'eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T1',
  '9vf4+fr/2gAMAwEAAhEDEQA/AOfooorxj9JCoL3/AI9H/D+dT1Be/wDHo/4fzrty7/fKX+KP5o5Mf/utX/C/yZk0UUV+',
  'qn5qFFFFAG7RRRX46fqoVBe/8ej/AIfzqeoL3/j0f8P5125d/vlL/FH80cmP/wB1q/4X+TMmiiiv1U/NQooooA//2Q==',
)

/** 60 by 30, with EXIF data. */
export const PNG = data(
  'iVBORw0KGgoAAAANSUhEUgAAADwAAAAeCAIAAAD/+uoYAAAAQGVYSWZNTQAqAAAACAACAQ8AAgAAAAcAAAAmiCUABAAA',
  'AAEAAAAuAAAAAFNQWUNBTQAAAAEAAQACAAAAAk4AAAAAAAAAMNN2EAAAAD9JREFUeJztzkERACAMwDCGf8+gYn0lAnqd',
  'd7bM2Wrfpe4q0xXTFdMV0xXTFdMV0xXTFdMV0xXTFdMV0xXTlQ+M6wI7lWwyKgAAAABJRU5ErkJggg==',
)

/** 900 by 300, with EXIF data. */
export const WEBP = data(
  'UklGRogAAABXRUJQVlA4WAoAAAAIAAAAgwMAKwEAVlA4TCEAAAAvg8NKAAdQvIj+BwQkSf/3B0b0P+M///nPf/7zn//8',
  'Xw4ARVhJRkAAAABNTQAqAAAACAACAQ8AAgAAAAcAAAAmiCUABAAAAAEAAAAuAAAAAFNQWUNBTQAAAAEAAQACAAAAAk4A',
  'AAAAAAAA',
)

/** 20 by 10, two frames. */
export const GIF = data(
  'R0lGODlhFAAKAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAAFAAKAAAIGQABCBxI',
  'sKDBgwgTKlzIsKHDhxAjSpyoMCAAIfkEAQoAAQAsAAAAABQACgCBAAD/AAAAAAAAAAAACBkAAQgcSLCgwYMIEypcyLCh',
  'w4cQI0qcqDAgADs=',
)

/** 20 by 10, two frames. */
export const MOVING_WEBP = data(
  'UklGRoQAAABXRUJQVlA4WAoAAAACAAAAEwAACQAAQU5JTQYAAAAAAAAAAABBTk1GKAAAAAAAAAAAABMAAAkAAGQAAAJW',
  'UDhMDwAAAC8TQAIABxD9j/4HIqL/AQBBTk1GKAAAAAAAAAAAABMAAAkAAGQAAABWUDhMDwAAAC8TQAIABxDR//4HIqL/',
  'AQA=',
)

function chunk(kind, content) {
  const named = Buffer.concat([Buffer.from(kind), content])
  const file = Buffer.alloc(named.length + 8)
  file.writeUInt32BE(content.length)
  named.copy(file, 4)
  file.writeUInt32BE(crc32(named), named.length + 4)
  return file
}

/** A black PNG, filled up with a text to the size in bytes. */
export function png(width, height, bytes = 0) {
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width)
  head.writeUInt32BE(height, 4)
  head[8] = 1
  const pixels = deflateSync(Buffer.alloc((Math.ceil(width / 8) + 1) * height))
  const start = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head)])
  const end = Buffer.concat([chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))])
  const rest = bytes - start.length - end.length - 12
  const text = rest > 0 ? chunk('tEXt', Buffer.alloc(rest, 'a\0b')) : Buffer.alloc(0)
  return Buffer.concat([start, text, end])
}

/** The width and height that the file itself has. */
export function sizeOf(file) {
  const is = (text, at) => file.toString('latin1', at, at + text.length) === text
  if (is('PNG', 1)) return [file.readUInt32BE(16), file.readUInt32BE(20)]
  if (is('GIF', 0)) return [file.readUInt16LE(6), file.readUInt16LE(8)]
  if (is('VP8X', 12)) return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1]
  if (is('VP8 ', 12)) return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]
  if (is('VP8L', 12)) {
    const bits = file.readUInt32LE(21)
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
  }
  // A JPEG: the first segment that starts a frame has the size.
  let at = 2
  while (file[at + 1] < 0xc0 || file[at + 1] > 0xc2) at += 2 + file.readUInt16BE(at + 2)
  return [file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)]
}
