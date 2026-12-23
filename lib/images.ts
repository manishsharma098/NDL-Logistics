export async function blobToJpeg(input: Blob, maxSize = 1600) {
  const bitmap = await createImageBitmap(input).catch(() => null);
  if (!bitmap) {
    if (input.type === "image/jpeg" || input.type === "image/png" || input.type === "image/webp") return input;
    throw new Error("This photo format cannot be used. Take a new photo or choose a JPG image.");
  }

  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("This browser could not read the photo. Try Chrome.");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!jpeg) throw new Error("The photo could not be prepared. Try again.");
  return jpeg;
}
