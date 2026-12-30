import apiClient, { API_BASE_URL } from "./client";

const MAX_RESOURCE_SIZE_BYTES = 100 * 1024 * 1024;
const API_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin;

function normalizeResource(resource) {
  return {
    ...resource,
    fileUrl: resource.fileUrl
      ? new URL(resource.fileUrl, API_ORIGIN).toString()
      : "",
    image: resource.image || "",
  };
}

/**
 * Map a raw review-queue resource into the shape ReviewView renders.
 * @param {{ resourceType?: string, type?: string, author?: string,
 *   contributorName?: string, createdAt?: string, date?: string,
 *   fileSize?: string, image?: string, description?: string,
 *   reviewStatus?: string }} item - raw queue entry (may be null/undefined).
 * @returns {{ type: *, author: string, date: string, size: string,
 *   image: string, comments: string, status: "Verified"|"Rejected"|"Pending review" }}
 */
export function normalizeReviewItem(item) {
  const source = item || {};
  const status =
    source.reviewStatus === "verified"
      ? "Verified"
      : source.reviewStatus === "rejected"
        ? "Rejected"
        : "Pending review";
  return {
    ...source,
    type: source.resourceType || source.type,
    author: source.author || source.contributorName || "Learn Hub contributor",
    date: source.createdAt || source.date || "",
    size: source.fileSize || "",
    image: source.image || "",
    comments: source.description || "No reviewer notes yet.",
    status,
  };
}

export async function listResources() {
  const { data } = await apiClient.get("/resources");
  if (!Array.isArray(data?.resources)) {
    throw new Error(
      "The Learn Hub backend returned an invalid resources response.",
    );
  }
  return data.resources.map(normalizeResource);
}

export async function listMyResources() {
  const { data } = await apiClient.get("/resources/mine");
  if (!Array.isArray(data?.resources))
    throw new Error(
      "The Learn Hub backend returned an invalid resource response.",
    );
  return data.resources.map(normalizeResource);
}

export async function getPublisherOverview(publisherId) {
  const { data } = await apiClient.get(
    `/resources/publishers/${encodeURIComponent(publisherId)}`,
  );
  if (!data?.profile || !Array.isArray(data.resources)) {
    throw new Error("The Learn Hub backend returned an invalid publisher profile.");
  }
  return {
    ...data,
    resources: data.resources.map(normalizeResource),
  };
}

export async function listResourceReviewQueue() {
  const { data } = await apiClient.get("/resources/review-queue");
  if (!Array.isArray(data?.resources))
    throw new Error(
      "The Learn Hub backend returned an invalid review queue response.",
    );
  return data.resources.map(normalizeResource).map(normalizeReviewItem);
}

export async function updateResourceReview(resourceId, status) {
  const { data } = await apiClient.patch(
    `/resources/review-queue/${encodeURIComponent(resourceId)}`,
    { status },
  );
  if (!data?.resource)
    throw new Error(
      "The Learn Hub backend returned an invalid review response.",
    );
  return normalizeResource(data.resource);
}

export async function getResourceRating(resourceId) {
  const { data } = await apiClient.get(
    `/resources/${encodeURIComponent(resourceId)}/rating`,
  );
  return data;
}

export async function rateResource(resourceId, rating) {
  const { data } = await apiClient.put(
    `/resources/${encodeURIComponent(resourceId)}/rating`,
    { rating },
  );
  return data;
}

export async function updateResource(resourceId, changes) {
  const { data } = await apiClient.patch(
    `/resources/${encodeURIComponent(resourceId)}`,
    changes,
  );
  if (!data?.resource)
    throw new Error(
      "The Learn Hub backend returned an invalid resource response.",
    );
  return normalizeResource(data.resource);
}

export async function listMyLibrary() {
  const { data } = await apiClient.get("/resources/me/library");
  if (!Array.isArray(data?.saved))
    throw new Error(
      "The Learn Hub backend returned an invalid library response.",
    );
  return data.saved.map(({ resource, savedAt }) => ({
    ...normalizeResource(resource),
    savedAt,
  }));
}

export async function setSavedResource(resource, active) {
  const resourceId = String(resource.id || resource.title);
  const { data } = await apiClient.put(
    `/resources/${encodeURIComponent(resourceId)}/library`,
    { active, resource },
  );
  return data.active;
}

export async function listMyReadingProgress() {
  const { data } = await apiClient.get("/resources/me/progress");
  if (!Array.isArray(data?.items))
    throw new Error("The Learn Hub backend returned invalid progress data.");
  return data.items.map((item) => ({
    ...normalizeResource(item.resource),
    ...item,
    id: String(item.resource.id || item.resource.title),
  }));
}

export async function saveReadingProgress(resource, progress, pageInfo = "") {
  const resourceId = String(resource.id || resource.title);
  const { data } = await apiClient.put(
    `/resources/${encodeURIComponent(resourceId)}/progress`,
    { resource, progress, pageInfo },
  );
  return data;
}

export async function fetchResourceFile(resourceId) {
  const response = await apiClient.get(
    `/resources/${encodeURIComponent(resourceId)}/file`,
    {
      responseType: "blob",
      timeout: 120000,
    },
  );
  return response.data;
}

export async function submitResource({ userId, postType, values, file }) {
  if (!userId) throw new Error("Sign in before submitting a resource.");
  if (!file || typeof file.name !== "string" || typeof file.size !== "number") {
    throw new Error("Choose the resource file to upload.");
  }
  if (file.size > MAX_RESOURCE_SIZE_BYTES) {
    throw new Error("Choose a file smaller than 100 MB.");
  }

  const form = new FormData();
  form.append("file", file);
  form.append("type", postType);
  Object.entries(values).forEach(([key, value]) => {
    if (key !== "type" && value !== undefined && value !== null) {
      form.append(key, String(value));
    }
  });

  const { data } = await apiClient.post("/resources", form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120000,
  });
  if (!data?.resource || typeof data.resource !== "object") {
    throw new Error(
      "The Learn Hub backend returned an invalid resource response.",
    );
  }
  return normalizeResource(data.resource);
}

export async function deleteResource(resourceId) {
  await apiClient.delete(`/resources/${encodeURIComponent(resourceId)}`);
}

export async function reportBook(resourceId, reason, details = '') {
  const { data } = await apiClient.post(`/resources/${encodeURIComponent(resourceId)}/report`, { reason, details });
  return data;
}

export async function listResourceReports() {
  const { data } = await apiClient.get('/resources/reports');
  return data.reports || [];
}

export async function updateResourceReport(id, status) {
  return apiClient.patch(`/resources/reports/${encodeURIComponent(id)}`, { status });
}

export async function listMyCollections() {
  const { data } = await apiClient.get('/resources/me/collections');
  return data.collections || [];
}

export async function createResourceCollection(name, resourceIds) {
  const { data } = await apiClient.post('/resources/me/collections', { name, resourceIds });
  return data.collection;
}

export async function setCollectionResource(collectionId, resourceId, active) {
  const path = `/resources/me/collections/${encodeURIComponent(collectionId)}/${encodeURIComponent(resourceId)}`;
  if (active) await apiClient.put(path);
  else await apiClient.delete(path);
}

export async function deleteResourceCollection(collectionId) {
  await apiClient.delete(`/resources/me/collections/${encodeURIComponent(collectionId)}`);
}
