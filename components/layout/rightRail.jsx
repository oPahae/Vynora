import VerifiedBadge from '@/components/shared/verifiedBadge';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Flame, ArrowRight, ArrowUpRight } from 'lucide-react';
import Avatar from '@/components/shared/avatar';
import FriendButton from '@/components/friends/friendButton';
import { APP_NAME } from '@/lib/constants';

import { t } from '@/lib/i18n/runtime';

const RANK_TONES = [
  'bg-amber-100 text-amber-700',
  'bg-brand-100 text-brand-700',
  'bg-violet-100 text-violet-700',
  'bg-emerald-100 text-emerald-700',
  'bg-blue-100 text-blue-700'
];

function formatCount(value) {
  if (value >= 10000) return `${Math.round(value / 1000)} K`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')} K`;
  return String(value);
}

function CardHeader({ icon: Icon, title, href, linkLabel, iconClass = 'text-brand-500' }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2.5">
        <Icon size={20} className={iconClass} strokeWidth={2.2} />
        {title}
      </h2>
      <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:gap-1.5 transition-all">
        {linkLabel}
        <ArrowRight size={13} />
      </Link>
    </div>
  );
}

// Colonne contextuelle (lg et plus) : transforme l'espace libre en decouverte
// (suggestions d'amis + hashtags du moment).
// Collee sous la barre du haut et defilante de maniere independante du fil d'actualite
// (overscroll-contain : la molette ne "fuit" pas vers la page).
export default function RightRail() {
  const [items, setItems] = useState(null);
  const [trends, setTrends] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/friends/suggestions')
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) setItems(data.success ? data.items.slice(0, 10) : []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    fetch('/api/hashtags/trending')
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) setTrends(data.success ? data.hashtags : []);
      })
      .catch(() => {
        if (!cancelled) setTrends([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleStatusChange(userId, status) {
    setItems((prev) => prev.map((item) => (item.id === userId ? { ...item, status } : item)));
  }

  return (
    <aside
      className="hidden lg:block w-[17rem] xl:w-[19rem] shrink-0 sticky top-[84px] self-start max-h-[calc(100dvh-100px)] overflow-y-auto overscroll-contain scrollbar-none"
      aria-label={t('Suggestions')}
    >
      <div className="space-y-5 pb-4">
        <section className="nx-card nx-tone-violet p-5" data-tone="violet" aria-label={t('Suggestions')}>
          <CardHeader icon={Sparkles} iconClass="text-violet-500" title={t('Suggestions')} href="/friends" linkLabel={t('Voir tout')} />

          {items === null ? (
            <div className="space-y-4" aria-hidden>
              {[0, 1, 2].map((key) => (
                <div key={key} className="flex items-center gap-3">
                  <div className="nx-skeleton w-11 h-11 rounded-full shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="nx-skeleton h-3 w-3/4" />
                    <div className="nx-skeleton h-2.5 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-400 py-2">{t('Aucun element a afficher pour le moment.')}</p>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <Link href={`/profile/${item.id}`} className="shrink-0">
                    <Avatar src={item.avatar} firstName={item.firstName} lastName={item.lastName} size="md" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/profile/${item.id}`}
                      className="block text-sm font-semibold text-slate-900 truncate hover:text-brand-600 transition-colors"
                    >
                      {item.firstName} {item.lastName}{item.verified && <VerifiedBadge size={14} />}
                    </Link>
                    <p className="text-xs text-slate-500 truncate">
                      {item.mutualFriendsCount > 0
                        ? t('{mutualFriendsCount} amis en commun', { mutualFriendsCount: item.mutualFriendsCount })
                        : '\u00A0'}
                    </p>
                  </div>
                  <FriendButton userId={item.id} status={item.status} onStatusChange={handleStatusChange} size="sm" />
                </li>
              ))}
            </ul>
          )}
        </section>

        {trends && trends.length > 0 && (
          <section className="nx-card nx-tone-amber p-5" data-tone="amber" aria-label={t('Tendances')}>
            <CardHeader icon={Flame} iconClass="text-amber-500" title={t('Tendances')} href="/explore" linkLabel={t('Voir plus')} />
            <ol className="space-y-1">
              {trends.map((trend, index) => (
                <li key={trend.name}>
                  <Link
                    href={`/hashtag/${encodeURIComponent(trend.name)}`}
                    className="group flex items-center gap-4 rounded-xl2 px-2 py-2.5 -mx-2 hover:bg-slate-100 transition-colors"
                  >
                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold nx-tabular ${RANK_TONES[index % RANK_TONES.length]}`}>{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900 truncate">#{trend.name}</span>
                      <span className="block text-xs text-slate-500">
                        {t('{postCount} publications', { postCount: formatCount(trend.postCount) })}
                      </span>
                    </span>
                    <ArrowUpRight size={18} className="text-emerald-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        <p className="px-2 text-[11px] text-slate-500 leading-relaxed">
          © 2026 {APP_NAME}. {t('Tous droits reserves.')}
          <br />
          <Link href="/settings" className="hover:text-brand-600 transition-colors">{t('Confidentialite')}</Link>
          {' · '}
          <Link href="/terms" className="hover:text-brand-600 transition-colors">{t('Conditions')}</Link>
          {' · '}
          <Link href="/settings" className="hover:text-brand-600 transition-colors">{t('Parametres')}</Link>
        </p>
      </div>
    </aside>
  );
}
