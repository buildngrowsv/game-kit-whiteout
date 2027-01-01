// @genflick-pure
import { acceptsKitValue, type KitConfig, type KitManifest } from "./contract.ts";

/** Validate an edit against one version's settings without loading any game or catalogue. */
export function kitDefaults(kit: Pick<KitManifest, "settings">): KitConfig {
  return Object.fromEntries(kit.settings.map(setting => [setting.key, setting.default]));
}

export function parseKitConfig(kit: Pick<KitManifest, "settings">, raw: unknown): KitConfig | null {
  if (raw === undefined) return kitDefaults(kit);
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const prototype = Object.getPrototypeOf(raw);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const result = kitDefaults(kit);
  const keys = Reflect.ownKeys(raw);
  if (keys.length > kit.settings.length) return null;
  for (const key of keys) {
    if (typeof key !== "string" || !Object.hasOwn(result, key)) return null;
    const field = Object.getOwnPropertyDescriptor(raw, key);
    const setting = kit.settings.find(item => item.key === key);
    if (!field?.enumerable || !("value" in field) || !setting || !acceptsKitValue(setting, field.value)) return null;
    result[key] = field.value;
  }
  return result;
}
