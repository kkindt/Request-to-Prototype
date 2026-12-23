import { MAX_PHOTO_BASE64 } from '../shared/photo.ts';

const MAX_SIDE = 1280;

export const photoSrc = (jpeg: string) => `data:image/jpeg;base64,${jpeg}`;

/**
 * Shrinks a picked image to a small JPEG, as base64. Redrawing it also drops
 * the file's metadata, including where a phone photo was taken.
 * Throws if the browser can't read the file as an image.
 */
export async function preparePhoto(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  try {
    for (const [side, quality] of [[MAX_SIDE, 0.8], [MAX_SIDE, 0.6], [960, 0.6], [640, 0.5]]) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) break;
      context.fillStyle = '#fff'; // JPEG has no transparency
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      if (jpeg.startsWith('/9j/') && jpeg.length <= MAX_PHOTO_BASE64) return jpeg;
    }
  } finally {
    image.close();
  }
  throw new Error('The image could not be made small enough.');
}
