import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BrowserRouter,
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Document as PdfDocument, Page as PdfPage, pdfjs } from "react-pdf";
import LearnHubAssistant from "./components/LearnHubAssistant";
import ResourceSearch from "./components/ResourceSearch";
import {
  IconHome,
  IconVideo,
  IconUserCheck,
  IconSearch,
  IconBell,
  IconCompass,
  IconBook,
  IconUser,
  IconSettings,
  IconPhoto,
  IconFileText,
  IconThumbUp,
  IconMessageCircle,
  IconRepeat,
  IconTrendingUp,
  IconBolt,
  IconTarget,
  IconStarFilled,
  IconDownload,
  IconBuildingStore,
  IconUsers,
  IconChevronRight,
  IconCheck,
  IconShieldCheck,
  IconMail,
  IconSchool,
  IconLock,
  IconPalette,
  IconEye,
  IconLogout,
  IconEdit,
  IconMessageCircle2,
  IconBook2,
  IconFolder,
  IconQuestionMark,
  IconAward,
  IconAdjustments,
  IconMenu2,
  IconX,
  IconPlayerPlay,
  IconPlayerPause,
  IconRewindBackward10,
  IconRewindForward10,
  IconVolume,
  IconVolumeOff,
  IconArrowsMaximize,
  IconArrowsMinimize,
} from "@tabler/icons-react";
import "./App.css";
import logo from "./assets/learnhub-logo.png";
import { useLocalStorageState } from "./hooks/useLocalStorageState";
import { useDialogAccessibility } from "./hooks/useDialogAccessibility";
import { useSetStorageState } from "./hooks/useSetStorageState";
import { useAppNavigation } from "./hooks/useAppNavigation";
import SettingToggle from "./components/SettingToggle";
import { readStoredValue, writeStoredValue } from "./utils/storage";
import { getResourceFile, saveResourceFile } from "./utils/resourceFileStore";
import { compressImageFile } from "./utils/image";
import { renderAsync as renderDocx } from "docx-preview";
import ScholasticHub from "./components/ScholasticHub";
import EventsPanel from "./components/EventsPanel";
import MobileCommentSheet from "./components/MobileCommentSheet";
import FileDropzone from "./components/FileDropzone";
import BookQuestionsPanel from "./components/BookQuestionsPanel";
import BookStudentRating from "./components/BookStudentRating";
import { useAppStore } from "./store/useAppStore";
import AuthPage from "./pages/AuthPage";
import Login from "./pages/Login";
import {
  readLocalProfile,
  refreshLocalSession,
  requestPasswordReset,
  saveLocalProfile,
} from "./auth/localAuth";
import { formatDate } from "./utils/date";
import {
  deleteResource,
  fetchResourceFile,
  listResources,
  submitResource,
  listMyLibrary,
  listMyCollections,
  deleteResourceCollection,
  setCollectionResource,
  getPublisherOverview,
  listMyReadingProgress,
  setSavedResource,
  saveReadingProgress,
} from "./api/resources";
import {
  listMyActivity,
  listMyBookQuestions,
  updateMyProfile,
} from "./api/profile";
import { acknowledgeEventReminder, getDueEventReminders } from "./api/events";
import { listNotifications } from "./api/notifications";
import apiClient, { searchResources } from "./api/client";
import { recommendResources } from "./utils/recommendations";
import {
  createThumbnailPlaceholder,
  findContentThumbnail,
} from "./utils/contentThumbnails";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
} from "./utils/settingsPreferences";
import { hasRole } from "./utils/roles";
import CompleteProfile from "./pages/CompleteProfile";
import AdminDashboard from "./pages/AdminDashboard";
import PasswordReset from "./pages/PasswordReset";
import Register from "./pages/Register";
import {
  createSocialComment,
  createSocialPost,
  deleteSocialComment,
  deleteSocialPost,
  hideSocialPost,
  loadSocialFeed,
  reportSocialPost,
  listSuggestedTeachers,
  setSocialCommentReaction,
  setSocialFollow,
  setSocialReaction,
  updateSocialComment,
  updateSocialPost,
} from "./api/social";

function ContentThumbnail({
  image,
  alt,
  sourceUrl,
  credit,
  license,
  className,
}) {
  return (
    <>
      <img className={className} src={image} alt={alt} />
      {sourceUrl && (
        <a
          className="thumbnail-credit"
          href={sourceUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Image credit: ${credit || "Wikimedia Commons"}${license ? `, ${license}` : ""}`}
          title={`${credit || "Wikimedia Commons"}${license ? ` · ${license}` : ""}`}
        >
          {credit || "Image source"}
          {license ? ` · ${license}` : ""}
        </a>
      )}
    </>
  );
}

pdfjs.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL || ""}/pdf.worker.min.mjs`;

const libraryItems = [];
const savedResources = [];
const savedVideos = [];
const readingActivity = [];
const resourceHistory = [];
const continueReading = [];
const recommendations = [];
const pastPapers = [];
const schoolUploads = [];
const followedSchools = [];
const popularResources = [];
const recentlyAdded = [];
const departmentResources = [];
const settingsSections = [
  ["account", "Account", "Identity, contact details, and password", IconUser],
  [
    "membership",
    "School and membership",
    "School, class, and department",
    IconSchool,
  ],
  [
    "notifications",
    "Notifications",
    "School, questions, and new materials",
    IconBell,
  ],
  [
    "library",
    "Library and downloads",
    "Views, history, and offline files",
    IconBook2,
  ],
  [
    "recommendations",
    "Recommendations",
    "Personalization and discovery",
    IconCompass,
  ],
  [
    "privacy",
    "Privacy and visibility",
    "Profile and activity controls",
    IconEye,
  ],
  [
    "appearance",
    "Appearance and accessibility",
    "Theme, layout, and reading comfort",
    IconPalette,
  ],
  [
    "security",
    "Security",
    "Sessions, verification, and recovery",
    IconShieldCheck,
  ],
  [
    "help",
    "Help and feedback",
    "Support, policies, and feedback",
    IconMessageCircle2,
  ],
  [
    "about",
    "About Learn Hub",
    "Version, licenses, and acknowledgements",
    IconAward,
  ],
];

const roleCapabilities = {
  Student: [
    "Post questions and image posts in Discover",
    "Rate books and ask questions about books",
    "Like, comment on, and share Discover posts",
    "Download learning resources",
    "View other profiles without editing them",
  ],
  Teacher: [
    "Publish learning resources to Home",
    "Answer student questions about books",
    "Like, comment on, and share Discover posts",
    "Be followed by other users",
    "View other profiles without editing them",
  ],
  Admin: [
    "Review submitted post reports",
    "Manage user accounts",
    "Verify Teacher accounts",
    "View platform analytics",
  ],
};

const resourceCatalog = [];

const resourceByTitle = (title) =>
  continueReading.find((resource) => resource.title === title) ||
  resourceCatalog.find((resource) => resource.title === title) || {
    id: `resource-${title}`,
    title,
    resourceType: "book",
    author: "",
    meta: "",
    image: "",
  };

const resourceKey = (resource) => String(resource.id || resource.title);
const defaultCurrentUser = {
  id: "",
  name: "",
  initials: "",
  role: "",
  school: "",
};
const isCloudBackendEnabled = true;
const resourceReturnDestination = (page) =>
  page === "library" ? "library" : "home";
const isCloudResourceId = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
const isOwnedByUser = (item, userId) =>
  Boolean(userId && (item.authorId || item.author_id) === userId);

function HeaderActions({
  onNavigate = () => {},
  onAction = () => {},
  user,
  onOpenSearch,
  isSearchOpen = false,
}) {
  const navigate = useNavigate();
  const logout = useAppStore((state) => state.logout);
  const authenticatedUser = useAppStore((state) => state.user);
  const isAuthenticated = useAppStore((state) => state.isAuthenticated);
  const showGlobalAction = useAppStore((state) => state.showAction);
  const handleLogout = async () => {
    logout();
    showGlobalAction("You have been logged out.");
    navigate("/login");
    setProfileOpen(false);
  };
  const headerActionsRef = useRef(null);
  const storedProfile = authenticatedUser?.id
    ? readLocalProfile(authenticatedUser.id)
    : {};
  const accountUser = {
    ...defaultCurrentUser,
    ...storedProfile,
    ...authenticatedUser,
    ...user,
  };
  const accountName = accountUser.name || "Guest";
  const accountInitials =
    accountUser.initials ||
    accountName
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 3) ||
    "G";
  const profileImage = accountUser.image;
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notifications = useAppStore((state) => state.notifications);
  const clearNotifications = useAppStore((state) => state.clearNotifications);
  const removeNotification = useAppStore((state) => state.removeNotification);
  const unreadCount = notifications.length;

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        headerActionsRef.current &&
        !headerActionsRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
        setNotificationsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    return () =>
      document.removeEventListener("pointerdown", handleOutsideClick);
  }, []);

  const toggleProfile = () => {
    setProfileOpen(!profileOpen);
    setNotificationsOpen(false);
  };

  const toggleNotifications = () => {
    if (window.matchMedia("(max-width: 650px)").matches) {
      setProfileOpen(false);
      setNotificationsOpen(false);
      onNavigate("notifications");
      return;
    }
    setNotificationsOpen(!notificationsOpen);
    setProfileOpen(false);
  };

  return (
    <div className="user-actions" ref={headerActionsRef}>
      <button
        type="button"
        className="mobile-global-menu-trigger"
        aria-label="Open Scholastic Hub menu"
        onClick={() =>
          window.dispatchEvent(new Event("open-mobile-scholastic-menu"))
        }
      >
        <IconMenu2 size={20} />
      </button>
      <div className="header-profile-menu">
        <button
          type="button"
          className="header-profile-trigger"
          aria-label="Account menu"
          aria-expanded={profileOpen}
          onClick={toggleProfile}
        >
          {profileImage ? (
            <img
              className="user-avatar header-user-image"
              src={profileImage}
              alt={`${accountName} profile`}
            />
          ) : (
            <span className="user-avatar">{accountInitials}</span>
          )}
          <span className="user-name">{accountName}</span>
        </button>
        {profileOpen && (
          <div className="header-popover profile-popover">
            <div className="popover-identity">
              {profileImage ? (
                <img
                  className="user-avatar header-user-image"
                  src={profileImage}
                  alt={`${accountName} profile`}
                />
              ) : (
                <span className="user-avatar">{accountInitials}</span>
              )}
              <span>
                <strong>{accountName}</strong>
                <small>{accountUser.role}</small>
              </span>
            </div>
            <div className="popover-links">
              <a
                href="#profile"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate("profile");
                  setProfileOpen(false);
                }}
              >
                View profile
              </a>
              <a
                href="#library"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate("library");
                  setProfileOpen(false);
                }}
              >
                My library
              </a>
              <a
                href="#settings"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate("settings");
                  setProfileOpen(false);
                }}
              >
                Settings
              </a>
              {!isAuthenticated && (
                <>
                  <Link to="/login" onClick={() => setProfileOpen(false)}>
                    Sign in with a local account
                  </Link>
                  <Link to="/register" onClick={() => setProfileOpen(false)}>
                    Create a local account
                  </Link>
                </>
              )}
            </div>
            {isAuthenticated && (
              <button
                type="button"
                className="popover-signout"
                onClick={() => void handleLogout()}
              >
                <IconLogout size={15} /> Log out
              </button>
            )}
          </div>
        )}
      </div>
      {onOpenSearch && (
        <button
          type="button"
          className="discover-search-trigger"
          aria-label="Open search"
          aria-expanded={isSearchOpen}
          onClick={(event) => {
            event.stopPropagation();
            onOpenSearch();
          }}
        >
          <IconSearch size={19} stroke={2} />
        </button>
      )}
      <button
        type="button"
        className="mobile-settings-trigger"
        aria-label="Open settings"
        onClick={() => onNavigate("settings")}
      >
        <IconSettings size={20} />
      </button>
      <div className="header-notifications">
        <button
          type="button"
          className="notification-button"
          aria-expanded={notificationsOpen}
          aria-label={`View ${unreadCount} notifications`}
          onClick={toggleNotifications}
        >
          <span className="notification-label">Notifications</span>
          {unreadCount > 0 && (
            <span className="notification-count">{unreadCount}</span>
          )}
          <span className="notification-dot" aria-hidden="true" />
        </button>
        {notificationsOpen && (
          <div className="header-popover notifications-popover">
            <div className="notifications-heading">
              <strong>Notifications</strong>
              {unreadCount > 0 && (
                <button type="button" onClick={clearNotifications}>
                  Clear all
                </button>
              )}
            </div>
            {notifications.length > 0 ? (
              notifications.map((notification) => (
                <div className="notification-item" key={notification.id}>
                  <span className="notification-item-dot" />
                  <span>
                    <strong>{notification.title}</strong>
                    <small>{notification.detail}</small>
                  </span>
                  <button
                    type="button"
                    aria-label={`Clear ${notification.title}`}
                    onClick={() =>
                      removeNotification(notification.id)
                    }
                  >
                    ×
                  </button>
                </div>
              ))
            ) : (
              <p className="notifications-empty">You are all caught up.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MobileScholasticMenu({
  isOpen,
  onClose,
  onNavigate,
  canOpenPublisherStudio,
  canReviewResources,
}) {
  if (!isOpen) return null;
  return (
    <div
      className="mobile-scholar-menu-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="mobile-scholar-menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-scholar-menu-title"
      >
        <div className="mobile-scholar-menu-heading">
          <div>
            <span className="eyebrow">Learn Hub</span>
            <h2 id="mobile-scholar-menu-title">Scholastic Hub</h2>
          </div>
          <button
            type="button"
            className="mobile-scholar-menu-close"
            aria-label="Close Scholastic Hub menu"
            onClick={onClose}
          >
            <IconX size={19} />
          </button>
        </div>
        <p className="mobile-scholar-menu-intro">
          Explore the academic tools and resources in separate views.
        </p>
        <nav
          className="mobile-scholar-menu-list"
          aria-label="Scholastic Hub pages"
        >
          {[
            ["scholastic-repository", "Resource Repository", IconBook2],
            ["scholastic-progress", "Learning Progress", IconTrendingUp],
            ["scholastic-collections", "My Collections", IconBook],
            ["scholastic-review", "Review Queue", IconCheck],
            ["scholastic-docs", "System Guide", IconBook],
            ["publisher-studio", "Post a book", IconFileText],
          ]
            .filter(
              ([page]) =>
                (page !== "publisher-studio" || canOpenPublisherStudio) &&
                (page !== "scholastic-review" || canReviewResources),
            )
            .map(([page, label, ItemIcon]) => (
              <button
                type="button"
                key={page}
                className={`mobile-scholar-menu-item ${page === "publisher-studio" ? "is-upload-action" : ""}`}
                onClick={() => onNavigate(page)}
              >
                <span className="mobile-scholar-menu-icon">
                  <ItemIcon size={18} />
                </span>
                <span>{label}</span>
                <IconChevronRight size={17} />
              </button>
            ))}
        </nav>
      </aside>
    </div>
  );
}

function NotificationsPage({ onNavigate = () => {} }) {
  const notifications = useAppStore((state) => state.notifications);
  const clearNotifications = useAppStore((state) => state.clearNotifications);
  return (
    <div className="product-page notifications-page">
      <header className="library-header notifications-page-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Notifications</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <main className="notifications-page-content">
        <div className="notifications-page-intro">
          <span className="eyebrow">Your activity centre</span>
          <h2>Stay up to date</h2>
          <p>
            Important updates from your school, library, and learning community.
          </p>
        </div>
        <section
          className="notifications-page-list"
          aria-label="Notifications list"
        >
          {notifications.length ? notifications.map((notification) => (
            <article className="notifications-page-item" key={notification.id}>
              <span className="notifications-page-icon"><IconBell size={18} /></span>
              <div>
                <span className="notifications-page-type">Activity</span>
                <h3>{notification.title}</h3>
                <p>{notification.detail}</p>
              </div>
            </article>
          )) : <p className="notifications-empty">You are all caught up.</p>}
          {notifications.length > 0 && <button type="button" className="text-button" onClick={clearNotifications}>Clear all notifications</button>}
        </section>
      </main>
    </div>
  );
}

function SettingsPage({
  onNavigate = () => {},
  onAction = () => {},
  preferences = DEFAULT_SETTINGS,
  onPreferenceChange = () => {},
  onResetRecommendationHistory = () => {},
}) {
  const navigate = useNavigate();
  const logout = useAppStore((state) => state.logout);
  const currentUser = useAppStore((state) => state.user);
  const showGlobalAction = useAppStore((state) => state.showAction);
  const fallbackProfile = {
    name: "",
    role: "",
    form: "",
    school: "",
    department: "",
    email: "",
    phone: "",
    image: null,
  };
  const storedProfile = currentUser?.id ? readLocalProfile(currentUser.id) : {};
  const profileDetails = {
    ...fallbackProfile,
    ...storedProfile,
    ...currentUser,
  };
  const profileInitials = profileDetails.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 3);

  const handleLogout = async () => {
    logout();
    showGlobalAction("You have been logged out.");
    navigate("/login");
  };
  const [activeSection, setActiveSection] = useState("account");
  const [mobileSectionOpen, setMobileSectionOpen] = useState(false);
  const [schoolRequestMode, setSchoolRequestMode] = useState("");
  const [requestedSchool, setRequestedSchool] = useState("");
  const [schoolRequestDetails, setSchoolRequestDetails] = useState("");
  const [schoolRequestBusy, setSchoolRequestBusy] = useState(false);
  const [schoolRequestError, setSchoolRequestError] = useState("");
  const selected = settingsSections.find(([id]) => id === activeSection);
  const SectionIcon = selected[3];
  const closeSchoolRequest = useCallback(() => {
    setSchoolRequestMode("");
    setSchoolRequestError("");
  }, []);
  const schoolRequestDialogRef = useDialogAccessibility(
    Boolean(schoolRequestMode),
    closeSchoolRequest,
  );

  const submitSchoolRequest = async (event) => {
    event.preventDefault();
    const details = schoolRequestDetails.trim();
    const school = requestedSchool.trim();
    if (!details || (schoolRequestMode === "school_change" && !school)) {
      setSchoolRequestError("Complete the required fields before submitting.");
      return;
    }
    setSchoolRequestBusy(true);
    setSchoolRequestError("");
    const requests = readStoredValue("learnhub-school-requests", []);
    writeStoredValue("learnhub-school-requests", [
      {
        id: `school-request-${Date.now()}`,
        userId: currentUser?.id || "",
        requestType: schoolRequestMode,
        currentSchool: profileDetails.school || "",
        requestedSchool: schoolRequestMode === "school_change" ? school : null,
        details,
        createdAt: new Date().toISOString(),
      },
      ...requests,
    ]);
    closeSchoolRequest();
    setRequestedSchool("");
    setSchoolRequestDetails("");
    setSchoolRequestBusy(false);
    onAction("Your school request was saved.");
  };

  const handlePasswordChange = async () => {
    if (!currentUser?.email) {
      onAction("A valid email address is required to reset your password.");
      return;
    }
    try {
      const result = await requestPasswordReset(currentUser.email);
      onAction(
        result.message ||
          "If an account exists for that email, a password reset link has been sent.",
      );
    } catch (error) {
      onAction(
        error.message ||
          "Unable to send a password reset link. Please try again.",
      );
    }
  };
  const selectSettingsSection = (section) => {
    setActiveSection(section);
    setMobileSectionOpen(true);
  };
  return (
    <div className="product-page settings-page">
      <header className="library-header settings-page-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Settings</h1>
          </div>
          <HeaderActions
            onNavigate={onNavigate}
            onAction={onAction}
            user={{
              ...defaultCurrentUser,
              name: profileDetails.name,
              initials: profileInitials,
              role: `${profileDetails.role} · ${profileDetails.form}`,
              school: profileDetails.school,
              image: profileDetails.image,
            }}
          />
        </div>
      </header>
      <div
        className="settings-background settings-background-top"
        aria-hidden="true"
      />
      <div
        className="settings-background settings-background-bottom"
        aria-hidden="true"
      />
      <div
        className={`settings-layout${mobileSectionOpen ? " is-mobile-section-open" : ""}`}
      >
        <nav className="settings-nav" aria-label="Settings sections">
          <span className="settings-nav-label">Manage Learn Hub</span>
          {settingsSections.map(([id, label, description, ItemIcon]) => (
            <button
              key={id}
              type="button"
              className={`settings-nav-item ${activeSection === id ? "active" : ""}`}
              onClick={() => selectSettingsSection(id)}
            >
              <ItemIcon size={17} stroke={1.8} />
              <span>
                <b>{label}</b>
                <small>{description}</small>
              </span>
              <IconChevronRight size={15} />
            </button>
          ))}
          <button
            type="button"
            className="settings-logout"
            onClick={() => void handleLogout()}
          >
            <IconLogout size={17} /> Log out
          </button>
        </nav>
        <section
          className={`settings-detail${mobileSectionOpen ? " is-mobile-section-open" : ""}`}
          aria-labelledby="settings-detail-title"
        >
          <button
            type="button"
            className="mobile-settings-back"
            onClick={() => setMobileSectionOpen(false)}
          >
            <IconChevronRight size={16} /> <span>Settings</span>
          </button>
          <div className="settings-detail-heading">
            <div className="settings-detail-icon">
              <SectionIcon size={20} />
            </div>
            <div>
              <span className="eyebrow">Settings</span>
              <h2 id="settings-detail-title">{selected[1]}</h2>
              <p>{selected[2]}</p>
            </div>
          </div>
          {activeSection === "account" && (
            <>
              <div className="settings-card account-summary-card">
                <div className="profile-avatar large">{profileInitials}</div>
                <div className="account-summary-copy">
                  <span className="status-pill">
                    <span /> Active account
                  </span>
                  <h3>{profileDetails.name}</h3>
                  <p>
                    {profileDetails.role} · {profileDetails.school} ·{" "}
                    {profileDetails.form}
                  </p>
                  <small>Learn Hub account</small>
                </div>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => onNavigate("profile")}
                >
                  <IconEdit size={15} /> Edit profile
                </button>
              </div>
              <div className="settings-card">
                <div className="card-title-row">
                  <div>
                    <h3>Account information</h3>
                    <p>Your identity and school details.</p>
                  </div>
                  <IconLock size={17} />
                </div>
                <div className="account-fields">
                  <div>
                    <span>Full name</span>
                    <strong>{profileDetails.name}</strong>
                  </div>
                  <div>
                    <span>Account type</span>
                    <strong>{profileDetails.role}</strong>
                  </div>
                  <div>
                    <span>Email address</span>
                    <strong>{profileDetails.email}</strong>
                  </div>
                  <div>
                    <span>Phone number</span>
                    <strong>{profileDetails.phone || "Not specified"}</strong>
                  </div>
                  <div>
                    <span>School</span>
                    <strong>{profileDetails.school}</strong>
                  </div>
                  <div>
                    <span>Class / Form</span>
                    <strong>{profileDetails.form}</strong>
                  </div>
                </div>
              </div>
              <div className="settings-card schedule-note">
                <IconAdjustments size={18} />
                <div>
                  <strong>Profile editing schedule</strong>
                  <p>
                    Manage the details shown on your Learn Hub profile.
                    Sensitive membership changes may require approval.
                  </p>
                </div>
              </div>
              <div className="settings-card">
                <div className="card-title-row">
                  <div>
                    <h3>Password</h3>
                    <p>Keep your account access secure.</p>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => void handlePasswordChange()}
                  >
                    Change password <IconChevronRight size={15} />
                  </button>
                </div>
              </div>
            </>
          )}
          {activeSection === "membership" && (
            <>
              <div className="settings-card">
                <div className="card-title-row">
                  <div>
                    <h3>School membership</h3>
                    <p>These details connect you to the right resources.</p>
                  </div>
                  <span className="status-pill">
                    <span /> Profile details
                  </span>
                </div>
                <div className="account-fields">
                  <div>
                    <span>Current school</span>
                    <strong>{profileDetails.school || "Not specified"}</strong>
                  </div>
                  <div>
                    <span>Class / Form</span>
                    <strong>{profileDetails.form || "Not specified"}</strong>
                  </div>
                  <div>
                    <span>Registration number</span>
                    <strong>
                      {profileDetails.registrationNumber || "Not provided"}
                    </strong>
                  </div>
                  <div>
                    <span>Primary department</span>
                    <strong>
                      {profileDetails.department || "Not specified"}
                    </strong>
                  </div>
                </div>
              </div>
              <div className="settings-card">
                <div className="card-title-row">
                  <div>
                    <h3>Departments and subjects</h3>
                    <p>
                      Your selections shape recommendations and notifications.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => onNavigate("profile")}
                  >
                    Edit profile
                  </button>
                </div>
                <div className="chip-list">
                  {(profileDetails.subjects || "")
                    .split(",")
                    .filter(Boolean)
                    .map((subject) => (
                      <span className="choice-chip" key={subject.trim()}>
                        {subject.trim()}
                      </span>
                    ))}
                  {!profileDetails.subjects && (
                    <span className="choice-chip">No subjects selected</span>
                  )}
                </div>
              </div>
              <div className="action-list">
                <button
                  type="button"
                  onClick={() => {
                    setSchoolRequestMode("school_change");
                    setSchoolRequestError("");
                  }}
                >
                  Request a school change <IconChevronRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSchoolRequestMode("correction");
                    setSchoolRequestError("");
                  }}
                >
                  Report incorrect school information{" "}
                  <IconChevronRight size={16} />
                </button>
              </div>
            </>
          )}
          {activeSection === "notifications" && (
            <div className="settings-card settings-card-stack">
              <div className="card-title-row">
                <div>
                  <h3>Notification channels</h3>
                  <p>Security and recovery alerts always stay on.</p>
                </div>
              </div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="In-app notifications"
                description="Updates inside Learn Hub"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Push notifications"
                description="New activity on your devices"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Email notifications"
                defaultChecked={false}
              />
              <div className="subsection-heading">School notifications</div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Books and subject notes"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Past papers"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Video tutorials"
                defaultChecked={false}
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="School announcements"
              />
              <div className="subsection-heading">Question notifications</div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Answers to my questions"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Correct-answer confirmations"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Activity on followed questions"
                defaultChecked={false}
              />
            </div>
          )}
          {activeSection === "library" && (
            <div className="settings-card settings-card-stack">
              <div className="card-title-row">
                <div>
                  <h3>Library preferences</h3>
                  <p>Make your study library behave the way you expect.</p>
                </div>
              </div>
              <div className="select-row">
                <label>
                  Default library view
                  <select
                    value={preferences["default-library-view"] || "grid"}
                    onChange={(event) =>
                      onPreferenceChange(
                        "default-library-view",
                        event.target.value,
                      )
                    }
                  >
                    <option value="grid">Grid</option>
                    <option value="list">List</option>
                  </select>
                </label>
                <label>
                  Default sorting
                  <select
                    value={preferences["default-sorting"] || "recent"}
                    onChange={(event) =>
                      onPreferenceChange("default-sorting", event.target.value)
                    }
                  >
                    <option value="recent">Recent activity</option>
                    <option value="title">Title</option>
                    <option value="author">Author</option>
                  </select>
                </label>
              </div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Automatically add opened resources to history"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Show completed resources"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Confirm before removing a resource"
              />
              <div className="subsection-heading">Downloads</div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Wi-Fi-only downloads"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Ask before downloading large files"
              />
              <div className="storage-meter">
                <div>
                  <span>Storage used</span>
                  <strong>420 MB of 2 GB</strong>
                </div>
                <div className="meter-track">
                  <span style={{ width: "21%" }} />
                </div>
                <button type="button" className="text-button">
                  Manage downloads <IconChevronRight size={15} />
                </button>
              </div>
            </div>
          )}
          {activeSection === "recommendations" && (
            <div className="settings-card settings-card-stack">
              <div className="card-title-row">
                <div>
                  <h3>Recommendation sources</h3>
                  <p>
                    Choose what Learn Hub can use to personalize your shelves.
                  </p>
                </div>
              </div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="My department"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="My class / Form"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="My school"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="My reading history"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="My likes and saved items"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Popular resources"
              />
              <div className="recommendation-note">
                <IconCompass size={17} />
                <span>
                  Recommendations may include “Recommended because you selected
                  Science” or “New from your school.”
                </span>
              </div>
              <button
                type="button"
                className="danger-link"
                onClick={onResetRecommendationHistory}
              >
                Reset recommendation history
              </button>
            </div>
          )}
          {activeSection === "privacy" && (
            <div className="settings-card settings-card-stack">
              <div className="card-title-row">
                <div>
                  <h3>Profile visibility</h3>
                  <p>Control who can discover your public learning identity.</p>
                </div>
              </div>
              <div className="visibility-options">
                <label>
                  <input
                    type="radio"
                    name="visibility"
                    value="school"
                    checked={preferences.visibility === "school"}
                    onChange={(event) =>
                      onPreferenceChange("visibility", event.target.value)
                    }
                  />{" "}
                  <span>
                    <strong>My school</strong>
                    <small>Recommended for students</small>
                  </span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="visibility"
                    value="approved-users"
                    checked={preferences.visibility === "approved-users"}
                    onChange={(event) =>
                      onPreferenceChange("visibility", event.target.value)
                    }
                  />{" "}
                  <span>
                    <strong>All approved Learn Hub users</strong>
                    <small>
                      Your public profile can be viewed by approved members
                    </small>
                  </span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="visibility"
                    value="private"
                    checked={preferences.visibility === "private"}
                    onChange={(event) =>
                      onPreferenceChange("visibility", event.target.value)
                    }
                  />{" "}
                  <span>
                    <strong>Private</strong>
                    <small>Only you can see your profile activity</small>
                  </span>
                </label>
              </div>
              <div className="subsection-heading">Activity privacy</div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Questions and answers"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Liked resources"
                defaultChecked={false}
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Recently read and completed resources"
                defaultChecked={false}
              />
              <div className="privacy-callout">
                <IconLock size={16} />
                <span>
                  Private notes, highlights, email, phone number, and reading
                  history are private by default.
                </span>
              </div>
            </div>
          )}
          {activeSection === "appearance" && (
            <div className="settings-card settings-card-stack">
              <div className="card-title-row">
                <div>
                  <h3>Appearance and accessibility</h3>
                  <p>Comfortable reading for every study session.</p>
                </div>
              </div>
              <div className="theme-selector" role="group" aria-label="Theme">
                <span className="theme-selector-label">Theme</span>
                <div className="theme-options">
                  {[
                    ["light", "Light"],
                    ["dark", "Dark"],
                    ["system", "System"],
                  ].map(([theme, label]) => (
                    <button
                      key={theme}
                      type="button"
                      className={`theme-choice ${preferences.theme === theme ? "active" : ""}`}
                      aria-pressed={preferences.theme === theme}
                      onClick={() => onPreferenceChange("theme", theme)}
                    >
                      <span className={`theme-swatch ${theme}`} />
                      <span>{label}</span>
                      {preferences.theme === theme && <IconCheck size={15} />}
                    </button>
                  ))}
                </div>
              </div>
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Larger text"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="High contrast colors"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Reduced motion"
                defaultChecked={false}
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Dyslexia-friendly font"
                defaultChecked={false}
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Prefer captions"
              />
              <SettingToggle
                preferences={preferences}
                onPreferenceChange={onPreferenceChange}
                label="Prefer transcripts"
              />
            </div>
          )}
          {activeSection === "security" && (
            <div className="settings-card settings-card-stack">
              <div className="security-status-row">
                <span className="security-icon">
                  <IconMail size={15} />
                </span>
                <div>
                  <strong>Account security</strong>
                  <small>{profileDetails.email || "Not available"}</small>
                </div>
                <span>Protected</span>
              </div>
              <p className="security-summary">
                Password reset links are sent to your account email and expire
                after 30 minutes.
              </p>
              <button
                type="button"
                className="text-button"
                onClick={() => void handlePasswordChange()}
              >
                Send password reset link <IconChevronRight size={15} />
              </button>
            </div>
          )}
          {activeSection === "help" && (
            <div className="settings-card settings-card-stack">
              <div className="help-row">
                <IconQuestionMark size={19} />
                <div>
                  <strong>Help center</strong>
                  <span>Answers about learning, publishing, and downloads</span>
                </div>
                <IconChevronRight size={16} />
              </div>
              <div className="help-row">
                <IconMessageCircle2 size={19} />
                <div>
                  <strong>Report a technical problem</strong>
                  <span>Tell us what went wrong</span>
                </div>
                <IconChevronRight size={16} />
              </div>
              <div className="help-row">
                <IconMail size={19} />
                <div>
                  <strong>Contact platform support</strong>
                  <span>support@learnhub.mw</span>
                </div>
                <IconChevronRight size={16} />
              </div>
              <div className="link-row">
                <span>Terms of use</span>
                <span>Privacy policy</span>
                <span>Community guidelines</span>
              </div>
            </div>
          )}
          {activeSection === "about" && (
            <div className="settings-card about-card">
              <div className="about-mark">
                <img src={logo} alt="" />
              </div>
              <h3>Learn Hub</h3>
              <p>
                A digital educational library for secondary schools in Malawi.
              </p>
              <span className="version-label">
                Version 1.0.0 · Build 2026.09.20
              </span>
              <div className="link-row">
                <span>Terms of use</span>
                <span>Privacy policy</span>
                <span>Licenses</span>
              </div>
              <button type="button" className="outline-button">
                Check for updates
              </button>
            </div>
          )}
        </section>
      </div>
      {schoolRequestMode && (
        <div className="profile-modal-backdrop" role="presentation">
          <form
            ref={schoolRequestDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="school-request-title"
            className="profile-editor settings-request-dialog"
            onSubmit={submitSchoolRequest}
          >
            <div className="profile-editor-heading">
              <div>
                <span className="eyebrow">School membership</span>
                <h2 id="school-request-title">
                  {schoolRequestMode === "school_change"
                    ? "Request a school change"
                    : "Report school information"}
                </h2>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close school request"
                onClick={closeSchoolRequest}
              >
                ×
              </button>
            </div>
            <p>
              Your request will be attached to your Learn Hub account for
              review.
            </p>
            {schoolRequestMode === "school_change" && (
              <label className="profile-field">
                New school
                <input
                  type="text"
                  value={requestedSchool}
                  onChange={(event) => setRequestedSchool(event.target.value)}
                  maxLength={160}
                  required
                />
              </label>
            )}
            <label className="profile-field">
              {schoolRequestMode === "school_change"
                ? "Reason for change"
                : "What information is incorrect?"}
              <textarea
                value={schoolRequestDetails}
                onChange={(event) =>
                  setSchoolRequestDetails(event.target.value)
                }
                maxLength={1000}
                required
              />
            </label>
            {schoolRequestError && (
              <p className="form-inline-error" role="alert">
                {schoolRequestError}
              </p>
            )}
            <div className="profile-editor-actions">
              <button
                type="button"
                className="outline-button"
                onClick={closeSchoolRequest}
                disabled={schoolRequestBusy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={schoolRequestBusy}
              >
                {schoolRequestBusy ? "Submitting…" : "Submit request"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function ResourceListPage({ title, items, onNavigate, onOpenResource, collectionId, onAddResources, onRemoveResource }) {
  const [showAddResources, setShowAddResources] = useState(false);
  const [availableResources, setAvailableResources] = useState([]);
  const [selectedResourceIds, setSelectedResourceIds] = useState([]);
  const [addError, setAddError] = useState('');
  const [addingResources, setAddingResources] = useState(false);
  const pageVariant =
    title === "Past papers"
      ? "past-papers-page"
      : title === "Book recommendations"
        ? "book-recommendations-page"
        : title === "Resource categories"
          ? "resource-categories-page"
          : "";
  return (
    <div className={`product-page resource-list-page ${pageVariant}`}>
      <header className="library-header resource-list-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>{title}</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <div className="resource-list-content">
        <div className="resource-list-toolbar">
          <div className="resource-list-heading">
            <span className="eyebrow">Learn Hub library</span>
            <p>Select a resource to view its information.</p>
          </div>
          {collectionId && <button type="button" className="primary-action-btn" onClick={async () => {
            setAddError('');
            try {
              const available = await listResources();
              setAvailableResources(available.filter((resource) => !items.some((item) => String(item.id) === String(resource.id))));
              setSelectedResourceIds([]);
              setShowAddResources(true);
            } catch (failure) {
              setAddError(failure.message || 'Unable to load library resources.');
            }
          }}>Add resources</button>}
        </div>
        {addError && !showAddResources && <p role="alert" className="form-inline-error">{addError}</p>}
        <div className="resource-list-grid">
          {items.map((item) => {
            const resource = {
              ...item,
              resourceType:
                item.resourceType ||
                (item.type === "paper"
                  ? "paper"
                  : item.type === "video"
                    ? "video"
                    : "book"),
            };
            return (
              <article
                className="resource-list-item"
                key={resource.id || resource.title}
                onClick={() => onOpenResource(resource)}
              >
                <div className="resource-list-image">
                  <img src={resource.image || createThumbnailPlaceholder(resource.title, resource.subject || resource.resourceType)} alt={`${resource.title} cover`} />
                  <span>{resource.resourceType}</span>
                </div>
                <div className="resource-list-copy">
                  <span className="kindle-meta-tag">{resource.meta}</span>
                  <h2>{resource.title}</h2>
                  <p>
                    {resource.author ||
                      resource.board ||
                      resource.instructor ||
                      resource.teacher ||
                      "Learn Hub library"}
                  </p>
                  <div>
                    <span>
                      {resource.rating
                        ? `${resource.rating} rating`
                        : resource.year || resource.duration || "Open resource"}
                    </span>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenResource(resource);
                      }}
                    >
                      {resource.resourceType === "video"
                        ? "Watch"
                        : "View details"}{" "}
                      <IconChevronRight size={14} />
                    </button>
                    {collectionId && <button
                      type="button"
                      className="collection-remove-resource-btn"
                      disabled={items.length <= 1}
                      aria-label={items.length <= 1 ? 'A collection must contain at least one resource' : `Remove ${resource.title} from collection`}
                      onClick={(event) => {
                        event.stopPropagation();
                        void onRemoveResource(collectionId, resource.id).catch((failure) => setAddError(failure.message || 'Unable to remove resource.'));
                      }}
                    >Remove</button>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      {showAddResources && (
        <div className="profile-modal-backdrop" role="presentation">
          <section className="profile-editor collection-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="add-collection-resources-title">
            <div className="profile-editor-heading">
              <div><span className="eyebrow">{title}</span><h2 id="add-collection-resources-title">Add resources</h2><p>Select library resources to add to this folder.</p></div>
              <button type="button" className="modal-close" aria-label="Cancel adding resources" onClick={() => setShowAddResources(false)}>×</button>
            </div>
            <div className="collection-resource-picker">
              {!availableResources.length && <p>There are no additional resources available to add.</p>}
              {availableResources.map((resource) => (
                <label key={resource.id}>
                  <input type="checkbox" checked={selectedResourceIds.includes(resource.id)} onChange={() => setSelectedResourceIds((current) => current.includes(resource.id) ? current.filter((id) => id !== resource.id) : [...current, resource.id])} />
                  <span>{resource.title}</span><small>{resource.type || resource.resourceType || 'Resource'}</small>
                </label>
              ))}
            </div>
            {addError && <p role="alert" className="form-inline-error">{addError}</p>}
            <div className="profile-editor-actions">
              <button type="button" className="outline-action-btn" disabled={addingResources} onClick={() => setShowAddResources(false)}>Cancel</button>
              <button type="button" className="primary-action-btn" disabled={addingResources || !selectedResourceIds.length} onClick={async () => {
                setAddingResources(true);
                setAddError('');
                try {
                  await onAddResources(collectionId, selectedResourceIds);
                  setShowAddResources(false);
                } catch (failure) {
                  setAddError(failure.message || 'Unable to add resources.');
                } finally {
                  setAddingResources(false);
                }
              }}>{addingResources ? 'Adding…' : 'Done'}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function BookDetailsPage({
  resource,
  resources = [],
  returnPage,
  onNavigate,
  onOpenReader,
  onOpenResource,
  onOpenPublisher,
  isInLibrary,
  isDownloaded,
  onToggleLibrary,
  onDownload,
  onFollowPublisher,
  isFollowingPublisher = false,
  currentUserId,
}) {
  const [inLibrary, setInLibrary] = useState(false);
  const [showAllChapters, setShowAllChapters] = useState(false);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [ratingSummary, setRatingSummary] = useState({
    rating: Number(resource.rating) || 0,
    reviews: Number(resource.reviews) || 0,
  });
  const chapters = [
    "Introduction and study guide",
    "Cell structure and organisation",
    "Nutrition and digestion",
    "Reproduction",
    "Ecology and environments",
    "Genetics and inheritance",
    "Human health",
  ];
  const visibleChapters = showAllChapters ? chapters : chapters.slice(0, 4);
  const author = resource.author || "Learn Hub contributor";
  const publisher = resource.contributorName || resource.school || "Learn Hub Academic Library";
  const publisherId = resource.contributorId || resource.contributor_id;
  const publisherFollow = {
    target_type: "person",
    target_key: publisherId,
    target_name: publisher,
    target_role: resource.contributorRole || "Teacher",
    target_school: resource.school || "",
  };
  const form = resource.meta?.match(/Form[s]? [^·]+/)?.[0] || "Forms 3–4";
  const currentSubject = resource.meta?.split("·")[0]?.trim().toLowerCase();
  const currentForm = (resource.form || "").trim().toLowerCase();
  const related = Array.from(new Map(
    [...resourceCatalog, ...resources]
      .filter((item) => item.id !== resource.id && item.title !== resource.title)
      .map((item, index) => ({
        ...item,
        _relatedness: Number(Boolean(currentSubject && String(item.subject || item.meta || "").toLowerCase().includes(currentSubject))) * 2
          + Number(Boolean(currentForm && (item.form || "").toLowerCase() === currentForm)),
        _relatedOrder: index,
      }))
      .sort((left, right) => right._relatedness - left._relatedness || left._relatedOrder - right._relatedOrder)
      .map(({ _relatedness, _relatedOrder, ...item }) => [String(item.id || item.title), item]),
  ).values());
  const handleRatingSummaryChange = useCallback((summary) => {
    setRatingSummary({ rating: summary.rating, reviews: summary.reviews });
  }, []);
  const saved = isInLibrary ?? inLibrary;
  const downloaded = isDownloaded;

  return (
    <div className="product-page book-details-page">
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Book details</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <div
        className="book-details-background book-details-background-top"
        aria-hidden="true"
      />
      <div
        className="book-details-background book-details-background-bottom"
        aria-hidden="true"
      />
      <main className="book-details-content">
        <section className="book-detail-hero">
          <div className="book-detail-cover">
            <img src={resource.image} alt={`${resource.title} cover`} />
            <span>Digital book</span>
          </div>
          <div className="book-detail-summary">
            <span className="eyebrow">
              {resource.meta || "Learning resource"}
            </span>
            <h2>{resource.title}</h2>
            <p className="book-subtitle">
              A curriculum-aligned resource for secondary school learners.
            </p>
            <p className="book-byline">
              By <strong>{author}</strong>
            </p>
            <p className="book-publisher">
              Published by{" "}
              <button type="button" className="book-publisher-link" onClick={onOpenPublisher}>
                {publisher}
              </button>{" "}
              <span className="verified-badge">
                <IconCheck size={11} /> Verified publisher
              </span>
            </p>
            <div className="book-meta-line">
              <span>{resource.meta || "Biology · Science · Forms 3–4"}</span>
              <span>
                ★ {ratingSummary.rating || "—"} · {ratingSummary.reviews}{" "}
                reviews
              </span>
              <span>
                {resource.pages || "245"} pages · {resource.year || "2024"}{" "}
                edition
              </span>
            </div>
            <div className="book-primary-actions">
              <button
                type="button"
                className="primary-button"
                onClick={onOpenReader}
              >
                {resource.progress ? "Continue reading" : "Read now"}
              </button>
              <button
                type="button"
                className={`outline-button ${saved ? "is-selected" : ""}`}
                onClick={() => {
                  if (onToggleLibrary) onToggleLibrary();
                  else setInLibrary(!inLibrary);
                }}
              >
                {saved ? "In my library" : "Add to library"}
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={onDownload}
              >
                {downloaded ? "Downloaded" : "Download"}
              </button>
            </div>
            {resource.progress && (
              <div className="book-progress">
                <div>
                  <span>Your progress</span>
                  <strong>
                    {resource.progress}% complete ·{" "}
                    {resource.pageInfo || "Page 42"}
                  </strong>
                </div>
                <div className="progress-track">
                  <span style={{ width: `${resource.progress}%` }} />
                </div>
              </div>
            )}
          </div>
        </section>
        <div className="book-details-grid">
          <div className="book-details-main">
            <section className="book-info-card">
              <span className="eyebrow">About this book</span>
              <h3>Learn with {resource.title}</h3>
              <p>
                This resource covers key concepts, worked examples, and revision
                points for secondary school learners. It is designed to support
                classroom learning, independent study, and examination
                preparation in {form}.
                {showFullDescription &&
                  " Use the chapter list below to move through the material in a focused order and revisit difficult concepts whenever you need."}
              </p>
              <button
                type="button"
                className="text-button"
                onClick={() => setShowFullDescription(!showFullDescription)}
              >
                {showFullDescription ? "Show less" : "Read more"}{" "}
                <IconChevronRight size={15} />
              </button>
            </section>
            <section className="book-info-card">
              <span className="eyebrow">Book information</span>
              <div className="book-information-list">
                <span>
                  <b>Author</b>
                  {author}
                </span>
                <span>
                  <b>Publisher</b>
                  {publisher}
                </span>
                <span>
                  <b>Subject</b>
                  {resource.meta?.split("·")[0]?.trim() || "Biology"}
                </span>
                <span>
                  <b>Department</b>Sciences &amp; Technology
                </span>
                <span>
                  <b>Class / Form</b>
                  {form}
                </span>
                <span>
                  <b>Language</b>English
                </span>
                <span>
                  <b>Publication year</b>
                  {resource.year || "2024"}
                </span>
                <span>
                  <b>Resource type</b>Digital book
                </span>
                <span>
                  <b>File size</b>
                  {resource.fileSize || "8.4 MB"}
                </span>
              </div>
            </section>
            <section className="book-info-card">
              <div className="book-section-heading">
                <div>
                  <span className="eyebrow">Contents</span>
                  <h3>Chapters in this book</h3>
                </div>
                <span className="count-label">{chapters.length} chapters</span>
              </div>
              <div className="book-contents-list">
                {visibleChapters.map((chapter, index) => (
                  <button type="button" key={chapter} onClick={onOpenReader}>
                    <span>{index + 1}</span>
                    {chapter}
                    <IconChevronRight size={14} />
                  </button>
                ))}
              </div>
              {chapters.length > 4 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setShowAllChapters(!showAllChapters)}
                >
                  {showAllChapters
                    ? "Show fewer chapters"
                    : "Show all chapters"}{" "}
                  <IconChevronRight size={15} />
                </button>
              )}
            </section>
          </div>
          <aside className="book-details-side">
            <section className="book-side-card publisher-card">
              <span className="eyebrow">Published by</span>
              <div className="publisher-identity">
                <span className="publisher-avatar">
                  {publisher.slice(0, 2).toUpperCase()}
                </span>
                <span>
                  <strong>{publisher}</strong>
                  <small>Teacher contributor · Malawi</small>
                </span>
              </div>
              <div className="publisher-actions">
                <button
                  type="button"
                  className="outline-button"
                  onClick={onOpenPublisher}
                >
                  View publisher profile
                </button>
                {currentUserId && publisherId && resource.contributorRole === "Teacher" && publisherId !== currentUserId && (
                  <button
                    type="button"
                    className={`text-button ${isFollowingPublisher ? "is-selected" : ""}`}
                    onClick={() => onFollowPublisher?.(publisherFollow, isFollowingPublisher)}
                  >
                    {isFollowingPublisher ? "Following" : "Follow"}
                  </button>
                )}
              </div>
            </section>
            <section className="book-side-card">
              <span className="eyebrow">Your progress</span>
              <h3>
                {resource.progress
                  ? `${resource.progress}% complete`
                  : "Not started"}
              </h3>
              <p>
                {resource.progress
                  ? `You left off at ${resource.pageInfo || "page 42"}`
                  : "Start reading to track your progress."}
              </p>
              <button
                type="button"
                className="outline-button"
                onClick={onOpenReader}
              >
                {resource.progress ? "Continue reading" : "Start reading"}
              </button>
            </section>
            <BookQuestionsPanel resource={resource} />
            <BookStudentRating
              resource={resource}
              resourceLabel="book"
              onSummaryChange={handleRatingSummaryChange}
            />
          </aside>
        </div>
        <section className="book-related-section">
          <div className="book-section-heading">
            <div>
              <span className="eyebrow">Related learning</span>
              <h3>Related resources</h3>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => onNavigate("library")}
            >
              View library <IconChevronRight size={15} />
            </button>
          </div>
          <div className="book-related-grid">
            {related.length ? related.map((item) => (
              <button
                type="button"
                className="related-resource-card"
                key={item.id || item.title}
                aria-label={`Open ${item.title}`}
                onClick={() => onOpenResource(item)}
              >
                <img src={item.image} alt={`${item.title} cover`} />
                <span>
                  <strong>{item.title}</strong>
                    <small>{item.meta || item.resourceType || item.type || "Learning resource"}</small>
                </span>
                <IconChevronRight size={15} />
              </button>
            )) : <p className="notifications-empty">No related resources are available yet.</p>}
          </div>
        </section>

      </main>
    </div>
  );
}

function LegacyPublisherPage({ resource, onNavigate, onOpenResource }) {
  const publisher = resource.contributorName || resource.school || "Learn Hub Academic Library";
  const publisherResources = resourceCatalog
    .filter(
      (item) =>
        (item.school || "Learn Hub Academic Library") === publisher &&
        item.title !== resource.title,
    )
    .slice(0, 3);
  const visibleResources =
    publisherResources.length > 0
      ? publisherResources
      : recommendations.slice(0, 3);

  return (
    <div className="product-page resource-detail-page publisher-profile-page">
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Publisher profile</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <main className="resource-detail-content">
        <section className="book-info-card publisher-profile-page-card">
          <span className="eyebrow">Verified publisher</span>
          <h2>{publisher}</h2>
          <p>School publisher · Malawi</p>
          <div className="publisher-identity">
            <span className="publisher-avatar">
              {publisher.slice(0, 2).toUpperCase()}
            </span>
            <span>
              <strong>{publisher}</strong>
              <small>Learning resources for secondary school learners.</small>
            </span>
          </div>
          <button
            type="button"
            className="outline-button"
            onClick={() => onNavigate("library")}
          >
            View library <IconChevronRight size={15} />
          </button>
        </section>
        <section className="book-related-section">
          <div className="book-section-heading">
            <div>
              <span className="eyebrow">Published resources</span>
              <h3>Explore this publisher's resources</h3>
            </div>
          </div>
          <div className="book-related-grid">
            {visibleResources.map((item) => (
              <button
                type="button"
                className="related-resource-card"
                key={item.id || item.title}
                onClick={() => onOpenResource(item)}
              >
                <img src={item.image} alt="" />
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.meta || "Learning resource"}</small>
                </span>
                <IconChevronRight size={15} />
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function PublisherPage({
  publisherId,
  resource,
  onNavigate,
  onOpenResource,
  onFollow,
  currentUserId,
}) {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!publisherId) return undefined;
    let active = true;
    setOverview(null);
    setError("");
    getPublisherOverview(publisherId)
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch((failure) => {
        if (active) setError(failure.error || failure.message || "Unable to load this publisher profile.");
      });
    return () => { active = false; };
  }, [publisherId]);

  if (!publisherId) {
    return <LegacyPublisherPage resource={resource} onNavigate={onNavigate} onOpenResource={onOpenResource} />;
  }

  const publisherName = overview?.profile?.name || resource?.contributorName || "Publisher";
  const canFollow = Boolean(currentUserId)
    && overview?.profile?.role === "Teacher"
    && currentUserId !== overview?.profile?.id;
  const togglePublisherFollow = async () => {
    if (!overview || !onFollow) return;
    const didUpdate = await onFollow({
      target_type: "person",
      target_key: overview.profile.id,
      target_name: overview.profile.name,
      target_role: overview.profile.role,
      target_school: overview.profile.school || "",
    }, overview.isFollowing);
    if (didUpdate) {
      setOverview((current) => current && ({
        ...current,
        isFollowing: !current.isFollowing,
        followerCount: Math.max(0, current.followerCount + (current.isFollowing ? -1 : 1)),
      }));
    }
  };

  return (
    <div className="product-page resource-detail-page publisher-page">
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading"><h1>Publisher profile</h1></div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <main className="resource-detail-content publisher-profile-content">
        {error && <p role="alert" className="form-inline-error">{error}</p>}
        {!overview && !error && <p role="status">Loading publisher profile…</p>}
        {overview && (
          <>
            <section className="book-info-card publisher-profile-page-card">
              <div className="publisher-profile-main">
                <span className="publisher-avatar publisher-profile-avatar" aria-hidden="true">
                  {publisherName.split(/\s+/).map((part) => part[0]).join("").slice(0, 3).toUpperCase()}
                </span>
                <div>
                  <span className="eyebrow">{overview.profile.role || "Teacher"} publisher</span>
                  <h2>{publisherName}</h2>
                  {(overview.profile.school || overview.profile.department) && (
                    <p>{[overview.profile.school, overview.profile.department].filter(Boolean).join(" · ")}</p>
                  )}
                  {overview.profile.bio && <p>{overview.profile.bio}</p>}
                </div>
                {canFollow && (
                  <button type="button" className="primary-action-btn" onClick={() => void togglePublisherFollow()}>
                    {overview.isFollowing ? "Following" : "Follow publisher"}
                  </button>
                )}
              </div>
            </section>

            <section className="publisher-favourability">
              <div className="publisher-stat-grid">
              <article className="publisher-stat-card">
                <span className="eyebrow">Resources published</span>
                <strong>{overview.resourceCount}</strong>
                <small>Verified resources</small>
              </article>
              <article className="publisher-stat-card">
                <span className="eyebrow">Average resource rating</span>
                <strong>{overview.ratingCount ? `${overview.averageRating} / 5` : "Not rated yet"}</strong>
                <small>{overview.ratingCount} reader rating{overview.ratingCount === 1 ? "" : "s"}</small>
              </article>
              <article className="publisher-stat-card">
                <span className="eyebrow">Followers</span>
                <strong>{overview.followerCount}</strong>
                <small>Readers following this publisher</small>
              </article>
              </div>
            </section>

            <section className="book-related-section publisher-activity-section">
              <div className="book-section-heading">
                <div>
                  <span className="eyebrow">Publishing history</span>
                  <h3>Published resources and activity</h3>
                  <p>Ratings and followers show how learners respond to this publisher’s work.</p>
                </div>
              </div>
              {overview.resources.length ? (
                <div className="publisher-activity-list">
                  {overview.resources.map((item) => (
                    <article className="publisher-activity-item" key={item.id}>
                      <ContentThumbnail
                        className="publisher-activity-thumbnail"
                        image={item.image || createThumbnailPlaceholder(item.title, item.subject)}
                        alt={`${item.title} cover`}
                        sourceUrl={item.thumbnailSource}
                        credit={item.thumbnailCredit}
                        license={item.thumbnailLicense}
                      />
                      <div className="publisher-activity-copy">
                        <span className="eyebrow">{item.resourceType || item.type || "Resource"}</span>
                        <h4>{item.title}</h4>
                        <p>{[item.subject, item.form].filter(Boolean).join(" · ") || "Learn Hub resource"}</p>
                        <small>Published {item.submittedDate ? formatDate(item.submittedDate) : "date unavailable"}</small>
                      </div>
                      <div className="publisher-activity-rating">
                        <strong>{item.reviews ? `${item.rating} / 5` : "Not rated"}</strong>
                        <small>{item.reviews} rating{item.reviews === 1 ? "" : "s"}</small>
                      </div>
                      <button type="button" className="outline-button" onClick={() => onOpenResource(item)}>
                        View resource
                      </button>
                    </article>
                  ))}
                </div>
              ) : <p className="notifications-empty">No verified resources have been published yet.</p>}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function PublisherStudioPage({ onNavigate, onAction, onSubmitResource, publisherName = "" }) {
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
          <HeaderActions onNavigate={onNavigate} />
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
                      ? "Submitting…"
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

function ResourceCategoryListPage({ categories, onNavigate, onOpenCategory }) {
  return (
    <div className="product-page resource-list-page resource-categories-page">
      <header className="library-header resource-list-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Resource categories</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <div className="resource-list-content">
        <div className="resource-list-heading">
          <span className="eyebrow">Learn Hub library</span>
          <p>Select a category to view its resources.</p>
        </div>
        <div className="category-shelf">
          {categories.map((category, index) => (
            <button
              type="button"
              className="category-card"
              key={category.key}
              onClick={() => onOpenCategory(category)}
            >
              <span
                className={`category-image category-${["purple", "cream", "blue", "orange", "green", "teal"][index % 6]}`}
              >
                {category.items[0]?.image ? (
                  <img src={category.items[0].image} alt="" />
                ) : (
                  <IconBook size={34} aria-hidden="true" />
                )}
              </span>
              <span className="category-text-wrap">
                <strong>{category.name}</strong>
                <span className="category-count">
                  {category.items.length}{" "}
                  {category.items.length === 1 ? "resource" : "resources"}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ResourceDetailPage({
  resource,
  resources = [],
  returnPage,
  onNavigate,
  onAction,
  onOpenReader,
  onOpenVideoPlayer,
  onOpenResource,
  onOpenPublisher,
  onProgress,
  isInLibrary,
  isDownloaded,
  onToggleLibrary,
  onDownload,
  onFollowPublisher,
  isFollowingPublisher,
  currentUserId,
}) {
  const resourceType = resource.resourceType || resource.type;
  const isVideo = resourceType === "video";
  const isPaper = resourceType === "paper";
  const currentVideoSubject = String(
    resource.subject || resource.meta?.split("·")[0] || "",
  ).trim().toLowerCase();
  const relatedVideos = isVideo
    ? Array.from(
        new Map(
          [...resourceCatalog, ...resources]
            .filter((item) => {
              const itemType = String(
                item.resourceType || item.resource_type || item.type || "",
              ).toLowerCase();
              return (
                itemType === "video" &&
                resourceKey(item) !== resourceKey(resource) &&
                item.title !== resource.title
              );
            })
            .map((item, index) => ({
              ...item,
              _relatedness: Number(
                Boolean(
                  currentVideoSubject &&
                    String(item.subject || item.meta || "")
                      .toLowerCase()
                      .includes(currentVideoSubject),
                ),
              ),
              _relatedOrder: index,
            }))
            .sort(
              (left, right) =>
                right._relatedness - left._relatedness ||
                left._relatedOrder - right._relatedOrder,
            )
            .map(({ _relatedness, _relatedOrder, ...item }) => [
              resourceKey(item),
              item,
            ]),
        ).values(),
      ).slice(0, 3)
    : [];
  if (!isVideo && !isPaper)
    return (
      <BookDetailsPage
        resource={resource}
        resources={resources}
        returnPage={returnPage}
        onNavigate={onNavigate}
        onAction={onAction}
        onOpenReader={onOpenReader}
        onOpenResource={onOpenResource}
        onOpenPublisher={onOpenPublisher}
        isInLibrary={isInLibrary}
        isDownloaded={isDownloaded}
        onToggleLibrary={onToggleLibrary}
        onDownload={onDownload}
        onFollowPublisher={onFollowPublisher}
        isFollowingPublisher={isFollowingPublisher}
        currentUserId={currentUserId}
      />
    );
  const author =
    resource.author ||
    resource.board ||
    resource.instructor ||
    resource.teacher ||
    "Learn Hub library";
  const publisher =
    resource.contributorName || resource.school || "Learn Hub Academic Library";
  const publisherId = resource.contributorId || resource.contributor_id;
  const publisherFollow = {
    target_type: "person",
    target_key: publisherId,
    target_name: publisher,
    target_role: resource.contributorRole || "Teacher",
    target_school: resource.school || "",
  };
  const videoInformation = [
    { label: "Instructor", value: resource.instructor || resource.author || resource.teacher },
    { label: "Publisher", value: resource.contributorName || resource.school },
    { label: "Subject", value: resource.subject || resource.meta?.split("·")[0]?.trim() },
    { label: "Class / Form", value: resource.form || resource.classForm },
    { label: "Duration", value: resource.duration },
    { label: "Publication year", value: resource.year },
    { label: "Format", value: resource.format },
    { label: "Resource type", value: "Video lesson" },
  ].filter((item) => item.value);
  return (
    <div
      className={`product-page resource-detail-page${isPaper ? " past-paper-detail-page" : ""}${isVideo ? " video-details-page" : ""}`}
    >
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>
              {isVideo
                ? "Video lesson"
                : isPaper
                  ? "Past paper"
                  : "Book details"}
            </h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <main className="resource-detail-content">
        {!(isVideo && returnPage === "home") && (
          <button
            type="button"
            className="detail-back-button"
            onClick={() => onNavigate(returnPage)}
          >
            <IconChevronRight size={16} /> Back to{" "}
            {returnPage === "home" ? "Home" : "Library"}
          </button>
        )}
        <section className="resource-detail-card">
          <div className="resource-detail-cover">
            <img src={resource.image} alt={`${resource.title} cover`} />
            <span>{isVideo ? "Video lesson" : isPaper ? "Paper" : "Book"}</span>
          </div>
          <div className="resource-detail-copy">
            <span className="eyebrow">
              {resource.meta || "Learning resource"}
            </span>
            <h2>{resource.title}</h2>
            <p className="resource-detail-author">{author}</p>
            <p className="resource-detail-description">
              {isVideo
                ? "Watch this lesson at your own pace, pause when you need to take notes, and return to it from your library."
                : isPaper
                  ? "Review the examination paper, understand its format, and use it to prepare for your next assessment."
                  : "Explore this learning resource from Learn Hub and continue building your understanding step by step."}
            </p>
            <div className="resource-detail-facts">
              <span>
                <b>Type</b>
                {isVideo
                  ? "Video lesson"
                  : isPaper
                    ? "Past paper"
                    : "Study resource"}
              </span>
              <span>
                <b>{isPaper ? "Year" : isVideo ? "Duration" : "Format"}</b>
                {resource.year ||
                  resource.duration ||
                  resource.format ||
                  "Digital resource"}
              </span>
              <span>
                <b>Rating</b>
                {resource.rating ? `${resource.rating} / 5` : "New resource"}
              </span>
            </div>
            <div className="resource-detail-actions">
              <button
                type="button"
                className="primary-button"
                onClick={
                  isVideo
                    ? onOpenVideoPlayer
                    : isPaper
                      ? () => {
                          if (!isInLibrary) onToggleLibrary?.();
                        }
                      : onOpenReader
                }
              >
                {isVideo
                  ? "Start lesson"
                  : isPaper
                    ? isInLibrary
                      ? "Paper saved"
                      : "Save paper"
                    : "Start reading"}
              </button>
              {isPaper && (
                <button
                  type="button"
                  className="outline-button"
                  onClick={onOpenReader}
                >
                  Start reading
                </button>
              )}
              {!isPaper && (
                <button
                  type="button"
                  className={`outline-button ${isInLibrary ? "is-selected" : ""}`}
                  onClick={() => onToggleLibrary?.()}
                >
                  {isInLibrary ? "In my library" : "Save to library"}
                </button>
              )}
              <button
                type="button"
                className="outline-button"
                onClick={() => onDownload?.()}
              >
                {isDownloaded ? "Downloaded" : "Download"}
              </button>
            </div>
          </div>
        </section>
        {isVideo && (
          <div className="book-details-grid video-details-sections">
            <div className="book-details-main">
              <section className="book-info-card" aria-labelledby="about-video-heading">
                <span className="eyebrow">About this video</span>
                <h3 id="about-video-heading">Learn with {resource.title}</h3>
                <p>
                  {resource.description ||
                    `Study ${resource.topic || resource.subject || "this topic"} with this video lesson. Pause to take notes and revisit the lesson whenever you need.`}
                </p>
              </section>
              <section className="book-info-card" aria-labelledby="video-information-heading">
                <span className="eyebrow">Video information</span>
                <h3 id="video-information-heading">Lesson details</h3>
                <div className="book-information-list">
                  {videoInformation.map(({ label, value }) => (
                    <span key={label}>
                      <b>{label}</b>
                      {value}
                    </span>
                  ))}
                </div>
              </section>
            </div>
            <aside className="book-details-side">
              <section className="book-side-card publisher-card" aria-label="Published by">
                <span className="eyebrow">Published by</span>
                <div className="publisher-identity">
                  <span className="publisher-avatar">
                    {publisher.slice(0, 2).toUpperCase()}
                  </span>
                  <span>
                    <strong>{publisher}</strong>
                    <small>{resource.contributorRole || "Video lesson publisher"}</small>
                  </span>
                </div>
                <div className="publisher-actions">
                  <button
                    type="button"
                    className="outline-button"
                    onClick={onOpenPublisher}
                  >
                    View publisher profile
                  </button>
                  {currentUserId && publisherId && resource.contributorRole === "Teacher" && publisherId !== currentUserId && (
                    <button
                      type="button"
                      className={`text-button ${isFollowingPublisher ? "is-selected" : ""}`}
                      onClick={() => onFollowPublisher?.(publisherFollow, isFollowingPublisher)}
                    >
                      {isFollowingPublisher ? "Following" : "Follow"}
                    </button>
                  )}
                </div>
              </section>
            </aside>
          </div>
        )}
        <BookStudentRating
          resource={resource}
          resourceLabel={isVideo ? "video lesson" : "past paper"}
        />
        {isVideo && (
          <section
            className="book-related-section video-related-section"
            aria-labelledby="related-videos-heading"
          >
            <div className="book-section-heading">
              <div>
                <span className="eyebrow">Related learning</span>
                <h3 id="related-videos-heading">Related videos</h3>
              </div>
            </div>
            {relatedVideos.length ? (
              <div className="book-related-grid">
                {relatedVideos.map((item) => (
                  <button
                    type="button"
                    className="related-resource-card"
                    key={resourceKey(item)}
                    aria-label={`Watch ${item.title}`}
                    onClick={() =>
                      onOpenResource({ ...item, resourceType: "video" })
                    }
                  >
                    <img src={item.image || ""} alt="" />
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.duration || item.subject || item.meta || "Video lesson"}
                      </small>
                    </span>
                    <IconChevronRight size={15} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="notifications-empty">
                No related videos are available yet.
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function VideoPlayerPage({ resource, onNavigate, onProgress }) {
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const progressSaverRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const lastProgressReportRef = useRef(resource.progressSeconds || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(resource.progressSeconds || 0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoFeedback, setVideoFeedback] = useState(null);
  const [videoPlaybackError, setVideoPlaybackError] = useState(false);
  const videoFileName = (resource.fileName || "").toLowerCase();
  const videoMimeType = resource.fileType?.startsWith("video/") && resource.fileType !== "video/x-matroska"
    ? resource.fileType
    : /\.(mp4|m4v)$/.test(videoFileName)
      ? "video/mp4"
      : videoFileName.endsWith(".webm")
        ? "video/webm"
        : videoFileName.endsWith(".ogv")
          ? "video/ogg"
          : videoFileName.endsWith(".mov")
            ? "video/quicktime"
            : undefined;

  const showVideoFeedback = (label, Icon) => {
    window.clearTimeout(feedbackTimerRef.current);
    setVideoFeedback({ label, Icon, key: Date.now() });
    feedbackTimerRef.current = window.setTimeout(
      () => setVideoFeedback(null),
      1800,
    );
  };

  const formatTime = (time) => {
    if (!Number.isFinite(time) || time < 0) return "0:00";
    const totalSeconds = Math.floor(time);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return hours
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${minutes}:${String(seconds).padStart(2, "0")}`;
  };

  const saveVideoProgress = (video, force = false) => {
    const { currentTime, duration } = video;
    if (
      !duration ||
      (!force && Math.abs(currentTime - lastProgressReportRef.current) < 4)
    )
      return;
    lastProgressReportRef.current = currentTime;
    onProgress?.({
      progress: Math.round((currentTime / duration) * 100),
      progressSeconds: currentTime,
      durationSeconds: duration,
      pageInfo: `${Math.floor(currentTime / 60)}:${String(Math.floor(currentTime % 60)).padStart(2, "0")} watched`,
    });
  };
  progressSaverRef.current = saveVideoProgress;

  const seekBy = (seconds) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(
      0,
      Math.min(duration || Infinity, videoRef.current.currentTime + seconds),
    );
    setCurrentTime(videoRef.current.currentTime);
    saveVideoProgress(videoRef.current, true);
    showVideoFeedback(
      seconds < 0 ? "10 seconds back" : "10 seconds forward",
      seconds < 0 ? IconRewindBackward10 : IconRewindForward10,
    );
  };

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video
        .play()
        .catch((error) =>
          console.warn("Unable to start video playback:", error),
        );
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
    showVideoFeedback(
      video.muted ? "Muted" : "Sound on",
      video.muted ? IconVolumeOff : IconVolume,
    );
  };

  const changeVolume = (event, showFeedback = true) => {
    const nextVolume = Number(event.target.value);
    if (!videoRef.current) return;
    videoRef.current.volume = nextVolume;
    videoRef.current.muted = nextVolume === 0;
    setVolume(nextVolume);
    setIsMuted(nextVolume === 0);
    if (showFeedback) {
      showVideoFeedback(
        nextVolume === 0 ? "Muted" : `Volume ${Math.round(nextVolume * 100)}%`,
        nextVolume === 0 ? IconVolumeOff : IconVolume,
      );
    }
  };

  const changePlaybackRate = (event) => {
    const nextRate = Number(event.target.value);
    if (!videoRef.current) return;
    videoRef.current.playbackRate = nextRate;
    setPlaybackRate(nextRate);
    showVideoFeedback(`${nextRate}× speed`, IconPlayerPlay);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      if (document.exitFullscreen) {
        Promise.resolve(document.exitFullscreen()).catch((error) =>
          console.warn("Unable to exit fullscreen:", error),
        );
      }
    } else {
      const requestFullscreen = playerRef.current?.requestFullscreen;
      if (requestFullscreen) {
        Promise.resolve(requestFullscreen.call(playerRef.current)).catch(
          (error) => console.warn("Unable to enter fullscreen:", error),
        );
      }
    }
  };

  const handlePlayerKeyDown = (event) => {
    if (event.target.closest("button, input, select")) return;
    if (event.key === " " || event.key.toLowerCase() === "k") {
      event.preventDefault();
      togglePlayback();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekBy(-5);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      seekBy(5);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      changeVolume({ target: { value: String(Math.min(1, volume + 0.05)) } });
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      changeVolume({ target: { value: String(Math.max(0, volume - 0.05)) } });
    } else if (event.key.toLowerCase() === "m") {
      toggleMute();
    } else if (event.key.toLowerCase() === "f") {
      toggleFullscreen();
    }
  };

  useEffect(() => {
    const syncFullscreen = () => {
      const fullscreen = document.fullscreenElement === playerRef.current;
      setIsFullscreen(fullscreen);
      showVideoFeedback(
        fullscreen ? "Fullscreen" : "Exit fullscreen",
        fullscreen ? IconArrowsMaximize : IconArrowsMinimize,
      );
    };
    const saveProgress = () => {
      if (videoRef.current) progressSaverRef.current?.(videoRef.current, true);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("visibilitychange", saveProgress);
    window.addEventListener("pagehide", saveProgress);
    return () => {
      saveProgress();
      window.clearTimeout(feedbackTimerRef.current);
      document.removeEventListener("fullscreenchange", syncFullscreen);
      document.removeEventListener("visibilitychange", saveProgress);
      window.removeEventListener("pagehide", saveProgress);
    };
  }, []);

  const VideoFeedbackIcon = videoFeedback?.Icon;

  return (
    <div className="product-page resource-reader-page video-player-page">
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Video player</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <main className="resource-reader-content video-player-content">
        <button
          type="button"
          className="detail-back-button"
          onClick={() => onNavigate("resource")}
        >
          <IconChevronRight size={16} /> Back to video details
        </button>
        <section
          className={`video-player-card${isFullscreen ? " is-fullscreen" : ""}`}
          ref={playerRef}
          tabIndex={0}
          aria-label={`Video player: ${resource.title}`}
          onKeyDown={handlePlayerKeyDown}
        >
          <div className="resource-video-player">
            {resource.fileUrl || resource.videoUrl ? (
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted={isMuted}
                poster={resource.image}
                preload="metadata"
                onClick={togglePlayback}
                onLoadedMetadata={(event) => {
                  setDuration(event.currentTarget.duration || 0);
                  if (resource.progressSeconds) {
                    event.currentTarget.currentTime = resource.progressSeconds;
                    setCurrentTime(resource.progressSeconds);
                  }
                }}
                onDurationChange={(event) =>
                  setDuration(event.currentTarget.duration || 0)
                }
                onError={() => setVideoPlaybackError(true)}
                onTimeUpdate={(event) => {
                  setCurrentTime(event.currentTarget.currentTime);
                  saveVideoProgress(event.currentTarget);
                }}
                onPlay={() => {
                  setIsPlaying(true);
                  showVideoFeedback("Playing", IconPlayerPlay);
                }}
                onPause={(event) => {
                  setIsPlaying(false);
                  saveVideoProgress(event.currentTarget, true);
                  showVideoFeedback("Paused", IconPlayerPause);
                }}
                onVolumeChange={(event) => {
                  setVolume(event.currentTarget.volume);
                  setIsMuted(event.currentTarget.muted);
                }}
                onSeeking={(event) =>
                  setCurrentTime(event.currentTarget.currentTime)
                }
                onSeeked={(event) =>
                  saveVideoProgress(event.currentTarget, true)
                }
                onEnded={(event) => {
                  setIsPlaying(false);
                  setCurrentTime(event.currentTarget.duration);
                  saveVideoProgress(event.currentTarget, true);
                  onProgress?.({
                    progress: 100,
                    progressSeconds: event.currentTarget.duration,
                    durationSeconds: event.currentTarget.duration,
                    pageInfo: "Completed",
                  });
                }}
              >
                <source
                  src={resource.fileUrl || resource.videoUrl}
                  type={videoMimeType}
                />
                Your browser does not support video playback.
              </video>
            ) : (
              <p className="notifications-empty">
                No video file is attached to this resource.
              </p>
            )}
            {videoPlaybackError && (
              <p className="video-playback-error" role="alert">
                This video could not be played in your browser. The file may use an unsupported format or codec.
                {resource.fileUrl && <a href={resource.fileUrl} download={resource.fileName}> Download video</a>}
              </p>
            )}
            {videoFeedback && (
              <div
                key={videoFeedback.key}
                className="video-action-feedback"
                role="status"
                aria-live="polite"
                aria-label={videoFeedback.label}
              >
                {VideoFeedbackIcon && (
                  <VideoFeedbackIcon
                    size={34}
                    stroke={2.2}
                    aria-hidden="true"
                  />
                )}
                <span>{videoFeedback.label}</span>
              </div>
            )}
          </div>
          {(resource.fileUrl || resource.videoUrl) && (
            <div className="video-control-panel" aria-label="Video controls">
              <div className="video-seek-control">
                <label className="visually-hidden" htmlFor="video-progress">
                  Seek video
                </label>
                <input
                  id="video-progress"
                  type="range"
                  min="0"
                  max={duration || 0}
                  step="0.1"
                  value={Math.min(currentTime, duration || 0)}
                  onChange={(event) => {
                    const nextTime = Number(event.target.value);
                    if (!videoRef.current) return;
                    videoRef.current.currentTime = nextTime;
                    setCurrentTime(nextTime);
                    showVideoFeedback(formatTime(nextTime), IconPlayerPlay);
                  }}
                  style={{
                    "--video-progress": `${duration ? (currentTime / duration) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="video-controls-row">
                <div className="video-transport-controls">
                  <button
                    type="button"
                    className="video-control-button video-skip-button"
                    aria-label="Back 10 seconds"
                    onClick={() => seekBy(-10)}
                  >
                    <IconRewindBackward10 size={21} stroke={1.8} />
                  </button>
                  <button
                    type="button"
                    className="video-control-button video-play-button"
                    aria-label={isPlaying ? "Pause video" : "Play video"}
                    onClick={togglePlayback}
                  >
                    {isPlaying ? (
                      <IconPlayerPause size={22} fill="currentColor" />
                    ) : (
                      <IconPlayerPlay size={22} fill="currentColor" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="video-control-button video-skip-button"
                    aria-label="Forward 10 seconds"
                    onClick={() => seekBy(10)}
                  >
                    <IconRewindForward10 size={21} stroke={1.8} />
                  </button>
                  <span className="video-time-display" aria-live="off">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
                <div className="video-options-controls">
                  <button
                    type="button"
                    className="video-control-button"
                    aria-label={isMuted ? "Unmute video" : "Mute video"}
                    onClick={toggleMute}
                  >
                    {isMuted ? (
                      <IconVolumeOff size={20} />
                    ) : (
                      <IconVolume size={20} />
                    )}
                  </button>
                  <label className="video-volume-control">
                    <span className="visually-hidden">Volume</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={isMuted ? 0 : volume}
                      onChange={changeVolume}
                      aria-label="Volume"
                    />
                  </label>
                  <label className="video-speed-control">
                    <IconPlayerPlay size={15} aria-hidden="true" />
                    <select
                      value={playbackRate}
                      onChange={changePlaybackRate}
                      aria-label="Playback speed"
                    >
                      {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}×
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="video-control-button"
                    aria-label={
                      isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                    }
                    onClick={toggleFullscreen}
                  >
                    {isFullscreen ? (
                      <IconArrowsMinimize size={20} />
                    ) : (
                      <IconArrowsMaximize size={20} />
                    )}
                  </button>
                </div>
              </div>
              <p className="video-keyboard-hint">
                Shortcuts: Space/K play or pause · ←/→ seek · ↑/↓ volume · M
                mute · F fullscreen
              </p>
            </div>
          )}
          <div className="video-player-details">
            <span className="eyebrow">{resource.meta || "Video lesson"}</span>
            <h2>{resource.title}</h2>
            <p>
              {resource.instructor ||
                resource.author ||
                "Learn Hub contributor"}
              {resource.duration ? ` · ${resource.duration}` : ""}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

function ResourceReaderPage({ resource, returnPage, onNavigate, onProgress }) {
  const isPaper = (resource.resourceType || resource.type) === "paper";
  const fileName = resource.fileName || "";
  const isPdf = Boolean(
    resource.fileUrl &&
    (resource.fileType === "application/pdf" || /\.pdf$/i.test(fileName)),
  );
  const isDocx = Boolean(resource.fileUrl && /\.docx$/i.test(fileName));
  const docxContainerRef = useRef(null);
  const pdfReaderRef = useRef(null);
  const pageNavigationRef = useRef(null);
  const [docxError, setDocxError] = useState("");
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [activePdfPage, setActivePdfPage] = useState(1);
  const lastDocumentProgressRef = useRef(-1);

  const drawPdfPageThumbnail = (pageNumber) => {
    const sourceCanvas = pdfReaderRef.current?.querySelector(
      `.react-pdf__Page[data-page-number="${pageNumber}"] canvas`,
    );
    const thumbnailCanvas = pdfReaderRef.current?.querySelector(
      `#pdf-thumbnail-${pageNumber}`,
    );
    if (!sourceCanvas || !thumbnailCanvas) return;
    const thumbnailWidth = 82;
    thumbnailCanvas.width = thumbnailWidth;
    thumbnailCanvas.height = Math.max(
      1,
      Math.round((sourceCanvas.height * thumbnailWidth) / sourceCanvas.width),
    );
    thumbnailCanvas
      .getContext("2d")
      ?.drawImage(
        sourceCanvas,
        0,
        0,
        thumbnailCanvas.width,
        thumbnailCanvas.height,
      );
  };

  const trackDocumentScroll = (event, pageCount = 0) => {
    const container = event.currentTarget;
    const scrollableHeight = container.scrollHeight - container.clientHeight;
    const progress =
      scrollableHeight > 0
        ? Math.min(
            100,
            Math.round((container.scrollTop / scrollableHeight) * 100),
          )
        : 100;
    const pdfPages = container.querySelectorAll(".react-pdf__Page");
    let pageNumber = pageCount
      ? Math.min(
          pageCount,
          Math.max(1, Math.ceil((progress / 100) * pageCount)),
        )
      : 0;
    if (pdfPages.length) {
      const readerTop = container.getBoundingClientRect().top;
      pdfPages.forEach((page, index) => {
        if (
          page.getBoundingClientRect().top <=
          readerTop + container.clientHeight * 0.35
        ) {
          pageNumber = index + 1;
        }
      });
      setActivePdfPage(pageNumber);
    }
    if (Math.abs(progress - lastDocumentProgressRef.current) < 2) return;
    lastDocumentProgressRef.current = progress;
    onProgress?.({
      progress,
      pageInfo: pageCount
        ? `Page ${pageNumber} of ${pageCount}`
        : `${progress}% read`,
    });
  };

  const goToPdfPage = (pageNumber) => {
    const reader = pdfReaderRef.current;
    const page = reader?.querySelector(
      `.react-pdf__Page[data-page-number="${pageNumber}"]`,
    );
    if (!reader || !page) return;
    const readerTop = reader.getBoundingClientRect().top;
    const pageTop = page.getBoundingClientRect().top;
    reader.scrollTop += pageTop - readerTop - 20;
    setActivePdfPage(pageNumber);
    onProgress?.({
      progress:
        pdfPageCount > 1
          ? Math.round(((pageNumber - 1) / (pdfPageCount - 1)) * 100)
          : 0,
      pageInfo: `Page ${pageNumber} of ${pdfPageCount}`,
    });
  };

  useEffect(() => {
    const navigation = pageNavigationRef.current;
    const activePreview = navigation?.querySelector(".paper-page-link.is-active");
    if (!navigation || !activePreview) return;
    const isHorizontal = window.matchMedia("(max-width: 650px)").matches;
    if (isHorizontal) {
      const left = activePreview.getBoundingClientRect().left
        - navigation.getBoundingClientRect().left
        + navigation.scrollLeft;
      navigation.scrollTo({
        left: left - (navigation.clientWidth - activePreview.clientWidth) / 2,
        behavior: "smooth",
      });
    } else {
      const top = activePreview.getBoundingClientRect().top
        - navigation.getBoundingClientRect().top
        + navigation.scrollTop;
      navigation.scrollTo({
        top: top - (navigation.clientHeight - activePreview.clientHeight) / 2,
        behavior: "smooth",
      });
    }
  }, [activePdfPage]);

  useEffect(() => {
    if (!isDocx || !docxContainerRef.current) return undefined;
    let isActive = true;
    const renderDocument = async () => {
      try {
        const response = await fetch(resource.fileUrl);
        if (!response.ok) throw new Error("The book file could not be loaded.");
        const fileContents = await response.arrayBuffer();
        if (isActive && docxContainerRef.current) {
          await renderDocx(fileContents, docxContainerRef.current);
        }
      } catch (error) {
        if (isActive)
          setDocxError(
            error.message || "Unable to display this Word document.",
          );
      }
    };
    void renderDocument();
    return () => {
      isActive = false;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (docxContainerRef.current) docxContainerRef.current.replaceChildren();
    };
  }, [isDocx, resource.fileUrl]);

  return (
    <div className="product-page resource-reader-page">
      <header className="library-header resource-detail-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>{isPaper ? "Paper viewer" : "Reading view"}</h1>
          </div>
          <HeaderActions onNavigate={onNavigate} />
        </div>
      </header>
      <div
        className="resource-reader-background resource-reader-background-top"
        aria-hidden="true"
      />
      <div
        className="resource-reader-background resource-reader-background-bottom"
        aria-hidden="true"
      />
      <main className="resource-reader-content">
        <button
          type="button"
          className="detail-back-button"
          onClick={() => onNavigate(returnPage)}
        >
          <IconChevronRight size={16} /> Back to{" "}
          {returnPage === "home" ? "Home" : "Library"}
        </button>
        {isPdf ? (
          <div className="paper-reader-layout">
            {pdfPageCount > 0 && (
              <nav className="paper-page-sidebar" aria-label="PDF page previews">
                <div className="paper-page-heading">
                  <h2>Pages</h2>
                  <span aria-live="polite">Page {activePdfPage} of {pdfPageCount}</span>
                </div>
                <div className="paper-page-list" ref={pageNavigationRef}>
                  {Array.from({ length: pdfPageCount }, (_, index) => {
                    const pageNumber = index + 1;
                    return (
                      <button
                        type="button"
                        key={pageNumber}
                        className={`paper-page-link${activePdfPage === pageNumber ? " is-active" : ""}`}
                        aria-current={
                          activePdfPage === pageNumber ? "page" : undefined
                        }
                        aria-label={`Preview and go to page ${pageNumber} of ${pdfPageCount}`}
                        aria-controls="resource-pdf-reader"
                        onClick={() => goToPdfPage(pageNumber)}
                      >
                        <span className="paper-page-preview" aria-hidden="true">
                          <canvas
                            id={`pdf-thumbnail-${pageNumber}`}
                            className="paper-page-thumbnail"
                          />
                        </span>
                        <span className="paper-page-number">{pageNumber}</span>
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}
            <section
              ref={pdfReaderRef}
              id="resource-pdf-reader"
              className="resource-pdf-reader"
              aria-label={`Contents of ${resource.title}`}
              onScroll={(event) => trackDocumentScroll(event, pdfPageCount)}
            >
              <PdfDocument
                file={resource.fileUrl}
                onLoadSuccess={({ numPages }) => {
                  setPdfPageCount(numPages);
                  setActivePdfPage(1);
                }}
                onLoadError={(error) =>
                  setDocxError(error.message || "Unable to display this PDF.")
                }
                loading={
                  <div className="document-loading" role="status">
                    <span className="loading-spinner" aria-hidden="true" />
                    Loading document…
                  </div>
                }
              >
                <div className="resource-pdf-pages">
                  {Array.from({ length: pdfPageCount }, (_, index) => (
                    <PdfPage
                      key={`page-${index + 1}`}
                      pageNumber={index + 1}
                      width={760}
                      onRenderSuccess={() => drawPdfPageThumbnail(index + 1)}
                      renderTextLayer={false}
                      renderAnnotationLayer={false}
                    />
                  ))}
                </div>
              </PdfDocument>
              {docxError && (
                <p role="alert" className="notifications-empty">
                  {docxError}
                </p>
              )}
            </section>
          </div>
        ) : isDocx ? (
          <section
            className="resource-docx-reader"
            aria-label={`Contents of ${resource.title}`}
            onScroll={trackDocumentScroll}
          >
            <div ref={docxContainerRef} />
            {docxError && (
              <p role="alert" className="notifications-empty">
                {docxError}
              </p>
            )}
          </section>
        ) : (
          <section className="resource-file-unavailable">
            <h2>{resource.title}</h2>
            <p>
              {resource.fileUrl
                ? `The ${fileName.split(".").pop()?.toUpperCase() || "document"} format cannot be previewed here. Download the file to read it.`
                : "This resource does not have a readable file attached yet."}
            </p>
            {resource.fileUrl && (
              <a
                className="primary-button"
                href={resource.fileUrl}
                download={fileName || undefined}
              >
                Download book
              </a>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function ProfilePage({
  onOpenSettings,
  onOpenResource = () => {},
  targetId = "",
  onFollow = () => {},
  isFollowing = false,
}) {
  const [activeTab, setActiveTab] = useState("overview");
  const currentUser = useAppStore((state) => state.user);
  const updateUser = useAppStore((state) => state.updateUser);
  const showAction = useAppStore((state) => state.showAction);
  const profileDefaults = {
    name: "",
    role: "",
    form: "",
    school: "",
    department: "",
    subjects: "",
    bio: "",
    visibility: "Only me",
    email: "",
    phone: "",
    image: null,
  };
  const [profileDetails, setProfileDetails] = useState(() =>
    targetId && targetId !== currentUser?.id
      ? profileDefaults
      : {
          ...profileDefaults,
          ...(currentUser?.id ? readLocalProfile(currentUser.id) : {}),
          ...currentUser,
        },
  );
  const [draftProfile, setDraftProfile] = useState(profileDetails);
  const [profileImageError, setProfileImageError] = useState("");
  const [profileSaveError, setProfileSaveError] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(
    Boolean(targetId && targetId !== currentUser?.id),
  );
  const [profileLoadError, setProfileLoadError] = useState("");
  const [profileQuestions, setProfileQuestions] = useState([]);
  const [profileActivity, setProfileActivity] = useState([]);
  const [profileLibrary, setProfileLibrary] = useState([]);
  const [profileProgress, setProfileProgress] = useState([]);
  const [activityLoadError, setActivityLoadError] = useState("");
  const closeProfileEditor = useCallback(() => setIsEditing(false), []);
  const profileDialogRef = useDialogAccessibility(
    isEditing,
    closeProfileEditor,
  );
  const isOwnProfile = !targetId || targetId === currentUser?.id;
  const tabs = isOwnProfile
    ? ["overview", "questions", "answers", "library", "activity"]
    : ["overview"];
  const profileName = profileDetails.name || "Your profile";
  const profileImage = profileDetails.image;
  const initials = profileName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 3);
  const accountRole =
    (isOwnProfile ? currentUser?.role : profileDetails.role) ||
    profileDetails.role ||
    "Student";
  const capabilities = roleCapabilities[accountRole] || [];

  useEffect(() => {
    if (!isOwnProfile || !currentUser?.id) return undefined;
    let active = true;
    Promise.all([
      listMyBookQuestions(),
      listMyActivity(),
      listMyLibrary(),
      listMyReadingProgress(),
    ])
      .then(([questions, activity, library, progress]) => {
        if (!active) return;
        setProfileQuestions(questions);
        setProfileActivity(activity);
        setProfileLibrary(library);
        setProfileProgress(progress);
      })
      .catch((error) => {
        if (active)
          setActivityLoadError(
            error.message || "Unable to load your learning activity.",
          );
      });
    return () => {
      active = false;
    };
  }, [isOwnProfile, currentUser?.id]);

  useEffect(() => {
    if (isOwnProfile) {
      setIsLoadingProfile(false);
      setProfileLoadError("");
      setProfileDetails({
        ...profileDefaults,
        ...(currentUser?.id ? readLocalProfile(currentUser.id) : {}),
        ...currentUser,
      });
      return undefined;
    }

    let active = true;
    setIsLoadingProfile(true);
    setProfileLoadError("");
    void apiClient
      .get(`/auth/users/${encodeURIComponent(targetId)}/profile`)
      .then(({ data }) => {
        if (active) setProfileDetails({ ...profileDefaults, ...data.user });
      })
      .catch((error) => {
        if (active)
          setProfileLoadError(
            error.error || error.message || "Unable to load this profile.",
          );
      })
      .finally(() => {
        if (active) setIsLoadingProfile(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentUser?.id,
    currentUser?.role,
    currentUser?.isVerified,
    isOwnProfile,
    targetId,
  ]);

  const openEditor = () => {
    if (!isOwnProfile || !currentUser?.id) return;
    setDraftProfile({ ...profileDetails });
    setProfileImageError("");
    setProfileSaveError("");
    setIsEditing(true);
  };

  const handleImageChange = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const supportedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!supportedTypes.includes(file.type)) {
      setProfileImageError("Please choose a JPG, PNG, or WEBP image.");
      event.target.setCustomValidity(
        "Please choose a JPG, PNG, or WEBP image.",
      );
      event.target.reportValidity();
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileImageError("Profile pictures must be smaller than 5 MB.");
      event.target.setCustomValidity(
        "Profile pictures must be smaller than 5 MB.",
      );
      event.target.reportValidity();
      event.target.value = "";
      return;
    }
    event.target.setCustomValidity("");
    const reader = new FileReader();
    reader.onload = () => {
      setDraftProfile((currentProfile) => ({
        ...currentProfile,
        image: reader.result,
      }));
      setProfileImageError("");
    };
    reader.onerror = () =>
      setProfileImageError(
        "The image could not be read. Please try another file.",
      );
    reader.readAsDataURL(file);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!draftProfile.name.trim() || profileImageError || isSavingProfile)
      return;
    const savedProfile = {
      ...draftProfile,
      role: currentUser.role,
      email: currentUser.email,
      name: draftProfile.name.trim(),
      subjects: draftProfile.subjects.trim(),
      bio: draftProfile.bio.trim(),
    };
    setProfileSaveError("");
    setIsSavingProfile(true);
    try {
      const serverProfile = currentUser?.id
        ? await updateMyProfile({
            name: savedProfile.name,
            school: savedProfile.school,
            form: savedProfile.form,
            department: savedProfile.department,
            subjects: savedProfile.subjects,
            phone: savedProfile.phone,
            bio: savedProfile.bio,
            visibility: savedProfile.visibility,
          })
        : savedProfile;
      const mergedProfile = {
        ...savedProfile,
        ...serverProfile,
        image: savedProfile.image,
      };
      if (currentUser?.id) saveLocalProfile(currentUser.id, mergedProfile);

      setProfileDetails(mergedProfile);
      updateUser({
        ...serverProfile,
        name: mergedProfile.name,
        image: mergedProfile.image,
      });
      showAction("Profile changes saved.");
      setIsEditing(false);
    } catch {
      setProfileSaveError(
        "Unable to save your profile right now. Please try again.",
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const renderAvatar = (className) =>
    profileImage ? (
      <img
        className={`${className} profile-image`}
        src={profileImage}
        alt={`${profileName} profile`}
      />
    ) : (
      <div className={className}>{initials}</div>
    );

  return (
    <div className="product-page profile-page">
      <header className="library-header profile-page-header">
        <div className="library-header-content">
          <div className="page-heading">
            <h1>Profile</h1>
          </div>
          <HeaderActions
            onNavigate={onOpenSettings}
            user={{
              ...defaultCurrentUser,
              name: profileDetails.name,
              initials,
              role: `${profileDetails.role} · ${profileDetails.form}`,
              school: profileDetails.school,
              image: profileDetails.image,
            }}
          />
        </div>
      </header>
      <div
        className="profile-background profile-background-top"
        aria-hidden="true"
      />
      <div
        className="profile-background profile-background-bottom"
        aria-hidden="true"
      />
      <header className="profile-hero">
        <div className="profile-hero-main">
          {renderAvatar("profile-avatar profile-avatar-hero")}
          <div>
            <h1>{profileName}</h1>
            <p className="profile-role">
              {profileDetails.role} <span>·</span> {profileDetails.form}
            </p>
            {isOwnProfile && (
              <>
                <p className="profile-school">
                  <IconSchool size={15} /> {profileDetails.school}{" "}
                  <span>·</span> {profileDetails.department}
                </p>
                <p className="profile-bio">{profileDetails.bio}</p>
                <span className="visibility-indicator">
                  <IconEye size={14} /> Visible to{" "}
                  {profileDetails.visibility.toLowerCase()}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="profile-actions">
          {isOwnProfile && currentUser?.id && (
            <>
              <button
                type="button"
                className="outline-button"
                onClick={onOpenSettings}
              >
                <IconAdjustments size={15} /> Settings
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={openEditor}
              >
                <IconEdit size={15} /> Edit profile
              </button>
            </>
          )}
          {!isOwnProfile && accountRole === "Teacher" && currentUser?.id && (
            <button
              type="button"
              className="primary-button"
              aria-pressed={isFollowing}
              onClick={() =>
                onFollow({
                  target_type: "person",
                  target_key: targetId,
                  target_name: profileName,
                  target_school: profileDetails.school || "",
                  target_role: "Teacher",
                })
              }
            >
              {isFollowing ? "Following" : "Follow teacher"}
            </button>
          )}
        </div>
      </header>
      <nav className="profile-tabs" aria-label="Profile sections">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? "active" : ""}
            onClick={() => setActiveTab(tab)}
          >
            {tab[0].toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </nav>
      {!isOwnProfile && activeTab === "overview" && (
        <section
          className="profile-content public-profile-information"
          aria-label="Profile information"
        >
          <div className="profile-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Profile</span>
                <h2>Profile information</h2>
              </div>
              <IconUser size={18} />
            </div>
            {profileDetails.bio && (
              <p className="profile-public-bio">{profileDetails.bio}</p>
            )}
            <div className="profile-public-facts">
              {profileDetails.school && (
                <div>
                  <span>School</span>
                  <strong>{profileDetails.school}</strong>
                </div>
              )}
              {profileDetails.form && (
                <div>
                  <span>Form</span>
                  <strong>{profileDetails.form}</strong>
                </div>
              )}
              {profileDetails.department && (
                <div>
                  <span>Department</span>
                  <strong>{profileDetails.department}</strong>
                </div>
              )}
              {profileDetails.phone && (
                <div>
                  <span>Phone</span>
                  <strong>{profileDetails.phone}</strong>
                </div>
              )}
            </div>
            {profileDetails.subjects && (
              <>
                <h3 className="profile-public-subject-title">Subjects</h3>
                <div className="subject-list">
                  {profileDetails.subjects
                    .split(",")
                    .map((subject) => subject.trim())
                    .filter(Boolean)
                    .map((subject) => (
                      <span key={subject}>{subject}</span>
                    ))}
                </div>
              </>
            )}
            {!isLoadingProfile &&
              !profileDetails.bio &&
              !profileDetails.school &&
              !profileDetails.form &&
              !profileDetails.department &&
              !profileDetails.phone &&
              !profileDetails.subjects && (
                <p className="notifications-empty">
                  This user has not shared profile information.
                </p>
              )}
          </div>
        </section>
      )}
      <div
        className={`profile-content ${isOwnProfile ? "is-own-profile" : "is-public-profile"}`}
      >
        {profileLoadError && (
          <p className="profile-load-error" role="alert">
            {profileLoadError}
          </p>
        )}
        {isLoadingProfile && (
          <p className="profile-loading" role="status">
            Loading profile…
          </p>
        )}
        {activeTab === "overview" && (
          <>
            <section
              className="profile-panel role-access-panel"
              aria-label="Account role and access"
            >
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">Account access</span>
                  <h2>
                    {isOwnProfile
                      ? `You signed in as ${accountRole}`
                      : `Profile role: ${accountRole}`}
                  </h2>
                </div>
                <IconShieldCheck size={18} />
              </div>
              {accountRole === "Teacher" && (
                <p className="profile-verification-status">
                  {(
                    isOwnProfile
                      ? currentUser?.isVerified
                      : profileDetails.isVerified
                  )
                    ? "Teacher account verified"
                    : "Teacher account pending Admin verification"}
                </p>
              )}
              <ul>
                {capabilities.map((capability) => (
                  <li key={capability}>{capability}</li>
                ))}
              </ul>
            </section>
            {isOwnProfile && (
              <div className="profile-grid">
                <section className="profile-panel">
                  <div className="panel-heading">
                    <div>
                      <span className="eyebrow">Learning focus</span>
                      <h2>My departments</h2>
                    </div>
                    <IconBook2 size={18} />
                  </div>
                  {profileDetails.department ? (
                    <div className="profile-chip-row">
                      <span className="profile-chip primary">
                        {profileDetails.department}
                      </span>
                    </div>
                  ) : (
                    <p className="notifications-empty">
                      Add your department in profile settings.
                    </p>
                  )}
                  <div className="panel-heading panel-heading-spaced">
                    <div>
                      <span className="eyebrow">Subjects</span>
                      <h2>Preferred subjects</h2>
                    </div>
                  </div>
                  {profileDetails.subjects ? (
                    <div className="subject-list">
                      {profileDetails.subjects
                        .split(",")
                        .filter(Boolean)
                        .map((subject) => (
                          <span key={subject.trim()}>{subject.trim()}</span>
                        ))}
                    </div>
                  ) : (
                    <p className="notifications-empty">No subjects added.</p>
                  )}
                </section>
                <section className="profile-panel progress-panel">
                  <div className="panel-heading">
                    <div>
                      <span className="eyebrow">Learning activity</span>
                      <h2>Progress</h2>
                    </div>
                    <IconAward size={18} />
                  </div>
                  <p>
                    Your learning progress will appear here as you use the
                    library.
                  </p>
                </section>
              </div>
            )}
          </>
        )}
        {activityLoadError && (
          <p className="profile-load-error" role="alert">
            {activityLoadError}
          </p>
        )}
        {activeTab === "questions" && (
          <section className="profile-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Book discussions</span>
                <h2>Your questions</h2>
              </div>
              <IconQuestionMark size={20} />
            </div>
            {profileQuestions.filter(
              (item) =>
                !item.authorId ||
                String(item.authorId) === String(currentUser?.id),
            ).length ? (
              profileQuestions
                .filter(
                  (item) =>
                    !item.authorId ||
                    String(item.authorId) === String(currentUser?.id),
                )
                .map((item) => (
                  <article className="profile-activity-item" key={item.id}>
                    <h3>{item.resourceTitle || "Book question"}</h3>
                    <p>{item.question}</p>
                    <small>
                      {item.createdAt
                        ? formatDate(item.createdAt)
                        : "Recently asked"}
                    </small>
                  </article>
                ))
            ) : (
              <p className="notifications-empty">
                Questions you ask about books will appear here.
              </p>
            )}
          </section>
        )}
        {activeTab === "answers" && (
          <section className="profile-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Book discussions</span>
                <h2>Answers from {profileName}</h2>
              </div>
              <IconMessageCircle2 size={20} />
            </div>
            {profileQuestions.filter(
              (item) =>
                String(item.answeredById) === String(currentUser?.id) &&
                item.answer,
            ).length ? (
              profileQuestions
                .filter(
                  (item) =>
                    String(item.answeredById) === String(currentUser?.id) &&
                    item.answer,
                )
                .map((item) => (
                  <article className="profile-activity-item" key={item.id}>
                    <h3>{item.resourceTitle || "Book question"}</h3>
                    <p>
                      <strong>Question:</strong> {item.question}
                    </p>
                    <p>
                      <strong>Your answer:</strong> {item.answer}
                    </p>
                  </article>
                ))
            ) : (
              <p className="notifications-empty">
                Your answers to book questions will appear here.
              </p>
            )}
          </section>
        )}
        {activeTab === "library" && (
          <section className="profile-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Saved learning</span>
                <h2>Your library</h2>
              </div>
              <IconBook size={20} />
            </div>
            {profileLibrary.length ? (
              <div className="profile-resource-list">
                {profileLibrary.map((resource) => (
                  <article className="profile-activity-item" key={resource.id}>
                    <h3>{resource.title}</h3>
                    <p>
                      {resource.subject || resource.meta || "Learning resource"}
                      {resource.author ? ` · ${resource.author}` : ""}
                    </p>
                    <button
                      className="outline-button"
                      type="button"
                      onClick={() => onOpenResource(resource)}
                    >
                      Open resource
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="notifications-empty">
                Resources you save will appear here.
              </p>
            )}
            {profileProgress.length > 0 && (
              <>
                <h3>Continue learning</h3>
                {profileProgress.map((item) => (
                  <article
                    className="profile-activity-item"
                    key={`progress-${item.id}`}
                  >
                    <h3>{item.title}</h3>
                    <p>
                      {item.progress || 0}% complete ·{" "}
                      {item.pageInfo || "Reading started"}
                    </p>
                    <button
                      className="outline-button"
                      type="button"
                      onClick={() => onOpenResource(item)}
                    >
                      Continue
                    </button>
                  </article>
                ))}
              </>
            )}
          </section>
        )}
        {activeTab === "activity" && (
          <section className="profile-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Recent activity</span>
                <h2>Your Learn Hub activity</h2>
              </div>
              <IconEye size={20} />
            </div>
            {profileActivity.length || profileProgress.length ? (
              <>
                {profileActivity.map((item) => (
                  <article
                    className="profile-activity-item"
                    key={`${item.type}-${item.id}`}
                  >
                    <h3>
                      {item.type === "comment"
                        ? "Commented on a discussion"
                        : "Shared a discussion"}
                    </h3>
                    <p>
                      {item.content ||
                        item.body ||
                        item.text ||
                        "Community activity"}
                    </p>
                    <small>
                      {item.createdAt ? formatDate(item.createdAt) : ""}
                    </small>
                  </article>
                ))}
                {profileProgress.map((item) => (
                  <article
                    className="profile-activity-item"
                    key={`activity-${item.id}`}
                  >
                    <h3>Studied {item.title}</h3>
                    <p>
                      {item.progress || 0}% complete ·{" "}
                      {item.pageInfo || "Reading started"}
                    </p>
                  </article>
                ))}
              </>
            ) : (
              <p className="notifications-empty">
                Your questions, discussions, and reading progress will appear
                here.
              </p>
            )}
            <button
              type="button"
              className="outline-button"
              onClick={onOpenSettings}
            >
              Review privacy settings
            </button>
          </section>
        )}
      </div>
      {isEditing && (
        <div className="profile-modal-backdrop" role="presentation">
          <form
            ref={profileDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-editor-title"
            className="profile-editor"
            onSubmit={saveProfile}
          >
            <div className="profile-editor-heading">
              <div>
                <span className="eyebrow">Profile details</span>
                <h2 id="profile-editor-title">Edit profile</h2>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close profile editor"
                onClick={closeProfileEditor}
              >
                ×
              </button>
            </div>
            <div className="profile-editor-avatar">
              {draftProfile.image ? (
                <img
                  className="profile-image"
                  src={draftProfile.image}
                  alt="Profile preview"
                />
              ) : (
                <div className="profile-avatar profile-avatar-hero">
                  {initials}
                </div>
              )}
              <label className="upload-button">
                <IconPhoto size={15} /> Change picture
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                />
              </label>
            </div>
            {profileImageError && (
              <p className="form-inline-error" role="alert">
                {profileImageError}
              </p>
            )}
            {profileSaveError && (
              <p className="form-inline-error" role="alert">
                {profileSaveError}
              </p>
            )}
            <div className="profile-editor-grid">
              <label className="profile-field">
                Full name
                <input
                  type="text"
                  value={draftProfile.name}
                  onChange={(event) =>
                    setDraftProfile({
                      ...draftProfile,
                      name: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="profile-field">
                Role
                <input type="text" value={draftProfile.role} readOnly />
              </label>
              <label className="profile-field">
                Class / Form
                <select
                  value={draftProfile.form}
                  onChange={(event) =>
                    setDraftProfile({
                      ...draftProfile,
                      form: event.target.value,
                    })
                  }
                >
                  <option value="">Choose a form</option>
                  <option>Form 1</option>
                  <option>Form 2</option>
                  <option>Form 3</option>
                  <option>Form 4</option>
                </select>
              </label>
              <label className="profile-field">
                School
                <input
                  type="text"
                  value={draftProfile.school}
                  onChange={(event) =>
                    setDraftProfile({
                      ...draftProfile,
                      school: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="profile-field">
                Department
                <input
                  type="text"
                  value={draftProfile.department}
                  onChange={(event) =>
                    setDraftProfile({
                      ...draftProfile,
                      department: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label className="profile-field">
                Visibility
                <select
                  value={draftProfile.visibility}
                  onChange={(event) =>
                    setDraftProfile({
                      ...draftProfile,
                      visibility: event.target.value,
                    })
                  }
                >
                  <option>My school</option>
                  <option>My class</option>
                  <option>Everyone</option>
                  <option>Only me</option>
                </select>
              </label>
              <label className="profile-field">
                Email address
                <input type="email" value={draftProfile.email} readOnly />
              </label>
              <label className="profile-field">
                Phone number
                <input
                  type="tel"
                  value={draftProfile.phone}
                  onChange={(event) =>
                    setDraftProfile({
                      ...draftProfile,
                      phone: event.target.value,
                    })
                  }
                />
              </label>
            </div>
            <label className="profile-field">
              Preferred subjects
              <input
                type="text"
                value={draftProfile.subjects}
                onChange={(event) =>
                  setDraftProfile({
                    ...draftProfile,
                    subjects: event.target.value,
                  })
                }
                placeholder="Add subjects separated by commas"
              />
            </label>
            <label className="profile-field">
              Bio
              <textarea
                value={draftProfile.bio}
                onChange={(event) =>
                  setDraftProfile({ ...draftProfile, bio: event.target.value })
                }
                maxLength={240}
              />
            </label>
            <p className="profile-editor-note">
              Your profile details are shown according to your visibility
              setting.
            </p>
            <div className="profile-editor-actions">
              <button
                type="button"
                className="outline-button"
                onClick={closeProfileEditor}
                disabled={isSavingProfile}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={isSavingProfile}
              >
                {isSavingProfile ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function AppContent() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [activeTab, setActiveTab] = useState("all");
  const [isHeaderShrunk, setIsHeaderShrunk] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState("All STEM");
  const { currentPage, setCurrentPage, navigateTo } = useAppNavigation();
  const [settingsPreferences, setSettingsPreferences] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...readStoredValue(SETTINGS_STORAGE_KEY, {}),
  }));
  const updateSettingPreference = (key, value) => {
    if (
      key === "push-notifications" &&
      value &&
      window.Notification?.permission === "default"
    ) {
      void window.Notification.requestPermission().catch((error) =>
        console.warn("Unable to request browser notification permission:", error),
      );
    }
    setSettingsPreferences((currentPreferences) => {
      const updatedPreferences = { ...currentPreferences, [key]: value };
      writeStoredValue(SETTINGS_STORAGE_KEY, updatedPreferences);
      return updatedPreferences;
    });
  };
  const resetRecommendationHistory = () => {
    setRecommendationInteractions([]);
    setRecommendationSearches([]);
    showGlobalAction("Recommendation history reset.");
  };
  const showHomeSection = (...filters) =>
    activeTab === "all" || filters.includes(activeTab);

  useEffect(() => {
    const openMobileMenu = () => setIsMobileMenuOpen(true);
    window.addEventListener("open-mobile-scholastic-menu", openMobileMenu);
    return () =>
      window.removeEventListener("open-mobile-scholastic-menu", openMobileMenu);
  }, []);
  const [selectedResource, setSelectedResource] = useState(null);
  const [resourceReturnPage, setResourceReturnPage] = useState("home");
  const [resourceCollection, setResourceCollection] = useState(null);
  const [personalCollections, setPersonalCollections] = useState([]);
  const actionMessage = useAppStore((state) => state.actionMessage);
  const showGlobalAction = useAppStore((state) => state.showAction);
  const authenticatedUser = useAppStore((state) => state.user);
  const replaceServerNotifications = useAppStore((state) => state.replaceServerNotifications);
  const clearStoredNotifications = useAppStore((state) => state.clearStoredNotifications);
  const canOpenPublisherStudio = hasRole(authenticatedUser, "Admin", "Teacher");
  const canPublishResources =
    hasRole(authenticatedUser, "Admin") ||
    (hasRole(authenticatedUser, "Teacher") && authenticatedUser.isVerified);
  const canReviewResources = hasRole(authenticatedUser, "Admin");
  const [publisherAccess, setPublisherAccess] = useState(null);
  const [publisherAccessRetry, setPublisherAccessRetry] = useState(0);
  const [isVerificationPendingDialogOpen, setIsVerificationPendingDialogOpen] =
    useState(false);
  const hasSavedSession = Boolean(
    window.localStorage.getItem("learnhub-local-session"),
  );
  useEffect(() => {
    let active = true;
    if (!authenticatedUser?.id) {
      clearStoredNotifications();
      return () => { active = false; };
    }
    clearStoredNotifications();
    const refreshNotifications = async () => {
      try {
        const latest = await listNotifications();
        if (active) replaceServerNotifications(latest);
      } catch (error) {
        if (active) console.warn("Unable to refresh notifications:", error);
      }
    };
    void refreshNotifications();
    const interval = window.setInterval(refreshNotifications, 20000);
    window.addEventListener("focus", refreshNotifications);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshNotifications);
    };
  }, [authenticatedUser?.id, clearStoredNotifications, replaceServerNotifications]);
  const isTeacherPublisher = hasRole(authenticatedUser, "Teacher");
  const currentPublisherAccess =
    publisherAccess?.userId === authenticatedUser?.id
      ? publisherAccess.status
      : isTeacherPublisher && hasSavedSession
        ? "checking"
        : canPublishResources
          ? "verified"
          : "pending";
  useEffect(() => {
    if (
      currentPage !== "publisher-studio" ||
      !isTeacherPublisher ||
      !authenticatedUser?.id ||
      !hasSavedSession
    )
      return undefined;

    let active = true;
    setPublisherAccess({ userId: authenticatedUser.id, status: "checking" });
    refreshLocalSession()
      .then((user) => {
        if (!active || user.id !== authenticatedUser.id) return;
        useAppStore.getState().updateUser(user);
        setPublisherAccess({
          userId: user.id,
          status: user.isVerified ? "verified" : "pending",
        });
        if (user.isVerified) {
          setIsVerificationPendingDialogOpen(false);
        }
      })
      .catch((error) => {
        console.error("Unable to verify Teacher publishing access:", error);
        if (active) {
          setPublisherAccess({
            userId: authenticatedUser.id,
            status: "error",
            message:
              error.message || "Unable to verify your account right now.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [
    currentPage,
    authenticatedUser?.id,
    isTeacherPublisher,
    hasSavedSession,
    publisherAccessRetry,
  ]);
  useEffect(() => {
    if (
      !authenticatedUser?.id ||
      !window.localStorage.getItem("learnhub-local-session")
    )
      return undefined;
    let active = true;
    let isRefreshing = false;
    const syncCurrentUser = async () => {
      if (isRefreshing) return;
      isRefreshing = true;
      try {
        const user = await refreshLocalSession();
        if (active && user.id === authenticatedUser.id) {
          useAppStore.getState().updateUser(user);
          if (currentPage === "publisher-studio" && isTeacherPublisher) {
            setPublisherAccess({
              userId: user.id,
              status: user.isVerified ? "verified" : "pending",
            });
          }
        }
      } catch (error) {
        console.error(
          "Unable to refresh the signed-in Learn Hub account:",
          error,
        );
      } finally {
        isRefreshing = false;
      }
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void syncCurrentUser();
    };
    void syncCurrentUser();
    const refreshInterval =
      currentPage === "publisher-studio" && isTeacherPublisher ? 5000 : 30000;
    const interval = window.setInterval(syncCurrentUser, refreshInterval);
    window.addEventListener("focus", syncCurrentUser);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", syncCurrentUser);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [authenticatedUser?.id, currentPage, isTeacherPublisher]);
  const isStudentAccount = hasRole(authenticatedUser, "Student");
  const reminderProcessingRef = useRef(new Set());
  const deliveredReminderIdsRef = useRef(new Set());
  const inAppNotificationsEnabled =
    settingsPreferences["in-app-notifications"] ?? true;
  const pushNotificationsEnabled =
    settingsPreferences["push-notifications"] ?? true;
  useEffect(() => {
    if (!authenticatedUser?.id || !isStudentAccount) return undefined;
    let active = true;
    const checkReminders = async () => {
      try {
        const reminders = await getDueEventReminders();
        if (!active) return;
        for (const reminder of reminders) {
          if (!active) break;
          const reminderId = String(reminder.id || '');
          const reminderKey = `${authenticatedUser.id}:${reminderId}`;
          if (!reminderId || reminderProcessingRef.current.has(reminderKey)) continue;
          reminderProcessingRef.current.add(reminderKey);
          try {
            let delivered = deliveredReminderIdsRef.current.has(reminderKey);
            const detail = `${reminder.title} is starting now${reminder.location ? ` · ${reminder.location}` : ''}`;
            if (!delivered && pushNotificationsEnabled && window.Notification && window.Notification.permission === 'granted') {
              try {
                new window.Notification('Learn Hub event starting', {
                  body: detail,
                  tag: `event-${reminderId}`,
                });
                delivered = true;
              } catch (notificationError) {
                console.error('Unable to show a browser event notification:', notificationError);
              }
            }
            if (!delivered && inAppNotificationsEnabled) {
              useAppStore.getState().addNotification({ title: 'Event starting now', detail });
              useAppStore.getState().showAction(detail, 8000);
              delivered = true;
            }
            if (delivered) {
              deliveredReminderIdsRef.current.add(reminderKey);
              await acknowledgeEventReminder(reminderId);
            }
          } catch (deliveryError) {
            console.error('Unable to acknowledge event reminder delivery:', deliveryError);
          } finally {
            reminderProcessingRef.current.delete(reminderKey);
          }
        }
      } catch (error) {
        console.error("Unable to check event reminders:", error);
      }
    };
    void checkReminders();
    const timer = window.setInterval(() => {
      void checkReminders();
    }, 15000);
    window.addEventListener("focus", checkReminders);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", checkReminders);
    };
  }, [
    authenticatedUser?.id,
    isStudentAccount,
    inAppNotificationsEnabled,
    pushNotificationsEnabled,
  ]);
  const profileTargetId = pathname.match(/^\/profile\/([^/]+)$/)?.[1] || "";
  const publisherTargetId = pathname.match(/^\/publisher\/([^/]+)$/)?.[1] || "";
  const recommendationOwnerId = authenticatedUser?.id || "guest";
  const [libraryResourceKeys, setLibraryResourceKeys] = useSetStorageState(
    "learnhub-library-keys",
    [...libraryItems, ...savedResources].map(resourceKey),
  );
  const [downloadedResourceKeys, setDownloadedResourceKeys] =
    useSetStorageState(
      "learnhub-downloaded-keys",
      libraryItems.map(resourceKey),
    );
  const [postedResources, setPostedResources] = useLocalStorageState(
    "learnhub-posted-resources",
    [],
  );
  const searchPageQuery =
    currentPage === "search-results"
      ? new URLSearchParams(search).get("q") || ""
      : "";
  const searchPageCategory =
    currentPage === "search-results"
      ? new URLSearchParams(search).get("category") || "all"
      : "all";
  const searchCategoryLabel = {
    sciences: "Sciences & STEM",
    math: "Mathematics",
    languages: "Languages & Literature",
    social: "Social Studies",
    business: "Business & Commerce",
  }[searchPageCategory];
  const [documentSearch, setDocumentSearch] = useState({
    query: "",
    status: "idle",
    results: [],
    total: 0,
    error: "",
  });
  useEffect(() => {
    const query = searchPageQuery.trim();
    if (!query) {
      setDocumentSearch({
        query: "",
        status: "idle",
        results: [],
        total: 0,
        error: "",
      });
      return undefined;
    }

    let isCurrentSearch = true;
    setDocumentSearch({
      query,
      status: "loading",
      results: [],
      total: 0,
      error: "",
    });
    searchResources(query, 1, 20, searchPageCategory)
      .then((response) => {
        if (!Array.isArray(response?.results)) {
          throw new Error("The search service returned an invalid response.");
        }
        if (isCurrentSearch) {
          setDocumentSearch({
            query,
            status: "complete",
            results: response.results,
            total: Number.isFinite(response.total)
              ? response.total
              : response.results.length,
            error: "",
          });
        }
      })
      .catch((error) => {
        if (!isCurrentSearch) return;
        setDocumentSearch({
          query,
          status: "error",
          results: [],
          total: 0,
          error:
            (typeof error === "string" && error) ||
            error?.error ||
            error?.message ||
            "The search service is unavailable. Please try again.",
        });
      });

    return () => {
      isCurrentSearch = false;
    };
  }, [searchPageQuery, searchPageCategory]);
  const [readingProgress, setReadingProgress] = useLocalStorageState(
    "learnhub-reading-progress",
    [],
  );
  useEffect(() => {
    if (!authenticatedUser?.id) return undefined;
    let active = true;
    Promise.all([listMyLibrary(), listMyReadingProgress()])
      .then(([saved, progress]) => {
        if (!active) return;
        setLibraryResourceKeys(new Set(saved.map(resourceKey)));
        setReadingProgress(progress);
      })
      .catch((error) => console.warn("Unable to sync your library:", error));
    return () => {
      active = false;
    };
  }, [authenticatedUser?.id, setLibraryResourceKeys, setReadingProgress]);
  useEffect(() => {
    if (!authenticatedUser?.id) {
      setPersonalCollections([]);
      return undefined;
    }
    let active = true;
    listMyCollections()
      .then((collections) => {
        if (active) setPersonalCollections(collections);
      })
      .catch((error) => console.warn("Unable to load your collections:", error));
    return () => {
      active = false;
    };
  }, [authenticatedUser?.id, currentPage]);
  const [recommendationSearches, setRecommendationSearches] =
    useLocalStorageState("learnhub-recommendation-searches", []);
  const [recommendationInteractions, setRecommendationInteractions] =
    useLocalStorageState("learnhub-recommendation-interactions", []);
  const [resourceFileUrls, setResourceFileUrls] = useState({});
  const resourceFileUrlsRef = useRef({});
  const [feedPosts, setFeedPosts] = useState(() =>
    isCloudBackendEnabled
      ? []
      : readStoredValue("learnhub-feed-posts", []).filter(
          (post) => !/^post-[1-8]$/.test(post.id),
        ),
  );
  const sharedPostId = new URLSearchParams(search).get("post");
  useEffect(() => {
    if (
      currentPage !== "discover" ||
      !sharedPostId ||
      !feedPosts.some((post) => String(post.id) === sharedPostId)
    )
      return undefined;
    const timer = window.setTimeout(
      () =>
        document
          .getElementById(`discover-post-${sharedPostId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      120,
    );
    return () => window.clearTimeout(timer);
  }, [currentPage, feedPosts, sharedPostId]);
  const [discoverDraft, setDiscoverDraft] = useState("");
  const [discoverImage, setDiscoverImage] = useState("");
  const [discoverImageName, setDiscoverImageName] = useState("");
  const [discoverImageMeta, setDiscoverImageMeta] = useState({
    type: "",
    size: 0,
    width: 0,
    height: 0,
  });
  const [discoverPostType, setDiscoverPostType] = useState("question");
  const [discoverSubject, setDiscoverSubject] = useState("");
  const [discoverDepartment, setDiscoverDepartment] = useState("");
  const [discoverClass, setDiscoverClass] = useState("");
  const [discoverTopic, setDiscoverTopic] = useState("");
  const [discoverRelatedResource, setDiscoverRelatedResource] = useState("");
  const [discoverImageAlt, setDiscoverImageAlt] = useState("");
  const [discoverImageCaption, setDiscoverImageCaption] = useState("");
  const [discoverValidationErrors, setDiscoverValidationErrors] = useState([]);
  const [isDiscoverPreviewOpen, setIsDiscoverPreviewOpen] = useState(false);
  const discoverDraftsStorageKey =
    isCloudBackendEnabled && authenticatedUser?.id
      ? `learnhub-discover-drafts-${authenticatedUser.id}`
      : "learnhub-discover-drafts";
  const composerDraftStorageKey =
    isCloudBackendEnabled && authenticatedUser?.id
      ? `learnhub-discover-composer-draft-${authenticatedUser.id}`
      : "learnhub-discover-composer-draft";
  const [, setDiscoverDraftPosts] = useLocalStorageState(
    discoverDraftsStorageKey,
    [],
  );
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [isPostImageDragging, setIsPostImageDragging] = useState(false);
  const [discoverFeedFilter, setDiscoverFeedFilter] = useState("all");
  const [discoverSearch, setDiscoverSearch] = useState("");
  const [isDiscoverSearchOpen, setIsDiscoverSearchOpen] = useState(false);
  const [activeReelPost, setActiveReelPost] = useState(null);
  const [feedInteractions, setFeedInteractions] = useState(() => {
    if (isCloudBackendEnabled) return {};
    return Object.fromEntries(
      Object.entries(readStoredValue("learnhub-feed-interactions", {})).filter(
        ([postId]) => !/^post-[1-8]$/.test(postId),
      ),
    );
  });
  const [postComments, setPostComments] = useState(() => {
    if (isCloudBackendEnabled) return {};
    return Object.fromEntries(
      Object.entries(readStoredValue("learnhub-post-comments", {})).filter(
        ([postId]) => !/^post-[1-8]$/.test(postId),
      ),
    );
  });
  const [commentDrafts, setCommentDrafts] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [openCommentPosts, setOpenCommentPosts] = useState({});
  const [activeReply, setActiveReply] = useState(null);
  const [editingComment, setEditingComment] = useState(null);
  const [commentPages, setCommentPages] = useState({});
  const [postMenuOpen, setPostMenuOpen] = useState(null);
  const [editingPostId, setEditingPostId] = useState(null);
  const [editingPostDraft, setEditingPostDraft] = useState("");
  const [hiddenPostIds, setHiddenPostIds] = useState(() =>
    isCloudBackendEnabled
      ? []
      : readStoredValue("learnhub-hidden-post-ids", []).filter(
          (postId) => !/^post-[1-8]$/.test(postId),
        ),
  );
  const [reportedPostIds, setReportedPostIds] = useState(() =>
    isCloudBackendEnabled
      ? []
      : readStoredValue("learnhub-reported-post-ids", []).filter(
          (postId) => !/^post-[1-8]$/.test(postId),
        ),
  );
  const [, setPostReports] = useState(() =>
    isCloudBackendEnabled ? [] : readStoredValue("learnhub-post-reports", []),
  );
  const [reportDialogPost, setReportDialogPost] = useState(null);
  const [reportCategory, setReportCategory] = useState("spam");
  const [pendingFeedAction, setPendingFeedAction] = useState(null);
  const [feedNotifications, setFeedNotifications] = useState([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [feedOwnerId, setFeedOwnerId] = useState(null);
  const currentUser = authenticatedUser
    ? {
        ...defaultCurrentUser,
        ...authenticatedUser,
        initials:
          authenticatedUser.name
            ?.split(/\s+/)
            .map((part) => part[0])
            .join("")
            .slice(0, 3) || "LH",
        role: `${authenticatedUser.role || "Student"}${authenticatedUser.form ? ` · ${authenticatedUser.form}` : ""}`,
        roleValue: authenticatedUser.role || "Student",
      }
    : defaultCurrentUser;
  const [feedFollows, setFeedFollows] = useState(() =>
    isCloudBackendEnabled
      ? []
      : readStoredValue("learnhub-feed-follows", []).filter(
          (follow) =>
            !["kmoyo", "fnyirenda", "lphiri", "kchirwa"].includes(
              follow.target_key,
            ),
        ),
  );
  const [suggestedTeachers, setSuggestedTeachers] = useState([]);
  const [suggestedTeachersError, setSuggestedTeachersError] = useState("");
  const [feedVisibleCount, setFeedVisibleCount] = useState(5);
  const recentCommentTimesRef = useRef([]);
  const recentPostTimesRef = useRef([]);
  const feedLoadMoreRef = useRef(null);
  const thumbnailUpdatesActiveRef = useRef(true);
  const feedVideoRefs = useRef(new Map());
  const reelVideoRef = useRef(null);
  const reelTouchStartY = useRef(null);
  const reelNavigationLock = useRef(false);

  useEffect(() => {
    thumbnailUpdatesActiveRef.current = true;
    return () => {
      thumbnailUpdatesActiveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isCloudBackendEnabled) {
      writeStoredValue("learnhub-feed-posts", feedPosts);
      writeStoredValue("learnhub-feed-interactions", feedInteractions);
      writeStoredValue("learnhub-post-comments", postComments);
      writeStoredValue("learnhub-hidden-post-ids", hiddenPostIds);
      writeStoredValue("learnhub-reported-post-ids", reportedPostIds);
      writeStoredValue("learnhub-feed-follows", feedFollows);
    }
  }, [
    feedPosts,
    feedInteractions,
    postComments,
    hiddenPostIds,
    reportedPostIds,
    feedFollows,
  ]);

  useEffect(() => {
    let isActive = true;
    const filesToLoad = postedResources.filter((item) => item.localFileId);
    if (filesToLoad.length === 0) return undefined;
    const loadPostedFiles = async () => {
      const files = await Promise.all(
        filesToLoad.map(async (item) => {
          const existingUrl = resourceFileUrlsRef.current[item.localFileId];
          if (existingUrl) return [item.localFileId, existingUrl];
          const file = await getResourceFile(item.localFileId);
          if (!file)
            throw new Error(
              `The saved file for "${item.title}" could not be found in this browser.`,
            );
          const url = URL.createObjectURL(file);
          resourceFileUrlsRef.current[item.localFileId] = url;
          return [item.localFileId, url];
        }),
      );
      if (isActive) setResourceFileUrls(Object.fromEntries(files));
    };
    loadPostedFiles().catch((error) => {
      console.error("Unable to load posted resource files:", error);
      showGlobalAction(
        error.message || "Unable to load a posted resource file.",
      );
    });
    return () => {
      isActive = false;
    };
  }, [postedResources, showGlobalAction]);

  useEffect(() => {
    const resourcesNeedingThumbnails = postedResources.filter(
      (item) => !item.image && !item.thumbnailPending,
    );
    if (resourcesNeedingThumbnails.length) {
      setPostedResources((currentResources) =>
        currentResources.map((item) =>
          !item.image && !item.thumbnailPending
            ? {
                ...item,
                image: createThumbnailPlaceholder(item.title, item.subject),
                thumbnailPending: true,
              }
            : item,
        ),
      );
    }

    postedResources
      .filter((item) => item.thumbnailPending)
      .forEach((item) => {
        findContentThumbnail({ title: item.title, subject: item.subject })
          .then((thumbnail) => {
            if (!thumbnailUpdatesActiveRef.current) return;
            setPostedResources((currentResources) =>
              currentResources.map((resource) =>
                resource.id === item.id
                  ? {
                      ...resource,
                      image: thumbnail?.url || resource.image,
                      thumbnailSource: thumbnail?.sourceUrl || "",
                      thumbnailCredit: thumbnail?.credit || "",
                      thumbnailLicense: thumbnail?.license || "",
                      thumbnailPending: false,
                    }
                  : resource,
              ),
            );
          })
          .catch((error) => {
            console.warn(
              `Unable to find a thumbnail for "${item.title}":`,
              error,
            );
            if (!thumbnailUpdatesActiveRef.current) return;
            setPostedResources((currentResources) =>
              currentResources.map((resource) =>
                resource.id === item.id
                  ? { ...resource, thumbnailPending: false }
                  : resource,
              ),
            );
          });
      });
  }, [postedResources, setPostedResources]);

  useEffect(() => {
    const visiblePosts = feedPosts.slice(0, feedVisibleCount);
    const postsNeedingThumbnails = visiblePosts.filter(
      (post) => !post.image && !post.thumbnail && !post.thumbnailPending,
    );
    if (postsNeedingThumbnails.length) {
      const visiblePostIds = new Set(visiblePosts.map((post) => post.id));
      setFeedPosts((currentPosts) =>
        currentPosts.map((post) =>
          visiblePostIds.has(post.id) &&
          !post.image &&
          !post.thumbnail &&
          !post.thumbnailPending
            ? {
                ...post,
                thumbnail: createThumbnailPlaceholder(
                  post.topic || post.subject,
                  post.subject,
                ),
                thumbnailPending: true,
              }
            : post,
        ),
      );
    }

    visiblePosts
      .filter((post) => post.thumbnailPending)
      .forEach((post) => {
        findContentThumbnail({
          topic: post.topic,
          subject: post.subject,
          title: post.title,
        })
          .then((thumbnail) => {
            if (!thumbnailUpdatesActiveRef.current) return;
            setFeedPosts((currentPosts) =>
              currentPosts.map((item) =>
                item.id === post.id
                  ? {
                      ...item,
                      thumbnail: thumbnail?.url || item.thumbnail,
                      thumbnailSource: thumbnail?.sourceUrl || "",
                      thumbnailCredit: thumbnail?.credit || "",
                      thumbnailLicense: thumbnail?.license || "",
                      thumbnailPending: false,
                    }
                  : item,
              ),
            );
          })
          .catch((error) => {
            console.warn(
              `Unable to find a thumbnail for Discover post "${post.id}":`,
              error,
            );
            if (!thumbnailUpdatesActiveRef.current) return;
            setFeedPosts((currentPosts) =>
              currentPosts.map((item) =>
                item.id === post.id
                  ? { ...item, thumbnailPending: false }
                  : item,
              ),
            );
          });
      });
  }, [feedPosts, feedVisibleCount]);

  useEffect(() => {
    if (!authenticatedUser?.id) return undefined;
    let isActive = true;
    let isRefreshing = false;
    const refreshResources = (isInitialLoad = false) => {
      if (isRefreshing) return;
      isRefreshing = true;
      void listResources()
        .then((resources) => {
          if (!isActive) return;
          const backendResources = resources.map((resource) => ({
            ...resource,
            image: resource.image || "",
          }));
          const backendKeys = new Set(backendResources.map(resourceKey));
          setPostedResources((currentResources) => [
            ...backendResources,
            ...currentResources.filter(
              (resource) =>
                !backendKeys.has(resourceKey(resource)) &&
                (resource.localFileId || resource.fileUrl?.startsWith("data:")),
            ),
          ]);
        })
        .catch((error) => {
          console.error(
            "Unable to load resources from the Learn Hub backend:",
            error,
          );
          if (isActive && isInitialLoad)
            showGlobalAction(
              error.error ||
                error.message ||
                "Unable to connect to the Learn Hub backend.",
            );
        })
        .finally(() => {
          isRefreshing = false;
        });
    };
    refreshResources(true);
    const refreshTimer = window.setInterval(() => refreshResources(), 30000);
    const refreshOnFocus = () => refreshResources();
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [authenticatedUser?.id, setPostedResources, showGlobalAction]);

  useEffect(
    () => () => {
      Object.values(resourceFileUrlsRef.current).forEach((url) =>
        URL.revokeObjectURL(url),
      );
    },
    [],
  );

  useEffect(() => {
    if (
      !isCloudBackendEnabled ||
      currentPage !== "discover" ||
      !authenticatedUser?.id
    )
      return undefined;
    let isActive = true;
    let isRefreshing = false;
    setFeedOwnerId(null);
    setFeedPosts([]);
    setPostComments({});
    setFeedInteractions({});
    setHiddenPostIds([]);
    setReportedPostIds([]);
    setFeedFollows([]);
    setFeedLoading(true);
    setFeedError("");
    const refreshFeed = (isInitialLoad = false) => {
      if (isRefreshing) return;
      isRefreshing = true;
      void loadSocialFeed(authenticatedUser.id)
        .then((data) => {
          if (!isActive) return;
          setFeedPosts(data.posts);
          setPostComments(data.commentsByPost);
          setFeedInteractions(data.interactions);
          setHiddenPostIds(data.hiddenPostIds);
          setReportedPostIds(data.reportedPostIds);
          setFeedFollows(data.follows);
          setFeedOwnerId(authenticatedUser.id);
          setFeedError("");
        })
        .catch((error) => {
          if (!isActive) return;
          if (isInitialLoad) {
            setFeedPosts([]);
            setPostComments({});
            setFeedOwnerId(authenticatedUser.id);
            setFeedError(
              error.message ||
                "Unable to load the Discover feed. Please refresh and try again.",
            );
          } else {
            console.error("Unable to refresh the Discover feed:", error);
          }
        })
        .finally(() => {
          isRefreshing = false;
          if (isActive && isInitialLoad) setFeedLoading(false);
        });
    };
    refreshFeed(true);
    const refreshTimer = window.setInterval(() => refreshFeed(), 15000);
    const refreshOnFocus = () => refreshFeed();
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [currentPage, authenticatedUser?.id]);

  useEffect(() => {
    if (!isDiscoverSearchOpen) return undefined;

    const closeSearchOnOutsideTap = (event) => {
      if (
        !event.target.closest(
          ".discover-search-popover, .discover-search-trigger",
        )
      ) {
        setIsDiscoverSearchOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeSearchOnOutsideTap);
    return () =>
      document.removeEventListener("pointerdown", closeSearchOnOutsideTap);
  }, [isDiscoverSearchOpen]);

  const recordActivity = (type, detail) => {
    const activity = readStoredValue("learnhub-activity-history", []);
    writeStoredValue(
      "learnhub-activity-history",
      [
        {
          id: `activity-${Date.now()}`,
          type,
          detail,
          createdDate: new Date().toISOString(),
        },
        ...activity,
      ].slice(0, 100),
    );
  };

  const recordRecommendationInteraction = (resource, type) => {
    if (!resource) return;
    if (
      type === "opened" &&
      !(
        settingsPreferences["automatically-add-opened-resources-to-history"] ??
        true
      )
    )
      return;
    setRecommendationInteractions((interactions) =>
      [
        {
          type,
          userId: recommendationOwnerId,
          resource,
          createdAt: new Date().toISOString(),
        },
        ...interactions.filter(
          (interaction) =>
            (interaction.userId || "guest") !== recommendationOwnerId ||
            resourceKey(interaction.resource || interaction) !==
              resourceKey(resource),
        ),
      ].slice(0, 100),
    );
  };

  const recordResourceSearch = (query, results) => {
    const resources = results.slice(0, 8).map((resource) => {
      const resourceType =
        resource.resourceType || resource.type || resource.resource_type;
      const type = ["paper", "past_paper", "marking_scheme"].includes(
        resourceType,
      )
        ? "paper"
        : resourceType === "video"
          ? "video"
          : "book";
      return {
        ...resource,
        id: resource.id || resource.resource_id || resource.title,
        resource_type: resourceType,
        resourceType: type,
        type,
        meta: [resource.subject, resource.topic, resource.form]
          .filter(Boolean)
          .join(" · "),
      };
    });
    setRecommendationSearches((searches) =>
      [
        {
          query,
          resources,
          userId: recommendationOwnerId,
          searchedAt: new Date().toISOString(),
        },
        ...searches.filter(
          (search) =>
            (search.userId || "guest") !== recommendationOwnerId ||
            search.query.toLowerCase() !== query.toLowerCase(),
        ),
      ].slice(0, 20),
    );
  };

  const recordAnalyticsEvent = (eventName) => {
    const analytics = readStoredValue("learnhub-analytics-events", {});
    writeStoredValue("learnhub-analytics-events", {
      ...analytics,
      [eventName]: (analytics[eventName] || 0) + 1,
    });
  };

  useEffect(() => {
    writeStoredValue(composerDraftStorageKey, {
      content: discoverDraft,
      image: discoverImage,
      imageName: discoverImageName,
      imageMeta: discoverImageMeta,
      postType: discoverPostType,
      subject: discoverSubject,
      department: discoverDepartment,
      classForm: discoverClass,
      topic: discoverTopic,
      relatedResource: discoverRelatedResource,
      imageCaption: discoverImageCaption,
      imageAlt: discoverImageAlt,
    });
  }, [
    discoverDraft,
    discoverImage,
    discoverImageName,
    discoverImageMeta,
    discoverPostType,
    discoverSubject,
    discoverDepartment,
    discoverClass,
    discoverTopic,
    discoverRelatedResource,
    discoverImageCaption,
    discoverImageAlt,
    composerDraftStorageKey,
  ]);

  const showAction = (message) => {
    showGlobalAction(message);
    recordActivity("ui-action", message);
    recordAnalyticsEvent("ui_action");
  };

  const resolveResourceFile = async (resource) => {
    if (!resource.localFileId) return resource;
    const currentUrl =
      resourceFileUrlsRef.current[resource.localFileId] ||
      resourceFileUrls[resource.localFileId];
    if (currentUrl) return { ...resource, fileUrl: currentUrl };
    const file = await getResourceFile(resource.localFileId);
    if (!file)
      throw new Error(
        `The saved file for "${resource.title}" could not be found in this browser.`,
      );
    const fileUrl = URL.createObjectURL(file);
    resourceFileUrlsRef.current[resource.localFileId] = fileUrl;
    setResourceFileUrls((urls) => ({
      ...urls,
      [resource.localFileId]: fileUrl,
    }));
    return { ...resource, fileUrl };
  };

  const updateReadingProgress = (resource, updates = {}) => {
    if (!resource) return;
    const id = resourceKey(resource);
    setReadingProgress((currentItems) => {
      const existing = currentItems.find((item) => item.id === id);
      const fileUrl = resource.fileUrl?.startsWith("blob:")
        ? existing?.fileUrl || ""
        : resource.fileUrl || existing?.fileUrl || "";
      const nextItem = {
        id,
        title: resource.title,
        author: resource.author || existing?.author || "Learn Hub contributor",
        school: resource.school || existing?.school || "",
        meta:
          resource.meta ||
          resource.subject ||
          existing?.meta ||
          "Learning resource",
        image: resource.image || existing?.image || "",
        fileName: resource.fileName || existing?.fileName || "",
        fileType: resource.fileType || existing?.fileType || "",
        fileUrl,
        localFileId: resource.localFileId || existing?.localFileId || null,
        resourceType:
          resource.resourceType ||
          resource.type ||
          existing?.resourceType ||
          "book",
        lastAccessed: "Recently opened",
        progress: existing?.progress || 0,
        pageInfo: existing?.pageInfo || "Reading started",
        ...existing,
        ...updates,
      };
      if (authenticatedUser?.id) {
        const serverResource = {
          ...resource,
          ...nextItem,
          fileUrl: nextItem.fileUrl?.startsWith("blob:")
            ? ""
            : nextItem.fileUrl,
        };
        void saveReadingProgress(
          serverResource,
          nextItem.progress || 0,
          nextItem.pageInfo || "",
        ).catch((error) =>
          console.warn("Unable to save reading progress:", error),
        );
      }
      return [nextItem, ...currentItems.filter((item) => item.id !== id)].slice(
        0,
        10,
      );
    });
  };

  const setResourcePage = (resource, page) => {
    setSelectedResource(resource);
    setResourceReturnPage(
      resourceReturnDestination(
        currentPage === "resource" ||
          currentPage === "reader" ||
          currentPage === "video-player"
          ? resourceReturnPage
          : currentPage,
      ),
    );
    if (page === "reader" || page === "video-player") {
      updateReadingProgress(resource);
      recordRecommendationInteraction(resource, "opened");
    }
    setCurrentPage(page);
  };

  const openResourcePage = (resource, page, errorLabel) => {
    if (!resource) return;
    const savedProgress = readingProgress.find(
      (item) => item.id === resourceKey(resource),
    );
    const resumeResource = savedProgress
      ? {
          ...resource,
          ...savedProgress,
          ...resource,
          progressSeconds: savedProgress.progressSeconds || 0,
        }
      : resource;
    if (
      (page === "reader" || page === "video-player") &&
      resource.id &&
      /^https?:/.test(resource.fileUrl || "") &&
      /\/resources\/[^/]+\/file(?:$|\?)/.test(resource.fileUrl)
    ) {
      const cachedUrl = resourceFileUrlsRef.current[resource.id];
      if (cachedUrl) {
        setResourcePage({ ...resumeResource, fileUrl: cachedUrl }, page);
        return;
      }
      void fetchResourceFile(resource.id)
        .then((file) => {
          const fileUrl = URL.createObjectURL(file);
          resourceFileUrlsRef.current[resource.id] = fileUrl;
          setResourcePage({ ...resumeResource, fileUrl }, page);
        })
        .catch((error) => {
          console.error(`${errorLabel}:`, error);
          showAction(error.message || "Unable to open this resource.");
        });
      return;
    }
    const currentUrl = resource.localFileId
      ? resourceFileUrlsRef.current[resource.localFileId] ||
        resourceFileUrls[resource.localFileId]
      : null;
    if (!resource.localFileId || currentUrl) {
      setResourcePage(
        currentUrl
          ? { ...resumeResource, fileUrl: currentUrl }
          : resumeResource,
        page,
      );
      return;
    }
    void resolveResourceFile(resumeResource)
      .then((resolvedResource) => {
        setResourcePage(resolvedResource, page);
      })
      .catch((error) => {
        console.error(`${errorLabel}:`, error);
        showAction(error.message || "Unable to open this resource.");
      });
  };

  const openResource = (resource) => {
    openResourcePage(resource, "resource", "Unable to open the resource");
  };

  const openAssistantResource = (source) => {
    const catalogResource =
      postedResources.find(
        (item) => String(item.id) === String(source.resource_id),
      ) ||
      postedResources.find((item) => item.title === source.title) ||
      resourceCatalog.find(
        (item) => String(item.id) === String(source.resource_id),
      ) ||
      resourceCatalog.find((item) => item.title === source.title);
    const resourceType =
      source.resource_type === "video"
        ? "video"
        : ["past_paper", "marking_scheme"].includes(source.resource_type)
          ? "paper"
          : "book";
    openResource(
      catalogResource || {
        id: source.resource_id,
        title: source.title,
        resourceType,
        author: source.author || "Learn Hub library",
        subject: source.subject,
        topic: source.topic,
        meta:
          [source.subject, source.topic].filter(Boolean).join(" · ") ||
          "Approved Learn Hub resource",
        image: "",
      },
    );
  };

  const openReader = (resource = selectedResource) => {
    openResourcePage(resource, "reader", "Unable to open the resource reader");
  };

  const openVideoPlayer = (resource = selectedResource) => {
    openResourcePage(
      resource,
      "video-player",
      "Unable to open the video player",
    );
  };

  const openPublisher = (resource) => {
    const contributorId = resource.contributorId || resource.contributor_id;
    if (contributorId) {
      navigate(`/publisher/${encodeURIComponent(contributorId)}`);
      return;
    }
    setSelectedResource(resource);
    setResourceReturnPage(
      resourceReturnDestination(
        currentPage === "resource" ? resourceReturnPage : currentPage,
      ),
    );
    setCurrentPage("publisher");
  };

  const toggleLibrary = (resource) => {
    const key = resourceKey(resource);
    const alreadySaved = libraryResourceKeys.has(key);
    if (
      alreadySaved &&
      (settingsPreferences["confirm-before-removing-a-resource"] ?? true) &&
      !window.confirm("Remove this resource from your library?")
    )
      return;
    if (!alreadySaved) recordRecommendationInteraction(resource, "saved");
    if (authenticatedUser?.id) {
      void setSavedResource(resource, !alreadySaved).catch((error) =>
        showAction(error.message || "Unable to update your library."),
      );
    }
    setLibraryResourceKeys((currentKeys) => {
      const nextKeys = new Set(currentKeys);
      if (alreadySaved) nextKeys.delete(key);
      else nextKeys.add(key);
      return nextKeys;
    });
    showAction(
      alreadySaved ? "Removed from your library." : "Added to your library.",
    );
  };

  const downloadResource = (resource) => {
    const key = resourceKey(resource);
    if (downloadedResourceKeys.has(key)) {
      showAction("This resource is already downloaded.");
      return;
    }
    const connection =
      navigator.connection ||
      navigator.mozConnection ||
      navigator.webkitConnection;
    if (
      (settingsPreferences["wi-fi-only-downloads"] ?? true) &&
      connection?.type &&
      connection.type !== "wifi" &&
      connection.type !== "ethernet"
    ) {
      showAction("This download is limited to Wi-Fi by your Library settings.");
      return;
    }
    recordRecommendationInteraction(resource, "downloaded");
    setDownloadedResourceKeys((currentKeys) => {
      const nextKeys = new Set(currentKeys);
      nextKeys.add(key);
      showAction("Download completed.");
      return nextKeys;
    });
  };

  const savePostedResource = async ({ postType, values, file }) => {
    if (!canPublishResources) {
      throw new Error(
        "Only verified teachers and administrators can post learning resources.",
      );
    }

    const placeholderImage = createThumbnailPlaceholder(
      values.title,
      values.subject,
    );
    let resource = {
      id: `posted-${Date.now()}`,
      title: values.title,
      resourceType: postType,
      type: postType,
      meta: `${values.subject || "General"} · Learn Hub submission`,
      author: values.author || values.instructor || "Learn Hub contributor",
      school: currentUser.school || "Learn Hub community",
      subject: values.subject || "General",
      form: values.form || "",
      description: values.description || "",
      board: values.board,
      year: values.year,
      duration: values.duration,
      fileName: file?.name || values.file,
      fileType: file?.type || "",
      fileSize: file ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : "",
      localFileId: null,
      submittedDate: formatDate(new Date()),
      image: placeholderImage,
      thumbnailPending: true,
    };

    if (authenticatedUser?.id) {
      resource = {
        ...resource,
        ...(await submitResource({
          userId: authenticatedUser.id,
          postType,
          values,
          file,
        })),
        image: placeholderImage,
        thumbnailPending: true,
      };
    } else {
      resource.localFileId = await saveResourceFile(file);
    }

    if (resource.reviewStatus !== "pending") {
      setPostedResources((currentResources) => [
        resource,
        ...currentResources.filter(
          (item) => resourceKey(item) !== resourceKey(resource),
        ),
      ]);
    }
    showAction(
      resource.reviewStatus === "pending"
        ? "Resource submitted. It will appear in the repository after Admin review."
        : `${postType === "paper" ? "Paper" : postType === "video" ? "Video" : "Book"} published to the repository.`,
    );
    return resource;
  };

  const removePostedResource = async (resource) => {
    if (
      resource.contributorId !== authenticatedUser?.id &&
      !hasRole(authenticatedUser, "Admin")
    ) {
      showAction("You can only delete resources you posted.");
      return;
    }
    if (!resource.contributorId) {
      showAction(
        "This resource is stored only in this browser and cannot be deleted from the shared library.",
      );
      return;
    }
    try {
      await deleteResource(resource.id);
      setPostedResources((currentResources) =>
        currentResources.filter((item) => item.id !== resource.id),
      );
      showAction("Resource deleted.");
    } catch (error) {
      showAction(error.message || "Unable to delete this resource.");
    }
  };

  const openFeedResource = (post) => {
    const postedResource =
      postedResources.find((item) => item.id === post.resourceId) ||
      postedResources.find((item) => item.title === post.title);
    const resource = postedResource || resourceByTitle(post.title);
    if (post.type === "video")
      openResource({ ...resource, resourceType: "video" });
    else
      openReader({
        ...resource,
        resourceType: post.type === "paper" ? "paper" : "book",
      });
  };

  const resetDiscoverComposer = () => {
    setDiscoverDraft("");
    setDiscoverImage("");
    setDiscoverImageName("");
    setDiscoverImageMeta({ type: "", size: 0, width: 0, height: 0 });
    setDiscoverPostType("question");
    setDiscoverSubject("");
    setDiscoverDepartment("");
    setDiscoverClass("");
    setDiscoverTopic("");
    setDiscoverRelatedResource("");
    setDiscoverImageAlt("");
    setDiscoverImageCaption("");
    setDiscoverValidationErrors([]);
    setIsDiscoverPreviewOpen(false);
    setIsPostImageDragging(false);
  };

  const validateDiscoverPost = () => {
    const errors = [];
    if (!["question", "image"].includes(discoverPostType))
      errors.push("You do not have permission to create this post type.");
    if (discoverPostType === "question" && !discoverDraft.trim())
      errors.push("Please enter the question.");
    if (discoverPostType === "image" && !discoverDraft.trim() && !discoverImage)
      errors.push("Please add an image or enter something to share.");
    if (discoverPostType === "question" && !discoverSubject)
      errors.push("Please select a subject.");
    if (discoverPostType === "question" && !discoverClass)
      errors.push("Please select a class or Form.");
    if (discoverDraft.trim().length > 2000)
      errors.push("Your post is too long. Keep it under 2,000 characters.");
    setDiscoverValidationErrors(errors);
    return errors;
  };

  const addFeedNotification = (title, detail) => {
    setFeedNotifications((currentNotifications) =>
      [
        { id: `notification-${Date.now()}`, title, detail },
        ...currentNotifications,
      ].slice(0, 20),
    );
  };

  const moderationErrorFor = (content, kind) => {
    const maxLength = kind === "post" ? 2000 : 500;
    if (content.length > maxLength)
      return `This ${kind} is too long. Keep it under ${maxLength} characters.`;
    if (/(.)\1{8,}/i.test(content) || /(https?:\/\/\S+\s*){3,}/i.test(content))
      return "This content was blocked by spam protection.";
    const now = Date.now();
    const timeWindow = kind === "post" ? 60000 : 30000;
    const timesRef =
      kind === "post" ? recentPostTimesRef : recentCommentTimesRef;
    const recentTimes = timesRef.current.filter(
      (time) => now - time < timeWindow,
    );
    if (recentTimes.length >= (kind === "post" ? 3 : 5))
      return "You are doing that too quickly. Please try again later.";
    timesRef.current = [...recentTimes, now];
    return "";
  };

  const createFeedPost = async (event) => {
    event.preventDefault();
    const errors = validateDiscoverPost();
    if (errors.length) return;
    const moderationError = moderationErrorFor(discoverDraft.trim(), "post");
    if (moderationError) {
      setDiscoverValidationErrors([moderationError]);
      return;
    }
    setFeedLoading(true);
    setFeedError("");
    if (isCloudBackendEnabled && authenticatedUser?.id) {
      try {
        const post = await createSocialPost(
          {
            author_id: authenticatedUser.id,
            author_name: currentUser.name,
            author_role: authenticatedUser.role,
            author_school: currentUser.school || "",
            author_avatar: currentUser.initials,
            post_type: discoverPostType,
            content: discoverDraft.trim(),
            subject: discoverSubject,
            department: discoverDepartment,
            class_form: discoverClass,
            topic: discoverTopic,
            related_resource_id: discoverRelatedResource || null,
            image_alt: discoverImageAlt.trim(),
            image_caption: discoverImageCaption.trim(),
          },
          discoverImage,
        );
        setFeedPosts((currentPosts) => [post, ...currentPosts]);
        resetDiscoverComposer();
        setIsCreatePostOpen(false);
        showAction("Post published.");
      } catch (error) {
        setFeedError(
          error.message || "Unable to publish your post. Please try again.",
        );
      } finally {
        setFeedLoading(false);
      }
      return;
    }

    const createdDate = new Date().toISOString();
    const media = discoverImage
      ? {
          post: `post-${Date.now()}`,
          filePath: discoverImageName,
          fileType: discoverImageMeta.type,
          fileSize: discoverImageMeta.size,
          imageWidth: discoverImageMeta.width,
          imageHeight: discoverImageMeta.height,
          altText: discoverImageAlt.trim(),
          caption: discoverImageCaption.trim(),
          displayOrder: 0,
        }
      : null;
    const newPost = {
      id: `post-${Date.now()}`,
      authorId: authenticatedUser?.id,
      authorRole: authenticatedUser?.role || "Student",
      type: discoverPostType,
      author: currentUser.name,
      authorAvatar: currentUser.initials,
      school: currentUser.school,
      time: "Just now",
      content: discoverDraft.trim(),
      image: discoverImage,
      thumbnail: discoverImage
        ? ""
        : createThumbnailPlaceholder(
            discoverTopic || discoverSubject,
            discoverSubject,
          ),
      thumbnailPending: !discoverImage,
      subject: discoverSubject,
      department: discoverDepartment,
      classForm: discoverClass,
      topic: discoverTopic,
      relatedResource: discoverRelatedResource,
      status: "published",
      createdDate,
      media,
      likes: 0,
      comments: 0,
      shares: 0,
    };
    window.setTimeout(() => {
      const nextPosts = [newPost, ...feedPosts];
      setFeedPosts(nextPosts);
      writeStoredValue("learnhub-feed-posts", nextPosts);
      resetDiscoverComposer();
      setIsCreatePostOpen(false);
      setFeedLoading(false);
      showAction("Post published.");
    }, 250);
  };

  const saveDiscoverDraft = () => {
    setDiscoverDraftPosts((currentDrafts) => [
      {
        id: `draft-${Date.now()}`,
        author: currentUser.name,
        postType: discoverPostType,
        content: discoverDraft.trim(),
        subject: discoverSubject,
        department: discoverDepartment,
        classForm: discoverClass,
        topic: discoverTopic,
        status: "draft",
        createdDate: new Date().toISOString(),
      },
      ...currentDrafts,
    ]);
    resetDiscoverComposer();
    setIsCreatePostOpen(false);
    showAction("Draft saved.");
  };

  const handleDiscoverImage = (fileOrEvent) => {
    const file = fileOrEvent?.target
      ? fileOrEvent.target.files[0]
      : fileOrEvent;
    if (!file) return;
    const supportedImageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ];
    if (!supportedImageTypes.includes(file.type)) {
      setDiscoverValidationErrors(["This file type is not supported."]);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setDiscoverValidationErrors([
        "This image is larger than the allowed size.",
      ]);
      return;
    }
    setDiscoverImageName(file.name);
    setDiscoverValidationErrors([]);
    setIsPostImageDragging(false);
    compressImageFile(file)
      .then(({ dataUrl, width, height }) => {
        setDiscoverImage(dataUrl);
        setDiscoverImageMeta({
          type: "image/jpeg",
          size: Math.round(dataUrl.length * 0.75),
          width,
          height,
        });
      })
      .catch((error) =>
        setDiscoverValidationErrors([
          error.message || "The image could not be processed.",
        ]),
      );
  };

  const closeCreatePost = useCallback(() => {
    setIsCreatePostOpen(false);
    setIsDiscoverPreviewOpen(false);
    setIsPostImageDragging(false);
  }, []);

  const createPostDialogRef = useDialogAccessibility(
    isCreatePostOpen,
    closeCreatePost,
  );
  const closeFeedDialogs = useCallback(() => {
    setPendingFeedAction(null);
    setReportDialogPost(null);
  }, []);
  const feedDialogRef = useDialogAccessibility(
    Boolean(pendingFeedAction || reportDialogPost),
    closeFeedDialogs,
  );
  const closeVerificationPendingDialog = useCallback(() => {
    setIsVerificationPendingDialogOpen(false);
  }, []);
  const verificationPendingDialogRef = useDialogAccessibility(
    isVerificationPendingDialogOpen,
    closeVerificationPendingDialog,
  );

  const openCreatePost = () => {
    const savedComposer = readStoredValue(composerDraftStorageKey, null);
    if (!discoverDraft && (savedComposer?.content || savedComposer?.image)) {
      setDiscoverDraft(savedComposer.content || "");
      setDiscoverPostType(savedComposer.postType || "question");
      setDiscoverSubject(savedComposer.subject || "");
      setDiscoverDepartment(savedComposer.department || "");
      setDiscoverClass(savedComposer.classForm || "");
      setDiscoverTopic(savedComposer.topic || "");
      setDiscoverRelatedResource(savedComposer.relatedResource || "");
      setDiscoverImage(savedComposer.image || "");
      setDiscoverImageName(savedComposer.imageName || "");
      setDiscoverImageMeta(
        savedComposer.imageMeta || { type: "", size: 0, width: 0, height: 0 },
      );
      setDiscoverImageCaption(savedComposer.imageCaption || "");
      setDiscoverImageAlt(savedComposer.imageAlt || "");
      showAction("Draft restored.");
    }
    setIsCreatePostOpen(true);
  };

  useEffect(() => {
    const handleDocumentKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setPostMenuOpen(null);
      setReportDialogPost(null);
      setPendingFeedAction(null);
      setEditingComment(null);
    };
    const handleOutsideMenuClick = (event) => {
      if (!event.target.closest(".feed-post-menu-wrap")) setPostMenuOpen(null);
    };
    document.addEventListener("keydown", handleDocumentKeyDown);
    document.addEventListener("pointerdown", handleOutsideMenuClick);
    return () => {
      document.removeEventListener("keydown", handleDocumentKeyDown);
      document.removeEventListener("pointerdown", handleOutsideMenuClick);
    };
  }, [isCreatePostOpen]);

  const interactWithPost = async (postId, action) => {
    if (action === "comment") {
      const isOpen = Boolean(openCommentPosts[postId]);
      setOpenCommentPosts(isOpen ? {} : { [postId]: true });
      return;
    }
    const interactionKey = action === "like" ? "liked" : "reposted";
    const current = feedInteractions[postId] || {};
    const active = !current[interactionKey];
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(postId) &&
      authenticatedUser?.id
    ) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await setSocialReaction(postId, authenticatedUser.id, action, active);
      } catch (error) {
        setFeedError(
          error.message || "Unable to save your reaction. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setFeedInteractions((currentInteractions) => {
      const current = currentInteractions[postId] || {};
      if (action === "like")
        return {
          ...currentInteractions,
          [postId]: { ...current, liked: active },
        };
      if (action === "repost")
        return {
          ...currentInteractions,
          [postId]: { ...current, reposted: active },
        };
      return currentInteractions;
    });
    if (action === "like") showAction("Like updated.");
    if (action === "repost") showAction("Repost updated.");
  };

  const addComment = async (postId, event) => {
    event.preventDefault();
    const content = (commentDrafts[postId] || "").trim();
    if (!content) return;
    const moderationError = moderationErrorFor(content, "comment");
    if (moderationError) {
      setFeedError(moderationError);
      return;
    }
    setFeedLoading(true);
    setFeedError("");
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(postId) &&
      authenticatedUser?.id
    ) {
      try {
        const row = await createSocialComment({
          post_id: postId,
          parent_comment_id: null,
          author_id: authenticatedUser.id,
          author_name: currentUser.name,
          author_avatar: currentUser.initials,
          content,
        });
        const comment = {
          id: row.id,
          authorId: row.author_id,
          author: row.author_name,
          authorAvatar: row.author_avatar,
          content: row.content,
          likes: 0,
          liked: false,
          replies: [],
          createdDate: row.created_at,
        };
        setPostComments((currentComments) => ({
          ...currentComments,
          [postId]: [...(currentComments[postId] || []), comment],
        }));
        setCommentDrafts((currentDrafts) => ({
          ...currentDrafts,
          [postId]: "",
        }));
        setOpenCommentPosts((currentOpenPosts) => ({
          ...currentOpenPosts,
          [postId]: true,
        }));
        addFeedNotification(
          "Comment posted",
          "Your comment was added to the discussion.",
        );
        showAction("Comment added.");
      } catch (error) {
        setFeedError(
          error.message || "Unable to post your comment. Please try again.",
        );
      } finally {
        setFeedLoading(false);
      }
      return;
    }
    const comment = {
      id: `comment-${Date.now()}`,
      authorId: currentUser.id,
      author: currentUser.name,
      authorAvatar: currentUser.initials,
      content,
      likes: 0,
      liked: false,
      replies: [],
      createdDate: new Date().toISOString(),
    };
    window.setTimeout(() => {
      setPostComments((currentComments) => ({
        ...currentComments,
        [postId]: [...(currentComments[postId] || []), comment],
      }));
      setCommentDrafts((currentDrafts) => ({ ...currentDrafts, [postId]: "" }));
      setOpenCommentPosts((currentOpenPosts) => ({
        ...currentOpenPosts,
        [postId]: true,
      }));
      setFeedLoading(false);
      addFeedNotification(
        "Comment posted",
        "Your comment was added to the discussion.",
      );
      showAction("Comment added.");
    }, 180);
  };

  const toggleCommentLike = async (postId, commentId) => {
    const comment = (postComments[postId] || []).find(
      (item) => item.id === commentId,
    );
    const active = !comment?.liked;
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(commentId) &&
      authenticatedUser?.id
    ) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await setSocialCommentReaction(commentId, authenticatedUser.id, active);
      } catch (error) {
        setFeedError(
          error.message ||
            "Unable to save your comment reaction. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setPostComments((currentComments) => ({
      ...currentComments,
      [postId]: (currentComments[postId] || []).map((comment) =>
        comment.id === commentId
          ? {
              ...comment,
              liked: !comment.liked,
              likes: comment.likes + (comment.liked ? -1 : 1),
            }
          : comment,
      ),
    }));
  };

  const openReplyBox = (postId, commentId) => {
    setActiveReply({ postId, commentId });
    setReplyDrafts((currentDrafts) => ({
      ...currentDrafts,
      [`${postId}:${commentId}`]: currentDrafts[`${postId}:${commentId}`] || "",
    }));
  };

  const addReply = async (postId, commentId, event) => {
    event.preventDefault();
    const replyKey = `${postId}:${commentId}`;
    const content = (replyDrafts[replyKey] || "").trim();
    if (!content) return;
    const moderationError = moderationErrorFor(content, "comment");
    if (moderationError) {
      setFeedError(moderationError);
      return;
    }
    setFeedLoading(true);
    setFeedError("");
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(postId) &&
      isCloudResourceId(commentId) &&
      authenticatedUser?.id
    ) {
      try {
        const row = await createSocialComment({
          post_id: postId,
          parent_comment_id: commentId,
          author_id: authenticatedUser.id,
          author_name: currentUser.name,
          author_avatar: currentUser.initials,
          content,
        });
        const reply = {
          id: row.id,
          authorId: row.author_id,
          author: row.author_name,
          authorAvatar: row.author_avatar,
          content: row.content,
          liked: false,
          likes: 0,
          createdDate: row.created_at,
        };
        setPostComments((currentComments) => ({
          ...currentComments,
          [postId]: (currentComments[postId] || []).map((comment) =>
            comment.id === commentId
              ? { ...comment, replies: [...(comment.replies || []), reply] }
              : comment,
          ),
        }));
        setReplyDrafts((currentDrafts) => ({
          ...currentDrafts,
          [replyKey]: "",
        }));
        setActiveReply(null);
        addFeedNotification(
          "Reply posted",
          "Your reply was added to the discussion.",
        );
        showAction("Reply added.");
      } catch (error) {
        setFeedError(
          error.message || "Unable to post your reply. Please try again.",
        );
      } finally {
        setFeedLoading(false);
      }
      return;
    }
    const reply = {
      id: `reply-${Date.now()}`,
      authorId: currentUser.id,
      author: currentUser.name,
      authorAvatar: currentUser.initials,
      content,
      liked: false,
      likes: 0,
      createdDate: new Date().toISOString(),
    };
    window.setTimeout(() => {
      setPostComments((currentComments) => ({
        ...currentComments,
        [postId]: (currentComments[postId] || []).map((comment) =>
          comment.id === commentId
            ? { ...comment, replies: [...(comment.replies || []), reply] }
            : comment,
        ),
      }));
      setReplyDrafts((currentDrafts) => ({ ...currentDrafts, [replyKey]: "" }));
      setActiveReply(null);
      setFeedLoading(false);
      addFeedNotification(
        "Reply posted",
        "Your reply was added to the discussion.",
      );
      showAction("Reply added.");
    }, 180);
  };

  const toggleReplyLike = async (postId, commentId, replyId) => {
    const reply = (postComments[postId] || [])
      .find((comment) => comment.id === commentId)
      ?.replies?.find((item) => item.id === replyId);
    const active = !reply?.liked;
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(replyId) &&
      authenticatedUser?.id
    ) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await setSocialCommentReaction(replyId, authenticatedUser.id, active);
      } catch (error) {
        setFeedError(
          error.message ||
            "Unable to save your reply reaction. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setPostComments((currentComments) => ({
      ...currentComments,
      [postId]: (currentComments[postId] || []).map((comment) =>
        comment.id === commentId
          ? {
              ...comment,
              replies: (comment.replies || []).map((reply) =>
                reply.id === replyId
                  ? {
                      ...reply,
                      liked: !reply.liked,
                      likes: reply.likes + (reply.liked ? -1 : 1),
                    }
                  : reply,
              ),
            }
          : comment,
      ),
    }));
  };

  const editComment = async (postId, commentId, content) => {
    const comment = (postComments[postId] || []).find(
      (item) => item.id === commentId,
    );
    if (!comment || !isOwnedByUser(comment, authenticatedUser?.id)) {
      setEditingComment(null);
      showAction("You can only edit your own comments.");
      return;
    }
    const moderationError = moderationErrorFor(content.trim(), "comment");
    if (!content.trim() || moderationError) {
      setFeedError(moderationError || "Comment cannot be empty.");
      return;
    }
    if (isCloudBackendEnabled && isCloudResourceId(commentId)) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await updateSocialComment(commentId, content.trim());
      } catch (error) {
        setFeedError(
          error.message || "Unable to update your comment. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setPostComments((currentComments) => ({
      ...currentComments,
      [postId]: (currentComments[postId] || []).map((comment) =>
        comment.id === commentId
          ? { ...comment, content: content.trim(), edited: true }
          : comment,
      ),
    }));
    setEditingComment(null);
    showAction("Comment updated.");
  };

  const startCommentEdit = (postId, comment) => {
    if (!isOwnedByUser(comment, authenticatedUser?.id)) {
      showAction("You can only edit your own comments.");
      return;
    }
    setEditingComment({
      postId,
      commentId: comment.id,
      content: comment.content,
    });
  };

  const deleteComment = (postId, commentId) => {
    setPendingFeedAction({ type: "delete-comment", postId, commentId });
  };

  const confirmDeleteComment = async (postId, commentId) => {
    if (isCloudBackendEnabled && isCloudResourceId(commentId)) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await deleteSocialComment(commentId);
      } catch (error) {
        setFeedError(
          error.message || "Unable to delete your comment. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setPostComments((currentComments) => ({
      ...currentComments,
      [postId]: (currentComments[postId] || []).filter(
        (comment) => comment.id !== commentId,
      ),
    }));
    setPendingFeedAction(null);
    showAction("Comment deleted.");
  };

  const deleteReply = (postId, commentId, replyId) => {
    setPendingFeedAction({ type: "delete-reply", postId, commentId, replyId });
  };

  const confirmDeleteReply = async (postId, commentId, replyId) => {
    if (isCloudBackendEnabled && isCloudResourceId(replyId)) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await deleteSocialComment(replyId);
      } catch (error) {
        setFeedError(
          error.message || "Unable to delete your reply. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setPostComments((currentComments) => ({
      ...currentComments,
      [postId]: (currentComments[postId] || []).map((comment) =>
        comment.id === commentId
          ? {
              ...comment,
              replies: (comment.replies || []).filter(
                (reply) => reply.id !== replyId,
              ),
            }
          : comment,
      ),
    }));
    setPendingFeedAction(null);
    showAction("Reply deleted.");
  };

  const startPostEdit = (post) => {
    if (post.author !== currentUser.name) {
      showAction("You can only edit your own posts.");
      return;
    }
    setEditingPostId(post.id);
    setEditingPostDraft(post.content || "");
    setPostMenuOpen(null);
  };

  const savePostEdit = async (postId, event) => {
    event.preventDefault();
    const content = editingPostDraft.trim();
    const moderationError = moderationErrorFor(content, "post");
    if (!content || moderationError) {
      setFeedError(moderationError || "Post cannot be empty.");
      return;
    }
    if (isCloudBackendEnabled && isCloudResourceId(postId)) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await updateSocialPost(postId, content);
      } catch (error) {
        setFeedError(
          error.message || "Unable to update your post. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setFeedPosts((currentPosts) =>
      currentPosts.map((post) =>
        post.id === postId ? { ...post, content, edited: true } : post,
      ),
    );
    setEditingPostId(null);
    setEditingPostDraft("");
    showAction("Post updated.");
  };

  const deletePost = (post) => {
    if (post.author !== currentUser.name) {
      showAction("You can only delete your own posts.");
      return;
    }
    setPendingFeedAction({ type: "delete", post });
    setPostMenuOpen(null);
  };

  const confirmDeletePost = async (post) => {
    let imageCleanupFailed = false;
    if (isCloudBackendEnabled && isCloudResourceId(post.id)) {
      setFeedLoading(true);
      setFeedError("");
      try {
        const result = await deleteSocialPost(post.id, post.imagePath);
        imageCleanupFailed = result.imageCleanupFailed;
      } catch (error) {
        setFeedError(
          error.message || "Unable to delete your post. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setFeedPosts((currentPosts) =>
      currentPosts.filter((item) => item.id !== post.id),
    );
    setPendingFeedAction(null);
    showAction(
      imageCleanupFailed
        ? "Post deleted, but its image could not be removed."
        : "Post deleted.",
    );
  };

  const hidePost = (postId) => {
    setPendingFeedAction({ type: "hide", postId });
    setPostMenuOpen(null);
  };

  const confirmHidePost = async (postId) => {
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(postId) &&
      authenticatedUser?.id
    ) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await hideSocialPost(postId, authenticatedUser.id, true);
      } catch (error) {
        setFeedError(
          error.message || "Unable to hide this post. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    setHiddenPostIds((currentIds) => [...currentIds, postId]);
    setPendingFeedAction(null);
    showAction("Post hidden from your feed.");
  };

  const reportPost = (post) => {
    if (
      isOwnedByUser(post, authenticatedUser?.id) ||
      post.author === currentUser.name
    ) {
      showAction("You cannot report your own post.");
      setPostMenuOpen(null);
      return;
    }
    setReportDialogPost(post);
    setReportCategory("spam");
    setPostMenuOpen(null);
  };

  const sharePost = async (post) => {
    const shareUrl = new URL("/discover", window.location.origin);
    shareUrl.searchParams.set("post", post.id);
    const shareData = {
      title: `${post.author || "Learn Hub"} on Learn Hub`,
      text: post.content || "See this post on Learn Hub.",
      url: shareUrl.toString(),
    };
    setPostMenuOpen(null);
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl.toString());
      } else {
        const input = document.createElement("textarea");
        input.value = shareUrl.toString();
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) throw new Error("Unable to copy the post link.");
      }
      showAction("Post link copied. You can share it in a messaging app.");
    } catch (error) {
      if (error.name !== "AbortError")
        showAction(error.message || "Unable to share this post.");
    }
  };

  const downloadPostImage = async (post) => {
    if (!post?.image) return;
    try {
      const response = await fetch(post.image);
      if (!response.ok) throw new Error("The image could not be downloaded.");
      const imageBlob = await response.blob();
      const objectUrl = URL.createObjectURL(imageBlob);
      const link = document.createElement("a");
      const safeAuthor = (post.author || "learn-hub")
        .replace(/[^a-z0-9-]+/gi, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase();
      const extension =
        imageBlob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
      link.href = objectUrl;
      link.download = `${safeAuthor || "learn-hub"}-post-image.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      showAction("Image downloaded to your device.");
    } catch (error) {
      showAction(error.message || "Unable to download this post image.");
    }
  };

  const submitPostReport = async (event) => {
    event.preventDefault();
    if (!reportDialogPost) return;
    if (
      isCloudBackendEnabled &&
      isCloudResourceId(reportDialogPost.id) &&
      authenticatedUser?.id
    ) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await reportSocialPost(
          reportDialogPost.id,
          authenticatedUser.id,
          reportCategory,
        );
      } catch (error) {
        setFeedError(
          error.message || "Unable to submit this report. Please try again.",
        );
        setFeedLoading(false);
        return;
      }
      setFeedLoading(false);
    }
    const report = {
      id: `report-${Date.now()}`,
      postId: reportDialogPost.id,
      category: reportCategory,
      status: "pending",
      createdDate: new Date().toISOString(),
    };
    setPostReports((currentReports) => [...currentReports, report]);
    setReportedPostIds((currentIds) =>
      currentIds.includes(reportDialogPost.id)
        ? currentIds
        : [...currentIds, reportDialogPost.id],
    );
    addFeedNotification(
      "Post reported",
      `Report status: ${report.status}. It was sent for moderation review.`,
    );
    setReportDialogPost(null);
    showAction("Report submitted for review.");
  };

  const toggleFollow = async (follow, isFollowingOverride) => {
    if (
      follow.target_type === "person" &&
      (follow.target_role !== "Teacher" ||
        follow.target_key === authenticatedUser?.id)
    ) {
      showAction("Only Teacher accounts can be followed.");
      return false;
    }
    const existing = typeof isFollowingOverride === "boolean"
      ? isFollowingOverride
      : feedFollows.some(
      (item) =>
        item.target_key === follow.target_key &&
        item.target_type === follow.target_type,
      );
    if (isCloudBackendEnabled && authenticatedUser?.id) {
      setFeedLoading(true);
      setFeedError("");
      try {
        await setSocialFollow(follow, authenticatedUser.id, !existing);
      } catch (error) {
        setFeedError(
          error.message ||
            "Unable to update your followed accounts. Please try again.",
        );
        setFeedLoading(false);
        return false;
      }
      setFeedLoading(false);
    }
    setFeedFollows((follows) =>
      existing
        ? follows.filter(
            (item) =>
              item.target_key !== follow.target_key ||
              item.target_type !== follow.target_type,
          )
        : [...follows, follow],
    );
    if (!existing)
      setSuggestedTeachers((current) =>
        current.filter((teacher) => teacher.id !== follow.target_key),
      );
    showAction(existing ? "Unfollowed." : "Now following.");
    return true;
  };

  useEffect(() => {
    if (currentPage !== "discover" || !hasRole(authenticatedUser, "Student")) {
      setSuggestedTeachers([]);
      setSuggestedTeachersError("");
      return undefined;
    }
    let active = true;
    const refresh = async () => {
      try {
        const users = await listSuggestedTeachers();
        if (active) {
          setSuggestedTeachers(users);
          setSuggestedTeachersError("");
        }
      } catch (error) {
        if (active)
          setSuggestedTeachersError(
            error.message || "Unable to load suggested accounts.",
          );
      }
    };
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, authenticatedUser?.id, authenticatedUser?.role]);

  const feedDataReady =
    !isCloudBackendEnabled || feedOwnerId === authenticatedUser?.id;
  const isInitialFeedLoading = Boolean(
    isCloudBackendEnabled && authenticatedUser?.id && !feedDataReady,
  );
  const currentFeedPosts = feedDataReady ? feedPosts : [];
  const currentFeedFollows = feedDataReady ? feedFollows : [];
  const openUserProfile = (userId) => {
    if (userId) navigate(`/profile/${encodeURIComponent(userId)}`);
  };
  const filteredFeedPosts = currentFeedPosts.filter((post) => {
    const matchesFollow = currentFeedFollows.some((follow) =>
      follow.target_type === "school"
        ? follow.target_name === post.school ||
          follow.target_school === post.school
        : follow.target_name === post.author,
    );
    const matchesFilter =
      discoverFeedFilter === "all" ||
      (discoverFeedFilter === "videos" && post.type === "video") ||
      (discoverFeedFilter === "followed" && matchesFollow);
    const searchableText =
      `${post.title || ""} ${post.content || ""} ${post.subject || ""} ${post.author || ""}`.toLowerCase();
    return (
      !hiddenPostIds.includes(post.id) &&
      matchesFilter &&
      (!discoverSearch || searchableText.includes(discoverSearch.toLowerCase()))
    );
  });
  const suggestedSchoolFollows = [];
  const visibleFeedPosts = filteredFeedPosts.slice(0, feedVisibleCount);
  const reelPosts = filteredFeedPosts.filter((post) => post.type === "video");
  const moveToReel = useCallback(
    (direction) => {
      if (!activeReelPost || !reelPosts.length) return;
      const currentIndex = reelPosts.findIndex(
        (post) => post.id === activeReelPost.id,
      );
      const nextIndex =
        (currentIndex + direction + reelPosts.length) % reelPosts.length;
      setActiveReelPost(reelPosts[nextIndex]);
    },
    [activeReelPost, reelPosts],
  );
  const navigateReel = useCallback(
    (direction) => {
      if (reelNavigationLock.current) return;
      reelNavigationLock.current = true;
      moveToReel(direction);
      window.setTimeout(() => {
        reelNavigationLock.current = false;
      }, 500);
    },
    [moveToReel],
  );

  useEffect(() => {
    setFeedVisibleCount(5);
  }, [discoverFeedFilter, discoverSearch]);

  useEffect(() => {
    const target = feedLoadMoreRef.current;
    if (
      !target ||
      currentPage !== "discover" ||
      visibleFeedPosts.length >= filteredFeedPosts.length ||
      !window.IntersectionObserver
    )
      return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting)
          setFeedVisibleCount((currentCount) =>
            Math.min(currentCount + 5, filteredFeedPosts.length),
          );
      },
      { rootMargin: "240px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [currentPage, visibleFeedPosts.length, filteredFeedPosts.length]);

  useEffect(() => {
    if (currentPage !== "discover" || !window.IntersectionObserver)
      return undefined;
    const videos = Array.from(feedVideoRefs.current.values()).filter(Boolean);
    if (!videos.length) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            videos.forEach((otherVideo) => {
              if (otherVideo !== video) otherVideo.pause();
            });
            video.muted = true;
            video.play().catch(() => {});
          } else if (!entry.isIntersecting) {
            video.pause();
          }
        });
      },
      { threshold: [0.65] },
    );

    videos.forEach((video) => observer.observe(video));
    return () => observer.disconnect();
  }, [currentPage, visibleFeedPosts.length]);

  useEffect(() => {
    if (!activeReelPost) return undefined;
    const playReel = () => {
      if (reelVideoRef.current) {
        reelVideoRef.current.currentTime = 0;
        reelVideoRef.current.play().catch(() => {});
      }
    };
    playReel();
    const onKeyDown = (event) => {
      if (event.key === "Escape") setActiveReelPost(null);
      if (event.key === "ArrowDown") navigateReel(1);
      if (event.key === "ArrowUp") navigateReel(-1);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activeReelPost, navigateReel]);

  useEffect(() => {
    const scrollRoot = document.querySelector(".discovery-page");
    if (!scrollRoot) return undefined;

    const selector =
      ".shelf-section, .resource-list-item, .library-item-card, .feed-post, .scholastic-stat-tile";
    const observer =
      typeof window.IntersectionObserver === "function"
        ? new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-scroll-visible");
                observer.unobserve(entry.target);
              });
            },
            {
              root: scrollRoot,
              threshold: 0.12,
              rootMargin: "0px 0px -28px 0px",
            },
          )
        : null;

    scrollRoot.classList.add("has-scroll-reveal");
    const observeNode = (node) => {
      if (!(node instanceof Element)) return;
      const targets = node.matches(selector) ? [node] : [];
      targets.push(...node.querySelectorAll(selector));
      targets.forEach((target) => {
        if (target.classList.contains("scroll-reveal")) return;
        target.classList.add("scroll-reveal");
        if (observer) observer.observe(target);
        else target.classList.add("is-scroll-visible");
      });
    };

    observeNode(scrollRoot);
    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(observeNode));
    });
    mutations.observe(scrollRoot, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      observer?.disconnect();
      scrollRoot.classList.remove("has-scroll-reveal");
    };
  }, []);

  const highlightSearchText = (value) => {
    if (!value || !discoverSearch.trim()) return value;
    const expression = new RegExp(
      `(${discoverSearch.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "ig",
    );
    const matchExpression = new RegExp(
      `(${discoverSearch.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "i",
    );
    return String(value)
      .split(expression)
      .map((part, index) =>
        matchExpression.test(part) ? (
          <mark className="discover-search-highlight" key={`${part}-${index}`}>
            {part}
          </mark>
        ) : (
          part
        ),
      );
  };

  const continueReadingItems = readingProgress.map((progressItem) => {
    const currentResource = postedResources.find(
      (item) => resourceKey(item) === progressItem.id,
    );
    return {
      ...progressItem,
      ...(currentResource || {}),
      ...progressItem,
      fileUrl: currentResource?.fileUrl || progressItem.fileUrl,
      localFileId: currentResource?.localFileId || progressItem.localFileId,
      image: currentResource?.image || progressItem.image,
    };
  });
  const recommendationResources = [
    ...postedResources,
    ...(Array.isArray(recommendationSearches)
      ? recommendationSearches.flatMap((search) =>
          Array.isArray(search.resources) ? search.resources : [],
        )
      : []),
  ];
  const recommendationProfile = authenticatedUser?.id
    ? readLocalProfile(authenticatedUser.id)
    : {};
  const currentRecommendationSearches = Array.isArray(recommendationSearches)
    ? recommendationSearches.filter(
        (search) => (search.userId || "guest") === recommendationOwnerId,
      )
    : [];
  const currentRecommendationInteractions = Array.isArray(
    recommendationInteractions,
  )
    ? recommendationInteractions.filter(
        (interaction) =>
          (interaction.userId || "guest") === recommendationOwnerId,
      )
    : [];
  const visibleRecommendations = recommendResources(recommendationResources, {
    subjects: settingsPreferences["my-department"]
      ? authenticatedUser?.subjects || recommendationProfile.subjects || []
      : [],
    school: settingsPreferences["my-school"]
      ? authenticatedUser?.school || recommendationProfile.school || ""
      : "",
    department: settingsPreferences["my-department"]
      ? authenticatedUser?.department || recommendationProfile.department || ""
      : "",
    form: settingsPreferences["my-class-form"]
      ? authenticatedUser?.form || recommendationProfile.form || ""
      : "",
    searches: settingsPreferences["my-reading-history"]
      ? currentRecommendationSearches
      : [],
    interactions: settingsPreferences["my-likes-and-saved-items"]
      ? currentRecommendationInteractions
      : [],
    includePopularity: settingsPreferences["popular-resources"],
  }).filter((resource) => activeTab !== "books" || resource.type !== "paper");
  const homeFilteredResources = postedResources.filter((resource) => {
    const type = String(
      resource.resourceType || resource.resource_type || resource.type || "book",
    ).toLowerCase();
    const isPastPaper = ["paper", "past_paper", "marking_scheme"].includes(type);
    const school = String(resource.school || "").trim().toLowerCase();
    const isSchoolUpload = Boolean(school && school !== "learn hub community");

    if (activeTab === "papers") return isPastPaper;
    if (activeTab === "schools") return isSchoolUpload;
    if (activeTab === "books") return !isPastPaper && !isSchoolUpload;
    return true;
  });
  const visibleDepartmentResources = departmentResources.filter(
    (resource) =>
      selectedDeptFilter === "All STEM" ||
      resource.subject === selectedDeptFilter,
  );
  const recommendedDiscoverResources = postedResources.slice(0, 3);
  const classForms = ["Form 1", "Form 2", "Form 3", "Form 4"];
  const categories = postedResources
    .reduce((groups, resource) => {
      const categoryName =
        resource.form?.trim() ||
        resource.subject?.trim() ||
        (resource.resourceType || resource.type || "Other")
          .replace(/[-_]/g, " ")
          .replace(/\b\w/g, (letter) => letter.toUpperCase());
      const categoryKey = categoryName.toLocaleLowerCase();
      const existingCategory = groups.find(
        (category) => category.key === categoryKey,
      );
      if (existingCategory) {
        existingCategory.items.push(resource);
      } else {
        groups.push({ key: categoryKey, name: categoryName, items: [resource] });
      }
      return groups;
    }, [])
    .sort((left, right) => {
      const leftFormIndex = classForms.indexOf(left.name);
      const rightFormIndex = classForms.indexOf(right.name);
      if (leftFormIndex === -1) return rightFormIndex === -1 ? 0 : 1;
      if (rightFormIndex === -1) return -1;
      return leftFormIndex - rightFormIndex;
    });

  const openCollection = (title, items, collectionId = null) => {
    setResourceCollection({ title, items, collectionId });
    setCurrentPage("resource-list");
  };
  const addResourcesToCollection = async (collectionId, resourceIds) => {
    await Promise.all(resourceIds.map((resourceId) => setCollectionResource(collectionId, resourceId, true)));
    const collections = await listMyCollections();
    const updatedCollection = collections.find((collection) => collection.id === collectionId);
    if (!updatedCollection) throw new Error("The collection could not be reloaded.");
    setPersonalCollections(collections);
    setResourceCollection({
      title: updatedCollection.name,
      items: updatedCollection.resources,
      collectionId: updatedCollection.id,
    });
    showGlobalAction("Resources added to collection.");
  };
  const removeResourceFromCollection = async (collectionId, resourceId) => {
    await setCollectionResource(collectionId, resourceId, false);
    const collections = await listMyCollections();
    const updatedCollection = collections.find((collection) => collection.id === collectionId);
    if (!updatedCollection) throw new Error("The collection could not be reloaded.");
    setPersonalCollections(collections);
    setResourceCollection({
      title: updatedCollection.name,
      items: updatedCollection.resources,
      collectionId: updatedCollection.id,
    });
    showGlobalAction("Resource removed from collection.");
  };
  const openCategoryDirectory = () => {
    setResourceCollection({ title: "Resource categories", categories });
    setCurrentPage("resource-list");
  };

  const handleInteractiveClick = (event) => {
    if (event.defaultPrevented) return;
    if (event.target.closest(".thumbnail-credit")) return;
    if (event.target.closest(".mobile-home-menu, .mobile-scholar-menu")) return;
    // Collection cards have their own folder navigation and must not use the
    // generic book/file card click handler below.
    if (event.target.closest(".collection-card")) return;
    if (
      event.target.closest(
        ".book-details-page, .resource-detail-page, .resource-reader-page, .discover-post-modal, .create-post-section, .feed-post, .resource-search-container",
      ) ||
      event.target.closest(".sidebar-post-book")
    )
      return;
    const card = event.target.closest(
      ".kindle-book-card, .continue-card, .library-item-card",
    );
    const control = event.target.closest("button, a");
    if (!control && !card) return;

    const label = control
      ? control.textContent.trim().replace(/\s+/g, " ")
      : "";
    const href = control ? control.getAttribute("href") || "" : "";
    const routeMatches = {
      home: "home",
      library: "library",
      discover: "discover",
      "scholastic-hub": "scholastic-hub",
      "scholastic-repository": "scholastic-repository",
      "scholastic-progress": "scholastic-progress",
      "scholastic-collections": "scholastic-collections",
      "scholastic-contribute": "scholastic-contribute",
      "scholastic-review": "scholastic-review",
      "scholastic-docs": "scholastic-docs",
      profile: "profile",
      settings: "settings",
    };
    const hashRoute = href.startsWith("#") ? routeMatches[href.slice(1)] : null;

    if (
      card &&
      !control?.classList.contains("save-book") &&
      !/Download PDF/i.test(label)
    ) {
      const titleNode = card.querySelector(
        ".kindle-title, .library-title, .continue-title",
      );
      if (titleNode) {
        const resource =
          recommendationResources.find(
            (item) => item.title === titleNode.textContent.trim(),
          ) ||
          postedResources.find(
            (item) => item.title === titleNode.textContent.trim(),
          ) ||
          resourceByTitle(titleNode.textContent.trim());
        if (/^(Continue|Resume Reading|Open|Review)/i.test(label)) {
          setSelectedResource(resource);
          setResourceReturnPage(resourceReturnDestination(currentPage));
          setCurrentPage("reader");
        } else if (/^Watch/i.test(label)) {
          openResource(resource);
        } else {
          openResource(resource);
        }
        return;
      }
    }

    if (hashRoute) {
      event.preventDefault();
      navigateTo(hashRoute);
      return;
    }

    if (href === "/") {
      event.preventDefault();
      navigateTo("home");
      return;
    }

    if (/^Download PDF/i.test(label)) {
      const titleNode = card?.querySelector(
        ".kindle-title, .library-title, .continue-title",
      );
      if (titleNode) {
        const resource =
          postedResources.find(
            (item) => item.title === titleNode.textContent.trim(),
          ) || resourceByTitle(titleNode.textContent.trim());
        downloadResource(resource);
      }
    } else if (
      /^View library/i.test(label) ||
      /^Manage downloads/i.test(label)
    ) {
      navigateTo("library");
      showAction("Opening your library…");
    } else if (/^View all papers/i.test(label)) {
      openCollection(
        "Past papers",
        pastPapers.map((item) => ({ ...item, resourceType: "paper" })),
      );
    } else if (/^View all fresh/i.test(label)) {
      openCollection(
        "Recently added",
        recentlyAdded.map((item) => ({ ...item, resourceType: "book" })),
      );
    } else if (/^View all/i.test(label)) {
      const shelf = control.closest(".shelf-section");
      const heading = shelf?.querySelector("h2")?.textContent || "";
      const shelfMap =
        heading.includes("Recommended") || heading.includes("Recommendation")
          ? ["Recommended for you", visibleRecommendations]
          : heading.includes("School")
            ? ["School uploads", schoolUploads]
            : heading.includes("Followed")
              ? ["Followed schools", followedSchools]
              : heading.includes("Popular")
                ? ["Popular resources", popularResources]
                : heading.includes("Department")
                  ? ["Department resources", departmentResources]
                  : ["Library resources", libraryItems];
      openCollection(
        shelfMap[0],
        shelfMap[1].map((item) => ({
          ...item,
          resourceType:
            item.resourceType || (item.type === "paper" ? "paper" : "book"),
        })),
      );
    } else if (
      /^(Search|Explore department|Explore leaderboard|View school portal|Manage schools|View all categories)/i.test(
        label,
      )
    ) {
      navigateTo("discover");
      showAction("Opening Discover…");
    } else if (/^(Edit profile|View profile)/i.test(label)) {
      navigateTo("profile");
    } else if (/^(Settings|Review privacy settings)/i.test(label)) {
      navigateTo("settings");
    } else if (control?.classList.contains("save-book")) {
      const titleNode = card?.querySelector(
        ".kindle-title, .library-title, .continue-title",
      );
      const resource =
        titleNode &&
        (postedResources.find(
          (item) => item.title === titleNode.textContent.trim(),
        ) ||
          resourceByTitle(titleNode.textContent.trim()));
      if (resource) toggleLibrary(resource);
    }
  };

  const handleMainScroll = (event) => {
    const scrollTop = event.currentTarget.scrollTop;
    if (scrollTop > 24) {
      setIsHeaderShrunk(true);
    } else if (scrollTop < 8) {
      setIsHeaderShrunk(false);
    }
  };

  const displayLibraryItems = [
    ...libraryItems,
    ...postedResources.filter((resource) =>
      libraryResourceKeys.has(resourceKey(resource)),
    ),
  ].sort(
    (left, right) => {
      if (settingsPreferences["default-sorting"] === "title")
        return (left.title || "").localeCompare(right.title || "");
      if (settingsPreferences["default-sorting"] === "author")
        return (left.author || "").localeCompare(right.author || "");
      return 0;
    },
  );
  const bookLibraryItems = displayLibraryItems.filter(
    (item) => item.type === "book",
  );
  const videoLibraryItems = displayLibraryItems.filter(
    (item) => item.type === "video",
  );
  const pdfLibraryItems = displayLibraryItems.filter(
    (item) =>
      item.type === "paper" ||
      (item.type === "book" &&
        (item.fileType === "application/pdf" ||
          /\.pdf$/i.test(item.fileName || ""))),
  );
  const completedResourceItems =
    (settingsPreferences["show-completed-resources"] ?? true)
      ? readingProgress
          .filter((item) => item.progress >= 100)
          .map((item) => ({
            ...item,
            type: item.resourceType || "book",
            image: item.image || "",
          }))
      : [];
  const openLibraryResource = (item) => {
    const resource = { ...item, resourceType: item.resourceType || item.type };
    if (resource.resourceType === "video") openResource(resource);
    else openReader(resource);
  };
  const navigateFromMobileMenu = (page) => {
    setIsMobileMenuOpen(false);
    navigateTo(page);
  };

  return (
    <div
      className={[
        "app-shell",
        currentPage === "reader" || currentPage === "video-player"
          ? "is-reading"
          : "",
        settingsPreferences["larger-text"] ? "is-large-text" : "",
        settingsPreferences["high-contrast-colors"] ? "is-high-contrast" : "",
        settingsPreferences["reduced-motion"] ? "is-reduced-motion" : "",
        settingsPreferences["dyslexia-friendly-font"]
          ? "is-dyslexia-friendly"
          : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-theme={settingsPreferences.theme}
      onClick={handleInteractiveClick}
    >
      <aside className="sidebar">
        <a href="/" className="brand-link">
          <img src={logo} alt="Learn Hub Logo" className="brand-logo" />
          <span>Learn Hub</span>
        </a>

        <p className="sidebar-label">Main navigation</p>
        <nav aria-label="Sidebar navigation" className="sidebar-nav">
          <a
            href="#home"
            className={`sidebar-link ${currentPage === "home" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              navigateTo("home");
            }}
          >
            <IconHome size={17} stroke={2} />
            <span>Home</span>
          </a>
          <a
            href="#library"
            className={`sidebar-link ${currentPage === "library" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              navigateTo("library");
            }}
          >
            <IconBook size={17} stroke={2} />
            <span>Library</span>
          </a>
          <a
            href="#discover"
            className={`sidebar-link ${currentPage === "discover" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              navigateTo("discover");
            }}
          >
            <IconCompass size={17} stroke={2} />
            <span>Discover</span>
          </a>
          <a
            href="#scholastic-hub"
            className={`sidebar-link ${currentPage === "scholastic-hub" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              navigateTo("scholastic-hub");
            }}
          >
            <IconSchool size={17} stroke={2} />
            <span>Scholastic Hub</span>
          </a>
          {canOpenPublisherStudio && (
            <button
              type="button"
              className={`sidebar-link sidebar-post-book ${currentPage === "publisher-studio" ? "active" : ""}`}
              onClick={() => navigateTo("publisher-studio")}
            >
              <IconFileText size={17} stroke={2} />
              <span>Post a book</span>
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <a
            href="#profile"
            className={`sidebar-link ${currentPage === "profile" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              navigateTo("profile");
            }}
          >
            <IconUser size={17} stroke={2} />
            <span>Profile</span>
          </a>
          <a
            href="#settings"
            className={`sidebar-link ${currentPage === "settings" ? "active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              navigateTo("settings");
            }}
          >
            <IconSettings size={17} stroke={2} />
            <span>Settings</span>
          </a>
        </div>
      </aside>

      <main
        className="discovery-page"
        id={currentPage}
        onScroll={handleMainScroll}
      >
        {currentPage === "home" ? (
          <>
            <div
              className={`discovery-top${isHeaderShrunk ? " is-compact" : ""}`}
            >
              <header
                className={`topbar${isHeaderShrunk ? " is-compact" : ""}`}
              >
                <div className="header-main">
                  <div className="page-heading">
                    <div className="mobile-home-heading-row">
                      <h1>Home</h1>
                      <button
                        type="button"
                        className="mobile-home-menu-trigger"
                        aria-label="Open Scholastic Hub menu"
                        aria-expanded={isMobileMenuOpen}
                        onClick={() => setIsMobileMenuOpen((open) => !open)}
                      >
                        <IconMenu2 size={20} />
                      </button>
                    </div>
                  </div>
                  <div className="header-search-row">
                    <ResourceSearch
                      compact={isHeaderShrunk}
                      resources={postedResources}
                      onOpenResource={openAssistantResource}
                      onSearchCompleted={(query, results, category) => {
                        recordResourceSearch(query, results);
                        const categoryParam = category && category !== "all"
                          ? `&category=${encodeURIComponent(category)}`
                          : "";
                        navigate(`/search-results?q=${encodeURIComponent(query)}${categoryParam}`);
                      }}
                      onInputFocus={(event) => {
                        const page =
                          event.currentTarget.closest(".discovery-page");
                        const scrollTop = page?.scrollTop ?? 0;
                        window.setTimeout(
                          () =>
                            page?.scrollTo({
                              top: scrollTop,
                              behavior: "auto",
                            }),
                          0,
                        );
                      }}
                    />
                    <span className="search-baseline" aria-hidden="true" />
                  </div>
                </div>
                <HeaderActions onNavigate={navigateTo} />
              </header>
            </div>

            {isMobileMenuOpen && (
              <div
                className="mobile-scholar-menu-backdrop"
                role="presentation"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget)
                    setIsMobileMenuOpen(false);
                }}
              >
                <aside
                  className="mobile-scholar-menu"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="mobile-scholar-menu-title"
                >
                  <div className="mobile-scholar-menu-heading">
                    <div>
                      <span className="eyebrow">Learn Hub</span>
                      <h2 id="mobile-scholar-menu-title">Scholastic Hub</h2>
                    </div>
                    <button
                      type="button"
                      className="mobile-scholar-menu-close"
                      aria-label="Close Scholastic Hub menu"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <IconX size={19} />
                    </button>
                  </div>
                  <p className="mobile-scholar-menu-intro">
                    Explore the academic tools and resources in separate views.
                  </p>
                  <nav
                    className="mobile-scholar-menu-list"
                    aria-label="Scholastic Hub pages"
                  >
                    {[
                      [
                        "scholastic-repository",
                        "Resource Repository",
                        IconBook2,
                      ],
                      [
                        "scholastic-progress",
                        "Learning Progress",
                        IconTrendingUp,
                      ],
                      ["scholastic-collections", "My Collections", IconBook],
                      ["scholastic-review", "Review Queue", IconCheck],
                      ["scholastic-docs", "System Guide", IconBook],
                      ["publisher-studio", "Post a book", IconFileText],
                    ]
                      .filter(
                        ([page]) =>
                          (page !== "publisher-studio" ||
                            canOpenPublisherStudio) &&
                          (page !== "scholastic-review" || canReviewResources),
                      )
                      .map(([page, label, ItemIcon]) => (
                        <button
                          type="button"
                          key={page}
                          className={`mobile-scholar-menu-item ${page === "publisher-studio" ? "is-upload-action" : ""}`}
                          onClick={() => navigateFromMobileMenu(page)}
                        >
                          <span className="mobile-scholar-menu-icon">
                            <ItemIcon size={18} />
                          </span>
                          <span>{label}</span>
                          <IconChevronRight size={17} />
                        </button>
                      ))}
                  </nav>
                </aside>
              </div>
            )}

            <div className="discovery-bottom">
              <section className="discovery-content">
                <div className="discover-tabs-bar">
                  <nav
                    className="discover-tabs-track"
                    aria-label="Discover resource types"
                  >
                    <button
                      type="button"
                      className={`discover-tab-btn ${activeTab === "all" ? "active" : ""}`}
                      aria-pressed={activeTab === "all"}
                      onClick={() => setActiveTab("all")}
                    >
                      All Resources
                    </button>
                    <button
                      type="button"
                      className={`discover-tab-btn ${activeTab === "books" ? "active" : ""}`}
                      aria-pressed={activeTab === "books"}
                      onClick={() => setActiveTab("books")}
                    >
                      Books &amp; Notes
                    </button>
                    <button
                      type="button"
                      className={`discover-tab-btn ${activeTab === "papers" ? "active" : ""}`}
                      aria-pressed={activeTab === "papers"}
                      onClick={() => setActiveTab("papers")}
                    >
                      Past Papers
                    </button>
                    <button
                      type="button"
                      className={`discover-tab-btn ${activeTab === "schools" ? "active" : ""}`}
                      aria-pressed={activeTab === "schools"}
                      onClick={() => setActiveTab("schools")}
                    >
                      School Uploads
                    </button>
                  </nav>
                </div>

                {/* 1. Continue Reading Section */}
                {showHomeSection("books") &&
                  continueReadingItems.length > 0 && (
                    <section
                      className="shelf-section continue-reading-section"
                      aria-labelledby="continue-reading-heading"
                    >
                      <div className="section-heading">
                        <div>
                          <h2 id="continue-reading-heading">
                            Continue Reading
                          </h2>
                        </div>
                        <a href="#all-reading" className="view-all">
                          View library
                        </a>
                      </div>
                      <div className="continue-reading-grid">
                        {continueReadingItems.map((item) => (
                          <article className="continue-card" key={item.id}>
                            <div className="continue-cover-wrapper">
                              {item.image && (
                                <ContentThumbnail
                                  className="continue-cover"
                                  image={item.image}
                                  alt={item.title}
                                  sourceUrl={item.thumbnailSource}
                                  credit={item.thumbnailCredit}
                                  license={item.thumbnailLicense}
                                />
                              )}
                              <span className="continue-badge">
                                In progress
                              </span>
                            </div>
                            <div className="continue-details">
                              <div className="continue-meta-top">
                                <span className="continue-tag">
                                  {item.meta || "Learning resource"}
                                </span>
                                <span className="continue-accessed">
                                  {item.lastAccessed || "Recently opened"}
                                </span>
                              </div>
                              <h3 className="continue-title">{item.title}</h3>
                              <p className="continue-author">
                                {item.author || "Learn Hub contributor"}
                                {item.school ? ` · ${item.school}` : ""}
                              </p>
                              <p className="continue-chapter">
                                {item.pageInfo ||
                                  (item.resourceType === "video"
                                    ? "Video ready to watch"
                                    : "Reading started")}
                              </p>

                              <div className="continue-progress-wrap">
                                <div className="kindle-progress-track">
                                  <div
                                    className="kindle-progress-fill"
                                    style={{ width: `${item.progress || 0}%` }}
                                  />
                                </div>
                                <div className="continue-progress-stats">
                                  <span>{item.progress || 0}% completed</span>
                                  <span className="time-badge">
                                    {item.resourceType === "video"
                                      ? "Video"
                                      : "Document"}
                                  </span>
                                </div>
                              </div>

                              <div className="continue-action-row">
                                <button
                                  type="button"
                                  className="resume-read-btn"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    if (item.resourceType === "video")
                                      openResource(item);
                                    else openReader(item);
                                  }}
                                >
                                  <svg
                                    width="12"
                                    height="12"
                                    viewBox="0 0 24 24"
                                    fill="currentColor"
                                  >
                                    <path d="M8 5v14l11-7z" />
                                  </svg>
                                  {item.resourceType === "video"
                                    ? "Resume video"
                                    : "Resume Reading"}
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                {/* 2. Resource Categories */}
                {showHomeSection("books") && categories.length > 0 && (
                  <section
                    className="shelf-section category-section"
                    id="categories"
                    aria-labelledby="categories-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="categories-heading">Resource Categories</h2>
                      </div>
                      <button
                        type="button"
                        className="more-button"
                        aria-label="More category options"
                        onClick={(event) => {
                          event.stopPropagation();
                          openCategoryDirectory();
                        }}
                      >
                        View all categories
                      </button>
                    </div>
                    <div className="category-shelf">
                      {categories.map((category, index) => (
                        <a
                          href={`#${category.name.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                          className="category-card"
                          key={category.key}
                          onClick={(event) => {
                            event.preventDefault();
                            openCollection(category.name, category.items);
                          }}
                        >
                          <span
                            className={`category-image category-${["purple", "cream", "blue", "orange", "green", "teal"][index % 6]}`}
                          >
                            {category.items[0].image ? (
                              <img src={category.items[0].image} alt="" />
                            ) : (
                              <IconBook size={34} aria-hidden="true" />
                            )}
                          </span>
                          <div className="category-text-wrap">
                            <strong>{category.name}</strong>
                            <span className="category-count">
                              {category.items.length}{" "}
                              {category.items.length === 1
                                ? "resource"
                                : "resources"}
                            </span>
                          </div>
                        </a>
                      ))}
                    </div>
                  </section>
                )}

                {/* 3. Book Recommendation Section */}
                {showHomeSection("books") &&
                  visibleRecommendations.length > 0 && (
                    <section
                      className="shelf-section recommendation-section"
                      aria-labelledby="recommendations-heading"
                    >
                      <div className="section-heading">
                        <div>
                          <h2 id="recommendations-heading">
                            Recommended for you
                          </h2>
                        </div>
                        <button
                          type="button"
                          className="view-all"
                          onClick={() =>
                            openCollection(
                              "Recommended for you",
                              visibleRecommendations,
                            )
                          }
                        >
                          View all
                        </button>
                      </div>
                      <div className="recommendation-shelf">
                        {visibleRecommendations.map((book) => (
                          <article
                            className="kindle-book-card"
                            key={resourceKey(book)}
                          >
                            <div className="kindle-thumbnail-wrapper">
                              {book.image && (
                                <img
                                  className="book-cover"
                                  src={book.image}
                                  alt={`${book.title} cover`}
                                />
                              )}
                              <span className="kindle-badge">
                                {book.type === "paper"
                                  ? "Past paper"
                                  : book.type === "video"
                                    ? "Video"
                                    : "Book"}
                              </span>
                              <button
                                type="button"
                                className="save-book"
                                aria-label={`Save ${book.title}`}
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                </svg>
                              </button>
                            </div>
                            <div className="kindle-info">
                              <span className="kindle-meta-tag">
                                {[book.subject, book.topic, book.form]
                                  .filter(Boolean)
                                  .join(" · ") || book.meta}
                              </span>
                              <h3 className="kindle-title" title={book.title}>
                                {book.title}
                              </h3>
                              <p className="kindle-author">
                                {book.author ||
                                  book.school ||
                                  "Learn Hub contributor"}
                              </p>
                              <button
                                type="button"
                                className="primary-button posted-resource-open"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openResource({
                                    ...book,
                                    resourceType:
                                      book.type === "paper"
                                        ? "paper"
                                        : book.type || "book",
                                  });
                                }}
                              >
                                Open resource
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                {/* 3. Recommended Past Papers Section */}
                {showHomeSection("papers") && pastPapers.length > 0 && (
                  <section
                    className="shelf-section past-papers-section"
                    aria-labelledby="past-papers-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="past-papers-heading">
                          Recommended Past Papers
                        </h2>
                      </div>
                      <a href="#all-past-papers" className="view-all">
                        View all papers
                      </a>
                    </div>
                    <div className="recommendation-shelf">
                      {pastPapers.map((paper) => (
                        <article
                          className="kindle-book-card paper-card"
                          key={paper.id}
                        >
                          <div className="kindle-thumbnail-wrapper">
                            <img
                              className="book-cover"
                              src={paper.image}
                              alt={paper.title}
                            />
                            <span className="kindle-badge paper-year-badge">
                              {paper.year}
                            </span>
                            <button
                              type="button"
                              className="save-book"
                              aria-label={`Save ${paper.title}`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                              </svg>
                            </button>
                          </div>
                          <div className="kindle-info">
                            <div className="kindle-meta-row">
                              <span className="kindle-meta-tag">
                                {paper.meta}
                              </span>
                              <div className="kindle-rating">
                                <span className="star-icon">
                                  <IconStarFilled size={12} />
                                </span>
                                <span className="rating-val">
                                  {paper.rating}
                                </span>
                              </div>
                            </div>
                            <h3 className="kindle-title" title={paper.title}>
                              {paper.title}
                            </h3>
                            <p className="kindle-author">{paper.board}</p>
                            <div className="paper-highlight-badge">
                              <svg
                                width="10"
                                height="10"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                              </svg>
                              <span>{paper.badge}</span>
                            </div>
                            <div className="paper-footer-stats">
                              <span>
                                <IconDownload size={12} stroke={2} />{" "}
                                {paper.downloads}
                              </span>
                              <button
                                type="button"
                                className="quick-preview-btn"
                              >
                                Download PDF
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {/* 4. Latest Uploads from the Student's School */}
                {showHomeSection("schools") && schoolUploads.length > 0 && (
                  <section
                    className="shelf-section school-uploads-section"
                    aria-labelledby="school-uploads-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="school-uploads-heading">
                          Latest Uploads from Your School
                        </h2>
                      </div>
                      <a href="#my-school" className="view-all">
                        View school portal
                      </a>
                    </div>
                    <div className="recommendation-shelf">
                      {schoolUploads.map((item) => (
                        <article
                          className="kindle-book-card school-card"
                          key={item.id}
                        >
                          <div className="kindle-thumbnail-wrapper">
                            <img
                              className="book-cover"
                              src={item.image}
                              alt={item.title}
                            />
                            <span className="kindle-badge school-verified-tag">
                              Verified
                            </span>
                            <button
                              type="button"
                              className="save-book"
                              aria-label={`Save ${item.title}`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                              </svg>
                            </button>
                          </div>
                          <div className="kindle-info">
                            <div className="kindle-meta-row">
                              <span className="kindle-meta-tag">
                                {item.meta}
                              </span>
                              <span className="item-date-text">
                                {item.date}
                              </span>
                            </div>
                            <h3 className="kindle-title" title={item.title}>
                              {item.title}
                            </h3>
                            <p className="kindle-author">{item.teacher}</p>
                            <div className="school-origin-row">
                              <span className="school-icon-badge">
                                <IconBuildingStore size={12} stroke={2} />
                              </span>
                              <span className="school-origin-name">
                                {item.school}
                              </span>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {/* 5. New Content from Followed Schools */}
                {showHomeSection("schools") && followedSchools.length > 0 && (
                  <section
                    className="shelf-section followed-schools-section"
                    aria-labelledby="followed-schools-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="followed-schools-heading">
                          New Content from Followed Schools
                        </h2>
                      </div>
                      <a href="#followed-schools" className="view-all">
                        Manage schools
                      </a>
                    </div>
                    <div className="recommendation-shelf">
                      {followedSchools.map((item) => (
                        <article
                          className="kindle-book-card followed-card"
                          key={item.id}
                        >
                          <div className="kindle-thumbnail-wrapper">
                            <img
                              className="book-cover"
                              src={item.image}
                              alt={item.title}
                            />
                            <span className="kindle-badge school-inst-badge">
                              {item.badge}
                            </span>
                            <button
                              type="button"
                              className="save-book"
                              aria-label={`Save ${item.title}`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                              </svg>
                            </button>
                          </div>
                          <div className="kindle-info">
                            <div className="kindle-meta-row">
                              <span className="kindle-meta-tag">
                                {item.meta}
                              </span>
                              <div className="kindle-rating">
                                <span className="star-icon">
                                  <IconStarFilled size={12} />
                                </span>
                                <span className="rating-val">
                                  {item.rating}
                                </span>
                              </div>
                            </div>
                            <h3 className="kindle-title" title={item.title}>
                              {item.title}
                            </h3>
                            <p className="kindle-author">
                              {item.school} · {item.location}
                            </p>
                            <div className="followers-count-tag">
                              <span>
                                <IconUsers size={12} stroke={2} />{" "}
                                {item.followers}
                              </span>
                              <span className="follower-active-dot" />
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {/* 6. Popular Resources */}
                {showHomeSection("books") && popularResources.length > 0 && (
                  <section
                    className="shelf-section popular-section"
                    aria-labelledby="popular-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="popular-heading">Popular Resources</h2>
                      </div>
                      <a href="#popular" className="view-all">
                        Explore leaderboard
                      </a>
                    </div>
                    <div className="recommendation-shelf">
                      {popularResources.map((item) => (
                        <article
                          className="kindle-book-card popular-item-card"
                          key={item.id}
                        >
                          <div className="kindle-thumbnail-wrapper">
                            <img
                              className="book-cover"
                              src={item.image}
                              alt={item.title}
                            />
                            <span className="kindle-badge pop-trend-tag">
                              <IconTrendingUp size={10} stroke={2} />
                              <span>{item.trendBadge}</span>
                            </span>
                            <button
                              type="button"
                              className="save-book"
                              aria-label={`Save ${item.title}`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                              </svg>
                            </button>
                          </div>
                          <div className="kindle-info">
                            <div className="kindle-meta-row">
                              <span className="kindle-meta-tag">
                                {item.meta}
                              </span>
                              <div className="kindle-rating">
                                <span className="star-icon">
                                  <IconStarFilled size={12} />
                                </span>
                                <span className="rating-val">
                                  {item.rating}
                                </span>
                              </div>
                            </div>
                            <h3 className="kindle-title" title={item.title}>
                              {item.title}
                            </h3>
                            <p className="kindle-author">{item.author}</p>
                            <div className="pop-downloads-row">
                              <span className="pop-downloads-metric">
                                <IconBolt size={12} stroke={2} />{" "}
                                {item.downloads}
                              </span>
                              <span className="pop-reviews-count">
                                ({item.reviews})
                              </span>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {/* 7. Recently Added Resources */}
                {showHomeSection("books") && recentlyAdded.length > 0 && (
                  <section
                    className="shelf-section recently-added-section"
                    aria-labelledby="recently-added-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="recently-added-heading">
                          Recently Added Resources
                        </h2>
                      </div>
                      <a href="#recent" className="view-all">
                        View all fresh
                      </a>
                    </div>
                    <div className="recommendation-shelf">
                      {recentlyAdded.map((item) => (
                        <article
                          className="kindle-book-card recent-item-card"
                          key={item.id}
                        >
                          <div className="kindle-thumbnail-wrapper">
                            <img
                              className="book-cover"
                              src={item.image}
                              alt={item.title}
                            />
                            <span className="kindle-badge new-release-tag">
                              {item.dateBadge}
                            </span>
                            <button
                              type="button"
                              className="save-book"
                              aria-label={`Save ${item.title}`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                              </svg>
                            </button>
                          </div>
                          <div className="kindle-info">
                            <div className="kindle-meta-row">
                              <span className="kindle-meta-tag">
                                {item.meta}
                              </span>
                              <div className="kindle-rating">
                                <span className="star-icon">
                                  <IconStarFilled size={12} />
                                </span>
                                <span className="rating-val">
                                  {item.rating}
                                </span>
                              </div>
                            </div>
                            <h3 className="kindle-title" title={item.title}>
                              {item.title}
                            </h3>
                            <p className="kindle-author">{item.author}</p>
                            <div className="new-pill-indicator">
                              <span className="green-spark-dot" />
                              <span>Newly Verified &amp; Indexed</span>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {(activeTab !== "all" || homeFilteredResources.length > 0) && (
                  <section
                    className="shelf-section posted-resources-section"
                    aria-labelledby="posted-resources-heading"
                  >
                    <div className="section-heading">
                      <div>
                        <h2 id="posted-resources-heading">
                          {activeTab === "papers"
                            ? "Past Papers"
                            : activeTab === "schools"
                              ? "School Uploads"
                              : activeTab === "books"
                                ? "Books & Notes"
                                : "Recently posted resources"}
                        </h2>
                      </div>
                      <button
                        type="button"
                        className="view-all"
                        onClick={() => navigateTo("library")}
                      >
                        Open library
                      </button>
                    </div>
                    {homeFilteredResources.length > 0 ? (
                      <div className="recommendation-shelf">
                      {homeFilteredResources.map((item) => (
                        <article
                          className="kindle-book-card posted-resource-card"
                          key={item.id}
                        >
                          <div className="kindle-thumbnail-wrapper">
                            {item.image && (
                              <ContentThumbnail
                                className="book-cover"
                                image={item.image}
                                alt={`${item.title} cover`}
                                sourceUrl={item.thumbnailSource}
                                credit={item.thumbnailCredit}
                                license={item.thumbnailLicense}
                              />
                            )}
                            <span className="kindle-badge">
                                {["paper", "past_paper", "marking_scheme"].includes(String(item.resourceType || item.resource_type || item.type).toLowerCase())
                                ? "PDF"
                                : item.type === "video"
                                  ? "Video"
                                  : "Book"}
                            </span>
                          </div>
                          <div className="kindle-info">
                            <span className="kindle-meta-tag">{item.meta}</span>
                            <h3 className="kindle-title">{item.title}</h3>
                            <p className="kindle-author">{item.author}</p>
                            <button
                              type="button"
                              className="primary-button posted-resource-open"
                              onClick={(event) => {
                                event.stopPropagation();
                                if ((item.resourceType || item.resource_type || item.type) === "video") openResource(item);
                                else openReader(item);
                              }}
                            >
                              {(item.resourceType || item.resource_type || item.type) === "video"
                                ? "Watch video"
                                : ["paper", "past_paper", "marking_scheme"].includes(String(item.resourceType || item.resource_type || item.type).toLowerCase()) || item.fileType === "application/pdf" ||
                                    /\.pdf$/i.test(item.fileName || "")
                                  ? "Open PDF"
                                  : "Open book"}
                            </button>
                            {(item.contributorId === authenticatedUser?.id ||
                              hasRole(authenticatedUser, "Admin")) && (
                              <button
                                type="button"
                                className="text-button posted-resource-delete"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void removePostedResource(item);
                                }}
                              >
                                Delete resource
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                      </div>
                    ) : (
                      <p className="resource-search-summary">
                        {activeTab === "schools"
                          ? "No school uploads are available yet."
                          : activeTab === "papers"
                            ? "No past papers are available yet."
                            : "No books or notes are available yet."}
                      </p>
                    )}
                  </section>
                )}

                {/* 8. Resources Based on User's Department */}
                {showHomeSection("books") &&
                  visibleDepartmentResources.length > 0 && (
                    <section
                      className="shelf-section dept-resources-section"
                      aria-labelledby="dept-resources-heading"
                    >
                      <div className="section-heading">
                        <div>
                          <h2 id="dept-resources-heading">
                            Resources for Your Department
                          </h2>
                        </div>
                        <a href="#my-department" className="view-all">
                          Explore department
                        </a>
                      </div>

                      <div className="dept-filter-bar">
                        {[
                          "All STEM",
                          "Chemistry",
                          "Physics",
                          "Biology",
                          "Computer Studies",
                        ].map((subject) => (
                          <button
                            key={subject}
                            type="button"
                            className={`dept-filter-btn ${selectedDeptFilter === subject ? "active" : ""}`}
                            onClick={() => setSelectedDeptFilter(subject)}
                          >
                            {subject}
                          </button>
                        ))}
                      </div>

                      <div className="recommendation-shelf">
                        {visibleDepartmentResources.map((item) => (
                          <article
                            className="kindle-book-card dept-item-card"
                            key={item.id}
                          >
                            <div className="kindle-thumbnail-wrapper">
                              {item.image && (
                                <ContentThumbnail
                                  className="book-cover"
                                  image={item.image}
                                  alt={item.title}
                                  sourceUrl={item.thumbnailSource}
                                  credit={item.thumbnailCredit}
                                  license={item.thumbnailLicense}
                                />
                              )}
                              <span className="kindle-badge dept-sub-tag">
                                {item.subject}
                              </span>
                              <button
                                type="button"
                                className="save-book"
                                aria-label={`Save ${item.title}`}
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                </svg>
                              </button>
                            </div>
                            <div className="kindle-info">
                              <div className="kindle-meta-row">
                                <span className="kindle-meta-tag">
                                  {item.subject} · {item.level}
                                </span>
                                <div className="kindle-rating">
                                  <span className="star-icon">
                                    <IconStarFilled size={12} />
                                  </span>
                                  <span className="rating-val">
                                    {item.rating}
                                  </span>
                                </div>
                              </div>
                              <h3 className="kindle-title" title={item.title}>
                                {item.title}
                              </h3>
                              <p className="kindle-author">{item.author}</p>
                              <div className="dept-curriculum-tag">
                                <IconTarget size={12} stroke={2} />
                                <span>Form 3 &amp; 4 STEM Track</span>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}
              </section>
            </div>
          </>
        ) : currentPage === "search-results" ? (
          <section className="product-page resource-search-page" aria-labelledby="search-results-heading">
            <header className="resource-detail-header library-header">
              <div className="library-header-content">
                <div className="page-heading">
                  <h1 id="search-results-heading">Search results</h1>
                </div>
                <HeaderActions onNavigate={navigateTo} />
              </div>
            </header>
            <main className="resource-detail-content">
              <div className="resource-search-summary">
                <span>Resources matching “{searchPageQuery}”</span>
                {searchCategoryLabel && <span>Filtered by {searchCategoryLabel}</span>}
              </div>
              {(() => {
                const query = searchPageQuery;
                const localResourcesById = new Map(
                  postedResources.map((resource) => [
                    String(resource.id),
                    resource,
                  ]),
                );
                const matches =
                  documentSearch.query === query.trim() &&
                  documentSearch.status === "complete"
                    ? documentSearch.results.map((result) => {
                        const resource = localResourcesById.get(
                          String(result.id),
                        );
                        return resource
                          ? {
                              ...result,
                              ...resource,
                              resourceType:
                                resource.resourceType ||
                                result.resource_type ||
                                resource.type,
                              match_count: result.match_count,
                              matched_pages: result.matched_pages,
                            }
                          : {
                              ...result,
                              resourceType: result.resource_type,
                            };
                      })
                    : [];
                if (
                  documentSearch.query !== query.trim() ||
                  documentSearch.status === "loading"
                ) {
                  return <p role="status">Searching resources and documents...</p>;
                }
                if (documentSearch.status === "error") {
                  return <p role="alert">{documentSearch.error}</p>;
                }
                return matches.length ? (
                  <>
                    <div className="resource-list-grid">
                      {matches.map((resource) => {
                        const resourceType = String(
                          resource.resourceType || resource.type || "book",
                        ).toLowerCase();
                        const resourceMeta =
                          resource.meta ||
                          [resource.subject, resource.form, resource.topic]
                            .filter(Boolean)
                            .join(" · ") ||
                          "Learn Hub resource";
                        return (
                          <article
                            className="kindle-book-card search-result-card"
                            key={resource.id || resource.title}
                          >
                            <div className="kindle-thumbnail-wrapper">
                              <ContentThumbnail
                                className="book-cover"
                                image={
                                  resource.image ||
                                  createThumbnailPlaceholder(
                                    resource.title,
                                    resource.subject ||
                                      resource.topic ||
                                      resource.meta,
                                  )
                                }
                                alt={`${resource.title} cover`}
                                sourceUrl={resource.thumbnailSource}
                                credit={resource.thumbnailCredit}
                                license={resource.thumbnailLicense}
                              />
                              <span className="kindle-badge">
                                {resourceType === "paper"
                                  ? "PDF"
                                  : resourceType === "video"
                                    ? "Video"
                                    : "Book"}
                              </span>
                            </div>
                            <div className="kindle-info">
                              <span className="kindle-meta-tag">
                                {resourceMeta}
                              </span>
                              <h2
                                className="kindle-title"
                                title={resource.title}
                              >
                                {resource.title}
                              </h2>
                              <p className="kindle-author">
                                {resource.author ||
                                  resource.teacher ||
                                  resource.contributorName ||
                                  resource.school ||
                                  "Learn Hub library"}
                              </p>
                              {resource.description && (
                                <p className="search-result-description">
                                  {resource.description}
                                </p>
                              )}
                              <div className="search-result-match-details">
                                <strong>
                                  {resource.match_count || 0} matching word occurrence{resource.match_count === 1 ? "" : "s"}
                                </strong>
                                <span>
                                  {resource.matched_pages?.length
                                    ? `PDF pages ${resource.matched_pages.join(", ")}`
                                    : "Page numbers unavailable for this resource"}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="primary-button posted-resource-open"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openResource(resource);
                                }}
                              >
                                View resource
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </>
                ) : <p role="status">No resources found. Try different keywords.</p>;
              })()}
            </main>
          </section>
        ) : currentPage === "library" ? (
          <div
            className={`library-page${settingsPreferences["default-library-view"] === "list" ? " is-list-view" : ""}`}
          >
            <header className="library-header">
              <div className="library-header-content">
                <div className="page-heading">
                  <h1>Library</h1>
                </div>
                <HeaderActions onNavigate={navigateTo} />
              </div>
            </header>

            <div
              className={`discovery-bottom ${isCreatePostOpen ? "has-create-post-modal" : ""}`}
            >
              <section className="discovery-content">
                {/* Books Section */}
                {bookLibraryItems.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Books</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {bookLibraryItems.map((item) => (
                        <article className="library-item-card" key={item.id}>
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className={`library-type-badge ${item.type}`}>
                              {item.type}
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-meta-tag">
                                {item.meta}
                              </span>
                              <span className="library-file-size">
                                {item.fileSize}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-author">{item.author}</p>
                            <div className="library-footer">
                              <span className="library-download-date">
                                Downloaded {item.downloadDate}
                              </span>
                              <button
                                type="button"
                                className="library-action-btn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openLibraryResource({
                                    ...item,
                                    resourceType: "book",
                                  });
                                }}
                              >
                                Open
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* PDF Library */}
                {pdfLibraryItems.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>PDF Library</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {pdfLibraryItems.map((item) => (
                        <article className="library-item-card" key={item.id}>
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className="library-type-badge paper">
                              PDF
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-meta-tag">
                                {item.meta}
                              </span>
                              <span className="library-file-size">
                                {item.fileSize}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-author">
                              {item.author || item.board}
                            </p>
                            <div className="library-footer">
                              <span className="library-download-date">
                                Downloaded {item.downloadDate}
                              </span>
                              <button
                                type="button"
                                className="library-action-btn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openLibraryResource({
                                    ...item,
                                    resourceType:
                                      item.type === "paper" ? "paper" : "book",
                                  });
                                }}
                              >
                                Open PDF
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* Videos Section */}
                {videoLibraryItems.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Video Library</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {videoLibraryItems.map((item) => (
                        <article className="library-item-card" key={item.id}>
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className={`library-type-badge ${item.type}`}>
                              {item.type}
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-meta-tag">
                                {item.meta}
                              </span>
                              <span className="library-file-size">
                                {item.fileSize}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-author">{item.instructor}</p>
                            <span className="library-duration">
                              {item.duration}
                            </span>
                            <div className="library-footer">
                              <span className="library-download-date">
                                Downloaded {item.downloadDate}
                              </span>
                              <button
                                type="button"
                                className="library-action-btn"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openLibraryResource({
                                    ...item,
                                    resourceType: "video",
                                  });
                                }}
                              >
                                Watch video
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* Saved Resources Section */}
                {savedResources.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Saved Resources</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {savedResources.map((item) => (
                        <article className="library-item-card" key={item.id}>
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className={`library-type-badge ${item.type}`}>
                              {item.type}
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-meta-tag">
                                {item.meta}
                              </span>
                              <span className="library-saved-date">
                                Saved {item.savedDate}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-author">{item.author}</p>
                            <div className="library-footer">
                              <button
                                type="button"
                                className="library-action-btn"
                              >
                                Open
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* Personal Collections Section */}
                <>
                  <div className="section-heading">
                    <div>
                      <h2>Personal Collections</h2>
                    </div>
                    <button
                      type="button"
                      className="primary-action-btn compact"
                      onClick={() => navigateTo("scholastic-collections")}
                    >
                      Create collection
                    </button>
                  </div>
                  {personalCollections.length > 0 ? (
                    <div className="library-grid">
                      {personalCollections.map((item) => (
                        <article
                          className="library-item-card collection-card"
                          key={item.id}
                          onClick={(event) => {
                            if (event.target.closest("button")) return;
                            openCollection(item.name, item.resources || [], item.id);
                          }}
                          role="group"
                          aria-label={`${item.name} collection folder`}
                        >
                          <div className="collection-folder-cover" aria-hidden="true">
                            <IconFolder size={58} stroke={1.4} />
                            <span>Collection folder</span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-item-count">
                                {item.resources?.length || 0} items
                              </span>
                              <span className="library-updated-date">
                                Created {formatDate(item.createdAt)}
                              </span>
                            </div>
                            <h3 className="library-title">{item.name}</h3>
                            <div className="library-footer">
                              <button
                                type="button"
                                className="library-action-btn"
                                onClick={() =>
                                  openCollection(item.name, item.resources || [], item.id)
                                }
                              >
                                View Collection
                              </button>
                              <button
                                type="button"
                                className="library-action-btn"
                                onClick={async () => {
                                  if (!window.confirm(`Delete the “${item.name}” collection?`)) return;
                                  try {
                                    await deleteResourceCollection(item.id);
                                    setPersonalCollections((current) => current.filter((collection) => collection.id !== item.id));
                                    showGlobalAction("Collection deleted.");
                                  } catch (error) {
                                    showGlobalAction(error.message || "Unable to delete collection.");
                                  }
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="notifications-empty">No personal collections yet. Create one to organize your resources.</p>
                  )}
                </>

                {/* Completed Resources Section */}
                {completedResourceItems.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Completed Resources</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {completedResourceItems.map((item) => (
                        <article
                          className="library-item-card completed-card"
                          key={item.id}
                        >
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className={`library-type-badge ${item.type}`}>
                              {item.type}
                            </span>
                            <span className="library-completed-badge">
                              ✓ Completed
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-meta-tag">
                                {item.meta}
                              </span>
                              <span className="library-completed-date">
                                Completed {item.completedDate}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-author">{item.author}</p>
                            <div className="library-footer">
                              <button
                                type="button"
                                className="library-action-btn"
                              >
                                Review
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* Saved Videos Section */}
                {savedVideos.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Saved Videos</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {savedVideos.map((item) => (
                        <article className="library-item-card" key={item.id}>
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className="library-type-badge video">
                              video
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-meta-tag">
                                {item.meta}
                              </span>
                              <span className="library-duration">
                                {item.duration}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-author">{item.instructor}</p>
                            <div className="library-footer">
                              <span className="library-saved-date">
                                Saved {item.savedDate}
                              </span>
                              <button
                                type="button"
                                className="library-action-btn"
                              >
                                Watch
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* Reading Activity Section */}
                {readingActivity.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Reading Activity</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {readingActivity.map((item) => (
                        <article
                          className="library-item-card activity-card"
                          key={item.id}
                        >
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className="library-type-badge activity">
                              Activity
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-activity-date">
                                {item.date}
                              </span>
                              <span className="library-time-spent">
                                {item.timeSpent}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <p className="library-activity">{item.activity}</p>
                            <div className="library-footer">
                              <button
                                type="button"
                                className="library-action-btn"
                              >
                                Continue
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}

                {/* Resource History Section */}
                {resourceHistory.length > 0 && (
                  <>
                    <div className="section-heading">
                      <div>
                        <h2>Resource History</h2>
                      </div>
                    </div>
                    <div className="library-grid">
                      {resourceHistory.map((item) => (
                        <article
                          className="library-item-card history-card"
                          key={item.id}
                        >
                          <div className="library-thumbnail-wrapper">
                            <ContentThumbnail
                              className="library-cover"
                              image={item.image}
                              alt={item.title}
                              sourceUrl={item.thumbnailSource}
                              credit={item.thumbnailCredit}
                              license={item.thumbnailLicense}
                            />
                            <span className={`library-type-badge ${item.type}`}>
                              {item.type}
                            </span>
                          </div>
                          <div className="library-info">
                            <div className="library-meta-row">
                              <span className="library-action">
                                {item.action}
                              </span>
                              <span className="library-history-date">
                                {item.date}
                              </span>
                            </div>
                            <h3 className="library-title">{item.title}</h3>
                            <div className="library-footer">
                              <button
                                type="button"
                                className="library-action-btn"
                              >
                                Open
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>
        ) : currentPage === "discover" ? (
          <div
            className={`discover-feed-wrapper ${isCreatePostOpen ? "is-modal-open" : ""}`}
          >
            <header className="discover-header">
              <div className="discover-header-top">
                <div className="discover-header-left">
                  <h1 className="discover-title">Discover</h1>
                </div>
                <div className="discover-header-center">
                  <form
                    className="discover-search-bar"
                    onSubmit={(event) => event.preventDefault()}
                  >
                    <input
                      type="search"
                      value={discoverSearch}
                      onChange={(event) =>
                        setDiscoverSearch(event.target.value)
                      }
                      placeholder="Search Learn Hub..."
                      className="discover-search-input"
                    />
                    <button
                      type="submit"
                      className="discover-search-btn"
                      aria-label="Search Learn Hub"
                    >
                      <IconSearch size={16} stroke={2} />
                    </button>
                  </form>
                  {isDiscoverSearchOpen && (
                    <div
                      className="discover-search-popover"
                      role="dialog"
                      aria-label="Search Learn Hub"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <form
                        className="discover-search-popover-form"
                        onSubmit={(event) => event.preventDefault()}
                      >
                        <IconSearch size={17} stroke={2} aria-hidden="true" />
                        <input
                          type="search"
                          value={discoverSearch}
                          onChange={(event) =>
                            setDiscoverSearch(event.target.value)
                          }
                          placeholder="Search Learn Hub..."
                          className="discover-search-input"
                          autoFocus
                        />
                        <button
                          type="button"
                          className="discover-search-popover-close"
                          aria-label="Close search"
                          onClick={() => setIsDiscoverSearchOpen(false)}
                        >
                          <IconX size={17} stroke={2} />
                        </button>
                      </form>
                    </div>
                  )}
                </div>
                <div className="discover-header-right">
                  <HeaderActions
                    onNavigate={navigateTo}
                    user={currentUser}
                    onOpenSearch={() => setIsDiscoverSearchOpen(true)}
                    isSearchOpen={isDiscoverSearchOpen}
                  />
                </div>
              </div>

              <div className="discover-header-bottom">
                <nav className="discover-nav" aria-label="Primary navigation">
                  <a
                    href="#all"
                    className={`discover-nav-item ${discoverFeedFilter === "all" ? "active" : ""}`}
                    aria-label="Home"
                    onClick={(event) => {
                      event.preventDefault();
                      setDiscoverFeedFilter("all");
                    }}
                  >
                    <IconHome size={18} stroke={2} />
                  </a>
                  <a
                    href="#videos"
                    className={`discover-nav-item ${discoverFeedFilter === "videos" ? "active" : ""}`}
                    aria-label="Videos"
                    onClick={(event) => {
                      event.preventDefault();
                      setDiscoverFeedFilter("videos");
                    }}
                  >
                    <IconVideo size={18} stroke={2} />
                  </a>
                  <a
                    href="#followed"
                    className={`discover-nav-item ${discoverFeedFilter === "followed" ? "active" : ""}`}
                    aria-label="Followed accounts"
                    onClick={(event) => {
                      event.preventDefault();
                      setDiscoverFeedFilter("followed");
                    }}
                  >
                    <IconUserCheck size={18} stroke={2} />
                  </a>
                </nav>
              </div>
            </header>

            <div
              className="discover-background discover-background-top"
              aria-hidden="true"
            />
            <div
              className="discover-background discover-background-bottom"
              aria-hidden="true"
            />

            <div className="discovery-bottom">
              <div className="discover-layout">
                {/* Main Feed */}
                <main className="discover-main-feed">
                  {/* Post Creation Section */}
                  <div className="create-post-section">
                    <div className="create-post-header">
                      <div className="user-avatar">SKP</div>
                      <button
                        type="button"
                        className="create-post-trigger"
                        onClick={openCreatePost}
                      >
                        What's on your mind, {currentUser.name.split(" ")[0]}?
                      </button>
                    </div>
                    <div className="create-post-actions">
                      <button
                        type="button"
                        className="create-post-action"
                        aria-label="Add photo"
                        onClick={openCreatePost}
                      >
                        <span>
                          <IconPhoto size={18} stroke={2} />
                        </span>
                        <span>Photo</span>
                      </button>
                      <button
                        className="primary-button create-post-submit"
                        type="button"
                        onClick={openCreatePost}
                      >
                        Create post
                      </button>
                    </div>
                  </div>

                  {feedError && (
                    <div className="feed-error" role="alert">
                      <span>{feedError}</span>
                      <button
                        type="button"
                        aria-label="Dismiss error"
                        onClick={() => setFeedError("")}
                      >
                        ×
                      </button>
                    </div>
                  )}
                  {feedLoading && feedDataReady && (
                    <div className="feed-loading" role="status">
                      Saving your change…
                    </div>
                  )}

                  {isCreatePostOpen &&
                    createPortal(
                      <div
                        className="discover-post-modal-backdrop"
                        role="presentation"
                        onMouseDown={(event) => {
                          if (event.target === event.currentTarget)
                            closeCreatePost();
                        }}
                      >
                        <form
                          ref={createPostDialogRef}
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby="create-post-title"
                          className="discover-post-modal"
                          onSubmit={createFeedPost}
                        >
                          <div className="discover-post-modal-header">
                            <h2 id="create-post-title">Create post</h2>
                            <button
                              type="button"
                              className="modal-close"
                              aria-label="Close create post"
                              onClick={closeCreatePost}
                            >
                              ×
                            </button>
                          </div>
                          <div className="discover-post-author">
                            <div className="user-avatar">
                              {currentUser.initials}
                            </div>
                            <div>
                              <strong>{currentUser.name}</strong>
                              <span>{currentUser.role}</span>
                              <span>{currentUser.school}</span>
                            </div>
                          </div>

                          {!isDiscoverPreviewOpen ? (
                            <>
                              <label className="discover-post-field">
                                <span>Post type</span>
                                <select
                                  value={discoverPostType}
                                  onChange={(event) => {
                                    const nextType = event.target.value;
                                    setDiscoverPostType(nextType);
                                    setDiscoverValidationErrors([]);
                                    if (nextType !== "image")
                                      setDiscoverImageCaption("");
                                    if (nextType === "question") {
                                      setDiscoverImage("");
                                      setDiscoverImageName("");
                                      setDiscoverImageMeta({
                                        type: "",
                                        size: 0,
                                        width: 0,
                                        height: 0,
                                      });
                                      setDiscoverImageAlt("");
                                    }
                                  }}
                                >
                                  <option value="question">Question</option>
                                  <option value="image">Image post</option>
                                </select>
                              </label>
                              <label className="discover-post-field">
                                <span>What would you like to share?</span>
                                <textarea
                                  value={discoverDraft}
                                  onChange={(event) =>
                                    setDiscoverDraft(event.target.value)
                                  }
                                  placeholder={
                                    discoverPostType === "question"
                                      ? "How does photosynthesis produce glucose?"
                                      : "Share a thought, study tip, or useful update..."
                                  }
                                  autoFocus
                                />
                              </label>
                              <div className="discover-post-fields-grid">
                                <label className="discover-post-field">
                                  <span>Subject</span>
                                  <select
                                    value={discoverSubject}
                                    onChange={(event) =>
                                      setDiscoverSubject(event.target.value)
                                    }
                                  >
                                    <option value="">Select subject</option>
                                    <option>Biology</option>
                                    <option>Chemistry</option>
                                    <option>Mathematics</option>
                                    <option>Physics</option>
                                    <option>English</option>
                                  </select>
                                </label>
                                <label className="discover-post-field">
                                  <span>Department</span>
                                  <select
                                    value={discoverDepartment}
                                    onChange={(event) =>
                                      setDiscoverDepartment(event.target.value)
                                    }
                                  >
                                    <option value="">Select department</option>
                                    <option>Science</option>
                                    <option>Humanities</option>
                                    <option>Languages</option>
                                    <option>Business</option>
                                  </select>
                                </label>
                                <label className="discover-post-field">
                                  <span>Class / Form</span>
                                  <select
                                    value={discoverClass}
                                    onChange={(event) =>
                                      setDiscoverClass(event.target.value)
                                    }
                                  >
                                    <option value="">Select class</option>
                                    <option>Form 1</option>
                                    <option>Form 2</option>
                                    <option>Form 3</option>
                                    <option>Form 4</option>
                                  </select>
                                </label>
                                <label className="discover-post-field">
                                  <span>Topic</span>
                                  <input
                                    type="text"
                                    value={discoverTopic}
                                    onChange={(event) =>
                                      setDiscoverTopic(event.target.value)
                                    }
                                    placeholder="e.g. Photosynthesis"
                                  />
                                </label>
                              </div>
                              <label className="discover-post-field">
                                <span>Related resource</span>
                                <select
                                  value={discoverRelatedResource}
                                  onChange={(event) =>
                                    setDiscoverRelatedResource(
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="">None</option>
                                  {postedResources.map((resource) => (
                                    <option
                                      key={resource.id}
                                      value={resource.title}
                                    >
                                      {resource.title}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {discoverPostType === "image" && (
                                <>
                                  <div
                                    className={`discover-image-dropzone ${isPostImageDragging ? "is-dragging" : ""} ${discoverImage ? "has-preview" : ""}`}
                                    onDragOver={(event) => {
                                      event.preventDefault();
                                      setIsPostImageDragging(true);
                                    }}
                                    onDragLeave={() =>
                                      setIsPostImageDragging(false)
                                    }
                                    onDrop={(event) => {
                                      event.preventDefault();
                                      handleDiscoverImage(
                                        event.dataTransfer.files[0],
                                      );
                                    }}
                                  >
                                    {discoverImage ? (
                                      <img
                                        className="discover-image-preview"
                                        src={discoverImage}
                                        alt={discoverImageAlt || "Post preview"}
                                      />
                                    ) : (
                                      <div className="discover-image-drop-copy">
                                        <IconPhoto size={26} />
                                        <strong>Add image</strong>
                                        <span>
                                          Drag an image here or click to choose
                                          · JPG, PNG, WEBP, GIF · max 5 MB
                                        </span>
                                      </div>
                                    )}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,image/gif"
                                      aria-label="Choose an image for your post"
                                      onChange={handleDiscoverImage}
                                    />
                                  </div>
                                  {discoverImage && (
                                    <div className="discover-post-fields-grid">
                                      <label className="discover-post-field">
                                        <span>Image description</span>
                                        <input
                                          type="text"
                                          value={discoverImageAlt}
                                          onChange={(event) =>
                                            setDiscoverImageAlt(
                                              event.target.value,
                                            )
                                          }
                                          placeholder="Describe the image for accessibility"
                                        />
                                      </label>
                                      {discoverPostType === "image" && (
                                        <label className="discover-post-field">
                                          <span>Image caption</span>
                                          <input
                                            type="text"
                                            value={discoverImageCaption}
                                            onChange={(event) =>
                                              setDiscoverImageCaption(
                                                event.target.value,
                                              )
                                            }
                                            placeholder="Add a caption (optional)"
                                          />
                                        </label>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                              {discoverValidationErrors.length > 0 && (
                                <div
                                  className="discover-post-errors"
                                  role="alert"
                                  aria-live="assertive"
                                >
                                  <strong>Check your post</strong>
                                  {discoverValidationErrors.map((error) => (
                                    <span key={error}>{error}</span>
                                  ))}
                                </div>
                              )}
                              <div className="discover-post-modal-footer">
                                <button
                                  type="button"
                                  className="text-button"
                                  onClick={saveDiscoverDraft}
                                >
                                  Save draft
                                </button>
                                <span>
                                  {discoverImageName || "Images are optional"}
                                </span>
                                <div className="discover-post-footer-actions">
                                  <button
                                    type="button"
                                    className="outline-button"
                                    onClick={closeCreatePost}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    className="outline-button"
                                    onClick={() => {
                                      if (!validateDiscoverPost().length)
                                        setIsDiscoverPreviewOpen(true);
                                    }}
                                  >
                                    Preview
                                  </button>
                                  <button
                                    type="submit"
                                    className="primary-button"
                                    disabled={feedLoading}
                                  >
                                    Post
                                  </button>
                                </div>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="discover-post-preview-card">
                                <span className="eyebrow">Post preview</span>
                                <div className="discover-post-preview-meta">
                                  <div className="user-avatar">
                                    {currentUser.initials}
                                  </div>
                                  <div>
                                    <strong>{currentUser.name}</strong>
                                    <span>
                                      {discoverPostType === "question"
                                        ? "Question"
                                        : "Image post"}
                                    </span>
                                  </div>
                                </div>
                                <span className="feed-subject-tag">
                                  {discoverSubject || "General"}
                                </span>
                                <p>{discoverDraft}</p>
                                {discoverImage && (
                                  <img
                                    src={discoverImage}
                                    alt={discoverImageAlt || "Post preview"}
                                  />
                                )}
                                {discoverImageCaption && (
                                  <small>{discoverImageCaption}</small>
                                )}
                              </div>
                              <div className="discover-post-modal-footer">
                                <button
                                  type="button"
                                  className="outline-button"
                                  onClick={() =>
                                    setIsDiscoverPreviewOpen(false)
                                  }
                                >
                                  Edit post
                                </button>
                                <div className="discover-post-footer-actions">
                                  <button
                                    type="button"
                                    className="outline-button"
                                    onClick={closeCreatePost}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    className="primary-button"
                                    disabled={feedLoading}
                                  >
                                    Post
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </form>
                      </div>,
                      document.body,
                    )}

                  {/* Feed Posts */}
                  {isInitialFeedLoading ? (
                    <div
                      className="feed-container feed-skeleton-list"
                      role="status"
                      aria-label="Loading Discover posts"
                      aria-busy="true"
                    >
                      {Array.from({ length: 3 }, (_, index) => (
                        <article
                          className="feed-post feed-skeleton"
                          key={`feed-skeleton-${index}`}
                          aria-hidden="true"
                        >
                          <div className="feed-post-header">
                            <div className="feed-post-author">
                              <span className="feed-skeleton-block feed-skeleton-avatar" />
                              <div className="feed-author-info">
                                <span className="feed-skeleton-block feed-skeleton-name" />
                                <span className="feed-skeleton-block feed-skeleton-school" />
                                <span className="feed-skeleton-block feed-skeleton-time" />
                              </div>
                            </div>
                          </div>
                          <div className="feed-post-content">
                            <span className="feed-skeleton-block feed-skeleton-tag" />
                            <span className="feed-skeleton-block feed-skeleton-line" />
                            <span className="feed-skeleton-block feed-skeleton-line feed-skeleton-line-short" />
                            <span className="feed-skeleton-block feed-skeleton-image" />
                          </div>
                          <div className="feed-skeleton-footer">
                            <span className="feed-skeleton-block feed-skeleton-stat" />
                            <span className="feed-skeleton-block feed-skeleton-stat" />
                            <span className="feed-skeleton-block feed-skeleton-stat" />
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="feed-container">
                      {visibleFeedPosts.map((post) => {
                        const interaction = feedInteractions[post.id] || {};
                        const authorId = post.authorId || post.author_id;
                        const authorRole = post.authorRole || post.author_role;
                        const isOwnPost =
                          isOwnedByUser(post, authenticatedUser?.id) ||
                          post.author === currentUser.name;
                        const isTeacherAuthor =
                          typeof authorRole === "string" &&
                          authorRole.split(/[· ]/)[0] === "Teacher";
                        const personFollow = {
                          target_type: "person",
                          target_key:
                            authorId || String(post.author || "").toLowerCase(),
                          target_name: post.author,
                          target_school: post.school || "",
                          target_role: isTeacherAuthor ? "Teacher" : "Student",
                        };
                        const isFollowingAuthor = currentFeedFollows.some(
                          (follow) =>
                            follow.target_type === "person" &&
                            follow.target_key === personFollow.target_key,
                        );
                        const likeCount =
                          post.likes + (interaction.liked ? 1 : 0);
                        const comments = postComments[post.id] || [];
                        const visibleComments = comments.slice(
                          0,
                          (commentPages[post.id] || 1) * 5,
                        );
                        const commentCount = post.comments + comments.length;
                        const shareCount =
                          post.shares + (interaction.reposted ? 1 : 0);
                        return (
                          <article
                            id={`discover-post-${post.id}`}
                            className={`feed-post feed-post-${post.type}`}
                            key={post.id}
                          >
                            <div className="feed-post-header">
                              <div className="feed-post-author">
                                <div className="feed-author-avatar">
                                  {post.authorAvatar}
                                </div>
                                <div className="feed-author-info">
                                  <span className="feed-author-name">
                                    {post.author}
                                  </span>
                                  <span className="feed-author-school">
                                    {post.school}
                                  </span>
                                  <span className="feed-post-time">
                                    {post.time}
                                  </span>
                                  {authorId &&
                                    authenticatedUser?.id &&
                                    authorId !== authenticatedUser.id && (
                                      <button
                                        type="button"
                                        className="feed-author-profile-link"
                                        onClick={() =>
                                          openUserProfile(authorId)
                                        }
                                      >
                                        View profile
                                      </button>
                                    )}
                                  {isTeacherAuthor &&
                                    authorId !== authenticatedUser?.id &&
                                    authenticatedUser?.id && (
                                      <button
                                        type="button"
                                        className="feed-author-follow-button"
                                        aria-pressed={isFollowingAuthor}
                                        onClick={() =>
                                          void toggleFollow(personFollow)
                                        }
                                      >
                                        {isFollowingAuthor
                                          ? "Following"
                                          : "Follow teacher"}
                                      </button>
                                    )}
                                </div>
                              </div>
                              <div className="feed-post-menu-wrap">
                                <button
                                  type="button"
                                  className="feed-post-menu"
                                  aria-label="Post options"
                                  aria-expanded={postMenuOpen === post.id}
                                  onClick={() =>
                                    setPostMenuOpen(
                                      postMenuOpen === post.id ? null : post.id,
                                    )
                                  }
                                >
                                  •••
                                </button>
                                {postMenuOpen === post.id && (
                                  <div className="feed-post-menu-popover">
                                    {post.author === currentUser.name && (
                                      <button
                                        type="button"
                                        onClick={() => startPostEdit(post)}
                                      >
                                        Edit post
                                      </button>
                                    )}
                                    {post.author === currentUser.name && (
                                      <button
                                        type="button"
                                        onClick={() => deletePost(post)}
                                      >
                                        Delete post
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => hidePost(post.id)}
                                    >
                                      Hide post
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void sharePost(post)}
                                    >
                                      Share post
                                    </button>
                                    {!isOwnPost &&
                                      !reportedPostIds.includes(post.id) && (
                                        <button
                                          type="button"
                                          onClick={() => reportPost(post)}
                                        >
                                          Report post
                                        </button>
                                      )}
                                    {reportedPostIds.includes(post.id) && (
                                      <span className="feed-post-menu-note">
                                        Reported
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {editingPostId === post.id ? (
                              <form
                                className="feed-post-edit-form"
                                onSubmit={(event) =>
                                  savePostEdit(post.id, event)
                                }
                              >
                                <textarea
                                  value={editingPostDraft}
                                  onChange={(event) =>
                                    setEditingPostDraft(event.target.value)
                                  }
                                  aria-label="Edit post"
                                  autoFocus
                                />
                                <div>
                                  <button
                                    type="button"
                                    className="outline-button"
                                    onClick={() => setEditingPostId(null)}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    className="primary-button"
                                    disabled={feedLoading}
                                  >
                                    Save
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className="feed-post-content">
                                {post.type === "question" ? (
                                  <>
                                    <div className="feed-subject-tag">
                                      {post.subject}
                                    </div>
                                    <p className="feed-question-text">
                                      {highlightSearchText(post.content)}
                                    </p>
                                    {post.image && (
                                      <div className="feed-resource-image">
                                        <img
                                          src={post.image}
                                          alt={
                                            post.imageAlt ||
                                            post.media?.altText ||
                                            "Attached to post"
                                          }
                                        />
                                        <button
                                          type="button"
                                          className="feed-image-download"
                                          onClick={() =>
                                            void downloadPostImage(post)
                                          }
                                        >
                                          <IconDownload size={15} /> Download
                                          image
                                        </button>
                                      </div>
                                    )}
                                  </>
                                ) : post.type === "book" ? (
                                  <>
                                    <div className="feed-subject-tag">
                                      {post.subject}
                                    </div>
                                    <h3 className="feed-resource-title">
                                      {highlightSearchText(post.title)}
                                    </h3>
                                    <p className="feed-resource-description">
                                      {post.description}
                                    </p>
                                    <div className="feed-resource-meta">
                                      <span className="feed-file-size">
                                        {post.file}
                                      </span>
                                    </div>
                                  </>
                                ) : post.type === "paper" ? (
                                  <>
                                    <div className="feed-subject-tag">
                                      {post.subject}
                                    </div>
                                    <h3 className="feed-resource-title">
                                      {highlightSearchText(post.title)}
                                    </h3>
                                    <p className="feed-resource-description">
                                      {post.description}
                                    </p>
                                    <div className="feed-resource-meta">
                                      <span className="feed-paper-year">
                                        {post.year}
                                      </span>
                                    </div>
                                  </>
                                ) : post.type === "video" ? (
                                  <>
                                    <div className="feed-subject-tag">
                                      {post.subject}
                                    </div>
                                    <h3 className="feed-resource-title">
                                      {highlightSearchText(post.title)}
                                    </h3>
                                    <p className="feed-resource-description">
                                      {post.description}
                                    </p>
                                    <div className="feed-resource-meta">
                                      <span className="feed-video-duration">
                                        {post.duration}
                                      </span>
                                    </div>
                                    <div className="feed-resource-image feed-reel-frame">
                                      <video
                                        ref={(video) => {
                                          if (video)
                                            feedVideoRefs.current.set(
                                              post.id,
                                              video,
                                            );
                                          else
                                            feedVideoRefs.current.delete(
                                              post.id,
                                            );
                                        }}
                                        className="feed-reel-video"
                                        playsInline
                                        muted
                                        loop
                                        preload="metadata"
                                        aria-label={post.title}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setActiveReelPost(post);
                                        }}
                                      >
                                        {post.videoUrl && (
                                          <source
                                            src={post.videoUrl}
                                            type={post.fileType || "video/mp4"}
                                          />
                                        )}
                                        Your browser does not support video
                                        playback.
                                      </video>
                                      <span
                                        className="feed-reel-hint"
                                        aria-hidden="true"
                                      >
                                        Tap to pause or play
                                      </span>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <p className="feed-question-text">
                                      {highlightSearchText(post.content)}
                                    </p>
                                    {post.image && (
                                      <div className="feed-resource-image">
                                        <img
                                          src={post.image}
                                          alt={
                                            post.imageAlt ||
                                            post.media?.altText ||
                                            "Attached to post"
                                          }
                                        />
                                        <button
                                          type="button"
                                          className="feed-image-download"
                                          onClick={() =>
                                            void downloadPostImage(post)
                                          }
                                        >
                                          <IconDownload size={15} /> Download
                                          image
                                        </button>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                            {["book", "paper", "video"].includes(post.type) && (
                              <button
                                type="button"
                                className="feed-open-resource"
                                onClick={() => openFeedResource(post)}
                              >
                                {post.type === "video"
                                  ? "Open video"
                                  : post.type === "paper"
                                    ? "Open PDF"
                                    : "Open book"}
                              </button>
                            )}

                            <div className="feed-post-stats">
                              <span className="feed-likes-count">
                                {likeCount} likes
                              </span>
                              <button
                                type="button"
                                className="feed-comments-count feed-stat-button"
                                onClick={() =>
                                  interactWithPost(post.id, "comment")
                                }
                                aria-label={`View ${commentCount} comments`}
                              >
                                {commentCount} comments
                              </button>
                              <span className="feed-shares-count">
                                {shareCount} shares
                              </span>
                            </div>

                            <div className="feed-post-actions">
                              <button
                                type="button"
                                className={`feed-action-btn feed-like-btn ${interaction.liked ? "is-active" : ""}`}
                                aria-label="Like post"
                                aria-pressed={Boolean(interaction.liked)}
                                onClick={() =>
                                  interactWithPost(post.id, "like")
                                }
                              >
                                <span>
                                  <IconThumbUp size={16} stroke={2} />
                                </span>
                                <span>Like</span>
                              </button>
                              <button
                                type="button"
                                className="feed-action-btn feed-comment-btn"
                                aria-label="Comment on post"
                                onClick={() =>
                                  interactWithPost(post.id, "comment")
                                }
                              >
                                <span>
                                  <IconMessageCircle size={16} stroke={2} />
                                </span>
                                <span>Comment</span>
                              </button>
                              <button
                                type="button"
                                className={`feed-action-btn feed-share-btn ${interaction.reposted ? "is-active" : ""}`}
                                aria-label="Repost post"
                                aria-pressed={Boolean(interaction.reposted)}
                                onClick={() =>
                                  interactWithPost(post.id, "repost")
                                }
                              >
                                <span>
                                  <IconRepeat size={16} stroke={2} />
                                </span>
                                <span>
                                  {interaction.reposted ? "Reposted" : "Repost"}
                                </span>
                              </button>
                            </div>

                            {openCommentPosts[post.id] && (
                              <MobileCommentSheet
                                author={post.author}
                                count={commentCount}
                                onClose={() => setOpenCommentPosts({})}
                              >
                                <form
                                  className="feed-comment-composer"
                                  onSubmit={(event) =>
                                    addComment(post.id, event)
                                  }
                                >
                                  <div className="feed-comment-avatar">
                                    {currentUser.initials}
                                  </div>
                                  <input
                                    type="text"
                                    value={commentDrafts[post.id] || ""}
                                    onChange={(event) =>
                                      setCommentDrafts((currentDrafts) => ({
                                        ...currentDrafts,
                                        [post.id]: event.target.value,
                                      }))
                                    }
                                    placeholder="Write a comment..."
                                    aria-label="Write a comment"
                                  />
                                  <button
                                    type="submit"
                                    className="feed-comment-submit"
                                    disabled={feedLoading}
                                  >
                                    Post
                                  </button>
                                </form>
                                {comments.length === 0 ? (
                                  <p className="feed-comments-empty">
                                    Be the first to comment.
                                  </p>
                                ) : (
                                  <div className="feed-comment-list">
                                    {visibleComments.map((comment) => (
                                      <div
                                        className="feed-comment"
                                        key={comment.id}
                                      >
                                        <div className="feed-comment-avatar">
                                          {comment.authorAvatar}
                                        </div>
                                        <div className="feed-comment-content">
                                          {editingComment?.postId === post.id &&
                                          editingComment.commentId ===
                                            comment.id ? (
                                            <form
                                              className="feed-inline-edit"
                                              onSubmit={(event) => {
                                                event.preventDefault();
                                                editComment(
                                                  post.id,
                                                  comment.id,
                                                  editingComment.content,
                                                );
                                              }}
                                            >
                                              <input
                                                type="text"
                                                value={editingComment.content}
                                                onChange={(event) =>
                                                  setEditingComment({
                                                    ...editingComment,
                                                    content: event.target.value,
                                                  })
                                                }
                                                autoFocus
                                              />
                                              <button type="submit">
                                                Save
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingComment(null)
                                                }
                                              >
                                                Cancel
                                              </button>
                                            </form>
                                          ) : (
                                            <div className="feed-comment-bubble">
                                              <strong>{comment.author}</strong>
                                              <p>
                                                {comment.content}
                                                {comment.edited && (
                                                  <em> · edited</em>
                                                )}
                                              </p>
                                            </div>
                                          )}
                                          <div className="feed-comment-actions">
                                            <button
                                              type="button"
                                              className={
                                                comment.liked ? "is-active" : ""
                                              }
                                              onClick={() =>
                                                toggleCommentLike(
                                                  post.id,
                                                  comment.id,
                                                )
                                              }
                                            >
                                              {comment.liked ? "Liked" : "Like"}
                                              {comment.likes > 0
                                                ? ` · ${comment.likes}`
                                                : ""}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                openReplyBox(
                                                  post.id,
                                                  comment.id,
                                                )
                                              }
                                            >
                                              Reply
                                            </button>
                                            {isOwnedByUser(
                                              comment,
                                              authenticatedUser?.id,
                                            ) && (
                                              <>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    startCommentEdit(
                                                      post.id,
                                                      comment,
                                                    )
                                                  }
                                                >
                                                  Edit
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    deleteComment(
                                                      post.id,
                                                      comment.id,
                                                    )
                                                  }
                                                >
                                                  Delete
                                                </button>
                                              </>
                                            )}
                                          </div>
                                          {(comment.replies || []).map(
                                            (reply) => (
                                              <div
                                                className="feed-reply"
                                                key={reply.id}
                                              >
                                                <div className="feed-comment-avatar">
                                                  {reply.authorAvatar}
                                                </div>
                                                <div>
                                                  <div className="feed-comment-bubble">
                                                    <strong>
                                                      {reply.author}
                                                    </strong>
                                                    <p>
                                                      {reply.content}
                                                      {reply.edited && (
                                                        <em> · edited</em>
                                                      )}
                                                    </p>
                                                  </div>
                                                  <div className="feed-comment-actions">
                                                    <button
                                                      type="button"
                                                      className={
                                                        reply.liked
                                                          ? "is-active"
                                                          : ""
                                                      }
                                                      onClick={() =>
                                                        toggleReplyLike(
                                                          post.id,
                                                          comment.id,
                                                          reply.id,
                                                        )
                                                      }
                                                    >
                                                      {reply.liked
                                                        ? "Liked"
                                                        : "Like"}
                                                      {reply.likes > 0
                                                        ? ` · ${reply.likes}`
                                                        : ""}
                                                    </button>
                                                    {reply.authorId ===
                                                      currentUser.id && (
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          deleteReply(
                                                            post.id,
                                                            comment.id,
                                                            reply.id,
                                                          )
                                                        }
                                                      >
                                                        Delete
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                              </div>
                                            ),
                                          )}
                                          {activeReply?.postId === post.id &&
                                            activeReply.commentId ===
                                              comment.id && (
                                              <form
                                                className="feed-reply-composer"
                                                onSubmit={(event) =>
                                                  addReply(
                                                    post.id,
                                                    comment.id,
                                                    event,
                                                  )
                                                }
                                              >
                                                <input
                                                  type="text"
                                                  value={
                                                    replyDrafts[
                                                      `${post.id}:${comment.id}`
                                                    ] || ""
                                                  }
                                                  onChange={(event) =>
                                                    setReplyDrafts(
                                                      (currentDrafts) => ({
                                                        ...currentDrafts,
                                                        [`${post.id}:${comment.id}`]:
                                                          event.target.value,
                                                      }),
                                                    )
                                                  }
                                                  placeholder="Write a reply..."
                                                  aria-label="Write a reply"
                                                />
                                                <button
                                                  type="submit"
                                                  disabled={feedLoading}
                                                >
                                                  Reply
                                                </button>
                                              </form>
                                            )}
                                        </div>
                                      </div>
                                    ))}
                                    {visibleComments.length <
                                      comments.length && (
                                      <button
                                        type="button"
                                        className="feed-load-more"
                                        onClick={() =>
                                          setCommentPages((currentPages) => ({
                                            ...currentPages,
                                            [post.id]:
                                              (currentPages[post.id] || 1) + 1,
                                          }))
                                        }
                                      >
                                        Load more comments
                                      </button>
                                    )}
                                  </div>
                                )}
                              </MobileCommentSheet>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                  {visibleFeedPosts.length < filteredFeedPosts.length && (
                    <div
                      ref={feedLoadMoreRef}
                      className="feed-infinite-loading"
                      role="status"
                    >
                      Loading more posts…
                    </div>
                  )}
                </main>

                {/* Right Sidebar */}
                <aside className="discover-right-sidebar">
                  {feedNotifications.length > 0 && (
                    <div className="sidebar-section discover-notifications-section">
                      <div className="sidebar-section-heading">
                        <h3 className="sidebar-section-title">Activity</h3>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => setFeedNotifications([])}
                        >
                          Clear
                        </button>
                      </div>
                      <div className="discover-notifications-list">
                        {feedNotifications.slice(0, 4).map((notification) => (
                          <div
                            className="discover-notification"
                            key={notification.id}
                          >
                            <span className="notification-item-dot" />
                            <span>
                              <strong>{notification.title}</strong>
                              <small>{notification.detail}</small>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <EventsPanel />

                  <div className="sidebar-section">
                    <div className="sidebar-section-heading">
                      <h3 className="sidebar-section-title">
                        Recently Shared Resources
                      </h3>
                    </div>
                    <div className="discover-recommendations">
                      {recommendedDiscoverResources.map((resource) => (
                        <button
                          type="button"
                          className="discover-recommendation"
                          key={resource.id}
                          onClick={() => openResource(resource)}
                        >
                          {resource.image && (
                            <img src={resource.image} alt="" />
                          )}
                          <span>
                            <strong>{resource.title}</strong>
                            <small>{resource.meta}</small>
                          </span>
                        </button>
                      ))}
                      {recommendedDiscoverResources.length === 0 && (
                        <p className="empty-followed">
                          No resources have been shared yet.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Followed Accounts */}
                  <div className="sidebar-section">
                    <h3 className="sidebar-section-title">Followed Accounts</h3>
                    <div className="sidebar-followed">
                      {currentFeedFollows
                        .filter(
                          (follow) =>
                            follow.target_type === "person" &&
                            follow.target_role === "Teacher",
                        )
                        .map((follow) => (
                          <div
                            className="followed-item"
                            key={`${follow.target_type}-${follow.target_key}`}
                          >
                            <div className="followed-avatar">
                              {follow.target_name
                                .split(/\s+/)
                                .map((part) => part[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div className="followed-info">
                              <span className="followed-name">
                                {follow.target_name}
                              </span>
                              <span className="followed-school">
                                {follow.target_school}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="followed-btn"
                              onClick={() => void toggleFollow(follow)}
                            >
                              Following
                            </button>
                          </div>
                        ))}
                      {!currentFeedFollows.some(
                        (follow) =>
                          follow.target_type === "person" &&
                          follow.target_role === "Teacher",
                      ) && (
                        <p className="empty-followed">
                          No followed accounts yet.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Suggested Schools */}
                  {hasRole(authenticatedUser, "Student") && (
                    <div className="sidebar-section">
                      <h3 className="sidebar-section-title">
                        Suggested Teachers
                      </h3>
                      <div className="sidebar-suggestions">
                        {suggestedTeachers.map((teacher) => {
                          const follow = {
                            target_type: "person",
                            target_key: teacher.id,
                            target_name: teacher.name,
                            target_school: teacher.school || "",
                            target_role: "Teacher",
                          };
                          return (
                            <div className="suggestion-item" key={teacher.id}>
                              <div className="suggestion-avatar">
                                {teacher.name
                                  .split(/\s+/)
                                  .map((part) => part[0])
                                  .join("")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <div className="suggestion-info">
                                <span className="suggestion-name">
                                  {teacher.name}
                                </span>
                                <span className="suggestion-followers">
                                  {teacher.isVerified
                                    ? "Verified Teacher"
                                    : "Teacher"}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="suggestion-btn"
                                onClick={() => void toggleFollow(follow)}
                              >
                                Follow
                              </button>
                            </div>
                          );
                        })}
                        {suggestedTeachersError && (
                          <p className="empty-followed" role="alert">
                            {suggestedTeachersError}
                          </p>
                        )}
                        {!suggestedTeachersError &&
                          suggestedTeachers.length === 0 && (
                            <p className="empty-followed">
                              No suggested Teachers right now.
                            </p>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Suggested Schools */}
                  <div className="sidebar-section">
                    <h3 className="sidebar-section-title">Suggested Schools</h3>
                    <div className="sidebar-suggestions">
                      {suggestedSchoolFollows.map((follow) => {
                        const following = currentFeedFollows.some(
                          (item) =>
                            item.target_key === follow.target_key &&
                            item.target_type === follow.target_type,
                        );
                        return (
                          <div
                            className="suggestion-item"
                            key={follow.target_key}
                          >
                            <div className="suggestion-avatar">
                              {follow.target_name
                                .split(/\s+/)
                                .map((part) => part[0])
                                .join("")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div className="suggestion-info">
                              <span className="suggestion-name">
                                {follow.target_name}
                              </span>
                              <span className="suggestion-followers">
                                School community
                              </span>
                            </div>
                            <button
                              type="button"
                              className="suggestion-btn"
                              aria-pressed={following}
                              onClick={() => void toggleFollow(follow)}
                            >
                              {following ? "Following" : "Follow"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </div>
        ) : currentPage === "notifications" ? (
          <NotificationsPage onNavigate={navigateTo} />
        ) : currentPage === "scholastic-hub" ? (
          <ScholasticHub
            HeaderActions={HeaderActions}
            resources={postedResources}
            onAction={showAction}
            onNavigate={navigateTo}
            onOpenResource={openResource}
          />
        ) : currentPage === "scholastic-repository" ? (
          <ScholasticHub
            HeaderActions={HeaderActions}
            resources={postedResources}
            initialView="repository"
            showOverview={false}
            onAction={showAction}
            onNavigate={navigateTo}
            onOpenResource={openResource}
          />
        ) : currentPage === "scholastic-progress" ? (
          <ScholasticHub
            HeaderActions={HeaderActions}
            resources={postedResources}
            initialView="progress"
            showOverview={false}
            onAction={showAction}
            onNavigate={navigateTo}
            onOpenResource={openResource}
          />
        ) : currentPage === "scholastic-review" && !canReviewResources ? (
          <Navigate to="/scholastic-hub" replace />
        ) : currentPage === "scholastic-review" ? (
          <ScholasticHub
            HeaderActions={HeaderActions}
            resources={postedResources}
            initialView="review"
            showOverview={false}
            onAction={showAction}
            onNavigate={navigateTo}
            onOpenResource={openResource}
          />
        ) : currentPage === "scholastic-docs" ? (
          <ScholasticHub
            HeaderActions={HeaderActions}
            resources={postedResources}
            initialView="docs"
            showOverview={false}
            onAction={showAction}
            onNavigate={navigateTo}
            onOpenResource={openResource}
          />
        ) : currentPage === "scholastic-collections" ? (
          <ScholasticHub
            HeaderActions={HeaderActions}
            resources={postedResources}
            initialView="collections"
            showOverview={false}
            onAction={showAction}
            onNavigate={navigateTo}
            onOpenResource={openResource}
          />
        ) : currentPage === "publisher-studio" &&
          currentPublisherAccess === "verified" ? (
          <PublisherStudioPage
            onNavigate={navigateTo}
            onAction={showAction}
            onSubmitResource={savePostedResource}
            publisherName={authenticatedUser?.name || ""}
          />
        ) : currentPage === "publisher-studio" &&
          canOpenPublisherStudio &&
          currentPublisherAccess === "error" ? (
          <section className="product-page teacher-verification-page">
            <header className="product-page-header teacher-verification-header">
              <div>
                <span className="eyebrow">Publisher studio</span>
                <h1>Unable to check verification</h1>
                <p>
                  Your publishing access could not be confirmed with the server.
                </p>
              </div>
            </header>
            <div className="teacher-verification-notice" role="alert">
              <span className="teacher-verification-icon" aria-hidden="true">
                <IconShieldCheck size={25} />
              </span>
              <h2>Check your connection and try again</h2>
              <p>
                {publisherAccess?.userId === authenticatedUser?.id
                  ? publisherAccess.message
                  : "Unable to verify your account right now."}
              </p>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setPublisherAccess(null);
                  setPublisherAccessRetry((attempt) => attempt + 1);
                }}
              >
                Try again
              </button>
            </div>
          </section>
        ) : currentPage === "publisher-studio" &&
          canOpenPublisherStudio &&
          currentPublisherAccess === "checking" ? (
          <section
            className="product-page teacher-verification-page"
            role="status"
            aria-live="polite"
          >
            <div className="teacher-verification-notice">
              <span className="teacher-verification-icon" aria-hidden="true">
                <IconShieldCheck size={25} />
              </span>
              <h1>Checking teacher verification</h1>
              <p>Confirming your publishing access with Learn Hub.</p>
            </div>
          </section>
        ) : currentPage === "publisher-studio" && canOpenPublisherStudio ? (
          <section className="product-page teacher-verification-page">
            <header className="library-header settings-page-header teacher-verification-header">
              <div className="library-header-content">
                <div className="page-heading">
                  <h1>Verification status</h1>
                </div>
                <HeaderActions
                  onNavigate={navigateTo}
                  onAction={showAction}
                  user={authenticatedUser}
                />
              </div>
            </header>
            <div className="teacher-verification-notice" role="status">
              <span className="teacher-verification-icon" aria-hidden="true">
                <IconShieldCheck size={25} />
              </span>
              <h2>Teacher verification pending</h2>
              <p>
                An administrator must verify your Teacher account before your
                publishing tools become available.
              </p>
              <div className="teacher-verification-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setIsVerificationPendingDialogOpen(true)}
                >
                  Check verification status
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => navigateTo("home")}
                >
                  Return home
                </button>
              </div>
            </div>
          </section>
        ) : currentPage === "publisher-studio" ? (
          <section className="product-page" role="alert">
            <h1>Access denied</h1>
            <p>Only teachers and administrators can post learning resources.</p>
            <button
              type="button"
              className="primary-button"
              onClick={() => navigateTo("home")}
            >
              Return home
            </button>
          </section>
        ) : currentPage === "resource-list" && resourceCollection ? (
          resourceCollection.categories ? (
            <ResourceCategoryListPage
              categories={resourceCollection.categories}
              onNavigate={navigateTo}
              onOpenCategory={(category) =>
                openCollection(category.name, category.items)
              }
            />
          ) : (
            <ResourceListPage
              title={resourceCollection.title}
              items={resourceCollection.items}
              onNavigate={navigateTo}
              onOpenResource={openResource}
              collectionId={resourceCollection.collectionId}
              onAddResources={addResourcesToCollection}
              onRemoveResource={removeResourceFromCollection}
            />
          )
        ) : currentPage === "resource" && selectedResource ? (
          <ResourceDetailPage
            key={selectedResource.id}
            resource={selectedResource}
            resources={postedResources}
            returnPage={resourceReturnPage}
            onNavigate={navigateTo}
            onAction={showAction}
            onOpenReader={() => openReader(selectedResource)}
            onOpenVideoPlayer={() => openVideoPlayer(selectedResource)}
            onOpenResource={openResource}
            onOpenPublisher={() => openPublisher(selectedResource)}
            onProgress={(progress) =>
              updateReadingProgress(selectedResource, progress)
            }
            isInLibrary={libraryResourceKeys.has(resourceKey(selectedResource))}
            isDownloaded={downloadedResourceKeys.has(
              resourceKey(selectedResource),
            )}
            onToggleLibrary={() => toggleLibrary(selectedResource)}
            onDownload={() => downloadResource(selectedResource)}
            onFollowPublisher={toggleFollow}
            isFollowingPublisher={feedFollows.some((follow) => (
              follow.target_type === "person"
              && follow.target_key === (selectedResource.contributorId || selectedResource.contributor_id)
            ))}
            currentUserId={authenticatedUser?.id}
          />
        ) : currentPage === "publisher" && (publisherTargetId || selectedResource) ? (
          <PublisherPage
            key={publisherTargetId || selectedResource?.contributorId || "publisher"}
            publisherId={publisherTargetId || selectedResource?.contributorId || selectedResource?.contributor_id}
            resource={selectedResource}
            onNavigate={navigateTo}
            onOpenResource={openResource}
            onFollow={toggleFollow}
            currentUserId={authenticatedUser?.id}
          />
        ) : currentPage === "video-player" && selectedResource ? (
          <VideoPlayerPage
            key={selectedResource.id}
            resource={selectedResource}
            onNavigate={navigateTo}
            onProgress={(progress) =>
              updateReadingProgress(selectedResource, progress)
            }
          />
        ) : currentPage === "reader" && selectedResource ? (
          <ResourceReaderPage
            key={selectedResource.id}
            resource={selectedResource}
            returnPage={resourceReturnPage}
            onNavigate={navigateTo}
            onProgress={(progress) =>
              updateReadingProgress(selectedResource, progress)
            }
          />
        ) : currentPage === "profile" ? (
          <ProfilePage
            key={profileTargetId || authenticatedUser?.id || "guest-profile"}
            targetId={profileTargetId}
            onOpenSettings={() => setCurrentPage("settings")}
            onOpenResource={openResource}
            onFollow={toggleFollow}
            isFollowing={currentFeedFollows.some(
              (follow) =>
                follow.target_type === "person" &&
                follow.target_key === profileTargetId,
            )}
          />
        ) : currentPage === "settings" ? (
          <SettingsPage
            onNavigate={navigateTo}
            onAction={showAction}
            preferences={settingsPreferences}
            onPreferenceChange={updateSettingPreference}
            onResetRecommendationHistory={resetRecommendationHistory}
          />
        ) : null}
      </main>
      {isVerificationPendingDialogOpen &&
        currentPage === "publisher-studio" &&
        currentPublisherAccess === "pending" &&
        createPortal(
          <div
            className="feed-confirmation-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeVerificationPendingDialog();
              }
            }}
          >
            <section
              ref={verificationPendingDialogRef}
              className="feed-confirmation-dialog teacher-verification-status-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="teacher-verification-pending-title"
            >
              <div className="feed-confirmation-heading">
                <h2 id="teacher-verification-pending-title">
                  Your account is not yet verified
                </h2>
                <button
                  type="button"
                  className="modal-close"
                  aria-label="Close verification notice"
                  title="Close verification notice"
                  onClick={closeVerificationPendingDialog}
                >
                  <IconX size={18} />
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
      <LearnHubAssistant
        currentPage={currentPage}
        resource={selectedResource}
        userId={authenticatedUser?.id || 'guest'}
        onOpenResource={openAssistantResource}
      />
      {actionMessage &&
        createPortal(
          <div className="app-action-toast" role="status" aria-live="polite">
            {actionMessage}
          </div>,
          document.body,
        )}
      {currentPage !== "home" && (
        <MobileScholasticMenu
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
          onNavigate={navigateFromMobileMenu}
          canOpenPublisherStudio={canOpenPublisherStudio}
          canReviewResources={canReviewResources}
        />
      )}
      {activeReelPost &&
        createPortal(
          <div
            className="discover-reel-backdrop"
            role="presentation"
            onWheel={(event) => {
              if (Math.abs(event.deltaY) > 20)
                navigateReel(event.deltaY > 0 ? 1 : -1);
            }}
            onTouchStart={(event) => {
              reelTouchStartY.current = event.touches[0].clientY;
            }}
            onTouchEnd={(event) => {
              const startY = reelTouchStartY.current;
              const endY = event.changedTouches[0].clientY;
              reelTouchStartY.current = null;
              if (startY !== null && Math.abs(endY - startY) > 50)
                navigateReel(endY < startY ? 1 : -1);
            }}
          >
            <div
              className="discover-reel-viewer"
              role="dialog"
              aria-modal="true"
              aria-label="Video viewer"
            >
              <button
                type="button"
                className="discover-reel-close"
                aria-label="Close video viewer"
                onClick={() => setActiveReelPost(null)}
              >
                <IconX size={22} />
              </button>
              <video
                ref={reelVideoRef}
                className="discover-reel-video"
                autoPlay
                controls
                playsInline
                muted
                loop
                poster={activeReelPost.image}
              >
                {activeReelPost.videoUrl && (
                  <source
                    src={activeReelPost.videoUrl}
                    type={activeReelPost.fileType || "video/mp4"}
                  />
                )}
                Your browser does not support video playback.
              </video>
              <div className="discover-reel-info">
                <strong>{activeReelPost.title}</strong>
                <span>
                  {activeReelPost.author} · {activeReelPost.school}
                </span>
                <small>Swipe or scroll for the next video</small>
              </div>
              <button
                type="button"
                className="discover-reel-next discover-reel-prev"
                aria-label="Previous video"
                onClick={() => navigateReel(-1)}
              >
                <IconChevronRight size={24} />
              </button>
              <button
                type="button"
                className="discover-reel-next"
                aria-label="Next video"
                onClick={() => navigateReel(1)}
              >
                <IconChevronRight size={24} />
              </button>
            </div>
          </div>,
          document.body,
        )}
      {(pendingFeedAction || reportDialogPost) &&
        createPortal(
          <div
            className="feed-confirmation-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeFeedDialogs();
            }}
          >
            {reportDialogPost ? (
              <form
                ref={feedDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="report-post-title"
                className="feed-confirmation-dialog"
                onSubmit={submitPostReport}
              >
                <div className="feed-confirmation-heading">
                  <div>
                    <span className="eyebrow">Safety review</span>
                    <h2 id="report-post-title">Report post</h2>
                  </div>
                  <button
                    type="button"
                    className="modal-close"
                    aria-label="Close report dialog"
                    onClick={closeFeedDialogs}
                  >
                    ×
                  </button>
                </div>
                <p>
                  Tell us why you are reporting this post. The report will be
                  recorded as pending for moderation review.
                </p>
                <label className="discover-post-field">
                  <span>Report category</span>
                  <select
                    value={reportCategory}
                    onChange={(event) => setReportCategory(event.target.value)}
                  >
                    <option value="spam">Spam or misleading content</option>
                    <option value="harassment">Harassment or bullying</option>
                    <option value="inappropriate">Inappropriate content</option>
                    <option value="copyright">Copyright concern</option>
                    <option value="other">Something else</option>
                  </select>
                </label>
                <div className="feed-confirmation-actions">
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => setReportDialogPost(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="primary-button">
                    Submit report
                  </button>
                </div>
              </form>
            ) : (
              <div
                ref={feedDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="feed-confirmation-title"
                className="feed-confirmation-dialog"
              >
                <div className="feed-confirmation-heading">
                  <div>
                    <span className="eyebrow">Confirm action</span>
                    <h2 id="feed-confirmation-title">
                      {pendingFeedAction?.type === "delete"
                        ? "Delete post?"
                        : pendingFeedAction?.type === "delete-comment"
                          ? "Delete comment?"
                          : pendingFeedAction?.type === "delete-reply"
                            ? "Delete reply?"
                            : "Hide post?"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    className="modal-close"
                    aria-label="Close confirmation"
                    onClick={closeFeedDialogs}
                  >
                    ×
                  </button>
                </div>
                <p>
                  {pendingFeedAction?.type === "delete"
                    ? "This post will be permanently removed from your Discover feed."
                    : pendingFeedAction?.type === "delete-comment"
                      ? "This comment will be permanently removed from the discussion."
                      : pendingFeedAction?.type === "delete-reply"
                        ? "This reply will be permanently removed from the discussion."
                        : "This post will be removed from your feed."}
                </p>
                <div className="feed-confirmation-actions">
                  <button
                    type="button"
                    className="outline-button"
                    onClick={closeFeedDialogs}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => {
                      if (pendingFeedAction?.type === "delete")
                        confirmDeletePost(pendingFeedAction.post);
                      else if (pendingFeedAction?.type === "delete-comment")
                        confirmDeleteComment(
                          pendingFeedAction.postId,
                          pendingFeedAction.commentId,
                        );
                      else if (pendingFeedAction?.type === "delete-reply")
                        confirmDeleteReply(
                          pendingFeedAction.postId,
                          pendingFeedAction.commentId,
                          pendingFeedAction.replyId,
                        );
                      else confirmHidePost(pendingFeedAction.postId);
                    }}
                  >
                    {pendingFeedAction?.type.startsWith("delete")
                      ? "Delete"
                      : "Hide post"}
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
      {currentPage !== "reader" &&
        !Object.values(openCommentPosts).some(Boolean) && (
          <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
            <button
              type="button"
              className={currentPage === "home" ? "active" : ""}
              onClick={() => navigateTo("home")}
            >
              <IconHome size={20} />
              <span>Home</span>
            </button>
            <button
              type="button"
              className={currentPage === "library" ? "active" : ""}
              onClick={() => navigateTo("library")}
            >
              <IconBook size={20} />
              <span>Library</span>
            </button>
            <button
              type="button"
              className={currentPage === "discover" ? "active" : ""}
              onClick={() => navigateTo("discover")}
            >
              <IconCompass size={20} />
              <span>Discover</span>
            </button>
            <button
              type="button"
              className={currentPage === "scholastic-hub" ? "active" : ""}
              onClick={() => navigateTo("scholastic-hub")}
            >
              <IconSchool size={20} />
              <span>Scholastic Hub</span>
            </button>
            <button
              type="button"
              className={currentPage === "profile" ? "active" : ""}
              onClick={() => navigateTo("profile")}
            >
              <IconUser size={20} />
              <span>Profile</span>
            </button>
          </nav>
        )}
    </div>
  );
}

function App() {
  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AppRoutes />
    </BrowserRouter>
  );
}

function AppRoutes() {
  const { pathname } = useLocation();
  const user = useAppStore((state) => state.user);
  if (pathname === "/admin/login") {
    return hasRole(user, "Admin") ? (
      <Navigate to="/admin" replace />
    ) : (
      <Login adminPortal />
    );
  }
  if (pathname === "/admin/register" || pathname === "/admin/signup") {
    return hasRole(user, "Admin") ? (
      <Navigate to="/admin" replace />
    ) : (
      <Register adminPortal />
    );
  }
  if (pathname.startsWith("/admin")) {
    return pathname === "/admin" && hasRole(user, "Admin") ? (
      <AdminDashboard />
    ) : (
      <Navigate to="/admin/login" replace />
    );
  }
  if (pathname === "/reset-password") return <PasswordReset />;
  if (pathname === "/login" || pathname === "/register") return <AuthPage />;
  if (pathname === "/complete-profile") {
    return user ? <CompleteProfile /> : <Navigate to="/register" replace />;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <AppContent />;
}

export default App;
