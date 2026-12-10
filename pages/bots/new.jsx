import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Bot, ArrowLeft } from 'lucide-react';
import AppLayout from '@/components/layout/appLayout';
import PageHeader from '@/components/shared/pageHeader';
import BotEditor from '@/components/bots/botEditor';
import { pageTitle } from '@/lib/constants';

import { t } from '@/lib/i18n/runtime';

export default function NewBotPage() {
  const router = useRouter();
  return (
    <>
      <Head>
        <title>{pageTitle(t("Creer un bot"))}</title>
      </Head>
      <AppLayout>
        <div className="max-w-3xl mx-auto">
          <Link href="/bots" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 mb-4 hover:gap-2 transition-all">
            <ArrowLeft size={15} /> {t("Retour aux bots")}
          </Link>
          <PageHeader icon={Bot} title={t("Creer un bot")} subtitle={t("Ecrivez la logique en JavaScript, choisissez l'entree et la sortie")} />
          <BotEditor onSaved={(bot) => router.push(`/bots/${bot.id}`)} />
        </div>
      </AppLayout>
    </>
  );
}
