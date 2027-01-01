import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import FileDropzone from "../components/FileDropzone";
import { IconCheck } from "@tabler/icons-react";
export default function PublisherStudioPage({ onNavigate, onAction, onSubmitResource, publisherName = "" }) {
  const [postType, setPostType] = useState("book");
  const [step, setStep] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [submittedReviewStatus, setSubmittedReviewStatus] = useState(null);
  const [uploadFile, setUploadFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { register, handleSubmit, setValue, watch, reset } = useForm({
    defaultValues: { type: "book", form: "", publisher: publisherName },
  });
  const formData = watch();

  const typeName =
    postType === "book"
      ? "Book"
      : postType === "paper"
        ? "Past paper"
        : "Video lesson";
  const stepSets = {
    book: [
      {
        title: "Choose resource type",
        fields: [
          { key: "type", label: "What do you want to post?", kind: "type" },
        ],
      },
      {
        title: "Basic information",
        fields: [
          {
            key: "title",
            label: "Book title",
            placeholder: "Enter the book title",
          },
          { key: "subject", label: "Subject or department", kind: "subject" },
          { key: "form", label: "Class or Form", kind: "form" },
        ],
      },
      {
        title: "Book details",
        fields: [
          { key: "author", label: "Author", placeholder: "Author name" },
          {
            key: "publisher",
            label: "Publisher (your profile)",
          },
        ],
      },
      {
        title: "Description and file",
        fields: [
          {
            key: "description",
            label: "Description",
            kind: "textarea",
            placeholder: "Describe what learners will find in this book",
          },
          {
            key: "file",
            label: "Book file",
            kind: "file",
            accept: ".pdf,.epub,.doc,.docx",
          },
        ],
      },
    ],
    paper: [
      {
        title: "Choose resource type",
        fields: [
          { key: "type", label: "What do you want to post?", kind: "type" },
        ],
      },
      {
        title: "Basic information",
        fields: [
          {
            key: "title",
            label: "Paper title",
            placeholder: "Enter the paper title",
          },
          { key: "subject", label: "Subject or department", kind: "subject" },
          { key: "form", label: "Class or Form", kind: "form" },
        ],
      },
      {
        title: "Exam details",
        fields: [
          {
            key: "board",
            label: "Exam board",
            placeholder: "e.g. MANEB or Cambridge",
          },
          {
            key: "year",
            label: "Exam year",
            kind: "number",
            placeholder: "2026",
          },
        ],
      },
      {
        title: "Description and file",
        fields: [
          {
            key: "description",
            label: "Description",
            kind: "textarea",
            placeholder: "Describe what learners will find in this paper",
          },
          {
            key: "file",
            label: "Paper file",
            kind: "file",
            accept: ".pdf,.doc,.docx",
          },
        ],
      },
    ],
    video: [
      {
        title: "Choose resource type",
        fields: [
          { key: "type", label: "What do you want to post?", kind: "type" },
        ],
      },
      {
        title: "Basic information",
        fields: [
          {
            key: "title",
            label: "Video title",
            placeholder: "Enter the video title",
          },
          { key: "subject", label: "Subject or department", kind: "subject" },
          { key: "form", label: "Class or Form", kind: "form" },
        ],
      },
      {
        title: "Lesson details and video file",
        fields: [
          {
            key: "instructor",
            label: "Instructor",
            placeholder: "Instructor name",
          },
          {
            key: "duration",
            label: "Duration",
            placeholder: "e.g. 45 minutes",
          },
          { key: "file", label: "Video file", kind: "file", accept: "video/*" },
          {
            key: "description",
            label: "Description",
            kind: "textarea",
            placeholder: "Describe what learners will learn in this video",
          },
        ],
      },
    ],
  };
  const steps = stepSets[postType];
  const currentStep = steps[step];

  const updateField = (key, value) =>
    setValue(key, value, { shouldDirty: true });
  const handleFile = (key, file) => {
    if (!file) return;
    const extension = file.name.toLowerCase().split(".").pop();
    const allowedExtensions =
      postType === "video"
        ? ["mp4", "webm", "mov", "avi", "mkv"]
        : postType === "paper"
          ? ["pdf", "doc", "docx"]
          : ["pdf", "epub", "doc", "docx"];
    const isVideo =
      postType === "video" &&
      !file.type.startsWith("image/") &&
      (file.type.startsWith("video/") || allowedExtensions.includes(extension));
    const isDocument =
      postType !== "video" &&
      allowedExtensions.includes(extension) &&
      !file.type.startsWith("image/");
    if (!isVideo && !isDocument) {
      onAction(
        `That file type is not allowed for a ${postType}. Images cannot be uploaded.`,
      );
      return;
    }
    setUploadFile(file);
    updateField(key, file.name);
  };
  const changeType = (event) => {
    setPostType(event.target.value);
    setStep(0);
    setUploadFile(null);
    reset({ type: event.target.value, form: "", publisher: publisherName });
  };

  const nextStep = async (data) => {
    const fields = currentStep.fields.filter((field) => field.key !== "type");
    const schema = z.object(
      Object.fromEntries(
        fields.map((field) => [
          field.key,
          z.string().trim().min(1, `${field.label} is required`),
        ]),
      ),
    );
    const result = schema.safeParse(data);
    if (!result.success) {
      onAction(result.error.issues[0]?.message || "Please complete this step.");
      return;
    }
    if (step < steps.length - 1) setStep(step + 1);
    else {
      setIsSubmitting(true);
      try {
        const result = await onSubmitResource({
          postType,
          values: data,
          file: uploadFile,
        });
        onAction(
          result?.reviewStatus === "pending"
            ? "Resource submitted for Admin review."
            : "Resource published to the repository.",
        );
        setSubmittedReviewStatus(result?.reviewStatus || "verified");
        setSubmitted(true);
      } catch (error) {
        onAction(
          error?.error ||
            error?.message ||
            "Unable to submit this resource. Please try again.",
        );
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const renderField = (field) => {
    if (field.key === "publisher")
      return (
        <input
          {...register(field.key)}
          type="text"
          value={publisherName}
          readOnly
          aria-readonly="true"
        />
      );
    if (field.kind === "type")
      return (
        <select {...register("type")} value={postType} onChange={changeType}>
          <option value="book">Book</option>
          <option value="paper">Past paper</option>
          <option value="video">Video lesson</option>
        </select>
      );
    if (field.kind === "subject")
      return (
        <select {...register(field.key)} defaultValue="">
          <option value="">Choose a subject</option>
          <option>Science</option>
          <option>Mathematics</option>
          <option>Languages</option>
          <option>Humanities</option>
          <option>Business</option>
        </select>
      );
    if (field.kind === "form")
      return (
        <select {...register(field.key)} defaultValue="">
          <option value="">Choose a class or Form</option>
          {["Form 1", "Form 2", "Form 3", "Form 4"].map((form) => (
            <option key={form} value={form}>{form}</option>
          ))}
        </select>
      );
    if (field.kind === "textarea")
      return (
        <textarea {...register(field.key)} placeholder={field.placeholder} />
      );
    if (field.kind === "file")
      return (
        <FileDropzone
          fileName={formData[field.key]}
          onFile={(file) => handleFile(field.key, file)}
          disabled={isSubmitting}
          accept={{
            [field.accept.includes("video") ? "video/*" : "application/*"]: [],
          }}
        />
      );
    return (
      <input
        {...register(field.key)}
        type={field.kind || "text"}
        placeholder={field.placeholder}
      />
    );
  };

  return (
    <div className="product-page resource-detail-page publish-book-page">
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Post a resource</h1>
          </div>
        </div>
      </header>
      <div
        className="publish-book-background publish-book-background-top"
        aria-hidden="true"
      />
      <div
        className="publish-book-background publish-book-background-bottom"
        aria-hidden="true"
      />
      <main className="resource-detail-content">
        <div className="publish-layout">
          <section className="book-info-card publish-book-card">
            <span className="eyebrow">Publisher Studio</span>
            <h2>
              {submitted
                ? `${typeName} submitted`
                : "Share a resource with Learn Hub"}
            </h2>
            <p>
              {submitted
                ? submittedReviewStatus === "pending"
                  ? "Your resource has been submitted for Admin review."
                  : "Your resource is available on Home and in your library."
                : "Complete each step to provide the information learners need."}
            </p>
            {submitted ? (
              <div className="publish-success">
                <span className="publish-success-icon">
                  <IconCheck size={18} />
                </span>
                <strong>Thanks for contributing to Learn Hub.</strong>
                <small>
                  {submittedReviewStatus === "pending"
                    ? "It will appear on Home and in your library once approved."
                    : "Your resource is saved and available immediately."}
                </small>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    setSubmitted(false);
                    setSubmittedReviewStatus(null);
                    setStep(0);
                    setUploadFile(null);
                    reset({ type: postType, form: "", publisher: publisherName });
                  }}
                >
                  Post another resource
                </button>
              </div>
            ) : (
              <form
                className="publish-book-form"
                onSubmit={handleSubmit(nextStep)}
              >
                <div
                  className="publish-step-progress"
                  aria-label={`Step ${step + 1} of ${steps.length}`}
                >
                  {steps.map((item, index) => (
                    <div
                      key={item.title}
                      className={`publish-step-indicator ${index <= step ? "is-current" : ""}`}
                    >
                      <span>{index + 1}</span>
                      <small>{item.title}</small>
                    </div>
                  ))}
                </div>
                <div className="publish-step-card">
                  <span className="eyebrow">
                    Step {step + 1} of {steps.length}
                  </span>
                  <h3>{currentStep.title}</h3>
                  {currentStep.fields.map((field) => (
                    <label key={field.key}>
                      {field.label}
                      {renderField(field)}
                    </label>
                  ))}
                </div>
                <div className="publish-book-actions">
                  <button
                    type="button"
                    className="outline-button"
                    disabled={isSubmitting}
                    onClick={() =>
                      step === 0 ? onNavigate("home") : setStep(step - 1)
                    }
                  >
                    {step === 0 ? "Cancel" : "Back"}
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={isSubmitting}
                  >
                    {isSubmitting
                      ? "Submittingâ€¦"
                      : step === steps.length - 1
                        ? `Submit ${postType}`
                        : "Continue"}
                  </button>
                </div>
              </form>
            )}
          </section>
          <aside className="publish-help-card">
            <span className="eyebrow">Upload guide</span>
            <h3>Prepare your resource</h3>
            <p>Follow these quick tips before you submit.</p>
            <div className="publish-help-item">
              <strong>Book</strong>
              <span>
                Upload a clear PDF, EPUB, DOC, or DOCX file. Include the author
                and publisher details.
              </span>
            </div>
            <div className="publish-help-item">
              <strong>Past paper</strong>
              <span>
                Upload a PDF, DOC, or DOCX file and include the exam board and
                year.
              </span>
            </div>
            <div className="publish-help-item">
              <strong>Video lesson</strong>
              <span>
                Upload an MP4, WebM, MOV, AVI, or MKV file with the instructor
                and duration.
              </span>
            </div>
            <div className="publish-help-note">
              <IconCheck size={14} /> Images are not accepted.
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
