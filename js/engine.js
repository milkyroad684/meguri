var MeguriEngine = (function () {
  var TAU = Math.PI * 2;
  var EPS = 1e-12;

  function phaseOf(arm) {
    return arm.phase == null ? 0 : arm.phase;
  }

  function armVector(arm, t) {
    var angle = arm.speed * t + phaseOf(arm) * Math.PI / 2;
    return {
      x: arm.length * Math.cos(angle),
      y: arm.length * Math.sin(angle)
    };
  }

  function penPosition(machine, t) {
    var arms = machine && machine.arms ? machine.arms : [];
    var x = 0;
    var y = 0;
    var i;
    var v;

    for (i = 0; i < arms.length; i += 1) {
      v = armVector(arms[i], t);
      x += v.x;
      y += v.y;
    }

    return { x: x, y: y };
  }

  function armJoints(machine, t) {
    var arms = machine && machine.arms ? machine.arms : [];
    var joints = [{ x: 0, y: 0 }];
    var x = 0;
    var y = 0;
    var i;
    var v;

    for (i = 0; i < arms.length; i += 1) {
      v = armVector(arms[i], t);
      x += v.x;
      y += v.y;
      joints.push({ x: x, y: y });
    }

    return joints;
  }

  function starPosition(star, t) {
    var orbit;
    var angle;

    if (star && star.orbit) {
      orbit = star.orbit;
      angle = orbit.speed * t + (orbit.phase || 0) * Math.PI / 2;
      return {
        x: orbit.cx + orbit.radius * Math.cos(angle),
        y: orbit.cy + orbit.radius * Math.sin(angle)
      };
    }

    return { x: star.x, y: star.y };
  }

  function distance(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function maxPenSpeed(machine) {
    var arms = machine && machine.arms ? machine.arms : [];
    var total = 0;
    var i;

    for (i = 0; i < arms.length; i += 1) {
      total += Math.abs(arms[i].length * arms[i].speed);
    }

    return total;
  }

  function maxStarSpeed(level) {
    var stars = level && level.stars ? level.stars : [];
    var maxSpeed = 0;
    var i;
    var orbit;
    var speed;

    for (i = 0; i < stars.length; i += 1) {
      if (stars[i].orbit) {
        orbit = stars[i].orbit;
        speed = Math.abs(orbit.radius * orbit.speed);
        if (speed > maxSpeed) {
          maxSpeed = speed;
        }
      }
    }

    return maxSpeed;
  }

  function minStarRadius(level) {
    var stars = level && level.stars ? level.stars : [];
    var minRadius = Infinity;
    var i;

    for (i = 0; i < stars.length; i += 1) {
      if (stars[i].r < minRadius) {
        minRadius = stars[i].r;
      }
    }

    return minRadius;
  }

  function timeSteps(machine, level) {
    var rMin = minStarRadius(level);
    var relativeSpeed = maxPenSpeed(machine) + maxStarSpeed(level);

    if (!isFinite(rMin) || rMin <= 0 || relativeSpeed <= 0) {
      return 2048;
    }

    return Math.max(2048, Math.ceil(TAU * relativeSpeed / (rMin / 2)));
  }

  function makeHitState(starCount) {
    var hit = [];
    var i;

    for (i = 0; i < starCount; i += 1) {
      hit.push(false);
    }

    return hit;
  }

  function processHitsAt(position, t, level, hit, starEvents) {
    var stars = level.stars || [];
    var next = 0;
    var starPos;
    var changed;
    var i;

    while (next < stars.length && hit[next]) {
      next += 1;
    }

    changed = true;
    while (changed && next < stars.length) {
      changed = false;
      starPos = starPosition(stars[next], t);
      if (distance(position, starPos) < stars[next].r) {
        hit[next] = true;
        starEvents.push({ star: next + 1, t: t });
        changed = true;
        while (next < stars.length && hit[next]) {
          next += 1;
        }
      }
    }

    if (next >= stars.length) {
      return { cleared: true, order: false };
    }

    for (i = next + 1; i < stars.length; i += 1) {
      if (!hit[i]) {
        starPos = starPosition(stars[i], t);
        if (distance(position, starPos) < stars[i].r) {
          return { cleared: false, order: true };
        }
      }
    }

    return { cleared: false, order: false };
  }

  function countHit(hit) {
    var count = 0;
    var i;

    for (i = 0; i < hit.length; i += 1) {
      if (hit[i]) {
        count += 1;
      }
    }

    return count;
  }

  function simulate(machine, level, opts) {
    var options = opts || {};
    var steps = options.steps || timeSteps(machine, level);
    var dt = TAU / steps;
    var inkLimit = level.inkLimit == null ? Infinity : level.inkLimit;
    var trace = [];
    var starEvents = [];
    var hit = makeHitState((level.stars || []).length);
    var inkUsed = 0;
    var t = 0;
    var previous = penPosition(machine, t);
    var current;
    var segment;
    var i;
    var state;

    trace.push({ x: previous.x, y: previous.y, t: t });

    state = processHitsAt(previous, t, level, hit, starEvents);
    if (state.cleared) {
      return {
        trace: trace,
        inkUsed: inkUsed,
        starEvents: starEvents,
        hitCount: countHit(hit),
        cleared: true,
        failReason: null
      };
    }
    if (state.order) {
      return {
        trace: trace,
        inkUsed: inkUsed,
        starEvents: starEvents,
        hitCount: countHit(hit),
        cleared: false,
        failReason: 'order'
      };
    }

    for (i = 1; i <= steps; i += 1) {
      t = dt * i;
      current = penPosition(machine, t);
      segment = distance(previous, current);

      if (inkUsed + segment > inkLimit + EPS) {
        return {
          trace: trace,
          inkUsed: inkUsed,
          starEvents: starEvents,
          hitCount: countHit(hit),
          cleared: false,
          failReason: 'ink'
        };
      }

      inkUsed += segment;
      trace.push({ x: current.x, y: current.y, t: t });

      state = processHitsAt(current, t, level, hit, starEvents);
      if (state.cleared) {
        return {
          trace: trace,
          inkUsed: inkUsed,
          starEvents: starEvents,
          hitCount: countHit(hit),
          cleared: true,
          failReason: null
        };
      }
      if (state.order) {
        return {
          trace: trace,
          inkUsed: inkUsed,
          starEvents: starEvents,
          hitCount: countHit(hit),
          cleared: false,
          failReason: 'order'
        };
      }

      previous = current;
    }

    return {
      trace: trace,
      inkUsed: inkUsed,
      starEvents: starEvents,
      hitCount: countHit(hit),
      cleared: false,
      failReason: 'missed'
    };
  }

  function tally(values) {
    var counts = {};
    var i;
    var key;

    for (i = 0; i < values.length; i += 1) {
      key = String(values[i]);
      counts[key] = (counts[key] || 0) + 1;
    }

    return counts;
  }

  function useCount(counts, value) {
    var key = String(value);

    if (!counts[key]) {
      return false;
    }
    counts[key] -= 1;
    return true;
  }

  function validateMachine(machine, level) {
    var errors = [];
    var arms = machine && machine.arms;
    var lengthCounts;
    var speedCounts;
    var phase;
    var i;
    var arm;

    if (!level || !level.inventory) {
      return { ok: false, errors: ['レベルの在庫がありません'] };
    }

    if (!arms || !arms.length) {
      return { ok: false, errors: ['うでを1本以上えらんでください'] };
    }

    if (arms.length > level.armSlots) {
      errors.push('うでの本数がスロット数を超えています');
    }

    lengthCounts = tally(level.inventory.lengths || []);
    speedCounts = tally(level.inventory.speeds || []);

    for (i = 0; i < arms.length; i += 1) {
      arm = arms[i];
      phase = phaseOf(arm);

      if (!arm || arm.length == null || arm.speed == null) {
        errors.push('うで' + (i + 1) + 'が未完成です');
        continue;
      }
      if (Math.floor(arm.length) !== arm.length || arm.length <= 0) {
        errors.push('うで' + (i + 1) + 'のながさが不正です');
      }
      if (Math.floor(arm.speed) !== arm.speed || arm.speed === 0) {
        errors.push('うで' + (i + 1) + 'のはやさが不正です');
      }
      if (Math.floor(phase) !== phase || phase < 0 || phase > 3) {
        errors.push('うで' + (i + 1) + 'のむきが不正です');
      }
      if (!level.allowPhase && phase !== 0) {
        errors.push('このレベルではむきを変えられません');
      }
      if (!useCount(lengthCounts, arm.length)) {
        errors.push('ながさ ' + arm.length + ' の在庫が足りません');
      }
      if (!useCount(speedCounts, Math.abs(arm.speed))) {
        errors.push('はやさ ' + Math.abs(arm.speed) + ' の在庫が足りません');
      }
    }

    return { ok: errors.length === 0, errors: errors };
  }

  function tupleKey(arm) {
    return arm.length + ',' + arm.speed + ',' + phaseOf(arm);
  }

  function machineKey(arms) {
    var parts = [];
    var i;

    for (i = 0; i < arms.length; i += 1) {
      parts.push(tupleKey(arms[i]));
    }
    parts.sort();
    return parts.join('|');
  }

  function cloneArmsSorted(arms) {
    var cloned = [];
    var i;

    for (i = 0; i < arms.length; i += 1) {
      cloned.push({
        length: arms[i].length,
        speed: arms[i].speed,
        phase: phaseOf(arms[i])
      });
    }
    cloned.sort(function (a, b) {
      if (a.length !== b.length) {
        return a.length - b.length;
      }
      if (a.speed !== b.speed) {
        return a.speed - b.speed;
      }
      return phaseOf(a) - phaseOf(b);
    });
    return cloned;
  }

  function enumerateMachines(level, fn) {
    var lengths = (level.inventory && level.inventory.lengths) || [];
    var speeds = (level.inventory && level.inventory.speeds) || [];
    var maxArms = Math.min(level.armSlots || 0, lengths.length, speeds.length);
    var phases = level.allowPhase ? [0, 1, 2, 3] : [0];
    var seen = {};
    var count = 0;

    function visit(targetCount, arms, usedLengths, usedSpeeds) {
      var key;
      var machine;
      var li;
      var si;
      var signIndex;
      var phaseIndex;
      var speed;
      var signs = [-1, 1];

      if (arms.length === targetCount) {
        key = machineKey(arms);
        if (!seen[key]) {
          seen[key] = true;
          count += 1;
          machine = { arms: cloneArmsSorted(arms) };
          fn(machine);
        }
        return;
      }

      for (li = 0; li < lengths.length; li += 1) {
        if (usedLengths[li]) {
          continue;
        }
        usedLengths[li] = true;
        for (si = 0; si < speeds.length; si += 1) {
          if (usedSpeeds[si]) {
            continue;
          }
          usedSpeeds[si] = true;
          for (signIndex = 0; signIndex < signs.length; signIndex += 1) {
            speed = speeds[si] * signs[signIndex];
            for (phaseIndex = 0; phaseIndex < phases.length; phaseIndex += 1) {
              arms.push({
                length: lengths[li],
                speed: speed,
                phase: phases[phaseIndex]
              });
              visit(targetCount, arms, usedLengths, usedSpeeds);
              arms.pop();
            }
          }
          usedSpeeds[si] = false;
        }
        usedLengths[li] = false;
      }
    }

    var target;

    for (target = 1; target <= maxArms; target += 1) {
      visit(target, [], [], []);
    }

    return count;
  }

  return {
    penPosition: penPosition,
    armJoints: armJoints,
    starPosition: starPosition,
    maxPenSpeed: maxPenSpeed,
    timeSteps: timeSteps,
    simulate: simulate,
    validateMachine: validateMachine,
    enumerateMachines: enumerateMachines
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MeguriEngine;
}
