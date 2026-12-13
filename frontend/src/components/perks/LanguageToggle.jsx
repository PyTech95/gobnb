import React from 'react';
import { Languages } from 'lucide-react';
import { setLang, useT } from '../../lib/i18n';

/** EN / हिं switch. */
export default function LanguageToggle({ className = '', compact = false }) {
  const t = useT();
  const hi = t.lang === 'hi';
  return (
    <button type="button" onClick={() => setLang(hi ? 'en' : 'hi')} data-testid="lang-toggle"
      aria-label={hi ? 'Switch to English' : 'हिंदी में देखें'}
      className={`inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 h-9 text-xs font-semibold text-stone-800 hover:border-stone-900 !min-h-0 ${className}`}>
      <Languages className="h-4 w-4" />
      {compact ? (hi ? 'EN' : 'हिं') : (
        <span><span className={hi ? 'text-stone-400' : ''}>EN</span> / <span className={hi ? '' : 'text-stone-400'}>हिंदी</span></span>
      )}
    </button>
  );
}
