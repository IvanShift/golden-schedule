import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import darkMetadata from './assets/ultimate-dark.meta.json';
import { CHARACTER_ARTWORK } from './characterArtwork';

describe('character artwork configuration', () => {
  it('keeps separate light and dark assets', () => {
    expect(CHARACTER_ARTWORK.light.src).toContain('ultimate.png');
    expect(CHARACTER_ARTWORK.dark.src).toContain('ultimate-dark.png');
    expect(CHARACTER_ARTWORK.light.src).not.toBe(CHARACTER_ARTWORK.dark.src);
  });

  it('uses normalized dark asset metadata for collision positioning', () => {
    expect(darkMetadata.width).toBe(2988);
    expect(darkMetadata.height).toBe(4608);
    expect(darkMetadata.visibleLeftX).toBeGreaterThanOrEqual(0);
    expect(darkMetadata.visibleLeftRatio).toBeCloseTo(
      darkMetadata.visibleLeftX / darkMetadata.width,
      12,
    );
    expect(CHARACTER_ARTWORK.dark.visibleLeftRatio).toBe(darkMetadata.visibleLeftRatio);
  });

  it('has no strongly green low-alpha chroma-key edge contamination', async () => {
    const { data, info } = await sharp(
      resolve(process.cwd(), 'src/assets/ultimate-dark.png'),
    )
      .raw()
      .toBuffer({ resolveWithObject: true });
    let contaminatedPixels = 0;

    for (let index = 0; index < data.length; index += info.channels) {
      const red = data[index];
      const green = data[index + 1];
      const blue = data[index + 2];
      const alpha = data[index + 3];

      if (
        alpha >= 16
        && alpha <= 128
        && green > red + 12
        && green > blue + 12
      ) {
        contaminatedPixels += 1;
      }
    }

    expect(contaminatedPixels).toBe(0);
  });
});
