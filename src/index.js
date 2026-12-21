const stages = ["Private", "Planned", "Building", "Shipped"];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
function reply(body, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
const invalid = () => reply({ error: "Check the fields and try again." }, 400);
const line = (v, n) => (typeof v === "string" && v.length <= n ? v.trim() : "");
async function body(req) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    !req.body
  )
    return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0,
    text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 240000) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
async function route(req, env) {
  const { pathname, origin, searchParams } = new URL(req.url);
  const method = req.method;
  if (req.headers.has("Origin") && req.headers.get("Origin") !== origin)
    return reply({ error: "Wrong origin" }, 403);
  const admin = pathname === "/api/inbox" || pathname.startsWith("/api/inbox/");
  if (
    admin &&
    (!env.ADMIN_TOKEN ||
      env.ADMIN_TOKEN.length < 24 ||
      req.headers.get("authorization") !== "Bearer " + env.ADMIN_TOKEN)
  )
    return reply({ error: "Check your moderator token." }, 401);
  const query = (sql, ...params) => env.DB.prepare(sql).bind(...params);
  if (method === "GET" && pathname === "/api/board") {
    const { results } =
      await query(`SELECT id,kind,stage,summary,(SELECT count(*) FROM votes WHERE report=r.id) AS votes
 FROM reports r WHERE stage!='Private' AND summary IS NOT NULL ORDER BY votes DESC, created DESC LIMIT 100`).all();
    return reply(results);
  }
  if (admin && method === "GET" && pathname === "/api/inbox") {
    const stage = searchParams.get("stage");
    if (stage !== null && !stages.includes(stage)) return invalid();
    const page = Number(searchParams.get("page") || 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000)
      return invalid();
    return reply(
      (
        await query(
          "SELECT * FROM reports WHERE (? IS NULL OR stage=?) ORDER BY created DESC,id LIMIT 10 OFFSET ?",
          stage,
          stage,
          page * 10,
        ).all()
      ).results,
    );
  }
  const id = pathname.split("/")[3];
  if (
    admin &&
    method === "DELETE" &&
    uuid.test(id) &&
    pathname === "/api/inbox/" + id
  ) {
    await query("DELETE FROM reports WHERE id=?", id).run();
    return reply({ deleted: true });
  }
  if (["POST", "PATCH"].includes(method)) {
    const data = await body(req).catch(() => null);
    if (!data) return invalid();
    if (method === "POST" && pathname === "/api/reports") {
      const title = line(data.title, 100),
        details = line(data.details, 3000);
      if (!title || !details || !["Bug", "Idea"].includes(data.kind))
        return invalid();
      const image = data.image ?? null;
      if (
        image !== null &&
        (typeof image !== "string" ||
          image.length > 210000 ||
          !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image))
      )
        return invalid();
      await query(
        "INSERT INTO reports(id,kind,title,details,image,created) VALUES (?,?,?,?,?,?)",
        crypto.randomUUID(),
        data.kind,
        title,
        details,
        image,
        Date.now(),
      ).run();
      return reply({ received: true }, 201);
    }
    if (method === "POST" && uuid.test(id) && pathname === "/api/votes/" + id) {
      if (typeof data.voter !== "string" || !uuid.test(data.voter))
        return invalid();
      const result = await query(
        `INSERT OR IGNORE INTO votes(report,voter) SELECT id,? FROM reports WHERE id=? AND stage!='Private'`,
        data.voter,
        id,
      ).run();
      return reply({ added: result.meta.changes === 1 });
    }
    if (
      admin &&
      method === "PATCH" &&
      uuid.test(id) &&
      pathname === "/api/inbox/" + id
    ) {
      const summary = data.stage === "Private" ? null : line(data.summary, 140);
      if (
        !stages.includes(data.stage) ||
        (!summary && data.stage !== "Private")
      )
        return invalid();
      const updated = await query(
        "UPDATE reports SET stage=?, summary=? WHERE id=?",
        data.stage,
        summary,
        id,
      ).run();
      return updated.meta.changes
        ? reply({ saved: true })
        : reply({ error: "Report no longer exists" }, 404);
    }
  }
  return reply({ error: "No such endpoint" }, 404);
}
export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch {
      return reply({ error: "Storage unavailable. Check D1 migrations." }, 503);
    }
  },
};
