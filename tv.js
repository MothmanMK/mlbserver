(function () {
  var gameSelector = '.tvGameSection .cardContainer';
  var optionSelector = '.tvOptionsSection button, .tvOptionsSection select, .tvOptionsSection summary';
  var modal = null;
  var modalContent = null;
  var chooseDateButton = null;
  var optionsButton = null;
  var filtersPanel = null;
  var streamPanel = null;
  var activeCard = null;
  var view = 'grid';
  var calendarYear = null;
  var calendarMonth = null;
  var directions = {
    ArrowUp: [0, -1],
    ArrowRight: [1, 0],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0]
  };

  // Focus helpers use visible, enabled controls and their screen positions.
  function isVisible(element) {
    var style = window.getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
  }

  function visibleTargets(selector) {
    return Array.prototype.filter.call(document.querySelectorAll(selector), function (element) {
      return !element.disabled && isVisible(element);
    });
  }

  function moveFocus(current, direction, targets) {
    if (!current) return false;
    var rect = current.getBoundingClientRect();
    var centerX = rect.left + rect.width / 2;
    var centerY = rect.top + rect.height / 2;
    var dx = direction[0];
    var dy = direction[1];
    var best = null;
    var bestScore = Infinity;

    targets.forEach(function (candidate) {
      if (candidate === current) return;
      var targetRect = candidate.getBoundingClientRect();
      var deltaX = targetRect.left + targetRect.width / 2 - centerX;
      var deltaY = targetRect.top + targetRect.height / 2 - centerY;
      var forward = deltaX * dx + deltaY * dy;
      if (forward <= 4) return;
      var across = Math.abs(deltaX * dy - deltaY * dx);
      var score = forward + across * 2;
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    });

    if (best) best.focus();
    return Boolean(best);
  }

  function cardKey(card) {
    var teams = card.querySelectorAll('.teamName');
    if (teams.length >= 2) {
      return Array.prototype.map.call(teams, function (team) { return team.textContent.trim(); }).join('|');
    }
    return 'subscription-streams';
  }

  function rememberCard() {
    if (!activeCard) return;
    try { sessionStorage.setItem('tvLastGame', cardKey(activeCard)); } catch (e) {}
  }

  function setFocus(element) {
    if (element) element.focus();
  }

  function makeButton(label, className, action) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  function makeSection(title) {
    var section = document.createElement('section');
    section.className = 'tvChoiceSection';
    var heading = document.createElement('h3');
    heading.textContent = title;
    section.appendChild(heading);
    return section;
  }

  function makeStreamSection(type, team) {
    var section = document.createElement('section');
    section.className = 'tvChoiceSection';
    var heading = document.createElement('h3');
    var role = document.createElement('span');
    role.className = 'tvStreamRole';
    role.textContent = type + ' stream';
    var teamName = document.createElement('span');
    teamName.className = 'tvStreamTeam';
    teamName.textContent = team;
    heading.appendChild(role);
    heading.appendChild(teamName);
    section.appendChild(heading);
    return section;
  }

  function videoLinkRank(link) {
    var label = link.textContent.trim().toLowerCase();
    if (label.indexOf('recap') !== -1) return 0;
    if (/^cond(?:\.|ensed\b)/.test(label)) return 1;
    if (label.indexOf('highlights') !== -1) return 2;
    return 3;
  }

  // Keep the embedded player in TV mode and give its Back action a return path.
  function addTvPlayerContext(link) {
    try {
      var playerUrl = new URL(link.href, window.location.href);
      if (playerUrl.origin !== window.location.origin || !/\/embed(?:-videojs)?\.html$/.test(playerUrl.pathname)) return;
      playerUrl.searchParams.set('tv', '1');
      if (!playerUrl.searchParams.has('returnTo')) {
        playerUrl.searchParams.set('returnTo', window.location.pathname + window.location.search + window.location.hash);
      }
      link.href = playerUrl.href;
    } catch (e) {}
  }

  function inningLabel(number) {
    var value = Number(number);
    var suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' :
      value % 10 === 1 ? 'st' :
      value % 10 === 2 ? 'nd' :
      value % 10 === 3 ? 'rd' : 'th';
    return value + suffix;
  }

  function initializeInningPicker() {
    var halfSelect = document.getElementById('inning_half');
    var numberSelect = document.getElementById('inning_number');
    if (!halfSelect || !numberSelect) return;

    // Keep edits local until Apply so changing innings does not reload the page each time.
    var draftHalf = numberSelect.value ? (halfSelect.value || 'top') : '';
    var draftNumber = numberSelect.value;
    var picker = document.createElement('div');
    picker.className = 'tvInningPicker';

    var halfGroup = document.createElement('div');
    halfGroup.className = 'tvInningHalfGroup';
    halfGroup.setAttribute('role', 'group');
    halfGroup.setAttribute('aria-label', 'Inning half');

    var topButton = makeButton('Top', 'tvInningHalf', function () {
      draftHalf = 'top';
      if (!draftNumber) draftNumber = '1';
      updatePicker();
    });
    var bottomButton = makeButton('Bottom', 'tvInningHalf', function () {
      draftHalf = 'bottom';
      if (!draftNumber) draftNumber = '1';
      updatePicker();
    });
    halfGroup.appendChild(topButton);
    halfGroup.appendChild(bottomButton);

    var stepper = document.createElement('div');
    stepper.className = 'tvInningStepper';
    stepper.setAttribute('role', 'group');
    stepper.setAttribute('aria-label', 'Inning number');
    var previousButton = makeButton('−', 'tvInningStep', function () {
      if (Number(draftNumber) > 1) draftNumber = String(Number(draftNumber) - 1);
      updatePicker();
    });
    var value = document.createElement('span');
    value.className = 'tvInningValue';
    var nextButton = makeButton('+', 'tvInningStep', function () {
      draftNumber = draftNumber ? String(Math.min(12, Number(draftNumber) + 1)) : '1';
      if (!draftHalf) draftHalf = 'top';
      updatePicker();
    });
    var clearButton = makeButton('Clear', 'tvInningClear', function () {
      draftHalf = '';
      draftNumber = '';
      updatePicker();
    });
    stepper.appendChild(previousButton);
    stepper.appendChild(value);
    stepper.appendChild(nextButton);
    stepper.appendChild(clearButton);

    var applyButton = makeButton('Apply', 'tvInningApply', function () {
      if (draftNumber) startFrom = 'Beginning';
      inning_half = draftNumber ? draftHalf || 'top' : '';
      inning_number = draftNumber;
      reload();
    });

    picker.appendChild(halfGroup);
    picker.appendChild(stepper);
    picker.appendChild(applyButton);
    numberSelect.parentNode.appendChild(picker);
    var inningRow = numberSelect.closest('.settingRow');
    if (inningRow) inningRow.classList.add('tvHasInningPicker');

    function updatePicker() {
      topButton.setAttribute('aria-pressed', draftHalf === 'top' ? 'true' : 'false');
      bottomButton.setAttribute('aria-pressed', draftHalf === 'bottom' ? 'true' : 'false');
      value.textContent = draftNumber ? inningLabel(draftNumber) : 'Select inning';
      previousButton.disabled = !draftNumber || Number(draftNumber) <= 1;
      nextButton.disabled = Number(draftNumber) >= 12;
      clearButton.disabled = !draftNumber && !draftHalf;
      var currentHalf = numberSelect.value ? (halfSelect.value || 'top') : '';
      applyButton.disabled = draftNumber === numberSelect.value && draftHalf === currentHalf;
    }

    updatePicker();
  }

  // Build choices from the links already rendered in each game card.
  function addLinks(section, source, selector, category) {
    var links = source ? source.querySelectorAll(selector) : [];
    if (!links.length) return 0;
    links = Array.prototype.slice.call(links);
    if (category === 'video') {
      links.sort(function (a, b) {
        return videoLinkRank(a) - videoLinkRank(b);
      });
    }
    var list = document.createElement('div');
    list.className = 'tvChoiceList';
    Array.prototype.forEach.call(links, function (link) {
      var choice = link.cloneNode(true);
      choice.classList.add('tvChoiceAction');
      addTvPlayerContext(choice);
      choice.addEventListener('click', function () {
        rememberCard();
        if (category === 'video' && /highlights/i.test(link.textContent)) view = 'highlights';
      });
      list.appendChild(choice);
    });
    section.appendChild(list);
    return links.length;
  }

  function addUnavailableMessage(section) {
    var message = document.createElement('p');
    message.className = 'tvUnavailable';
    message.textContent = 'No options are currently available.';
    section.appendChild(message);
  }

  function showContent(content, focusSelector) {
    modalContent.replaceChildren(content);
    modal.setAttribute('aria-label', content.querySelector('h2').textContent);
    if (modal.style.display !== 'flex') window.openModal();
    setFocus(modalContent.querySelector(focusSelector) || modalContent.querySelector('.tvChoiceBack'));
  }

  function makeMenu(title, backLabel) {
    var menu = document.createElement('div');
    menu.className = 'tvGameChoices';
    var header = document.createElement('div');
    header.className = 'tvChoiceHeader';
    var heading = document.createElement('h2');
    heading.textContent = title;
    header.appendChild(heading);
    header.appendChild(makeButton(backLabel || 'Back to games', 'tvChoiceBack', goBack));
    menu.appendChild(header);
    menu.setAttribute('aria-labelledby', 'tvGameChoicesTitle');
    heading.id = 'tvGameChoicesTitle';
    return menu;
  }

  function makeSettingsPanel(disclosureId, title) {
    var disclosure = document.getElementById(disclosureId);
    var content = disclosure && disclosure.querySelector('.settingsDisclosureContent');
    if (!disclosure || !content) return null;

    var panel = makeSection(title);
    panel.classList.add('tvSettingsPanel');
    panel.appendChild(content);
    disclosure.remove();
    return panel;
  }

  function renderOptionsMenu() {
    view = 'options';
    var menu = makeMenu('Options', 'Back to TV screen');
    menu.classList.add('tvOptionsMenu');

    if (!filtersPanel) filtersPanel = makeSettingsPanel('moreFilters', 'Filters');
    if (!streamPanel) streamPanel = makeSettingsPanel('moreStreamOptions', 'Stream options');
    if (filtersPanel) menu.appendChild(filtersPanel);
    if (streamPanel) menu.appendChild(streamPanel);

    showContent(menu, '.tvSettingsPanel button, .tvSettingsPanel select');
  }

  function titleForCard(card) {
    if (card.classList.contains('subscriptionCard')) return 'Subscription streams';
    var teams = card.querySelectorAll('.teamName');
    if (teams.length >= 2) return teams[0].textContent.trim() + ' at ' + teams[1].textContent.trim();
    return 'Game choices';
  }

  function renderMainMenu() {
    if (!activeCard) {
      view = 'grid';
      window.closeModal();
      setFocus(visibleTargets(gameSelector)[0]);
      return;
    }
    view = 'main';
    var menu = makeMenu(titleForCard(activeCard));

    if (activeCard.classList.contains('subscriptionCard')) {
      var subscriptionSection = makeSection('Available streams');
      if (!addLinks(subscriptionSection, activeCard, '.subscriptionStream a[href], .gameContent a[href]', 'stream')) {
        addUnavailableMessage(subscriptionSection);
      }
      menu.appendChild(subscriptionSection);
    } else {
      var rows = activeCard.querySelectorAll('.streamContent');
      var teams = activeCard.querySelectorAll('.teamName');
      var awaySection = makeStreamSection('Away', teams[0] ? teams[0].textContent.trim() : 'Away');
      if (addLinks(awaySection, rows[0] && rows[0].firstElementChild, 'a.streamAction[href]', 'stream')) {
        menu.appendChild(awaySection);
      }

      var homeSection = makeStreamSection('Home', teams[1] ? teams[1].textContent.trim() : 'Home');
      if (addLinks(homeSection, rows[1] && rows[1].firstElementChild, 'a.streamAction[href]', 'stream')) {
        menu.appendChild(homeSection);
      }

      var videoSection = makeSection('Videos');
      if (addLinks(videoSection, activeCard, '.videos a[href]', 'video')) {
        menu.appendChild(videoSection);
      }
      if (!menu.querySelector('.tvChoiceList')) {
        addUnavailableMessage(menu);
      }
    }

    showContent(menu, '.tvChoiceList a[href], .tvChoiceAction');
  }

  function isoDate(year, month, day) {
    return String(year).padStart(4, '0') + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  }

  function calendarDate(year, month, day) {
    var result = new Date(0);
    result.setFullYear(year, month, day);
    result.setHours(12, 0, 0, 0);
    return result;
  }

  function selectedDateLabel() {
    var selectedParts = date.split('-').map(Number);
    var selectedDate = calendarDate(selectedParts[0], selectedParts[1] - 1, selectedParts[2]);
    var formattedDate = selectedDate.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });

    if (date === tvToday) return 'Today · ' + formattedDate;

    var todayParts = tvToday.split('-').map(Number);
    var yesterday = calendarDate(todayParts[0], todayParts[1] - 1, todayParts[2] - 1);
    if (date === isoDate(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate())) {
      return 'Yesterday · ' + formattedDate;
    }

    return formattedDate;
  }

  function openCalendar() {
    var parts = (date || tvToday).split('-').map(Number);
    calendarYear = parts[0];
    calendarMonth = parts[1] - 1;
    renderCalendar('.tvCalendarDay[data-date="' + date + '"]');
  }

  // Rebuild the date picker for the selected month and restore useful focus.
  function renderCalendar(focusSelector) {
    view = 'calendar';
    var menu = makeMenu('Choose a date', 'Back to dates');
    var toolbar = document.createElement('div');
    toolbar.className = 'tvCalendarToolbar';

    var previousYear = makeButton('Previous year', 'tvCalendarNav tvCalendarPrevYear', function () {
      if (calendarYear > 1) calendarYear--;
      renderCalendar('.tvCalendarPrevYear');
    });
    previousYear.disabled = calendarYear <= 1;

    var previousMonth = makeButton('Previous month', 'tvCalendarNav tvCalendarPrevMonth', function () {
      if (calendarYear === 1 && calendarMonth === 0) return;
      if (calendarMonth === 0) {
        calendarMonth = 11;
        calendarYear--;
      } else {
        calendarMonth--;
      }
      renderCalendar('.tvCalendarPrevMonth');
    });
    previousMonth.disabled = calendarYear === 1 && calendarMonth === 0;

    var monthTitle = document.createElement('div');
    monthTitle.className = 'tvCalendarMonthTitle';
    monthTitle.textContent = calendarDate(calendarYear, calendarMonth, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' });

    var nextMonth = makeButton('Next month', 'tvCalendarNav tvCalendarNextMonth', function () {
      if (calendarYear === 9999 && calendarMonth === 11) return;
      if (calendarMonth === 11) {
        calendarMonth = 0;
        calendarYear++;
      } else {
        calendarMonth++;
      }
      renderCalendar('.tvCalendarNextMonth');
    });
    nextMonth.disabled = calendarYear === 9999 && calendarMonth === 11;

    var nextYear = makeButton('Next year', 'tvCalendarNav tvCalendarNextYear', function () {
      if (calendarYear < 9999) calendarYear++;
      renderCalendar('.tvCalendarNextYear');
    });
    nextYear.disabled = calendarYear >= 9999;

    var todayButton = makeButton('Today', 'tvCalendarNav tvCalendarToday', function () {
      date = tvToday;
      reload();
    });

    toolbar.appendChild(previousYear);
    toolbar.appendChild(previousMonth);
    toolbar.appendChild(monthTitle);
    toolbar.appendChild(nextMonth);
    toolbar.appendChild(nextYear);
    toolbar.appendChild(todayButton);
    menu.appendChild(toolbar);

    var weekdayRow = document.createElement('div');
    weekdayRow.className = 'tvCalendarWeekdays';
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(function (weekday) {
      var label = document.createElement('span');
      label.textContent = weekday;
      weekdayRow.appendChild(label);
    });
    menu.appendChild(weekdayRow);

    var dayGrid = document.createElement('div');
    dayGrid.className = 'tvCalendarDays';
    var firstWeekday = (calendarDate(calendarYear, calendarMonth, 1).getDay() + 6) % 7;
    var daysInMonth = calendarDate(calendarYear, calendarMonth + 1, 0).getDate();
    var todayParts = tvToday.split('-').map(Number);
    var todayIso = isoDate(todayParts[0], todayParts[1] - 1, todayParts[2]);

    for (var blank = 0; blank < firstWeekday; blank++) {
      var emptyCell = document.createElement('span');
      emptyCell.className = 'tvCalendarEmpty';
      dayGrid.appendChild(emptyCell);
    }

    for (var day = 1; day <= daysInMonth; day++) {
      var dayIso = isoDate(calendarYear, calendarMonth, day);
      var dayButton = makeButton(String(day), 'tvCalendarDay', function (selectedDay) {
        return function () {
          date = selectedDay;
          reload();
        };
      }(dayIso));
      var dateObject = calendarDate(calendarYear, calendarMonth, day);
      dayButton.setAttribute('aria-label', dateObject.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
      dayButton.setAttribute('aria-pressed', dayIso === date ? 'true' : 'false');
      dayButton.setAttribute('data-date', dayIso);
      if (dayIso === date) dayButton.classList.add('is-selected');
      if (dayIso === todayIso) dayButton.classList.add('is-today');
      dayGrid.appendChild(dayButton);
    }

    var cellCount = firstWeekday + daysInMonth;
    while (cellCount < 42) {
      var trailingCell = document.createElement('span');
      trailingCell.className = 'tvCalendarEmpty';
      dayGrid.appendChild(trailingCell);
      cellCount++;
    }
    menu.appendChild(dayGrid);

    showContent(menu, focusSelector || '.tvCalendarDay.is-selected, .tvCalendarDay');
  }

  function openGameMenu(card) {
    if (!card || card.classList.contains('is-invisible')) return;
    activeCard = card;
    rememberCard();
    renderMainMenu();
  }

  function goBack() {
    if (view === 'highlights') {
      renderMainMenu();
    } else if (view === 'calendar') {
      view = 'grid';
      window.closeModal();
      setFocus(chooseDateButton);
    } else if (view === 'options') {
      view = 'grid';
      window.closeModal();
      setFocus(optionsButton);
    } else {
      view = 'grid';
      window.closeModal();
      setFocus(activeCard);
    }
  }

  function modalTargets() {
    return visibleTargets('#highlights button, #highlights select, #highlights a[href]');
  }

  function optionTargets() {
    return visibleTargets(optionSelector);
  }

  function selectedDateControl() {
    return document.querySelector('.tvDateControl button.default') ||
      document.querySelector('.tvDateControl button') ||
      document.querySelector('.tvDateControl input[type="date"]');
  }

  function isTopGameRow(card, cards) {
    if (!card || !cards.length) return false;
    var top = Math.min.apply(null, cards.map(function (item) { return item.getBoundingClientRect().top; }));
    return Math.abs(card.getBoundingClientRect().top - top) < 12;
  }

  // Route remote arrow and Back keys according to the active screen or control.
  function onKeydown(event) {
    if (modal.style.display === 'flex') {
      if (event.key === 'Escape' || event.key === 'Backspace' || event.key === 'BrowserBack') {
        event.preventDefault();
        goBack();
        return;
      }
      if (document.activeElement.matches('select')) return;
      if (directions[event.key]) {
        var modalCurrent = document.activeElement;
        if (moveFocus(modalCurrent, directions[event.key], modalTargets())) event.preventDefault();
      }
      return;
    }

    var inningPicker = event.target.closest && event.target.closest('.tvInningPicker');
    if (inningPicker && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      if (moveFocus(document.activeElement, directions[event.key], visibleTargets('.tvInningPicker button'))) {
        event.preventDefault();
      }
      return;
    }

    var current = document.activeElement;
    var optionControl = event.target.closest && event.target.closest(optionSelector);
    if (optionControl) {
      if (optionControl.matches('select')) return;
      if (directions[event.key] && moveFocus(current, directions[event.key], optionTargets())) {
        event.preventDefault();
      } else if (event.key === 'ArrowDown') {
        var firstCard = visibleTargets(gameSelector).filter(function (card) { return !card.classList.contains('subscriptionCard'); })[0];
        if (firstCard) {
          firstCard.focus();
          event.preventDefault();
        }
      }
      return;
    }
    if (event.target.closest && event.target.closest('input, select, textarea, video, [contenteditable="true"]')) return;

    if (directions[event.key]) {
      var cards = visibleTargets(gameSelector);
      if (event.key === 'ArrowUp' && current.matches(gameSelector) && isTopGameRow(current, cards)) {
        setFocus(selectedDateControl());
        event.preventDefault();
      } else if (moveFocus(current, directions[event.key], cards)) {
        event.preventDefault();
      }
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && current.matches(gameSelector)) {
      event.preventDefault();
      openGameMenu(current);
    }
  }

  function initialize() {
    modal = document.getElementById('myModal');
    modalContent = document.getElementById('highlights');
    if (!modal || !modalContent) return;
    var closeControl = modal.querySelector('.close');
    if (!closeControl) return;

    closeControl.style.display = 'none';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    var dateControls = document.querySelector('.tvDateControl');
    if (dateControls) {
      chooseDateButton = makeButton('Choose date…', 'tvDateChoose', openCalendar);
      dateControls.appendChild(chooseDateButton);
      optionsButton = makeButton('Options', 'tvOptionsOpen', renderOptionsMenu);
      dateControls.appendChild(optionsButton);
    }

    var gameSection = document.querySelector('.tvGameSection');
    if (gameSection) {
      var gameStatus = document.createElement('div');
      gameStatus.className = 'tvGameStatus';

      var gameHeading = document.createElement('h2');
      gameHeading.textContent = 'Games for ' + selectedDateLabel();
      gameStatus.appendChild(gameHeading);

      var updatedAt = document.querySelector('.settingsMeta');
      if (updatedAt) gameStatus.appendChild(updatedAt);
      gameSection.insertBefore(gameStatus, gameSection.firstChild);
    }
    initializeInningPicker();

    document.addEventListener('click', function (event) {
      var startFromButton = event.target.closest && event.target.closest('.tvPinnedSettingRow button');
      if (!startFromButton || startFromButton.closest('.tvInningPicker')) return;
      try { sessionStorage.setItem('tvRestoreStartFromFocus', 'true'); } catch (e) {}
    }, true);

    // Turn the existing game cards into keyboard targets and remember the last selection.
    var cards = visibleTargets(gameSelector);
    cards.forEach(function (card) {
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', titleForCard(card) + '. Press Enter to choose what to watch.');
      card.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('a, button, input, select')) return;
        openGameMenu(card);
      });
    });

    // Highlights are inserted asynchronously by the existing page code.
    var observer = new MutationObserver(function () {
      Array.prototype.forEach.call(modalContent.querySelectorAll('a[href]'), addTvPlayerContext);
      if (view !== 'highlights') return;
      if (!modalContent.querySelector('.tvHighlightBack')) {
        var header = document.createElement('div');
        header.className = 'tvChoiceHeader tvHighlightHeader';
        var heading = document.createElement('h2');
        heading.className = 'tvHighlightHeading';
        heading.textContent = 'Highlights';
        header.appendChild(heading);
        header.appendChild(makeButton('Back to stream choices', 'tvChoiceBack tvHighlightBack', renderMainMenu));
        modalContent.insertBefore(header, modalContent.firstChild);
      }
      modal.setAttribute('aria-label', 'Highlights');
      setFocus(modalContent.querySelector('a[href]') || modalContent.querySelector('.tvHighlightBack'));
    });
    observer.observe(modalContent, { childList: true });

    var pageParams = new URLSearchParams(window.location.search);
    var highlightGamePk = pageParams.get('tvHighlightGamePk');
    var highlightGameDate = pageParams.get('tvHighlightGameDate');
    if (highlightGamePk && highlightGameDate && typeof window.showhighlights === 'function') {
      var gameCards = document.querySelectorAll(gameSelector + '[data-game-pk]');
      Array.prototype.some.call(gameCards, function (card) {
        if (card.getAttribute('data-game-pk') !== highlightGamePk) return false;
        activeCard = card;
        return true;
      });
      view = 'highlights';
      window.showhighlights(highlightGamePk, highlightGameDate);
    }

    window.onclick = function (event) {
      if (event.target === modal && modal.style.display === 'flex') goBack();
    };
    document.addEventListener('keydown', onKeydown);

    // Restore the last game card, or the Start From control after its setting changes.
    var lastGame = null;
    try { lastGame = sessionStorage.getItem('tvLastGame'); } catch (e) {}
    var firstCard = cards.filter(function (card) { return !card.classList.contains('subscriptionCard'); })[0] || cards[0];
    if (lastGame) {
      firstCard = cards.filter(function (card) { return cardKey(card) === lastGame; })[0] || firstCard;
    }
    var restoreStartFrom = false;
    try {
      restoreStartFrom = sessionStorage.getItem('tvRestoreStartFromFocus') === 'true';
      sessionStorage.removeItem('tvRestoreStartFromFocus');
    } catch (e) {}
    if (restoreStartFrom) {
      var startFromInfo = document.querySelector('.tvPinnedSettingRow [data-target="#startFromInfo"]');
      var startFromRow = startFromInfo && startFromInfo.closest('.settingRow');
      var startFromButton = startFromRow && (startFromRow.querySelector('button.default') || startFromRow.querySelector('button'));
      if (startFromButton) firstCard = startFromButton;
    }
    if (!firstCard) firstCard = document.querySelector('.tvOptionsSection .tvDateControl button');
    setFocus(firstCard);
  }

  document.addEventListener('DOMContentLoaded', initialize);
})();
