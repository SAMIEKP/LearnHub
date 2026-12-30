import apiClient from './client';

export async function loadSocialFeed() {
  const { data } = await apiClient.get('/social/feed');
  return data;
}

export async function createSocialPost(post, image) {
  const { data } = await apiClient.post('/social/posts', { ...post, image: image || null });
  return data.post;
}

export async function updateSocialPost(postId, content) {
  const { data } = await apiClient.patch(`/social/posts/${encodeURIComponent(postId)}`, { content });
  return data.post;
}

export async function deleteSocialPost(postId) {
  await apiClient.delete(`/social/posts/${encodeURIComponent(postId)}`);
  return { imageCleanupFailed: false };
}

export async function setSocialReaction(postId, _userId, reactionType, active) {
  await apiClient.put(`/social/reactions/post/${encodeURIComponent(postId)}/${reactionType}`, { active });
}

export async function createSocialComment(comment) {
  const { data } = await apiClient.post(`/social/posts/${encodeURIComponent(comment.post_id)}/comments`, {
    content: comment.content,
    parent_comment_id: comment.parent_comment_id || null,
  });
  return data.comment;
}

export async function setSocialCommentReaction(commentId, _userId, active) {
  await apiClient.put(`/social/reactions/comment/${encodeURIComponent(commentId)}/like`, { active });
}

export async function updateSocialComment(commentId, content) {
  const { data } = await apiClient.patch(`/social/comments/${encodeURIComponent(commentId)}`, { content });
  return data.comment;
}

export async function deleteSocialComment(commentId) {
  await apiClient.delete(`/social/comments/${encodeURIComponent(commentId)}`);
}

export async function hideSocialPost(postId, _userId, hidden) {
  await apiClient.put(`/social/posts/${encodeURIComponent(postId)}/hidden`, { hidden });
}

export async function reportSocialPost(postId, _userId, category) {
  await apiClient.post(`/social/posts/${encodeURIComponent(postId)}/reports`, { category });
}

export async function setSocialFollow(follow, _userId, active) {
  await apiClient.put('/social/follows', { follow, active });
}

export async function listSuggestedTeachers() {
  const { data } = await apiClient.get('/social/suggested-teachers');
  if (!Array.isArray(data?.users)) throw new Error('The Learn Hub backend returned an invalid account suggestions response.');
  return data.users;
}
