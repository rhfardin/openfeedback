// Embed this script once on any site. No host page content is collected.
(() => {
  const origin = new URL(document.currentScript.src).origin;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Give feedback";
  button.style.cssText =
    "position:fixed;right:18px;bottom:18px;z-index:2147483646;background:#155442;color:white;border:0;border-radius:24px;padding:14px 20px;font:600 15px system-ui;cursor:pointer";
  let frame;
  button.onclick = () => {
    frame = document.createElement("iframe");
    frame.title = "Give feedback";
    frame.src = origin + "/?widget";
    frame.style.cssText =
      "position:fixed;right:12px;bottom:12px;z-index:2147483647;width:min(420px, 94vw);height:min(700px, 93vh);border:0;border-radius:16px;box-shadow:0 14px 56px #10251e35;background:white";
    document.body.append(frame);
    button.hidden = true;
  };
  window.addEventListener("message", (e) => {
    if (
      frame &&
      e.source === frame.contentWindow &&
      e.origin === origin &&
      e.data === "feedback:close"
    ) {
      frame.remove();
      frame = null;
      button.hidden = false;
      button.focus();
    }
  });
  document.body.append(button);
})();
