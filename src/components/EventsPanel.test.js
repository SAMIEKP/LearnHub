import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import EventsPanel from './EventsPanel';
import { createEvent, deleteEvent, listEvents, setEventReminder } from '../api/events';
import { useAppStore } from '../store/useAppStore';

jest.mock('../api/events', () => ({
  createEvent: jest.fn(),
  deleteEvent: jest.fn(),
  listEvents: jest.fn(),
  setEventReminder: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  listEvents.mockResolvedValue([]);
  deleteEvent.mockResolvedValue();
  setEventReminder.mockResolvedValue({ active: true });
  useAppStore.getState().login({ id: 'teacher-1', name: 'Teacher One', role: 'Teacher' });
});

test('Teachers can create events that are listed for all users', async () => {
  const startsAt = new Date('2099-01-01T10:00').toISOString();
  const createdEvent = {
    id: 'event-1',
    title: 'Biology Revision Session',
    description: 'Cell biology review',
    startsAt,
    location: 'Science room',
    creatorName: 'Teacher One',
  };
  createEvent.mockResolvedValue(createdEvent);
  render(<EventsPanel />);

  await screen.findByText('No upcoming events.');
  fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: createdEvent.title } });
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: createdEvent.description } });
  fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2099-01-01T10:00' } });
  fireEvent.change(screen.getByLabelText('Location or meeting link'), { target: { value: createdEvent.location } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create event' }));

  await waitFor(() => expect(createEvent).toHaveBeenCalledWith({
    title: createdEvent.title,
    description: createdEvent.description,
    startsAt,
    endsAt: null,
    location: createdEvent.location,
  }));
  expect(await screen.findByText(createdEvent.title)).toBeInTheDocument();
  expect(screen.getByText('By Teacher One')).toBeInTheDocument();
});

test('Students can view events but cannot create them', async () => {
  useAppStore.getState().login({ id: 'student-1', name: 'Student One', role: 'Student' });
  render(<EventsPanel />);

  await screen.findByText('No upcoming events.');
  expect(screen.queryByRole('button', { name: 'Create event' })).not.toBeInTheDocument();
});

test('event creators can delete their own events', async () => {
  listEvents.mockResolvedValue([{
    id: 'event-1',
    title: 'Biology Revision Session',
    startsAt: new Date('2099-01-01T10:00').toISOString(),
    creatorId: 'teacher-1',
    creatorName: 'Teacher One',
  }]);
  deleteEvent.mockResolvedValue();
  render(<EventsPanel />);

  await screen.findByText('Biology Revision Session');
  fireEvent.click(screen.getByRole('button', { name: 'Delete event' }));

  await waitFor(() => expect(deleteEvent).toHaveBeenCalledWith('event-1'));
  expect(await screen.findByText('No upcoming events.')).toBeInTheDocument();
});

test('Students can enable an event-start reminder', async () => {
  useAppStore.getState().login({ id: 'student-1', name: 'Student One', role: 'Student' });
  listEvents.mockResolvedValue([{
    id: 'event-1',
    title: 'Biology Revision Session',
    startsAt: new Date('2099-01-01T10:00').toISOString(),
    creatorId: 'teacher-1',
    creatorName: 'Teacher One',
    notificationOn: false,
  }]);
  render(<EventsPanel />);

  fireEvent.click(await screen.findByRole('button', { name: 'Notify me' }));

  await waitFor(() => expect(setEventReminder).toHaveBeenCalledWith('event-1', true));
  expect(await screen.findByRole('button', { name: 'Turn off reminder' })).toBeInTheDocument();
});
