import { useEffect, useState } from 'react';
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
  const [isRotating, setIsRotating] = useState(false);

  useEffect(() => {
    let isMounted = true;

    getOrCreatePublicScheduleToken()
      .then((token) => {
        if (isMounted) {
          setLink(buildPublicScheduleUrl(token));
        }
      })
      .catch(() => {
        if (isMounted) {
          setStatus(GET_SHARE_ERROR);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  async function copyLink(linkToCopy: string) {
    try {
      await navigator.clipboard.writeText(linkToCopy);
      setStatus(COPY_SUCCESS);
    } catch {
      setStatus(COPY_MANUALLY);
    }
  }

  async function rotateLink() {
    if (!window.confirm(ROTATE_CONFIRMATION)) {
      return;
    }

    setIsRotating(true);
    setStatus('');

    try {
      const token = await rotatePublicScheduleToken();
      const nextLink = buildPublicScheduleUrl(token);
      flushSync(() => setLink(nextLink));
      await copyLink(nextLink);
    } catch {
      setStatus(ROTATE_SHARE_ERROR);
    } finally {
      setIsRotating(false);
    }
  }

  const isBusy = isLoading || isRotating;

  return createPortal(
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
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
            onClick={onClose}
            title="Закрыть"
          >
            <X size={18} />
          </button>
        </header>

        <label className="share-schedule-field">
          Ссылка на расписание
          <input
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
