import Sidebar from '@/components/layout/sidebar';
import TopBar from '@/components/layout/topBar';
import MobileTabBar from '@/components/layout/mobileTabBar';

// Coque de l'application.
// - md et plus : barre laterale toujours ouverte (icones + libelles) + barre superieure.
// - mobile : barre superieure legere + dock flottant en bas, pense pour le pouce.
// `noMobileChrome` : pages plein ecran sur mobile (conversation, serveur) qui masquent
// header et dock, tout en gardant la coque complete sur tablette et desktop.
// `wide` : donne plus de largeur au contenu (serveurs).
// `rail` : page avec colonne de suggestions a droite (accueil) : contenu plus large.
export default function AppLayout({ children, noMobileChrome = false, wide = false, rail = false }) {
  return (
    <div className="min-h-screen">
      <Sidebar />
      <div className="md:ps-[264px] min-w-0">
        {/* `contents` : le wrapper ne cree aucune boite, sinon le header `sticky` resterait
            enferme dans un parent de la hauteur de la barre et ne collerait jamais. */}
        <div className={noMobileChrome ? 'hidden md:contents' : 'contents'}>
          <TopBar />
        </div>
        <main
          className={
            noMobileChrome
              ? `${wide ? 'md:max-w-7xl' : 'md:max-w-5xl'} md:mx-auto md:px-6 md:py-8 h-[100dvh] md:h-auto`
              : `nx-page ${rail ? 'max-w-6xl' : 'max-w-5xl'} mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-10`
          }
        >
          {children}
        </main>
      </div>
      <div className={noMobileChrome ? 'hidden' : 'md:hidden'}>
        <MobileTabBar />
      </div>
    </div>
  );
}
