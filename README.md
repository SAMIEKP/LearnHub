<div align="center">
  <img src="src/assets/learnhub-logo.png" alt="LearnHub Logo" width="120" />
  <h1>LearnHub</h1>
  <p>
    <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript" />
    <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
    <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
    <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
    <img src="https://img.shields.io/badge/Flask-000000?style=for-the-badge&logo=flask&logoColor=white" alt="Flask" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
  </p>
</div>

## Digital Educational Library Platform for Secondary Schools in Malawi

Learn Hub is a digital educational library platform designed to improve access to organized learning and teaching resources for secondary schools in Malawi. The platform allows verified schools and teachers to publish educational materials while students and teachers can discover, read, save, download, and discuss resources.

The platform focuses on books, past examination papers, subject notes, pamphlets, revision guides, and educational video tutorials. It also provides school profiles, personalized recommendations, personal libraries, school updates, and student questions linked to learning resources.

---

## Screenshots

<table align="center">
  <tr>
    <td align="center">
      <strong>Home Page</strong><br />
      <img src="docs/screenshots/Home%20page.png" alt="Home Page" width="420" />
    </td>
    <td align="center">
      <strong>Login Form</strong><br />
      <img src="docs/screenshots/Login%20form.png" alt="Login Form" width="420" />
    </td>
  </tr>
  <tr>
    <td align="center">
      <strong>Signup Form</strong><br />
      <img src="docs/screenshots/Signup%20form.png" alt="Signup Form" width="420" />
    </td>
    <td align="center">
      <strong>Library Page</strong><br />
      <img src="docs/screenshots/Library%20Page.png" alt="Library Page" width="420" />
    </td>
  </tr>
  <tr>
    <td align="center">
      <strong>Search Result Form</strong><br />
      <img src="docs/screenshots/Search%20Result%20form.png" alt="Search Result Form" width="420" />
    </td>
    <td align="center">
      <strong>Questions Form</strong><br />
      <img src="docs/screenshots/Questions%20form.png" alt="Questions Form" width="420" />
    </td>
  </tr>
  <tr>
    <td align="center">
      <strong>Resource Upload Form</strong><br />
      <img src="docs/screenshots/Resource%20Upload%20form.png" alt="Resource Upload Form" width="420" />
    </td>
    <td align="center">
      <strong>AI Assistance Model</strong><br />
      <img src="docs/screenshots/AI%20Assistance%20Model.png" alt="AI Assistance Model" width="420" />
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <strong>Admin Dashboard</strong><br />
      <img src="docs/screenshots/Admin%20DashBoard.png" alt="Admin Dashboard" width="420" />
    </td>
  </tr>
</table>

---

## Project Purpose

Many students and teachers have limited access to quality learning materials. Textbooks may be insufficient, outdated, or unevenly distributed, while past examination papers, revision notes, and teaching resources may be difficult to locate.

Learn Hub addresses this challenge by providing a centralized digital library where approved educational materials can be organized according to subject, department, class, school, publisher, and resource type.

---

## Main Features

### Local backend

The app connects to the Express backend in `backend/` for account registration,
sign-in, and resource publishing. Accounts, sessions, and resource metadata are
stored in SQLite; uploaded files are stored in the backend's `uploads/`
directory. The database and files remain local and are excluded from version
control. Google and Facebook sign-in can create a student account on first use
or sign in an existing account whose verified email matches.
After signup, learners can add their school, class, department, and subjects
before continuing to Home. For local accounts, these profile details are saved
in this browser under the account ID; learners can also skip profile completion
and update their details later from Profile. Profiles are scoped to the signed-in
account. Other signed-in users can view a public profile but cannot edit it.

Password reset links are single-use and expire after 30 minutes. In local
development without SMTP settings, the reset form provides a development link
directly. For email delivery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
`SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in `backend/.env`; never commit
SMTP credentials. Production requires SMTP delivery. After a successful reset,
existing sessions are invalidated.

To enable Google and Facebook sign-in, set `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `FACEBOOK_APP_ID`, and `FACEBOOK_APP_SECRET` in
`backend/.env`. Set `API_PUBLIC_ORIGIN` to the public origin of the Express API
and register these callback paths with each provider:
`/api/auth/oauth/google/callback` and `/api/auth/oauth/facebook/callback`.
For local development with the default ports, the callback URLs are
`http://localhost:4000/api/auth/oauth/google/callback` and
`http://localhost:4000/api/auth/oauth/facebook/callback`. Use HTTPS callback
URLs for production.

### Startup and Setup

The repository includes single-command startup scripts that launch all three services (the React frontend, the Express API, and the Python search/assistant API). On startup, the scripts install any missing Node or Python dependencies, create `backend/.env` from `backend/.env.example` if absent, and set up the Python `.venv` environment:

- **Windows:** `.\start.bat` (or double-click `start.bat`)
- **macOS / Linux:** `./start.sh`
- **Direct npm command:** `npm run dev`

`npm run dev` uses the project `.venv` Python interpreter when available (preferring Python 3.11 on Windows). The `PYTHON` environment variable overrides the interpreter path. Pressing Ctrl+C stops all services.

### AI Assistant API Configuration

The Python search/assistant service uses two AI provider APIs configured in `backend/.env` (initialized from `backend/.env.example`):

- **Main API (Gemini):** `GEMINI_API_KEY` (with `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL`).
- **Fallback API (OpenAI):** `OPENAI_API_KEY` (with `OPENAI_MODEL`).

The assistant routes requests through Gemini as the primary provider and falls back to OpenAI when needed. The service operates with either both keys configured or with only one API key configured.

The backend uses the `better-sqlite3` package (SQLite is embedded; no separate
database server is needed). Its connection helper opens the configured database
file during development and an in-memory database when `NODE_ENV=test`. Run the
backend tests from the project root with `npm --prefix backend test`; the test
database is discarded when each test process exits, leaving
`backend/data/learnhub.sqlite` untouched. To check the SQLite schema and core
constraints alone, run `npm --prefix backend run test:db`. User database tests
create a new in-memory database and users table before each test; run only those
with `npm --prefix backend run test:users`.

During development, the frontend proxies `/api` requests to the backend on
`localhost:4000`, so the browser uses the same origin for both the app and API.
Set `REACT_APP_API_URL` in the root `.env` file to override this URL. The
backend listens on port `4000` by default and exposes `/health` as its health
check. For access from another device on the local network, open the frontend
using the host computer's LAN IP and allow port `3000` through the host firewall
for the local subnet; port `4000` does not need to be exposed to other devices.

Signed-in users' resources are saved to the backend and available from Home,
Discover, and the PDF/Video libraries. In the unsigned demo session, posts
remain local to the browser.

Signed-in Discover posts, comments, replies, reactions, follows, and hidden-post
preferences are stored in the backend SQLite database and shared with other
signed-in browsers connected to the same backend. The Discover feed refreshes
automatically while open and when the browser tab regains focus.

Books, papers, and videos published by signed-in Teachers or Admins are stored
with their files in the backend and shared across accounts. Home and Library
refresh the shared resource list automatically while open and when the tab
regains focus. Teachers can delete their own published resources. Teacher
accounts can create and delete their own upcoming events from the Discover
sidebar; events are visible to signed-in users on the same backend. Students
can opt in to event-start reminders, which appear as browser notifications when
permitted or as in-app notifications while Learn Hub is open. Students also see
suggested Teacher accounts in Discover and can follow them.

### Roles and access checks

The backend stores each account's role and returns it from sign-in and
`/api/auth/me`. Signup creates a Student or Teacher account based on the
registration form; Admin is never an option on public registration.

Students can publish question or image posts in Discover, rate books, ask
questions about books, and interact with Discover posts. Book ratings and
questions are stored in the current browser. Teachers can answer book
questions, follow and be followed, and publish resources after an Admin verifies
their account. Student accounts cannot be followed. Admins can assign account
roles and verify Teacher accounts from the protected dashboard. Resource upload
checks are enforced by the backend as well as the frontend.

Admins use the separate `/admin/login` page and `/admin` workspace for platform
analytics, account access management, report moderation, profile details, and
local dashboard preferences. Access Management provides account search and role
filters alongside role assignment and Teacher verification. The normal
`/login` page and `/api/auth/login` endpoint reject Admin accounts. Analytics
are loaded from the Admin-protected
`GET /api/auth/admin/analytics` endpoint. Admin-only account endpoints list
accounts (`GET /api/auth/users`) and assign Student or Teacher roles
(`PATCH /api/auth/users/:id/role`). Submitted Discover post reports can be
reviewed with `GET /api/social/reports` and resolved with
`PATCH /api/social/reports/:id/status`.

Bootstrap Admin accounts only as the database operator by updating the role in
the configured SQLite database, for example:
`UPDATE users SET role = 'Admin' WHERE email = 'admin@example.com';`. Public
signup and the role-management endpoint cannot create Admin accounts.

### Digital library

- Digital books.
- Past examination papers.
- Subject notes.
- Pamphlets.
- Revision guides.
- School publications.
- Teacher explanations.
- Video tutorials.

### Account types

- Students.
- Teachers.
- Schools or organizations.
- Platform administrators.

### Student features

- Register with a school.
- Select a class or Form.
- Select one or more departments optionally.
- Search for learning materials.
- Add resources to a personal library.
- Create personal collections.
- Download approved resources for offline use.
- Ask questions about books and other materials.
- Like questions and answers.
- Follow school profiles.
- Receive school and resource notifications.
- Receive personalized recommendations.

### Teacher features

- Register with an approved school.
- Select a department and subjects taught.
- Publish past papers.
- Publish subject notes.
- Publish video tutorials.
- Answer student questions.
- Answer questions related to books.
- Mark answers correct where authorized.
- Follow school profiles.

### School features

- Create a verified school profile.
- Upload a school logo.
- Upload a campus cover image.
- Publish books.
- Publish official school learning materials.
- Publish past papers and pamphlets.
- Publish revision packages.
- Publish school announcements.
- Manage approved school members.
- Receive questions about school-published books.

### Discovery and recommendations

- Search by title, author, subject, department, class, school, resource type, language, and year.
- Browse books, papers, questions, feed activity, and schools.
- Home recommendations prioritize selected subjects and the learner's school, then use successful searches and opened, saved, or downloaded resources to find related content. Previously interacted resources are not recommended again.
- View new uploads from the user’s school.
- Follow schools and receive selected updates.
- Save searches and receive notifications about matching resources.

### Personal library

- Saved books and resources.
- Downloaded materials.
- Personal collections.
- Completed resources.
- Saved videos.
- Reading activity.
- Resource history.

### Questions and answers

Students can ask questions from a book or resource detail page. The question can include the book, subject, class, chapter, page number, and selected text where available.

A question card follows this format:

```text
[Profile Image] James Mike
Lilongwe Secondary School · Student · Form 3

How does photosynthesis produce glucose?

Biology · Science Department
3 answers · 12 likes
```

The publisher receives a notification when a question is posted about a published resource. Teachers and other permitted users can answer, while authorized teachers and heads of department can mark answers as correct.

---

## Main Navigation

```text
Home | Library | Discover | Notifications | Profile
```

### Home

The Home page shows:

- Recommended books and papers.
- Continue reading or recently used resources.
- Latest uploads from the user’s school.
- New resources from followed schools.
- Popular and recently added materials.
- Search suggestions and TF-IDF-ranked results are based only on resources posted to Home.

### Settings

Appearance, accessibility, recommendation-source, and library display preferences
are saved in this browser and applied throughout the app. Notification delivery
and public-profile privacy controls require platform services that are not
configured in this version.

### Library

The Library contains the user’s saved and downloaded resources, collections, completed materials, and activity history.

### Discover

Questions and feed activity are included inside Discover.

```text
All | Books | Papers | Questions | Feed | Schools
```

### Notifications

Notifications include school uploads, new resources, answers, correct-answer confirmations, saved-search matches, and updates from followed schools.

### Profile

The Profile page contains personal information, school membership, department information, notification settings, account settings, and Publisher Studio where applicable.

---

## Publishing Rules

| Account type | Books | Past papers | Notes | Videos | Questions |
|---|---:|---:|---:|---:|---:|
| School | Yes | Yes | Yes | Yes | No |
| Teacher | No | Yes | Yes | Yes | Answers |
| Student | No | No | No | No | Yes |
| Administrator | Yes | Yes | Yes | Yes | Moderation |

### Publisher identity

Every resource displays its publisher.

School-published resource:

```text
Published by:
Lilongwe Secondary School
Verified school publisher
```

Teacher-published resource:

```text
Published by:
Peter Banda
Teacher · Science Department
Lilongwe Secondary School
```

---

## Registration and Verification

### Student registration

Students provide:

- Full name.
- Class or Form.
- Optional department selection.
- School.
- Registration number where required.
- Email address.
- Phone number.
- Password.

### Teacher registration

Teachers provide:

- Full name.
- School.
- Department.
- Subjects taught.
- Staff number where applicable.
- Email address.
- Phone number.
- Password.

### School registration

Schools provide:

- Institution name.
- Location and district.
- School type.
- Official email and phone number.
- School description.
- Registration number where applicable.
- School logo.
- Campus cover image.
- Authorized representative details.
- Administrator password.

### Verification flow

```text
Registration submitted
        ↓
Email verification
        ↓
Phone verification
        ↓
School membership verification
        ↓
Administrator approval
        ↓
Account activation
```

---

## Profile Editing Rules

Students and teachers may edit permitted profile information once every six months.

Schools may edit their main profile information once every two years. Emergency changes to official contact information should use a separate verification and approval process.

Users cannot directly change their role, school membership, registration number, staff number, or verification status.

---

## Recommendations

Recommendations use:

- Selected departments.
- Class or Form.
- School.
- Subjects.
- Books opened.
- Resources downloaded.
- Resources liked or saved.
- Search history.
- Questions asked.
- Videos watched.
- Followed schools.
- Recent school uploads.

Recommendations may display explanations such as:

```text
Recommended because you selected Science.
Recommended because you read Biology Form 3 Notes.
New from your school.
Popular among Form 3 Science students.
```

---

## Low-Data and Offline Support

The platform is designed to support users with unreliable or expensive internet access.

Planned capabilities include:

- Downloading approved resources.
- Wi-Fi-only download settings.
- Low-data and standard file quality.
- Resuming interrupted downloads.
- Viewing file size before downloading.
- Downloading subject collections.
- Synchronizing activity after reconnecting.
- Removing downloaded files without removing library records.

---

## Accessibility

The platform should support:

- Adjustable text size.
- High-contrast mode.
- Dark mode.
- Screen-reader-compatible labels.
- Keyboard navigation.
- Alternative text for images.
- Video captions.
- Video transcripts.
- Dyslexia-friendly font options.
- Reduced-motion settings.

---

## Resource Management

Resources should include structured information such as:

- Title.
- Description.
- Author.
- Publisher.
- School.
- Subject.
- Department.
- Class or Form.
- Resource type.
- Language.
- Academic year.
- Edition.
- ISBN where available.
- File information.
- Copyright statement.
- Approval status.

The system should support resource versioning so that corrections and curriculum updates can be recorded without losing the previous version.

---

## Technology Stack Used

- **Frontend:** React, React Router, Tailwind CSS, Zustand, Axios, `pdfjs-dist` / `react-pdf`
- **Backend:** Node.js, Express, SQLite (`better-sqlite3`)
- **Search & AI Assistant:** Python, Flask, `scikit-learn`, `pypdf`, Gemini API (primary) and OpenAI API (fallback)

---

## Project Structure

```text
src/
├── components/
├── pages/
├── layouts/
├── hooks/
├── services/
├── types/
├── utils/
└── lib/
```

Feature areas:

```text
Authentication
Profiles
Schools
Memberships
Resources
Books
Past Papers
Library
Discover
Questions
Notifications
Recommendations
Publisher Studio
Administration
```

---

## Acceptance Criteria

### Registration

- Users can register as students, teachers, or schools.
- Required fields are validated.
- Email and phone verification work.
- Students can select zero or more departments.
- Teachers can select departments and subjects.
- Schools can upload logos and cover images.

### Profiles

- Students and teachers can edit permitted fields according to the six-month rule.
- Schools can edit profile information according to the two-year rule.
- Users cannot edit another user’s profile.
- Roles and school memberships require authorization.

### Publishing

- Schools can publish books and official materials.
- Teachers can publish past papers, notes, and videos.
- Teachers cannot publish books when book publishing is restricted.
- Every resource displays the correct publisher.
- Resource metadata is stored correctly.
- Resource versions can be recorded.

### Digital library

- Users can search by subject, department, class, resource type, school, and year.
- Users can save resources.
- Users can create personal collections.
- Users can download approved resources.
- Low-data options are available.
- Publisher catalogues display published materials.
- Saved searches can generate notifications.

### Discover

- Discover contains All, Books, Papers, Questions, Feed, and Schools.
- Questions and feed are located inside Discover.
- Users can follow school profiles.
- School uploads appear in appropriate feeds and notifications.

### Recommendations

- Department selection affects recommendations.
- Class or Form affects recommendations.
- School uploads are prioritized.
- Reading activity affects recommendations.
- Recommendation reasons are displayed where possible.

### Questions

- Students can ask questions about specific books.
- Book and publisher information is attached automatically.
- Publishers receive relevant notifications.
- Teachers can answer permitted questions.
- Authorized teachers and HODs can mark answers correct.
- Users can like questions and answers.

---

## Contribution Guidelines

Contributions should be focused on improving access to organized educational materials.

Before contributing:

1. Review the project requirements.
2. Keep changes focused on one feature or improvement.
3. Use clear names for components, pages, and services.
4. Test changes on mobile and desktop layouts.
5. Confirm that role permissions are preserved.
6. Check that school and user data remain properly separated.
7. Update the documentation when behavior changes.

Suggested contribution workflow:

```text
Create a feature branch
        ↓
Implement the change
        ↓
Test the change
        ↓
Update documentation
        ↓
Submit a pull request
```

---

## Project Status

Learn Hub was developed as a school mini-project. The React frontend, Express/SQLite backend, and Python search/AI assistant service are implemented and runnable locally using the startup scripts.

