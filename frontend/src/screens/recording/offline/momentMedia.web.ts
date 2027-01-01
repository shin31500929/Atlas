/**
 * Web 版。expo-file-system が Web に対応していないので、ピッカーが返した
 * URI（blob:）をそのまま使う（タブを閉じると消えるので、オンライン前提）。
 */
export async function persistMomentMedia(
  sourceUri: string,
  _clientId: string,
  _mediaType: "image" | "video",
): Promise<string> {
  return sourceUri;
}

export function deleteMomentMedia(_uri: string | null): void {}
