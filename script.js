(function () {
  "use strict";

  /* ---------------------------------------------------------
     1. GATE / ENVELOPE
     --------------------------------------------------------- */
  var gate = document.getElementById("gate");
  var envelope = document.getElementById("envelope");
  var gateHint = document.getElementById("gateHint");
  var progressTrack = document.getElementById("progressTrack");
  var progressFill = document.getElementById("progressFill");
  var book = document.getElementById("book");

  var opened = false;

  function openEnvelope() {
    if (opened) return;
    opened = true;

    envelope.classList.add("is-open");
    gateHint.textContent = "unfolding...";
    progressTrack.hidden = false;

    var pct = 0;
    var timer = setInterval(function () {
      pct += Math.random() * 18 + 8;
      if (pct >= 100) {
        pct = 100;
        clearInterval(timer);
        progressFill.style.width = "100%";
        setTimeout(finishGate, 450);
      } else {
        progressFill.style.width = pct + "%";
      }
    }, 140);
  }

  function finishGate() {
    gate.classList.add("is-hidden");
    book.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "auto";
    initScrollReveal();
    drawYarn();
  }

  // lock scroll while gate is up
  document.body.style.overflow = "hidden";

  envelope.addEventListener("click", function () {
    openEnvelope();
    startMusic();
  });
  envelope.addEventListener("keypress", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      openEnvelope();
      startMusic();
    }
  });

  /* ---------------------------------------------------------
     2. YEARS COUNTER (placeholder anniversary math)
     --------------------------------------------------------- */
  var counterEl = document.getElementById("counterYears");
  function animateCounter(target) {
    var current = 0;
    var step = Math.max(2, Math.floor(target / 30));
    var iv = setInterval(function () {
      current += step;
      if (current >= target) {
        current = target;
        clearInterval(iv);
      }
      counterEl.textContent = current;
    }, 60);
  }
  // Real anniversary count.
  animateCounter(2);

  /* ---------------------------------------------------------
     3. SCROLL REVEAL for corkboard entries
     --------------------------------------------------------- */
  function initScrollReveal() {
    var entries = document.querySelectorAll(".entry");
    if (!("IntersectionObserver" in window)) {
      entries.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    var io = new IntersectionObserver(
      function (items) {
        items.forEach(function (item) {
          if (item.isIntersecting) {
            item.target.classList.add("is-visible");
            io.unobserve(item.target);
          }
        });
      },
      { threshold: 0.2 }
    );
    entries.forEach(function (el) { io.observe(el); });
  }

  /* ---------------------------------------------------------
     4. YARN STRING connecting the pins
     --------------------------------------------------------- */
  function drawYarn() {
    var svg = document.getElementById("yarnSvg");
    var path = document.getElementById("yarnPath");
    var pins = document.querySelectorAll(".entry .pin");
    if (!svg || !path || pins.length === 0) return;

    function update() {
      var corkboard = document.querySelector(".corkboard");
      var boardBox = corkboard.getBoundingClientRect();
      var scrollY = window.scrollY || window.pageYOffset;
      var boardTop = boardBox.top + scrollY;
      var boardLeft = boardBox.left;

      svg.setAttribute("viewBox", "0 0 " + boardBox.width + " " + corkboard.offsetHeight);

      var d = "";
      pins.forEach(function (pin, i) {
        var pinBox = pin.getBoundingClientRect();
        var relX = pinBox.left - boardLeft + pinBox.width / 2;
        var relY = pinBox.top + scrollY - boardTop + pinBox.height / 2;

        if (i === 0) {
          d += "M " + relX + " " + relY;
        } else {
          var curveX = relX + (i % 2 === 0 ? 70 : -70);
          d += " Q " + curveX + " " + (relY - 70) + " " + relX + " " + relY;
        }
      });

      path.setAttribute("d", d);
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("load", update);
    setTimeout(update, 300);
    setTimeout(update, 900);
  }

  /* ---------------------------------------------------------
     5. Scroll cue on cover scrolls to corkboard
     --------------------------------------------------------- */
  var scrollCue = document.getElementById("scrollCue");
  if (scrollCue) {
    scrollCue.addEventListener("click", function () {
      var target = document.querySelector(".corkboard");
      if (target) target.scrollIntoView({ behavior: "smooth" });
    });
  }

  /* ---------------------------------------------------------
     6. COZY MUSIC PLAYER (Spotify iFrame API)
     --------------------------------------------------------- */
  var TRACK_URI = "spotify:track:3Za4yViy4wKFEF0gkqCH3j";

  var musicPlayer   = document.getElementById("musicPlayer");
  var musicBar      = document.getElementById("musicBar");
  var musicBarFill  = document.getElementById("musicBarFill");
  var musicCurrent  = document.getElementById("musicCurrent");
  var musicDuration = document.getElementById("musicDuration");

  var spotifyController = null;
  var wantsToPlay = false;
  var currentDurationMs = 0;
  var lastKnownPosition = 0;
  var loopTimer = null;

  function formatTime(ms) {
    var totalSec = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function setPlayingUI(isPlaying) {
    if (musicPlayer) musicPlayer.classList.toggle("is-playing", isPlaying);
  }

  function clearLoopTimer() {
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
  }

  function restartTrack() {
    if (!spotifyController) return;
    spotifyController.seek(0);
    // Give the seek a beat to land before asking it to play again.
    setTimeout(function () {
      if (spotifyController) spotifyController.play();
    }, 150);
  }

  // Backup path: proactively schedule a restart for the moment the track
  // is expected to end, in case the embed never sends a clean "paused at
  // the end" event to react to.
  function scheduleLoop(positionMs) {
    clearLoopTimer();
    if (!currentDurationMs) return;
    var remaining = currentDurationMs - positionMs;
    loopTimer = setTimeout(restartTrack, Math.max(remaining + 400, 200));
  }

  // Called by the Spotify iFrame API script tag once it has loaded.
  window.onSpotifyIframeApiReady = function (IFrameAPI) {
    var embedEl = document.getElementById("spotify-embed");
    if (!embedEl) return;

    var options = { uri: TRACK_URI, width: "100%", height: "80" };

    IFrameAPI.createController(embedEl, options, function (EmbedController) {
      spotifyController = EmbedController;

      EmbedController.addListener("playback_update", function (e) {
        var data = e.data || {};
        if (typeof data.duration === "number" && data.duration > 0) {
          currentDurationMs = data.duration;
          musicDuration.textContent = formatTime(currentDurationMs);
        }

        if (typeof data.position === "number") {
          musicCurrent.textContent = formatTime(data.position);
          if (currentDurationMs > 0) {
            var pct = Math.min(100, (data.position / currentDurationMs) * 100);
            musicBarFill.style.width = pct + "%";
          }
        }

        if (data.isPaused) {
          clearLoopTimer();
          // The embed reports "paused" both when the user pauses AND the
          // instant the track finishes -- so if we were sitting right at
          // the end of the track, treat this as "it ended" and loop it,
          // rather than leaving it stopped.
          var wasNearEnd =
            currentDurationMs > 0 && lastKnownPosition >= currentDurationMs - 2000;
          if (wasNearEnd) {
            restartTrack();
          }
        } else if (typeof data.position === "number") {
          scheduleLoop(data.position);
        }

        if (typeof data.position === "number") {
          lastKnownPosition = data.position;
        }

        setPlayingUI(!data.isPaused && !data.isBuffering);
      });

      EmbedController.addListener("ready", function () {
        if (wantsToPlay) {
          EmbedController.play();
          wantsToPlay = false;
        }
      });
    });
  };

  function startMusic() {
    if (musicPlayer) musicPlayer.classList.add("is-active");
    if (spotifyController) {
      spotifyController.play();
    } else {
      // API/controller not ready yet -- play as soon as it is.
      wantsToPlay = true;
    }
  }

  if (musicBar) {
    musicBar.addEventListener("click", function (e) {
      if (!spotifyController || !currentDurationMs) return;
      var rect = musicBar.getBoundingClientRect();
      var ratio = (e.clientX - rect.left) / rect.width;
      ratio = Math.max(0, Math.min(1, ratio));
      spotifyController.seek((ratio * currentDurationMs) / 1000);
    });
  }
})();
