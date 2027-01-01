import { useErrorMessage } from "@/lib/localized-error";
import { useTranslate } from "@/lib/i18n";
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
  const tr = useTranslate();
  const describeError = useErrorMessage();
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Record<string, string>>();
  const [error, setError] = useState<unknown>(null);
  return (
    <form
      className="fields"
      onSubmit={handleSubmit(async (values) => {
        setError(null);
        try {
          const body: Row = {};
          for (const field of fields) {
            const { key, type } = field;
            const s = type === "password" ? values[key] : values[key]?.trim();
            if (!s && field.optional) continue;
            if (!s)
              throw Error(
                tr("{field} is required", {
                  field: tr(field.title || label(key)),
                }),
              );
            if (type === "email" && !z.email().safeParse(s).success)
              throw Error(tr("Check your email address"));
            if (
              key === "confirmPassword" &&
              s !== (values.newPassword || values.password)
            )
              throw Error(tr("Passwords must match"));
            if (
              type === "number" &&
              !z.coerce.number().finite().safeParse(s).success
            )
              throw Error(tr("Enter a valid number"));
            body[key] = type === "number" ? Number(s) : s;
          }
          await save(body);
        } catch (e) {
          setError(e);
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
            {tr(x.title || label(x.key))}
            {x.optional && <small>{tr(" (optional)")}</small>}
            {x.options ? (
              <select {...props}>
                <option value="">{tr("Choose…")}</option>
                {x.options.map((o) => {
                  const [v, n] = typeof o === "string" ? [o, label(o)] : o;
                  return (
                    <option key={v} value={v}>
                      {typeof o === "string" ? tr(n) : n}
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
                placeholder={x.placeholder ? tr(x.placeholder) : undefined}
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
      {error != null && <p role="alert">{describeError(error)}</p>}
      <Button type="submit" className="primary" disabled={isSubmitting}>
        {isSubmitting ? tr("Working…") : tr(submit)}
      </Button>
    </form>
  );
}
export function State({
  query,
}: {
  query: { isPending: boolean; error: Error | null; refetch: () => unknown };
}) {
  const tr = useTranslate();
  const describeError = useErrorMessage();
  return query.error ? (
    <div className="empty" role="alert">
      {describeError(query.error)}{" "}
      <button onClick={() => query.refetch()}>{tr("Retry")}</button>
    </div>
  ) : query.isPending ? (
    <div className="skeleton" role="status">
      {tr("Loading…")}
    </div>
  ) : null;
}
