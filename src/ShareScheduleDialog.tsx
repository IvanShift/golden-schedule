import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Copy, RefreshCw, X } from 'lucide-react';
import {
  buildPublicScheduleUrl,
  getOrCreatePublicScheduleToken,
  rotatePublicScheduleToken,
} from './scheduleShareStorage';

const GET_SHARE_ERROR = 'Не удалось получить ссылку';
const ROTATE_SHARE_ERROR = 'Не удалось обновить ссылку';
const COPY_SUCCESS = 'Ссылка скопирована';
const COPY_MANUALLY = 'Скопируйте ссылку вручную';
const ROTATE_CONFIRMATION = 'Старая ссылка сразу перестанет работать. Обновить ссылку?';

export type ShareScheduleDialogProps = {
  onClose: () => void;
};

export function ShareScheduleDialog({ onClose }: ShareScheduleDialogProps) {
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isCopying, setIsCopying] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const isMountedRef = useRef(false);
  const isBusyRef = useRef(true);
  const isCloseBlockedRef = useRef(false);
  const operationGeneration = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isBusy = isLoading || isCopying || isRotating;
  const isCloseBlocked = isCopying || isRotating;
  isBusyRef.current = isBusy;
  isCloseBlockedRef.current = isCloseBlocked;

  function isCurrentOperation(generation: number) {
    return isMountedRef.current && generation === operationGeneration.current;
  }

  function requestClose() {
    if (!isCloseBlockedRef.current) {
      onCloseRef.current();
    }
  }

  useEffect(() => {
    isMountedRef.current = true;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    linkInputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) {
        return;
      }

      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.tabIndex >= 0);

      if (!focusableElements.length) {
        event.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey && (activeElement === firstElement || !dialogRef.current.contains(activeElement))) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (activeElement === lastElement || !dialogRef.current.contains(activeElement))) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      isMountedRef.current = false;
      operationGeneration.current += 1;
      document.removeEventListener('keydown', handleKeyDown, true);
      const opener = openerRef.current;
      if (opener?.isConnected) {
        opener.focus();
      }
    };
  }, []);

  useEffect(() => {
    const generation = operationGeneration.current + 1;
    operationGeneration.current = generation;

    getOrCreatePublicScheduleToken()
      .then((token) => {
        if (isCurrentOperation(generation)) {
          setLink(buildPublicScheduleUrl(token));
        }
      })
      .catch(() => {
        if (isCurrentOperation(generation)) {
          setStatus(GET_SHARE_ERROR);
        }
      })
      .finally(() => {
        if (isCurrentOperation(generation)) {
          isBusyRef.current = false;
          setIsLoading(false);
        }
      });
  }, []);

  async function copyLink(linkToCopy: string) {
    if (isBusyRef.current || !linkToCopy) {
      return;
    }

    const generation = operationGeneration.current + 1;
    operationGeneration.current = generation;
    isBusyRef.current = true;
    isCloseBlockedRef.current = true;
    setIsCopying(true);
    setStatus('');

    try {
      await navigator.clipboard.writeText(linkToCopy);
      if (isCurrentOperation(generation)) {
        setStatus(COPY_SUCCESS);
      }
    } catch {
      if (isCurrentOperation(generation)) {
        setStatus(COPY_MANUALLY);
      }
    } finally {
      if (isCurrentOperation(generation)) {
        isBusyRef.current = false;
        isCloseBlockedRef.current = false;
        setIsCopying(false);
      }
    }
  }

  async function rotateLink() {
    if (isBusyRef.current || !link) {
      return;
    }

    if (!window.confirm(ROTATE_CONFIRMATION)) {
      return;
    }

    const generation = operationGeneration.current + 1;
    operationGeneration.current = generation;
    isBusyRef.current = true;
    isCloseBlockedRef.current = true;
    setIsRotating(true);
    setStatus('');

    let token: string;
    try {
      token = await rotatePublicScheduleToken();
    } catch {
      if (isCurrentOperation(generation)) {
        setStatus(ROTATE_SHARE_ERROR);
        isBusyRef.current = false;
        isCloseBlockedRef.current = false;
        setIsRotating(false);
      }
      return;
    }

    if (!isCurrentOperation(generation)) {
      return;
    }

    const nextLink = buildPublicScheduleUrl(token);
    flushSync(() => setLink(nextLink));

    try {
      await navigator.clipboard.writeText(nextLink);
      if (isCurrentOperation(generation)) {
        setStatus(COPY_SUCCESS);
      }
    } catch {
      if (isCurrentOperation(generation)) {
        setStatus(COPY_MANUALLY);
      }
    } finally {
      if (isCurrentOperation(generation)) {
        isBusyRef.current = false;
        isCloseBlockedRef.current = false;
        setIsRotating(false);
      }
    }
  }

  return createPortal(
    <div className="modal-backdrop" role="presentation" onMouseDown={requestClose}>
      <section
        ref={dialogRef}
        className="lesson-modal share-schedule-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Поделиться расписанием"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p>Публичный доступ</p>
            <h2>Поделиться расписанием</h2>
          </div>
          <button
            type="button"
            className="icon-button share-schedule-close"
            onClick={requestClose}
            disabled={isCloseBlocked}
            title="Закрыть"
          >
            <X size={18} />
          </button>
        </header>

        <label className="share-schedule-field">
          Ссылка на расписание
          <input
            ref={linkInputRef}
            className="share-schedule-link"
            value={link}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
            aria-busy={isBusy}
          />
        </label>

        <div className="share-schedule-actions">
          <button
            type="button"
            className="primary-button"
            disabled={isBusy || !link}
            onClick={() => void copyLink(link)}
          >
            <Copy size={17} />
            Копировать ссылку
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={isBusy || !link}
            onClick={() => void rotateLink()}
          >
            <RefreshCw size={17} />
            Обновить ссылку
          </button>
        </div>

        {status && <p className="share-schedule-status" role="status">{status}</p>}
      </section>
    </div>,
    document.body,
  );
}
