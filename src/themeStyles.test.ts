import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

describe('theme stylesheet contract', () => {
  it('defines semantic light defaults and dark overrides', () => {
    for (const token of [
      '--page-background',
      '--page-overlay',
      '--surface-panel',
      '--surface-control',
      '--surface-field',
      '--text-primary',
      '--text-secondary',
      '--border-default',
      '--focus-ring',
      '--calendar-art-filter',
      '--lesson-english-background',
      '--lesson-physics-background',
      '--modal-backdrop',
    ]) {
      expect(styles).toContain(`${token}:`);
    }

    expect(styles).toMatch(/:root\[data-theme=['"]dark['"]\]\s*\{/);
  });

  it('routes critical components through semantic variables', () => {
    expect(styles).toMatch(/:root\s*\{[^}]*color:\s*var\(--text-primary\)[^}]*background:\s*var\(--page-background\)/s);
    expect(styles).toMatch(/\.calendar::before\s*\{[^}]*filter:\s*var\(--calendar-art-filter\)/s);
    expect(styles).toMatch(/\.lesson-card\.subject-english[^}]*background:\s*var\(--lesson-english-background\)/s);
    expect(styles).toMatch(/\.lesson-card\.subject-physics[^}]*background:\s*var\(--lesson-physics-background\)/s);
    expect(styles).toMatch(/\.modal-backdrop\s*\{[^}]*background:\s*var\(--modal-backdrop\)/s);
  });
});
