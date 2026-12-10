import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Avatar from '@/components/shared/avatar';
import StarRating from '@/components/bots/starRating';
import { useToast } from '@/lib/toastContext';

import { t } from '@/lib/i18n/runtime';

// Avis d'un bot : liste + formulaire pour noter (1 a 5 etoiles, modifiable).
export default function BotReviews({ bot, canReview, onBotChanged }) {
  const { showToast } = useToast();
  const [reviews, setReviews] = useState(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await fetch(`/api/bots/${bot.id}/reviews`).then((r) => r.json());
    if (!data.success) return;
    setReviews(data.reviews);
    if (data.myReview) {
      setStars(data.myReview.stars);
      setComment(data.myReview.comment || '');
    }
  }, [bot.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(event) {
    event.preventDefault();
    if (!stars) return;
    setSaving(true);
    try {
      const data = await fetch(`/api/bots/${bot.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stars, comment })
      }).then((r) => r.json());
      if (!data.success) {
        showToast({ title: t("Erreur"), message: data.message, type: 'error', playSound: false });
        return;
      }
      showToast({ title: t("Merci pour votre avis"), type: 'success', playSound: false });
      onBotChanged && onBotChanged(data.bot);
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="nx-card p-5 sm:p-6 space-y-5">
      <h2 className="font-display text-lg font-bold text-slate-900">{t("Avis")}</h2>

      {canReview && (
        <form onSubmit={submit} className="space-y-3 rounded-xl2 bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-800">{t("Votre note")}</p>
          <StarRating value={stars} size={26} onChange={setStars} />
          <textarea
            className="nx-field min-h-[64px]"
            value={comment}
            maxLength={300}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("Un commentaire (facultatif)")}
          />
          <button type="submit" className="nx-btn-primary nx-btn-sm" disabled={!stars || saving}>
            {saving && <Loader2 size={14} className="animate-spin" />} {t("Publier mon avis")}
          </button>
        </form>
      )}

      {reviews === null ? (
        <div className="nx-skeleton h-16" />
      ) : reviews.length === 0 ? (
        <p className="text-sm text-slate-500">{t("Aucun avis pour le moment.")}</p>
      ) : (
        <ul className="space-y-4">
          {reviews.map((review) => (
            <li key={review.userId} className="flex gap-3">
              <Avatar src={review.user.avatar} firstName={review.user.firstName} lastName={review.user.lastName} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">{review.user.firstName} {review.user.lastName}</span>
                  <StarRating value={review.stars} size={13} />
                </div>
                {review.comment && <p className="text-sm text-slate-600 mt-0.5 break-words">{review.comment}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
