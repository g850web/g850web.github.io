// SPDX-License-Identifier: GPL-2.0-or-later
// 画面：ケースの絵、液晶、押したキーを canvas に描き、タッチ・クリックの位置からキーを探す。
// 横に広い画面ではケース全体を、縦長の画面（スマホの縦持ち）ではケースを左（液晶と文字キー）と
// 右（関数と数字のキー）に分けて上下に並べる。「画面だけ」では液晶とその周りの枠だけを大きく出す。
import { drawCase, drawKey, keyClip } from "./casedraw.js";
import { CanvasHeight, CanvasWidth, family, keyArea, keysOf, LcdRegion, setFamily } from "./layout.js";
import { Lcd, MaxLevel } from "./lcd.js";
import { Width, Height } from "./core.js";

// 表示の形ごとの部品：ケースの絵（layout.js の座標。系統で変わる）のうち、どの範囲を切り出して並べるか。
/** 縦長の画面で分ける所：左（液晶と文字キー）の幅と、右（関数と数字のキー）の左上（キーの間の隙間と、右のキーの印字の上）。 */
const SplitAt = { G850: [506, 503, 44], E200: [551, 548, 67], G815: [536, 532, 72] };
/**
 * 表示の形の部品。
 * @param {string} mode "whole"（ケース全体）・"split"（左右の 2 つ）・"screen"（液晶と、その周りの 7 単位の枠だけ）・
 *   "game"（screen と同じ範囲）。
 * @returns {{src: {x: number, y: number, w: number, h: number}}[]}
 */
function piecesOf(mode) {
  if (mode === "screen" || mode === "game") return [{ src: { x: LcdRegion.x - 7, y: LcdRegion.y - 7, w: LcdRegion.w + 14, h: LcdRegion.h + 14 } }];
  if (mode !== "split") return [{ src: { x: 0, y: 0, w: CanvasWidth, h: CanvasHeight } }];
  const [left, x, y] = SplitAt[family];
  return [{ src: { x: 0, y: 0, w: left, h: CanvasHeight } }, { src: { x, y, w: CanvasWidth - x, h: CanvasHeight - y } }];
}
/** 「画面だけ」の高さの、幅に対する割合（いまの系統で）。 */
export const screenOnlyRatio = () => (LcdRegion.h + 14) / (LcdRegion.w + 14);
/** split で上下に並べる部品の間（css 単位）。 */
const Gap = 6;

/**
 * 本体の絵を canvas に描く係。ケースの絵はあらかじめ別の canvas に描いておき、液晶と押したキーだけを描き直す。
 *
 * 使い方：resize() で大きさを決め、毎フレーム update() で液晶の濃さを渡して draw() を呼ぶ。
 * タッチ・クリックの位置は hit() でキーにする。
 */
export class Screen {
  /**
   * 描く先とキーを受け取る。大きさが決まるまで描けないので、作ったら resize() を呼ぶ。
   * @param {HTMLCanvasElement} canvas 描く先の canvas。
   * 系統と外観は layout.js のいまの系統（初めは PC-G850 系）と model。替えるときは {@link Screen#setModel}。
   * @param {HTMLCanvasElement} canvas 描く先の canvas。
   * @param {string} [model="PC-G850V"] 外観（layout.js の Appearances の名前）。
   */
  constructor(canvas, model = "PC-G850V") {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.keys = keysOf(model);
    this.model = model;
    this.pressed = new Set();
    this.levels = new Uint8Array(Width * Height); // ドットごとの濃さを、MaxLevel 段に丸めたもの
    this.sym = 0;
    this.dirty = true;
    this.lcdDirty = true;
    /** 本体のまわりを塗る色（"" なら塗らず、ページの背景が見える）。 */
    this.background = "";
    this.mode = "";
    this.pieces = [];
    this.scale = 1;
  }
  /**
   * 表示の大きさが変わったら呼ぶ（css 単位の幅・高さ）。
   * canvas の大きさを決め直し、ケースの絵を描き直して、次の draw() で全体を描くようにする。
   * @param {number} w 幅（css 単位）。
   * @param {number} h 高さ（css 単位）。
   * @param {string} [mode="auto"] "whole"（全体）、"split"（2つに分けて上下）、"screen"（画面だけ）、
   *   "game"（画面だけで、枠の印字を消したもの）、
   *   "auto"（高さが幅の 1.15 倍を超えれば split、でなければ whole）。
   * @param {number} [dpr] css の 1 単位を何ピクセルで描くか（ふだんは画面に合わせる。3 まで）。
   */
  resize(w, h, mode = "auto", dpr = Math.min(window.devicePixelRatio || 1, 3)) {
    const want = mode === "auto" ? (h > w * 1.15 ? "split" : "whole") : mode;
    const pieces = placePieces(want, w, h);
    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;
    this.mode = want;
    this.pieces = pieces;
    this.scale = pieces[0].scale;
    this.renderScale = Math.max(...pieces.map(p => p.scale)) * dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.renderCase();
    this.lcdDirty = this.dirty = true;
  }
  /**
   * 系統と外観を変える（ROM を替えたとき）。キーを作り直し、ケースの絵を描き直す。系統が変わるとケースの絵の
   * 形も変わるので、そのときは呼んだ側で大きさを決め直す（ui/view.js の layout）。
   * @param {string} model layout.js の Appearances[look] の名前。
   * @param {string} [look] 系統（layout.js の setFamily の名前）。省けばいまの系統のまま。
   * @returns {boolean} 系統が変わったか。
   */
  setModel(model, look = family) {
    const changed = look !== family;
    if (!changed && model === this.model) return false;
    if (changed) setFamily(look);
    this.model = model;
    this.keys = keysOf(model);
    this.pressed.clear();
    if (!this.pieces.length) return changed; // 大きさが決まる前：resize() が描く
    if (changed) this.resize(this.cssW, this.cssH, this.mode, this.dpr);
    else {
      this.renderCase();
      this.lcdDirty = this.dirty = true;
    }
    return changed;
  }
  /**
   * ケースの絵の 1 単位が、canvas の何ピクセルになるか（液晶のある最初の部品の倍率×devicePixelRatio）。
   * @returns {number}
   */
  get pixelScale() {
    return this.scale * this.dpr;
  }
  /**
   * 画面だけの表示か。
   * @returns {boolean} resize() の mode が "screen" か "game" なら true。
   */
  get screenOnly() {
    return this.mode === "screen" || this.mode === "game";
  }
  /** ケースの絵のうち見せる範囲を、いちばん大きい部品の倍率で別の canvas に描いておく。 */
  renderCase() {
    const s = this.renderScale;
    const x0 = Math.min(...this.pieces.map(p => p.src.x)),
      y0 = Math.min(...this.pieces.map(p => p.src.y));
    const x1 = Math.max(...this.pieces.map(p => p.src.x + p.src.w)),
      y1 = Math.max(...this.pieces.map(p => p.src.y + p.src.h));
    // キーのある絵と、押したキーの下に敷くキーのない絵。
    const [caseImg, bareImg] = [this.keys, []].map(keys => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil((x1 - x0) * s);
      canvas.height = Math.ceil((y1 - y0) * s);
      const g = canvas.getContext("2d");
      g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
      drawCase(g, keys, this.model);
      if (this.mode === "game") {
        // ゲームでは枠の印字（機種名・目盛りなど）を消す：印字のない角の色で枠を塗る（液晶は draw() で上に描く）。
        const [r, gr, b] = g.getImageData(Math.floor(s), Math.floor(s), 1, 1).data;
        g.fillStyle = `rgb(${r},${gr},${b})`;
        g.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
      return canvas;
    });
    this.caseImg = caseImg;
    this.bareImg = bareImg;
    this.caseAt = { x: x0, y: y0 };
    this.lcd = new Lcd(this.pixelScale);
  }
  /**
   * ケースの座標 → canvas のピクセルの変換を、部品 p について g に設定する。
   * @param {CanvasRenderingContext2D} g 描く先。
   * @param {{src: object, scale: number, ox: number, oy: number}} p placePieces() で並べた部品。
   */
  apply(g, p) {
    const s = p.scale * this.dpr;
    g.setTransform(s, 0, 0, s, p.ox * this.dpr - p.src.x * s, p.oy * this.dpr - p.src.y * s);
  }
  /**
   * 液晶の中身を渡す。段に丸めた濃さか表示シンボルが変わったときだけ、描き直しの印を付ける。
   * @param {Float32Array} shade ドットごとの濃さ（Width×Height、0〜255。Afterimage.step() の戻り値）。
   * @param {number} sym 表示シンボルの点灯ビット（Core.symbols()）。
   */
  update(shade, sym) {
    let changed = false;
    for (let i = 0; i < shade.length; i++) {
      const level = Math.round((shade[i] * MaxLevel) / 255);
      if (level !== this.levels[i]) {
        this.levels[i] = level;
        changed = true;
      }
    }
    if (sym !== this.sym) {
      this.sym = sym;
      changed = true;
    }
    if (changed) this.lcdDirty = this.dirty = true;
  }
  /**
   * いまの液晶（枠を含む）だけの絵を、新しい canvas に描く（共有の画像に使う）。
   * @param {number} width 幅（ピクセル）。高さは液晶の形で決まる。
   * @returns {HTMLCanvasElement}
   */
  lcdPicture(width) {
    const canvas = document.createElement("canvas"),
      scale = width / LcdRegion.w,
      lcd = new Lcd(scale);
    canvas.width = width;
    canvas.height = Math.round(LcdRegion.h * scale);
    lcd.update(this.levels, this.sym);
    const g = canvas.getContext("2d");
    g.setTransform(scale, 0, 0, scale, -LcdRegion.x * scale, -LcdRegion.y * scale);
    lcd.drawOn(g);
    return canvas;
  }
  /**
   * キーを押した絵にする・戻す。変わったときだけ描き直しの印を付ける。
   * @param {string} id キーの id（layout.js の keysOf() の id。keyboard.js の Names のキーの名前と同じ）。
   * @param {boolean} down true で押した絵。
   */
  setPressed(id, down) {
    if (down ? this.pressed.has(id) : !this.pressed.has(id)) return;
    if (down) this.pressed.add(id);
    else this.pressed.delete(id);
    this.dirty = true;
  }
  /** 変わったところがあれば、canvas 全体を描き直す（ケース、液晶、押したキー）。毎フレーム呼んでよい。 */
  draw() {
    if (!this.dirty) return;
    if (this.lcdDirty) this.lcd.update(this.levels, this.sym);
    this.lcdDirty = false;
    const g = this.g,
      caseScale = this.renderScale;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.background) {
      g.fillStyle = this.background;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    for (const p of this.pieces) {
      this.apply(g, p);
      g.save();
      g.beginPath();
      g.rect(p.src.x, p.src.y, p.src.w, p.src.h);
      g.clip();
      const caseW = this.caseImg.width / caseScale,
        caseH = this.caseImg.height / caseScale;
      g.drawImage(this.caseImg, this.caseAt.x, this.caseAt.y, caseW, caseH);
      if (p === this.pieces[0]) this.lcd.drawOn(g); // 液晶は最初の部品にある
      for (const k of this.keys)
        if (this.pressed.has(k.id)) {
          // 押したキーは下がるので、元のキーをキーのない絵で消してから描く。
          g.save();
          keyClip(g, k);
          g.clip();
          g.drawImage(this.bareImg, this.caseAt.x, this.caseAt.y, caseW, caseH);
          drawKey(g, k, true, false, this.model);
          g.restore();
        }
      g.restore();
    }
    this.dirty = false;
  }
  /**
   * canvas の css 座標 (x, y) にあるキー。なければ null。
   * @param {number} x canvas の左端からの css 単位の位置。
   * @param {number} y canvas の上端からの css 単位の位置。
   * @returns {object | null} keysOf() のキー。キーの上の印字まで当たりに含める。
   */
  hit(x, y) {
    for (const p of this.pieces) {
      const lx = (x - p.ox) / p.scale + p.src.x,
        ly = (y - p.oy) / p.scale + p.src.y;
      if (lx < p.src.x || ly < p.src.y || lx > p.src.x + p.src.w || ly > p.src.y + p.src.h) continue;
      // 当たりの範囲が重なるときは、中心がいちばん近いキー。
      let best = null,
        bestDistance = Infinity;
      for (const k of this.keys) {
        const area = keyArea(k);
        if (lx < area.x || ly < area.y || lx > area.x + area.w || ly > area.y + area.h) continue;
        const dx = lx - (k.x + k.w / 2),
          dy = ly - (k.y + k.h / 2),
          distance = dx * dx + dy * dy;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = k;
        }
      }
      return best;
    }
    return null;
  }
  /**
   * 液晶の範囲（css 座標）。
   * @returns {{x: number, y: number, w: number, h: number}} canvas の左上からの css 単位の範囲。
   */
  lcdRect() {
    const p = this.pieces[0];
    return {
      x: p.ox + (LcdRegion.x - p.src.x) * p.scale,
      y: p.oy + (LcdRegion.y - p.src.y) * p.scale,
      w: LcdRegion.w * p.scale,
      h: LcdRegion.h * p.scale,
    };
  }
}

/**
 * 表示の形（whole・split・screen）に合わせて、ケースの部品を css の幅 w・高さ h に並べる。
 * @param {string} mode "whole"・"split"・"screen"・"game"（ほかの値は whole と同じ）。
 * @param {number} w 幅（css 単位）。
 * @param {number} h 高さ（css 単位）。
 * @returns {{src: object, scale: number, ox: number, oy: number}[]} 部品ごとの、切り出す範囲 src、倍率 scale、
 *   置く位置 ox・oy（css 単位）。
 */
function placePieces(mode, w, h) {
  const pieces = piecesOf(mode);
  if (mode === "split") {
    // 上（液晶と文字キー）は幅に合わせ、下（関数と数字のキー）は残りの高さと幅で大きくする。
    const [upper, lower] = pieces;
    upper.scale = Math.min(w / upper.src.w, ((h - Gap) * 0.62) / upper.src.h);
    lower.scale = Math.min(w / lower.src.w, (h - Gap - upper.src.h * upper.scale) / lower.src.h, upper.scale * 1.8);
    upper.ox = (w - upper.src.w * upper.scale) / 2;
    upper.oy = 0;
    lower.ox = (w - lower.src.w * lower.scale) / 2;
    lower.oy = upper.src.h * upper.scale + Gap;
  } else {
    const p = pieces[0];
    p.scale = Math.min(w / p.src.w, h / p.src.h);
    p.ox = (w - p.src.w * p.scale) / 2;
    p.oy = (h - p.src.h * p.scale) / 2;
  }
  return pieces;
}
