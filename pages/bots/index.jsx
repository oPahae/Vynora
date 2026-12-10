import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Bot, Plus, Search, Loader2 } from 'lucide-react';
import AppLayout from '@/components/layout/appLayout';
import PageHeader from '@/components/shared/pageHeader';
import BotCard from '@/components/bots/botCard';
import { pageTitle } from '@/lib/constants';

import { t } from '@/lib/i18n/runtime';

const SORTS = [
  { value: 'popular', get label() { return t("Populaires"); } },
  { value: 'rating', get label() { return t("Mieux notes"); } },
  { value: 'recent', get label() { return t("Recents"); } }
];

// Bibliotheque des bots publies (valides par un administrateur) + mes bots.
export default function BotsPage() {
  const [tab, setTab] = useState('library');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sort, setSort] = useState('popular');
  const [bots, setBots] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (offset = 0) => {
      if (offset === 0) setLoading(true);
      else setLoadingMore(true);
      try {
        const url =
          tab === 'mine'
            ? '/api/bots/mine'
            : `/api/bots?sort=${sort}&q=${encodeURIComponent(debounced)}&offset=${offset}`;
        const data = await fetch(url).then((r) => r.json());
        const list = data.success ? data.bots : [];
        setBots((previous) => (offset === 0 ? list : [...previous, ...list]));
        setHasMore(Boolean(data.hasMore));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [tab, sort, debounced]
  );

  useEffect(() => {
    load(0);
  }, [load]);

  return (
    <>
      <Head>
        <title>{pageTitle(t("Bots"))}</title>
      </Head>
      <AppLayout>
        <PageHeader
          icon={Bot}
          title={t("Bots")}
          subtitle={t("Ajoutez des bots a vos serveurs ou creez les votres")}
          actions={
            <Link href="/bots/new" className="nx-btn-primary">
              <Plus size={16} /> <span className="hidden sm:inline">{t("Creer un bot")}</span>
            </Link>
          }
        />

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
          <div className="nx-segmented self-start" role="tablist">
            {[
              { value: 'library', label: t("Bibliotheque") },
              { value: 'mine', label: t("Mes bots") }
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={tab === item.value}
                onClick={() => setTab(item.value)}
                className="nx-segmented-item"
              >
                {tab === item.value && <span className="nx-segmented-thumb" />}
                <span className="relative">{item.label}</span>
              </button>
            ))}
          </div>

          {tab === 'library' && (
            <>
              <div className="relative flex-1">
                <Search size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  className="nx-field ps-10"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("Rechercher un bot, une commande...")}
                />
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {SORTS.map((item) => (
                  <button key={item.value} type="button" onClick={() => setSort(item.value)} className={`nx-chip ${sort === item.value ? 'nx-chip-active' : ''}`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <div key={key} className="nx-skeleton h-44 !rounded-xl3" />
            ))}
          </div>
        ) : bots.length === 0 ? (
          <div className="nx-card p-10 text-center">
            <Bot size={36} className="mx-auto text-slate-300 mb-3" />
            <p className="text-slate-500 text-sm">
              {tab === 'mine' ? t("Vous n'avez cree aucun bot pour le moment.") : t("Aucun bot ne correspond a votre recherche.")}
            </p>
            <Link href="/bots/new" className="nx-btn-primary mt-4">
              <Plus size={16} /> {t("Creer un bot")}
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {bots.map((bot) => (
                <BotCard key={bot.id} bot={bot} showStatus={tab === 'mine'} />
              ))}
            </div>
            {hasMore && (
              <div className="flex justify-center mt-6">
                <button type="button" className="nx-btn-secondary" onClick={() => load(bots.length)} disabled={loadingMore}>
                  {loadingMore && <Loader2 size={16} className="animate-spin" />} {t("Voir plus")}
                </button>
              </div>
            )}
          </>
        )}
      </AppLayout>
    </>
  );
}
