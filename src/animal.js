// Which animal belongs to an email address: the same address always gives the same one, about half of all people get each
export function animalOf(email) { let h = 2166136261; for (const c of String(email ?? '').trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return KINDS[(h >>> 0) % 3] }
export const NAME = { cat: 'mèo', dog: 'chó con', squirrel: 'sóc' }, KINDS = Object.keys(NAME)
