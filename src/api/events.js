import apiClient from './client';

export async function listEvents() {
  const { data } = await apiClient.get('/events');
  if (!Array.isArray(data?.events)) throw new Error('The Learn Hub backend returned an invalid events response.');
  return data.events;
}

export async function createEvent(event) {
  const { data } = await apiClient.post('/events', event);
  if (!data?.event?.id) throw new Error('The Learn Hub backend returned an invalid event response.');
  return data.event;
}

export async function deleteEvent(eventId) {
  await apiClient.delete(`/events/${encodeURIComponent(eventId)}`);
}

export async function setEventReminder(eventId, active) {
  const { data } = await apiClient.put(`/events/${encodeURIComponent(eventId)}/reminder`, { active });
  return data.active;
}

export async function getDueEventReminders() {
  const { data } = await apiClient.get('/events/reminders/due');
  if (!Array.isArray(data?.reminders)) throw new Error('The Learn Hub backend returned an invalid reminder response.');
  return data.reminders;
}

export async function acknowledgeEventReminder(eventId) {
  const { data } = await apiClient.post(
    `/events/reminders/${encodeURIComponent(eventId)}/delivered`,
  );
  return data.delivered === true;
}
