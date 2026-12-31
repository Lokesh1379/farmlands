import { useForm } from "react-hook-form";
import { z } from "zod";
import { useState } from "react";
import { Button } from "./ui/button";
import { label, type Row } from "@/lib/api";
export type Option = string | [string, string];
export type Field = {
  key: string;
  title?: string;
  type?: string;
  options?: Option[];
  optional?: boolean;
  value?: string | number;
  min?: number;
  max?: number;
  placeholder?: string;
};
export const f = (
  key: string,
  title?: string,
  type?: string,
  optional = false,
): Field => ({ key, title, type, optional });
export const choice = (
  key: string,
  options: Option[],
  title?: string,
): Field => ({ key, options, title });
export const num = (
  key: string,
  title?: string,
  min = 0,
  value?: number,
): Field => ({ key, title, type: "number", min, value });
export function Form({
  fields,
  submit,
  save,
  initial = {},
}: {
  fields: Field[];
  submit: string;
  save: (body: Row) => Promise<void>;
  initial?: Row;
}) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Record<string, string>>();
  const [error, setError] = useState("");
  return (
    <form
      className="fields"
      onSubmit={handleSubmit(async (values) => {
        setError("");
        try {
          const body: Row = {};
          for (const field of fields) {
            const { key, type } = field;
            const s = type === "password" ? values[key] : values[key]?.trim();
            if (!s && field.optional) continue;
            if (!s) throw Error((field.title || label(key)) + " is required");
            if (type === "email" && !z.email().safeParse(s).success)
              throw Error("Check your email address");
            if (
              key === "confirmPassword" &&
              s !== (values.newPassword || values.password)
            )
              throw Error("Passwords must match");
            if (
              type === "number" &&
              !z.coerce.number().finite().safeParse(s).success
            )
              throw Error("Enter a valid number");
            body[key] = type === "number" ? Number(s) : s;
          }
          await save(body);
        } catch (e) {
          setError((e as Error).message);
        }
      })}
    >
      {fields.map((x) => {
        const props = {
          ...register(x.key),
          defaultValue: String(initial[x.key] ?? x.value ?? ""),
          required: !x.optional,
        };
        return (
          <label key={x.key}>
            {x.title || label(x.key)}
            {x.optional && <small> (optional)</small>}
            {x.options ? (
              <select {...props}>
                <option value="">Choose…</option>
                {x.options.map((o) => {
                  const [v, n] = typeof o === "string" ? [o, label(o)] : o;
                  return (
                    <option key={v} value={v}>
                      {n}
                    </option>
                  );
                })}
              </select>
            ) : x.type === "textarea" ? (
              <textarea {...props} />
            ) : (
              <input
                {...props}
                type={x.type || "text"}
                step={x.type === "number" ? "any" : undefined}
                min={x.min}
                max={x.max}
                placeholder={x.placeholder}
                autoComplete={
                  x.type === "password"
                    ? x.key === "currentPassword"
                      ? "current-password"
                      : "new-password"
                    : undefined
                }
              />
            )}
          </label>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" className="primary" disabled={isSubmitting}>
        {isSubmitting ? "Working…" : submit}
      </Button>
    </form>
  );
}
export function State({
  query,
}: {
  query: { isPending: boolean; error: Error | null; refetch: () => unknown };
}) {
  return query.error ? (
    <div className="empty" role="alert">
      {query.error.message}{" "}
      <button onClick={() => query.refetch()}>Retry</button>
    </div>
  ) : query.isPending ? (
    <div className="skeleton" role="status">
      Loading…
    </div>
  ) : null;
}
