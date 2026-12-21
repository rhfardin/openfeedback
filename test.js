import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./src/index.js";
const sample = {
  title: "Private name",
  details: "secret detail",
  kind: "Bug",
  image: "data:image/jpeg;base64,/9j/AA==",
};
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync("migrations/0001_inbox.sql", "utf8"));
  const token = crypto.randomUUID();
  const env = {
    ADMIN_TOKEN: token,
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql);
        return {
          bind(...args) {
            return {
              all: () => ({ results: statement.all(...args) }),
              run: () => ({ meta: statement.run(...args) }),
            };
          },
        };
      },
    },
  };
  return async function call(
    path,
    method = "GET",
    data,
    expected = 200,
    auth = true,
  ) {
    const headers = { "Content-Type": "application/json" };
    if (auth) headers.Authorization = "Bearer " + token;
    const req = new Request("https://test.example/api/" + path, {
      method,
      headers,
      body: JSON.stringify(data),
    });
    const res = await worker.fetch(req, env);
    const json = await res.json();
    assert.equal(res.status, expected, JSON.stringify(json));
    return json;
  };
}
async function submit(call) {
  await call("reports", "POST", sample, 201, false);
  const [report] = await call("inbox");
  return report.id;
}
const publish = { stage: "Planned", summary: "Improve search" };
test("anonymous intake is invisible until independently summarized", async (t) => {
  const call = setup(t);
  const id = await submit(call);
  assert.deepEqual(await call("board"), []);
  await call("inbox/" + id, "PATCH", publish);
  assert.deepEqual(await call("board"), [
    { ...publish, id, kind: "Bug", votes: 0 },
  ]);
  assert.equal((await call("inbox"))[0].image, sample.image);
  await call("inbox/" + id, "PATCH", { stage: "Private" });
  assert.deepEqual(await call("board"), []);
});
test("rejects unauthorized access, edits and deletion", async (t) => {
  const call = setup(t);
  const id = await submit(call);
  await call("inbox", "GET", undefined, 401, false);
  await call("inbox/" + id, "PATCH", publish, 401, false);
  await call("inbox/" + id, "DELETE", undefined, 401, false);
  assert.equal((await call("inbox")).length, 1);
});
test("missing admin token fails closed", async () => {
  const res = await worker.fetch(
    new Request("https://test.example/api/inbox"),
    {},
  );
  assert.equal(res.status, 401);
});
test("votes only count once per voter and published item", async (t) => {
  const call = setup(t),
    id = await submit(call);
  const vote = { voter: crypto.randomUUID() };
  const add = () => call("votes/" + id, "POST", vote);
  assert.equal((await add()).added, false);
  await call("inbox/" + id, "PATCH", publish);
  assert.equal((await add()).added, true);
  assert.equal((await add()).added, false);
  assert.equal((await call("board"))[0].votes, 1);
  await call("inbox/" + id, "DELETE");
  assert.deepEqual(await call("inbox"), []);
  assert.deepEqual(await call("board"), []);
});
test("rejects raw HTML attachments, oversized requests and blank summaries", async (t) => {
  const call = setup(t);
  for (const patch of [
    { image: "data:text/html,test" },
    { kind: "Other" },
    { details: " " },
    { title: "a".repeat(250000) },
  ])
    await call("reports", "POST", { ...sample, ...patch }, 400);
  const id = await submit(call);
  await call("inbox/" + id, "PATCH", { stage: "Planned" }, 400);
  await call("inbox/" + id, "PATCH", { stage: "Other", summary: "test" }, 400);
});
test("rejects cross-origin requests", async () => {
  const res = await worker.fetch(
    new Request("https://test.example/api/reports", {
      method: "POST",
      headers: { Origin: "https://elsewhere.example" },
    }),
    {},
  );
  assert.equal(res.status, 403);
});

test("moderators filter by stage before paging without changing the public board", async (t) => {
  const call = setup(t);
  const id = await submit(call);
  await call("inbox/" + id, "PATCH", publish);
  for (let i = 0; i < 11; i++)
    await call("reports", "POST", sample, 201, false);
  assert.deepEqual(
    (await call("inbox?stage=Planned")).map((r) => r.id),
    [id],
  );
  assert.equal((await call("inbox?stage=Private&page=0")).length, 10);
  assert.equal((await call("inbox?stage=Private&page=1")).length, 1);
  assert.equal((await call("board")).length, 1);
  await call("inbox?stage=Other", "GET", undefined, 400);
  await call("inbox?stage=Private", "GET", undefined, 401, false);
});
