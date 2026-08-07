import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

const [inputArgument, outputArgument, metadataArgument] = process.argv.slice(2);
if (!inputArgument || !outputArgument || !metadataArgument) {
  throw new Error(
    'Usage: npm run prepare:character -- <input.png> <output.png> <metadata.json>',
  );
}

const width = 2988;
const height = 4608;
const alphaThreshold = 16;
const minimumVisiblePixelsPerColumn = 4;
const inputPath = resolve(inputArgument);
const outputPath = resolve(outputArgument);
const metadataPath = resolve(metadataArgument);

await mkdir(dirname(outputPath), { recursive: true });
await mkdir(dirname(metadataPath), { recursive: true });

const normalizedPng = await sharp(inputPath)
  .ensureAlpha()
  .resize({
    width,
    height,
    fit: 'contain',
    position: 'centre',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer();

const reconstructed = await sharp(normalizedPng)
  .raw()
  .toBuffer({ resolveWithObject: true });
const pixelCount = reconstructed.info.width * reconstructed.info.height;
const visited = new Uint8Array(pixelCount);
const queue = new Int32Array(pixelCount);
let queueHead = 0;
let queueTail = 0;

for (let pixel = 0; pixel < pixelCount; pixel += 1) {
  const alpha = reconstructed.data[pixel * reconstructed.info.channels + 3];
  if (alpha >= 192) {
    visited[pixel] = 1;
    queue[queueTail] = pixel;
    queueTail += 1;
  }
}

while (queueHead < queueTail) {
  const pixel = queue[queueHead];
  queueHead += 1;
  const x = pixel % reconstructed.info.width;
  const neighbours = [
    x > 0 ? pixel - 1 : -1,
    x + 1 < reconstructed.info.width ? pixel + 1 : -1,
    pixel >= reconstructed.info.width ? pixel - reconstructed.info.width : -1,
    pixel + reconstructed.info.width < pixelCount
      ? pixel + reconstructed.info.width
      : -1,
  ];

  for (const neighbour of neighbours) {
    if (neighbour < 0 || visited[neighbour]) continue;

    const neighbourOffset = neighbour * reconstructed.info.channels;
    const sourceOffset = pixel * reconstructed.info.channels;
    reconstructed.data[neighbourOffset] = reconstructed.data[sourceOffset];
    reconstructed.data[neighbourOffset + 1] = reconstructed.data[sourceOffset + 1];
    reconstructed.data[neighbourOffset + 2] = reconstructed.data[sourceOffset + 2];
    visited[neighbour] = 1;
    queue[queueTail] = neighbour;
    queueTail += 1;
  }
}

for (let pixel = 0; pixel < pixelCount; pixel += 1) {
  const offset = pixel * reconstructed.info.channels;
  const alpha = reconstructed.data[offset + 3];
  if (alpha >= alphaThreshold && !visited[pixel]) {
    throw new Error('Prepared character has visible edge pixels without interior color');
  }
  if (alpha === 0) {
    reconstructed.data[offset] = 0;
    reconstructed.data[offset + 1] = 0;
    reconstructed.data[offset + 2] = 0;
  }
}

const reconstructedPng = await sharp(reconstructed.data, {
  raw: {
    width: reconstructed.info.width,
    height: reconstructed.info.height,
    channels: reconstructed.info.channels,
  },
})
  .png()
  .toBuffer();

await sharp(reconstructedPng).toFile(outputPath);

const { data, info } = await sharp(reconstructedPng)
  .raw()
  .toBuffer({ resolveWithObject: true });

let visibleLeftX = info.width;
for (let x = 0; x < info.width; x += 1) {
  let visiblePixels = 0;
  for (let y = 0; y < info.height; y += 1) {
    const alpha = data[(y * info.width + x) * info.channels + 3];
    if (alpha >= alphaThreshold) visiblePixels += 1;
  }
  if (visiblePixels >= minimumVisiblePixelsPerColumn) {
    visibleLeftX = x;
    break;
  }
}

if (visibleLeftX === info.width) {
  throw new Error('Prepared character has no visible alpha content');
}

const cornerAlpha = [
  data[3],
  data[(info.width - 1) * info.channels + 3],
  data[((info.height - 1) * info.width) * info.channels + 3],
  data[(info.height * info.width - 1) * info.channels + 3],
];
if (cornerAlpha.some((alpha) => alpha >= alphaThreshold)) {
  throw new Error('Prepared character still has an opaque canvas background');
}

const metadata = {
  width: info.width,
  height: info.height,
  visibleLeftX,
  visibleLeftRatio: visibleLeftX / info.width,
};
await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(metadata));
