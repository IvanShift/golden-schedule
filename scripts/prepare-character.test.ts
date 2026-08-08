import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];

async function visibleBounds(path: string) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha < 16) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  return { left, top, right, bottom };
}

async function meaningfulVisibleLeft(path: string) {
  const { data, info } = await sharp(path)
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

  return info.width;
}

describe('prepare-character reference geometry', () => {
  afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('contains and bottom-right aligns input inside reference alpha bounds', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'prepare-character-'));
    temporaryDirectories.push(directory);
    const input = join(directory, 'input.png');
    const reference = join(directory, 'reference.png');
    const output = join(directory, 'output.png');
    const metadata = join(directory, 'metadata.json');

    await sharp({
      create: { width: 120, height: 180, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: await sharp({ create: { width: 60, height: 90, channels: 4, background: { r: 80, g: 40, b: 20, alpha: 1 } } }).png().toBuffer(), left: 20, top: 30 }])
      .png()
      .toFile(input);

    await sharp({
      create: { width: 2988, height: 4608, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: await sharp({ create: { width: 2589, height: 4551, channels: 4, background: { r: 60, g: 30, b: 20, alpha: 1 } } }).png().toBuffer(), left: 324, top: 57 }])
      .png()
      .toFile(reference);

    execFileSync(process.execPath, [
      resolve('scripts/prepare-character.mjs'),
      input,
      output,
      metadata,
      '--reference',
      reference,
    ]);

    const bounds = await visibleBounds(output);
    const savedMetadata = JSON.parse(readFileSync(metadata, 'utf8'));

    expect(bounds.left).toBe(324);
    expect(bounds.right).toBe(2912);
    expect(bounds.bottom).toBe(4607);
    expect(bounds.top).toBeGreaterThanOrEqual(57);
    expect(savedMetadata.width).toBe(2988);
    expect(savedMetadata.height).toBe(4608);
    expect(savedMetadata.visibleLeftX).toBe(324);
  });

  it('aligns a sparse meaningful edge without escaping reference bounds', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'prepare-character-'));
    temporaryDirectories.push(directory);
    const input = join(directory, 'input.png');
    const reference = join(directory, 'reference.png');
    const output = join(directory, 'output.png');
    const metadata = join(directory, 'metadata.json');

    const sparseEdge = await sharp({
      create: {
        width: 60,
        height: 90,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: await sharp({
            create: {
              width: 58,
              height: 90,
              channels: 4,
              background: { r: 80, g: 40, b: 20, alpha: 1 },
            },
          })
            .png()
            .toBuffer(),
          left: 2,
          top: 0,
        },
        {
          input: await sharp({
            create: {
              width: 2,
              height: 90,
              channels: 4,
              background: { r: 0, g: 0, b: 0, alpha: 0 },
            },
          })
            .composite([
              {
                input: Buffer.from([80, 40, 20, 255]),
                raw: { width: 1, height: 1, channels: 4 },
                left: 0,
                top: 0,
              },
              {
                input: Buffer.from([80, 40, 20, 255]),
                raw: { width: 1, height: 1, channels: 4 },
                left: 1,
                top: 1,
              },
            ])
            .png()
            .toBuffer(),
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toBuffer();

    await sharp({
      create: {
        width: 120,
        height: 180,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: sparseEdge, left: 20, top: 30 }])
      .png()
      .toFile(input);

    await sharp({
      create: {
        width: 2988,
        height: 4608,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: await sharp({
            create: {
              width: 60,
              height: 90,
              channels: 4,
              background: { r: 60, g: 30, b: 20, alpha: 1 },
            },
          })
            .png()
            .toBuffer(),
          left: 324,
          top: 57,
        },
      ])
      .png()
      .toFile(reference);

    execFileSync(process.execPath, [
      resolve('scripts/prepare-character.mjs'),
      input,
      output,
      metadata,
      '--reference',
      reference,
    ]);

    const bounds = await visibleBounds(output);
    const savedMetadata = JSON.parse(readFileSync(metadata, 'utf8'));
    expect(bounds.left).toBeGreaterThanOrEqual(324);
    expect(bounds.top).toBeGreaterThanOrEqual(57);
    expect(bounds.right).toBeLessThanOrEqual(383);
    expect(bounds.bottom).toBeLessThanOrEqual(146);
    expect(await meaningfulVisibleLeft(output)).toBe(324);
    expect(savedMetadata.visibleLeftX).toBe(324);
  });
});
