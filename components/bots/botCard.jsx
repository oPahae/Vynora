import Link from 'next/link';
import { Bot, Download, ArrowRight } from 'lucide-react';
import StarRating from '@/components/bots/starRating';
import { inputLabel, outputLabel, STATUS_META } from '@/components/bots/botTypes';

import { t } from '@/lib/i18n/runtime';

// Carte d'un bot : nom, commande, description, note, installations, auteur.
// `action` : bouton facultatif a droite (ex. "Ajouter") ; `showStatus` : badge de validation.
export default function BotCard({ bot, action = null, showStatus = false, href = `/bots/${bot.id}` }) {
  const status = STATUS_META[bot.status];
  return (
    <article className="nx-card nx-card-interactive p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="shrink-0 w-11 h-11 rounded-2xl bg-brand-100 text-brand-600 flex items-center justify-center">
          <Bot size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <Link href={href} className="block font-display font-bold text-slate-900 truncate hover:text-brand-600 transition-colors">
            {bot.name}
          </Link>
          <p className="text-xs font-mono text-brand-600">/{bot.command}</p>
        </div>
        {showStatus && status && <span className={`shrink-0 text-[11px] font-semibold px-2 py-1 rounded-full ${status.className}`}>{status.label}</span>}
      </div>

      <p className="text-sm text-slate-600 line-clamp-3">{bot.description}</p>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        <span className="nx-chip !h-6 !px-2.5">{t("Entree")} : {inputLabel(bot.inputType)}</span>
        <span className="nx-chip nx-chip-violet !h-6 !px-2.5">{t("Sortie")} : {outputLabel(bot.outputType)}</span>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <StarRating value={bot.rating} size={13} />
            <span className="nx-tabular">{bot.ratingCount > 0 ? `${bot.rating} (${bot.ratingCount})` : t("Pas encore note")}</span>
          </div>
          <div className="flex items-center gap-1 mt-0.5 truncate">
            <Download size={12} /> {t("{count} serveurs", { count: bot.installsCount })} · {bot.owner.firstName} {bot.owner.lastName}
          </div>
        </div>
        {action || (
          <Link href={href} className="nx-btn-secondary nx-btn-sm shrink-0">
            {t("Voir")} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      {showStatus && bot.status === 'rejected' && bot.reviewNote && (
        <p className="text-xs text-red-600 bg-red-50 rounded-xl2 px-3 py-2">{t("Raison du refus")} : {bot.reviewNote}</p>
      )}
    </article>
  );
}
