import { motion } from 'framer-motion';
import { useRouter } from 'next/router';

// Une teinte douce par section pour la tuile d'icone (degrade leger, comme les boutons).
const TONES = {
  blue: ['#5B9BFF', '#2563EB', '37 99 235'],
  cyan: ['#4FD1E8', '#0891B2', '8 145 178'],
  emerald: ['#4ADE9A', '#059669', '5 150 105'],
  violet: ['#818CF8', '#4F46E5', '79 70 229'],
  amber: ['#FBBF24', '#E8710C', '232 113 12'],
  rose: ['#FB7185', '#E11D48', '225 29 72'],
  pink: ['#7DB4FF', '#1D4ED8', '29 78 216']
};
const ROUTE_TONES = {
  explore: 'cyan', activity: 'cyan', devices: 'cyan',
  reels: 'violet', notifications: 'blue', admin: 'cyan',
  friends: 'emerald', stats: 'emerald',
  groups: 'violet', visitors: 'violet', servers: 'violet',
  market: 'amber', saved: 'amber', drafts: 'amber', premium: 'amber',
  collections: 'blue'
};

// En-tete de page : un titre, une ligne de contexte, et l'action principale a droite.
// Meme structure sur tous les ecrans pour que l'utilisateur sache toujours ou il est.
// La tuile d'icone bleue pivote au survol ; le titre est en gras, sur le decor bleu clair.
export default function PageHeader({ icon: Icon, title, subtitle, actions, tone, className = '' }) {
  const router = useRouter();
  const segment = (router.pathname || '').split('/')[1] || '';
  const [from, to, glow] = TONES[tone || ROUTE_TONES[segment] || 'blue'];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={`relative flex items-center justify-between gap-4 mb-6 sm:mb-8 ${className}`}
    >
      <div className="flex items-center gap-4 min-w-0">
        {Icon && (
          <span
            className="relative shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-2xl text-white flex items-center justify-center transition-transform duration-500 ease-spring-soft hover:rotate-[-8deg] hover:scale-105"
            style={{ background: `linear-gradient(160deg, ${from} 0%, ${to} 100%)`, boxShadow: `0 10px 24px -10px rgb(${glow} / 0.6)` }}
          >
            <Icon size={24} strokeWidth={2} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-[2.1rem] font-bold text-slate-900 leading-[1.1] tracking-[-0.035em] truncate">{title}</h1>
          {subtitle && <p className="text-sm sm:text-[0.95rem] text-slate-500 mt-1 truncate">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </motion.div>
  );
}
