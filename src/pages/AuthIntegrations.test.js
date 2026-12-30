import { MemoryRouter } from "react-router-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import Login from "./Login";
import CompleteProfile from "./CompleteProfile";
import { refreshLocalSession, signInLocalAccount } from "../auth/localAuth";
import App from "../App";
import { listResources } from "../api/resources";
import apiClient from "../api/client";
import { useAppStore } from "../store/useAppStore";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));

jest.mock("../api/resources", () => ({
  listResources: jest.fn().mockResolvedValue([]),
  listMyLibrary: jest.fn().mockResolvedValue([]),
  listMyReadingProgress: jest.fn().mockResolvedValue([]),
  submitResource: jest.fn(),
  fetchResourceFile: jest.fn(),
  saveReadingProgress: jest.fn().mockResolvedValue({}),
  setSavedResource: jest.fn().mockResolvedValue(true),
}));

jest.mock("../api/profile", () => ({
  updateMyProfile: jest.fn(async (profile) => ({ id: "backend-user-id", ...profile })),
  listMyBookQuestions: jest.fn().mockResolvedValue([]),
  listMyActivity: jest.fn().mockResolvedValue([]),
}));

jest.mock("react-pdf", () => ({
  Document: ({ children }) => children,
  Page: () => null,
  pdfjs: { GlobalWorkerOptions: {} },
}));

beforeEach(() => {
  jest.clearAllMocks();
  listResources.mockResolvedValue([]);
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  useAppStore.getState().logout();
  apiClient.post.mockResolvedValue({
    data: {
      user: {
        id: "backend-user-id",
        name: "Learner Banda",
        email: "learner@example.test",
        role: "Student",
        school: "Not specified",
      },
    },
  });
  apiClient.get.mockReset();
  apiClient.patch.mockImplementation((_path, profile) =>
    Promise.resolve({
      data: {
        user: {
          id: useAppStore.getState().user.id,
          ...Object.fromEntries(
            Object.entries(profile).filter(([, value]) => value !== undefined),
          ),
        },
      },
    }),
  );
});

test("refreshes teacher verification from the backend instead of stale local data", async () => {
  const storedTeacher = {
    id: "teacher-id",
    name: "Teacher Banda",
    email: "teacher@example.test",
    role: "Teacher",
    isVerified: false,
  };
  window.localStorage.setItem(
    "learnhub-local-session",
    JSON.stringify(storedTeacher),
  );
  window.localStorage.setItem(
    "learnhub-profile-details-teacher-id",
    JSON.stringify({
      isVerified: false,
      school: "Central School",
    }),
  );
  apiClient.get.mockResolvedValue({
    data: {
      user: {
        ...storedTeacher,
        isVerified: true,
      },
    },
  });

  await expect(refreshLocalSession()).resolves.toMatchObject({
    id: "teacher-id",
    isVerified: true,
    school: "Central School",
  });
  expect(apiClient.get).toHaveBeenCalledWith("/auth/me");
  expect(
    JSON.parse(window.localStorage.getItem("learnhub-local-session")),
  ).toMatchObject({
    id: "teacher-id",
    isVerified: true,
  });
});

test("opens the publisher form when the server verifies a stale teacher session", async () => {
  const teacher = {
    id: "teacher-id",
    name: "Teacher Banda",
    email: "teacher@example.test",
    role: "Teacher",
    isVerified: false,
  };
  window.localStorage.setItem(
    "learnhub-local-session",
    JSON.stringify(teacher),
  );
  window.history.replaceState({}, "", "/publisher-studio");
  useAppStore.getState().login(teacher);
  apiClient.get.mockResolvedValue({
    data: {
      user: { ...teacher, isVerified: true },
    },
  });

  render(<App />);

  expect(
    await screen.findByRole("heading", { name: "Post a resource" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Teacher verification pending" }),
  ).not.toBeInTheDocument();
  expect(apiClient.get).toHaveBeenCalledWith("/auth/me");
});

test("updates publishing access when a teacher is verified while the pending page is open", async () => {
  const teacher = {
    id: "teacher-id",
    name: "Teacher Banda",
    email: "teacher@example.test",
    role: "Teacher",
    isVerified: false,
  };
  let isVerified = false;
  window.localStorage.setItem(
    "learnhub-local-session",
    JSON.stringify(teacher),
  );
  window.history.replaceState({}, "", "/publisher-studio");
  useAppStore.getState().login(teacher);
  apiClient.get.mockImplementation(() =>
    Promise.resolve({
      data: { user: { ...teacher, isVerified } },
    }),
  );

  render(<App />);

  expect(
    await screen.findByRole("heading", {
      name: "Teacher verification pending",
    }),
  ).toBeInTheDocument();
  expect(
    document.querySelector(
      "header.settings-page-header.teacher-verification-header",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Account menu" }),
  ).toBeInTheDocument();

  isVerified = true;
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });

  expect(
    await screen.findByRole("heading", { name: "Post a resource" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Teacher verification pending" }),
  ).not.toBeInTheDocument();
});

test("automatically opens the publisher form when verification changes on the server", async () => {
  const teacher = {
    id: "teacher-id",
    name: "Teacher Banda",
    email: "teacher@example.test",
    role: "Teacher",
    isVerified: false,
  };
  let isVerified = false;
  window.localStorage.setItem(
    "learnhub-local-session",
    JSON.stringify(teacher),
  );
  window.history.replaceState({}, "", "/publisher-studio");
  useAppStore.getState().login(teacher);
  apiClient.get.mockImplementation(() =>
    Promise.resolve({
      data: { user: { ...teacher, isVerified } },
    }),
  );
  jest.useFakeTimers();

  try {
    render(<App />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      screen.getByRole("heading", { name: "Teacher verification pending" }),
    ).toBeInTheDocument();

    isVerified = true;
    await act(async () => {
      jest.advanceTimersByTime(5000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      screen.getByRole("heading", { name: "Post a resource" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Teacher verification pending" }),
    ).not.toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test("shows the pending verification dialog without retrying the check", async () => {
  const teacher = {
    id: "teacher-id",
    name: "Teacher Banda",
    email: "teacher@example.test",
    role: "Teacher",
    isVerified: false,
  };
  window.localStorage.setItem(
    "learnhub-local-session",
    JSON.stringify(teacher),
  );
  window.history.replaceState({}, "", "/publisher-studio");
  useAppStore.getState().login(teacher);
  apiClient.get.mockResolvedValue({
    data: { user: { ...teacher, isVerified: false } },
  });

  render(<App />);

  expect(
    await screen.findByRole("heading", {
      name: "Teacher verification pending",
    }),
  ).toBeInTheDocument();

  const requestCount = apiClient.get.mock.calls.length;
  fireEvent.click(
    screen.getByRole("button", { name: "Check verification status" }),
  );

  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "Your account is not yet verified",
  );
  expect(apiClient.get).toHaveBeenCalledTimes(requestCount);
  fireEvent.click(
    screen.getByRole("button", { name: "Close verification notice" }),
  );
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("requests a password reset link for the account email", async () => {
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
    target: { value: "learner@example.test" },
  });
  fireEvent.click(screen.getByRole("button", { name: /forgot password/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /password reset link has been sent/i,
  );
  expect(apiClient.post).toHaveBeenCalledWith("/auth/password/forgot", {
    email: "learner@example.test",
  });
});

test("signs up, completes the profile, saves locally, and lands on Home", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("link", { name: /sign up/i }));
  fireEvent.change(screen.getByLabelText(/full name/i), {
    target: { value: "Learner Banda" },
  });
  fireEvent.change(screen.getByLabelText(/email address/i), {
    target: { value: "learner@example.test" },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: "StrongPass1!" },
  });
  fireEvent.change(screen.getByLabelText(/confirm password/i), {
    target: { value: "StrongPass1!" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /i agree/i }));
  fireEvent.click(screen.getByRole("button", { name: /create account/i }));
  await waitFor(() =>
    expect(useAppStore.getState().isAuthenticated).toBe(true),
  );
  expect(
    await screen.findByRole("heading", {
      name: /complete your student profile/i,
    }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Phone number/), {
    target: { value: "+265 888 204 118" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "School" }), {
    target: { value: "Central School" },
  });
  fireEvent.change(screen.getByLabelText(/Class \/ Form/), {
    target: { value: "Form 3" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Mathematics" }));
  fireEvent.click(
    screen.getByRole("button", { name: /complete student profile/i }),
  );

  expect(
    await screen.findByRole("heading", { name: "Home", level: 1 }),
  ).toBeInTheDocument();
  expect(apiClient.post).toHaveBeenCalledWith("/auth/register", {
    name: "Learner Banda",
    email: "learner@example.test",
    password: "StrongPass1!",
    role: "Student",
  });
  expect(useAppStore.getState().user).toMatchObject({
    email: "learner@example.test",
    name: "Learner Banda",
  });
  expect(
    JSON.parse(
      window.localStorage.getItem("learnhub-profile-details-backend-user-id"),
    ),
  ).toMatchObject({
    school: "Central School",
    form: "Form 3",
    subjects: "Mathematics",
  });
  expect(
    JSON.parse(window.localStorage.getItem("learnhub-local-session")),
  ).toMatchObject({
    id: "backend-user-id",
    school: "Central School",
    subjects: "Mathematics",
  });
});

test("saves profile details locally when no verified school list is configured", async () => {
  useAppStore.getState().login({
    id: "learner-id",
    name: "Learner Banda",
    email: "learner@example.test",
    role: "student",
  });
  render(
    <MemoryRouter>
      <CompleteProfile />
    </MemoryRouter>,
  );

  fireEvent.change(screen.getByRole("textbox", { name: "School" }), {
    target: { value: "Central School" },
  });
  fireEvent.change(screen.getByLabelText(/Phone number/), {
    target: { value: "+265 888 204 118" },
  });
  fireEvent.change(screen.getByLabelText(/Class \/ Form/), {
    target: { value: "Form 3" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Mathematics" }));
  expect(
    screen.queryByText(
      /choose a verified school to submit a membership request/i,
    ),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: /complete student profile/i }),
  );

  await waitFor(() =>
    expect(
      window.localStorage.getItem("learnhub-profile-details-learner-id"),
    ).not.toBeNull(),
  );
  expect(
    JSON.parse(
      window.localStorage.getItem("learnhub-profile-details-learner-id"),
    ),
  ).toMatchObject({
    school: "Central School",
    form: "Form 3",
  });
  act(() => useAppStore.getState().logout());
});

test("Teachers complete teaching details instead of Student class details", async () => {
  useAppStore.getState().login({
    id: "teacher-id",
    name: "Teacher Banda",
    email: "teacher@example.test",
    role: "Teacher",
  });
  render(
    <MemoryRouter>
      <CompleteProfile />
    </MemoryRouter>,
  );

  expect(
    screen.getByRole("heading", { name: "Complete your Teacher profile" }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText(/Teaching department/)).toBeInTheDocument();
  expect(
    screen.getByLabelText("Teacher / staff number (optional)"),
  ).toBeInTheDocument();
  expect(screen.getByText("Subjects you teach *")).toBeInTheDocument();
  expect(screen.queryByLabelText(/Class \/ Form/)).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText("Student registration number (optional)"),
  ).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole("textbox", { name: "School" }), {
    target: { value: "Central School" },
  });
  fireEvent.change(screen.getByLabelText(/Teaching department/), {
    target: { value: "Sciences" },
  });
  fireEvent.change(screen.getByLabelText("Teacher / staff number (optional)"), {
    target: { value: "STAFF-42" },
  });
  fireEvent.change(screen.getByLabelText(/Phone number/), {
    target: { value: "+265 888 204 118" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Biology" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Complete Teacher profile" }),
  );

  await waitFor(() =>
    expect(
      window.localStorage.getItem("learnhub-profile-details-teacher-id"),
    ).not.toBeNull(),
  );
  expect(
    JSON.parse(
      window.localStorage.getItem("learnhub-profile-details-teacher-id"),
    ),
  ).toMatchObject({
    school: "Central School",
    department: "Sciences",
    staffNumber: "STAFF-42",
    phone: "+265 888 204 118",
    subjects: "Biology",
  });
  expect(useAppStore.getState().user).not.toHaveProperty("form");
  act(() => useAppStore.getState().logout());
});

test("restores local profile details when a learner signs in again", async () => {
  window.localStorage.setItem(
    "learnhub-profile-details-backend-user-id",
    JSON.stringify({
      school: "Central School",
      form: "Form 3",
      subjects: "Mathematics, Biology",
    }),
  );
  apiClient.post.mockResolvedValue({
    data: {
      user: {
        id: "backend-user-id",
        name: "Learner Banda",
        email: "learner@example.test",
        role: "Student",
        school: "Not specified",
      },
    },
  });

  const user = await signInLocalAccount({
    email: "learner@example.test",
    password: "StrongPass1!",
  });

  expect(user).toMatchObject({
    school: "Central School",
    form: "Form 3",
    subjects: "Mathematics, Biology",
  });
  expect(
    JSON.parse(window.localStorage.getItem("learnhub-local-session")),
  ).toMatchObject({
    id: "backend-user-id",
    school: "Central School",
    form: "Form 3",
    subjects: "Mathematics, Biology",
  });
});

test("does not allow locally saved profile details to replace the server role", async () => {
  window.localStorage.setItem(
    "learnhub-profile-details-backend-user-id",
    JSON.stringify({
      role: "Admin",
    }),
  );
  apiClient.post.mockResolvedValue({
    data: {
      user: {
        id: "backend-user-id",
        name: "Learner Banda",
        email: "learner@example.test",
        role: "Student",
        school: "Not specified",
      },
    },
  });

  const user = await signInLocalAccount({
    email: "learner@example.test",
    password: "StrongPass1!",
  });

  expect(user.role).toBe("Student");
});
