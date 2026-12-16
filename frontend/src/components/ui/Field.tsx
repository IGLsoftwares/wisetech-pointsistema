import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const control =
  'w-full rounded-lg border border-line-strong bg-input text-sm text-fg placeholder:text-subtle transition-colors outline-none ' +
  'focus:border-primary focus:ring-3 focus:ring-primary-soft disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger';

interface FieldWrapProps {
  label?: string;
  error?: string;
  hint?: ReactNode;
  id: string;
  children: ReactNode;
  required?: boolean;
  className?: string;
}

export function FieldWrap({ label, error, hint, id, children, required, className }: FieldWrapProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className, 'max-sm:w-full')}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
          {required && <span className="ml-0.5 text-muted">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-xs text-fg before:size-1.5 before:shrink-0 before:rounded-full before:bg-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  wrapperClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, icon, className, wrapperClassName, id, type, required, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <FieldWrap label={label} error={error} hint={hint} id={inputId} required={required} className={wrapperClassName}>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-subtle [&_svg]:size-4">{icon}</span>}
        <input
          ref={ref}
          id={inputId}
          type={isPassword && show ? 'text' : type}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          required={required}
          className={cn(control, 'h-10 px-3', icon && 'pl-9', isPassword && 'pr-10', className)}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-subtle hover:text-fg"
            aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    </FieldWrap>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  wrapperClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, className, wrapperClassName, id, children, required, ...rest },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <FieldWrap label={label} error={error} hint={hint} id={selectId} required={required} className={wrapperClassName}>
      <select
        ref={ref}
        id={selectId}
        aria-invalid={!!error || undefined}
        required={required}
        className={cn(control, 'h-10 appearance-none bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat px-3 pr-9', className)}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
        {...rest}
      >
        {children}
      </select>
    </FieldWrap>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, className, wrapperClassName, id, required, ...rest },
  ref,
) {
  const autoId = useId();
  const tid = id ?? autoId;
  return (
    <FieldWrap label={label} error={error} hint={hint} id={tid} required={required} className={wrapperClassName}>
      <textarea ref={ref} id={tid} aria-invalid={!!error || undefined} required={required} className={cn(control, 'min-h-20 px-3 py-2', className)} {...rest} />
    </FieldWrap>
  );
});
