const $ = (id) => document.getElementById(id);
recordingControls.onState((s) => {
  const busy = s.active || s.countdown || s.finishing;
  document.body.classList.toggle("compact", !!busy);
  $("state").textContent = s.countdown
    ? String(s.countdown)
    : (s.paused ? "Ⅱ " : "") + (s.time || "00:00");
  $("state").title = s.finishing
    ? "Preparazione / salvataggio…"
    : s.countdown
      ? "Conto alla rovescia"
      : "Tempo registrato";
  $("pause").textContent = s.paused ? "▶" : "⏸";
  $("pause").title = s.paused ? "Riprendi" : "Pausa";
  $("pause").setAttribute("aria-label", $("pause").title);
  $("pause").disabled = !s.active || s.finishing;
  $("stop").disabled = !s.active && !s.countdown;
  const canDiscard = (s.active || s.countdown) && !s.finishing;
  $("discard").disabled = $("restart").disabled = !canDiscard;
  $("video-warning").hidden = !s.active || !!s.paused || !s.videoStalled;
  const preview = $("capture-preview");
  if (!s.active) preview.removeAttribute("src");
  else if (s.videoPreview) preview.src = s.videoPreview;
  preview.hidden = !preview.hasAttribute("src");
  $("start").disabled = !!busy;
  $("settings").disabled = !!busy;
  $("mp3").disabled = !!busy || !!s.overdub;
  $("mp3").setAttribute("aria-pressed", String(!!s.mp3));
  $("audio-status").hidden = !s.mp3;
  $("start").textContent = s.mp3 ? "Inizia registrazione MP3" : "Inizia registrazione";
  $("level").style.transform = `scaleX(${s.paused ? 0 : s.level || 0})`;
  $("peak").style.left =
    Math.max(0, Math.min(100, (((s.peakHoldDb ?? -60) + 60) / 60) * 100)) + "%";
  $("level").parentElement.setAttribute(
    "aria-valuenow",
    Math.round((s.level || 0) * 100),
  );
});
for (const [id, action] of [
  ["start", "start"],
  ["pause", "pause"],
  ["stop", "stop"],
  ["settings", "settings"],
  ["mp3", "toggle-mp3"],
  ["discard", "discard"],
  ["restart", "restart"],
])
  $(id).onclick = () => recordingControls.control(action);
$("minimize").onclick = () => recordingControls.control("minimize");
$("close").onclick = () => recordingControls.control("close-window");
