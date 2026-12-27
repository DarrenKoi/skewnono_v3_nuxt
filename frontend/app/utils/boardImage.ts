// A pasted picture as the board sends it: redrawn as WebP, small enough that one request
// stays under 1 MB. The ingress in front of the cloud may refuse more (its limit is not
// known; 1 MB is the usual default). Redrawing also leaves out what a phone writes into a
// photo, its location included.
const MAX_SIDE = 2560
const MAX_BASE64 = 900_000

/** Rejects when the browser cannot read the file as a picture. */
export const toBoardImage = async (file: Blob): Promise<string> => {
  const picture = await createImageBitmap(file)
  try {
    return shrink(picture)
  } finally {
    // A phone photo is hundreds of MB once decoded; do not wait for the garbage collector.
    picture.close()
  }
}

const shrink = (picture: ImageBitmap): string => {
  const canvas = document.createElement('canvas')
  const longest = Math.max(picture.width, picture.height)
  for (let side = Math.min(MAX_SIDE, longest); ; side *= 0.8) {
    canvas.width = Math.max(1, Math.round(picture.width * side / longest))
    canvas.height = Math.max(1, Math.round(picture.height * side / longest))
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const base64 = canvas.toDataURL('image/webp', 0.9).split(',')[1]!
    if (base64.length <= MAX_BASE64) return base64
  }
}
