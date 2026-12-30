import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Register from "./Register";
import { useAppStore } from "../store/useAppStore";
import apiClient from "../api/client";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={["/register"]}>
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route
          path="/complete-profile"
          element={<h1>Complete your profile</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

function fillForm({
  name = "Taylor Banda",
  email = "taylor@example.test",
  password = "StrongPass1!",
  confirm = password,
  role,
} = {}) {
  fireEvent.change(screen.getByLabelText(/full name/i), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText(/email address/i), {
    target: { value: email },
  });
  if (role)
    fireEvent.change(screen.getByLabelText("I am a"), {
      target: { value: role },
    });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText(/confirm password/i), {
    target: { value: confirm },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /i agree/i }));
}

beforeEach(() => {
  window.localStorage.clear();
  apiClient.post.mockReset();
  useAppStore.getState().logout();
});

test("rejects a weak password before calling the backend", () => {
  renderRegister();
  fillForm({ password: "weak", confirm: "weak" });
  fireEvent.click(screen.getByRole("button", { name: /create account/i }));

  expect(screen.getByRole("alert")).toHaveTextContent(
    /choose a stronger password/i,
  );
  expect(apiClient.post).not.toHaveBeenCalled();
});

test("rejects mismatched passwords before calling the backend", () => {
  renderRegister();
  fillForm({ confirm: "StrongPass2!" });
  fireEvent.click(screen.getByRole("button", { name: /create account/i }));

  expect(screen.getByRole("alert")).toHaveTextContent(
    /passwords do not match/i,
  );
  expect(apiClient.post).not.toHaveBeenCalled();
});

test("creates an account through the backend and navigates to profile completion", async () => {
  apiClient.post.mockResolvedValue({
    data: {
      user: {
        id: "backend-user-id",
        name: "Taylor Banda",
        email: "taylor@example.test",
        role: "Student",
      },
    },
  });

  renderRegister();
  fillForm();
  fireEvent.click(screen.getByRole("button", { name: /create account/i }));

  expect(
    await screen.findByRole("heading", { name: /complete your profile/i }),
  ).toBeInTheDocument();
  expect(apiClient.post).toHaveBeenCalledWith("/auth/register", {
    name: "Taylor Banda",
    email: "taylor@example.test",
    password: "StrongPass1!",
    role: "Student",
  });
  await waitFor(() =>
    expect(useAppStore.getState().isAuthenticated).toBe(true),
  );
  expect(useAppStore.getState().user).toMatchObject({
    id: "backend-user-id",
    email: "taylor@example.test",
  });
  expect(
    JSON.parse(window.localStorage.getItem("learnhub-local-session")),
  ).toMatchObject({
    id: "backend-user-id",
  });
});

test("renders the backend error message when registration fails", async () => {
  apiClient.post.mockRejectedValue({
    error: "That email address is already registered.",
  });

  renderRegister();
  fillForm();
  fireEvent.click(screen.getByRole("button", { name: /create account/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /already registered/i,
  );
  expect(useAppStore.getState().isAuthenticated).toBe(false);
  expect(screen.getByRole("button", { name: /create account/i })).toBeEnabled();
});
