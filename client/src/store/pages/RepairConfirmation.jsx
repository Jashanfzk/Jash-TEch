import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { request } from '../../api';
import { formatSlot } from '../../format';
import RepairDetails from '../components/RepairDetails';

export default function RepairConfirmation() {
  const { bookingNumber } = useParams();
  const { state } = useLocation();
  const email = state?.email;
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!email) return;
    request(`/store/repairs/${bookingNumber}?email=${encodeURIComponent(email)}`).then(setBooking).catch((err) => setError(err.message));
  }, [bookingNumber, email]);

  // Opened without the email (e.g. a pasted link): look it up on the tracking page instead
  if (!email) return <Navigate to={`/track?number=${bookingNumber}`} replace />;
  if (error) return <div className="store-container section"><div className="error">{error}</div></div>;
  if (!booking) return <p className="store-container section store-muted">Loading your booking…</p>;

  return (
    <div className="store-container section confirmation">
      <div className="confirmation-head">
        <div className="check-circle" aria-hidden="true">✓</div>
        <div>
          <h1>{state?.justBooked ? `You're booked, ${booking.customer.name.split(' ')[0]}!` : 'Your repair booking'}</h1>
          <p><strong>{booking.service.title}</strong> on <strong>{formatSlot(booking.slot)}</strong></p>
          <p>Booking number <strong>{booking.bookingNumber}</strong> · use it to check your repair's progress.</p>
        </div>
      </div>
      <RepairDetails booking={booking} />
      <div className="confirmation-actions">
        <Link to={`/track?number=${booking.bookingNumber}`} className="primary big">Track my repair</Link>
        <Link to="/shop" className="secondary big">Browse accessories</Link>
      </div>
    </div>
  );
}
