import { ReactNode, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { fieldErrors, request } from '../../api';
import { formatDay, formatSlot, formatTime, money } from '../../format';
import { saveRecent } from '../recent';
import { STORE } from '../storeInfo';

const DEVICES = [['phone', 'Phone'], ['tablet', 'Tablet'], ['laptop', 'Laptop'], ['other', 'Other']];
const newBookingId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// Book a repair: service -> day & time -> device -> contact details
export default function BookRepair() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const serviceId = params.get('service') ?? '';

  const [services, setServices] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [calendarError, setCalendarError] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [device, setDevice] = useState({ kind: 'phone', model: '' });
  const [issue, setIssue] = useState('');
  const [contact, setContact] = useState({ name: '', email: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingId] = useState(newBookingId);

  useEffect(() => {
    request('/store/services').then(setServices).catch(() => setServices([]));
  }, []);

  // Load the calendar whenever the service changes
  useEffect(() => {
    if (!serviceId) return;
    setCalendar(null);
    setCalendarError('');
    setTime('');
    request(`/store/repairs/slots?serviceId=${serviceId}`)
      .then((data) => {
        setCalendar(data);
        const firstOpen = data.days.find((d) => d.slots.some((s) => s.available));
        setDate((current) => (data.days.some((d) => d.date === current && d.slots.some((s) => s.available)) ? current : firstOpen?.date ?? ''));
      })
      .catch((err) => setCalendarError(err.message));
  }, [serviceId]);

  const chooseService = (id) => setParams({ service: id }, { replace: true });
  const day = calendar?.days.find((d) => d.date === date);
  const service = calendar?.service;

  const submit = async (event) => {
    event.preventDefault();
    setErrors({});
    setFormError('');
    if (!date || !time) {
      setFormError('Please choose a day and time for your appointment.');
      return;
    }
    setSubmitting(true);
    try {
      const booking = await request('/store/repairs', {
        method: 'POST',
        body: { serviceId, date, time, device, issue, customer: contact, idempotencyKey: bookingId },
      });
      saveRecent({ kind: 'repair', number: booking.bookingNumber, email: booking.customer.email, label: `${booking.service.title} · ${formatDay(booking.slot.date)}` });
      navigate(`/repairs/${booking.bookingNumber}`, { replace: true, state: { email: booking.customer.email, justBooked: true } });
    } catch (err) {
      setSubmitting(false);
      const details = fieldErrors(err);
      setErrors(Object.fromEntries(Object.entries(details).map(([key, message]) => [key.split('.').pop(), message])));
      setFormError(err.message === 'Validation failed' ? 'Please check the highlighted fields.' : err.message);
      // Someone else took the time: refresh the calendar so it shows as full
      if (err.status === 409) {
        setTime('');
        request(`/store/repairs/slots?serviceId=${serviceId}`).then(setCalendar).catch(() => {});
      }
    }
  };

  const set = (setter, key) => (e) => setter((current) => ({ ...current, [key]: e.target.value }));

  return (
    <div className="store-container section has-book-bar">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/services">Repairs</Link> / <span>Book a repair</span></nav>
      <div className="page-intro">
        <h1>Book a repair</h1>
        <p className="store-muted">Pick a time that suits you. We diagnose for free and confirm the price before any work. You pay in store.</p>
      </div>

      <form className="checkout-layout" onSubmit={submit} noValidate>
        <div className="checkout-steps">
          <fieldset className="checkout-step">
            <legend><span>1</span> Choose a repair</legend>
            {!services && <p className="store-muted">Loading services…</p>}
            <div className="service-options">
              {services?.map((s) => (
                <label key={s._id} className={serviceId === s._id ? 'selected' : ''}>
                  <input type="radio" name="service" value={s._id} checked={serviceId === s._id} onChange={() => chooseService(s._id)} />
                  <span><strong>{s.title}</strong><small>{s.duration ? `about ${s.duration} min` : 'Time varies'}</small></span>
                  <b>{money(s.price)}</b>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="checkout-step" disabled={!serviceId}>
            <legend><span>2</span> Pick a day and time</legend>
            {!serviceId && <p className="store-muted">Choose a repair first.</p>}
            {calendarError && <div className="error">{calendarError}</div>}
            {serviceId && !calendar && !calendarError && <p className="store-muted">Loading available times…</p>}
            {calendar && (
              <>
                <div className="day-strip" role="radiogroup" aria-label="Day">
                  {calendar.days.map((d) => {
                    const free = d.slots.filter((s) => s.available).length;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        role="radio"
                        aria-checked={date === d.date}
                        className={`day-chip${date === d.date ? ' selected' : ''}`}
                        disabled={!free}
                        onClick={() => { setDate(d.date); setTime(''); }}
                      >
                        <small>{formatDay(d.date, { weekday: 'short' })}</small>
                        <b>{formatDay(d.date, { day: 'numeric' })}</b>
                        <small>{!d.open ? 'Closed' : free ? `${free} free` : 'Full'}</small>
                      </button>
                    );
                  })}
                </div>
                <p className="swipe-hint" aria-hidden="true">Swipe for more days →</p>
                {day && (
                  <>
                    <p className="store-muted small">{formatDay(day.date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                    <div className="time-grid" role="radiogroup" aria-label="Time">
                      {day.slots.map((s) => (
                        <button
                          key={s.time}
                          type="button"
                          role="radio"
                          aria-checked={time === s.time}
                          className={`time-chip${time === s.time ? ' selected' : ''}`}
                          disabled={!s.available}
                          onClick={() => setTime(s.time)}
                        >
                          {formatTime(s.time)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {!calendar.days.some((d) => d.slots.some((s) => s.available)) && (
                  <p className="store-muted">We're fully booked for the next two weeks. Please call {STORE.phone}.</p>
                )}
              </>
            )}
          </fieldset>

          <fieldset className="checkout-step">
            <legend><span>3</span> Your device</legend>
            <div className="segmented" role="radiogroup" aria-label="Device type">
              {DEVICES.map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={device.kind === value} className={device.kind === value ? 'selected' : ''} onClick={() => setDevice((d) => ({ ...d, kind: value }))}>
                  {label}
                </button>
              ))}
            </div>
            <div className="field-grid">
              <Field label="Make and model" error={errors.model} wide>
                <input placeholder="e.g. iPhone 13, Galaxy S22, Dell XPS 13" value={device.model} onChange={(e) => setDevice((d) => ({ ...d, model: e.target.value }))} />
              </Field>
              <Field label="What's wrong?" error={errors.issue} wide>
                <textarea rows={3} placeholder="e.g. Cracked screen after a drop, touch still works" value={issue} onChange={(e) => setIssue(e.target.value)} />
              </Field>
            </div>
          </fieldset>

          <fieldset className="checkout-step">
            <legend><span>4</span> Contact details</legend>
            <div className="field-grid">
              <Field label="Full name" error={errors.name}>
                <input autoComplete="name" value={contact.name} onChange={set(setContact, 'name')} />
              </Field>
              <Field label="Phone" error={errors.phone} hint="The technician may call about your repair">
                <input type="tel" autoComplete="tel" value={contact.phone} onChange={set(setContact, 'phone')} />
              </Field>
              <Field label="Email" error={errors.email} hint="Your booking confirmation goes here" wide>
                <input type="email" autoComplete="email" value={contact.email} onChange={set(setContact, 'email')} />
              </Field>
            </div>
          </fieldset>
        </div>

        <aside className="checkout-summary">
          <h2>Your appointment</h2>
          <div className="summary">
            <dl>
              <div><dt>Repair</dt><dd>{service?.title ?? '—'}</dd></div>
              <div><dt>When</dt><dd>{date && time ? formatSlot({ date, time }) : '—'}</dd></div>
              <div><dt>Takes about</dt><dd>{service ? `${service.duration} min` : '—'}</dd></div>
              <div><dt>Where</dt><dd>{STORE.address}</dd></div>
              <div className="summary-total"><dt>From</dt><dd>{service ? money(service.price) : '—'}</dd></div>
            </dl>
            <p className="store-muted small">Nothing to pay now. You pay in store once the repair is done.</p>
            {formError && <div className="error" role="alert">{formError}</div>}
            <button className="primary big full book-confirm" disabled={submitting || !serviceId}>
              {submitting ? 'Booking…' : 'Confirm booking'}
            </button>
          </div>
        </aside>

        {/* Phones and tablets: the summary sits below the form, so keep the choice and the
            button in a bar pinned to the bottom of the screen */}
        <div className="mobile-book-bar">
          <div>
            <strong>{service ? `${service.title} · ${money(service.price)}` : 'Choose a repair'}</strong>
            <small className={formError ? 'bar-error' : ''}>
              {formError || (date && time ? formatSlot({ date, time }) : 'Pick a day and time')}
            </small>
          </div>
          <button className="primary" disabled={submitting || !serviceId}>
            {submitting ? 'Booking…' : 'Confirm'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, error, hint, wide, children }: { label: string; error?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`field${wide ? ' wide' : ''}${error ? ' invalid' : ''}`}>
      <span>{label}</span>
      {children}
      {error ? <small className="field-error">{error}</small> : hint && <small className="store-muted">{hint}</small>}
    </label>
  );
}
