/** 이미지 바이트에서 형식과 픽셀 크기를 읽는다. */

/** 매직 바이트로 이미지 형식을 판별한다. */
export function sniffImageFormat(data: Uint8Array): string | undefined {
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47
  ) {
    return "png";
  }
  if (
    data.length >= 3 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff
  )
    return "jpg";
  if (
    data.length >= 6 &&
    data[0] === 0x47 &&
    data[1] === 0x49 &&
    data[2] === 0x46
  )
    return "gif";
  if (data.length >= 2 && data[0] === 0x42 && data[1] === 0x4d) return "bmp";
  if (
    data.length >= 12 &&
    data[0] === 0x52 &&
    data[1] === 0x49 &&
    data[2] === 0x46 &&
    data[3] === 0x46 &&
    data[8] === 0x57 &&
    data[9] === 0x45 &&
    data[10] === 0x42 &&
    data[11] === 0x50
  ) {
    return "webp";
  }
  if (data.length >= 5 && data[0] === 0x3c && data[1] === 0x3f) return "svg";
  return undefined;
}

/** PNG, JPEG, GIF의 고유 픽셀 크기를 읽는다. */
export function imageSize(
  data: Uint8Array,
): { width: number; height: number } | undefined {
  const format = sniffImageFormat(data);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  if (format === "png" && data.length >= 24) {
    return {
      width: view.getUint32(16, false),
      height: view.getUint32(20, false),
    };
  }
  if (format === "gif" && data.length >= 10) {
    return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (format === "bmp" && data.length >= 26) {
    return {
      width: view.getInt32(18, true),
      height: Math.abs(view.getInt32(22, true)),
    };
  }
  if (format === "jpg") {
    let offset = 2;
    while (offset + 9 < data.length) {
      if (data[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = data[offset + 1]!;
      // SOF0..SOF15. 사이에 끼어 있는 DHT/DAC/RST 마커는 제외한다.
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        return {
          height: view.getUint16(offset + 5, false),
          width: view.getUint16(offset + 7, false),
        };
      }
      offset += 2 + view.getUint16(offset + 2, false);
    }
  }
  return undefined;
}
