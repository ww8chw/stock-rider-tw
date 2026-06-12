// js/profanity.js — 純邏輯，無副作用
const BLACKLIST = [
  // 中文
  '幹','幹你','幹妳','靠北','靠杯','他媽','她媽','你媽','妳媽','婊','賤','機掰','雞掰',
  '操你','操妳','去死','智障','白痴','白癡','低能','垃圾','廢物','滾蛋','王八','婊子','賤人',
  // 英文
  'fuck','shit','bitch','asshole','dick','cunt','bastard','slut','whore','nigger','faggot','retard',
];

export function sanitize(nickname) {
  return (nickname ?? '').trim().slice(0, 12);
}

export function isClean(nickname) {
  const name = sanitize(nickname);
  if (name.length === 0) return false;
  const lower = name.toLowerCase();
  return !BLACKLIST.some((w) => lower.includes(w));
}
