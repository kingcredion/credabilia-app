// Which guides a guide links to at the bottom ("More autograph guides"). Each group is one ring, and a guide links to the ones on either side of it, so every guide is
// linked from as many pages as it links to: none is left with only the index pointing at it. Sports signers are kept next to others from the same sport.
export const SPORT_RINGS = [
  ['babe-ruth', 'lou-gehrig', 'jimmie-foxx', 'joe-dimaggio', 'ted-williams', 'mickey-mantle', 'willie-mays', 'hank-aaron', 'jackie-robinson', 'roy-campanella', 'duke-snider', 'derek-jeter', 'mariano-rivera', 'aaron-judge', 'reggie-jackson', 'shohei-ohtani', 'ichiro-suzuki',
    'ken-griffey-jr', 'barry-bonds', 'cal-ripken-jr', 'nolan-ryan', 'tom-seaver', 'tom-glavine', 'pete-rose', 'johnny-bench', 'sandy-koufax', 'roberto-clemente', 'roger-maris', 'thurman-munson', 'yogi-berra', 'stan-musial', 'honus-wagner', 'cy-young', 'ty-cobb',
    'shoeless-joe-jackson', 'christy-mathewson', 'walter-johnson', 'satchel-paige'],
  ['michael-jordan', 'kobe-bryant', 'lebron-james', 'magic-johnson', 'larry-bird', 'wilt-chamberlain', 'shaquille-oneal', 'stephen-curry', 'bill-russell', 'pete-maravich',
    'julius-erving', 'kareem-abdul-jabbar'],
  ['tom-brady', 'joe-montana', 'aaron-rodgers', 'josh-allen', 'patrick-mahomes', 'peyton-manning', 'eli-manning', 'rob-gronkowski', 'brett-favre', 'john-elway', 'walter-payton', 'gale-sayers', 'barry-sanders', 'emmitt-smith', 'johnny-unitas', 'jim-thorpe', 'oj-simpson',
    'jim-brown', 'vince-lombardi', 'joe-namath', 'dan-marino', 'jerry-rice'],
  ['muhammad-ali', 'mike-tyson', 'joe-frazier', 'rocky-marciano', 'joe-louis', 'jack-johnson', 'jack-dempsey', 'sugar-ray-robinson', 'sonny-liston', 'george-foreman',
    'floyd-mayweather-jr', 'hulk-hogan'],
  ['tiger-woods', 'jack-nicklaus', 'arnold-palmer', 'bobby-jones'],
  ['jesse-owens', 'ayrton-senna', 'michael-schumacher', 'lewis-hamilton', 'dale-earnhardt', 'evel-knievel'],
  ['wayne-gretzky', 'gordie-howe', 'bobby-orr'],
  ['lionel-messi', 'cristiano-ronaldo', 'pele', 'diego-maradona'],
];
const SPORTS = SPORT_RINGS.flat();
const place = slug => { const i = SPORTS.indexOf(slug); return i < 0 ? SPORTS.length : i; };

export function neighbors(entry, list, each = 3) {
  const i = list.findIndex(x => x.slug === entry.slug), n = list.length;
  if (i < 0) return [];
  const found = [];
  for (let step = 1; step <= each; step++) for (const j of [(i + step) % n, (i - step + n) % n]) if (j !== i && !found.includes(list[j])) found.push(list[j]);
  return found;
}
export const guideRing = (signer, signers) => {
  const group = s => s.group || 'Sports';
  const ring = signers.filter(s => group(s) === group(signer));
  return neighbors(signer, group(signer) === 'Sports' ? [...ring].sort((a, b) => place(a.slug) - place(b.slug)) : ring);
};
