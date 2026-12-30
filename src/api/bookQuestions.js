import apiClient from './client';

export async function listBookQuestions(resourceId) {
  const { data } = await apiClient.get(`/resources/${encodeURIComponent(resourceId)}/questions`);
  if (!Array.isArray(data?.questions)) throw new Error('The backend returned invalid question data.');
  return data.questions;
}

export async function createBookQuestion(resourceId, question, resourceTitle = '') {
  const { data } = await apiClient.post(`/resources/${encodeURIComponent(resourceId)}/questions`, { question, resourceTitle });
  if (!data?.question?.id) throw new Error('The backend returned an invalid question response.');
  return data.question;
}

export async function answerBookQuestion(resourceId, questionId, answer) {
  const { data } = await apiClient.patch(
    `/resources/${encodeURIComponent(resourceId)}/questions/${encodeURIComponent(questionId)}/answer`,
    { answer },
  );
  if (!data?.question?.id) throw new Error('The backend returned an invalid answer response.');
  return data.question;
}
