import { t } from '@/lib/i18n/runtime';

// Libelles et icones des types d'entree / de sortie d'un bot.
export const INPUT_TYPE_OPTIONS = [
  { value: 'text', get label() { return t("Texte"); }, get hint() { return t("Une phrase ou un mot (ex. le nom d'une musique)"); } },
  { value: 'url', get label() { return t("Lien"); }, get hint() { return t("Une adresse http(s) (ex. un lien YouTube)"); } },
  { value: 'number', get label() { return t("Nombre"); }, get hint() { return t("Une valeur numerique"); } }
];

export const OUTPUT_TYPE_OPTIONS = [
  { value: 'text', get label() { return t("Texte"); }, get hint() { return t("Une reponse ecrite dans le salon"); } },
  { value: 'image', get label() { return t("Image"); }, get hint() { return t("Un lien https vers une image"); } },
  { value: 'audio', get label() { return t("Audio"); }, get hint() { return t("Un lien https vers un son : joue dans le salon vocal"); } },
  { value: 'video', get label() { return t("Video"); }, get hint() { return t("Un lien https vers une video : jouee dans le salon vocal"); } },
  { value: 'embed', get label() { return t("Lecteur integre"); }, get hint() { return t("Un lien integrable (YouTube, Vimeo, Spotify...) : regarde ensemble dans le salon vocal"); } }
];

export function inputLabel(value) {
  return (INPUT_TYPE_OPTIONS.find((option) => option.value === value) || INPUT_TYPE_OPTIONS[0]).label;
}

export function outputLabel(value) {
  return (OUTPUT_TYPE_OPTIONS.find((option) => option.value === value) || OUTPUT_TYPE_OPTIONS[0]).label;
}

export const STATUS_META = {
  pending: { get label() { return t("En attente de validation"); }, className: 'bg-amber-100 text-amber-700' },
  approved: { get label() { return t("Approuve"); }, className: 'bg-emerald-100 text-emerald-700' },
  rejected: { get label() { return t("Refuse"); }, className: 'bg-red-100 text-red-600' }
};
