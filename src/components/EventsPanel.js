import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createEvent, deleteEvent, listEvents, setEventReminder } from '../api/events';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useAppStore } from '../store/useAppStore';

function formatEventDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function EventsPanel() {
  const user = useAppStore((state) => state.user);
  const isVerifiedTeacher = user?.role === 'Teacher' && user?.isVerified;
  const canDeleteAnyEvent = user?.role === 'Admin';
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [eventActionId, setEventActionId] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const closeForm = useCallback(() => setIsCreating(false), []);
  const dialogRef = useDialogAccessibility(isCreating, closeForm);

  const refreshEvents = useCallback(async () => {
    try {
      setEvents(await listEvents());
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Unable to load upcoming events.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshEvents();
    const timer = window.setInterval(() => { void refreshEvents(); }, 30000);
    const refreshOnFocus = () => { void refreshEvents(); };
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [refreshEvents]);

  const toggleReminder = async (item) => {
    setEventActionId(item.id);
    setError('');
    try {
      const active = !item.notificationOn;
      if (active && window.Notification && window.Notification.permission === 'default') {
        try {
          await window.Notification.requestPermission();
        } catch (permissionError) {
          console.error('Unable to request browser notification permission:', permissionError);
        }
      }
      await setEventReminder(item.id, active);
      setEvents((currentEvents) => currentEvents.map((event) => (
        event.id === item.id ? { ...event, notificationOn: active } : event
      )));
      setFeedback(active
        ? 'Reminder set. You will be notified when the event starts.'
        : 'Event reminder turned off.');
    } catch (reminderError) {
      setError(reminderError.message || 'Unable to update the event reminder.');
    } finally {
      setEventActionId('');
    }
  };

  const removeEvent = async (item) => {
    setEventActionId(item.id);
    setError('');
    try {
      await deleteEvent(item.id);
      setEvents((currentEvents) => currentEvents.filter((event) => event.id !== item.id));
      setFeedback('Event deleted.');
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete the event.');
    } finally {
      setEventActionId('');
    }
  };

  const submitEvent = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setFeedback('');
    const formData = new FormData(event.currentTarget);
    try {
      const newEvent = await createEvent({
        title: formData.get('title'),
        description: formData.get('description'),
        startsAt: new Date(formData.get('startsAt')).toISOString(),
        endsAt: formData.get('endsAt') ? new Date(formData.get('endsAt')).toISOString() : null,
        location: formData.get('location'),
      });
      setEvents((currentEvents) => [...currentEvents, newEvent].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)));
      setIsCreating(false);
      setFeedback('Event created and shared with Learn Hub.');
    } catch (saveError) {
      setError(saveError.message || 'Unable to create the event.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="sidebar-section upcoming-events" aria-labelledby="upcoming-events-title">
      <div className="sidebar-section-heading">
        <h3 id="upcoming-events-title" className="sidebar-section-title">Upcoming Events</h3>
        {isVerifiedTeacher && <button type="button" className="text-button" onClick={() => { setError(''); setIsCreating(true); }}>Create event</button>}
      </div>
      {user?.role === 'Teacher' && !user?.isVerified && <p className="empty-followed">Event creation is available after your teacher account is verified.</p>}
      {feedback && <p className="events-feedback" role="status">{feedback}</p>}
      {error && <p className="events-error" role="alert">{error}</p>}
      {isLoading ? <p className="empty-followed" role="status">Loading events…</p> : events.length ? (
        <ul className="upcoming-events-list">
          {events.map((item) => (
            <li className="upcoming-event" key={item.id}>
              <strong>{item.title}</strong>
              <time dateTime={item.startsAt}>{formatEventDate(item.startsAt)}</time>
              {item.location && <span>{item.location}</span>}
              <small>By {item.creatorName}</small>
              {item.description && <p>{item.description}</p>}
              <div className="upcoming-event-actions">
                {user?.role === 'Student' && <button type="button" className="text-button" disabled={eventActionId === item.id} onClick={() => void toggleReminder(item)}>{item.notificationOn ? 'Turn off reminder' : 'Notify me'}</button>}
                {(item.creatorId === user?.id || canDeleteAnyEvent) && <button type="button" className="text-button" disabled={eventActionId === item.id} onClick={() => void removeEvent(item)}>{eventActionId === item.id ? 'Please wait…' : 'Delete event'}</button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="empty-followed">No upcoming events.</p>}
      {isCreating && createPortal(<div className="feed-confirmation-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) setIsCreating(false); }}>
        <form ref={dialogRef} className="feed-confirmation-dialog event-create-form" role="dialog" aria-modal="true" aria-labelledby="create-event-title" onSubmit={submitEvent}>
          <div className="feed-confirmation-heading">
            <div><span className="eyebrow">Teacher tools</span><h2 id="create-event-title">Create an event</h2></div>
            <button type="button" className="modal-close" aria-label="Close event form" disabled={isSaving} onClick={() => setIsCreating(false)}>×</button>
          </div>
          {error && <p className="events-error" role="alert">{error}</p>}
          <label className="discover-post-field"><span>Event name</span><input name="title" type="text" maxLength="150" required /></label>
          <label className="discover-post-field"><span>Description</span><textarea name="description" maxLength="2000" rows="3" /></label>
          <label className="discover-post-field"><span>Starts</span><input name="startsAt" type="datetime-local" min={new Date(Date.now() + 60000).toISOString().slice(0, 16)} required /></label>
          <label className="discover-post-field"><span>Ends (optional)</span><input name="endsAt" type="datetime-local" /></label>
          <label className="discover-post-field"><span>Location or meeting link</span><input name="location" type="text" maxLength="200" /></label>
          <div className="feed-confirmation-actions">
            <button type="button" className="outline-button" disabled={isSaving} onClick={() => setIsCreating(false)}>Cancel</button>
            <button type="submit" className="primary-button" disabled={isSaving}>{isSaving ? 'Creating…' : 'Create event'}</button>
          </div>
        </form>
      </div>, document.body)}
    </section>
  );
}
