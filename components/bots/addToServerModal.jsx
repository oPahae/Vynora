import { useEffect, useState } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import Modal from '@/components/servers/modal';
import ServerIcon from '@/components/servers/serverIcon';
import { useToast } from '@/lib/toastContext';

import { t } from '@/lib/i18n/runtime';

// Choix du serveur ou ajouter un bot (uniquement ceux ou l'on peut gerer les bots).
export default function AddToServerModal({ bot, onClose }) {
  const { showToast } = useToast();
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const guildsData = await fetch('/api/guilds').then((r) => r.json());
      const guilds = guildsData.success ? guildsData.guilds : [];
      const details = await Promise.all(
        guilds.map(async (guild) => {
          const data = await fetch(`/api/guilds/${guild.id}/bots`).then((r) => r.json()).catch(() => null);
          return {
            guild,
            canManage: Boolean(data && data.canManage),
            installed: Boolean(data && data.success && data.bots.some((item) => item.id === bot.id))
          };
        })
      );
      if (!cancelled) setRows(details.filter((row) => row.canManage));
    })();
    return () => {
      cancelled = true;
    };
  }, [bot.id]);

  async function add(guildId) {
    setBusyId(guildId);
    try {
      const data = await fetch(`/api/guilds/${guildId}/bots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botId: bot.id })
      }).then((r) => r.json());
      if (!data.success) {
        showToast({ title: t("Erreur"), message: data.message, type: 'error', playSound: false });
        return;
      }
      setRows((previous) => previous.map((row) => (row.guild.id === guildId ? { ...row, installed: true } : row)));
      showToast({ title: t("Bot ajoute au serveur"), message: `/${bot.command}`, type: 'success', playSound: false });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal title={t("Ajouter a un serveur")} onClose={onClose}>
      {rows === null ? (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin text-brand-400" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">{t("Vous n'avez la permission d'ajouter des bots dans aucun de vos serveurs.")}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map(({ guild, installed }) => (
            <li key={guild.id} className="flex items-center gap-3 rounded-xl2 bg-slate-50 p-3">
              <ServerIcon guild={guild} className="w-10 h-10 rounded-xl2 bg-brand-500 text-white shrink-0 overflow-hidden" textClassName="flex items-center justify-center font-display font-semibold" />
              <span className="flex-1 min-w-0 truncate font-semibold text-slate-900">{guild.name}</span>
              {installed ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                  <Check size={14} /> {t("Ajoute")}
                </span>
              ) : (
                <button type="button" className="nx-btn-primary nx-btn-sm" onClick={() => add(guild.id)} disabled={busyId === guild.id}>
                  {busyId === guild.id ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {t("Ajouter")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
