var Engine = require('../js/engine.js');
var Levels = require('../js/levels.js');

var EPS = 1e-9;

function formatNumber(value) {
  return Number(value).toFixed(3);
}

function formatPercent(value) {
  return Number(value * 100).toFixed(1) + '%';
}

function formatArms(machine) {
  var arms = machine.arms || [];
  var parts = [];
  var i;
  var arm;

  for (i = 0; i < arms.length; i += 1) {
    arm = arms[i];
    parts.push('(' + arm.length + ',' + arm.speed + ',' + (arm.phase || 0) + ')');
  }

  return '[' + parts.join(',') + ']';
}

function isNumber(value) {
  return typeof value === 'number' && isFinite(value);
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

function hasEnoughInventory(inventory, armSlots) {
  return inventory &&
    inventory.lengths &&
    inventory.speeds &&
    inventory.lengths.length >= armSlots &&
    inventory.speeds.length >= armSlots;
}

function validateStarShape(star, index, errors) {
  var prefix = '星' + (index + 1);
  var orbit;

  if (!star || !isNumber(star.r) || star.r <= 0) {
    errors.push(prefix + 'の r が不正です');
    return;
  }

  if (star.orbit) {
    orbit = star.orbit;
    if (!isNumber(orbit.cx) || !isNumber(orbit.cy) ||
        !isNumber(orbit.radius) || orbit.radius < 0 ||
        !isNumber(orbit.speed) || !isNumber(orbit.phase)) {
      errors.push(prefix + 'の orbit が不正です');
    }
    return;
  }

  if (!isNumber(star.x) || !isNumber(star.y)) {
    errors.push(prefix + 'の座標が不正です');
  }
}

function distance(a, b) {
  var dx = a.x - b.x;
  var dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function validateStarOverlap(level, errors) {
  var stars = level.stars || [];
  var samples = 2048;
  var i;
  var j;
  var s;
  var t;
  var a;
  var b;

  for (i = 0; i < stars.length; i += 1) {
    for (j = i + 1; j < stars.length; j += 1) {
      for (s = 0; s <= samples; s += 1) {
        t = Math.PI * 2 * s / samples;
        a = Engine.starPosition(stars[i], t);
        b = Engine.starPosition(stars[j], t);
        if (distance(a, b) < stars[i].r + stars[j].r - EPS) {
          errors.push('星' + (i + 1) + 'と星' + (j + 1) + 'が重なります');
          s = samples + 1;
        }
      }
    }
  }
}

function validateSchema(level, seenIds) {
  var errors = [];
  var stars = level.stars || [];
  var i;
  var lengthCounts;
  var speedCounts;

  if (!level || typeof level.id !== 'string') {
    errors.push('id がありません');
  } else if (seenIds[level.id]) {
    errors.push('id が重複しています: ' + level.id);
  } else {
    seenIds[level.id] = true;
  }

  if (typeof level.title !== 'string' || !level.title) {
    errors.push('title がありません');
  }
  if (typeof level.teach !== 'string' || !level.teach) {
    errors.push('teach がありません');
  }
  if (typeof level.hint !== 'string' || !level.hint) {
    errors.push('hint がありません');
  }
  if (Math.floor(level.armSlots) !== level.armSlots || level.armSlots < 1 || level.armSlots > 3) {
    errors.push('armSlots が不正です');
  }
  if (!hasEnoughInventory(level.inventory, level.armSlots)) {
    errors.push('在庫がスロット数に足りません');
  }
  if (typeof level.allowPhase !== 'boolean') {
    errors.push('allowPhase が boolean ではありません');
  }
  if (!isNumber(level.inkLimit) || level.inkLimit <= 0) {
    errors.push('inkLimit が不正です');
  }
  if (!Array.isArray(stars) || stars.length < 1) {
    errors.push('stars がありません');
  }
  for (i = 0; i < stars.length; i += 1) {
    validateStarShape(stars[i], i, errors);
  }
  validateStarOverlap(level, errors);
  if (level.trials !== 3) {
    errors.push('trials は 3 にしてください');
  }
  if (!level.solution || !Array.isArray(level.solution.arms)) {
    errors.push('solution がありません');
  }
  if (Math.floor(level.maxSolutions) !== level.maxSolutions || level.maxSolutions < 1) {
    errors.push('maxSolutions が不正です');
  }

  if (level.inventory) {
    lengthCounts = countValues(level.inventory.lengths || []);
    speedCounts = countValues(level.inventory.speeds || []);
    if (!lengthCounts || !speedCounts) {
      errors.push('在庫の形式が不正です');
    }
  }

  return errors;
}

function isHeavyLevel(level) {
  return level.id === 'L13' || level.id === 'L14' || level.id === 'L15';
}

function enumerateSolutions(level) {
  var solutions = [];
  var total = Engine.enumerateMachines(level, function (machine) {
    var coarse;
    var result;

    if (isHeavyLevel(level)) {
      coarse = Engine.simulate(machine, level, { steps: 1024 });
      if (!coarse.cleared) {
        return;
      }
    }

    result = Engine.simulate(machine, level);
    if (result.cleared) {
      solutions.push({ machine: machine, result: result });
    }
  });

  return { total: total, solutions: solutions };
}

function validateIntended(level, errors) {
  var validation = Engine.validateMachine(level.solution, level);
  var result;
  var margin;

  if (!validation.ok) {
    errors.push('想定解が在庫規則に合いません: ' + validation.errors.join(' / '));
    return null;
  }

  result = Engine.simulate(level.solution, level);
  if (!result.cleared) {
    errors.push('想定解がクリアしません: ' + result.failReason);
  }
  if (!result.starEvents.length) {
    errors.push('想定解のヒットがありません');
  } else if (result.starEvents[0].t <= EPS) {
    errors.push('想定解が t=0 で最初の星に触れています');
  }

  if (result.cleared && result.inkUsed > 0) {
    margin = level.inkLimit / result.inkUsed - 1;
    if (margin < 0.08 - 0.0001 || margin > 0.15 + 0.0001) {
      errors.push('inkLimit の余裕が +8〜15% ではありません: ' + formatPercent(margin));
    }
  }

  return result;
}

function hitTimesText(result) {
  var parts = [];
  var i;
  var event;

  if (!result || !result.starEvents) {
    return 'なし';
  }

  for (i = 0; i < result.starEvents.length; i += 1) {
    event = result.starEvents[i];
    parts.push(event.star + '@t=' + formatNumber(event.t));
  }

  return parts.join(', ');
}

function verifyLevel(level, seenIds) {
  var errors = validateSchema(level, seenIds);
  var schemaOk = errors.length === 0;
  var intended = null;
  var enumeration = null;
  var solutionCount;

  if (schemaOk) {
    intended = validateIntended(level, errors);
  }

  if (schemaOk) {
    enumeration = enumerateSolutions(level);
    solutionCount = enumeration.solutions.length;
    if (solutionCount < 1 || solutionCount > level.maxSolutions) {
      errors.push('総当たり解数が範囲外です: ' + solutionCount + ' / max ' + level.maxSolutions);
    }
  }

  return {
    ok: errors.length === 0,
    errors: errors,
    intended: intended,
    enumeration: enumeration
  };
}

function printLevel(level, report) {
  var status = report.ok ? 'OK' : 'NG';
  var intended = report.intended;
  var enumeration = report.enumeration;
  var margin = intended && intended.inkUsed > 0 ? level.inkLimit / intended.inkUsed - 1 : 0;
  var i;

  console.log(level.id + ' ' + level.title + ': ' + status);
  if (intended) {
    console.log('  想定解 inkUsed=' + formatNumber(intended.inkUsed) +
      ' / inkLimit=' + formatNumber(level.inkLimit) +
      ' (余裕 ' + formatPercent(margin) + ')');
    console.log('  ヒット時刻: ' + hitTimesText(intended));
  }
  if (enumeration) {
    console.log('  総当たり: ' + enumeration.total + '台中 ' +
      enumeration.solutions.length + '解 (max ' + level.maxSolutions + ')');
  }
  for (i = 0; i < report.errors.length; i += 1) {
    console.log('  - ' + report.errors[i]);
  }
}

function printSolutions(level) {
  var enumeration = enumerateSolutions(level);
  var solutions = enumeration.solutions;
  var i;
  var item;

  console.log(level.id + ' ' + level.title + ' の解一覧');
  console.log('総当たり: ' + enumeration.total + '台中 ' + solutions.length + '解');
  for (i = 0; i < solutions.length; i += 1) {
    item = solutions[i];
    console.log('  ' + (i + 1) + '. ' + formatArms(item.machine) +
      ' ink=' + formatNumber(item.result.inkUsed) +
      ' hits=' + hitTimesText(item.result));
  }
}

function findLevel(id) {
  var i;

  for (i = 0; i < Levels.length; i += 1) {
    if (Levels[i].id === id) {
      return Levels[i];
    }
  }
  return null;
}

function main() {
  var args = process.argv.slice(2);
  var showSolutions = false;
  var levelId = null;
  var selected = [];
  var seenIds = {};
  var allOk = true;
  var i;
  var level;
  var report;

  if (args[0] === '--solutions') {
    showSolutions = true;
    levelId = args[1] || null;
  } else {
    levelId = args[0] || null;
  }

  if (showSolutions) {
    if (!levelId) {
      console.error('--solutions にはレベルIDが必要です');
      process.exit(1);
    }
    level = findLevel(levelId);
    if (!level) {
      console.error('レベルが見つかりません: ' + levelId);
      process.exit(1);
    }
    printSolutions(level);
    return;
  }

  if (levelId) {
    level = findLevel(levelId);
    if (!level) {
      console.error('レベルが見つかりません: ' + levelId);
      process.exit(1);
    }
    selected.push(level);
  } else {
    selected = Levels;
  }

  for (i = 0; i < selected.length; i += 1) {
    report = verifyLevel(selected[i], seenIds);
    printLevel(selected[i], report);
    if (!report.ok) {
      allOk = false;
    }
  }

  if (allOk) {
    console.log('全体: OK (' + selected.length + 'レベル)');
  } else {
    console.log('全体: NG');
    process.exit(1);
  }
}

main();
