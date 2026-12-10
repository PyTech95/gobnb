import React from 'react';
import { Star } from 'lucide-react';

export default function Stars({ value = 0, size = 16, onChange, label }) {
  return (
    <div className="flex items-center gap-1" role={onChange ? 'radiogroup' : undefined} aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange && onChange(n)}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={onChange ? 'p-1 -m-0.5 active:scale-90 transition-transform' : 'cursor-default'}
        >
          <Star style={{ width: size, height: size }} className={n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-stone-300'} />
        </button>
      ))}
    </div>
  );
}
