var EngineRef = (typeof MeguriEngine !== 'undefined') ? MeguriEngine : require('./engine.js');

var MEGURI_LEVELS = (function () {
  var TAU = Math.PI * 2;
  var R = 0.25;
  var SMALL_R = 0.2;

  function machine(arms) {
    return { arms: arms };
  }

  function starAt(arms, t, radius) {
    var p = EngineRef.penPosition(machine(arms), t);
    return { x: p.x, y: p.y, r: radius };
  }

  function fixedStar(x, y, radius) {
    return { x: x, y: y, r: radius };
  }

  function orbitStar(cx, cy, radius, speed, phase, hitRadius) {
    return {
      orbit: {
        cx: cx,
        cy: cy,
        radius: radius,
        speed: speed,
        phase: phase
      },
      r: hitRadius
    };
  }

  var L01 = [{ length: 3, speed: 1, phase: 0 }];
  var L02 = [{ length: 2, speed: -1, phase: 0 }];
  var L03 = [{ length: 3, speed: 1, phase: 0 }];
  var L04 = [
    { length: 2, speed: 1, phase: 0 },
    { length: 1, speed: -2, phase: 0 }
  ];
  var L05 = [
    { length: 2, speed: 1, phase: 0 },
    { length: 1, speed: -3, phase: 0 }
  ];
  var L06 = [
    { length: 1, speed: 1, phase: 0 },
    { length: 3, speed: -2, phase: 0 }
  ];
  var L07 = [
    { length: 2, speed: 2, phase: 0 },
    { length: 1, speed: -3, phase: 0 }
  ];
  var L08 = [
    { length: 2, speed: 1, phase: 1 },
    { length: 1, speed: -2, phase: 1 }
  ];
  var L09 = [
    { length: 2, speed: 1, phase: 1 },
    { length: 1, speed: -2, phase: 2 }
  ];
  var L10 = [
    { length: 2, speed: 1, phase: 1 },
    { length: 1, speed: -2, phase: 2 }
  ];
  var L11 = [
    { length: 2, speed: 2, phase: 0 },
    { length: 3, speed: 1, phase: 3 }
  ];
  var L12 = [
    { length: 1, speed: 3, phase: 0 },
    { length: 3, speed: 1, phase: 1 }
  ];
  var L13 = [
    { length: 3, speed: 1, phase: 2 },
    { length: 1, speed: 1, phase: 0 },
    { length: 1, speed: 2, phase: 0 }
  ];
  var L14 = [
    { length: 2, speed: 1, phase: 0 },
    { length: 1, speed: -2, phase: 0 },
    { length: 1, speed: 3, phase: 0 }
  ];
  var L15 = [
    { length: 1, speed: 2, phase: 0 },
    { length: 2, speed: 1, phase: 2 },
    { length: 1, speed: 3, phase: 0 }
  ];

  // inkLimit は検証時の想定解 inkUsed に約12%の余裕を足して調整。
  return [
    {
      id: 'L01',
      title: 'まんまる',
      teach: 'うでのながさが、円のおおきさ',
      hint: 'ながいうでを1本だけつかうと、大きい円になります。',
      armSlots: 1,
      inventory: { lengths: [2, 3], speeds: [1] },
      allowPhase: false,
      inkLimit: 5,
      stars: [starAt(L01, Math.PI / 2, R)],
      trials: 3,
      solution: machine(L01),
      maxSolutions: 4
    },
    {
      id: 'L02',
      title: 'ふたつぼし',
      teach: 'はやさのマイナスは、ぎゃくまわり',
      hint: 'みぎまわりなら、下のほしを先に通れます。',
      armSlots: 1,
      inventory: { lengths: [2], speeds: [1] },
      allowPhase: false,
      inkLimit: 10.281,
      stars: [
        fixedStar(0, -2, R),
        fixedStar(0, 2, R)
      ],
      trials: 3,
      solution: machine(L02),
      maxSolutions: 2
    },
    {
      id: 'L03',
      title: 'インクぎれ',
      teach: 'インクは、ペンがすすんだみちのり',
      hint: '小さい円では届かず、大きい円はインクを使います。',
      armSlots: 1,
      inventory: { lengths: [2, 3], speeds: [1] },
      allowPhase: false,
      inkLimit: 6.762,
      stars: [fixedStar(-1.5, 2.598, R)],
      trials: 3,
      solution: machine(L03),
      maxSolutions: 2
    },
    {
      id: 'L04',
      title: 'みつばな',
      teach: 'はやさの差が、はなびらのかず',
      hint: 'はやさの差が3になる組み合わせを探します。',
      armSlots: 2,
      inventory: { lengths: [1, 2], speeds: [1, 2] },
      allowPhase: false,
      inkLimit: 11.67,
      stars: [
        starAt(L04, TAU / 3, R),
        starAt(L04, TAU * 2 / 3, R)
      ],
      trials: 3,
      solution: machine(L04),
      maxSolutions: 4
    },
    {
      id: 'L05',
      title: 'はなえらび',
      teach: 'ほしいはなびらのかずから、はやさをえらぶ',
      hint: '4枚花にするには、はやさの差を4にします。',
      armSlots: 2,
      inventory: { lengths: [1, 2], speeds: [1, 2, 3, 5] },
      allowPhase: false,
      inkLimit: 17.353,
      stars: [
        starAt(L05, Math.PI / 2, R),
        starAt(L05, Math.PI, R),
        starAt(L05, Math.PI * 3 / 2, R)
      ],
      trials: 3,
      solution: machine(L05),
      maxSolutions: 6
    },
    {
      id: 'L06',
      title: 'うちとそと',
      teach: 'ながいうでと みじかいうで、どちらをはやくまわす？',
      hint: '長いほうを速くすると、内側と外側の通り方が変わります。',
      armSlots: 2,
      inventory: { lengths: [1, 3], speeds: [1, 2] },
      allowPhase: false,
      inkLimit: 13.903,
      stars: [
        // HANDOFF の順では実軌道が2個目へ先に触れて order になるため、
        // 教えたい「うちとそと」は保ちつつ、実際の到達順に入れ替えた。
        starAt(L06, Math.PI / 3, R),
        starAt(L06, TAU / 3, R)
      ],
      trials: 3,
      solution: machine(L06),
      maxSolutions: 6
    },
    {
      id: 'L07',
      title: 'とげとげ',
      teach: 'とげのあいだを、じゅんばんどおりに',
      hint: '5つのとげを、となり順ではなく飛ばして通ります。',
      armSlots: 2,
      inventory: { lengths: [1, 2], speeds: [2, 3] },
      allowPhase: false,
      inkLimit: 25.527,
      stars: [
        starAt(L07, TAU / 5, R),
        starAt(L07, TAU * 2 / 5, R),
        starAt(L07, TAU * 4 / 5, R)
      ],
      trials: 3,
      solution: machine(L07),
      maxSolutions: 6
    },
    {
      id: 'L08',
      title: 'まわしぼし',
      teach: 'ぜんぶのうでを おなじだけ かたむけると、もようごと回る',
      hint: '2本とも同じむきにすると、花の向きが変わります。',
      armSlots: 2,
      inventory: { lengths: [1, 2], speeds: [1, 2] },
      allowPhase: true,
      inkLimit: 11.67,
      stars: [
        starAt(L08, TAU / 3, R),
        starAt(L08, TAU * 2 / 3, R)
      ],
      trials: 3,
      solution: machine(L08),
      maxSolutions: 6
    },
    {
      id: 'L09',
      title: 'でむかえ',
      teach: 'はやさのぶんだけ かたむけると、スタートだけが ずれる',
      hint: '形は同じまま、はじまる場所だけをずらします。',
      armSlots: 2,
      inventory: { lengths: [1, 2], speeds: [1, 2] },
      allowPhase: true,
      inkLimit: 12.546,
      stars: [
        starAt(L04, TAU / 3, R),
        starAt(L04, 0, R)
      ],
      trials: 3,
      solution: machine(L09),
      maxSolutions: 6
    },
    {
      id: 'L10',
      title: 'ちどりあし',
      teach: 'かんがえてから、まわせ',
      hint: '3つのほしを通る順番から、開始位置を逆算します。',
      armSlots: 2,
      inventory: { lengths: [1, 2], speeds: [1, 2] },
      allowPhase: true,
      inkLimit: 12.5,
      stars: [
        starAt(L04, TAU / 3, R),
        starAt(L04, TAU * 2 / 3, R),
        starAt(L04, 0, R)
      ],
      trials: 3,
      solution: machine(L10),
      maxSolutions: 4
    },
    {
      id: 'L11',
      title: 'まわるほし',
      teach: 'ほしとおなじうごきのうでをまぜると、ほしはとまってみえる',
      hint: '動くほしと同じ長さ・速さ・向きのうでを入れます。',
      armSlots: 2,
      inventory: { lengths: [2, 3], speeds: [1, 2] },
      allowPhase: true,
      inkLimit: 7.416,
      stars: [
        // 元の中心 (0,3) では t=0 に重なる別解が多すぎた。
        // 同じ打ち消し腕で、届き腕が t=5π/6 に指す中心へ移した。
        orbitStar(1.5, 2.598076211353316, 2, 2, 0, 0.075)
      ],
      trials: 3,
      solution: machine(L11),
      maxSolutions: 6
    },
    {
      id: 'L12',
      title: 'ふたつのわ',
      teach: 'とまってみえれば、あとはいつもどおり',
      hint: '先に静かなほし、次に動くほしをねらいます。',
      armSlots: 2,
      inventory: { lengths: [1, 3], speeds: [1, 3] },
      allowPhase: true,
      inkLimit: 9.094,
      stars: [
        starAt(L12, Math.PI / 4, R),
        orbitStar(-3, 0, 1, 3, 0, R)
      ],
      trials: 3,
      solution: machine(L12),
      maxSolutions: 6
    },
    {
      id: 'L13',
      title: 'ちきゅうから',
      teach: 'うごくほしを、とめてみよ',
      hint: '大きいうでで動くほしを打ち消すと、残りが原点へ届きます。',
      armSlots: 3,
      inventory: { lengths: [1, 1, 3], speeds: [1, 1, 2] },
      allowPhase: true,
      inkLimit: 1.164,
      stars: [
        // 元の中心 (0,0) では長さ3の腕だけで t=0 ヒットする別解が多い。
        // 打ち消し腕は同じまま、残り2本が t=π/3 に届く中心へ移した。
        orbitStar(0, 1.7320508075688772, 3, 1, 2, 0.05)
      ],
      trials: 3,
      solution: machine(L13),
      maxSolutions: 6
    },
    {
      id: 'L14',
      title: 'みつうで',
      teach: 'うでを3本、ぜんぶつかえ',
      hint: '3本のうでを組み合わせた軌跡だけが順番に届きます。',
      armSlots: 3,
      inventory: { lengths: [1, 1, 2], speeds: [1, 2, 3] },
      allowPhase: true,
      inkLimit: 20.349,
      stars: [
        // 対称な3点では別解が多いため、同じ想定軌道上の非対称な3点へ調整。
        starAt(L14, Math.PI / 8, 0.1),
        starAt(L14, Math.PI, 0.1),
        starAt(L14, Math.PI * 13 / 8, 0.1)
      ],
      trials: 3,
      solution: machine(L14),
      maxSolutions: 8
    },
    {
      id: 'L15',
      title: 'おおめぐり',
      teach: 'ぜんぶ、つかえ',
      hint: '最後は動くほしも含めて、3本の役割をそろえます。',
      armSlots: 3,
      inventory: { lengths: [1, 1, 2], speeds: [1, 2, 3] },
      allowPhase: true,
      inkLimit: 7.39,
      stars: [
        starAt(L15, Math.PI / 6, SMALL_R),
        starAt(L15, Math.PI / 3, SMALL_R),
        orbitStar(0, -3, 1, 2, 0, SMALL_R)
      ],
      trials: 3,
      solution: machine(L15),
      maxSolutions: 6
    }
  ];
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MEGURI_LEVELS;
}
