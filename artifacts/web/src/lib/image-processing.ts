const MAX_IMAGE_DIMENSION = 1600;
const MAX_COMPRESSED_IMAGE_SIZE = 2 * 1024 * 1024;
const IMAGE_QUALITIES = [0.82, 0.72, 0.62, 0.52];

export async function compressImageForUpload(file: File): Promise<File> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('This image format is not supported by your browser. Choose a JPEG, PNG, or WebP photo.');
  }

  try {
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not process this image.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of IMAGE_QUALITIES) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new Error('Your browser could not compress this image.');
      if (blob.size <= MAX_COMPRESSED_IMAGE_SIZE) {
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
        return new File([blob], `${baseName}.jpg`, {
          type: 'image/jpeg',
          lastModified: file.lastModified,
        });
      }
    }
    throw new Error('This photo is still too large after compression. Choose a smaller image.');
  } finally {
    image.close();
  }
}
