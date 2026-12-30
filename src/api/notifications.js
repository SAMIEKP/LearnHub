import apiClient from './client';

export async function listNotifications() {
  const { data } = await apiClient.get('/notifications');
  if (!Array.isArray(data?.notifications)) {
    throw new Error('The backend returned invalid notification data.');
  }
  return data.notifications;
}

export async function deleteNotification(notificationId) {
  await apiClient.delete(`/notifications/${encodeURIComponent(notificationId)}`);
}

export async function deleteAllNotifications() {
  await apiClient.delete('/notifications');
}
