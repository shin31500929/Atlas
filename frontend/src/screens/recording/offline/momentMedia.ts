import { Directory, File, Paths } from "expo-file-system";

/**
 * 記録中の投稿の写真・動画を、送り終えるまで端末のアプリ用フォルダに置いておく。
 *
 * 画像ピッカーが返す URI はキャッシュ置き場なので、OS に消されることがある。
 * オフラインのまま長く記録しても消えないよう、ドキュメント置き場にコピーする。
 */

const MEDIA_DIR = "atlas-moments";

function mediaDirectory(): Directory {
  const dir = new Directory(Paths.document, MEDIA_DIR);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function extensionOf(uri: string, fallback: string): string {
  const match = /\.([a-zA-Z0-9]{1,5})(?:\?|$)/.exec(uri);
  return match ? match[1].toLowerCase() : fallback;
}

/** 写真・動画を端末のアプリ用フォルダにコピーし、コピー先の URI を返す */
export async function persistMomentMedia(
  sourceUri: string,
  clientId: string,
  mediaType: "image" | "video",
): Promise<string> {
  const ext = extensionOf(sourceUri, mediaType === "video" ? "mov" : "jpg");
  const destination = new File(mediaDirectory(), `${clientId}.${ext}`);
  if (destination.exists) {
    destination.delete();
  }
  await new File(sourceUri).copy(destination);
  return destination.uri;
}

/** 送り終えた写真・動画を消す（無ければ何もしない） */
export function deleteMomentMedia(uri: string | null): void {
  if (!uri) {
    return;
  }
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.warn("[momentMedia] ファイルを消せませんでした", uri, error);
  }
}
