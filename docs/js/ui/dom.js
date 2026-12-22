// SPDX-License-Identifier: GPL-2.0-or-later
// ページの部品を扱う小さな道具。

/**
 * id の要素を取る。
 * @param {string} id 要素の id。
 * @returns {HTMLElement | null}
 */
export const $ = id => document.getElementById(id);

/**
 * ボタンを押したときにすることを決める。form の中のボタンでも、送信（ダイアログを閉じる）はしない。
 * @param {string} id ボタンの id。
 * @param {() => unknown} action すること。
 */
export const onClick = (id, action) =>
  $(id).addEventListener("click", e => {
    e.preventDefault();
    action();
  });
