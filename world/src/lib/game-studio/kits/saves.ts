const MAX_VALUE_BYTES = 32 * 1024;

const reserved = (key: string) => key === "__proto__" || key === "constructor" || key === "prototype";

const isDataString = (s: string) => !s.includes("\0") && !/[\ud800-\udfff]/u.test(s);

const bytes = (s: string) => new TextEncoder().encode(s).length;

function record(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== "object") return false;
  const proto = Object.getPrototypeOf(raw);
  if (proto === Object.prototype || proto === null) return true;
  // A MessagePort can deliver plain objects from a different realm. Require
  // that realm's intrinsic Object prototype, never a class or custom chain.
  if (Object.getPrototypeOf(proto) !== null) return false;
  const ctor: unknown = Object.getOwnPropertyDescriptor(proto, "constructor")?.value;
  return typeof ctor === "function" && Object.getOwnPropertyDescriptor(ctor, "prototype")?.value === proto &&
    Function.prototype.toString.call(ctor) === Function.prototype.toString.call(Object);
}

export function validProgressValue(raw: unknown): boolean {
  const seen = new WeakSet<object>();
  let remaining = MAX_VALUE_BYTES;
  function visit(value: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 24) return false;
    if (value === null || typeof value === "boolean") return true;
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value === "string") return (remaining -= value.length) >= 0 && isDataString(value);
    if (typeof value !== "object" || seen.has(value) || Object.hasOwn(value, "toJSON")) return false;
    seen.add(value);
    const array = Array.isArray(value);
    if (array ? value.length > remaining : !record(value)) return false;
    let count = 0;
    for (const key in value) {
      if (!Object.hasOwn(value, key)) continue;
      if (array && key !== String(count)) return false;
      if ((remaining -= array ? 0 : key.length) < 0 || reserved(key) || !isDataString(key)) return false;
      const property = Object.getOwnPropertyDescriptor(value, key);
      if (!property || !("value" in property) || !visit(property.value, depth + 1)) return false;
      count++;
    }
    return !array || count === value.length;
  }
  return raw !== null && visit(raw, 0) && bytes(JSON.stringify(raw)) <= MAX_VALUE_BYTES;
}
