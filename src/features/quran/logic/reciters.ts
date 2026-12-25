// The website's reciters, order and ids (web `components/quran/audioReciters.ts`). The recordings are Quran Foundation's
// (D49): our server knows which of its recordings belongs to each id (WEB-07).
export const RECITERS = [
  { id: 'dossari', name: 'Yasser Al-Dossari' },
  { id: 'alafasy', name: 'Mishary Alafasy' },
  { id: 'abdulbasit', name: 'Abdul Basit (Murattal)' },
  { id: 'husary', name: 'Mahmoud Al-Husary' },
  { id: 'sudais', name: 'Abdur-Rahman As-Sudais' },
  { id: 'maher', name: 'Maher Al-Muaiqly' },
  { id: 'minshawi', name: 'Muhammad Al-Minshawi' },
] as const;

export type ReciterId = (typeof RECITERS)[number]['id'];

export const reciterName = (id: ReciterId): string => RECITERS.find((r) => r.id === id)!.name;
