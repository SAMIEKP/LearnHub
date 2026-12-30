import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Login from "./Login";
import { useAppStore } from "../store/useAppStore";
import apiClient from "../api/client";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

function renderLogin(props = {}, { adminHome = false } = {}) {
  return render(
    <MemoryRouter initialEntries={[adminHome ? "/admin/login" : "/login"]}>
      <Routes>
        <Route path="/login" element={<Login {...props} />} />
        <Route path="/admin/login" element={<Login {...props} adminPortal />} />
        <Route path="/" element={<h1>Learn Hub home</h1>} />
        <Route path="/admin" element={<h1>Admin analytics</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fillCredentials({
  email = "learner@example.test",
  password = "StrongPass1!",
} = {}) {
  fireEvent.change(screen.getByRole("textbox", { name: /email address/i }), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: password },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((route, payload) =>
    Promise.resolve({
      data: {
        user: {
          id: "backend-user-id",
          name: "Learner Banda",
          email: (payload.email || "").toLowerCase(),
          role: "Student",
        },
      },
    }),
  );
  useAppStore.getState().logout();
});

function seedBackendUser(email = "learner@example.test") {
  return apiClient
    .post("/auth/register", {
      name: "Learner Banda",
      email,
      password: "StrongPass1!",
    })
    .then((response) => response.data.user);
}

test("signs in through the backend and redirects home", async () => {
  const createdUser = await seedBackendUser();
  useAppStore.getState().logout();
  apiClient.post.mockResolvedValue({
    data: {
      user: {
        id: createdUser.id,
        name: "Learner Banda",
        email: "learner@example.test",
        role: "Student",
      },
    },
  });

  renderLogin();
  fillCredentials({ email: "LEARNER@example.test" });
  fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

  expect(
    await screen.findByRole("heading", { name: /learn hub home/i }),
  ).toBeInTheDocument();
  expect(apiClient.post).toHaveBeenCalledWith("/auth/login", {
    email: "learner@example.test",
    password: "StrongPass1!",
  });
  expect(useAppStore.getState().user).toMatchObject({ id: createdUser.id });
  expect(
    JSON.parse(window.localStorage.getItem("learnhub-local-session")),
  ).toMatchObject({
    id: createdUser.id,
  });
});

test("renders the backend error message when sign-in fails", async () => {
  apiClient.post.mockRejectedValue({ error: "Incorrect email or password." });

  renderLogin();
  fillCredentials();
  fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /incorrect email or password/i,
  );
  expect(useAppStore.getState().isAuthenticated).toBe(false);
  expect(screen.getByRole("button", { name: /sign in/i })).toBeEnabled();
});

test("requires an email address before offering password recovery", () => {
  renderLogin();
  fireEvent.click(screen.getByRole("button", { name: /forgot password/i }));

  expect(screen.getByRole("alert")).toHaveTextContent(
    /enter your email address first/i,
  );
  expect(apiClient.post).not.toHaveBeenCalled();
});

test("admin sign-in uses the admin endpoint and rejects non-admin accounts", async () => {
  apiClient.post.mockRejectedValue({
    error: "The Admin portal requires an Admin account.",
  });

  renderLogin({}, { adminHome: true });

  expect(
    screen.getByRole("heading", { name: /admin sign in/i }),
  ).toBeInTheDocument();
  fillCredentials({ email: "student@example.test" });
  fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /requires an admin account/i,
  );
  expect(apiClient.post).toHaveBeenCalledWith("/auth/admin/login", {
    email: "student@example.test",
    password: "StrongPass1!",
  });
  expect(useAppStore.getState().isAuthenticated).toBe(false);
});
