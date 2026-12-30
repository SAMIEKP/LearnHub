import apiClient from './client';

export async function updateMyProfile(profile) {
  const { data } = await apiClient.patch('/auth/me/profile', profile);
  if (!data?.user?.id) throw new Error('The backend returned an invalid profile response.');
  return data.user;
}

export async function listMyBookQuestions() {
  const { data } = await apiClient.get('/auth/me/book-questions');
  if (!Array.isArray(data?.questions)) throw new Error('The backend returned invalid question data.');
  return data.questions;
}

export async function listMyActivity() {
  const { data } = await apiClient.get('/auth/me/activity');
  if (!Array.isArray(data?.activity)) throw new Error('The backend returned invalid activity data.');
  return data.activity;
}
