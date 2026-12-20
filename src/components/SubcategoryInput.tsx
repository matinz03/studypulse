import { useId } from 'react';
import type { SubjectStat } from '../types';

export function subjectSubcategories(subject: string, breakdown: SubjectStat[]) {
  const normalized = subject.trim().toLowerCase();
  const stats = breakdown.find((item) => item.name.toLowerCase() === normalized);
  return (stats?.subcategories ?? []).flatMap(({ name }) => name ? [name] : []);
}

interface SubcategoryInputProps {
  value: string;
  onChange: (value: string) => void;
  options?: string[];
  disabled?: boolean;
}

export function SubcategoryInput({ value, onChange, options = [], disabled }: SubcategoryInputProps) {
  const listId = useId();

  return (
    <div className="grid min-w-0 gap-1.5">
      <label className="grid min-w-0 gap-1 text-xs font-bold text-slate-300">
        <span>Subcategory <span className="font-normal text-slate-400">(optional)</span></span>
        <div className="relative">
          <input
            className="min-w-0 w-full min-h-10 px-3 py-2 pr-8 sp-input text-sm font-medium disabled:opacity-70"
            type="text"
            maxLength={40}
            list={options.length ? listId : undefined}
            autoComplete="off"
            placeholder="e.g. Video or Exercise"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
          />
          {value && !disabled && (
            <button
              type="button"
              aria-label="Clear subcategory"
              onClick={() => onChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sp-fg-muted)] hover:text-[var(--sp-fg)] cursor-pointer text-sm"
            >
              ×
            </button>
          )}
        </div>
        {options.length > 0 && (
          <datalist id={listId}>
            {options.map((option) => <option value={option} key={option} />)}
          </datalist>
        )}
      </label>
      {options.length > 0 && !disabled && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Quick subcategory picks">
          {options.slice(0, 4).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                value === opt ? 'sp-tab-active' : 'sp-badge hover:opacity-90'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
