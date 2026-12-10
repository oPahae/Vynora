import { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';

import { t } from '@/lib/i18n/runtime';

// Parametres a ajouter pour les lecteurs qui l'exigent (Twitch demande le domaine parent).
function embedSrc(url, { startSeconds = 0, autoplay = false } = {}) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (autoplay) parsed.searchParams.set('autoplay', '1');
      if (startSeconds > 0) parsed.searchParams.set('start', String(Math.floor(startSeconds)));
      parsed.searchParams.set('rel', '0');
    } else if (host === 'player.vimeo.com') {
      if (autoplay) parsed.searchParams.set('autoplay', '1');
      if (startSeconds > 0) parsed.hash = `t=${Math.floor(startSeconds)}s`;
    } else if (host === 'player.twitch.tv' && typeof window !== 'undefined') {
      parsed.searchParams.set('parent', window.location.hostname);
    }
    return parsed.toString();
  } catch (error) {
    return url;
  }
}

// Rendu de la sortie d'un bot : lecteur integre, image, audio ou video.
// (Le texte est affiche par l'appelant : message de salon ou apercu de test.)
export default function BotOutputView({ output, className = '', startSeconds = 0, autoplay = false, frameKey }) {
  const src = useMemo(
    () => (output && output.kind === 'embed' ? embedSrc(output.url, { startSeconds, autoplay }) : output && output.url),
    [output, startSeconds, autoplay]
  );
  if (!output || !output.url) return null;

  const caption = output.title ? <p className="text-xs text-slate-500 mt-1.5 truncate">{output.title}</p> : null;

  if (output.kind === 'embed') {
    return (
      <div className={`w-full max-w-xl ${className}`}>
        <div className="relative w-full aspect-video rounded-xl2 overflow-hidden bg-black">
          <iframe
            key={frameKey}
            src={src}
            title={output.title || t("Lecteur integre")}
            className="absolute inset-0 w-full h-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            loading="lazy"
          />
        </div>
        {caption}
      </div>
    );
  }
  if (output.kind === 'image') {
    return (
      <div className={className}>
        <a href={output.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={output.url} alt={output.title || ''} loading="lazy" referrerPolicy="no-referrer" className="max-h-72 max-w-full rounded-xl2 object-contain" />
        </a>
        {caption}
      </div>
    );
  }
  if (output.kind === 'audio') {
    return (
      <div className={`w-full max-w-sm ${className}`}>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio src={output.url} controls preload="none" className="w-full" referrerPolicy="no-referrer" />
        {caption}
      </div>
    );
  }
  if (output.kind === 'video') {
    return (
      <div className={`w-full max-w-xl ${className}`}>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video src={output.url} controls preload="metadata" playsInline className="w-full max-h-80 rounded-xl2 bg-black" referrerPolicy="no-referrer" />
        {caption}
      </div>
    );
  }
  return (
    <a href={output.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-sm text-brand-600 hover:underline">
      <ExternalLink size={14} /> {output.url}
    </a>
  );
}
