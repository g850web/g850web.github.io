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
  "g850core.js": "sha256-eF3rvE9PWbWqS7Z6S9VKi9jEwVIAQzDFQVCEN20FmxU=",
  "g850core.wasm": "sha256-dF31ewUnPT9PW9/A5WJVU3X/scJDqn/0nRYE1R1yF2A=",
  "index.html": "sha256-OTo74grgZPfubZNWY1MG639uASE33NFEHGL2CytA6y0=",
  "js/afterimage.js": "sha256-x5yo7+KfPjVnAZo/MuMPTxifyrT8w5NbDvB5KGv1Nko=",
  "js/app.js": "sha256-sYFlwQPOSKsx6w69CvAhbLL7W5+S9K1Y/9V7iRZgbbU=",
  "js/audio-worklet.js": "sha256-xM9h7ZhEytfDhZew9RNFzKgG46hWa+WchKjb8ABZnzo=",
  "js/audio.js": "sha256-D+Z8wCXV3htdSPBWtgX5gls2dj9mYSFWFNuznr0K0RM=",
  "js/bindings.js": "sha256-ocEQpGhpDstSm9tgnDW/ts1kqU6hRR1qH5TNokNbcEg=",
  "js/builtin/basic.js": "sha256-lGiESEsSQ0S3lUQ+NxkkPRHKh8doB9qvWF77sN48ryg=",
  "js/builtin/bytes.js": "sha256-LE/Hy51GZFt2Y+LkwtRYIktu615H/0DQ2tidGEuDV2Q=",
  "js/builtin/cpu.js": "sha256-o4O/zj26mzpAm2ENrWLDEC0coqStcZAe6oIONZ4rLlk=",
  "js/builtin/drawing.js": "sha256-ygRy1gNm3UfuJ3L1i+XXMrzaWQRG0zyXVj/3g4bNS9E=",
  "js/builtin/editor.js": "sha256-y7PIjp7vD6Sx28NwSkpsmIzcfnI9qH6wHptqGPw4R+s=",
  "js/builtin/errors.js": "sha256-5R11XZROiHJIeA4NJJpTS/KCl+8bZusYhxX9QlSAqDc=",
  "js/builtin/expr.js": "sha256-jMx/TzM8Cg9FcXWQbQ50jgFwje400lD4hHG8EreLcq8=",
  "js/builtin/font.js": "sha256-aRj70ZTzWohZ/eFWFtjzScOb0lF3oxOd0etQCVejLcA=",
  "js/builtin/image.js": "sha256-MPnTOmXWoqEutt8JBZ4AZgMRHHLOdpVZ7pz7+OE5gE8=",
  "js/builtin/keys.js": "sha256-LhXxXeTuRHGg3DM9j9OdgT8CnZHUhvQM/fwP4b9QYuU=",
  "js/builtin/listview.js": "sha256-Wz3sMiUhhXcXb+0Tn8oy8/N1xk86EiWAIYfy+3uEfa4=",
  "js/builtin/machine.js": "sha256-4LjNM8XQk5jwLZvQ+w1oPsR22NxGCIv+Wu1v3GRAGfI=",
  "js/builtin/math.js": "sha256-L4I3UcgbQwpvQQ89fKGTE2cvl+lT65dsIUqtezrVrNg=",
  "js/builtin/monitor.js": "sha256-GKgkz7nyM0ux3rmv2o9lEhWOZoIKw6eL7bAvWKcEfRo=",
  "js/builtin/num.js": "sha256-6V1v3upWZNIkWs6UqjNAtdp6zmsTn2lq3uKG4qXaObs=",
  "js/builtin/program.js": "sha256-gSq6/yRX4s8ZMQqMdbWn5UN1XDB98iNSMIybfJeVVVI=",
  "js/builtin/rom.js": "sha256-cGbtvSso0XP8g/HuuI8GyIUVFoCRYiV/rITsZvyU3uw=",
  "js/builtin/screen.js": "sha256-Ey9wzjTK6uqDpec5qL+UNU1hZkCI/eeG27vWxuSOJH8=",
  "js/builtin/statements.js": "sha256-8xmhN06TNlfU1ip5adQIaNl6UYWZfe2SAv4tqO+jV6c=",
  "js/builtin/system.js": "sha256-LyqtNl7SeN01+ZWFjzwzVHthksKJ+ySZKNMFOIy25BM=",
  "js/builtin/tables.js": "sha256-LQbOBr7Ghk+3NenD3vQwexh9Y5aaiHEyNbTFDFjsaSI=",
  "js/builtin/tokenizer.js": "sha256-4eSGiD4HjHXVg9ozqwu/ykhC/FSYqB8vuODnoNcww/8=",
  "js/builtin/using.js": "sha256-CZMkX4f3jSJv6H1R9oHOewYJKOLPrsbphwacL34Lp5Q=",
  "js/builtin/vars.js": "sha256-G6s6p6vNJHRct9Qc3L8xx17U83PUH4q85RS4tIpmYxU=",
  "js/casedraw.js": "sha256-QwqKNeRRNctlPwZ1GCcFPOfuo8KP5ydaKQJnRBNRuCA=",
  "js/core.js": "sha256-fV9lg2T5lZFxg9AqeTJZZLijQEDLVCTkhY74PrZpPnU=",
  "js/gamepad.js": "sha256-PGKgP6/imnzx6Crd3LAx/9sWHqFuf5WlOZ283inuvUw=",
  "js/keyboard.js": "sha256-3SlYA6JXNn6d2/lzV/51ENI4BhFSsuuaMzs4nK1t4dU=",
  "js/lang.js": "sha256-D3buM4EAibr+AtULCTDucPS2L9PSrxlw2qDSX9UGuTM=",
  "js/layout.js": "sha256-oiOshQ20G70rSWTnMI0mSj1gSepu97xFAaK5jvcsZ2Q=",
  "js/lcd.js": "sha256-pp1T8B1TJqO9hzIpOGbv66scBm1PRlhTKdoHf9B2V/k=",
  "js/package.js": "sha256-6cmtvLLXHFTJ7rtMr4VhUeA6nghkXilgHfargwz5jAw=",
  "js/recorder.js": "sha256-3ST1OpEPu/gEpws45NqaglHftAWXlv8NfuJWKORQ7kA=",
  "js/romload.js": "sha256-WywexP4monAGDXUWoWIJo07ACSd03gNzpHcUhbzU1bc=",
  "js/screen.js": "sha256-EQOexZbQC+xcACFUb5kofx7n2PYIcd5YTyDySDdnW8w=",
  "js/store.js": "sha256-NhXT25n4PiURea/kxQPaHh4RemteL1L5Pgq9hubUrWg=",
  "js/ui/controls.js": "sha256-5JLKVU171fHsNv8Tujg47TNihEp6wcOT9K5YEZg0vbU=",
  "js/ui/dom.js": "sha256-vWtyLtBMvWCgZLdU+LV/tcOWFP+3Elz/LB5X0NJxrus=",
  "js/ui/helpwindow.js": "sha256-OAok7s3kab7fBQuaqXbHco9NKSPJ4LDCgWzrCgvx0zA=",
  "js/ui/homescreen.js": "sha256-ojxBbp5yAoxSZfFOFVMvZ5Cg9IrIbqIB0qtxMvJW7Z0=",
  "js/ui/keysettings.js": "sha256-qpzlNJFGJUeVo45ROnEOPMpM36MkxhjXa1lUWhQxTyY=",
  "js/ui/loadwindow.js": "sha256-2hkyGGmM3uXgyNwHqoCpkDdxEqY2eCH8iXJMPGjk5a8=",
  "js/ui/machine.js": "sha256-Q93Hk5XO7WbFUJVnTynyI3T+lRLXmjCty602WRmxVDo=",
  "js/ui/mainloop.js": "sha256-L0jEf9ovYD0oHZr/zXZLZz2DZOy7EuVZDrCdLx5uwr4=",
  "js/ui/message.js": "sha256-UWUdU69x+p7N9HM0T5uyXCSSMeEee+8VCflnGi/7ZMQ=",
  "js/ui/offline.js": "sha256-9/kRQfYW9A9b5eRkAbC4ESy+WKqX7GjTHxh7kms2GkM=",
  "js/ui/recordwindow.js": "sha256-s9wO9yIfSnalORbeR5cadPzZ2G2mhka9JCdlnURWxtc=",
  "js/ui/romwindow.js": "sha256-J1HOzIsbTezF0JNFvmTqa144LcJEP9Hps+icxp6TJ/8=",
  "js/ui/saving.js": "sha256-ttRgIofu5wra3Q5sro5LKECIEwxKbT+o56aZRI1+4aI=",
  "js/ui/toolbar.js": "sha256-0PoUNEMPccdluzE8131s/cJ4YC450RRNaXF4ap6AU+8=",
  "js/ui/touchpad.js": "sha256-loyqgoDd56ZUZWaEnb7N0w+DIzM22cU/F4CmTdeusoE=",
  "js/ui/urlprogram.js": "sha256-78Fwdu+gUmNpAmmAGAcEkQxqNZxZ+XXYgkSw5MFFkmk=",
  "js/ui/view.js": "sha256-4V9Fk7cW6vc3zAxADRfINkZrREV4z7QW0rZrf7SozTU=",
  "js/ui/volume.js": "sha256-p79cLj+Cy4ocfnnBpnNBQiMRzykcJhgdhCMx0itNE80=",
  "manifest.webmanifest": "sha256-0O2fNmhFIqfB+ij42KGfemFSRop+I8n0HcUtzx18Fhg=",
  "manifest_en.webmanifest": "sha256-tBNqORBPbfvNCsJRONONFcEKGIvJWYJzE2oklr8+e38=",
};
const Version = "8dc59cd957ea";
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
