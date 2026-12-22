// SPDX-License-Identifier: GPL-2.0-or-later
// オフラインでも動くように、このサイトのファイルをブラウザに残す Service Worker。
//
// 一覧のファイルをすべて、中身が sha256 の値と合うことを確かめてから残す。1 つでも合わなければ（公開の途中など）、
// この版は使わず、次に開いたときにやり直す。だから、新しいファイルと古いファイルが混ざることはない。
// 残したあとは、つながっていても残したファイルで開く。新しい版は、開いているページがすべて閉じられるか、
// ページの「更新」を押すまで待つ（js/ui/offline.js）。

// ---- ここから（tools/offline.mjs が書く） ----
const Files = {
  "css/style.css": "sha256-BQ4YpIymMmWebMydlHlxEV9jlUMK1SN631yJ3TAnxBI=",
  "g850core.js": "sha256-CoNUcsvcLFNgNwfPt7+ofyeaZ3UqpuytdPqOO6s1m4I=",
  "g850core.wasm": "sha256-kxEpOcnvrFEDT1y8J8OO/4RQ+KpHSV7SzgwuriCZ2+4=",
  "index.html": "sha256-8AxBOHTLF0pShxiCCgjT8t8VtMQzqDWG9aaKjYBvOOs=",
  "js/afterimage.js": "sha256-x5yo7+KfPjVnAZo/MuMPTxifyrT8w5NbDvB5KGv1Nko=",
  "js/app.js": "sha256-gg45sb3tWw+2m4Suul5m2OskVty5/BUOFXd06DqL3C0=",
  "js/audio-worklet.js": "sha256-xM9h7ZhEytfDhZew9RNFzKgG46hWa+WchKjb8ABZnzo=",
  "js/audio.js": "sha256-D+Z8wCXV3htdSPBWtgX5gls2dj9mYSFWFNuznr0K0RM=",
  "js/bindings.js": "sha256-ocEQpGhpDstSm9tgnDW/ts1kqU6hRR1qH5TNokNbcEg=",
  "js/casedraw.js": "sha256-QwqKNeRRNctlPwZ1GCcFPOfuo8KP5ydaKQJnRBNRuCA=",
  "js/core.js": "sha256-fV9lg2T5lZFxg9AqeTJZZLijQEDLVCTkhY74PrZpPnU=",
  "js/gamepad.js": "sha256-PGKgP6/imnzx6Crd3LAx/9sWHqFuf5WlOZ283inuvUw=",
  "js/keyboard.js": "sha256-kA09T08b34mm3f8YlcU16qaz3Cw6UAsXpOzmEh1ix0Y=",
  "js/lang.js": "sha256-D3buM4EAibr+AtULCTDucPS2L9PSrxlw2qDSX9UGuTM=",
  "js/layout.js": "sha256-oiOshQ20G70rSWTnMI0mSj1gSepu97xFAaK5jvcsZ2Q=",
  "js/lcd.js": "sha256-pp1T8B1TJqO9hzIpOGbv66scBm1PRlhTKdoHf9B2V/k=",
  "js/recorder.js": "sha256-3ST1OpEPu/gEpws45NqaglHftAWXlv8NfuJWKORQ7kA=",
  "js/screen.js": "sha256-EQOexZbQC+xcACFUb5kofx7n2PYIcd5YTyDySDdnW8w=",
  "js/store.js": "sha256-NhXT25n4PiURea/kxQPaHh4RemteL1L5Pgq9hubUrWg=",
  "js/ui/controls.js": "sha256-5JLKVU171fHsNv8Tujg47TNihEp6wcOT9K5YEZg0vbU=",
  "js/ui/dom.js": "sha256-vWtyLtBMvWCgZLdU+LV/tcOWFP+3Elz/LB5X0NJxrus=",
  "js/ui/helpwindow.js": "sha256-OAok7s3kab7fBQuaqXbHco9NKSPJ4LDCgWzrCgvx0zA=",
  "js/ui/homescreen.js": "sha256-ojxBbp5yAoxSZfFOFVMvZ5Cg9IrIbqIB0qtxMvJW7Z0=",
  "js/ui/keysettings.js": "sha256-qpzlNJFGJUeVo45ROnEOPMpM36MkxhjXa1lUWhQxTyY=",
  "js/ui/machine.js": "sha256-e9lCbJHPU2WnQu6LnGpi4gnOiq7Lym4H4f6yjbcsH4E=",
  "js/ui/mainloop.js": "sha256-L0jEf9ovYD0oHZr/zXZLZz2DZOy7EuVZDrCdLx5uwr4=",
  "js/ui/message.js": "sha256-UWUdU69x+p7N9HM0T5uyXCSSMeEee+8VCflnGi/7ZMQ=",
  "js/ui/offline.js": "sha256-9/kRQfYW9A9b5eRkAbC4ESy+WKqX7GjTHxh7kms2GkM=",
  "js/ui/recordwindow.js": "sha256-s9wO9yIfSnalORbeR5cadPzZ2G2mhka9JCdlnURWxtc=",
  "js/ui/romwindow.js": "sha256-9fLBb5BFaCT+BhCb+twwYQ3/2DtrMvFu5HdctQ5hAgs=",
  "js/ui/saving.js": "sha256-ZUAW1SJcn/ku4A2Kg5UQOHZT6TGlZEIm7Wm/Ut10SoY=",
  "js/ui/toolbar.js": "sha256-0PoUNEMPccdluzE8131s/cJ4YC450RRNaXF4ap6AU+8=",
  "js/ui/touchpad.js": "sha256-loyqgoDd56ZUZWaEnb7N0w+DIzM22cU/F4CmTdeusoE=",
  "js/ui/urlprogram.js": "sha256-78Fwdu+gUmNpAmmAGAcEkQxqNZxZ+XXYgkSw5MFFkmk=",
  "js/ui/view.js": "sha256-4V9Fk7cW6vc3zAxADRfINkZrREV4z7QW0rZrf7SozTU=",
  "js/ui/volume.js": "sha256-p79cLj+Cy4ocfnnBpnNBQiMRzykcJhgdhCMx0itNE80=",
  "manifest.webmanifest": "sha256-0O2fNmhFIqfB+ij42KGfemFSRop+I8n0HcUtzx18Fhg=",
  "manifest_en.webmanifest": "sha256-tBNqORBPbfvNCsJRONONFcEKGIvJWYJzE2oklr8+e38=",
};
const Version = "d3e5eea4e12b";
// ---- ここまで ----

/** この版のファイルを入れる所。同じサイト（origin）にほかのページがあっても混ざらないように、場所も名前に入れる。 */
const Prefix = `pokecomg850 ${self.registration.scope} `,
  CacheName = Prefix + Version;

/**
 * 一覧のファイルを 1 つ読み、中身を確かめる。ブラウザが覚えているものは、変わっていないとサーバーが答えたときだけ使う。
 * それでも中身が合わなければ（古いものを覚えていた）、覚えているものを使わずに読み直す。
 * @param {string} name ファイルの名前。
 * @returns {Promise<Response>} 中身が合わなければ reject する。
 */
function load(name) {
  const ask = cache => fetch(name, { cache, integrity: Files[name] });
  return ask("no-cache").catch(() => ask("reload"));
}

self.addEventListener("install", e => {
  const keep = async () => {
    const names = Object.keys(Files),
      files = await Promise.all(names.map(load)), // すべてそろってから入れる
      cache = await caches.open(CacheName);
    await Promise.all(names.map((name, i) => cache.put(name, files[i])));
  };
  e.waitUntil(keep());
});

self.addEventListener("activate", e => {
  const tidy = async () => {
    for (const name of await caches.keys())
      if (name.startsWith(Prefix) && name !== CacheName) await caches.delete(name);
    await self.clients.claim(); // 初めて開いたページも、次に開くのを待たずに受け持つ
  };
  e.waitUntil(tidy());
});

self.addEventListener("message", e => {
  if (e.data === "activate") self.skipWaiting();
});

self.addEventListener("fetch", e => {
  const { scope } = self.registration,
    url = e.request.url.replace(/[?#].*/, "");
  if (e.request.method !== "GET" || !url.startsWith(scope)) return; // ほかのサイトのプログラムなどは、そのまま通す
  const name = url.slice(scope.length) || "index.html";
  if (!Object.hasOwn(Files, name)) return;
  const answer = async () => {
    const cache = await caches.open(CacheName);
    return (await cache.match(name, { ignoreVary: true })) ?? fetch(e.request); // ブラウザが消していたら、読みに行く
  };
  e.respondWith(answer());
});
