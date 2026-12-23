(function () {
  function initialize() {
    var video = document.querySelector('video');
    if (!video) return;

    document.body.classList.add('tv-player-mode');
    video.controls = false;
    video.tabIndex = 0;

    var controls = document.createElement('div');
    controls.className = 'tvPlayerControls visible';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Video controls');

    var seekRow = document.createElement('div');
    seekRow.className = 'tvPlayerSeekRow';
    var currentTime = document.createElement('span');
    currentTime.className = 'tvPlayerCurrentTime';
    var seekBar = document.createElement('input');
    seekBar.type = 'range';
    seekBar.min = '0';
    seekBar.max = '1000';
    seekBar.value = '0';
    seekBar.setAttribute('aria-label', 'Seek');
    var endTime = document.createElement('span');
    endTime.className = 'tvPlayerEndTime';
    seekRow.appendChild(currentTime);
    seekRow.appendChild(seekBar);
    seekRow.appendChild(endTime);

    var actions = document.createElement('div');
    actions.className = 'tvPlayerActions';
    var backButton = makeButton('Back to games', 'tvPlayerBack', returnToGames);
    var backwardButton = makeButton('−10 seconds', 'tvPlayerSkip', function () { seekBy(-10); });
    var playButton = makeButton('Pause', 'tvPlayerPlay', togglePlayback);
    var forwardButton = makeButton('+10 seconds', 'tvPlayerSkip', function () { seekBy(10); });
    var muteButton = makeButton('Unmute', 'tvPlayerMute', toggleMute);
    var fullscreenButton = makeButton('Full screen', 'tvPlayerFullscreen', toggleFullscreen);
    var liveButton = makeButton('Go live', 'tvPlayerLive', goLive);
    actions.appendChild(backButton);
    actions.appendChild(backwardButton);
    actions.appendChild(playButton);
    actions.appendChild(forwardButton);
    actions.appendChild(muteButton);
    actions.appendChild(fullscreenButton);
    actions.appendChild(liveButton);

    var message = document.createElement('div');
    message.className = 'tvPlayerMessage';
    message.setAttribute('aria-live', 'polite');
    message.hidden = true;

    controls.appendChild(seekRow);
    controls.appendChild(actions);
    document.body.appendChild(controls);
    document.body.appendChild(message);

    var hideTimer = null;
    var messageTimer = null;
    var actionButtons = [backButton, backwardButton, playButton, forwardButton, muteButton, fullscreenButton, liveButton];

    function makeButton(label, className, action) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = label;
      button.addEventListener('click', action);
      return button;
    }

    function seekRange() {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        return { start: 0, end: video.duration, live: false };
      }

      var ranges = video.seekable;
      if (!ranges || !ranges.length) return null;
      return {
        start: ranges.start(0),
        end: ranges.end(ranges.length - 1),
        live: true
      };
    }

    function formatTime(seconds) {
      seconds = Math.max(0, Math.floor(seconds || 0));
      var hours = Math.floor(seconds / 3600);
      var minutes = Math.floor((seconds % 3600) / 60);
      var remainder = seconds % 60;
      if (hours) return hours + ':' + String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0');
      return minutes + ':' + String(remainder).padStart(2, '0');
    }

    function updateControls() {
      var range = seekRange();
      var canSeek = range && range.end - range.start > (range.live ? 60 : 1);
      seekBar.disabled = !canSeek;
      backwardButton.disabled = !canSeek;
      forwardButton.disabled = !canSeek;
      liveButton.hidden = !range || !range.live || !canSeek;
      playButton.textContent = video.paused ? 'Play' : 'Pause';
      playButton.setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
      muteButton.textContent = video.muted ? 'Unmute' : 'Mute';
      muteButton.setAttribute('aria-label', video.muted ? 'Unmute audio' : 'Mute audio');

      if (!canSeek) {
        currentTime.textContent = '—:—';
        endTime.textContent = video.duration === Infinity ? 'Live' : '—:—';
        return;
      }

      var position = Math.max(range.start, Math.min(range.end, video.currentTime || range.start));
      if (document.activeElement !== seekBar) {
        seekBar.value = String(Math.round(((position - range.start) / (range.end - range.start)) * 1000));
      }
      if (range.live) {
        var behindLive = Math.max(0, range.end - position);
        currentTime.textContent = behindLive < 15 ? 'LIVE' : '−' + formatTime(behindLive);
        endTime.textContent = 'LIVE';
        seekBar.setAttribute('aria-valuetext', behindLive < 15 ? 'Live' : formatTime(behindLive) + ' behind live');
      } else {
        currentTime.textContent = formatTime(position);
        endTime.textContent = formatTime(range.end);
        seekBar.setAttribute('aria-valuetext', formatTime(position) + ' of ' + formatTime(range.end));
      }
    }

    function showControls() {
      controls.classList.add('visible');
      clearTimeout(hideTimer);
      if (!video.paused) hideTimer = setTimeout(hideControls, 5000);
    }

    function hideControls() {
      if (video.paused) return;
      if (controls.contains(document.activeElement)) video.focus();
      controls.classList.remove('visible');
    }

    function showMessage(text) {
      message.textContent = text;
      message.hidden = false;
      clearTimeout(messageTimer);
      messageTimer = setTimeout(function () { message.hidden = true; }, 900);
    }

    function seekTo(time) {
      var range = seekRange();
      if (!range || range.end - range.start <= (range.live ? 60 : 1)) return false;
      video.currentTime = Math.max(range.start, Math.min(range.end, time));
      updateControls();
      return true;
    }

    function seekBy(amount) {
      if (!seekTo((video.currentTime || 0) + amount)) return;
      showMessage((amount > 0 ? '+' : '−') + Math.abs(amount) + ' seconds');
      showControls();
    }

    function goLive() {
      var range = seekRange();
      if (range && range.live) seekTo(range.end - 2);
      showControls();
    }

    function togglePlayback() {
      if (video.paused) video.play();
      else video.pause();
      showControls();
    }

    function toggleMute() {
      video.muted = !video.muted;
      updateControls();
      showControls();
    }

    function isFullscreen() {
      return Boolean(document.fullscreenElement || document.webkitFullscreenElement || document.webkitIsFullScreen);
    }

    function updateFullscreenButton() {
      fullscreenButton.textContent = isFullscreen() ? 'Exit full screen' : 'Full screen';
      fullscreenButton.setAttribute('aria-label', fullscreenButton.textContent);
    }

    function toggleFullscreen() {
      var root = document.documentElement;
      var action;
      if (isFullscreen()) {
        action = document.exitFullscreen || document.webkitExitFullscreen;
        if (action) action.call(document);
      } else {
        action = root.requestFullscreen || root.webkitRequestFullscreen;
        if (action) {
          var result = action.call(root);
          if (result && typeof result.catch === 'function') {
            result.catch(function () { showMessage('Full screen is unavailable'); });
          }
        }
      }
      showControls();
    }

    function stopPlayback() {
      video.pause();
      if (window.player && typeof window.player.dispose === 'function') {
        window.player.dispose();
      } else {
        if (window.hls && typeof window.hls.destroy === 'function') window.hls.destroy();
        video.removeAttribute('src');
        video.load();
      }
    }

    function returnToGames() {
      stopPlayback();
      var params = new URLSearchParams(window.location.search);
      var destination = params.get('returnTo');
      var fallbackPath = window.location.pathname.replace(/\/embed(?:-videojs)?\.html$/, '/');
      var fallback = new URL(fallbackPath + '?tv=1', window.location.origin);
      try {
        // Ignore missing or malformed returnTo values such as the literal "undefined".
        // URL() would otherwise resolve those as same-origin paths like /undefined.
        if (!destination || destination === 'undefined' || destination === 'null') {
          window.location.href = fallback.href;
          return;
        }
        var target = new URL(destination, window.location.origin);
        window.location.href = target.origin === window.location.origin ? target.href : fallback.href;
      } catch (error) {
        window.location.href = fallback.href;
      }
    }

    function focusButton(button) {
      showControls();
      button.focus();
    }

    function onKeydown(event) {
      var key = event.key;
      var target = event.target;
      var buttonIndex = actionButtons.indexOf(target);

      if (key === 'Escape' && isFullscreen()) return;
      if (key === 'Escape' || key === 'Backspace' || key === 'BrowserBack' || key === 'GoBack' || key === 'XF86Back') {
        event.preventDefault();
        event.stopImmediatePropagation();
        returnToGames();
        return;
      }

      if (target === seekBar) {
        showControls();
        if (key.indexOf('Arrow') === 0) {
          event.stopImmediatePropagation();
        }
        if (key === 'ArrowDown') {
          event.preventDefault();
          focusButton(playButton);
        }
        return;
      }

      if (buttonIndex !== -1) {
        showControls();
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          event.preventDefault();
          event.stopImmediatePropagation();
          var nextIndex = buttonIndex + (key === 'ArrowRight' ? 1 : -1);
          while (nextIndex >= 0 && nextIndex < actionButtons.length &&
            (actionButtons[nextIndex].hidden || actionButtons[nextIndex].disabled)) {
            nextIndex += key === 'ArrowRight' ? 1 : -1;
          }
          if (actionButtons[nextIndex]) actionButtons[nextIndex].focus();
          return;
        }
        if (key === 'ArrowUp') {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (seekBar.disabled) video.focus();
          else seekBar.focus();
        } else if (key === 'ArrowDown') {
          event.preventDefault();
          event.stopImmediatePropagation();
          video.focus();
          showControls();
        }
        return;
      }

      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        event.preventDefault();
        event.stopImmediatePropagation();
        seekBy(key === 'ArrowRight' ? 10 : -10);
      } else if (key === 'ArrowUp' || key === 'ArrowDown') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (key === 'ArrowUp' && !seekBar.disabled) seekBar.focus();
        else focusButton(playButton);
      } else if ((key === 'Enter' || key === ' ') && target === video) {
        event.preventDefault();
        event.stopImmediatePropagation();
        togglePlayback();
      } else if (key === 'MediaPlayPause' || key === 'MediaPlay' || key === 'MediaPause') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (key === 'MediaPlay') video.play();
        else if (key === 'MediaPause') video.pause();
        else togglePlayback();
      }
    }

    seekBar.addEventListener('input', function () {
      var range = seekRange();
      if (!range) return;
      seekTo(range.start + (Number(seekBar.value) / 1000) * (range.end - range.start));
    });

    video.addEventListener('timeupdate', updateControls);
    video.addEventListener('durationchange', updateControls);
    video.addEventListener('progress', updateControls);
    video.addEventListener('volumechange', updateControls);
    video.addEventListener('play', function () {
      updateControls();
      showControls();
    });
    video.addEventListener('pause', function () {
      updateControls();
      controls.classList.add('visible');
      clearTimeout(hideTimer);
    });
    var returnParams = new URLSearchParams(window.location.search);
    if (returnParams.has('returnTo') && /[?&]tvHighlightGamePk=/.test(returnParams.get('returnTo') || '')) {
      backButton.textContent = 'Back to highlights';
      backButton.setAttribute('aria-label', 'Back to highlights');
      video.addEventListener('ended', returnToGames);
    }
    controls.addEventListener('focusin', function () {
      showControls();
    });
    document.addEventListener('fullscreenchange', updateFullscreenButton);
    document.addEventListener('webkitfullscreenchange', updateFullscreenButton);
    window.addEventListener('keydown', onKeydown, true);

    fullscreenButton.hidden = !(
      (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) &&
      (document.exitFullscreen || document.webkitExitFullscreen)
    );
    updateFullscreenButton();
    updateControls();
    showControls();
    video.focus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})();
