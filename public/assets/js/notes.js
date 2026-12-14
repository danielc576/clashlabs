/* The "How it works" sheet: how a fight is decided, the contests and what the modifiers do. Loads on the first tap on [?]. */
import { testById, fmtInt } from './physics.js';
import { MODS } from './memes.js';
import { baseOf, GAMES, titleOf, TWIST_CHANCE, TWISTS } from './clash.js';

export function notes(S, el) {
  const { winner, margin } = baseOf(S.A, S.B, S.test), pct = Math.round(TWIST_CHANCE * 100);
  const times = margin >= 1000 ? 'more than 1,000' : margin >= 10 ? fmtInt(Math.round(margin)) : margin.toFixed(1);
  const fold = (title, open, ...kids) => el('details', { open }, el('summary', { text: title }), ...kids);
  const list = (items) => el('ul', { class: 'tests' }, items);
  return [
    fold('Who decides the winner?', true,
      el('p', { text: 'Physics. Every fighter has a mass, a reach, a speed and muscles. A hit’s energy is force times distance (E = F·d), a body soaks about 25 joules per kilogram, and only so many attackers fit around one target.' }),
      el('p', { text: `No luck. The same matchup always ends the same way. ${pct}% of fights get one of ${TWISTS.length} plot twists, but that is showbiz: a twist can make the winner sweat, never lose. Only two identical sides draw.` }),
      el('p', {}, el('b', { text: `${titleOf(S.A)} vs ${titleOf(S.B)}: ` }), winner === 'draw' ? 'physics calls it dead even.' : `physics has a winner${margin > 1.05 ? `, ahead by a factor of ${times}` : ', just barely'}. Place your bet to see who.`)),
    fold('The five contests', false, list(GAMES.map((g) => el('li', {}, el('span', {}, `${g.emoji} `, el('b', { text: g.name }), ` ${testById[g.id].blurb}`), el('code', { text: testById[g.id].formula }))))),
    fold('What the modifiers do', false,
      el('p', { text: 'They change the body, and the physics does the rest.' }),
      list(MODS.slice(1).map((m) => el('li', {}, el('span', {}, `${m.emoji} `, el('b', { text: m.name }), `: ${m.tip}.`))))),
    fold('How sure are we?', false,
      el('p', { text: 'Not very, and that is the fun. Masses, speeds and grip come from published measurements where they exist, and estimates where they don’t. The Legends (angry goose, Florida Man and friends) are pure guesswork with a straight face. The methodology page lists every number for the real animals and people.' }))
  ];
}
