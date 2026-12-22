import type { CSSProperties } from 'react';
import { getStatus } from '../domain/booking-rules';
import { getDayTimeline, suggestRange } from '../domain/slots';
import { parseTime } from '../domain/time';
import type { Booking, BookingStatus, TimeRange } from '../domain/types';
import { formatRange } from './format';
import styles from './timeline.module.css';

const STATUS_LABELS: Record<BookingStatus, string> = {
  upcoming: 'Предстоит',
  ongoing: 'Идёт',
  finished: 'Завершена',
};

interface Props {
  date: string;
  now: Date;
  bookings: Booking[];
  deletingId?: string;
  deleteError?: { id: string; message: string };
  onPick: (range: TimeRange) => void;
  onEdit: (booking: Booking) => void;
  onDelete: (booking: Booking) => void;
}

// Высота блока пропорциональна длительности (min-height, чтобы текст всегда помещался).
const duration = ({ start, end }: TimeRange) =>
  ({ '--minutes': (parseTime(end) ?? 0) - (parseTime(start) ?? 0) }) as CSSProperties;

export function Timeline({ date, now, bookings, ...actions }: Props) {
  return (
    <ol className={styles.list}>
      {getDayTimeline(date, bookings).map((item) => {
        if (item.kind === 'booking') {
          return (
            <BookingItem key={item.booking.id} booking={item.booking} now={now} {...actions} />
          );
        }
        const suggestion = suggestRange(item, date, now);
        return (
          <li key={`free-${item.start}`} style={duration(item)}>
            {suggestion ? (
              <button type="button" className={styles.free} onClick={() => actions.onPick(suggestion)}>
                <span>Свободно {formatRange(item)}</span>
                <span className={styles.hint}>Забронировать с {suggestion.start}</span>
              </button>
            ) : (
              <p className={styles.closed}>Свободно {formatRange(item)}, забронировать нельзя</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

type ItemProps = Pick<Props, 'now' | 'deletingId' | 'deleteError' | 'onEdit' | 'onDelete'> & {
  booking: Booking;
};

function BookingItem({ booking, now, deletingId, deleteError, onEdit, onDelete }: ItemProps) {
  const status = getStatus(booking, now);
  const range = formatRange(booking);
  const deleting = deletingId === booking.id;

  return (
    <li className={styles.booking} data-status={status} style={duration(booking)}>
      <p className={styles.time}>
        {range} <span className={styles.status}>{STATUS_LABELS[status]}</span>
      </p>
      <p>{booking.title ?? 'Без названия'}</p>
      {status !== 'finished' && (
        <div className={styles.actions}>
          <button
            type="button"
            aria-label={`${status === 'ongoing' ? 'Изменить конец' : 'Изменить'} брони ${range}`}
            onClick={() => onEdit(booking)}
          >
            {status === 'ongoing' ? 'Изменить конец' : 'Изменить'}
          </button>
          <button
            type="button"
            data-variant="danger"
            aria-label={`Удалить бронь ${range}`}
            disabled={deleting}
            onClick={() => onDelete(booking)}
          >
            {deleting ? 'Удаляем…' : 'Удалить'}
          </button>
        </div>
      )}
      {deleteError?.id === booking.id && <p role="alert">{deleteError.message}</p>}
    </li>
  );
}
