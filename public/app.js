const $ = (s) => document.querySelector(s);
const widget =
  new URLSearchParams(location.search).has("widget") || top !== self;
const stages = ["Planned", "Building", "Shipped"];
let token = "",
  page = 0;
function element(type, text) {
  const el = document.createElement(type);
  if (text !== undefined) el.textContent = text;
  return el;
}
function notice(text) {
  $("#notice").textContent = text;
  if (text) scrollTo(0, 0);
}
function run(fn) {
  return async (e) => {
    e?.preventDefault();
    try {
      await fn(e);
    } catch (err) {
      notice(err.message || "Could not complete the request.");
    }
  };
}
function show(id) {
  for (const section of document.querySelectorAll("main>section"))
    section.hidden = section.id !== id;
  if (id !== "moderation") signout();
  notice("");
}
async function api(path, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  if (token && path.startsWith("/inbox"))
    headers.Authorization = "Bearer " + token;
  const res = await fetch("/api" + path, {
    method,
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
async function board() {
  show("roadmap");
  const columns = $(".columns");
  columns.replaceChildren();
  const rows = await api("/board");
  for (const stage of stages) {
    const items = rows.filter((r) => r.stage === stage);
    const lane = element("div");
    lane.className = "lane";
    const title = element("h2", stage);
    title.append(element("em", items.length));
    lane.append(title);
    if (!items.length) lane.append(element("p", "No posts yet."));
    for (const item of items) {
      const card = element("article");
      const tag = element("span", item.kind);
      tag.className = item.kind;
      const button = element("button", "↑   " + item.votes);
      const key = "voted:" + item.id;
      button.setAttribute("aria-label", "Vote for " + item.summary);
      button.setAttribute("aria-pressed", localStorage.getItem(key) === "1");
      button.onclick = run(async () => {
        const voter = localStorage.getItem("voter") || crypto.randomUUID();
        localStorage.setItem("voter", voter);
        const { added } = await api("/votes/" + item.id, "POST", { voter });
        if (added) button.textContent = "↑   " + ++item.votes;
        button.setAttribute("aria-pressed", "true");
        localStorage.setItem(key, "1");
        notice(added ? "Vote recorded." : "This browser has already voted.");
      });
      card.append(tag, element("h3", item.summary), button);
      lane.append(card);
    }
    columns.append(lane);
  }
}
function signout() {
  token = "";
  page = 0;
  $("#filter-stage").value = "";
  $("#token").value = "";
  $("#login").hidden = false;
  $("#reports").hidden = true;
  $("#items").replaceChildren();
}
async function inbox() {
  const requestToken = token;
  const params = new URLSearchParams({ page: String(page) });
  const filter = $("#filter-stage").value;
  if (filter) params.set("stage", filter);
  const requestedPage = page;
  const rows = await api("/inbox?" + params);
  if (
    !token ||
    token !== requestToken ||
    requestedPage !== page ||
    filter !== $("#filter-stage").value
  )
    return;
  if (!rows.length && page > 0) {
    page--;
    return inbox();
  }
  $("#login").hidden = true;
  $("#reports").hidden = false;
  $("#prev").disabled = page === 0;
  $("#next").disabled = rows.length < 10;
  $("#items").replaceChildren();
  if (!rows.length) $("#items").textContent = "No reports on this page.";
  for (const r of rows) {
    const card = element("article");
    card.append(
      element("small", r.kind + " / " + r.stage),
      element("h3", r.title),
      element("p", r.details),
    );
    if (r.image) {
      const img = element("img");
      img.alt = "Private attachment";
      img.src = r.image;
      card.append(img);
    }
    const form = element("form");
    const label = element(
      "label",
      "Public summary · remove identifying details",
    );
    const summary = element("input");
    summary.maxLength = 140;
    summary.value = r.summary || "";
    label.append(summary);
    const stage = element("select");
    stage.setAttribute("aria-label", "Roadmap stage");
    for (const value of ["Private", ...stages])
      stage.add(new Option(value, value, false, r.stage === value));
    const save = element("button", "Save visibility");
    save.className = "primary";
    form.append(label, stage, save);
    form.onsubmit = run(async () => {
      if (
        stage.value !== "Private" &&
        !confirm("Publish the type, stage and this summary?\n" + summary.value)
      )
        return;
      await api("/inbox/" + r.id, "PATCH", {
        summary: summary.value,
        stage: stage.value,
      });
      await inbox();
      notice("Visibility saved.");
    });
    const actions = element("div");
    actions.className = "row";
    const del = element("button", "Delete report");
    del.onclick = run(async () => {
      if (!confirm("Delete this report and its votes permanently?")) return;
      await api("/inbox/" + r.id, "DELETE");
      await inbox();
    });
    actions.append(del);
    if (r.summary) {
      const draft = element("button", "Draft GitHub issue ↗");
      draft.onclick = () => {
        const repo = prompt("Public GitHub repository (owner/name)");
        if (
          !repo ||
          !/^[\w-]+\/[\w.-]+$/.test(repo) ||
          repo.endsWith("/.") ||
          repo.endsWith("/..")
        )
          return;
        window.open(
          "https://github.com/" +
            repo +
            "/issues/new?title=" +
            encodeURIComponent(r.summary),
          "_blank",
          "noopener,noreferrer",
        );
      };
      actions.append(draft);
    }
    card.append(form, actions);
    $("#items").append(card);
  }
}
$("#login").onsubmit = run(async () => {
  token = $("#token").value;
  $("#token").value = "";
  notice("");
  await inbox();
});
$("#logout").onclick = signout;
$("#filter-stage").onchange = run(() => {
  page = 0;
  return inbox();
});
$("#prev").onclick = run(() => {
  page--;
  return inbox();
});
$("#next").onclick = run(() => {
  page++;
  return inbox();
});
$("#home").onclick = run(board);
$("#admin").onclick = () => show("moderation");
$("#suggest").onclick = () => show("submit");
const canvas = $("canvas"),
  ctx = canvas.getContext("2d");
let start = null;
function remove() {
  $("#upload").value = "";
  $("#redact").hidden = true;
  canvas.width = 0;
  start = null;
}
$("#remove").onclick = remove;
$("#upload").onchange = run(async () => {
  const file = $("#upload").files[0];
  $("#redact").hidden = true;
  canvas.width = 0;
  start = null;
  if (!file) return;
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5000000
  ) {
    remove();
    throw Error("Choose a PNG, WebP or JPEG under 5 MB.");
  }
  const bitmap = await createImageBitmap(file);
  if (file !== $("#upload").files[0]) {
    bitmap.close();
    return;
  }
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(scale * bitmap.width));
  canvas.height = Math.max(1, Math.round(scale * bitmap.height));
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  $("#redact").hidden = false;
});
function point(e) {
  const r = canvas.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * canvas.width) / r.width,
    ((e.clientY - r.top) * canvas.height) / r.height,
  ];
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  start = point(e);
};
canvas.onpointercancel = () => {
  start = null;
};
canvas.onpointerup = (e) => {
  if (!start) return;
  const [x, y] = point(e);
  ctx.fillStyle = "#111";
  ctx.fillRect(start[0], start[1], x - start[0], y - start[1]);
  start = null;
};
const close = () => parent.postMessage("feedback:close", "*");
$("#cancel").onclick = run(() => {
  remove();
  $("#intake").reset();
  return widget ? close() : board();
});
$("#intake").onsubmit = run(async (e) => {
  const data = Object.fromEntries(new FormData(e.target));
  if ($("#upload").files.length && $("#redact").hidden)
    throw Error("Wait for the preview or remove the file.");
  if (!$("#redact").hidden) {
    data.image = canvas.toDataURL("image/jpeg", 0.72);
    if (data.image.length > 210000)
      throw Error("Screenshot too large. Crop it or remove it.");
  }
  const button = $("#intake .primary");
  button.disabled = true;
  try {
    await api("/reports", "POST", data);
    e.target.reset();
    remove();
    if (widget) {
      notice("Thank you. Your report is private.");
      $("#intake").hidden = true;
      setTimeout(close, 1600);
    } else {
      await board();
      notice("Thank you. Your report is in the private inbox.");
    }
  } finally {
    button.disabled = false;
  }
});
if (widget) {
  document.body.className = "embed";
  show("submit");
} else run(board)();
