import { Star } from 'lucide-react';

import { t } from '@/lib/i18n/runtime';

// Affichage (lecture seule) ou saisie (onChange) d'une note en etoiles.
export default function StarRating({ value = 0, size = 16, onChange, className = '' }) {
  const rounded = Math.round(value);
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role={onChange ? 'radiogroup' : 'img'} aria-label={t("{value} sur 5", { value })}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= rounded;
        const icon = <Star size={size} className={filled ? 'text-amber-400 fill-amber-400' : 'text-slate-300'} strokeWidth={1.8} />;
        if (!onChange) return <span key={star}>{icon}</span>;
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={star === rounded}
            aria-label={`${star}`}
            onClick={() => onChange(star)}
            className="p-0.5 transition-transform hover:scale-125"
          >
            {icon}
          </button>
        );
      })}
    </span>
  );
}
