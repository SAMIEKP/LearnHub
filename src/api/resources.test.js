import apiClient from "./client";
import {
  fetchResourceFile,
  getResourceRating,
  listResources,
  normalizeReviewItem,
  rateResource,
  submitResource,
} from "./resources";

jest.mock("./client", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
  },
  API_BASE_URL: "http://localhost:4000/api",
}));

beforeEach(() => {
  apiClient.get.mockReset();
  apiClient.post.mockReset();
  apiClient.put.mockReset();
});

test("loads and saves a student's shared book rating", async () => {
  apiClient.get.mockResolvedValue({ data: { rating: 4.5, reviews: 2, userRating: 5 } });
  apiClient.put.mockResolvedValue({ data: { rating: 4.7, reviews: 3, userRating: 5 } });

  await expect(getResourceRating("book-1")).resolves.toEqual({
    rating: 4.5,
    reviews: 2,
    userRating: 5,
  });
  await expect(rateResource("book-1", 5)).resolves.toEqual({
    rating: 4.7,
    reviews: 3,
    userRating: 5,
  });
  expect(apiClient.put).toHaveBeenCalledWith("/resources/book-1/rating", { rating: 5 });
});

test("loads backend resources and resolves their file URLs against the backend host", async () => {
  apiClient.get.mockResolvedValue({
    data: {
      resources: [
        {
          id: "resource-1",
          title: "Biology notes",
          fileUrl: "/api/resources/resource-1/file",
        },
      ],
    },
  });

  await expect(listResources()).resolves.toMatchObject([
    {
      id: "resource-1",
      fileUrl: "http://localhost:4000/api/resources/resource-1/file",
    },
  ]);
  expect(apiClient.get).toHaveBeenCalledWith("/resources");
});

test("reports an invalid backend resource list response", async () => {
  apiClient.get.mockResolvedValue({ data: {} });

  await expect(listResources()).rejects.toThrow(
    "The Learn Hub backend returned an invalid resources response.",
  );
});

test("fetches a protected resource file as a blob for the in-app reader", async () => {
  const file = new Blob(["%PDF-1.4"], { type: "application/pdf" });
  apiClient.get.mockResolvedValue({ data: file });

  await expect(fetchResourceFile("resource-1")).resolves.toBe(file);
  expect(apiClient.get).toHaveBeenCalledWith("/resources/resource-1/file", {
    responseType: "blob",
    timeout: 120000,
  });
});

test("submits resource metadata and the uploaded file to the backend", async () => {
  apiClient.post.mockResolvedValue({
    data: {
      resource: {
        id: "resource-2",
        title: "Lesson",
        fileUrl: "/api/resources/resource-2/file",
      },
    },
  });
  const file = new File(["%PDF-1.4"], "lesson.pdf", {
    type: "application/pdf",
  });

  await expect(
    submitResource({
      userId: "user-1",
      postType: "book",
      values: { type: "book", title: "Lesson", subject: "Biology", form: "Form 1" },
      file,
    }),
  ).resolves.toMatchObject({
    id: "resource-2",
    fileUrl: "http://localhost:4000/api/resources/resource-2/file",
  });

  const [route, form, options] = apiClient.post.mock.calls[0];
  expect(route).toBe("/resources");
  expect(form.get("file")).toBe(file);
  expect(form.get("type")).toBe("book");
  expect(form.getAll("type")).toEqual(["book"]);
  expect(form.get("subject")).toBe("Biology");
  expect(form.get("form")).toBe("Form 1");
  expect(options.timeout).toBe(120000);
});

describe("normalizeReviewItem", () => {
  test("maps a verified submission to the Verified status", () => {
    expect(
      normalizeReviewItem({
        id: "r1",
        resourceType: "Notes",
        contributorName: "Ada",
        createdAt: "2026-01-05",
        fileSize: "2 MB",
        description: "Chapter summaries",
        reviewStatus: "verified",
      }),
    ).toMatchObject({
      type: "Notes",
      author: "Ada",
      date: "2026-01-05",
      size: "2 MB",
      comments: "Chapter summaries",
      status: "Verified",
    });
  });

  test("maps a rejected submission to the Rejected status", () => {
    const item = normalizeReviewItem({ reviewStatus: "rejected" });
    expect(item.status).toBe("Rejected");
  });

  test("treats missing or unknown review statuses as Pending review", () => {
    expect(normalizeReviewItem({}).status).toBe("Pending review");
    expect(normalizeReviewItem({ reviewStatus: "in_progress" }).status).toBe(
      "Pending review",
    );
  });

  test("fills sensible defaults for absent contributor metadata", () => {
    const item = normalizeReviewItem({ reviewStatus: "verified" });
    expect(item.author).toBe("Learn Hub contributor");
    expect(item.comments).toBe("No reviewer notes yet.");
    expect(item.date).toBe("");
    expect(item.size).toBe("");
    expect(item.image).toBe("");
  });

  test("defensively handles null or undefined queue entries", () => {
    const item = normalizeReviewItem(null);
    expect(item.status).toBe("Pending review");
    expect(item.author).toBe("Learn Hub contributor");
    expect(normalizeReviewItem(undefined).type).toBeUndefined();
  });
});
