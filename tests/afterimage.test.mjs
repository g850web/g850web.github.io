// 実機に近い残像（docs/js/afterimage.js）を Node で確かめる：点いたまま・消えたままで端の濃さになるか、
// 半分点滅の濃さが測った値に近いか、フレームの長さで結果が変わらないか。
import { Afterimage } from "../docs/js/afterimage.js";

let failed = 0;
/**
 * 確かめたことを出す。
 * @param {string} name 何を確かめたか。
 * @param {boolean} ok 正しいか。
 * @param {unknown} [detail] 一緒に出す値。
 */
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
}
/** 先頭のドットだけが share（0〜255）の割合で点く本体のまね。 */
const fakeCore = () => ({
  share: 0,
  scan(out) {
    return out.fill(0).fill(this.share, 0, 1);
  },
  duty(out) {
    return this.scan(out);
  },
});
/**
 * 残像を使う設定で、seconds 秒を dt 秒ずつ進めた先頭のドットの濃さ。
 * @param {number} share 点く割合（0〜255）。
 * @param {number} seconds 秒。
 * @param {number} dt 1 フレームの秒。
 * @returns {number}
 */
function shadeAfter(share, seconds, dt) {
  const core = fakeCore(),
    afterimage = new Afterimage();
  afterimage.real = true;
  afterimage.step(core, 0);
  core.share = share;
  let shade = 0;
  for (let t = 0; t < seconds - 1e-9; t += dt) shade = afterimage.step(core, dt)[0];
  return shade;
}

check("消えたままなら 0", shadeAfter(0, 1, 1 / 60) === 0);
check("点いたままなら 255", Math.abs(shadeAfter(255, 2, 1 / 60) - 255) < 0.5, shadeAfter(255, 2, 1 / 60));
// 半分点滅は、実機の光の量で 0.36。描く濃さは色の混ぜ方なので、真ん中より薄く、消えたままより濃い。
const half = shadeAfter(128, 2, 1 / 60);
check("半分点滅は、真ん中より薄い", half > 20 && half < 128, half);
const fast = shadeAfter(255, 0.2, 1 / 120),
  slow = shadeAfter(255, 0.2, 1 / 30);
check("フレームの長さで、途中の濃さが変わらない", Math.abs(fast - slow) < 1, [fast, slow]);

if (failed) {
  console.log(`${failed} 件の失敗`);
  process.exit(1);
}
console.log("afterimage ok");
