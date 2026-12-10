import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Bot, ArrowLeft, Download, Loader2, Pencil, Plus, Trash2, FileCode2 } from 'lucide-react';
import AppLayout from '@/components/layout/appLayout';
import PageHeader from '@/components/shared/pageHeader';
import BotEditor from '@/components/bots/botEditor';
import BotReviews from '@/components/bots/botReviews';
import StarRating from '@/components/bots/starRating';
import AddToServerModal from '@/components/bots/addToServerModal';
import { inputLabel, outputLabel, STATUS_META } from '@/components/bots/botTypes';
import { pageTitle } from '@/lib/constants';
import { useToast } from '@/lib/toastContext';

import { t } from '@/lib/i18n/runtime';

export default function BotDetailPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [bot, setBot] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | missing
  const [editing, setEditing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!router.isReady) return;
    try {
      const data = await fetch(`/api/bots/${router.query.id}`).then((r) => r.json());
      if (data.success) {
        setBot(data.bot);
        setState('ready');
      } else {
        setState('missing');
      }
    } catch (error) {
      setState('missing');
    }
  }, [router.isReady, router.query.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove() {
    if (!window.confirm(t("Supprimer ce bot definitivement ? Il sera retire de tous les serveurs."))) return;
    setDeleting(true);
    try {
      const data = await fetch(`/api/bots/${bot.id}`, { method: 'DELETE' }).then((r) => r.json());
      if (data.success) {
        router.push('/bots');
      } else {
        showToast({ title: t("Erreur"), message: data.message, type: 'error', playSound: false });
      }
    } finally {
      setDeleting(false);
    }
  }

  if (state === 'loading') {
    return (
      <AppLayout>
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-brand-400" />
        </div>
      </AppLayout>
    );
  }
  if (state === 'missing' || !bot) {
    return (
      <AppLayout>
        <div className="nx-card p-10 text-center">
          <p className="text-slate-500">{t("Bot introuvable")}</p>
          <Link href="/bots" className="nx-btn-secondary mt-4">{t("Retour aux bots")}</Link>
        </div>
      </AppLayout>
    );
  }

  const status = STATUS_META[bot.status];
  const approved = bot.status === 'approved';

  return (
    <>
      <Head>
        <title>{pageTitle(bot.name)}</title>
      </Head>
      <AppLayout>
        <div className="max-w-3xl mx-auto space-y-6">
          <Link href="/bots" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:gap-2 transition-all">
            <ArrowLeft size={15} /> {t("Retour aux bots")}
          </Link>

          <PageHeader
            icon={Bot}
            title={bot.name}
            subtitle={`/${bot.command}`}
            actions={
              approved && !bot.isOwner ? (
                <button type="button" className="nx-btn-primary" onClick={() => setAddOpen(true)}>
                  <Plus size={16} /> <span className="hidden sm:inline">{t("Ajouter a un serveur")}</span>
                </button>
              ) : null
            }
          />

          {bot.isOwner && status && (
            <div className={`rounded-xl2 px-4 py-3 text-sm font-semibold flex flex-wrap items-center gap-x-3 gap-y-1 ${status.className}`}>
              <span>{status.label}</span>
              {bot.status === 'rejected' && bot.reviewNote && <span className="font-normal">{t("Raison du refus")} : {bot.reviewNote}</span>}
              {bot.status === 'pending' && <span className="font-normal">{t("Un administrateur doit le valider avant qu'il soit visible dans la bibliotheque.")}</span>}
            </div>
          )}

          {editing ? (
            <BotEditor
              initial={bot}
              onSaved={() => {
                setEditing(false);
                load();
              }}
            />
          ) : (
            <>
              <section className="nx-card p-5 sm:p-6 space-y-4">
                <p className="text-slate-700 whitespace-pre-wrap break-words">{bot.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="nx-chip !h-7">{t("Entree")} : {inputLabel(bot.inputType)}</span>
                  <span className="nx-chip nx-chip-violet !h-7">{t("Sortie")} : {outputLabel(bot.outputType)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <StarRating value={bot.rating} size={16} />
                    <span className="nx-tabular">{bot.ratingCount > 0 ? `${bot.rating} (${bot.ratingCount})` : t("Pas encore note")}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5"><Download size={14} /> {t("{count} serveurs", { count: bot.installsCount })}</span>
                  <span>{t("Par")} {bot.owner.firstName} {bot.owner.lastName}</span>
                </div>
                <p className="text-sm text-slate-500">
                  {t("Utilisation")} : <code className="font-mono text-brand-600">/{bot.command} &lt;{inputLabel(bot.inputType).toLowerCase()}&gt;</code>{' '}
                  {['embed', 'audio', 'video'].includes(bot.outputType) && t("— dans un salon vocal, la sortie est jouee pour tous les participants.")}
                </p>
                {bot.isOwner && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" className="nx-btn-secondary" onClick={() => setEditing(true)}>
                      <Pencil size={15} /> {t("Modifier")}
                    </button>
                    <button type="button" className="nx-btn-ghost text-red-600" onClick={remove} disabled={deleting}>
                      <Trash2 size={15} /> {t("Supprimer")}
                    </button>
                  </div>
                )}
              </section>

              {bot.code && (
                <details className="nx-card p-5 sm:p-6">
                  <summary className="cursor-pointer font-display font-bold text-slate-900 flex items-center gap-2">
                    <FileCode2 size={18} className="text-brand-500" /> {t("Code source")}
                  </summary>
                  <pre className="mt-4 rounded-xl2 bg-ink text-slate-100 text-[12.5px] leading-relaxed p-4 overflow-x-auto"><code>{bot.code}</code></pre>
                </details>
              )}

              {approved && <BotReviews bot={bot} canReview={!bot.isOwner} onBotChanged={(next) => setBot((previous) => ({ ...previous, ...next }))} />}
            </>
          )}
        </div>
        {addOpen && <AddToServerModal bot={bot} onClose={() => setAddOpen(false)} />}
      </AppLayout>
    </>
  );
}
