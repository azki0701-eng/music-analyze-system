let particles = [];
let fft;
let mic;
let googleColors = [];

// --- 判定安定化のためのバッファ ---
let bassBuffer = [], midBuffer = [], trebleBuffer = [];
const bufferSize = 80; 
// --- ジャンル管理 ---
let lastGenre = "Waiting...";
let genreCounter = 0;
let isAdded = false;

let genreCounts = {
  "POP": 0,
  "ROCK": 0,
  "EDM": 0,
  "HIPHOP": 0,
  "R&B": 0
};

function setup() {
  // キャンバスをコンテナのサイズに合わせて作成
  let canvas = createCanvas(windowWidth, windowHeight, WEBGL);
  canvas.parent('canvas-container');

  // カラーパレット (Googleカラー)
  googleColors = [
    color(66, 133, 244), // Blue
    color(234, 67, 53), // Red
    color(251, 188, 5),  // Yellow
    color(52, 168, 83)   // Green
  ];

  // マイク入力設定
  mic = new p5.AudioIn();
  mic.start();
  mic.amp(2.0);

  // FFT (周波数解析) 設定
  fft = new p5.FFT(0.8, 1024);
  fft.setInput(mic);

  // 球体を構成する粒子の生成
  for (let i = 0; i < 200; i++) {
    particles.push(new Particle());
  }
}

function draw() {
  background(10); // 深い黒
  
  // 1. マイク音量と周波数の解析
  let micLevel = mic.getLevel();
  fft.analyze();

  // 2. データの平滑化 (瞬間的な変化に振り回されないようにする)
  updateBuffer(fft.getEnergy("bass"), bassBuffer);
  updateBuffer(fft.getEnergy("mid"), midBuffer);
  updateBuffer(fft.getEnergy("treble"), trebleBuffer);

  let b = getAverage(bassBuffer);
  let m = getAverage(midBuffer);
  let t = getAverage(trebleBuffer);

  // 3. ジャンル判定ロジック
  let currentGenre = "Waiting...";

 if (micLevel > 0.005) {
    // --- EDM: 高音がキラキラしていて、かつ低音もそこそこある ---
    // t > 125 を 80 くらいまで下げると反応しやすくなります
    if (b > 130 && t > 80) {
      currentGenre = "EDM";
    } 
    // --- HIPHOP: 低音が中音より明らかに強い ---
    // b > 185 はマイクには厳しすぎるので、140 くらいに下げます
    else if (b > 140 && b > m * 1.2) {
      currentGenre = "HIPHOP";
    }
    // --- ROCK: 中域(ギター)と低音のバランス ---
    else if (m > 120 && b > 110) {
      currentGenre = "ROCK";
    }
    // --- R&B: 落ち着いた低音 ---
    else if (b > 100 && m > 90) {
      currentGenre = "R&B";
    }
    // --- POP: その他、中域がメインのもの ---
    else if (m > 80) {
      currentGenre = "POP";
    } else {
      currentGenre = "AMBIENT";
    }
  }

  // 4. カウント & プレイリスト追加ロジック
  // 同じジャンルが100フレーム(約1.6秒)続いたら確定
  if (currentGenre !== "Waiting..." && currentGenre !== "AMBIENT" && currentGenre === lastGenre) {
    genreCounter++;
    if (genreCounter > 100 && !isAdded) {
      if (genreCounts[currentGenre] !== undefined) {
        genreCounts[currentGenre]++;
        updateCounterUI(); // UIの数字を更新
        addToList(currentGenre); // ログに追加
      }
      isAdded = true; 
    }
  } else {
    genreCounter = 0;
    isAdded = false;
  }
  lastGenre = currentGenre;

  // 5. 描画 (球体)
  // WEBGLモードの原点は中心なので、そのまま描画すれば正面に来る
  push();
  rotateY(frameCount * 0.005);
  rotateX(frameCount * 0.002);
  for (let p of particles) {
    p.update(fft);
    p.display();
  }
  pop();

  // 6. HTML側のテキスト更新
  updateTextUI(currentGenre);
}

// --- 補助関数 (ロジック用) ---

function updateBuffer(val, buffer) {
  buffer.push(val);
  if (buffer.length > bufferSize) buffer.shift();
}

function getAverage(buffer) {
  if (buffer.length === 0) return 0;
  return buffer.reduce((a, b) => a + b, 0) / buffer.length;
}

// --- UI更新関数 (HTML操作) ---

function updateTextUI(txt) {
  let el = document.getElementById('genre-display');
  if (el) {
    el.innerText = txt;
    // ジャンルによって色を変える演出
    if (txt === "EDM") el.style.color = "#4285F4";
    else if (txt === "POP") el.style.color = "#EA4335";
    else if (txt === "ROCK") el.style.color = "#FBBC05";
    else el.style.color = "white";
  }
}

function updateCounterUI() {
  for (let key in genreCounts) {
    // HTML上の ID (count-pop, count-rockなど) を探す
    let id = 'count-' + key.toLowerCase().replace('&','');
    let el = document.getElementById(id);
    if (el) el.innerText = genreCounts[key];
  }
}

function addToList(name) {
  const list = document.getElementById('history-list');
  if (!list) return;
  const item = document.createElement('div');
  item.className = 'history-item';
  item.innerHTML = `<strong>${name}</strong> <span class="time-stamp">${new Date().toLocaleTimeString()}</span>`;
  list.prepend(item); // 最新を一番上に追加
}

// --- ブラウザ・システム用 ---

function mousePressed() {
  // ブラウザの音響制限をユーザーの操作で解除
  if (getAudioContext().state !== 'running') {
    getAudioContext().resume();
  }
}

function windowResized() {
  // 画面サイズが変わったらキャンバスもリサイズ
  resizeCanvas(windowWidth, windowHeight);
}

// --- 粒子クラス ---

class Particle {
  constructor() {
    let phi = acos(random(-1, 1));
    let theta = random(TWO_PI);
    let r = 180; // 球体の基本半径
    this.pos = createVector(
      r * sin(phi) * cos(theta),
      r * sin(phi) * sin(theta),
      r * cos(phi)
    );
    this.size = random(3, 6);
    this.color = random(googleColors);
    this.band = floor(random(0, 500));
  }

  update(fft) {
    let spectrum = fft.analyze();
    let e = spectrum[this.band];
    // 音に合わせて半径を膨らませる
    let s = 1 + map(e, 0, 255, 0, 0.5);
    this.renderPos = p5.Vector.mult(this.pos, s);
  }

  display() {
    push();
    translate(this.renderPos.x, this.renderPos.y, this.renderPos.z);
    fill(this.color);
    noStroke();
    sphere(this.size);
    pop();
  }
}