import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import darkMetadata from './assets/ultimate-dark.meta.json';
import { CHARACTER_ARTWORK } from './characterArtwork';
import { CHARACTER_VISIBLE_LEFT_RATIO } from './workspaceScale';

type AlphaBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

async function readAlphaBounds(fileName: string): Promise<AlphaBounds> {
  const { data, info } = await sharp(resolve(process.cwd(), fileName))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const bounds: AlphaBounds = {
    left: info.width,
    top: info.height,
    right: -1,
    bottom: -1,
  };

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha < 16) continue;
      bounds.left = Math.min(bounds.left, x);
      bounds.top = Math.min(bounds.top, y);
      bounds.right = Math.max(bounds.right, x);
      bounds.bottom = Math.max(bounds.bottom, y);
    }
  }

  if (bounds.right < bounds.left || bounds.bottom < bounds.top) {
    throw new Error(`No visible alpha content in ${fileName}`);
  }

  return bounds;
}

async function readMeaningfulVisibleLeft(fileName: string): Promise<number> {
  const { data, info } = await sharp(resolve(process.cwd(), fileName))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let x = 0; x < info.width; x += 1) {
    let visiblePixels = 0;
    for (let y = 0; y < info.height; y += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha >= 16) visiblePixels += 1;
    }
    if (visiblePixels >= 4) return x;
  }

  throw new Error(`No meaningful visible alpha content in ${fileName}`);
}

describe('character artwork configuration', () => {
  it('keeps separate light and dark assets', () => {
    expect(CHARACTER_ARTWORK.light.src).toContain('ultimate.png');
    expect(CHARACTER_ARTWORK.dark.src).toContain('ultimate-dark.png');
    expect(CHARACTER_ARTWORK.light.src).not.toBe(CHARACTER_ARTWORK.dark.src);
    expect(CHARACTER_ARTWORK.light.scheduleOverlap).toBe(0);
    expect(CHARACTER_ARTWORK.dark.scheduleOverlap).toBe(0);
  });

  it('uses normalized dark asset metadata for collision positioning', () => {
    expect(darkMetadata.width).toBe(2988);
    expect(darkMetadata.height).toBe(4608);
    expect(darkMetadata.visibleLeftX).toBeGreaterThanOrEqual(0);
    expect(darkMetadata.visibleLeftRatio).toBeCloseTo(
      darkMetadata.visibleLeftX / darkMetadata.width,
      12,
    );
    expect(CHARACTER_ARTWORK.dark.visibleLeftRatio).toBe(
      CHARACTER_VISIBLE_LEFT_RATIO,
    );
    expect(
      Math.abs(darkMetadata.visibleLeftRatio - CHARACTER_VISIBLE_LEFT_RATIO),
    ).toBeLessThanOrEqual(1 / darkMetadata.width + Number.EPSILON);
  });

  it('uses the light canvas and contains no opaque background corners', async () => {
    const { data, info } = await sharp(
      resolve(process.cwd(), 'src/assets/ultimate-dark.png'),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    expect(info.width).toBe(2988);
    expect(info.height).toBe(4608);
    expect(info.channels).toBe(4);

    const cornerOffsets = [
      0,
      info.width - 1,
      (info.height - 1) * info.width,
      info.height * info.width - 1,
    ].map((pixel) => pixel * info.channels + 3);

    for (const offset of cornerOffsets) {
      expect(data[offset]).toBeLessThan(16);
    }
  });

  it('fits the replacement inside the light alpha bounds from top to bottom', async () => {
    const [lightBounds, darkBounds] = await Promise.all([
      readAlphaBounds('src/assets/ultimate.png'),
      readAlphaBounds('src/assets/ultimate-dark.png'),
    ]);

    expect(darkBounds.left).toBeGreaterThanOrEqual(lightBounds.left);
    expect(darkBounds.right).toBeLessThanOrEqual(lightBounds.right);
    expect(darkBounds.top).toBeGreaterThanOrEqual(lightBounds.top);
    expect(darkBounds.bottom).toBeLessThanOrEqual(lightBounds.bottom);
    expect(Math.abs(darkBounds.top - lightBounds.top)).toBeLessThanOrEqual(2);
    expect(darkBounds.bottom).toBe(lightBounds.bottom);
  });

  it('aligns the replacement meaningful visible-left with the light asset', async () => {
    const [lightVisibleLeft, darkVisibleLeft] = await Promise.all([
      readMeaningfulVisibleLeft('src/assets/ultimate.png'),
      readMeaningfulVisibleLeft('src/assets/ultimate-dark.png'),
    ]);

    expect(Math.abs(darkVisibleLeft - lightVisibleLeft)).toBeLessThanOrEqual(1);
  });

  it('has no systematic key-color or capped-olive edge contamination', async () => {
    const { data, info } = await sharp(
      resolve(process.cwd(), 'src/assets/ultimate-dark.png'),
    )
      .raw()
      .toBuffer({ resolveWithObject: true });
    let blueKeyPixels = 0;
    let cappedOlivePixels = 0;

    for (let index = 0; index < data.length; index += info.channels) {
      const red = data[index];
      const green = data[index + 1];
      const blue = data[index + 2];
      const alpha = data[index + 3];

      if (alpha >= 16 && alpha <= 128) {
        if (blue > red + 16 && blue > green + 16) {
          blueKeyPixels += 1;
        }

        if (
          green === Math.max(red, blue)
          && green > Math.min(red, blue) + 8
        ) {
          cappedOlivePixels += 1;
        }
      }
    }

    expect(blueKeyPixels).toBeLessThanOrEqual(50);
    expect(cappedOlivePixels).toBeLessThanOrEqual(200);
  });
});
