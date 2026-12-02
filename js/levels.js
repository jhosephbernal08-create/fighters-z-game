(function () {
  "use strict";

  const DBP = (window.DBP = window.DBP || {});
  const TILE = 16;

  // Fragmentos modulares de 16 filas con unión garantizada en fila 12 (#)
  // Placeholders de enemigos: '1' (terrestre/especial 1), '2' (tirador/blindado 2), '3' (volador/especial 3), '*' (Jefe)
  const CHUNKS = {
    START: {
      rows: [
        "................",
        "................",
        "................",
        "................",
        "..........P.....",
        "........B?B?B...",
        "................",
        "....C.C.........",
        "...====.........",
        "................",
        ".............1..",
        "................",
        "################",
        "################",
        "################",
        "################",
      ],
    },
    PILLARS: {
      rows: [
        "..................",
        "..................",
        ".......CCCC.......",
        "......======......",
        "..................",
        ".............?....",
        ".....3............",
        "............[]....",
        "....[].....().....",
        "...()......()..1..",
        "...()..1...().....",
        "...()......().....",
        "###()######()#####",
        "###()######()#####",
        "###()######()#####",
        "###()######()#####",
      ],
    },
    HIGH_LOW: {
      rows: [
        "....................",
        "....................",
        "....................",
        ".....B?P?B..........",
        "....................",
        "..CC.........CCC....",
        ".====.......=====...",
        "..........3.........",
        "....................",
        "......1........2....",
        ".....BBBB....BBBB...",
        "..1.................",
        "####################",
        "####################",
        "####################",
        "####################",
      ],
    },
    CANYON_MOVING: {
      rows: [
        "....................",
        "....................",
        "....................",
        ".........N..........",
        "........===.........",
        "....................",
        "............3.......",
        ".....C..............",
        "....===......CCC....",
        "............=====...",
        "....................",
        "..1..............2..",
        "####............####",
        "####............####",
        "####............####",
        "####............####",
      ],
      mp: { dx: 8.5, y: 12, w: 3, rangeX: 3.5, speed: 1.55 },
    },
    SPIKE_VALLEY: {
      rows: [
        "....................",
        "....................",
        "....................",
        ".......CCC..........",
        "......=====.........",
        "..............3.....",
        "....................",
        "...====....====.....",
        "....................",
        "................2...",
        "..1............====.",
        "....................",
        "####..^^^^^^..######",
        "####..^^^^^^..######",
        "####..######..######",
        "####..######..######",
      ],
    },
    TOWER_CLIMB: {
      rows: [
        "....................",
        "....................",
        ".........P..........",
        ".......B?B?B........",
        "....................",
        ".............CCC....",
        "....3.......=====...",
        ".......SS...........",
        "......SSS......2....",
        ".....SSSS.....====..",
        "..1..SSSS...........",
        ".....SSSS..1........",
        "#########...########",
        "#########...########",
        "#########...########",
        "#########...########",
      ],
    },
    SKY_ISLANDS: {
      rows: [
        "......................",
        "......................",
        ".......CCC............",
        "......=====....CCC....",
        "..............=====...",
        "...3..................",
        "................3.....",
        "..===.................",
        "..........====........",
        "................====..",
        "......................",
        "..1................2..",
        "####..............####",
        "####..............####",
        "####..............####",
        "####..............####",
      ],
      mp: { dx: 11, y: 12.2, w: 3, rangeX: 3.8, speed: 1.65 },
    },
    RUIN_GAUNTLET: {
      rows: [
        "....................",
        "....................",
        ".........CCC........",
        "........=====.......",
        "....................",
        "....2.........3.....",
        "...====.............",
        "............[]......",
        "...........()...2...",
        "......1....()..====.",
        ".....BBBB..().......",
        "...........().......",
        "####..^^^##()#######",
        "####..^^^##()#######",
        "####..#####()#######",
        "####..#####()#######",
      ],
    },
    DRAGON_SHRINE: {
      rows: [
        "..................",
        "..................",
        "........D.........",
        "......=====.......",
        "..................",
        "............3.....",
        "...===............",
        "..........===.....",
        "......2...........",
        ".....BBBB.........",
        "..1............1..",
        "..................",
        "##################",
        "##################",
        "##################",
        "##################",
      ],
    },
    CHECKPOINT: {
      rows: [
        "............",
        "............",
        "............",
        "............",
        ".....P......",
        "....===.....",
        "............",
        "............",
        "............",
        "............",
        ".....K......",
        "....===.....",
        "############",
        "############",
        "############",
        "############",
      ],
    },
    GOAL: {
      rows: [
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        ".......S........",
        "......SS........",
        ".....SSS........",
        "....SSSS........",
        "...SSSSS........",
        "..SSSSSS....F...",
        "################",
        "################",
        "################",
        "################",
      ],
    },
    BOSS_ARENA: {
      rows: [
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "........................................",
        "......S.................................",
        ".....SS.................................",
        "....SSS.................................",
        "...SSSS.................................",
        "..SSSSS.................................",
        "..SSSSS..............*..................",
        "..SSSSS.................................",
        "########################################",
        "########################################",
        "########################################",
        "########################################",
      ],
    },
  };

  function buildStage(chunkNames, enemyMap, opts = {}) {
    const rows = Array.from({ length: 16 }, () => "");
    const movingPlatforms = [];
    let colOffset = 0;

    for (const name of chunkNames) {
      const chunk = CHUNKS[name];
      const w = chunk.rows[0].length;
      for (let y = 0; y < 16; y++) {
        let line = chunk.rows[y]
          .replace(/1/g, enemyMap[0])
          .replace(/2/g, enemyMap[1])
          .replace(/3/g, enemyMap[2]);
        if (opts.bossCode) {
          line = line.replace(/\*/g, opts.bossCode);
        }
        rows[y] += line;
      }
      if (chunk.mp) {
        movingPlatforms.push({
          x: colOffset + chunk.mp.dx,
          y: chunk.mp.y + 2, // +2 por las 2 filas de cielo añadidas arriba
          w: chunk.mp.w,
          rangeX: chunk.mp.rangeX,
          rangeY: 0,
          speed: chunk.mp.speed + (opts.speedBonus || 0),
        });
      }
      colOffset += w;
    }

    const skyPad = ".".repeat(colOffset);
    return {
      rows: [skyPad, skyPad, ...rows],
      movingPlatforms,
    };
  }

  // Patrones de niveles 1..10 por mundo (los niveles con Esfera del Dragón se indican aparte)
  const LEVEL_BLUEPRINTS = [
    ["START", "PILLARS", "HIGH_LOW", "CHECKPOINT", "PILLARS", "GOAL"],
    ["START", "HIGH_LOW", "CANYON_MOVING", "CHECKPOINT", "TOWER_CLIMB", "GOAL"],
    ["START", "SPIKE_VALLEY", "PILLARS", "CHECKPOINT", "HIGH_LOW", "GOAL"],
    ["START", "CANYON_MOVING", "TOWER_CLIMB", "CHECKPOINT", "SKY_ISLANDS", "GOAL"],
    ["START", "PILLARS", "RUIN_GAUNTLET", "CHECKPOINT", "BOSS_ARENA"], // Nivel 5 (Jefe intermedio)
    ["START", "TOWER_CLIMB", "SKY_ISLANDS", "CHECKPOINT", "SPIKE_VALLEY", "GOAL"],
    ["START", "RUIN_GAUNTLET", "CANYON_MOVING", "CHECKPOINT", "HIGH_LOW", "PILLARS", "GOAL"],
    ["START", "SKY_ISLANDS", "SPIKE_VALLEY", "CHECKPOINT", "RUIN_GAUNTLET", "GOAL"],
    ["START", "HIGH_LOW", "RUIN_GAUNTLET", "SKY_ISLANDS", "CHECKPOINT", "TOWER_CLIMB", "GOAL"],
    ["START", "SPIKE_VALLEY", "RUIN_GAUNTLET", "CHECKPOINT", "BOSS_ARENA"], // Nivel 10 (Jefe del mundo)
  ];

  const WORLDS_META = [
    {
      id: 0,
      code: "1",
      name: "Tierra: Saga Saiyajin",
      subtitle: "Saibamen, Robots RR, Pterodáctilos · Jefes: Raditz (1-5) y Vegeta (1-10)",
      theme: "earth",
      music: "earth",
      skyTop: "#1d4ed8",
      skyBottom: "#93c5fd",
      hillColor: "#15803d",
      hillShade: "#166534",
      previewBg: "linear-gradient(180deg, #1d4ed8 0%, #93c5fd 65%, #22c55e 65%, #78350f 100%)",
      enemies: ["a", "b", "c"],
      midBoss: { code: "R", label: "RADITZ" },
      finalBoss: { code: "V", label: "VEGETA" },
      dragonBallLevels: [2, 7], // 1-3 y 1-8
      names: [
        "1-1 Monte Paozu",
        "1-2 Valle Rocoso",
        "1-3 Cascadas del Dragón",
        "1-4 Desfiladero RR",
        "1-5 Páramo de Raditz",
        "1-6 Torre de Karin",
        "1-7 Meseta Yermo",
        "1-8 Cañón del Saiyajin",
        "1-9 Ruinas del Templo",
        "1-10 Duelo contra Vegeta",
      ],
    },
    {
      id: 1,
      code: "2",
      name: "Planeta Namek: Saga Freezer",
      subtitle: "Appule, Dodoria, Sondas Escudo · Jefes: Freezer 1-2 (2-5) y Freezer 3-Final (2-10)",
      theme: "namek",
      music: "namek",
      skyTop: "#0f766e",
      skyBottom: "#99f6e4",
      hillColor: "#0284c7",
      hillShade: "#0369a1",
      previewBg: "linear-gradient(180deg, #0f766e 0%, #99f6e4 65%, #14b8a6 65%, #1e40af 100%)",
      enemies: ["d", "e", "f"],
      midBoss: { code: "Z", label: "FREEZER 1ª/2ª FORMA" },
      finalBoss: { code: "W", label: "FREEZER 3ª/FINAL" },
      dragonBallLevels: [1, 6], // 2-2 y 2-7
      names: [
        "2-1 Llanuras Esmeralda",
        "2-2 Aldea Namekiana",
        "2-3 Islas Ajissa",
        "2-4 Desembarco de Freezer",
        "2-5 Freezer (1ª y 2ª Forma)",
        "2-6 Mar de Namek",
        "2-7 Santuario del Patriarca",
        "2-8 Nave de Freezer",
        "2-9 Cráter Volcánico",
        "2-10 Freezer (3ª y Final)",
      ],
    },
    {
      id: 2,
      code: "3",
      name: "Torneo Z: Saga de Cell",
      subtitle: "Androide #19, Bio-Robot Gero, Cell Jr. · Jefes: #17 y #18 (3-5) y Cell 3 Fases (3-10)",
      theme: "cell",
      music: "cell",
      skyTop: "#065f46",
      skyBottom: "#fde68a",
      hillColor: "#4d7c0f",
      hillShade: "#365314",
      previewBg: "linear-gradient(180deg, #065f46 0%, #fde68a 65%, #84cc16 65%, #334155 100%)",
      enemies: ["j", "k", "l"],
      midBoss: { code: "A", label: "ANDROIDES #17 Y #18" },
      finalBoss: { code: "L", label: "CELL (3 FASES)" },
      dragonBallLevels: [2, 7], // 3-3 y 3-8
      names: [
        "3-1 Carretera de la Capital",
        "3-2 Laboratorio del Dr. Gero",
        "3-3 Ciudad Gingertown",
        "3-4 Archipiélago del Torneo",
        "3-5 Androides #17 y #18",
        "3-6 Entrenamiento del Tiempo",
        "3-7 Valle de los Cell Jr.",
        "3-8 Estadio de los Juegos",
        "3-9 Plataforma Celestial",
        "3-10 Cell (3 Formas)",
      ],
    },
    {
      id: 3,
      code: "4",
      name: "Reino Majin: Saga Majin Buu",
      subtitle: "Pui Pui, Yakon, Hechiceros · Jefes: Dabura + Majin Vegeta (4-5) y Buu 5 Fases (4-10)",
      theme: "majin",
      music: "majin",
      skyTop: "#2e1065",
      skyBottom: "#be185d",
      hillColor: "#581c87",
      hillShade: "#3b0764",
      previewBg: "linear-gradient(180deg, #2e1065 0%, #be185d 65%, #7e22ce 65%, #1e082b 100%)",
      enemies: ["g", "h", "i"],
      midBoss: { code: "Q", label: "DABURA + MAJIN VEGETA" },
      finalBoss: { code: "M", label: "MAJIN BUU (5 FASES)" },
      dragonBallLevels: [6], // 4-7 (completa las 7 Esferas del Dragón)
      names: [
        "4-1 Entrada de Babidi",
        "4-2 Cámara de Gravedad",
        "4-3 Sala de Oscuridad",
        "4-4 Vestíbulo Demoníaco",
        "4-5 Dabura y Majin Vegeta",
        "4-6 Planeta Supremo",
        "4-7 Templo de los Kaioshin",
        "4-8 Abismo Dimensional",
        "4-9 Corazón del Caos",
        "4-10 Majin Buu (5 Fases)",
      ],
    },
  ];

  const WORLDS = WORLDS_META.map((meta) => {
    const levels = meta.names.map((lvlName, lIdx) => {
      const bp = [...LEVEL_BLUEPRINTS[lIdx]];
      if (meta.dragonBallLevels.includes(lIdx)) {
        bp.splice(2, 0, "DRAGON_SHRINE");
      }
      const isMid = lIdx === 4;
      const isFinal = lIdx === 9;
      const bossCode = isMid ? meta.midBoss.code : isFinal ? meta.finalBoss.code : null;
      const built = buildStage(bp, meta.enemies, {
        bossCode,
        speedBonus: lIdx * 0.05,
      });
      return {
        name: lvlName,
        rows: built.rows,
        movingPlatforms: built.movingPlatforms,
        bossMode: isMid ? "mid" : isFinal ? "final" : null,
      };
    });

    return {
      ...meta,
      levels,
    };
  });

  const ENEMY_CODE_MAP = {
    a: "saibaman",
    b: "rrRobot",
    c: "pterodactyl",
    d: "appule",
    e: "dodoriaGuard",
    f: "friezaDrone",
    j: "android19",
    k: "geroBot",
    l: "cellJr",
    g: "puiPui",
    h: "yakon",
    i: "babidiMage",
  };

  const BOSS_CODE_MAP = {
    R: "raditz",
    V: "vegeta",
    Z: "freezerLow",
    W: "freezerHigh",
    A: "androidDuo",
    L: "cellSaga",
    Q: "daburaVegeta",
    M: "majinBuuSaga",
  };

  function getLevelBallOffset(worldIndex, levelIndex) {
    let count = 0;
    for (let w = 0; w < WORLDS.length; w++) {
      for (let l = 0; l < WORLDS[w].levels.length; l++) {
        if (w === worldIndex && l === levelIndex) return count;
        for (const row of WORLDS[w].levels[l].rows) {
          for (const ch of row) if (ch === "D") count++;
        }
      }
    }
    return count;
  }

  function createLevelState(worldIndex, levelIndex) {
    const world = WORLDS[worldIndex] || WORLDS[0];
    const levelDef = world.levels[levelIndex] || world.levels[0];
    const rows = levelDef.rows;
    const height = rows.length;
    const width = rows[0].length;

    const grid = [];
    const blocksMeta = new Map();
    const coins = [];
    const dragonBalls = [];
    const enemies = [];
    let checkpoint = null;
    let goal = null;
    let bossSpawn = null;

    const ballOffset = getLevelBallOffset(worldIndex, levelIndex);
    let localBallIdx = 0;

    for (let y = 0; y < height; y++) {
      const rowArr = [];
      for (let x = 0; x < width; x++) {
        const ch = rows[y][x];
        let tile = ".";

        if (["#", "B", "S", "[", "]", "(", ")", "=", "^"].includes(ch)) {
          tile = ch;
        } else if (ch === "?" || ch === "P" || ch === "N") {
          tile = "?";
          const reward = ch === "P" ? "powerup" : ch === "N" ? "nimbus" : "coin";
          blocksMeta.set(`${x},${y}`, { reward, used: false, bumpOffset: 0 });
        } else if (ch === "C") {
          coins.push({
            id: `${x},${y}`,
            x: x * TILE + 2,
            y: y * TILE + 2,
            w: 12,
            h: 12,
            collected: false,
            bobPhase: x * 0.6,
          });
        } else if (ch === "D") {
          localBallIdx++;
          dragonBalls.push({
            star: ballOffset + localBallIdx,
            x: x * TILE + 1,
            y: y * TILE + 1,
            w: 14,
            h: 14,
            collected: false,
            bobPhase: x * 0.4,
          });
        } else if (ch === "K") {
          checkpoint = { x: x * TILE, y: y * TILE, activated: false };
        } else if (ch === "F") {
          goal = { x: x * TILE, y: y * TILE };
        } else if (ENEMY_CODE_MAP[ch]) {
          const type = ENEMY_CODE_MAP[ch];
          enemies.push({
            type,
            x: x * TILE,
            y:
              type === "pterodactyl" || type === "friezaDrone" || type === "cellJr"
                ? y * TILE
                : y * TILE - 2,
          });
        } else if (BOSS_CODE_MAP[ch]) {
          bossSpawn = {
            type: BOSS_CODE_MAP[ch],
            x: x * TILE,
            y: y * TILE - 14,
          };
        }

        rowArr.push(tile);
      }
      grid.push(rowArr);
    }

    const movingPlatforms = (levelDef.movingPlatforms || []).map((mp) => ({
      baseX: mp.x * TILE,
      baseY: mp.y * TILE,
      x: mp.x * TILE,
      y: mp.y * TILE,
      prevX: mp.x * TILE,
      prevY: mp.y * TILE,
      w: mp.w * TILE,
      h: 8,
      rangeX: mp.rangeX * TILE,
      rangeY: mp.rangeY * TILE,
      speed: mp.speed,
      t: 0,
    }));

    return {
      world,
      levelDef,
      worldIndex,
      levelIndex,
      width,
      height,
      pixelWidth: width * TILE,
      pixelHeight: height * TILE,
      grid,
      blocksMeta,
      coins,
      dragonBalls,
      enemySpawns: enemies,
      movingPlatforms,
      checkpoint,
      goal,
      bossSpawn,
      spawn: { x: 3 * TILE, y: 12 * TILE },
    };
  }

  DBP.TILE = TILE;
  DBP.WORLDS = WORLDS;
  DBP.createLevelState = createLevelState;
})();
