import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'learnhub-backend-test-'));
process.env.NODE_ENV = 'test';
process.env.UPLOAD_DIRECTORY = path.join(testDirectory, 'uploads');
process.env.CLIENT_ORIGIN = 'http://localhost:3000';
process.env.GEMINI_API_KEY = 'test-gemini-api-key';
process.env.ASSISTANT_PROXY_KEY = 'test-assistant-proxy-key';
process.env.ASSISTANT_SERVICE_URL = 'http://assistant.test/assistant/chat';
process.env.SMTP_HOST = '';
process.env.SMTP_FROM = '';

const [{ app }, { db }] = await Promise.all([
  import('../src/app.js'),
  import('../src/db/database.js'),
]);

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  db.close();
  fs.rmSync(testDirectory, { recursive: true, force: true });
});

test('registers, authenticates, publishes resources, serves the uploaded file, and logs out', async () => {
  const healthResponse = await fetch(`${baseUrl}/health`);
  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), {
    status: 'ok',
    service: 'learnhub-backend',
    environment: 'test',
  });

  const lanCorsPreflight = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://127.0.0.1:3000',
      'Access-Control-Request-Method': 'POST',
    },
  });
  assert.equal(lanCorsPreflight.status, 204);
  assert.equal(lanCorsPreflight.headers.get('access-control-allow-origin'), 'http://127.0.0.1:3000');

  const untrustedCorsPreflight = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://untrusted.example:3000',
      'Access-Control-Request-Method': 'POST',
    },
  });
  assert.equal(untrustedCorsPreflight.headers.get('access-control-allow-origin'), null);

  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Taylor Learner',
      email: `taylor-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
      role: 'Student',
    }),
  });
  assert.equal(registration.status, 201);
  assert.match(registration.headers.get('set-cookie'), /HttpOnly/);
  const { user } = await registration.json();
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  assert.equal(user.name, 'Taylor Learner');
  assert.equal(user.role, 'Student');

  const currentUserResponse = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie },
  });
  assert.equal(currentUserResponse.status, 200);
  const currentUser = (await currentUserResponse.json()).user;
  assert.equal(currentUser.id, user.id);
  assert.equal(currentUser.role, 'Student');

  const wrongLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'incorrect-password' }),
  });
  assert.equal(wrongLogin.status, 401);

  const form = new FormData();
  form.append('type', 'book');
  form.append('form', 'Form 2');
  form.append('title', 'Uploaded Biology Notes');
  form.append('subject', 'Biology');
  form.append('description', 'A sample uploaded PDF.');
  form.append('file', new Blob(['%PDF-1.4 test file'], { type: 'application/pdf' }), 'biology-notes.pdf');
  const studentUpload = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
  assert.equal(studentUpload.status, 403);

  db.prepare("UPDATE users SET role = 'Teacher' WHERE id = ?").run(user.id);
  const teacherLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'StrongPass1!' }),
  });
  assert.equal(teacherLogin.status, 200);
  assert.equal((await teacherLogin.json()).user.role, 'Teacher');

  const publishResponse = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
  assert.equal(publishResponse.status, 201);
  const { resource } = await publishResponse.json();
  assert.equal(resource.title, 'Uploaded Biology Notes');
  assert.equal(resource.type, 'book');
  assert.equal(resource.form, 'Form 2');
  assert.equal(resource.reviewStatus, 'pending');

  db.prepare("UPDATE users SET role = 'Admin' WHERE id = ?").run(user.id);
  const reviewQueueResponse = await fetch(`${baseUrl}/api/resources/review-queue`, {
    headers: { Cookie: cookie },
  });
  assert.equal(reviewQueueResponse.status, 200);
  assert.equal((await reviewQueueResponse.json()).resources[0].form, 'Form 2');
  const approvalResponse = await fetch(`${baseUrl}/api/resources/review-queue/${resource.id}`, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'verified' }),
  });
  assert.equal(approvalResponse.status, 200);
  assert.equal((await approvalResponse.json()).resource.form, 'Form 2');

  const listResponse = await fetch(`${baseUrl}/api/resources`, {
    headers: { Cookie: cookie },
  });
  assert.equal(listResponse.status, 200);
  assert.equal((await listResponse.json()).resources[0].id, resource.id);

  const secondAccountRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Resource Reader',
      email: `reader-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
      role: 'Student',
    }),
  });
  const secondAccountCookie = secondAccountRegistration.headers.get('set-cookie').split(';')[0];
  const sharedResourceResponse = await fetch(`${baseUrl}/api/resources`, {
    headers: { Cookie: secondAccountCookie },
  });
  assert.equal(sharedResourceResponse.status, 200);
  assert.equal((await sharedResourceResponse.json()).resources[0].id, resource.id);

  const initialRating = await fetch(`${baseUrl}/api/resources/${resource.id}/rating`, {
    headers: { Cookie: secondAccountCookie },
  });
  assert.deepEqual(await initialRating.json(), {
    rating: 0,
    reviews: 0,
    userRating: 0,
  });
  const saveRating = (rating) => fetch(`${baseUrl}/api/resources/${resource.id}/rating`, {
    method: 'PUT',
    headers: { Cookie: secondAccountCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating }),
  });
  assert.equal((await saveRating(6)).status, 400);
  assert.deepEqual(await (await saveRating(4)).json(), {
    rating: 4,
    reviews: 1,
    userRating: 4,
  });
  assert.deepEqual(await (await saveRating(5)).json(), {
    rating: 5,
    reviews: 1,
    userRating: 5,
  });

  const fileResponse = await fetch(`${baseUrl}${resource.fileUrl}`, {
    headers: { Cookie: cookie },
  });
  assert.equal(fileResponse.status, 200);
  assert.equal(fileResponse.headers.get('content-type'), 'application/pdf');
  assert.equal(await fileResponse.text(), '%PDF-1.4 test file');

  const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie },
  });
  assert.equal(logoutResponse.status, 204);
  const expiredSession = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie },
  });
  assert.equal(expiredSession.status, 401);
});

test('only administrators can manage account roles', async () => {
  const adminRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'System Admin',
      email: `admin-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
    }),
  });

  const admin = (await adminRegistration.json()).user;
  assert.equal(adminRegistration.status, 201);
  assert.equal(admin.role, 'Student');
  const adminCookie = adminRegistration.headers.get('set-cookie').split(';')[0];

  const studentRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Managed Student',
      email: `managed-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
    }),
  });
  const student = (await studentRegistration.json()).user;
  assert.equal(studentRegistration.status, 201);
  const studentCookie = studentRegistration.headers.get('set-cookie').split(';')[0];

  const deniedList = await fetch(`${baseUrl}/api/auth/users`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(deniedList.status, 403);
  const deniedAnalytics = await fetch(`${baseUrl}/api/auth/admin/analytics`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(deniedAnalytics.status, 403);
  const deniedRoleChange = await fetch(`${baseUrl}/api/auth/users/${student.id}/role`, {
    method: 'PATCH',
    headers: { Cookie: studentCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Teacher' }),
  });
  assert.equal(deniedRoleChange.status, 403);
  const deniedVerification = await fetch(`${baseUrl}/api/auth/users/${student.id}/verification`, {
    method: 'PATCH',
    headers: { Cookie: studentCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ verified: true }),
  });
  assert.equal(deniedVerification.status, 403);

  db.prepare("UPDATE users SET role = 'Admin' WHERE id = ?").run(admin.id);
  const normalAdminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password: 'StrongPass1!' }),
  });
  assert.equal(normalAdminLogin.status, 403);
  const adminLogin = await fetch(`${baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password: 'StrongPass1!' }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal((await adminLogin.json()).user.role, 'Admin');

  const userList = await fetch(`${baseUrl}/api/auth/users`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(userList.status, 200);
  assert.ok((await userList.json()).users.some((user) => user.id === student.id && user.isVerified));

  const publicProfile = await fetch(`${baseUrl}/api/auth/users/${student.id}/profile`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(publicProfile.status, 200);
  const profile = (await publicProfile.json()).user;
  assert.equal(profile.name, 'Managed Student');
  assert.equal(profile.email, undefined);

  const analytics = await fetch(`${baseUrl}/api/auth/admin/analytics`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(analytics.status, 200);
  assert.ok((await analytics.json()).totals.users >= 2);

  const roleChange = await fetch(`${baseUrl}/api/auth/users/${student.id}/role`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Teacher' }),
  });
  assert.equal(roleChange.status, 200);
  const updatedTeacher = (await roleChange.json()).user;
  assert.equal(updatedTeacher.role, 'Teacher');
  assert.equal(updatedTeacher.isVerified, false);

  const verifyTeacher = await fetch(`${baseUrl}/api/auth/users/${student.id}/verification`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ verified: true }),
  });
  assert.equal(verifyTeacher.status, 200);
  assert.equal((await verifyTeacher.json()).user.isVerified, true);

  const selfDemotion = await fetch(`${baseUrl}/api/auth/users/${admin.id}/role`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Student' }),
  });
  assert.equal(selfDemotion.status, 400);

  const attemptedAdminPromotion = await fetch(`${baseUrl}/api/auth/users/${student.id}/role`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Admin' }),
  });
  assert.equal(attemptedAdminPromotion.status, 400);
});

test('shares Discover posts across accounts and restricts comment edits to their author', async () => {
  const createAccount = async (name, role) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '-')}-${randomUUID()}@example.test`,
        password: 'StrongPass1!',
        role,
      }),
    });
    assert.equal(response.status, 201);
    return {
      user: (await response.json()).user,
      cookie: response.headers.get('set-cookie').split(';')[0],
    };
  };
  const author = await createAccount('Feed Student', 'Student');
  const viewer = await createAccount('Feed Teacher', 'Teacher');

  const createPostResponse = await fetch(`${baseUrl}/api/social/posts`, {
    method: 'POST',
    headers: { Cookie: author.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      post_type: 'question',
      content: 'A question shared across browsers',
      subject: 'Biology',
      image: 'data:image/jpeg;base64,dGVzdA==',
    }),
  });
  assert.equal(createPostResponse.status, 201);
  const { post } = await createPostResponse.json();
  assert.equal(post.authorId, author.user.id);
  assert.equal(post.content, 'A question shared across browsers');

  const viewerFeedResponse = await fetch(`${baseUrl}/api/social/feed`, {
    headers: { Cookie: viewer.cookie },
  });
  assert.equal(viewerFeedResponse.status, 200);
  const viewerFeed = await viewerFeedResponse.json();
  const sharedPost = viewerFeed.posts.find((item) => item.id === post.id);
  assert.ok(sharedPost);
  assert.equal(sharedPost.image, 'data:image/jpeg;base64,dGVzdA==');

  const commentResponse = await fetch(`${baseUrl}/api/social/posts/${post.id}/comments`, {
    method: 'POST',
    headers: { Cookie: viewer.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'My teacher comment' }),
  });
  assert.equal(commentResponse.status, 201);
  const { comment } = await commentResponse.json();

  const deniedEdit = await fetch(`${baseUrl}/api/social/comments/${comment.id}`, {
    method: 'PATCH',
    headers: { Cookie: author.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'Edited by another account' }),
  });
  assert.equal(deniedEdit.status, 403);

  const ownerEdit = await fetch(`${baseUrl}/api/social/comments/${comment.id}`, {
    method: 'PATCH',
    headers: { Cookie: viewer.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'Edited by the author' }),
  });
  assert.equal(ownerEdit.status, 200);
  assert.equal((await ownerEdit.json()).comment.content, 'Edited by the author');

  const refreshedFeed = await fetch(`${baseUrl}/api/social/feed`, {
    headers: { Cookie: author.cookie },
  });
  const refreshed = await refreshedFeed.json();
  assert.equal(refreshed.commentsByPost[post.id][0].content, 'Edited by the author');
});

test('allows only Admins to review submitted Discover reports', async () => {
  const createAccount = async (name, role) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '-')}-${randomUUID()}@example.test`,
        password: 'StrongPass1!',
        role,
      }),
    });
    assert.equal(response.status, 201);
    return {
      user: (await response.json()).user,
      cookie: response.headers.get('set-cookie').split(';')[0],
    };
  };
  const author = await createAccount('Report Author', 'Student');
  const reporter = await createAccount('Report Reporter', 'Student');
  const admin = await createAccount('Report Admin', 'Student');
  db.prepare("UPDATE users SET role = 'Admin' WHERE id = ?").run(admin.user.id);

  const postResponse = await fetch(`${baseUrl}/api/social/posts`, {
    method: 'POST',
    headers: { Cookie: author.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ post_type: 'question', content: 'Content for moderation review' }),
  });
  assert.equal(postResponse.status, 201);
  const { post } = await postResponse.json();

  const reportResponse = await fetch(`${baseUrl}/api/social/posts/${post.id}/reports`, {
    method: 'POST',
    headers: { Cookie: reporter.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'spam' }),
  });
  assert.equal(reportResponse.status, 201);

  const deniedList = await fetch(`${baseUrl}/api/social/reports`, {
    headers: { Cookie: reporter.cookie },
  });
  assert.equal(deniedList.status, 403);
  const reportListResponse = await fetch(`${baseUrl}/api/social/reports`, {
    headers: { Cookie: admin.cookie },
  });
  assert.equal(reportListResponse.status, 200);
  const { reports } = await reportListResponse.json();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].category, 'spam');
  assert.equal(reports[0].status, 'pending');
  assert.equal(reports[0].reporterEmail, reporter.user.email);
  assert.equal(reports[0].authorName, author.user.name);
  assert.equal(reports[0].postContent, 'Content for moderation review');

  const invalidStatus = await fetch(`${baseUrl}/api/social/reports/${reports[0].id}/status`, {
    method: 'PATCH',
    headers: { Cookie: admin.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'pending' }),
  });
  assert.equal(invalidStatus.status, 400);
  const deniedUpdate = await fetch(`${baseUrl}/api/social/reports/${reports[0].id}/status`, {
    method: 'PATCH',
    headers: { Cookie: reporter.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'reviewed' }),
  });
  assert.equal(deniedUpdate.status, 403);
  const updateResponse = await fetch(`${baseUrl}/api/social/reports/${reports[0].id}/status`, {
    method: 'PATCH',
    headers: { Cookie: admin.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'reviewed' }),
  });
  assert.equal(updateResponse.status, 200);
  assert.equal((await updateResponse.json()).report.status, 'reviewed');
});

test('allows Teachers to create shared events and denies Students', async () => {
  const register = async (name, role) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '-')}-${randomUUID()}@example.test`,
        password: 'StrongPass1!',
        role,
      }),
    });
    assert.equal(response.status, 201);
    return {
      user: (await response.json()).user,
      cookie: response.headers.get('set-cookie').split(';')[0],
    };
  };
  const teacher = await register('Event Teacher', 'Teacher');
  const student = await register('Event Student', 'Student');
  db.prepare('UPDATE users SET is_verified = 1 WHERE id = ?').run(teacher.user.id);
  const eventData = {
    title: 'Biology Revision Session',
    description: 'Cell biology revision for Form 3.',
    startsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    location: 'Science room',
  };

  const denied = await fetch(`${baseUrl}/api/events`, {
    method: 'POST',
    headers: { Cookie: student.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(eventData),
  });
  assert.equal(denied.status, 403);

  const created = await fetch(`${baseUrl}/api/events`, {
    method: 'POST',
    headers: { Cookie: teacher.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(eventData),
  });
  assert.equal(created.status, 201);
  const { event } = await created.json();
  assert.equal(event.creatorId, teacher.user.id);
  assert.equal(event.title, eventData.title);

  const visibleToStudent = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: student.cookie },
  });
  assert.equal(visibleToStudent.status, 200);
  assert.equal((await visibleToStudent.json()).events[0].id, event.id);
});

test('Students can opt into one event reminder and only the creator can delete the event', async () => {
  const register = async (name, role) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '-')}-${randomUUID()}@example.test`,
        password: 'StrongPass1!',
        role,
      }),
    });
    assert.equal(response.status, 201);
    return {
      user: (await response.json()).user,
      cookie: response.headers.get('set-cookie').split(';')[0],
    };
  };
  const teacher = await register('Reminder Teacher', 'Teacher');
  const student = await register('Reminder Student', 'Student');
  const otherTeacher = await register('Other Teacher', 'Teacher');
  db.prepare('UPDATE users SET is_verified = 1 WHERE id IN (?, ?)').run(teacher.user.id, otherTeacher.user.id);
  const created = await fetch(`${baseUrl}/api/events`, {
    method: 'POST',
    headers: { Cookie: teacher.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Reminder Event',
      startsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    }),
  });
  assert.equal(created.status, 201);
  const { event } = await created.json();

  const enabled = await fetch(`${baseUrl}/api/events/${event.id}/reminder`, {
    method: 'PUT',
    headers: { Cookie: student.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ active: true }),
  });
  assert.equal(enabled.status, 200);
  assert.deepEqual(await enabled.json(), { active: true });

  const listWithReminder = await fetch(`${baseUrl}/api/events`, {
    headers: { Cookie: student.cookie },
  });
  const listedEvent = (await listWithReminder.json()).events.find(({ id }) => id === event.id);
  assert.equal(listedEvent.notificationOn, true);

  const teacherCannotSetStudentReminder = await fetch(`${baseUrl}/api/events/${event.id}/reminder`, {
    method: 'PUT',
    headers: { Cookie: otherTeacher.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ active: true }),
  });
  assert.equal(teacherCannotSetStudentReminder.status, 403);

  db.prepare('UPDATE events SET starts_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), event.id);
  const due = await fetch(`${baseUrl}/api/events/reminders/due`, {
    headers: { Cookie: student.cookie },
  });
  assert.deepEqual((await due.json()).reminders.map(({ id }) => id), [event.id]);
  const delivered = await fetch(`${baseUrl}/api/events/reminders/${event.id}/delivered`, {
    method: 'POST',
    headers: { Cookie: student.cookie },
  });
  assert.deepEqual(await delivered.json(), { delivered: true });
  const claimed = await fetch(`${baseUrl}/api/events/reminders/due`, {
    headers: { Cookie: student.cookie },
  });
  assert.deepEqual((await claimed.json()).reminders, []);

  const deniedDelete = await fetch(`${baseUrl}/api/events/${event.id}`, {
    method: 'DELETE',
    headers: { Cookie: otherTeacher.cookie },
  });
  assert.equal(deniedDelete.status, 403);
  const deleted = await fetch(`${baseUrl}/api/events/${event.id}`, {
    method: 'DELETE',
    headers: { Cookie: teacher.cookie },
  });
  assert.equal(deleted.status, 204);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM event_reminders WHERE event_id = ?').get(event.id).count, 0);
});

test('suggested Teacher accounts exclude the signed-in user and already-followed accounts', async () => {
  const register = async (name, role) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '-')}-${randomUUID()}@example.test`,
        password: 'StrongPass1!',
        role,
      }),
    });
    assert.equal(response.status, 201);
    return {
      user: (await response.json()).user,
      cookie: response.headers.get('set-cookie').split(';')[0],
    };
  };
  const student = await register('Suggestion Student', 'Student');
  const followedTeacher = await register('Followed Teacher', 'Teacher');
  const suggestedTeacher = await register('Suggested Teacher', 'Teacher');
  const followResponse = await fetch(`${baseUrl}/api/social/follows`, {
    method: 'PUT',
    headers: { Cookie: student.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      active: true,
      follow: {
        target_type: 'person',
        target_key: followedTeacher.user.id,
        target_name: followedTeacher.user.name,
        target_role: 'Teacher',
      },
    }),
  });
  assert.equal(followResponse.status, 200);

  const suggestionsResponse = await fetch(`${baseUrl}/api/social/suggested-teachers`, {
    headers: { Cookie: student.cookie },
  });
  assert.equal(suggestionsResponse.status, 200);
  const suggestions = (await suggestionsResponse.json()).users;
  const suggestedIds = suggestions.map(({ id }) => id);
  assert.ok(suggestedIds.includes(suggestedTeacher.user.id));
  assert.ok(!suggestedIds.includes(student.user.id));
  assert.ok(!suggestedIds.includes(followedTeacher.user.id));

  const teacherSuggestions = await fetch(`${baseUrl}/api/social/suggested-teachers`, {
    headers: { Cookie: suggestedTeacher.cookie },
  });
  assert.equal(teacherSuggestions.status, 403);
});

test('resource publishers can delete their own uploads but not another account\'s', async () => {
  const register = async (name, role) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, '-')}-${randomUUID()}@example.test`,
        password: 'StrongPass1!',
        role,
      }),
    });
    assert.equal(response.status, 201);
    return {
      user: (await response.json()).user,
      cookie: response.headers.get('set-cookie').split(';')[0],
    };
  };
  const teacher = await register('Resource Teacher', 'Teacher');
  const otherTeacher = await register('Other Resource Teacher', 'Teacher');
  db.prepare('UPDATE users SET is_verified = 1 WHERE id IN (?, ?)').run(teacher.user.id, otherTeacher.user.id);
  const form = new FormData();
  form.append('type', 'book');
  form.append('form', 'Form 3');
  form.append('title', 'Owned Biology Notes');
  form.append('file', new Blob(['%PDF-1.4 owned test file'], { type: 'application/pdf' }), 'owned-notes.pdf');
  const upload = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Cookie: teacher.cookie },
    body: form,
  });
  assert.equal(upload.status, 201);
  const { resource } = await upload.json();
  const storedResource = db.prepare('SELECT storage_name FROM resources WHERE id = ?').get(resource.id);
  const storedFilePath = path.join(process.env.UPLOAD_DIRECTORY, storedResource.storage_name);
  assert.equal(fs.existsSync(storedFilePath), true);

  const deniedDelete = await fetch(`${baseUrl}/api/resources/${resource.id}`, {
    method: 'DELETE',
    headers: { Cookie: otherTeacher.cookie },
  });
  assert.equal(deniedDelete.status, 403);
  const deleteResponse = await fetch(`${baseUrl}/api/resources/${resource.id}`, {
    method: 'DELETE',
    headers: { Cookie: teacher.cookie },
  });
  assert.equal(deleteResponse.status, 204);
  assert.equal(fs.existsSync(storedFilePath), false);
  assert.equal(db.prepare('SELECT id FROM resources WHERE id = ?').get(resource.id), undefined);
});

test('creates the selected public role and rejects public Admin signup', async () => {
  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'New Teacher',
      email: `teacher-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
      role: 'Teacher',
    }),
  });
  assert.equal(registration.status, 201);
  const registeredTeacher = (await registration.json()).user;
  assert.equal(registeredTeacher.role, 'Teacher');
  assert.equal(registeredTeacher.isVerified, false);
  const teacherCookie = registration.headers.get('set-cookie').split(';')[0];

  const uploadForm = new FormData();
  uploadForm.append('type', 'book');
  uploadForm.append('title', 'Pending Teacher Resource');
  uploadForm.append('file', new Blob(['%PDF-1.4 pending'], { type: 'application/pdf' }), 'pending.pdf');
  const unverifiedUpload = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Cookie: teacherCookie },
    body: uploadForm,
  });
  assert.equal(unverifiedUpload.status, 403);
  assert.match((await unverifiedUpload.json()).error, /must be verified/i);

  const attemptedAdminRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Public Admin',
      email: `public-admin-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
      role: 'Admin',
    }),
  });
  assert.equal(attemptedAdminRegistration.status, 400);
});

test('resets a password with a single-use token and invalidates existing sessions', async () => {
  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Password Reset Learner',
      email: `password-reset-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
    }),
  });
  const { user } = await registration.json();
  const oldCookie = registration.headers.get('set-cookie').split(';')[0];
  const resetToken = randomUUID();
  const tokenHash = createHash('sha256').update(resetToken).digest('hex');
  db.prepare(`
    INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, user.id, Date.now() + 60_000, new Date().toISOString());

  const resetResponse = await fetch(`${baseUrl}/api/auth/password/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: oldCookie },
    body: JSON.stringify({ token: resetToken, password: 'AnotherStrong1!' }),
  });
  assert.equal(resetResponse.status, 200);
  assert.match((await resetResponse.json()).message, /password updated/i);
  assert.equal((await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: oldCookie } })).status, 401);

  const replayResponse = await fetch(`${baseUrl}/api/auth/password/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: resetToken, password: 'ThirdStrong1!' }),
  });
  assert.equal(replayResponse.status, 400);

  const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'StrongPass1!' }),
  });
  assert.equal(oldLogin.status, 401);
  const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'AnotherStrong1!' }),
  });
  assert.equal(newLogin.status, 200);
});

test('reports password reset email delivery as unconfigured', async () => {
  const response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `unknown-${randomUUID()}@example.test` }),
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /email is not configured/i);
});

test('rejects unauthenticated resource reads and unsupported upload types', async () => {
  const resourceResponse = await fetch(`${baseUrl}/api/resources`);
  assert.equal(resourceResponse.status, 401);
  assert.match((await resourceResponse.json()).error, /sign in/i);

  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Second Learner',
      email: `second-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
    }),
  });
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  const form = new FormData();
  form.append('type', 'book');
  form.append('title', 'Unsupported file');
  form.append('file', new Blob(['not an image'], { type: 'image/png' }), 'picture.png');
  const { user } = await registration.clone().json();
  db.prepare("UPDATE users SET role = 'Teacher' WHERE id = ?").run(user.id);
  const uploadResponse = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
  assert.equal(uploadResponse.status, 415);
  assert.match((await uploadResponse.json()).error, /supported/i);
});

test('requires a local session before proxying assistant requests', async () => {
  const response = await fetch(`${baseUrl}/api/assistant/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'Explain cells' }),
  });

  assert.equal(response.status, 401);
});

test('proxies authenticated assistant requests using a server-side proxy key', async () => {
  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Assistant Learner',
      email: `assistant-${randomUUID()}@example.test`,
      password: 'StrongPass1!',
    }),
  });
  assert.equal(registration.status, 201);
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  const { user } = await registration.json();
  const realFetch = globalThis.fetch;
  let proxiedRequest;
  globalThis.fetch = async (input, init) => {
    if (input === 'http://assistant.test/assistant/chat') {
      proxiedRequest = {
        headers: new Headers(init.headers),
        body: JSON.parse(init.body),
      };
      return new Response(JSON.stringify({
        answer: 'Cells are the basic units of life.',
        sources: [],
        needsTeacherHelp: true,
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return realFetch(input, init);
  };

  try {
    const response = await realFetch(`${baseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ question: 'What is a cell?' }),
    });

    assert.equal(response.status, 200);
    assert.equal((await response.json()).answer, 'Cells are the basic units of life.');
    assert.equal(proxiedRequest.headers.get('X-LearnHub-Assistant-Key'), 'test-assistant-proxy-key');
    assert.equal(proxiedRequest.body.user_id, user.id);
    assert.equal(proxiedRequest.body.question, 'What is a cell?');
  } finally {
    globalThis.fetch = realFetch;
  }
});
