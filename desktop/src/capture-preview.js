"use strict";

function captureActivity(now, timeout = 3000) {
  let lastFrame = now;
  let wasPaused = false;
  return {
    frame(at) {
      lastFrame = at;
    },
    stalled(at, paused) {
      if (paused || wasPaused) lastFrame = at;
      wasPaused = paused;
      return !paused && at - lastFrame >= timeout;
    },
  };
}

function monitorCaptureVideo(track, onPreview, fallbackVideo) {
  const activity = captureActivity(performance.now());
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 72;
  const context = canvas.getContext("2d", { alpha: false });
  let lastPreview = -Infinity;
  let closed = false;
  let callback;
  let reader;
  let clone;
  function frame(image, width, height) {
    const now = performance.now();
    activity.frame(now);
    if (now - lastPreview < 500 || !width || !height) return;
    lastPreview = now;
    const scale = Math.min(canvas.width / width, canvas.height / height);
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      (canvas.width - width * scale) / 2,
      (canvas.height - height * scale) / 2,
      width * scale,
      height * scale,
    );
    onPreview(canvas.toDataURL("image/jpeg", 0.7));
  }
  function startFallback() {
    if (closed || !fallbackVideo.requestVideoFrameCallback) return;
    fallbackVideo.hidden = false;
    fallbackVideo.srcObject = new MediaStream([track]);
    const next = () => {
      if (closed) return;
      frame(fallbackVideo, fallbackVideo.videoWidth, fallbackVideo.videoHeight);
      callback = fallbackVideo.requestVideoFrameCallback(next);
    };
    callback = fallbackVideo.requestVideoFrameCallback(next);
    fallbackVideo.play().catch((error) => console.warn(error.message));
  }
  if (typeof MediaStreamTrackProcessor !== "undefined") {
    try {
      clone = track.clone();
      reader = new MediaStreamTrackProcessor({ track: clone, maxBufferSize: 1 })
        .readable.getReader();
      (async () => {
        while (!closed) {
          const { done, value } = await reader.read();
          if (done) break;
          try {
            if (!closed) frame(value, value.displayWidth, value.displayHeight);
          } finally {
            value.close();
          }
        }
      })().catch((error) => {
        if (closed) return;
        console.warn(error.message);
        clone.stop();
        startFallback();
      });
    } catch (error) {
      clone?.stop();
      console.warn(error.message);
      startFallback();
    }
  } else startFallback();

  return {
    stalled: activity.stalled,
    close() {
      closed = true;
      clone?.stop();
      reader?.cancel().catch(() => {});
      if (callback !== undefined)
        fallbackVideo.cancelVideoFrameCallback(callback);
      fallbackVideo.pause();
      fallbackVideo.srcObject = null;
      fallbackVideo.hidden = true;
    },
  };
}

if (typeof module !== "undefined") module.exports = { captureActivity };
