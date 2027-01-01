// @genflick-pure
import { z } from "zod";
import { KIT_LOCALES, acceptsKitValue, isKitKey, isKitPath, type KitLocale } from "./contract.ts";

/** Shared file-format rules for inline games and streamed worlds. */
export const version = z.string().regex(/^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/, "Expected major.minor.patch");
export const text = (max: number) => z.string().max(max).refine(value => value.trim() && !/[\0\uD800-\uDFFF]/u.test(value),
  "Expected nonblank Unicode text without NUL");
export function copy(max: number) {
  const value = text(max);
  const shape = Object.fromEntries(KIT_LOCALES.map(locale => [locale, value])) as Record<KitLocale, typeof value>;
  return z.object(shape).strict();
}
export const key = z.string().refine(isKitKey, "Use a non-reserved ASCII identifier up to 64 characters");
export const pathName = z.string().refine(isKitPath, "Use a portable, package-relative path without URL escapes or traversal");
export const field = { key, label: copy(256) };
const number = z.number().finite().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
export const setting = z.discriminatedUnion("type", [
  z.object({ ...field, type: z.literal("boolean"), default: z.boolean() }).strict(),
  z.object({ ...field, type: z.literal("number"), min: number, max: number, step: number.positive(), default: number }).strict(),
  z.object({ ...field, type: z.literal("text"), default: z.string(), maxLength: z.number().int().min(1).max(8192) }).strict(),
  z.object({
    ...field, type: z.literal("select"), default: text(128),
    options: z.array(z.object({ value: text(128), label: copy(256) }).strict()).min(2).max(128),
  }).strict(),
]).superRefine((item, ctx) => {
  if (item.type === "number") {
    const count = (item.max - item.min) / item.step;
    if (!(count >= 1 && count <= Number.MAX_SAFE_INTEGER) || item.min + item.step === item.min) {
      ctx.addIssue({ code: "custom", path: ["step"], message: "Range must contain at least two distinct, representable ticks" });
    }
  }
  if (item.type === "select") unique(item.options.map(o => o.value), ctx, "options");
  if (!acceptsKitValue(item, item.default)) {
    ctx.addIssue({ code: "custom", path: ["default"], message: "Default must be a valid edit for " + item.key });
  }
});

export function unique(items: string[], ctx: z.RefinementCtx, field: string) {
  const seen = new Set<string>();
  items.forEach((value, index) => {
    if (seen.has(value)) ctx.addIssue({ code: "custom", path: [field, index], message: "Duplicate " + value });
    seen.add(value);
  });
}
