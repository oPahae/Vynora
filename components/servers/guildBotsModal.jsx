import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bot, Loader2, Plus, Search, Trash2, ExternalLink } from 'lucide-react';
import Modal from '@/components/servers/modal';
import StarRating from '@/components/bots/starRating';
import { useToast } from '@/lib/toastContext';
import useGuildBots from '@/lib/useGuildBots';

import { t } from '@/lib/i18n/runtime';

// Bots du serveur : liste des commandes disponibles pour tous, et (avec la permission
// "Ajouter et retirer des bots") ajout depuis la bibliotheque / retrait.
export default function GuildBotsModal({ guildId, onClose }) {
  const { showToast } = useToast();
  const { bots, canManage, canUse, loaded, reload } = useGuildBots(guildId);
  const [search, setSearch] = useState('');
  const [library, setLibrary] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!canManage) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const data = await fetch(`/api/bots?sort=popular&q=${encodeURIComponent(search)}`).then((r) => r.json()).catch(() => null);
      if (!cancelled) setLibrary(data && data.success ? data.bots : []);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canManage, search]);

  async function mutate(botId, method) {
    setBusyId(botId);
    try {
      const url = method === 'POST' ? `/api/guilds/${guildId}/bots` : `/api/guilds/${guildId}/bots?botId=${botId}`;
      const data = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({ botId }) : undefined
      }).then((r) => r.json());
      if (!data.success) {
        showToast({ title: t("Erreur"), message: data.message, type: 'error', playSound: false });
        return;
      }
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  const installedIds = new Set(bots.map((bot) => bot.id));
  const available = (library || []).filter((bot) => !installedIds.has(bot.id));

  return (
    <Modal title={t("Bots du serveur")} onClose={onClose}>
      {!loaded ? (
        <div className="flex justify-center py-8"><Loader2 className="animate-spin text-brand-400" /></div>
      ) : (
        <>
          <section className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">{t("Installes")} ({bots.length})</h4>
            {bots.length === 0 ? (
              <p className="text-sm text-slate-500">{t("Aucun bot dans ce serveur pour le moment.")}</p>
            ) : (
              <ul className="space-y-2">
                {bots.map((bot) => (
                  <li key={bot.id} className="flex items-center gap-3 rounded-xl2 bg-slate-50 p-3">
                    <span className="w-9 h-9 rounded-xl2 bg-brand-100 text-brand-600 flex items-center justify-center shrink-0"><Bot size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">{bot.name} <span className="font-mono text-brand-600 font-normal">/{bot.command}</span></p>
                      <p className="text-xs text-slate-500 truncate">{bot.description}</p>
                    </div>
                    {canManage && (
                      <button type="button" className="p-2 text-slate-400 hover:text-red-500 shrink-0" onClick={() => mutate(bot.id, 'DELETE')} disabled={busyId === bot.id} aria-label={t("Retirer")} title={t("Retirer")}>
                        {busyId === bot.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!canUse && <p className="text-xs text-amber-600">{t("Vous n'avez pas la permission d'utiliser les bots dans ce serveur.")}</p>}
          </section>

          {canManage ? (
            <section className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">{t("Ajouter depuis la bibliotheque")}</h4>
              <div className="relative">
                <Search size={15} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="nx-field ps-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Rechercher un bot...")} />
              </div>
              {library === null ? (
                <div className="nx-skeleton h-16" />
              ) : available.length === 0 ? (
                <p className="text-sm text-slate-500">{t("Aucun autre bot disponible.")}</p>
              ) : (
                <ul className="space-y-2 max-h-72 overflow-y-auto pe-1">
                  {available.map((bot) => (
                    <li key={bot.id} className="flex items-center gap-3 rounded-xl2 ring-1 ring-slate-200 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 truncate">{bot.name} <span className="font-mono text-brand-600 font-normal">/{bot.command}</span></p>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <StarRating value={bot.rating} size={12} />
                          <span className="truncate">{bot.description}</span>
                        </div>
                      </div>
                      <button type="button" className="nx-btn-primary nx-btn-sm shrink-0" onClick={() => mutate(bot.id, 'POST')} disabled={busyId === bot.id}>
                        {busyId === bot.id ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} {t("Ajouter")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <p className="text-xs text-slate-500">{t("Seuls les membres avec la permission \"Ajouter et retirer des bots\" peuvent modifier cette liste.")}</p>
          )}

          <Link href="/bots" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
            <ExternalLink size={14} /> {t("Parcourir la bibliotheque / creer un bot")}
          </Link>
        </>
      )}
    </Modal>
  );
}
