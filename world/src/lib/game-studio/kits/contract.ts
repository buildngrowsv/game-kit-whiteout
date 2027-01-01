export const KIT_LOCALES = [
  "en", "de", "es", "fr", "it", "pt-BR", "nl", "pl", "tr", "ar", "id", "ja", "ko", "th", "vi", "zh-TW",
] as const;

export const KIT_EVENTS = [
  "ready", "start", "choice", "checkpoint", "win", "loss", "restart", "error", "pause", "resume",
] as const;

export const KIT_LIMITS = {
  scriptBytes: 490 * 1024, sourceBytes: 3 * 1024 ** 2, sourceFiles: 64,
  assetBytes: 3 * 1024 ** 2, manifestBytes: 512 * 1024, guideBytes: 512 * 1024,
  assetSlots: 64, settings: 64, actions: 1024, replayMs: 20 * 60 * 1000,
} as const;

export type KitLocale = typeof KIT_LOCALES[number];

export type KitEvent = typeof KIT_EVENTS[number];

export type KitCopy = Record<KitLocale, string>;

export type KitConfig = Record<string, string | number | boolean>;

export type KitSetting = { key: string; label: KitCopy } & (
  | { type: "boolean"; default: boolean }
  | { type: "number"; min: number; max: number; step: number; default: number }
  | { type: "select"; options: { value: string; label: KitCopy }[]; default: string }
  | { type: "text"; maxLength: number; default: string }
);

export function isKitLocale(value: string): value is KitLocale {
  return (KIT_LOCALES as readonly string[]).includes(value);
}

export function isKitPath(path: string): boolean {
  return path.length > 0 && path.length <= 384 && !path.includes("..") &&
    path.split("/").every(part => /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,199}$/.test(part)
      && !part.endsWith(".") && !part.toLowerCase().endsWith(".genflick-incoming")
      && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
}

export function isKitKey(key: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key) && key !== "prototype" && !Object.hasOwn(Object.prototype, key);
}

export function acceptsKitValue(setting: KitSetting, value: unknown): boolean {
  switch (setting.type) {
    case "boolean": return typeof value === "boolean";
    case "text": return typeof value === "string" && value.length <= setting.maxLength &&
      !value.includes("\0") && !/[\uD800-\uDFFF]/u.test(value);
    case "select": return typeof value === "string" && setting.options.some(option => option.value === value);
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value) || value < setting.min || value > setting.max ||
          !(setting.step > 0) || !(setting.min < setting.max)) return false;
      const tick = Math.round((value - setting.min) / setting.step);
      const target = setting.min + tick * setting.step;
      const rounding = Number.EPSILON * 8 * Math.max(Math.abs(value), Math.abs(setting.min), Math.abs(target));
      return Number.isSafeInteger(tick) && Math.abs(value - target) <= Math.min(rounding, setting.step * 1e-6);
    }
  }
}

export type KitManifest = { settings: KitSetting[] };
