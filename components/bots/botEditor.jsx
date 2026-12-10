import { useState } from 'react';
import { Loader2, Play, Send, Save, FileCode2, ShieldCheck, Terminal } from 'lucide-react';
import BotOutputView from '@/components/bots/botOutputView';
import { INPUT_TYPE_OPTIONS, OUTPUT_TYPE_OPTIONS } from '@/components/bots/botTypes';
import { BOT_CODE_TEMPLATE, BOT_LIMITS, EMBED_HOSTS_LABEL, inputHint } from '@/lib/botOutput';
import { useToast } from '@/lib/toastContext';

import { t } from '@/lib/i18n/runtime';

function TypeChoice({ options, value, onChange, name }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label={name}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={`text-start rounded-xl2 px-3 py-2.5 transition-all ${
            value === option.value ? 'bg-brand-100 ring-2 ring-brand-500' : 'bg-slate-50 ring-1 ring-slate-200 hover:ring-slate-300'
          }`}
        >
          <span className="block text-sm font-bold text-slate-900">{option.label}</span>
          <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">{option.hint}</span>
        </button>
      ))}
    </div>
  );
}

// Formulaire de creation / modification d'un bot : identite, types d'entree et de
// sortie, code JavaScript, et panneau de test (execute le brouillon dans le bac a sable).
export default function BotEditor({ initial = null, onSaved }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: initial?.name || '',
    command: initial?.command || '',
    description: initial?.description || '',
    inputType: initial?.inputType || 'text',
    outputType: initial?.outputType || 'text',
    code: initial?.code || BOT_CODE_TEMPLATE
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [testInput, setTestInput] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));

  function onCodeKeyDown(event) {
    // Tabulation = 2 espaces (au lieu de quitter le champ).
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const { selectionStart, selectionEnd, value } = event.target;
    const next = `${value.slice(0, selectionStart)}  ${value.slice(selectionEnd)}`;
    set('code')(next);
    requestAnimationFrame(() => {
      event.target.selectionStart = selectionStart + 2;
      event.target.selectionEnd = selectionStart + 2;
    });
  }

  async function runTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const response = await fetch(`/api/bots/${initial ? initial.id : 0}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: testInput, draft: form })
      });
      const data = await response.json();
      setTestResult(data.success ? data : { ok: false, message: data.message || t("Erreur") });
    } catch (e) {
      setTestResult({ ok: false, message: t("Impossible de contacter le serveur") });
    } finally {
      setTesting(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const response = await fetch(initial ? `/api/bots/${initial.id}` : '/api/bots', {
        method: initial ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await response.json();
      if (!data.success) {
        setError(data.message || t("Une erreur est survenue"));
        return;
      }
      showToast({
        title: initial ? t("Bot enregistre") : t("Bot soumis"),
        message: t("Un administrateur doit le valider avant sa publication."),
        type: 'success',
        playSound: false
      });
      onSaved && onSaved(data.bot);
    } catch (e) {
      setError(t("Impossible de contacter le serveur"));
    } finally {
      setSaving(false);
    }
  }

  const label = 'block text-sm font-semibold text-slate-800 mb-1.5';

  return (
    <form onSubmit={save} className="space-y-6">
      <section className="nx-card p-5 sm:p-6 space-y-5">
        <h2 className="font-display text-lg font-bold text-slate-900">{t("Identite du bot")}</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={label} htmlFor="bot-name">{t("Nom")}</label>
            <input id="bot-name" className="nx-field" value={form.name} maxLength={BOT_LIMITS.nameMax} onChange={(e) => set('name')(e.target.value)} placeholder="YT Bot" required />
          </div>
          <div>
            <label className={label} htmlFor="bot-command">{t("Commande")}</label>
            <div className="relative">
              <span className="absolute start-4 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">/</span>
              <input
                id="bot-command"
                className="nx-field ps-8 font-mono"
                value={form.command}
                maxLength={BOT_LIMITS.commandMax}
                onChange={(e) => set('command')(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                placeholder="ytbot"
                required
              />
            </div>
          </div>
        </div>
        <div>
          <label className={label} htmlFor="bot-description">{t("Description")}</label>
          <textarea
            id="bot-description"
            className="nx-field min-h-[84px]"
            value={form.description}
            maxLength={BOT_LIMITS.descriptionMax}
            onChange={(e) => set('description')(e.target.value)}
            placeholder={t("Que fait votre bot et comment l'utiliser ?")}
            required
          />
          <p className="text-[11px] text-slate-400 mt-1 text-end nx-tabular">{form.description.length}/{BOT_LIMITS.descriptionMax}</p>
        </div>
      </section>

      <section className="nx-card p-5 sm:p-6 space-y-5">
        <h2 className="font-display text-lg font-bold text-slate-900">{t("Entree et sortie")}</h2>
        <div>
          <p className={label}>{t("Type d'entree (ce que l'utilisateur tape apres la commande)")}</p>
          <TypeChoice name={t("Type d'entree")} options={INPUT_TYPE_OPTIONS} value={form.inputType} onChange={set('inputType')} />
        </div>
        <div>
          <p className={label}>{t("Type de sortie (ce que votre bot renvoie)")}</p>
          <TypeChoice name={t("Type de sortie")} options={OUTPUT_TYPE_OPTIONS} value={form.outputType} onChange={set('outputType')} />
          {form.outputType === 'embed' && (
            <p className="text-[11px] text-slate-500 mt-2">{t("Lecteurs autorises")} : {EMBED_HOSTS_LABEL}</p>
          )}
        </div>
      </section>

      <section className="nx-card p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileCode2 size={20} className="text-brand-500" /> {t("Code (JavaScript)")}
          </h2>
          <button type="button" className="nx-btn-ghost nx-btn-sm" onClick={() => set('code')(BOT_CODE_TEMPLATE)}>
            {t("Modele YouTube")}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {t("Definissez une fonction")} <code className="font-mono text-brand-600">run(input, ctx)</code> {t("qui renvoie le resultat. Disponible : fetch(url), sleep(ms), console.log(), JSON, Math, Date.")}{' '}
          {t("Entree attendue")} : <strong>{inputHint(form.inputType)}</strong>.
        </p>
        <textarea
          className="w-full min-h-[320px] rounded-xl2 bg-ink text-slate-100 font-mono text-[13px] leading-relaxed p-4 outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 resize-y"
          value={form.code}
          onChange={(e) => set('code')(e.target.value)}
          onKeyDown={onCodeKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={t("Code du bot")}
        />
        <p className="text-[11px] text-slate-400 text-end nx-tabular">{form.code.length}/{BOT_LIMITS.codeMax}</p>
      </section>

      <section className="nx-card p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <Terminal size={20} className="text-brand-500" /> {t("Tester")}
        </h2>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            className="nx-field flex-1"
            value={testInput}
            onChange={(e) => setTestInput(e.target.value)}
            placeholder={t("Valeur de test") + ` (${inputHint(form.inputType)})`}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                runTest();
              }
            }}
          />
          <button type="button" className="nx-btn-secondary shrink-0" onClick={runTest} disabled={testing}>
            {testing ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} {t("Lancer le test")}
          </button>
        </div>
        {testResult && (
          <div className={`rounded-xl2 p-4 text-sm ${testResult.ok ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-red-50 ring-1 ring-red-200'}`}>
            {testResult.ok ? (
              <div className="space-y-2">
                <p className="font-semibold text-emerald-700">{t("Reussi")}</p>
                {testResult.output.kind === 'text' ? (
                  <p className="whitespace-pre-wrap break-words text-slate-800">{testResult.output.text}</p>
                ) : (
                  <>
                    <p className="font-mono text-xs break-all text-slate-600">{testResult.output.url}</p>
                    <BotOutputView output={testResult.output} />
                  </>
                )}
              </div>
            ) : (
              <p className="font-semibold text-red-600">{testResult.message}</p>
            )}
            {testResult.logs && testResult.logs.length > 0 && (
              <pre className="mt-3 text-[11px] text-slate-500 whitespace-pre-wrap">{testResult.logs.join('\n')}</pre>
            )}
          </div>
        )}
      </section>

      <div className="rounded-xl2 bg-brand-50 text-brand-700 text-sm p-4 flex gap-3">
        <ShieldCheck size={20} className="shrink-0 mt-0.5" />
        <p>
          {t("Votre bot sera examine par un administrateur avant d'etre publie. Toute modification du code ou de la description le renvoie en validation.")}
        </p>
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl2 px-4 py-3">{error}</p>}

      <div className="flex justify-end">
        <button type="submit" className="nx-btn-primary nx-btn-lg" disabled={saving}>
          {saving ? <Loader2 size={18} className="animate-spin" /> : initial ? <Save size={18} /> : <Send size={18} />}
          {initial ? t("Enregistrer et renvoyer en validation") : t("Soumettre pour validation")}
        </button>
      </div>
    </form>
  );
}
