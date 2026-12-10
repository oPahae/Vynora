import { useState, useEffect, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Bot, CheckCircle2, XCircle, Trash2, Loader2, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { PersonCell, LoadMore, Spinner } from '@/components/admin/adminCommon';
import Segmented from '@/components/shared/segmented';
import EmptyState from '@/components/shared/emptyState';
import Modal from '@/components/shared/modal';
import { inputLabel, outputLabel } from '@/components/bots/botTypes';
import { useToast } from '@/lib/toastContext';
import { formatRelativeTime } from '@/lib/dateUtils';

import { t } from '@/lib/i18n/runtime';

// Motif obligatoire pour un refus ; note facultative pour une approbation.
function DecisionModal({ bot, decision, onClose, onDone }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const approving = decision === 'approve';

  async function submit() {
    if (!approving && !note.trim()) {
      setError(t("Precisez la raison du refus"));
      return;
    }
    setBusy(true);
    const data = await fetch('/api/admin/bots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: bot.id, decision, note })
    }).then((r) => r.json()).catch(() => ({ success: false, message: t("Erreur") }));
    setBusy(false);
    if (data.success) onDone();
    else setError(data.message || t("Erreur"));
  }

  return (
    <Modal
      title={approving ? t("Approuver le bot") : t("Refuser le bot")}
      onClose={onClose}
      maxWidth="max-w-md"
      footer={
        <div className="flex gap-2">
          <button onClick={onClose} className="nx-btn-secondary flex-1 h-11">{t("Annuler")}</button>
          <button onClick={submit} disabled={busy} className={`${approving ? 'nx-btn-primary' : 'nx-btn-danger'} flex-1 h-11`}>
            {busy && <Loader2 size={16} className="animate-spin" />} {approving ? t("Approuver") : t("Refuser")}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-500">
          {approving
            ? t("Le bot sera publie dans la bibliotheque et pourra etre ajoute aux serveurs.")
            : t("L'auteur verra cette raison et le bot sera retire des serveurs ou il est installe.")}
        </p>
        <textarea
          value={note}
          maxLength={300}
          rows={3}
          autoFocus={!approving}
          onChange={(event) => { setNote(event.target.value); setError(''); }}
          placeholder={approving ? t("Note pour l'auteur (optionnel)") : t("Raison du refus...")}
          className="nx-field"
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    </Modal>
  );
}

export default function BotsTab({ onChanged }) {
  const { showToast } = useToast();
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [decision, setDecision] = useState(null); // { bot, decision }
  const [expanded, setExpanded] = useState(null);

  const load = useCallback(async (offset = 0) => (await fetch(`/api/admin/bots?status=${status}&offset=${offset}`)).json(), [status]);

  const reload = useCallback(() => {
    setLoading(true);
    load(0).then((data) => {
      setItems(data.success ? data.bots : []);
      setHasMore(Boolean(data.hasMore));
      setLoading(false);
    });
  }, [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function loadMore() {
    setLoadingMore(true);
    const data = await load(items.length);
    if (data.success) {
      setItems((prev) => [...prev, ...data.bots]);
      setHasMore(Boolean(data.hasMore));
    }
    setLoadingMore(false);
  }

  async function remove(bot) {
    if (!window.confirm(t("Supprimer ce bot definitivement ?"))) return;
    const data = await fetch(`/api/admin/bots?id=${bot.id}`, { method: 'DELETE' }).then((r) => r.json());
    if (data.success) {
      reload();
      if (onChanged) onChanged();
    }
  }

  function done() {
    setDecision(null);
    showToast({ title: t("Decision enregistree"), type: 'success', playSound: false });
    reload();
    if (onChanged) onChanged();
  }

  return (
    <div>
      <div className="mb-4">
        <Segmented
          value={status}
          onChange={setStatus}
          items={[{ key: 'pending', label: t("En attente") }, { key: 'approved', label: t("Approuves") }, { key: 'rejected', label: t("Refuses") }]}
        />
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <EmptyState icon={Bot} tone="neutral" title={status === 'pending' ? t("Aucun bot en attente de validation.") : t("Rien a afficher.")} />
      ) : (
        <div className="space-y-4">
          {items.map((bot) => (
            <div key={bot.id} className="nx-card !p-0 overflow-hidden">
              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display font-bold text-slate-900 truncate">{bot.name} <span className="font-mono text-brand-600 font-normal text-sm">/{bot.command}</span></p>
                    <p className="text-xs text-slate-400">{t("Soumis")} {formatRelativeTime(bot.updatedAt)}</p>
                  </div>
                  <div className="flex gap-1.5 shrink-0 text-[11px] font-semibold">
                    <span className="nx-chip !h-6 !px-2">{t("Entree")} : {inputLabel(bot.inputType)}</span>
                    <span className="nx-chip nx-chip-violet !h-6 !px-2">{t("Sortie")} : {outputLabel(bot.outputType)}</span>
                  </div>
                </div>
                <PersonCell person={bot.owner} />
                <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{bot.description}</p>

                <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setExpanded(expanded === bot.id ? null : bot.id)}>
                  {expanded === bot.id ? t("Masquer le code") : t("Relire le code")}
                </button>
                {expanded === bot.id && (
                  <>
                    <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 rounded-xl2 px-3 py-2">
                      <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                      <p>{t("Verifiez que le code ne fait rien d'abusif (requetes massives, contenu illegal, collecte de donnees). Il s'execute dans un bac a sable isole, sans acces aux donnees du serveur.")}</p>
                    </div>
                    <pre className="rounded-xl2 bg-ink text-slate-100 text-[12.5px] leading-relaxed p-4 overflow-x-auto max-h-96"><code>{bot.code}</code></pre>
                  </>
                )}
                {bot.status === 'rejected' && bot.reviewNote && <p className="text-xs text-red-600 bg-red-50 rounded-xl2 px-3 py-2">{t("Raison du refus")} : {bot.reviewNote}</p>}
              </div>
              <div className="flex flex-wrap gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50">
                {bot.status !== 'approved' && (
                  <button className="nx-btn-primary nx-btn-sm" onClick={() => setDecision({ bot, decision: 'approve' })}>
                    <CheckCircle2 size={14} /> {t("Approuver")}
                  </button>
                )}
                {bot.status !== 'rejected' && (
                  <button className="nx-btn-danger nx-btn-sm" onClick={() => setDecision({ bot, decision: 'reject' })}>
                    <XCircle size={14} /> {bot.status === 'approved' ? t("Retirer") : t("Refuser")}
                  </button>
                )}
                <Link href={`/bots/${bot.id}`} className="nx-btn-secondary nx-btn-sm">{t("Voir la fiche")}</Link>
                <button className="nx-btn-ghost nx-btn-sm ms-auto text-red-600" onClick={() => remove(bot)}>
                  <Trash2 size={14} /> {t("Supprimer")}
                </button>
              </div>
            </div>
          ))}
          <LoadMore hasMore={hasMore} loading={loadingMore} onClick={loadMore} />
        </div>
      )}

      <AnimatePresence>
        {decision && <DecisionModal bot={decision.bot} decision={decision.decision} onClose={() => setDecision(null)} onDone={done} />}
      </AnimatePresence>
    </div>
  );
}
