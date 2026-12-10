import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Pause, Play, RefreshCw, Square, Volume2, VolumeX } from 'lucide-react';
import BotOutputView from '@/components/bots/botOutputView';

import { t } from '@/lib/i18n/runtime';

// Position de lecture commune (secondes) d'une session partagee, deduite de l'horloge serveur.
function currentPosition(media) {
  if (media.paused) return media.basePosition;
  return Math.max(0, media.basePosition + (Date.now() + media.clockOffset - media.baseAt) / 1000);
}

function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(safe / 60)}:${(safe % 60).toString().padStart(2, '0')}`;
}

// Lecteur audio / video synchronise : tous les participants lisent la meme position.
// Pause / reprise / saut : reserves a celui qui a lance la lecture et aux moderateurs.
function NativePlayer({ media, canControl, onControl }) {
  const elementRef = useRef(null);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [position, setPosition] = useState(() => currentPosition(media));
  const [duration, setDuration] = useState(0);
  const [seeking, setSeeking] = useState(null);

  const sync = useCallback(
    (force = false) => {
      const element = elementRef.current;
      if (!element) return;
      const target = currentPosition(media);
      if (force || Math.abs(element.currentTime - target) > 1.5) {
        try {
          element.currentTime = target;
        } catch (error) {
          // metadonnees pas encore chargees : reessaye a loadedmetadata
        }
      }
      if (media.paused) {
        element.pause();
        setBlocked(false);
      } else {
        element.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
      }
    },
    [media]
  );

  // Nouvel etat (lancement, pause, saut) : realigne tout de suite.
  useEffect(() => {
    sync(true);
  }, [sync]);

  // Affichage de la progression + correction douce de la derive.
  useEffect(() => {
    const timer = setInterval(() => {
      const element = elementRef.current;
      if (!element) return;
      setPosition(element.currentTime);
      if (!media.paused && Math.abs(element.currentTime - currentPosition(media)) > 2.5) sync(true);
    }, 500);
    return () => clearInterval(timer);
  }, [media, sync]);

  const Tag = media.kind === 'video' ? 'video' : 'audio';
  const shown = seeking !== null ? seeking : position;

  return (
    <div className="space-y-2">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <Tag
        ref={elementRef}
        src={media.url}
        playsInline
        preload="auto"
        muted={muted}
        referrerPolicy="no-referrer"
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
          sync(true);
        }}
        onVolumeChange={() => {}}
        className={media.kind === 'video' ? 'w-full max-h-[40vh] rounded-xl2 bg-black' : 'hidden'}
      />
      <div className="flex items-center gap-3">
        {canControl && (
          <button
            type="button"
            onClick={() => onControl(media.paused ? 'play' : 'pause')}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0"
            aria-label={media.paused ? t("Reprendre") : t("Pause")}
          >
            {media.paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        )}
        <span className="text-[11px] text-white/60 nx-tabular w-10 text-end">{formatClock(shown)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(duration, 1)}
          step={1}
          value={Math.min(shown, Math.max(duration, 1))}
          disabled={!canControl || !duration}
          onChange={(event) => setSeeking(Number(event.target.value))}
          onPointerUp={() => {
            if (seeking !== null) onControl('seek', seeking);
            setSeeking(null);
          }}
          onKeyUp={() => {
            if (seeking !== null) onControl('seek', seeking);
            setSeeking(null);
          }}
          className="flex-1 accent-brand-400 disabled:opacity-60"
          aria-label={t("Position de lecture")}
        />
        <span className="text-[11px] text-white/60 nx-tabular w-10">{formatClock(duration)}</span>
        <button
          type="button"
          onClick={() => setMuted((previous) => !previous)}
          className="text-white/70 hover:text-white shrink-0"
          aria-label={muted ? t("Activer le son") : t("Couper le son")}
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(event) => {
            const next = Number(event.target.value);
            setVolume(next);
            if (elementRef.current) elementRef.current.volume = next;
          }}
          className="w-20 accent-brand-400 hidden sm:block"
          aria-label={t("Volume")}
        />
      </div>
      {blocked && (
        <button type="button" onClick={() => sync(true)} className="w-full rounded-xl2 bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold py-2">
          {t("Appuyez pour activer le son")}
        </button>
      )}
    </div>
  );
}

// Panneau de lecture partagee d'un salon vocal (sortie d'un bot : lecteur integre, audio, video).
export default function SharedMedia({ media, canControl, onControl }) {
  const [syncKey, setSyncKey] = useState(0);
  const [startSeconds, setStartSeconds] = useState(() => (media ? currentPosition(media) : 0));

  // Nouvelle lecture : on repart de la position commune.
  useEffect(() => {
    if (media) setStartSeconds(currentPosition(media));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media && media.id]);

  if (!media) return null;

  return (
    <section className="shrink-0 rounded-xl3 bg-white/[0.07] ring-1 ring-white/10 p-3 md:p-4 space-y-3" aria-label={t("Lecture partagee")}>
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-xl2 bg-brand-500 text-white flex items-center justify-center shrink-0"><Bot size={16} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate">{media.title || media.botName}</p>
          <p className="text-[11px] text-white/50 truncate">
            {media.botName} · {t("lance par {name}", { name: media.startedBy.name || '' })} · {t("regardez / ecoutez ensemble")}
          </p>
        </div>
        {media.kind === 'embed' && (
          <button
            type="button"
            onClick={() => {
              setStartSeconds(currentPosition(media));
              setSyncKey((previous) => previous + 1);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 shrink-0"
            title={t("Se recaler sur la position commune")}
          >
            <RefreshCw size={13} /> <span className="hidden sm:inline">{t("Resynchroniser")}</span>
          </button>
        )}
        {canControl && (
          <button
            type="button"
            onClick={() => onControl('stop')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white rounded-full bg-red-500/80 hover:bg-red-500 px-3 py-1.5 shrink-0"
          >
            <Square size={12} className="fill-current" /> <span className="hidden sm:inline">{t("Arreter")}</span>
          </button>
        )}
      </div>

      {media.kind === 'embed' ? (
        <BotOutputView
          output={{ kind: 'embed', url: media.url, title: null }}
          startSeconds={startSeconds}
          autoplay
          frameKey={`${media.id}-${syncKey}`}
          className="mx-auto"
        />
      ) : (
        <NativePlayer media={media} canControl={canControl} onControl={onControl} />
      )}
    </section>
  );
}
