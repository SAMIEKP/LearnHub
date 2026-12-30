import {
  IconActivity,
  IconBook,
  IconCheck,
  IconSearch,
  IconSettings,
  IconShieldCheck,
  IconUserPlus,
  IconUsers,
  IconX,
  IconFlag,
  IconTrash,
} from "@tabler/icons-react";
import { formatReportDate } from "./formatReportDate";

const pieColors = [
  "#164b42",
  "#ff7259",
  "#5f9bc7",
  "#e6b84a",
  "#9275b8",
  "#73a9a0",
];

export function initials(name) {
  return (name || "Admin")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function createPieData(items) {
  const validItems = items.filter(
    (item) => Number.isFinite(item.count) && item.count > 0,
  );
  const total = validItems.reduce((sum, item) => sum + item.count, 0);
  let start = 0;
  const segments = validItems.map((item, index) => {
    const end = start + (item.count / total) * 100;
    const segment = {
      ...item,
      color: pieColors[index % pieColors.length],
      percentage: Math.round((item.count / total) * 100),
      start,
      end,
    };
    start = end;
    return segment;
  });
  return {
    total,
    segments,
    gradient: segments
      .map(
        ({ color, start: segmentStart, end }) =>
          `${color} ${segmentStart}% ${end}%`,
      )
      .join(", "),
  };
}

function PieWidget({ eyebrow, title, icon: Icon, items, emptyMessage }) {
  const { total, segments, gradient } = createPieData(items);
  return (
    <section className="admin-dashboard-panel admin-chart-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-kicker">{eyebrow}</span>
          <h2>{title}</h2>
        </div>
        <Icon size={19} />
      </div>
      {segments.length ? (
        <div className="admin-pie-layout">
          <div
            className="admin-pie-chart"
            role="img"
            aria-label={`${title}: ${segments.map(({ label, count }) => `${label} ${count}`).join(", ")}`}
            style={{ background: `conic-gradient(${gradient})` }}
          >
            <span className="admin-pie-center">
              <strong>{total}</strong>
              <small>Total</small>
            </span>
          </div>
          <ul className="admin-pie-legend">
            {segments.map(({ label, count, color, percentage }) => (
              <li key={label}>
                <span
                  className="admin-pie-swatch"
                  style={{ background: color }}
                />
                <span>{label}</span>
                <strong>{count}</strong>
                <small>{percentage}%</small>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="admin-pie-empty">{emptyMessage}</p>
      )}
    </section>
  );
}

function PreferenceToggle({ checked, label, description, onChange }) {
  return (
    <label className="admin-preference">
      <span className="admin-preference-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

export function AccountsPanel({
  accounts,
  accountsLoading,
  accountsError,
  filteredAccounts,
  accountSearch,
  onAccountSearchChange,
  accountRoleFilter,
  onAccountRoleFilterChange,
  accountActionId,
  user,
  preferences,
  updateAccount,
}) {
  return (
    <section className="admin-dashboard-panel admin-access-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-kicker">Users and permissions</span>
          <h2>Manage user access</h2>
        </div>
        <span className="admin-count-pill">{accounts.length} accounts</span>
      </div>
      <p className="admin-panel-description">
        Search accounts, assign Student or Teacher roles, and verify Teachers
        before they can publish resources.
      </p>
      {accountsError && (
        <p className="admin-dashboard-error" role="alert">
          {accountsError}
        </p>
      )}
      <div className="admin-access-toolbar">
        <label className="admin-account-search">
          <IconSearch size={17} aria-hidden="true" />
          <span className="admin-visually-hidden">Search accounts</span>
          <input
            type="search"
            value={accountSearch}
            onChange={(event) => onAccountSearchChange(event.target.value)}
            placeholder="Search by name or email"
          />
        </label>
        <label className="admin-account-filter">
          <span>Role</span>
          <select
            value={accountRoleFilter}
            onChange={(event) => onAccountRoleFilterChange(event.target.value)}
            aria-label="Filter accounts by role"
          >
            <option value="all">All roles</option>
            <option value="Student">Students</option>
            <option value="Teacher">Teachers</option>
            <option value="Admin">Admins</option>
          </select>
        </label>
      </div>
      {accountsLoading ? (
        <p className="admin-dashboard-status" role="status">
          Loading accounts…
        </p>
      ) : filteredAccounts.length ? (
        <div
          className={`admin-account-list ${preferences.compactTables ? "is-compact" : ""}`}
        >
          {filteredAccounts.map((account) => (
            <article className="admin-account-row" key={account.id}>
              <div className="admin-account-identity">
                <span className="admin-account-avatar">
                  {initials(account.name)}
                </span>
                <span>
                  <strong>{account.name}</strong>
                  <small>
                    {preferences.compactTables ? account.role : account.email}
                  </small>
                </span>
              </div>
              <label className="admin-account-role">
                Role
                <select
                  value={account.role}
                  disabled={
                    account.id === user?.id || accountActionId === account.id
                  }
                  onChange={(event) =>
                    void updateAccount(account, { role: event.target.value })
                  }
                  aria-label={`Role for ${account.name}`}
                >
                  <option value="Student">Student</option>
                  <option value="Teacher">Teacher</option>
                  {account.role === "Admin" && (
                    <option value="Admin">Admin</option>
                  )}
                </select>
              </label>
              {account.role === "Teacher" && (
                <div className="admin-account-verification">
                  <span className={account.isVerified ? "is-verified" : ""}>
                    {account.isVerified ? "Verified" : "Pending verification"}
                  </span>
                  <button
                    type="button"
                    className="admin-dashboard-button secondary"
                    disabled={accountActionId === account.id}
                    onClick={() =>
                      void updateAccount(account, {
                        verified: !account.isVerified,
                      })
                    }
                  >
                    {account.isVerified
                      ? "Revoke verification"
                      : "Verify Teacher"}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : accounts.length ? (
        <div className="admin-empty-state">
          <span className="admin-empty-icon">
            <IconSearch size={22} />
          </span>
          <h3>No matching accounts</h3>
          <p>Try a different search term or role filter.</p>
        </div>
      ) : (
        <div className="admin-empty-state">
          <span className="admin-empty-icon">
            <IconUserPlus size={22} />
          </span>
          <h3>No accounts yet</h3>
          <p>Registered accounts will appear here for access management.</p>
        </div>
      )}
    </section>
  );
}

export function AnalyticsPanel({
  error,
  isLoading,
  analytics,
  preferences,
  reportsLoading,
  pendingReports,
  recentReports,
  accountsLoading,
  accountsError,
  recentAccounts,
  onViewAllReports,
  onViewAllAccounts,
}) {
  return (
    <>
      {error && (
        <p className="admin-dashboard-error" role="alert">
          {error}
        </p>
      )}
      {isLoading ? (
        <p className="admin-dashboard-status" role="status">
          Loading analytics…
        </p>
      ) : (
        <section className="admin-overview-content">
          {(preferences.showAccountsMetric ||
            preferences.showResourcesMetric ||
            preferences.showSessionsMetric ||
            preferences.showReportsMetric) && (
            <div
              className="admin-dashboard-metrics"
              aria-label="Platform totals"
            >
              {preferences.showAccountsMetric && (
                <article className="admin-metric-card">
                  <span className="admin-metric-icon">
                    <IconUsers size={19} />
                  </span>
                  <span>Total accounts</span>
                  <strong>{analytics.totals.users}</strong>
                  <small>Across all account types</small>
                </article>
              )}
              {preferences.showResourcesMetric && (
                <article className="admin-metric-card">
                  <span className="admin-metric-icon coral">
                    <IconBook size={19} />
                  </span>
                  <span>Published resources</span>
                  <strong>{analytics.totals.resources}</strong>
                  <small>Books, papers, and videos</small>
                </article>
              )}
              {preferences.showSessionsMetric && (
                <article className="admin-metric-card">
                  <span className="admin-metric-icon blue">
                    <IconActivity size={19} />
                  </span>
                  <span>Active sessions</span>
                  <strong>{analytics.totals.activeSessions}</strong>
                  <small>Currently valid sessions</small>
                </article>
              )}
              {preferences.showReportsMetric && (
                <article className="admin-metric-card">
                  <span className="admin-metric-icon gold">
                    <IconFlag size={19} />
                  </span>
                  <span>Pending reports</span>
                  <strong>{reportsLoading ? "—" : pendingReports}</strong>
                  <small>Awaiting moderation</small>
                </article>
              )}
            </div>
          )}
          {(preferences.showUsersByRole || preferences.showResourcesByType) && (
            <div
              className={`admin-analytics-grid ${preferences.showUsersByRole !== preferences.showResourcesByType ? "single-panel" : ""}`}
            >
              {preferences.showUsersByRole && (
                <PieWidget
                  eyebrow="People"
                  title="Users by role"
                  icon={IconUsers}
                  items={analytics.usersByRole.map(({ role, count }) => ({
                    label: role,
                    count,
                  }))}
                  emptyMessage="No accounts yet."
                />
              )}
              {preferences.showResourcesByType && (
                <PieWidget
                  eyebrow="Library"
                  title="Resources by type"
                  icon={IconBook}
                  items={analytics.resourcesByType.map(({ type, count }) => ({
                    label: type.replaceAll("_", " "),
                    count,
                  }))}
                  emptyMessage="No resources published yet."
                />
              )}
            </div>
          )}
          {(preferences.showRecentReports ||
            preferences.showRecentAccounts) && (
            <div
              className={`admin-recent-grid ${preferences.showRecentReports !== preferences.showRecentAccounts ? "single-panel" : ""}`}
            >
              {preferences.showRecentReports && (
                <section className="admin-dashboard-panel admin-recent-panel">
                  <div className="admin-panel-heading">
                    <div>
                      <span className="admin-kicker">Latest activity</span>
                      <h2>Recent reports</h2>
                    </div>
                    <button
                      type="button"
                      className="admin-text-link"
                      onClick={onViewAllReports}
                    >
                      View all
                    </button>
                  </div>
                  {reportsLoading ? (
                    <p className="admin-dashboard-status" role="status">
                      Loading reports…
                    </p>
                  ) : recentReports.length ? (
                    <div className="admin-recent-list">
                      {recentReports.map((report) => (
                        <article
                          className="admin-recent-report"
                          key={report.id}
                        >
                          <span
                            className={`admin-report-status status-${report.status}`}
                          >
                            {report.status}
                          </span>
                          <div>
                            <strong>
                              {report.reporterName} reported a post
                            </strong>
                            <small>
                              {report.category.replaceAll("_", " ")} ·{" "}
                              {formatReportDate(report.createdAt)}
                            </small>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="admin-recent-empty">
                      No reports have been submitted.
                    </p>
                  )}
                </section>
              )}
              {preferences.showRecentAccounts && (
                <section className="admin-dashboard-panel admin-recent-panel">
                  <div className="admin-panel-heading">
                    <div>
                      <span className="admin-kicker">Community</span>
                      <h2>Recent accounts</h2>
                    </div>
                    <button
                      type="button"
                      className="admin-text-link"
                      onClick={onViewAllAccounts}
                    >
                      View all
                    </button>
                  </div>
                  {accountsLoading ? (
                    <p className="admin-dashboard-status" role="status">
                      Loading accounts…
                    </p>
                  ) : accountsError ? (
                    <p className="admin-dashboard-error" role="alert">
                      {accountsError}
                    </p>
                  ) : recentAccounts.length ? (
                    <div className="admin-recent-list">
                      {recentAccounts.map((account) => (
                        <article
                          className="admin-recent-account"
                          key={account.id}
                        >
                          <span className="admin-account-avatar">
                            {initials(account.name)}
                          </span>
                          <span>
                            <strong>{account.name}</strong>
                            <small>{account.email}</small>
                          </span>
                          <span className="admin-recent-role">
                            {account.role}
                          </span>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="admin-recent-empty">
                      No accounts have been created.
                    </p>
                  )}
                </section>
              )}
            </div>
          )}
          {!(
            preferences.showAccountsMetric ||
            preferences.showResourcesMetric ||
            preferences.showSessionsMetric ||
            preferences.showReportsMetric ||
            preferences.showUsersByRole ||
            preferences.showResourcesByType ||
            preferences.showRecentReports ||
            preferences.showRecentAccounts
          ) && (
            <div className="admin-dashboard-panel admin-empty-state">
              <h3>Overview is hidden</h3>
              <p>Choose the cards and charts you want to see in Settings.</p>
            </div>
          )}
        </section>
      )}
    </>
  );
}

export function ReportsPanel({
  pendingReports,
  reportFilter,
  onReportFilterChange,
  reportsError,
  reportsLoading,
  visibleReports,
  reportActionId,
  updateReportStatus,
  removeReportedPost,
}) {
  return (
    <section className="admin-dashboard-panel admin-reports-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-kicker">Community moderation</span>
          <h2>Submitted reports</h2>
        </div>
        <span className="admin-count-pill">{pendingReports} pending</span>
      </div>
      <p className="admin-panel-description">
        Review reports submitted for Discover posts and library books, then remove material when needed.
      </p>
      <div className="admin-report-toolbar">
        <label htmlFor="admin-report-filter">Show reports</label>
        <select
          id="admin-report-filter"
          value={reportFilter}
          onChange={(event) => onReportFilterChange(event.target.value)}
        >
          <option value="pending">Pending</option>
          <option value="reviewed">Reviewed</option>
          <option value="dismissed">Dismissed</option>
          <option value="all">All reports</option>
        </select>
      </div>
      {reportsError && (
        <p className="admin-dashboard-error" role="alert">
          {reportsError}
        </p>
      )}
      {reportsLoading ? (
        <p className="admin-dashboard-status" role="status">
          Loading reports…
        </p>
      ) : visibleReports.length ? (
        <div className="admin-report-list">
          {visibleReports.map((report) => (
            <article className="admin-report-card" key={report.id}>
              <div className="admin-report-topline">
                <span className={`admin-report-status status-${report.status}`}>
                  {report.status}
                </span>
                <time dateTime={report.createdAt}>
                  {formatReportDate(report.createdAt)}
                </time>
              </div>
              <div className="admin-report-meta">
                <span className="admin-report-category">
                  {report.category.replaceAll("_", " ")}
                </span>
                <span>
                  {report.reporterName} reported {report.isResourceReport ? `the book “${report.resourceTitle}”` : `${report.authorName}'s ${report.postType} post`}
                </span>
              </div>
                <blockquote>{report.postContent}</blockquote>
                {report.postStatus === "removed" && <p className="admin-dashboard-status">Material removed by an Admin.</p>}
              <p className="admin-report-email">
                Reporter: {report.reporterEmail}
              </p>
              {report.status === "pending" && (
                <div className="admin-report-actions">
                  <button
                    type="button"
                    className="admin-dashboard-button secondary"
                    disabled={reportActionId === report.id}
                    onClick={() => void updateReportStatus(report, "reviewed")}
                  >
                    <IconCheck size={16} /> Mark reviewed
                  </button>
                  <button
                    type="button"
                    className="admin-dashboard-button danger"
                    disabled={reportActionId === report.id}
                    onClick={() => void updateReportStatus(report, "dismissed")}
                  >
                    <IconX size={16} /> Dismiss report
                  </button>
                  {report.postStatus !== "removed" && <button
                    type="button"
                    className="admin-dashboard-button danger"
                    disabled={reportActionId === report.id}
                    onClick={() => void removeReportedPost(report)}
                  >
                    <IconTrash size={16} /> {report.isResourceReport ? 'Remove book' : 'Remove post'}
                  </button>}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-empty-state">
          <span className="admin-empty-icon">
            <IconShieldCheck size={22} />
          </span>
          <h3>No {reportFilter === "all" ? "" : `${reportFilter} `}reports</h3>
          <p>Submitted Discover reports will appear here for moderation.</p>
        </div>
      )}
    </section>
  );
}

export function ProfilePanel({
  user,
  profileForm,
  onProfileFormChange,
  saveAdminProfile,
  profileError,
  profileSaved,
  profileSaving,
}) {
  return (
    <section className="admin-dashboard-panel admin-profile-panel">
      <div className="admin-profile-hero">
        <span className="admin-profile-avatar">{initials(user?.name)}</span>
        <div>
          <span className="admin-kicker">Administrator account</span>
          <h2>{user?.name || "Admin"}</h2>
          <p>{user?.email || "No email address available"}</p>
        </div>
        <span className="admin-role-badge">
          <IconShieldCheck size={15} /> Admin
        </span>
      </div>
      <form className="admin-profile-form" onSubmit={saveAdminProfile}>
        <label>
          <span>Full name</span>
          <input
            required
            maxLength={100}
            value={profileForm.name}
            onChange={(event) =>
              onProfileFormChange("name", event.target.value)
            }
            autoComplete="name"
          />
        </label>
        <label>
          <span>Email address</span>
          <input
            required
            type="email"
            maxLength={254}
            value={profileForm.email}
            onChange={(event) =>
              onProfileFormChange("email", event.target.value)
            }
            autoComplete="email"
          />
        </label>
        <div className="admin-profile-details">
          <div>
            <span>Account role</span>
            <strong>Administrator</strong>
          </div>
          <div>
            <span>Access</span>
            <strong>Platform analytics and moderation</strong>
          </div>
        </div>
        {profileError && (
          <p className="admin-dashboard-error" role="alert">
            {profileError}
          </p>
        )}
        {profileSaved && (
          <p className="admin-profile-success" role="status">
            Profile changes saved.
          </p>
        )}
        <button
          type="submit"
          className="admin-dashboard-button"
          disabled={profileSaving}
        >
          {profileSaving ? "Saving…" : "Save profile"}
        </button>
      </form>
    </section>
  );
}

export function SettingsPanel({ preferences, updatePreference }) {
  return (
    <section className="admin-dashboard-panel admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-kicker">Personalize your workspace</span>
          <h2>Dashboard settings</h2>
        </div>
        <IconSettings size={19} />
      </div>
      <p className="admin-panel-description">
        These preferences are saved in this browser for your administrator
        account.
      </p>
      <div className="admin-preference-list">
        <span className="admin-settings-group-title">
          Dashboard quick access
        </span>
        <p className="admin-panel-description">
          Choose which overview cards and charts appear on your dashboard.
        </p>
        <PreferenceToggle
          checked={preferences.showAccountsMetric}
          label="Total accounts card"
          description="Show the number of registered users."
          onChange={(value) => updatePreference("showAccountsMetric", value)}
        />
        <PreferenceToggle
          checked={preferences.showResourcesMetric}
          label="Published resources card"
          description="Show the number of published learning resources."
          onChange={(value) => updatePreference("showResourcesMetric", value)}
        />
        <PreferenceToggle
          checked={preferences.showSessionsMetric}
          label="Active sessions card"
          description="Show the number of currently valid sessions."
          onChange={(value) => updatePreference("showSessionsMetric", value)}
        />
        <PreferenceToggle
          checked={preferences.showReportsMetric}
          label="Pending reports card"
          description="Show reports waiting for review."
          onChange={(value) => updatePreference("showReportsMetric", value)}
        />
        <PreferenceToggle
          checked={preferences.showUsersByRole}
          label="Users by role chart"
          description="Show the account distribution across roles."
          onChange={(value) => updatePreference("showUsersByRole", value)}
        />
        <PreferenceToggle
          checked={preferences.showResourcesByType}
          label="Resources by type chart"
          description="Show the published resource distribution."
          onChange={(value) => updatePreference("showResourcesByType", value)}
        />
        <PreferenceToggle
          checked={preferences.showRecentReports}
          label="Recent reports card"
          description="Show the latest community reports on Overview."
          onChange={(value) => updatePreference("showRecentReports", value)}
        />
        <PreferenceToggle
          checked={preferences.showRecentAccounts}
          label="Recent accounts card"
          description="Show the latest registered accounts on Overview."
          onChange={(value) => updatePreference("showRecentAccounts", value)}
        />
        <span className="admin-settings-group-title">Workspace behavior</span>
        <PreferenceToggle
          checked={preferences.compactTables}
          label="Compact account lists"
          description="Use a denser layout and show account roles instead of email addresses in Access Management."
          onChange={(value) => updatePreference("compactTables", value)}
        />
        <PreferenceToggle
          checked={preferences.confirmReportActions}
          label="Confirm report actions"
          description="Ask before marking a report as reviewed or dismissing it."
          onChange={(value) => updatePreference("confirmReportActions", value)}
        />
      </div>
    </section>
  );
}
