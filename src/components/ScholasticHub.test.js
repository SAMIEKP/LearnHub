import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ScholasticHub from "./ScholasticHub";
import { useAppStore } from "../store/useAppStore";
import { listResourceReviewQueue, updateResourceReview } from "../api/resources";

jest.mock("../api/resources", () => ({
  ...jest.requireActual("../api/resources"),
  listResourceReviewQueue: jest.fn(),
  updateResourceReview: jest.fn(),
}));

const sampleResources = [
  {
    id: "r1",
    title: "Algebra Notes",
    subject: "Mathematics",
    form: "Form 2",
    form: "Form 2",
    type: "paper",
    author: "J. Doe",
    year: 2022,
    fileSize: "3.5 MB",
    description: "Quadratic equations revision notes.",
  },
  {
    id: "r2",
    title: "Plant Physiology",
    subject: "Biology",
    form: "Form 3",
    form: "Form 4",
    type: "notes",
    author: "A. Smith",
    year: 2021,
    fileSize: "12 MB",
    description: "Photosynthesis and transport systems.",
  },
];

const adminUser = { id: "u1", name: "Ada Admin", role: "Admin" };

const renderHub = (props = {}) =>
  render(
    <ScholasticHub
      onAction={jest.fn()}
      resources={sampleResources}
      {...props}
    />,
  );

describe("ScholasticHub", () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ user: null });
    listResourceReviewQueue.mockReset();
    updateResourceReview.mockReset();
    updateResourceReview.mockImplementation(async (id, reviewStatus) => ({ id, reviewStatus }));
  });

  it("renders the repository view with resource cards", () => {
    renderHub();
    expect(screen.getByText("Algebra Notes")).toBeInTheDocument();
    expect(screen.getByText("Plant Physiology")).toBeInTheDocument();
  });

  it("filters resources by search query", () => {
    renderHub();
    fireEvent.change(screen.getByLabelText("Search scholastic resources"), {
      target: { value: "algebra" },
    });
    expect(screen.getByText("Algebra Notes")).toBeInTheDocument();
    expect(screen.queryByText("Plant Physiology")).not.toBeInTheDocument();
  });

  it("filters repository resources by class Form", () => {
    renderHub();
    fireEvent.change(screen.getByLabelText("Filter by form"), {
      target: { value: "Form 2" },
    });
    expect(screen.getByText("Algebra Notes")).toBeInTheDocument();
    expect(screen.queryByText("Plant Physiology")).not.toBeInTheDocument();
  });

  it("combines search with subject and form filters", () => {
    renderHub();
    fireEvent.change(screen.getByLabelText("Search scholastic resources"), {
      target: { value: "physiology" },
    });
    fireEvent.change(screen.getByLabelText("Filter by form"), {
      target: { value: "Form 2" },
    });
    expect(
      screen.getByText(/No resources have been uploaded yet/i),
    ).toBeInTheDocument();
  });

  it("saving a resource to the vault persists to localStorage", () => {
    renderHub();
    fireEvent.click(screen.getAllByText("Save Offline")[0]);
    const stored = JSON.parse(
      localStorage.getItem("learnhub-scholastic-saved"),
    );
    expect(stored).toContain("r1");
    expect(screen.getAllByText("In Vault").length).toBeGreaterThan(0);
  });

  it("clearing the vault empties localStorage", () => {
    localStorage.setItem("learnhub-scholastic-saved", JSON.stringify(["r1"]));
    renderHub();
    fireEvent.click(screen.getByText("Offline Vault"));
    fireEvent.click(screen.getByText("Clear All Items"));
    expect(
      JSON.parse(localStorage.getItem("learnhub-scholastic-saved")),
    ).toEqual([]);
  });

  it("hides the review queue tab for non-admin users", () => {
    renderHub();
    expect(screen.queryByText("Review Queue")).not.toBeInTheDocument();
  });

  it("shows the review queue tab for admins and saves status changes", async () => {
    useAppStore.setState({ user: adminUser });
    listResourceReviewQueue.mockResolvedValue([{
      id: "rev-9",
      title: "New Paper",
      subject: "Biology",
      resourceType: "paper",
      reviewStatus: "pending",
      author: "T. Teacher",
      createdAt: "2024-01-01",
      fileSize: "2 MB",
      description: "Looks good.",
      image: "",
      fileName: "paper.pdf",
    }]);
    renderHub({ initialView: "review" });
    expect(await screen.findByText("New Paper")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Approve & Publish"));
    await waitFor(() => expect(updateResourceReview).toHaveBeenCalledWith("rev-9", "verified"));
  });

  it("adds a custom milestone and persists it", () => {
    renderHub();
    fireEvent.click(screen.getByText("Learning Progress"));
    fireEvent.click(screen.getByText("Add Target"));
    fireEvent.change(screen.getByPlaceholderText("Milestone name"), {
      target: { value: "Revise calculus" },
    });
    fireEvent.click(screen.getByText("Save Target"));
    const stored = JSON.parse(
      localStorage.getItem("learnhub-scholastic-milestones"),
    );
    expect(stored.some((item) => item.title === "Revise calculus")).toBe(true);
  });
});
