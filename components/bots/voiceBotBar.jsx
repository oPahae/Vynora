import { useState } from 'react';
import { Bot, Loader2, Send, X } from 'lucide-react';
import BotOutputView from '@/components/bots/botOutputView';
import useGuildBots from '@/lib/useGuildBots';
import { inputHint } from '@/lib/botOutput';

import { t } from '@/lib/i18n/runtime';

// Barre de commandes de bots dans un salon vocal : "/ytbot <lien>", "/musicbot <titre>"...
// Si la sortie est un lecteur / audio / video, elle est jouee pour tous les participants
// du salon (voir SharedMedia) ; une sortie texte ou image s'affiche ici, pour vous seulement.
export default function VoiceBotBar({ guildId }) {
  const { bots, canUse } = useGuildBots(guildId);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [index, setIndex] = useState(0);

  if (!canUse || bots.length === 0) return null;

  const slash = text.match(/^\/([a-zA-Z0-9_-]*)$/);
  const suggestions = slash ? bots.filter((bot) => bot.command.startsWith(slash[1].toLowerCase())).slice(0, 5) : [];

  async function run() {
    const match = text.trim().match(/^\/([a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/);
    const bot = match ? bots.find((item) => item.command === match[1].toLowerCase()) : null;
    if (!bot) {
      setError(t("Commande inconnue. Tapez / pour voir les bots du serveur."));
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await fetch(`/api/guilds/${guildId}/bots/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: bot.command, input: (match[2] || '').trim() })
      }).then((r) => r.json());
      if (!data.success) {
        setError(data.message || t("Impossible d'executer la commande"));
        return;
      }
      setText('');
      if (data.mode === 'inline') setResult({ bot: data.bot, output: data.output });
    } catch (e) {
      setError(t("Impossible de contacter le serveur"));
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(event) {
    if (suggestions.length > 0) {
      const current = suggestions[Math.min(index, suggestions.length - 1)];
      if (event.key === 'Tab' || event.key === 'Enter') {
        event.preventDefault();
        setText(`/${current.command} `);
        setIndex(0);
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setIndex((previous) => (previous + 1) % suggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setIndex((previous) => (previous - 1 + suggestions.length) % suggestions.length);
        return;
      }
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!busy && text.trim()) run();
    }
  }

  return (
    <div className="shrink-0 px-3 md:px-4 pb-3 relative">
      {result && (
        <div className="mb-2 rounded-xl2 bg-white/10 p-3 text-sm text-white relative">
          <button type="button" onClick={() => setResult(null)} className="absolute top-2 end-2 text-white/60 hover:text-white" aria-label={t("Fermer")}>
            <X size={14} />
          </button>
          <p className="text-[11px] text-white/50 mb-1">{result.bot.name}</p>
          {result.output.kind === 'text' ? <p className="whitespace-pre-wrap break-words">{result.output.text}</p> : <BotOutputView output={result.output} />}
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="absolute bottom-full start-3 md:start-4 mb-1 w-80 max-w-[92vw] nx-pop !rounded-xl2 overflow-hidden py-1 z-20" role="listbox">
          {suggestions.map((bot, position) => (
            <button
              key={bot.id}
              type="button"
              role="option"
              aria-selected={position === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setText(`/${bot.command} `)}
              onMouseEnter={() => setIndex(position)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-start text-sm ${position === index ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
            >
              <Bot size={15} className="text-brand-500 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-mono font-semibold text-slate-900 truncate">/{bot.command} <span className="text-slate-400 font-normal">&lt;{t(inputHint(bot.inputType))}&gt;</span></span>
                <span className="block text-xs text-slate-500 truncate">{bot.name}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-red-300 mb-1.5">{error}</p>}
      <div className="flex items-center gap-2 rounded-full bg-white/10 ps-4 pe-1.5 py-1 focus-within:ring-2 focus-within:ring-brand-400">
        <Bot size={16} className="text-white/50 shrink-0" />
        <input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setIndex(0);
            setError('');
          }}
          onKeyDown={onKeyDown}
          placeholder={t("Commande de bot : /ytbot <lien>, /musique <titre>...")}
          className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-white/40 outline-none py-1.5"
          aria-label={t("Commande de bot")}
        />
        <button type="button" onClick={run} disabled={busy || !text.trim()} className="w-8 h-8 rounded-full bg-brand-500 text-white flex items-center justify-center disabled:opacity-40 shrink-0" aria-label={t("Envoyer")}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={14} />}
        </button>
      </div>
    </div>
  );
}
