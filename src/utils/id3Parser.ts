export interface TrackMetadata {
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 1) {
      // UTF-16 with BOM
      return new TextDecoder('utf-16').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function findTerminator(bytes: Uint8Array, start: number, encoding: number): number {
  if (encoding === 1 || encoding === 2) {
    for (let i = start; i < bytes.length - 1; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
    }
    return bytes.length;
  }
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0) return i;
  }
  return bytes.length;
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  const safeMime = mime && mime.startsWith('image/') ? mime : 'image/jpeg';
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${safeMime};base64,${btoa(binary)}`;
}

const metadataCache = new WeakMap<File, TrackMetadata>();

export async function readTrackMetadata(file: File): Promise<TrackMetadata> {
  const cached = metadataCache.get(file);
  if (cached) return cached;

  const result: TrackMetadata = {};

  try {
    const sliceSize = Math.min(file.size, 2 * 1024 * 1024);
    const buffer = await file.slice(0, sliceSize).arrayBuffer();
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);

    if (
      bytes.length >= 10 &&
      bytes[0] === 0x49 && // I
      bytes[1] === 0x44 && // D
      bytes[2] === 0x33    // 3
    ) {
      const version = bytes[3];
      const tagSize = readSynchsafeInt(view, 6);
      const limit = Math.min(bytes.length, 10 + tagSize);
      let offset = 10;

      // Skip extended header if present (bit 6 of flags)
      if ((bytes[5] & 0x40) !== 0 && offset + 4 <= limit) {
        const extSize = version === 4 ? readSynchsafeInt(view, offset) : view.getUint32(offset);
        offset += version === 4 ? extSize : 4 + extSize;
      }

      while (offset + 10 <= limit) {
        const frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
          bytes[offset + 3]
        );
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

        const frameSize =
          version === 4 ? readSynchsafeInt(view, offset + 4) : view.getUint32(offset + 4);
        if (frameSize <= 0 || offset + 10 + frameSize > bytes.length) break;

        const dataStart = offset + 10;
        const frameData = bytes.subarray(dataStart, dataStart + frameSize);

        if (frameId === 'TIT2' && frameData.length > 1) {
          result.title = decodeText(frameData.subarray(1), frameData[0]);
        } else if (frameId === 'TPE1' && frameData.length > 1) {
          result.artist = decodeText(frameData.subarray(1), frameData[0]);
        } else if (frameId === 'TALB' && frameData.length > 1) {
          result.album = decodeText(frameData.subarray(1), frameData[0]);
        } else if (frameId === 'APIC' && frameData.length > 4 && !result.artworkUrl) {
          const encoding = frameData[0];
          const mimeEnd = findTerminator(frameData, 1, 0);
          const mime = decodeText(frameData.subarray(1, mimeEnd), 0) || 'image/jpeg';
          // picture type is 1 byte after mime null terminator
          const descStart = mimeEnd + 2;
          const descEnd = findTerminator(frameData, descStart, encoding);
          const imgStart = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
          if (imgStart < frameData.length) {
            const imgBytes = frameData.subarray(imgStart);
            if (imgBytes.length > 64) {
              result.artworkUrl = bytesToDataUrl(imgBytes, mime);
            }
          }
        }

        offset += 10 + frameSize;
      }
    }
  } catch {
    // Gracefully fall back to empty metadata
  }

  metadataCache.set(file, result);
  return result;
}
