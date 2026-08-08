import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import darkMetadata from './assets/ultimate-dark.meta.json';
import { CHARACTER_ARTWORK } from './characterArtwork';
import { CHARACTER_VISIBLE_LEFT_RATIO } from './workspaceScale';

describe('character artwork configuration', () => {
  it('keeps separate light and dark assets', () => {
    expect(CHARACTER_ARTWORK.light.src).toContain('ultimate.png');
    expect(CHARACTER_ARTWORK.dark.src).toContain('ultimate-dark.png');
    expect(CHARACTER_ARTWORK.light.src).not.toBe(CHARACTER_ARTWORK.dark.src);
    expect(CHARACTER_ARTWORK.light.scheduleOverlap).toBe(0);
    expect(CHARACTER_ARTWORK.dark.scheduleOverlap).toBe(60);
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
