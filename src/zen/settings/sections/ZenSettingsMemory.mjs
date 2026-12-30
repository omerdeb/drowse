/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  ZenLiteTabUnloader: "resource:///modules/zen/ZenLiteTabUnloader.sys.mjs",
});

const kRefreshMs = 2000;
const kSoftLimitPref = "zenlite.unloader.soft-budget-mb";
const kHardLimitPref = "zenlite.unloader.hard-budget-mb";
// Tabs start falling asleep sooner once this share of the limit is in use.
const kSoftShare = 0.65;

export class ZenSettingsMemory {
  #timer = null;

  constructor(settings) {
    this.settings = settings;
    this.#initList("after", "zenlite.unloader.after-seconds");
    this.#initList("live", "zenlite.unloader.max-live-tabs");
    this.#initList("limit", kHardLimitPref, megabytes =>
      Services.prefs.setIntPref(
        kSoftLimitPref,
        Math.round(megabytes * kSoftShare)
      )
    );
    window.addEventListener("unload", () => this.#stop(), { once: true });
  }

  get actions() {
    return {
      "sleep-tabs-now": async () => {
        await lazy.ZenLiteTabUnloader.sleepNow();
        await this.#refresh();
      },
    };
  }

  onPaneShown(pane) {
    this.#stop();
    if (pane == "memory") {
      this.#refresh();
      this.#timer = window.setInterval(() => this.#refresh(), kRefreshMs);
    }
  }

  #stop() {
    window.clearInterval(this.#timer);
    this.#timer = null;
  }

  #initList(name, pref, onPick) {
    const list = document.getElementById(`zen-settings-memory-${name}`);
    this.settings.watchPrefs([pref], () => {
      list.disabled = Services.prefs.prefIsLocked(pref);
      this.#show(list, Services.prefs.getIntPref(pref));
    });
    list.addEventListener("command", () => {
      const value = parseInt(list.value, 10);
      Services.prefs.setIntPref(pref, value);
      onPick?.(value);
    });
  }

  /** A value set in about:config has no item of its own, so it gets one. */
  #show(list, value) {
    list.querySelector("[data-custom]")?.remove();
    if (!list.querySelector(`menuitem[value="${value}"]`)) {
      const item = list.menupopup.insertBefore(
        document.createXULElement("menuitem"),
        list.menupopup.firstElementChild
      );
      item.toggleAttribute("data-custom", true);
      item.value = String(value);
      const [id, args] = {
        "zen-settings-memory-after": ["seconds", { seconds: value }],
        "zen-settings-memory-live": ["tabs-count", { count: value }],
        "zen-settings-memory-limit": ["megabytes", { megabytes: value }],
      }[list.id];
      document.l10n.setAttributes(
        item,
        `zen-settings-window-memory-${id}`,
        args
      );
    }
    list.value = String(value);
  }

  async #refresh() {
    const { awake, asleep } = lazy.ZenLiteTabUnloader.countTabs();
    document.l10n.setAttributes(
      document.getElementById("zen-settings-memory-tabs"),
      "zen-settings-window-memory-tabs",
      { awake, asleep }
    );
    const kilobytes = await lazy.ZenLiteTabUnloader.getBrowserTreeMemoryKb();
    if (window.closed || !kilobytes) {
      return;
    }
    document.l10n.setAttributes(
      document.getElementById("zen-settings-memory-in-use"),
      "zen-settings-window-memory-megabytes",
      { megabytes: Math.round(kilobytes / 1024) }
    );
  }
}
