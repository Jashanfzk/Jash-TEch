import { formatDateTime, formatSlot, money } from '../../format';
import { STORE } from '../storeInfo';

const STEPS = [
  ['booked', 'Booked'],
  ['checked_in', 'Checked in'],
  ['in_repair', 'Repairing'],
  ['ready', 'Ready to collect'],
  ['collected', 'Collected'],
];

const DEVICE = { phone: 'Phone', tablet: 'Tablet', laptop: 'Laptop', other: 'Device' };

// The customer's view of one repair booking: progress, appointment, device, what to bring
export default function RepairDetails({ booking }: { booking: any }) {
  const reached = new Map(booking.statusHistory.map((h) => [h.status, h.at]));

  return (
    <div className="order-details">
      {booking.status === 'cancelled' ? (
        <div className="error">This appointment was cancelled. Book a new time whenever you're ready.</div>
      ) : (
        <ol className="progress steps-5">
          {STEPS.map(([status, label]) => (
            <li key={status} className={reached.has(status) ? 'done' : ''}>
              <b>{label}</b>
              {reached.has(status) && <small>{formatDateTime(reached.get(status))}</small>}
            </li>
          ))}
        </ol>
      )}

      <div className="order-grid">
        <section>
          <h3>Appointment</h3>
          <p className="appointment-when">{formatSlot(booking.slot)}</p>
          <p>{STORE.address}<br /><span className="store-muted">Takes about {booking.service.duration} minutes. Please arrive 5 minutes early.</span></p>
          <h3>Repair</h3>
          <p><strong>{booking.service.title}</strong> · from {money(booking.service.price)}<br /><span className="store-muted">Paid in store after the repair. We confirm the final price before starting.</span></p>
        </section>
        <section>
          <h3>Your device</h3>
          <p>{DEVICE[booking.device.kind]}: {booking.device.model}<br /><span className="store-muted">“{booking.issue}”</span></p>
          <h3>What to bring</h3>
          <ul className="bring-list">
            <li>Your device and its charger</li>
            <li>Your passcode, or remove it before you come</li>
            <li>Your booking number: <strong>{booking.bookingNumber}</strong></li>
          </ul>
          <h3>Contact</h3>
          <p>{booking.customer.name}<br />{booking.customer.email}<br />{booking.customer.phone}</p>
        </section>
      </div>
    </div>
  );
}
