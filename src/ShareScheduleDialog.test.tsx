// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storageMocks = vi.hoisted(() => ({
  getOrCreatePublicScheduleToken: vi.fn(),
  rotatePublicScheduleToken: vi.fn(),
  buildPublicScheduleUrl: vi.fn((token: string) => `https://schedule.example/app/#/schedule/${token}`),
}));

vi.mock('./scheduleShareStorage', () => storageMocks);

import { ShareScheduleDialog } from './ShareScheduleDialog';

const activeToken = '123e4567-e89b-42d3-a456-426614174000';
const rotatedToken = '8badf00d-1234-4abc-8def-123456789abc';
const activeLink = `https://schedule.example/app/#/schedule/${activeToken}`;
const rotatedLink = `https://schedule.example/app/#/schedule/${rotatedToken}`;

describe('share schedule dialog', () => {
  let container: HTMLDivElement;
  let root: Root;
  let onClose: ReturnType<typeof vi.fn>;
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    storageMocks.getOrCreatePublicScheduleToken.mockReset().mockResolvedValue(activeToken);
    storageMocks.rotatePublicScheduleToken.mockReset().mockResolvedValue(rotatedToken);
    storageMocks.buildPublicScheduleUrl.mockClear();
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    onClose = vi.fn();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  async function renderDialog() {
    await act(async () => {
      root.render(<ShareScheduleDialog onClose={onClose} />);
    });
  }

  function findButton(label: string) {
    return Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === label,
    );
  }

  function getLinkInput() {
    return document.body.querySelector<HTMLInputElement>('.share-schedule-link');
  }

  it('loads and displays the active public link when opened', async () => {
    await renderDialog();

    expect(storageMocks.getOrCreatePublicScheduleToken).toHaveBeenCalledOnce();
    expect(getLinkInput()?.value).toBe(activeLink);
    expect(getLinkInput()?.readOnly).toBe(true);
  });

  it('copies the displayed link and reports success', async () => {
    await renderDialog();

    await act(async () => {
      findButton('Копировать ссылку')?.click();
    });

    expect(writeText).toHaveBeenCalledWith(activeLink);
    expect(document.body.textContent).toContain('Ссылка скопирована');
  });

  it('keeps the link selectable and asks for manual copying after clipboard rejection', async () => {
    writeText.mockRejectedValueOnce(new Error('clipboard denied'));
    await renderDialog();

    await act(async () => {
      findButton('Копировать ссылку')?.click();
    });

    expect(getLinkInput()?.value).toBe(activeLink);
    expect(getLinkInput()?.readOnly).toBe(true);
    expect(document.body.textContent).toContain('Скопируйте ссылку вручную');
  });

  it('does not rotate when confirmation is declined', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await renderDialog();

    await act(async () => {
      findButton('Обновить ссылку')?.click();
    });

    expect(storageMocks.rotatePublicScheduleToken).not.toHaveBeenCalled();
    expect(getLinkInput()?.value).toBe(activeLink);
  });

  it('rotates once, displays the replacement link, and copies that new link', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    writeText.mockImplementation(async (copiedLink: string) => {
      expect(getLinkInput()?.value).toBe(rotatedLink);
      expect(copiedLink).toBe(rotatedLink);
    });
    await renderDialog();

    await act(async () => {
      findButton('Обновить ссылку')?.click();
    });

    expect(window.confirm).toHaveBeenCalledWith(
      'Старая ссылка сразу перестанет работать. Обновить ссылку?',
    );
    expect(storageMocks.rotatePublicScheduleToken).toHaveBeenCalledOnce();
    expect(getLinkInput()?.value).toBe(rotatedLink);
    expect(writeText).toHaveBeenCalledWith(rotatedLink);
  });

  it('shows only the safe get/create failure message', async () => {
    storageMocks.getOrCreatePublicScheduleToken.mockRejectedValue(
      new Error('Не удалось получить ссылку'),
    );
    await renderDialog();

    expect(document.body.textContent).toContain('Не удалось получить ссылку');
    expect(document.body.textContent).not.toContain('private database detail');
  });

  it('shows only the safe rotation failure message', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    storageMocks.rotatePublicScheduleToken.mockRejectedValue(
      new Error('Не удалось обновить ссылку'),
    );
    await renderDialog();

    await act(async () => {
      findButton('Обновить ссылку')?.click();
    });

    expect(document.body.textContent).toContain('Не удалось обновить ссылку');
    expect(document.body.textContent).not.toContain('private database detail');
  });

  it('calls onClose from the close button', async () => {
    await renderDialog();

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.share-schedule-close')?.click();
    });

    expect(onClose).toHaveBeenCalledOnce();
  });
});
