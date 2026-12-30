import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";

const testDirectory = fs.mkdtempSync(
  path.join(os.tmpdir(), "learnhub-upload-test-"),
);
process.env.NODE_ENV = "test";
process.env.UPLOAD_DIRECTORY = path.join(testDirectory, "uploads");
process.env.CLIENT_ORIGIN = "http://localhost:3000";
process.env.GEMINI_API_KEY = "test-gemini-api-key";
process.env.ASSISTANT_PROXY_KEY = "test-assistant-proxy-key";
process.env.ASSISTANT_SERVICE_URL = "http://assistant.test/assistant/chat";

const [{ app }, { db }] = await Promise.all([
  import("../src/app.js"),
  import("../src/db/database.js"),
]);

let server;
let baseUrl;
let teacherCookie;
let teacherId;
let uploadDirectory;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  uploadDirectory = path.join(testDirectory, "uploads");

  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Upload Teacher",
      email: `teacher-${randomUUID()}@example.test`,
      password: "StrongPass1!",
      role: "Teacher",
    }),
  });
  teacherCookie = registration.headers.get("set-cookie").split(";")[0];
  const { user } = await registration.json();
  teacherId = user.id;
  db.prepare('UPDATE users SET is_verified = 1 WHERE id = ?').run(user.id);
});

after(async () => {
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  db.close();
  fs.rmSync(testDirectory, { recursive: true, force: true });
});

function uploadForm({
  type = "book",
  classForm = "Form 1",
  title = "Valid Upload",
  file = true,
  fileName = "notes.pdf",
  fileType = "application/pdf",
  fileBody = "%PDF-1.4 test",
  publisher,
} = {}) {
  const form = new FormData();
  form.append("type", type);
  form.append("form", classForm);
  form.append("title", title);
  form.append("subject", "Biology");
  form.append("description", "A sample upload.");
  if (publisher !== undefined) form.append("publisher", publisher);
  if (file)
    form.append("file", new Blob([fileBody], { type: fileType }), fileName);
  return form;
}

test("rejects uploads with an unsupported file extension", async () => {
  const response = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({
      fileName: "notes.exe",
      fileType: "application/octet-stream",
    }),
  });
  assert.equal(response.status, 415);
  assert.match((await response.json()).error, /supported/i);
});

test("rejects uploads without a file", async () => {
  const response = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ file: false }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /choose the resource file/i);
});

test("rejects uploads with an invalid resource type or title", async () => {
  const badType = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ type: "song" }),
  });
  assert.equal(badType.status, 400);
  assert.match((await badType.json()).error, /valid title and resource type/i);

  const blankTitle = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ title: "   " }),
  });
  assert.equal(blankTitle.status, 400);

  const oversizedTitle = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ title: "x".repeat(201) }),
  });
  assert.equal(oversizedTitle.status, 400);
});

test("requires a supported class Form for book uploads and removes invalid uploads", async () => {
  for (const classForm of ["", "Form 5"]) {
    const before = fs.readdirSync(uploadDirectory).length;
    const response = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Cookie: teacherCookie },
      body: uploadForm({ classForm }),
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /class or form/i);
    assert.equal(fs.readdirSync(uploadDirectory).length, before);
  }
});

test("rejects oversized uploads and removes the temporary file", async () => {
  const oversizedBody = Buffer.alloc(101 * 1024 * 1024, 0).toString("binary");
  const response = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ fileBody: oversizedBody }),
  });
  assert.equal(response.status, 413);
  const stored = fs.readdirSync(uploadDirectory);
  assert.equal(
    stored.length,
    0,
    `expected no uploaded files on disk, found: ${stored.join(", ")}`,
  );
});

test("deletes the stored file when validation fails after the upload", async () => {
  const before = fs.readdirSync(uploadDirectory).length;
  const response = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ type: "podcast" }),
  });
  assert.equal(response.status, 400);
  assert.equal(fs.readdirSync(uploadDirectory).length, before);
});

test("deletes the stored file when the database insert fails", async () => {
  const before = fs.readdirSync(uploadDirectory).length;
  const originalPrepare = db.prepare.bind(db);
  const originalConsoleError = console.error;
  db.prepare = (sql) => {
    const statement = originalPrepare(sql);
    if (sql.includes("INSERT INTO resources")) {
      statement.run = () => {
        throw new Error("simulated database failure");
      };
    }
    return statement;
  };
  console.error = () => {};

  try {
    const response = await fetch(`${baseUrl}/api/resources`, {
      method: "POST",
      headers: { Cookie: teacherCookie },
      body: uploadForm({}),
    });
    assert.equal(response.status, 500);
    assert.equal(
      fs.readdirSync(uploadDirectory).length,
      before,
      "uploaded file should be removed after insert failure",
    );
  } finally {
    db.prepare = originalPrepare;
    console.error = originalConsoleError;
  }
});

test("a valid upload persists a row and stores the file", async () => {
  const response = await fetch(`${baseUrl}/api/resources`, {
    method: "POST",
    headers: { Cookie: teacherCookie },
    body: uploadForm({ classForm: "Form 3", publisher: "User supplied publisher" }),
  });
  assert.equal(response.status, 201);
  const { resource } = await response.json();
  assert.equal(resource.title, "Valid Upload");
  assert.equal(resource.form, "Form 3");
  assert.equal(resource.contributorName, "Upload Teacher");
  assert.equal(resource.board, "Upload Teacher");
  const rows = db
    .prepare("SELECT storage_name, form FROM resources WHERE id = ?")
    .get(resource.id);
  assert.ok(rows, "resource row should exist");
  assert.equal(rows.form, "Form 3");
  assert.ok(
    fs.existsSync(path.join(uploadDirectory, rows.storage_name)),
    "stored file should exist on disk",
  );

  const publisherEdit = await fetch(`${baseUrl}/api/resources/${resource.id}`, {
    method: "PATCH",
    headers: {
      Cookie: teacherCookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ board: "Edited publisher" }),
  });
  assert.equal(publisherEdit.status, 400);
  assert.equal(
    db.prepare("SELECT board FROM resources WHERE id = ?").get(resource.id).board,
    "Upload Teacher",
  );

  db.prepare("UPDATE resources SET review_status = 'verified' WHERE id = ?").run(resource.id);
  const publisherResponse = await fetch(
    `${baseUrl}/api/resources/publishers/${teacherId}`,
    { headers: { Cookie: teacherCookie } },
  );
  assert.equal(publisherResponse.status, 200);
  const publisher = await publisherResponse.json();
  assert.equal(publisher.profile.name, "Upload Teacher");
  assert.equal(publisher.resourceCount, 1);
  assert.equal(publisher.resources[0].id, resource.id);
  assert.equal(publisher.resources[0].contributorRole, "Teacher");
});
