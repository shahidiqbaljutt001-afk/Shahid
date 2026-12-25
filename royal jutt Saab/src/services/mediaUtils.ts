export function mediaContentType(file: File | Blob): string {
  if (file.type && file.type.trim()) return file.type.trim().toLowerCase();
  const name = 'name' in file && typeof file.name === 'string' ? file.name.toLowerCase() : '';
  if (name.endsWith('.mp4') || name.endsWith('.m4v')) return 'video/mp4';
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.mov')) return 'video/quicktime';
  if (name.endsWith('.gif')) return 'image/gif';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.mp3')) return 'audio/mpeg';
  if (name.endsWith('.m4a')) return 'audio/mp4';
  if (name.endsWith('.wav')) return 'audio/wav';
  if (name.endsWith('.ogg')) return 'audio/ogg';
  return 'image/jpeg';
}

export function validateChatMediaFile(
  file: Blob & { name?: string },
  kind?: 'image' | 'video' | 'voice'
): { ok: true; kind: 'image' | 'video' | 'voice'; mime: string } | { ok: false; error: string } {
  const mime = mediaContentType(file);
  const inferredKind: 'image' | 'video' | 'voice' =
    kind ||
    (mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'voice' : 'image');
  const maxBytes = inferredKind === 'image' ? 10 * 1024 * 1024 : 20 * 1024 * 1024;
  if (!file || file.size <= 0) return { ok: false, error: 'Selected file is empty.' };
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File must be smaller than ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }
  return { ok: true, kind: inferredKind, mime };
}

export async function compressImageFile(
  file: File | Blob,
  maxDimension = 1280,
  quality = 0.82
): Promise<string> {
  if (typeof document === 'undefined') return readBlobAsDataUrl(file);
  const type = mediaContentType(file);
  if (type === 'image/gif') return readBlobAsDataUrl(file);

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = maxDimension / Math.max(width, height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        void readBlobAsDataUrl(file).then(resolve, reject);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      void readBlobAsDataUrl(file).then(resolve, reject);
    };
    img.src = url;
  });
}

export async function readBlobAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read media file.'));
    reader.readAsDataURL(file);
  });
}
