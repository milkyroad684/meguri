(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var SAVE_KEY = 'meguri.save.v1';
  var SPECIAL_L13 = 'ほしは、とまってみえた。むかし、これにきづいたひとがいた。——みんな、太陽のまわりを めぐっていたのだ。';
  var Engine = null;
  var Levels = null;
  var app = null;
  var canvas = null;
  var ctx = null;
  var animationId = 0;
  var colors = {};
  var inkEls = null;
  var sessionState = {};

  var state = {
    screen: 'select',
    levelIndex: 0,
    assignments: [],
    trials: 3,
    picker: null,
    hintOpen: false,
    message: '',
    messageKind: '',
    run: null,
    resetTimer: 0,
    save: { cleared: {}, lastLevel: null }
  };

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (text != null) {
      el.textContent = text;
    }
    return el;
  }

  function clear(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function fmt(value) {
    return Number(value || 0).toFixed(1);
  }

  function getVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function refreshColors() {
    colors = {
      bg: getVar('--bg'),
      fg: getVar('--fg'),
      muted: getVar('--muted'),
      panel: getVar('--panel'),
      board: getVar('--board'),
      line: getVar('--line'),
      arm: getVar('--arm'),
      joint: getVar('--joint'),
      pen: getVar('--pen'),
      ink: getVar('--ink'),
      star: getVar('--star'),
      starHit: getVar('--star-hit'),
      accent: getVar('--accent'),
      danger: getVar('--danger')
    };
  }

  function isPlainObject(value) {
    return !!value && Object.prototype.toString.call(value) === '[object Object]';
  }

  function normalizeSave(parsed) {
    var normalized = { cleared: {}, lastLevel: null };
    var cleared;
    var id;
    var entry;

    if (!isPlainObject(parsed)) {
      return normalized;
    }

    if (typeof parsed.lastLevel === 'string') {
      normalized.lastLevel = parsed.lastLevel;
    }

    cleared = isPlainObject(parsed.cleared) ? parsed.cleared : {};
    for (id in cleared) {
      if (Object.prototype.hasOwnProperty.call(cleared, id)) {
        entry = cleared[id];
        if (isPlainObject(entry) && typeof entry.bestInk === 'number' && isFinite(entry.bestInk)) {
          normalized.cleared[id] = { bestInk: entry.bestInk };
        }
      }
    }

    return normalized;
  }

  function ensureSaveCleared() {
    if (!isPlainObject(state.save)) {
      state.save = { cleared: {}, lastLevel: null };
      return;
    }
    if (!isPlainObject(state.save.cleared)) {
      state.save.cleared = {};
    }
    if (typeof state.save.lastLevel !== 'string') {
      state.save.lastLevel = null;
    }
  }

  function loadSave() {
    var raw;
    var parsed;

    try {
      raw = window.localStorage.getItem(SAVE_KEY);
      parsed = raw ? JSON.parse(raw) : null;
      state.save = normalizeSave(parsed);
    } catch (err) {
      state.save = { cleared: {}, lastLevel: null };
    }
  }

  function storeSave() {
    try {
      ensureSaveCleared();
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(state.save));
    } catch (err) {
      return false;
    }
    return true;
  }

  function currentLevel() {
    return Levels[state.levelIndex];
  }

  function isCleared(level) {
    return !!(state.save.cleared && state.save.cleared[level.id]);
  }

  function isUnlocked(index) {
    if (index === 0) {
      return true;
    }
    return isCleared(Levels[index - 1]);
  }

  function bestInk(level) {
    var entry = state.save.cleared && state.save.cleared[level.id];
    return entry && typeof entry.bestInk === 'number' ? entry.bestInk : null;
  }

  function blankAssignments(level) {
    var list = [];
    var i;

    for (i = 0; i < level.armSlots; i += 1) {
      list.push({ length: null, speedAbs: null, sign: 1, phase: 0 });
    }
    return list;
  }

  function resetLevelSession(level) {
    var session = {
      assignments: blankAssignments(level),
      trials: level.trials || 3
    };

    sessionState[level.id] = session;
    return session;
  }

  function getLevelSession(level) {
    var session = sessionState[level.id];

    if (!session ||
        !Array.isArray(session.assignments) ||
        session.assignments.length !== level.armSlots ||
        typeof session.trials !== 'number' ||
        session.trials <= 0) {
      // trials 0 のまま退出した場合も、再入場時に分解リセット（うで返却＋3回回復）を適用する
      return resetLevelSession(level);
    }

    return session;
  }

  function syncLevelSession(level) {
    if (!level) {
      return;
    }
    sessionState[level.id] = {
      assignments: state.assignments,
      trials: state.trials
    };
  }

  function openLevel(index) {
    var level = Levels[index];
    var session = getLevelSession(level);
    window.clearTimeout(state.resetTimer);
    state.screen = 'play';
    state.levelIndex = index;
    state.assignments = session.assignments;
    state.trials = session.trials;
    state.picker = null;
    state.hintOpen = false;
    state.message = '';
    state.messageKind = '';
    state.run = null;
    ensureSaveCleared();
    state.save.lastLevel = level.id;
    storeSave();
    render();
  }

  function backToLevels() {
    if (state.screen === 'play' &&
        state.trials <= 0 &&
        state.run &&
        state.run.done &&
        state.run.result &&
        !state.run.result.cleared) {
      resetLevelSession(currentLevel());
    }
    window.clearTimeout(state.resetTimer);
    state.screen = 'select';
    state.run = null;
    state.picker = null;
    state.message = '';
    state.messageKind = '';
    render();
  }

  function assignmentToArm(slot) {
    if (!slot || slot.length == null || slot.speedAbs == null) {
      return null;
    }
    return {
      length: slot.length,
      speed: slot.speedAbs * (slot.sign < 0 ? -1 : 1),
      phase: slot.phase || 0
    };
  }

  function slotIsPartial(slot) {
    return !!slot && ((slot.length == null) !== (slot.speedAbs == null));
  }

  function currentMachine() {
    var arms = [];
    var i;
    var arm;

    for (i = 0; i < state.assignments.length; i += 1) {
      arm = assignmentToArm(state.assignments[i]);
      if (arm) {
        arms.push(arm);
      }
    }
    return { arms: arms };
  }

  function machineStatus() {
    var machine = currentMachine();
    var level = currentLevel();
    var validation;
    var i;

    if (state.run && !state.run.done) {
      return { ok: false, message: 'まわっています' };
    }
    if (state.trials <= 0) {
      return { ok: false, message: 'ためしまわしが ありません' };
    }
    for (i = 0; i < state.assignments.length; i += 1) {
      if (slotIsPartial(state.assignments[i])) {
        return { ok: false, message: '未完成のうでがあります' };
      }
    }
    if (!machine.arms.length) {
      return { ok: false, message: 'うでをえらんでください' };
    }

    validation = Engine.validateMachine(machine, level);
    if (!validation.ok) {
      return { ok: false, message: validation.errors[0] || 'うでを見なおしてください' };
    }
    return { ok: true, message: '' };
  }

  function isRunningActive() {
    return !!(state.run && !state.run.done);
  }

  function countValues(values) {
    var counts = {};
    var i;
    var key;

    for (i = 0; i < values.length; i += 1) {
      key = String(values[i]);
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }

  function usedCount(field, value, exceptIndex) {
    var count = 0;
    var i;
    var slot;

    for (i = 0; i < state.assignments.length; i += 1) {
      if (i === exceptIndex) {
        continue;
      }
      slot = state.assignments[i];
      if (field === 'length' && slot.length === value) {
        count += 1;
      }
      if (field === 'speed' && slot.speedAbs === value) {
        count += 1;
      }
    }
    return count;
  }

  function uniqueSorted(values) {
    var seen = {};
    var result = [];
    var i;

    for (i = 0; i < values.length; i += 1) {
      if (!seen[String(values[i])]) {
        seen[String(values[i])] = true;
        result.push(values[i]);
      }
    }
    result.sort(function (a, b) { return a - b; });
    return result;
  }

  function choosePickerValue(value) {
    var picker = state.picker;
    var slot;

    if (!picker) {
      return;
    }
    slot = state.assignments[picker.slot];
    if (picker.field === 'length') {
      slot.length = value;
    } else if (picker.field === 'speed') {
      slot.speedAbs = value;
    } else if (picker.field === 'phase') {
      slot.phase = value;
    }
    state.picker = null;
    state.message = '';
    state.messageKind = '';
    render();
  }

  function clearSlot(index) {
    state.assignments[index] = { length: null, speedAbs: null, sign: 1, phase: 0 };
    state.picker = null;
    state.message = '';
    state.messageKind = '';
    render();
  }

  function toggleSign(index) {
    var slot = state.assignments[index];
    slot.sign = slot.sign < 0 ? 1 : -1;
    state.message = '';
    state.messageKind = '';
    render();
  }

  function openPicker(index, field) {
    state.picker = { slot: index, field: field };
    render();
  }

  function failMessage(reason) {
    if (reason === 'order') {
      return 'じゅんばんがちがう！';
    }
    if (reason === 'ink') {
      return 'インクぎれ…';
    }
    return 'ひとまわりしたけど、とどかなかった';
  }

  function traceInkData(trace) {
    var cumulative = [0];
    var i;
    var dx;
    var dy;

    for (i = 1; i < trace.length; i += 1) {
      dx = trace[i].x - trace[i - 1].x;
      dy = trace[i].y - trace[i - 1].y;
      cumulative.push(cumulative[i - 1] + Math.sqrt(dx * dx + dy * dy));
    }
    return cumulative;
  }

  function startRun() {
    var status = machineStatus();
    var machine;
    var level;
    var result;
    var tEnd;

    if (!status.ok) {
      state.message = status.message;
      state.messageKind = 'error';
      render();
      return;
    }

    machine = currentMachine();
    level = currentLevel();
    result = Engine.simulate(machine, level);
    state.trials -= 1;
    syncLevelSession(level);
    tEnd = result.trace.length ? result.trace[result.trace.length - 1].t : 0;

    state.run = {
      machine: machine,
      result: result,
      inkData: traceInkData(result.trace),
      startedAt: performance.now(),
      speed: 1,
      duration: Math.max(550, 6000 * (tEnd / TAU)),
      tEnd: tEnd,
      done: false,
      finalMessageShown: false
    };
    state.message = '盤面をタップすると 3倍速';
    state.messageKind = '';
    state.picker = null;
    render();
  }

  function finishRun() {
    var run = state.run;
    var level = currentLevel();
    var entry;

    if (!run || run.done) {
      return;
    }
    run.done = true;

    if (run.result.cleared) {
      ensureSaveCleared();
      entry = isPlainObject(state.save.cleared[level.id]) ? state.save.cleared[level.id] : {};
      if (typeof entry.bestInk !== 'number' || !isFinite(entry.bestInk) || run.result.inkUsed < entry.bestInk) {
        entry.bestInk = run.result.inkUsed;
      }
      state.save.cleared[level.id] = entry;
      state.save.lastLevel = level.id;
      storeSave();
      delete sessionState[level.id];
      state.message = 'クリア！ つかったインク ' + fmt(run.result.inkUsed);
      if (level.id === 'L13') {
        state.message += '　' + SPECIAL_L13;
      }
      state.messageKind = 'clear';
    } else {
      state.message = failMessage(run.result.failReason);
      state.messageKind = 'error';
      if (state.trials <= 0) {
        scheduleTrialReset();
      }
    }
    render();
  }

  function scheduleTrialReset() {
    var level;
    var session;

    window.clearTimeout(state.resetTimer);
    state.message = state.message + '　ためしまわしが なくなった。うでが ほどけた。';
    state.resetTimer = window.setTimeout(function () {
      if (state.screen !== 'play' || (state.run && state.run.result && state.run.result.cleared)) {
        return;
      }
      level = currentLevel();
      session = resetLevelSession(level);
      state.assignments = session.assignments;
      state.trials = session.trials;
      state.run = null;
      state.message = 'うでを組みなおそう';
      state.messageKind = '';
      render();
    }, 1300);
  }

  function toggleRunSpeed() {
    var run = state.run;
    var now;
    var elapsed;
    var nextSpeed;

    if (!run || run.done) {
      return;
    }
    now = performance.now();
    elapsed = (now - run.startedAt) * run.speed;
    nextSpeed = run.speed === 1 ? 3 : 1;
    run.startedAt = now - elapsed / nextSpeed;
    run.speed = nextSpeed;
    state.message = nextSpeed === 3 ? '3倍速' : '通常速度';
    state.messageKind = '';
    updateMessageOnly();
  }

  function updateMessageOnly() {
    var el = $('.message');
    if (el) {
      el.className = 'message' + (state.messageKind ? ' is-' + state.messageKind : '');
      el.textContent = state.message || '';
    }
  }

  function nextLevel() {
    if (state.levelIndex + 1 < Levels.length) {
      openLevel(state.levelIndex + 1);
    } else {
      backToLevels();
    }
  }

  function render() {
    clear(app);
    inkEls = null;
    if (state.screen === 'play') {
      renderPlay();
    } else {
      renderSelect();
    }
  }

  function renderSelect() {
    var screen = make('section', 'screen select-screen');
    var titleBlock = make('div', 'title-block');
    var title = make('h1', 'game-title', 'めぐり');
    var subtitle = make('p', 'subtitle', 'まわる うでの うえの、まわる うで');
    var grid = make('div', 'level-grid');
    var i;

    titleBlock.appendChild(title);
    titleBlock.appendChild(subtitle);
    screen.appendChild(titleBlock);

    for (i = 0; i < Levels.length; i += 1) {
      grid.appendChild(levelCard(i));
    }
    screen.appendChild(grid);
    app.appendChild(screen);
  }

  function levelCard(index) {
    var level = Levels[index];
    var button = make('button', 'level-card');
    var id = make('span', 'level-id', level.id);
    var name = make('span', 'level-name', level.title);
    var status = make('span', 'level-state');
    var best = bestInk(level);

    button.type = 'button';
    button.disabled = !isUnlocked(index);
    if (button.disabled) {
      status.textContent = 'ロック';
    } else if (best != null) {
      status.textContent = '★ ベスト ' + fmt(best);
    } else {
      status.textContent = 'あそぶ';
    }
    button.appendChild(id);
    button.appendChild(name);
    button.appendChild(status);
    button.addEventListener('click', function () {
      openLevel(index);
    });
    return button;
  }

  function renderPlay() {
    var level = currentLevel();
    var screen = make('section', 'screen play-screen');
    var header = make('header', 'play-header');
    var back = make('button', 'icon-button', '←');
    var heading = make('div', 'level-heading');
    var title = make('h1', null, level.id + ' ' + level.title);
    var teach = make('p', 'teach', level.teach);
    var trials = make('div', 'trials');
    var boardWrap = make('div', 'board-wrap');
    var panel = make('section', 'control-panel');

    back.type = 'button';
    back.setAttribute('aria-label', 'もどる');
    back.title = 'もどる';
    back.addEventListener('click', backToLevels);
    heading.appendChild(title);
    heading.appendChild(teach);
    trials.innerHTML = 'のこり ためしまわし <span class="trial-dots">' + trialDots() + '</span>';
    header.appendChild(back);
    header.appendChild(heading);
    header.appendChild(trials);

    canvas = make('canvas', 'board');
    canvas.setAttribute('aria-label', 'めぐりの盤面');
    canvas.addEventListener('pointerdown', toggleRunSpeed);
    boardWrap.appendChild(canvas);

    panel.appendChild(renderSlots());
    if (state.picker) {
      panel.appendChild(renderPicker());
    }
    panel.appendChild(renderMeter());
    panel.appendChild(renderActions());
    if (state.hintOpen) {
      panel.appendChild(make('div', 'hint', level.hint || ''));
    }

    screen.appendChild(header);
    screen.appendChild(boardWrap);
    screen.appendChild(panel);
    app.appendChild(screen);

    ctx = canvas.getContext('2d');
    resizeCanvas();
    updateInkMeter(displayInkValue(), level.inkLimit);
  }

  function trialDots() {
    var dots = '';
    var i;
    for (i = 0; i < state.trials; i += 1) {
      dots += '●';
    }
    if (!dots) {
      dots = 'なし';
    }
    return dots;
  }

  function renderSlots() {
    var wrap = make('div', 'slots');
    var i;

    for (i = 0; i < state.assignments.length; i += 1) {
      wrap.appendChild(renderSlot(i));
    }
    return wrap;
  }

  function renderSlot(index) {
    var level = currentLevel();
    var slot = state.assignments[index];
    var row = make('div', 'slot');
    var label = make('div', 'slot-label', 'うで' + (index + 1));
    var chips = make('div', 'chip-row');
    var lengthChip = chip('ながさ ' + (slot.length == null ? '-' : slot.length), slot.length != null);
    var speedChip = chip('はやさ ' + (slot.speedAbs == null ? '-' : slot.speedAbs), slot.speedAbs != null);
    var signChip = chip(slot.sign < 0 ? '− みぎ' : '＋ ひだり', true);
    var phaseChip;

    lengthChip.disabled = isRunningActive();
    speedChip.disabled = isRunningActive();
    signChip.disabled = isRunningActive();
    lengthChip.addEventListener('click', function () { openPicker(index, 'length'); });
    speedChip.addEventListener('click', function () { openPicker(index, 'speed'); });
    signChip.addEventListener('click', function () { toggleSign(index); });
    chips.appendChild(lengthChip);
    chips.appendChild(speedChip);
    chips.appendChild(signChip);

    if (level.allowPhase) {
      phaseChip = chip('むき ' + phaseLabel(slot.phase || 0), true);
      phaseChip.disabled = isRunningActive();
      phaseChip.addEventListener('click', function () { openPicker(index, 'phase'); });
      chips.appendChild(phaseChip);
    }

    row.appendChild(label);
    row.appendChild(chips);
    return row;
  }

  function chip(label, isSet) {
    var button = make('button', 'chip' + (isSet ? ' is-set' : ''), label);
    button.type = 'button';
    return button;
  }

  function phaseLabel(phase) {
    return String((phase || 0) * 90) + '°';
  }

  function renderPicker() {
    var picker = state.picker;
    var level = currentLevel();
    var box = make('div', 'picker');
    var title = make('p', 'picker-title', 'うで' + (picker.slot + 1) + 'の' + pickerFieldLabel(picker.field));
    var options = make('div', 'picker-options');
    var values;
    var counts;
    var i;
    var value;
    var option;
    var used;
    var available;

    box.appendChild(title);
    if (picker.field === 'phase') {
      values = [0, 1, 2, 3];
      for (i = 0; i < values.length; i += 1) {
        value = values[i];
        option = make('button', 'picker-option', phaseLabel(value));
        option.type = 'button';
        option.addEventListener('click', pickerHandler(value));
        options.appendChild(option);
      }
    } else {
      values = uniqueSorted(picker.field === 'length' ? level.inventory.lengths : level.inventory.speeds);
      counts = countValues(picker.field === 'length' ? level.inventory.lengths : level.inventory.speeds);
      for (i = 0; i < values.length; i += 1) {
        value = values[i];
        used = usedCount(picker.field, value, picker.slot);
        available = (counts[String(value)] || 0) - used;
        option = make('button', 'picker-option', String(value) + stockLabel(counts[String(value)] || 0));
        option.type = 'button';
        option.disabled = available <= 0;
        if (option.disabled) {
          option.textContent += ' 使用中';
        }
        option.addEventListener('click', pickerHandler(value));
        options.appendChild(option);
      }
    }
    box.appendChild(options);
    box.appendChild(clearSlotButton(picker.slot));
    return box;
  }

  function pickerFieldLabel(field) {
    if (field === 'length') {
      return 'ながさ';
    }
    if (field === 'speed') {
      return 'はやさ';
    }
    return 'むき';
  }

  function stockLabel(count) {
    return count > 1 ? ' ×' + count : '';
  }

  function pickerHandler(value) {
    return function () {
      choosePickerValue(value);
    };
  }

  function clearSlotButton(index) {
    var button = make('button', 'secondary-button', 'このうでを解除');
    button.type = 'button';
    button.addEventListener('click', function () {
      clearSlot(index);
    });
    return button;
  }

  function renderMeter() {
    var level = currentLevel();
    var meter = make('div', 'meter');
    var label = make('div', 'meter-label', 'インク');
    var value = make('div', 'meter-value');
    var bar = make('div', 'meter-bar');
    var fill = make('div', 'meter-fill');

    bar.appendChild(fill);
    meter.appendChild(label);
    meter.appendChild(value);
    meter.appendChild(bar);
    inkEls = { value: value, fill: fill };
    updateInkMeter(displayInkValue(), level.inkLimit);
    return meter;
  }

  function displayInkValue() {
    var run = state.run;
    if (!run) {
      return 0;
    }
    if (run.done) {
      return run.result.inkUsed;
    }
    return sampledRun(run).ink;
  }

  function renderActions() {
    var wrap = make('div');
    var actions = make('div', 'actions');
    var status = machineStatus();
    var runButton = make('button', 'primary-button', 'まわす');
    var hintButton = make('button', 'secondary-button', state.hintOpen ? 'ヒントをかくす' : 'ヒント');
    var message = make('div', 'message' + (state.messageKind ? ' is-' + state.messageKind : ''), state.message || status.message);
    var next;

    runButton.type = 'button';
    runButton.disabled = !status.ok;
    runButton.addEventListener('click', startRun);
    hintButton.type = 'button';
    hintButton.addEventListener('click', function () {
      state.hintOpen = !state.hintOpen;
      render();
    });

    actions.appendChild(runButton);
    actions.appendChild(hintButton);
    if (state.run && state.run.done && state.run.result.cleared) {
      next = make('button', 'secondary-button', state.levelIndex + 1 < Levels.length ? 'つぎへ' : 'レベルへ');
      next.type = 'button';
      next.addEventListener('click', nextLevel);
      actions.appendChild(next);
    }
    wrap.appendChild(actions);
    wrap.appendChild(message);
    return wrap;
  }

  function updateInkMeter(value, limit) {
    var percent;
    if (!inkEls) {
      return;
    }
    percent = limit > 0 ? clamp(value / limit, 0, 1) * 100 : 0;
    inkEls.value.textContent = fmt(value) + ' / ' + fmt(limit);
    inkEls.fill.style.width = percent + '%';
  }

  function resizeCanvas() {
    var rect;
    var size;
    var dpr;

    if (!canvas) {
      return;
    }
    rect = canvas.getBoundingClientRect();
    size = Math.max(1, Math.floor(Math.min(rect.width || 1, rect.height || rect.width || 1)));
    dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(size * dpr) || canvas.height !== Math.floor(size * dpr)) {
      canvas.width = Math.floor(size * dpr);
      canvas.height = Math.floor(size * dpr);
    }
  }

  function boardHalfWidth(level) {
    var lengths = (level.inventory.lengths || []).slice();
    var armTotal = 0;
    var starMax = 0;
    var slots = level.armSlots || 0;
    var i;
    var star;
    var centerDist;

    lengths.sort(function (a, b) { return b - a; });
    for (i = 0; i < Math.min(slots, lengths.length); i += 1) {
      armTotal += lengths[i];
    }
    for (i = 0; i < level.stars.length; i += 1) {
      star = level.stars[i];
      if (star.orbit) {
        centerDist = Math.sqrt(star.orbit.cx * star.orbit.cx + star.orbit.cy * star.orbit.cy) + star.orbit.radius;
      } else {
        centerDist = Math.sqrt(star.x * star.x + star.y * star.y);
      }
      if (centerDist > starMax) {
        starMax = centerDist;
      }
    }
    return Math.max(armTotal, starMax) + 0.5;
  }

  function boardTransform(level) {
    var pixelW = canvas.width;
    var pixelH = canvas.height;
    var size = Math.min(pixelW, pixelH);
    var half = boardHalfWidth(level);
    var pad = Math.max(22, size * 0.055);
    var scale = (size - pad * 2) / (half * 2);
    return {
      size: size,
      cx: pixelW / 2,
      cy: pixelH / 2,
      scale: scale,
      half: half
    };
  }

  function toScreen(point, tx) {
    return {
      x: tx.cx + point.x * tx.scale,
      y: tx.cy - point.y * tx.scale
    };
  }

  function clearBoard(tx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = colors.board;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawGrid(tx);
  }

  function drawGrid(tx) {
    var step = tx.scale;
    var max = Math.ceil(tx.half);
    var i;
    var a;
    var b;

    ctx.save();
    ctx.lineWidth = Math.max(1, canvas.width / 800);
    ctx.strokeStyle = colors.line;
    ctx.globalAlpha = 0.34;
    for (i = -max; i <= max; i += 1) {
      a = toScreen({ x: i, y: -max }, tx);
      b = toScreen({ x: i, y: max }, tx);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      a = toScreen({ x: -max, y: i }, tx);
      b = toScreen({ x: max, y: i }, tx);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = colors.muted;
    ctx.beginPath();
    a = toScreen({ x: -max, y: 0 }, tx);
    b = toScreen({ x: max, y: 0 }, tx);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    a = toScreen({ x: 0, y: -max }, tx);
    b = toScreen({ x: 0, y: max }, tx);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
    if (step <= 0) {
      return;
    }
  }

  function previewT(now) {
    return (now / 2600) % TAU;
  }

  function currentDrawT(now) {
    var run = state.run;
    var sample;

    if (run) {
      sample = sampledRun(run, now);
      return sample.t;
    }
    return previewT(now);
  }

  function sampledRun(run, now) {
    var currentNow = now == null ? performance.now() : now;
    var elapsed;
    var progress;
    var targetT;
    var sample;
    var ink;

    if (run.done) {
      targetT = run.tEnd;
    } else {
      elapsed = (currentNow - run.startedAt) * run.speed;
      progress = run.duration > 0 ? clamp(elapsed / run.duration, 0, 1) : 1;
      targetT = run.tEnd * progress;
      if (progress >= 1) {
        window.setTimeout(finishRun, 0);
      }
    }
    sample = sampleTraceAt(run.result.trace, targetT);
    ink = sampleInkAt(run.result.trace, run.inkData, targetT);
    return { t: targetT, point: sample, ink: ink };
  }

  function sampleTraceAt(trace, t) {
    var idx = traceIndexAt(trace, t);
    var a;
    var b;
    var span;
    var ratio;

    if (!trace.length) {
      return { x: 0, y: 0, t: 0 };
    }
    if (idx >= trace.length - 1) {
      return trace[trace.length - 1];
    }
    a = trace[idx];
    b = trace[idx + 1];
    span = b.t - a.t;
    ratio = span > 0 ? clamp((t - a.t) / span, 0, 1) : 0;
    return {
      x: a.x + (b.x - a.x) * ratio,
      y: a.y + (b.y - a.y) * ratio,
      t: t
    };
  }

  function sampleInkAt(trace, inkData, t) {
    var idx = traceIndexAt(trace, t);
    var a;
    var b;
    var span;
    var ratio;

    if (!trace.length || !inkData.length) {
      return 0;
    }
    if (idx >= trace.length - 1) {
      return inkData[inkData.length - 1];
    }
    a = trace[idx];
    b = trace[idx + 1];
    span = b.t - a.t;
    ratio = span > 0 ? clamp((t - a.t) / span, 0, 1) : 0;
    return inkData[idx] + (inkData[idx + 1] - inkData[idx]) * ratio;
  }

  function traceIndexAt(trace, t) {
    var lo = 0;
    var hi = trace.length - 1;
    var mid;

    if (!trace.length || t <= trace[0].t) {
      return 0;
    }
    if (t >= trace[trace.length - 1].t) {
      return trace.length - 1;
    }
    while (lo <= hi) {
      mid = Math.floor((lo + hi) / 2);
      if (trace[mid].t <= t && trace[mid + 1] && trace[mid + 1].t >= t) {
        return mid;
      }
      if (trace[mid].t < t) {
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return Math.max(0, Math.min(trace.length - 1, lo));
  }

  function drawFrame(now) {
    var level;
    var tx;
    var t;
    var runSample;

    if (state.screen === 'play' && canvas && ctx) {
      resizeCanvas();
      level = currentLevel();
      tx = boardTransform(level);
      t = currentDrawT(now);
      clearBoard(tx);
      drawOrbits(level, tx);
      if (state.run) {
        runSample = sampledRun(state.run, now);
        t = runSample.t;
        drawTrace(state.run.result.trace, tx, t, state.run.done && state.run.result.cleared);
        updateInkMeter(runSample.ink, level.inkLimit);
      }
      drawArms(state.run ? state.run.machine : currentMachine(), tx, state.run ? t : 0);
      drawStars(level, tx, state.run ? t : previewT(now));
    }
    animationId = window.requestAnimationFrame(drawFrame);
  }

  function drawOrbits(level, tx) {
    var i;
    var star;
    var center;

    ctx.save();
    ctx.strokeStyle = colors.muted;
    ctx.lineWidth = Math.max(1, canvas.width / 540);
    ctx.globalAlpha = 0.3;
    for (i = 0; i < level.stars.length; i += 1) {
      star = level.stars[i];
      if (star.orbit) {
        center = toScreen({ x: star.orbit.cx, y: star.orbit.cy }, tx);
        ctx.beginPath();
        ctx.arc(center.x, center.y, star.orbit.radius * tx.scale, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTrace(trace, tx, uptoT, glow) {
    var idx;
    var i;
    var p;
    var end;

    if (!trace || trace.length < 2) {
      return;
    }
    idx = traceIndexAt(trace, uptoT);
    end = sampleTraceAt(trace, uptoT);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = Math.max(2, canvas.width / 210);
    if (glow) {
      ctx.shadowBlur = canvas.width / 38;
      ctx.shadowColor = colors.ink;
      ctx.lineWidth = Math.max(3, canvas.width / 170);
    }
    ctx.beginPath();
    p = toScreen(trace[0], tx);
    ctx.moveTo(p.x, p.y);
    for (i = 1; i <= idx; i += 1) {
      p = toScreen(trace[i], tx);
      ctx.lineTo(p.x, p.y);
    }
    if (idx < trace.length - 1) {
      p = toScreen(end, tx);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawArms(machine, tx, t) {
    var joints;
    var i;
    var p;
    var q;

    if (!machine.arms.length) {
      drawOrigin(tx);
      return;
    }
    joints = Engine.armJoints(machine, t);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colors.arm;
    ctx.lineWidth = Math.max(4, canvas.width / 150);
    ctx.beginPath();
    p = toScreen(joints[0], tx);
    ctx.moveTo(p.x, p.y);
    for (i = 1; i < joints.length; i += 1) {
      p = toScreen(joints[i], tx);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    for (i = 0; i < joints.length; i += 1) {
      q = toScreen(joints[i], tx);
      ctx.beginPath();
      ctx.fillStyle = i === joints.length - 1 ? colors.pen : colors.joint;
      ctx.strokeStyle = i === joints.length - 1 ? colors.pen : colors.arm;
      ctx.lineWidth = Math.max(1, canvas.width / 420);
      ctx.arc(q.x, q.y, i === joints.length - 1 ? 5.5 : 4.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawOrigin(tx) {
    var p = toScreen({ x: 0, y: 0 }, tx);
    ctx.save();
    ctx.fillStyle = colors.arm;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawStars(level, tx, t) {
    var hit = hitMapAt(t);
    var i;
    var star;
    var p;
    var center;
    var targetRadius;

    for (i = 0; i < level.stars.length; i += 1) {
      star = level.stars[i];
      p = Engine.starPosition(star, t);
      center = toScreen(p, tx);
      targetRadius = Math.max(0, (star.r || 0) * tx.scale);
      drawStarBadge(center, i + 1, !!hit[i + 1]);
      drawStarTarget(center, targetRadius, !!hit[i + 1]);
    }
  }

  function hitMapAt(t) {
    var hit = {};
    var events;
    var i;

    if (!state.run) {
      return hit;
    }
    events = state.run.result.starEvents || [];
    for (i = 0; i < events.length; i += 1) {
      if (events[i].t <= t + 1e-9 || state.run.done) {
        hit[events[i].star] = true;
      }
    }
    return hit;
  }

  function drawStarTarget(center, radius, hit) {
    var dpr = canvasPixelRatio();
    var cssRadius = dpr > 0 ? radius / dpr : radius;
    var cross = 5 * dpr;
    var dot = Math.max(1.2 * dpr, canvas.width / 900);

    ctx.save();
    ctx.strokeStyle = hit ? colors.starHit : colors.accent;
    ctx.fillStyle = hit ? colors.starHit : colors.accent;
    ctx.globalAlpha = hit ? 0.95 : 0.66;
    ctx.lineWidth = Math.max(1 * dpr, canvas.width / 850);
    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(0.01, radius), 0, TAU);
    ctx.stroke();

    if (cssRadius < 5) {
      ctx.globalAlpha = hit ? 1 : 0.82;
      ctx.beginPath();
      ctx.arc(center.x, center.y, dot, 0, TAU);
      ctx.fill();
      ctx.lineWidth = Math.max(0.75 * dpr, canvas.width / 1100);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(center.x - cross, center.y);
      ctx.lineTo(center.x + cross, center.y);
      ctx.moveTo(center.x, center.y - cross);
      ctx.lineTo(center.x, center.y + cross);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawStarBadge(center, number, hit) {
    var dpr = canvasPixelRatio();
    var r = 7 * dpr;
    var badgeR = 6.5 * dpr;
    var badgeX = center.x + r * 0.72;
    var badgeY = center.y - r * 0.72;

    ctx.save();
    if (hit) {
      ctx.shadowBlur = r * 2.2;
      ctx.shadowColor = colors.starHit;
    }
    ctx.globalAlpha = hit ? 1 : 0.58;
    ctx.fillStyle = hit ? colors.starHit : colors.star;
    ctx.strokeStyle = hit ? colors.starHit : colors.muted;
    ctx.lineWidth = Math.max(0.75 * dpr, canvas.width / 900);
    starPath(center.x, center.y, r, r * 0.48);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = colors.panel;
    ctx.strokeStyle = hit ? colors.starHit : colors.star;
    ctx.arc(badgeX, badgeY, badgeR, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = colors.fg;
    ctx.font = Math.max(10 * dpr, badgeR * 1.15) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), badgeX, badgeY + 0.5);

    if (hit) {
      ctx.strokeStyle = colors.starHit;
      ctx.lineWidth = Math.max(2 * dpr, canvas.width / 260);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(center.x - r * 0.9, center.y + r * 0.25);
      ctx.lineTo(center.x - r * 0.35, center.y + r * 0.78);
      ctx.lineTo(center.x + r * 0.92, center.y - r * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }

  function canvasPixelRatio() {
    var rect = canvas.getBoundingClientRect();
    if (rect.width > 0) {
      return canvas.width / rect.width;
    }
    return window.devicePixelRatio || 1;
  }

  function starPath(x, y, outer, inner) {
    var i;
    var angle = -Math.PI / 2;
    ctx.beginPath();
    for (i = 0; i < 10; i += 1) {
      ctx.lineTo(
        x + Math.cos(angle) * (i % 2 === 0 ? outer : inner),
        y + Math.sin(angle) * (i % 2 === 0 ? outer : inner)
      );
      angle += Math.PI / 5;
    }
    ctx.closePath();
  }

  function init() {
    app = document.getElementById('app');
    Engine = window.MeguriEngine;
    Levels = window.MEGURI_LEVELS;
    if (!app || !Engine || !Levels) {
      return;
    }
    refreshColors();
    loadSave();
    render();
    if (window.matchMedia) {
      if (window.matchMedia('(prefers-color-scheme: dark)').addEventListener) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
          refreshColors();
        });
      } else if (window.matchMedia('(prefers-color-scheme: dark)').addListener) {
        window.matchMedia('(prefers-color-scheme: dark)').addListener(function () {
          refreshColors();
        });
      }
    }
    window.addEventListener('resize', resizeCanvas);
    animationId = window.requestAnimationFrame(drawFrame);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
