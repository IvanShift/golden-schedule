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

let normalizedPng = await sharp(inputPath)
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

const normalizedRaw = await sharp(normalizedPng)
  .raw()
  .toBuffer({ resolveWithObject: true });

for (let index = 0; index < normalizedRaw.data.length; index += normalizedRaw.info.channels) {
  const red = normalizedRaw.data[index];
  const green = normalizedRaw.data[index + 1];
  const blue = normalizedRaw.data[index + 2];
  const alpha = normalizedRaw.data[index + 3];

  if (
    alpha >= alphaThreshold
    && alpha < 224
    && green > red + 8
    && green > blue + 8
  ) {
    normalizedRaw.data[index + 1] = Math.max(red, blue);
  }
}

normalizedPng = await sharp(normalizedRaw.data, {
  raw: {
    width: normalizedRaw.info.width,
    height: normalizedRaw.info.height,
    channels: normalizedRaw.info.channels,
  },
})
  .png()
  .toBuffer();

await sharp(normalizedPng).toFile(outputPath);

const { data, info } = await sharp(normalizedPng)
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
