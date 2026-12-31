import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  IconBell,
  IconBook,
  IconChevronDown,
  IconLayoutDashboard,
  IconLogout,
  IconRefresh,
  IconSettings,
  IconShieldCheck,
  IconUpload,
  IconUser,
  IconFlag,
} from "@tabler/icons-react";
import apiClient from "../api/client";
import { fetchResourceFile, listResourceReviewQueue, updateResourceReview, listResourceReports, updateResourceReport, deleteResource, submitResource } from "../api/resources";
import { useAppStore } from "../store/useAppStore";
import { readStoredValue, writeStoredValue } from "../utils/storage";
import { updateLocalSessionUser } from "../auth/localAuth";
import { initials } from "../components/admin/AdminPanels";
import {
  AccountsPanel,
  AnalyticsPanel,
  ProfilePanel,
  ReportsPanel,
  SettingsPanel,
} from "../components/admin/AdminPanels";
import ReviewView from "../components/scholastic/ReviewView";
import ResourceFilePreview from "../components/ResourceFilePreview";
import logo from "../assets/learnhub-logo.png";
import "./AdminDashboard.css";

const emptyAnalytics = {
  totals: { users: 0, resources: 0, activeSessions: 0 },
  usersByRole: [],
  resourcesByType: [],
};
const defaultPreferences = {
  compactTables: false,
  confirmReportActions: true,
  showAccountsMetric: true,
  showResourcesMetric: true,
  showSessionsMetric: true,
  showReportsMetric: true,
  showUsersByRole: true,
  showResourcesByType: true,
  showRecentReports: true,
  showRecentAccounts: true,
};
const sections = [
  { id: "overview", label: "Overview", icon: IconLayoutDashboard },
  { id: "resources", label: "Resource reviews", icon: IconBook },
  { id: "access", label: "Access Management", icon: IconShieldCheck },
  { id: "reports", label: "Reports", icon: IconFlag },
  { id: "profile", label: "Profile", icon: IconUser },
  { id: "settings", label: "Settings", icon: IconSettings },
];

function getErrorMessage(error, fallback) {
  return error.error || error.message || fallback;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const user = useAppStore((state) => state.user);
  const logout = useAppStore((state) => state.logout);
  const updateUser = useAppStore((state) => state.updateUser);
  const showAction = useAppStore((state) => state.showAction);
  const [activeSection, setActiveSection] = useState("overview");
  const [analytics, setAnalytics] = useState(emptyAnalytics);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [accounts, setAccounts] = useState([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState("");
  const [accountActionId, setAccountActionId] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [accountRoleFilter, setAccountRoleFilter] = useState("all");
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [reportActionId, setReportActionId] = useState("");
  const [reportFilter, setReportFilter] = useState("pending");
  const [resourceReviews, setResourceReviews] = useState([]);
  const [resourceReviewsLoading, setResourceReviewsLoading] = useState(true);
  const [resourceReviewsError, setResourceReviewsError] = useState("");
  const [resourceReviewActionId, setResourceReviewActionId] = useState("");
  const [resourcePreview, setResourcePreview] = useState(null);
  const [resourcePreviewLoading, setResourcePreviewLoading] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({
    title: "",
    postType: "Book",
    subject: "",
    formLevel: "Form 4",
    description: "",
  });
  const [resourceReviewFilter, setResourceReviewFilter] = useState("Pending review");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const notificationsRef = useRef(null);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);
  const [preferences, setPreferences] = useState(() => ({
    ...defaultPreferences,
    ...readStoredValue(`learnhub-admin-preferences-${user?.id || "admin"}`, {}),
  }));

  useEffect(() => {
    setPreferences({
      ...defaultPreferences,
      ...readStoredValue(
        `learnhub-admin-preferences-${user?.id || "admin"}`,
        {},
      ),
    });
    setProfileForm({ name: user?.name || "", email: user?.email || "" });
  }, [user?.id, user?.name, user?.email]);

  useEffect(() => {
    const closeMenus = (event) => {
      if (event.type === "keydown" && event.key === "Escape") {
        setProfileMenuOpen(false);
        setNotificationsOpen(false);
      }
      if (event.type === "pointerdown") {
        if (!profileMenuRef.current?.contains(event.target))
          setProfileMenuOpen(false);
        if (!notificationsRef.current?.contains(event.target))
          setNotificationsOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeMenus);
    document.addEventListener("keydown", closeMenus);
    return () => {
      document.removeEventListener("pointerdown", closeMenus);
      document.removeEventListener("keydown", closeMenus);
    };
  }, []);

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get("/auth/admin/analytics");
      if (
        !data?.totals ||
        !Array.isArray(data.usersByRole) ||
        !Array.isArray(data.resourcesByType)
      ) {
        throw new Error(
          "The Learn Hub backend returned invalid analytics data.",
        );
      }
      setAnalytics(data);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load analytics."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError("");
    try {
      const { data } = await apiClient.get("/auth/users");
      if (!Array.isArray(data?.users))
        throw new Error("The Learn Hub backend returned invalid account data.");
      setAccounts(
        data.users.map((account) => ({
          ...account,
          isVerified: Boolean(account.isVerified),
        })),
      );
    } catch (loadError) {
      setAccountsError(getErrorMessage(loadError, "Unable to load accounts."));
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError("");
    try {
      const [{ data }, bookReports] = await Promise.all([apiClient.get("/social/reports"), listResourceReports()]);
      if (!Array.isArray(data?.reports))
        throw new Error("The Learn Hub backend returned invalid report data.");
      setReports([...data.reports, ...bookReports.map((report) => ({ ...report, id: report.id, category: report.reason, reporterName: report.reporter_name, reporterEmail: report.reporter_email, authorName: 'Learn Hub', postType: 'book', postContent: report.details || 'No additional details provided.', resourceTitle: report.resource_title, resourceId: report.resource_id, isResourceReport: true }))]);
    } catch (loadError) {
      setReportsError(getErrorMessage(loadError, "Unable to load reports."));
    } finally {
      setReportsLoading(false);
    }
  }, []);

  const loadResourceReviews = useCallback(async () => {
    setResourceReviewsLoading(true);
    setResourceReviewsError("");
    try {
      const items = await listResourceReviewQueue();
      setResourceReviews(
        items.map((item) => ({
          ...item,
          type: item.resourceType || item.type,
          author: item.author || item.contributorName || "Learn Hub contributor",
          date: item.submittedDate || item.createdAt || item.date || "",
          size: item.fileSize || "",
          image: item.image || "",
          comments: item.description || "No reviewer notes yet.",
          status:
            item.reviewStatus === "verified"
              ? "Verified"
              : item.reviewStatus === "rejected"
                ? "Rejected"
                : "Pending review",
        })),
      );
    } catch (loadError) {
      setResourceReviewsError(
        getErrorMessage(loadError, "Unable to load resource reviews."),
      );
    } finally {
      setResourceReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
    void loadAccounts();
    void loadReports();
    void loadResourceReviews();
  }, [loadAccounts, loadAnalytics, loadReports, loadResourceReviews]);

  const updateAccount = async (account, changes) => {
    setAccountActionId(account.id);
    setAccountsError("");
    try {
      const path = Object.prototype.hasOwnProperty.call(changes, "role")
        ? `/auth/users/${account.id}/role`
        : `/auth/users/${account.id}/verification`;
      const { data } = await apiClient.patch(path, changes);
      setAccounts((currentAccounts) =>
        currentAccounts.map((item) =>
          item.id === account.id
            ? {
                ...item,
                ...data.user,
                isVerified: Boolean(data.user.isVerified),
              }
            : item,
        ),
      );
    } catch (updateError) {
      setAccountsError(
        getErrorMessage(updateError, "Unable to update this account."),
      );
    } finally {
      setAccountActionId("");
    }
  };

  const updateReportStatus = async (report, status) => {
    const action =
      status === "reviewed"
        ? "mark this report as reviewed"
        : "dismiss this report";
    if (
      preferences.confirmReportActions &&
      !window.confirm(`Are you sure you want to ${action}?`)
    )
      return;
    setReportActionId(report.id);
    setReportsError("");
    try {
      const { data } = report.isResourceReport ? (await updateResourceReport(report.id, status), { data: { report: { ...report, status } } }) : await apiClient.patch(`/social/reports/${report.id}/status`, { status });
      setReports((currentReports) =>
        currentReports.map((item) =>
          item.id === report.id ? data.report : item,
        ),
      );
    } catch (updateError) {
      setReportsError(
        getErrorMessage(updateError, "Unable to update this report."),
      );
    } finally {
      setReportActionId("");
    }
  };

  const updateResourceReviewStatus = async (id, newStatus, title) => {
    setResourceReviewActionId(id);
    setResourceReviewsError("");
    const status =
      newStatus === "Verified"
        ? "verified"
        : newStatus === "Rejected"
          ? "rejected"
          : "pending";
    try {
      const updatedResource = await updateResourceReview(id, status);
      setResourceReviews((items) =>
        items.map((item) =>
          item.id === id ? { ...item, ...updatedResource, status: newStatus } : item,
        ),
      );
      showAction(`“${title}” marked as ${newStatus.toLowerCase()}.`);
    } catch (updateError) {
      setResourceReviewsError(
        getErrorMessage(updateError, "Unable to update this resource."),
      );
    } finally {
      setResourceReviewActionId("");
    }
  };

  const previewResource = async (resource) => {
    setResourcePreviewLoading(true);
    setResourceReviewsError("");
    try {
      const file = await fetchResourceFile(resource.id);
      const previewUrl = URL.createObjectURL(file);
      const previewType = file.type && file.type !== "application/octet-stream"
        ? file.type
        : resource.fileType;
      setResourcePreview({ ...resource, fileType: previewType, previewUrl });
    } catch (previewError) {
      setResourceReviewsError(
        getErrorMessage(previewError, "Unable to open this uploaded resource."),
      );
    } finally {
      setResourcePreviewLoading(false);
    }
  };

  const closeResourcePreview = () => {
    if (resourcePreview?.previewUrl) URL.revokeObjectURL(resourcePreview.previewUrl);
    setResourcePreview(null);
  };

  const removeReportedPost = async (report) => {
    if (!window.confirm(report.isResourceReport ? 'Remove this reported book from the shared library?' : 'Remove this post from Discover? The report will be marked reviewed.')) return;
    setReportActionId(report.id);
    setReportsError('');
    try {
      const { data } = report.isResourceReport ? (await deleteResource(report.resourceId), await updateResourceReport(report.id, 'reviewed'), { report: { ...report, status: 'reviewed', postStatus: 'removed' } }) : (await apiClient.patch(`/social/reports/${report.id}/remove-post`)).data;
      setReports((currentReports) => currentReports.map((item) => item.id === report.id ? data.report : item));
    } catch (removeError) {
      setReportsError(getErrorMessage(removeError, 'Unable to remove this post.'));
    } finally {
      setReportActionId('');
    }
  };

  const updatePreference = (key, value) => {
    const nextPreferences = { ...preferences, [key]: value };
    setPreferences(nextPreferences);
    writeStoredValue(
      `learnhub-admin-preferences-${user?.id || "admin"}`,
      nextPreferences,
    );
  };

  const saveAdminProfile = async (event) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError("");
    setProfileSaved(false);
    try {
      const { data } = await apiClient.patch("/auth/me/profile", {
        name: profileForm.name.trim(),
        email: profileForm.email.trim().toLowerCase(),
      });
      updateLocalSessionUser(data.user);
      updateUser(data.user);
      setProfileForm({ name: data.user.name, email: data.user.email });
      setProfileSaved(true);
    } catch (saveError) {
      setProfileError(
        getErrorMessage(saveError, "Unable to save your profile."),
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/admin/login", { replace: true });
  };

  const pendingReports = reports.filter(
    (report) => report.status === "pending",
  );
  const pendingResourceReviewCount = resourceReviews.filter(
    (resource) => resource.status === "Pending review",
  ).length;
  const latestPendingReports = pendingReports.slice(0, 4);
  const recentReports = [...reports]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 4);
  const recentAccounts = [...accounts]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 4);
  const visibleReports =
    reportFilter === "all"
      ? reports
      : reports.filter((report) => report.status === reportFilter);
  const filteredAccounts = accounts.filter((account) => {
    const matchesRole =
      accountRoleFilter === "all" || account.role === accountRoleFilter;
    const searchTerm = accountSearch.trim().toLowerCase();
    const matchesSearch =
      !searchTerm ||
      account.name.toLowerCase().includes(searchTerm) ||
      account.email.toLowerCase().includes(searchTerm);
    return matchesRole && matchesSearch;
  });
  const activeTitle =
    sections.find((section) => section.id === activeSection)?.label ||
    "Overview";
  const adminInitials = initials(user?.name);

  return (
    <div className="admin-dashboard">
      <aside className="admin-sidebar">
        <a
          className="admin-brand"
          href="/admin"
          onClick={(event) => {
            event.preventDefault();
            setActiveSection("overview");
          }}
        >
          <img src={logo} alt="" />
          <span>
            <strong>Learn Hub</strong>
            <small>ADMIN WORKSPACE</small>
          </span>
        </a>
        <p className="admin-sidebar-label">Workspace</p>
        <nav className="admin-nav" aria-label="Admin dashboard navigation">
          {sections.map(({ id, label, icon: SectionIcon }) => (
            <button
              type="button"
              key={id}
              className={`admin-nav-item ${activeSection === id ? "active" : ""}`}
              aria-current={activeSection === id ? "page" : undefined}
              onClick={() => setActiveSection(id)}
            >
              <SectionIcon size={19} />
              <span>{label}</span>
              {id === "reports" && pendingReports.length > 0 && (
                <span className="admin-nav-count">{pendingReports.length}</span>
              )}
              {id === "resources" && pendingResourceReviewCount > 0 && (
                <span className="admin-nav-count">{pendingResourceReviewCount}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <span className="admin-security-icon">
            <IconShieldCheck size={18} />
          </span>
          <div>
            <strong>Protected workspace</strong>
            <small>Admin access only</small>
          </div>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-header-title">
            <h1>Dashboard</h1>
          </div>
          <div className="admin-topbar-actions">
            <div className="admin-menu-anchor" ref={profileMenuRef}>
              <button
                type="button"
                className="admin-profile-shortcut"
                aria-expanded={profileMenuOpen}
                aria-haspopup="dialog"
                aria-label="Open admin profile"
                onClick={() => {
                  setProfileMenuOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
              >
                <span className="admin-mini-avatar">{adminInitials}</span>
                <span>{user?.name || "Admin"}</span>
                <IconChevronDown size={15} />
              </button>
              {profileMenuOpen && (
                <div
                  className="admin-header-popover admin-account-popover"
                  role="dialog"
                  aria-label="Admin account menu"
                >
                  <div className="admin-popover-identity">
                    <span className="admin-mini-avatar">{adminInitials}</span>
                    <span>
                      <strong>{user?.name || "Admin"}</strong>
                      <small>{user?.email || "Administrator account"}</small>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection("profile");
                      setProfileMenuOpen(false);
                    }}
                  >
                    <IconUser size={16} /> Profile settings
                  </button>
                  <button
                    type="button"
                    className="admin-popover-signout"
                    onClick={handleLogout}
                  >
                    <IconLogout size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
            <div className="admin-menu-anchor" ref={notificationsRef}>
              <button
                type="button"
                className="admin-notification-button"
                aria-label={`Notifications, ${pendingReports.length} pending`}
                aria-expanded={notificationsOpen}
                aria-haspopup="true"
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setProfileMenuOpen(false);
                }}
              >
                <IconBell size={20} />
                <span className="admin-visually-hidden">Notifications</span>
                {pendingReports.length > 0 && (
                  <span className="admin-notification-count">
                    {pendingReports.length > 99 ? "99+" : pendingReports.length}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div
                  className="admin-header-popover admin-notifications-popover"
                  role="dialog"
                  aria-label="Admin notifications"
                >
                  <div className="admin-notifications-heading">
                    <strong>Notifications</strong>
                    <span>{pendingReports.length} pending</span>
                  </div>
                  {reportsLoading ? (
                    <p className="admin-popover-empty" role="status">
                      Loading notifications…
                    </p>
                  ) : latestPendingReports.length ? (
                    <>
                      <div className="admin-notification-list">
                        {latestPendingReports.map((report) => (
                          <div
                            className="admin-notification-item"
                            key={report.id}
                          >
                            <span className="admin-notification-dot" />
                            <span>
                              <strong>New report</strong>
                              <small>
                                {report.reporterName} reported a{" "}
                                {report.postType} post: “{report.postContent}”
                              </small>
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="admin-notifications-link"
                        onClick={() => {
                          setReportFilter("pending");
                          setActiveSection("reports");
                          setNotificationsOpen(false);
                        }}
                      >
                        Review pending reports
                      </button>
                    </>
                  ) : (
                    <p className="admin-popover-empty">You’re all caught up.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="admin-content">
          <div className="admin-page-heading">
            <div>
              <span className="admin-kicker">
                {activeSection === "overview"
                  ? "Platform overview"
                  : "Admin workspace"}
              </span>
              <h2>
                {activeSection === "overview"
                  ? "Good to see you, " + (user?.name || "Admin")
                  : activeTitle}
              </h2>
              <p>
                {activeSection === "overview"
                  ? "Monitor Learn Hub activity and manage your community."
                  : activeSection === "access"
                    ? "Manage account roles and permissions."
                    : activeSection === "reports"
                      ? "Review and manage reports from the learning community."
                        : activeSection === "resources"
                          ? "Review uploaded resources and approve submissions for publication."
                      : activeSection === "profile"
                        ? "Your administrator account details and access."
                        : "Make the admin workspace work the way you prefer."}
              </p>
            </div>
            {activeSection === "resources" && (
              <button
                type="button"
                className="admin-dashboard-button refresh-button"
                onClick={() => {
                  setUploadError("");
                  setIsUploadOpen(true);
                }}
              >
                <IconUpload size={16} />
                <span>Upload resource</span>
              </button>
            )}
            {activeSection === "overview" && (
              <button
                type="button"
                className="admin-dashboard-button refresh-button"
                onClick={() => {
                  void loadAnalytics();
                  void loadAccounts();
                  void loadReports();
                  void loadResourceReviews();
                }}
                disabled={isLoading || accountsLoading || reportsLoading || resourceReviewsLoading}
              >
                <IconRefresh size={17} /> Refresh data
              </button>
            )}
            {activeSection === "resources" && (
              <button
                type="button"
                className="admin-dashboard-button refresh-button"
                onClick={() => void loadResourceReviews()}
                disabled={resourceReviewsLoading}
              >
                <IconRefresh size={17} /> Refresh queue
              </button>
            )}
          </div>
          <div className="admin-page-transition" key={activeSection}>
            {activeSection === "resources" && (
              <button
                type="button"
                className="admin-dashboard-button refresh-button"
                onClick={() => {
                  setUploadError("");
                  setIsUploadOpen(true);
                }}
              >
                <IconUpload size={16} />
                <span>Upload resource</span>
              </button>
            )}
            {activeSection === "overview" && (
              <AnalyticsPanel
                error={error}
                isLoading={isLoading}
                analytics={analytics}
                preferences={preferences}
                reportsLoading={reportsLoading}
                pendingReports={pendingReports.length}
                recentReports={recentReports}
                accountsLoading={accountsLoading}
                accountsError={accountsError}
                recentAccounts={recentAccounts}
                onViewAllReports={() => {
                  setReportFilter("all");
                  setActiveSection("reports");
                }}
                onViewAllAccounts={() => setActiveSection("access")}
              />
            )}
            {activeSection === "access" && (
              <AccountsPanel
                accounts={accounts}
                accountsLoading={accountsLoading}
                accountsError={accountsError}
                filteredAccounts={filteredAccounts}
                accountSearch={accountSearch}
                onAccountSearchChange={setAccountSearch}
                accountRoleFilter={accountRoleFilter}
                onAccountRoleFilterChange={setAccountRoleFilter}
                accountActionId={accountActionId}
                user={user}
                preferences={preferences}
                updateAccount={updateAccount}
              />
            )}
            {activeSection === "reports" && (
              <ReportsPanel
                pendingReports={pendingReports.length}
                reportFilter={reportFilter}
                onReportFilterChange={setReportFilter}
                reportsError={reportsError}
                reportsLoading={reportsLoading}
                visibleReports={visibleReports}
                reportActionId={reportActionId}
                updateReportStatus={updateReportStatus}
                removeReportedPost={removeReportedPost}
              />
            )}
            {activeSection === "resources" && (
              <>
                {resourceReviewsError && (
                  <p className="admin-dashboard-error" role="alert">
                    {resourceReviewsError}
                  </p>
                )}
                {resourceReviewsLoading ? (
                  <p className="admin-dashboard-status" role="status">
                    Loading resource submissions…
                  </p>
                ) : (
                  <ReviewView
                    reviewQueue={resourceReviews}
                    reviewFilter={resourceReviewFilter}
                    onFilterChange={setResourceReviewFilter}
                    onReviewStatus={(id, status, title) =>
                      void updateResourceReviewStatus(id, status, title)
                    }
                    onAction={showAction}
                    busyId={resourceReviewActionId}
                    onPreview={previewResource}
                    previewLoading={resourcePreviewLoading}
                  />
                )}
              </>
            )}
            {activeSection === "profile" && (
              <ProfilePanel
                user={user}
                profileForm={profileForm}
                onProfileFormChange={(key, value) =>
                  setProfileForm((current) => ({ ...current, [key]: value }))
                }
                saveAdminProfile={saveAdminProfile}
                profileError={profileError}
                profileSaved={profileSaved}
                profileSaving={profileSaving}
              />
            )}
            {activeSection === "settings" && (
              <SettingsPanel
                preferences={preferences}
                updatePreference={updatePreference}
              />
            )}
          </div>
        </div>
      </main>
      {resourcePreview && (
        <div
          className="resource-preview-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeResourcePreview();
          }}
        >
          <section
            className="resource-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resource-preview-title"
          >
            <header className="resource-preview-header">
              <div>
                <span className="eyebrow">Uploaded resource</span>
                <h2 id="resource-preview-title">{resourcePreview.title}</h2>
                <p>{resourcePreview.fileName || "Resource preview"}</p>
              </div>
              <button type="button" className="resource-preview-close" aria-label="Close preview" onClick={closeResourcePreview}>×</button>
            </header>
            <ResourceFilePreview resource={resourcePreview} />
          </section>
        </div>
      )}
      {isUploadOpen && (
        <div
          className="resource-preview-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isUploading) {
              setIsUploadOpen(false);
            }
          }}
        >
          <section
            className="resource-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-upload-title"
          >
            <header className="resource-preview-header">
              <div>
                <span className="eyebrow">Admin upload</span>
                <h2 id="admin-upload-title">Upload resource</h2>
                <p>Publish a book, past paper, notes, or video directly.</p>
              </div>
              <button
                type="button"
                className="resource-preview-close"
                aria-label="Close upload modal"
                onClick={() => !isUploading && setIsUploadOpen(false)}
              >
                ×
              </button>
            </header>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                setUploadError("");
                setIsUploading(true);
                try {
                  await submitResource({
                    userId: user?.id,
                    postType: uploadForm.postType,
                    values: {
                      title: uploadForm.title,
                      subject: uploadForm.subject,
                      formLevel: uploadForm.formLevel,
                      description: uploadForm.description,
                    },
                    file: uploadFile,
                  });
                  setIsUploadOpen(false);
                  setUploadFile(null);
                  setUploadForm({
                    title: "",
                    postType: "Book",
                    subject: "",
                    formLevel: "Form 4",
                    description: "",
                  });
                  void loadResourceReviews();
                  void loadAnalytics();
                } catch (err) {
                  setUploadError(err.message || "Unable to upload resource.");
                } finally {
                  setIsUploading(false);
                }
              }}
              style={{ display: "grid", gap: "12px", padding: "16px 0" }}
            >
              <label style={{ display: "grid", gap: "4px" }}>
                <span>Title</span>
                <input
                  type="text"
                  required
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. MSCE Biology Notes"
                />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <label style={{ display: "grid", gap: "4px" }}>
                  <span>Type</span>
                  <select
                    value={uploadForm.postType}
                    onChange={(e) => setUploadForm((prev) => ({ ...prev, postType: e.target.value }))}
                  >
                    <option value="Book">Book</option>
                    <option value="Past Paper">Past Paper</option>
                    <option value="Notes">Notes</option>
                    <option value="Video">Video</option>
                  </select>
                </label>
                <label style={{ display: "grid", gap: "4px" }}>
                  <span>Form / Class</span>
                  <select
                    value={uploadForm.formLevel}
                    onChange={(e) => setUploadForm((prev) => ({ ...prev, formLevel: e.target.value }))}
                  >
                    <option value="Form 1">Form 1</option>
                    <option value="Form 2">Form 2</option>
                    <option value="Form 3">Form 3</option>
                    <option value="Form 4">Form 4</option>
                  </select>
                </label>
              </div>
              <label style={{ display: "grid", gap: "4px" }}>
                <span>Subject</span>
                <input
                  type="text"
                  required
                  value={uploadForm.subject}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, subject: e.target.value }))}
                  placeholder="e.g. Biology"
                />
              </label>
              <label style={{ display: "grid", gap: "4px" }}>
                <span>Description</span>
                <textarea
                  rows={3}
                  value={uploadForm.description}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Brief summary of this resource"
                />
              </label>
              <label style={{ display: "grid", gap: "4px" }}>
                <span>File (PDF, DOCX, or Video)</span>
                <input
                  type="file"
                  required
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                />
              </label>
              {uploadError && (
                <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{uploadError}</p>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button
                  type="button"
                  className="admin-dashboard-button"
                  onClick={() => setIsUploadOpen(false)}
                  disabled={isUploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-dashboard-button refresh-button"
                  disabled={isUploading}
                >
                  {isUploading ? "Uploading..." : "Upload resource"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {resourcePreviewLoading && (
        <div className="resource-preview-loading" role="status">Loading uploaded resource…</div>
      )}
    </div>
  );
}
