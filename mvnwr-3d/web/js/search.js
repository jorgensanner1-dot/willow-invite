// Finds units, trails, places, towns, lakes, creeks, parks and rules by their names, and by what their cards say.

/** Lower case, without accents, one space between the words and at both ends: ' wat' finds the beginning of a word, ' water ' a whole one. */
const plain = s => ' ' + s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bsaint\b/g, 'st') + ' ';

/** What people type, and the beginnings of the words that the cards use for the same thing. */
const SAME = Object.fromEntries([
  ['bathroom washroom toilet outhouse lavatory restroom', ['restroom', 'toilet']],
  ['bike biking bicycle bicycling cycling cyclist ebike', ['bik', 'bicycl', 'cyclist']],
  ['hike hiking walk walking', ['hik', 'walk ', 'walks ', 'walking ', 'walked ', 'walkers ']],
  ['ski skiing', ['skiing ', 'skis ', 'ski ']],
  ['horse horseback', ['horse']],
  ['canoe canoeing kayak kayaking paddling', ['canoe', 'kayak', 'paddl', 'boat launch', 'boats ']],
  ['boat boating ramp', ['boat']],
  ['fish fishing', ['fish']],
  ['hunt hunting hunter', ['hunt']],
  ['bird birding birdwatching', ['bird']],
  ['dog pet leash', ['dog', 'pet ', 'pets ']],
  ['view viewpoint lookout', ['overlook', 'view']],
  ['wheelchair accessible accessibility disabled', ['accessib', 'wheelchair']],
  ['camp camping tent', ['camp']],
  ['swim swimming beach', ['swim', 'beach']],
  ['history historic museum', ['histor', 'museum']],
  ['goose geese', ['goose', 'geese']],
  ['playground playgrounds play', ['playground', 'play ']],
  ['snowshoe snowshoeing', ['snowshoe']],
  ['snowmobile snowmobiling', ['snowmobil']],
  ['picnic picnicking', ['picnic']],
  ['deer', ['deer ']],
  ['duck waterfowl', ['duck', 'waterfowl']],
  ['trout', ['trout']],
  ['waterfall falls', ['waterfall', 'falls ', 'fall ']],
  ['saint', ['st ']],
  ['ft', ['fort ']],
  ['lk', ['lake ']],
  ['mt mtn', ['mount ', 'mountain ', 'mt ']],
  ['nat natl', ['national ']],
  ['bwca bwcaw', ['boundary waters', 'bwca']],
].flatMap(([typed, found]) => typed.split(' ').map(w => [w, found])));

/** The beginnings of words that count as a hit for a typed word: the word itself, also when it was typed in the plural, and words for the same thing. */
function beginnings(word) {
  const one = word.length > 3 ? word.replace(/ies$/, '').replace(/(sh|ch|x|ss)es$/, '$1').replace(/([^s])s$/, '$1') : word;
  const same = (Object.hasOwn(SAME, one) && SAME[one]) || (one.length > 3 && SAME[Object.keys(SAME).find(k => k.startsWith(one))]) || [];
  return [one, ...same];
}
/** Things to do and animals: a search for one of them wants to know where, and not what is called like it. */
const DOING = new Set('bike biking bicycle bicycling cycling hike hiking walk walking ski skiing horse horseback canoe canoeing kayak kayaking paddling boat boating fish fishing hunt hunting bird birding birdwatching camp camping tent swim swimming beach playground playgrounds snowshoe snowshoeing snowmobile snowmobiling picnic picnicking deer duck waterfowl trout goose geese'.split(' '));
const has = (text, starts) => starts.some(s => text.includes(' ' + s));

/** The known word that is one wrong, missing, extra or swapped letter away, in long words two. */
function closest(word, known) {
  let best = null, off = word.length > 7 ? 3 : 2;
  for (const k of known) {
    if (Math.abs(k.length - word.length) >= off || (k[0] !== word[0] && k[1] !== word[1])) continue;
    const d = steps(word, k, off);
    if (d < off) [best, off] = [k, d];
  }
  return best;
}
function steps(a, b, most) {
  let last = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], last[j - 2] + 1);
    }
    if (Math.min(...next) >= most) return most;
    [last, row] = [row, next];
  }
  return row[b.length];
}

/** The sentences of a text; the dot in "St. Lawrence", "p.m." or "U.S." does not end one. */
const sentences = text => text.replace(/([^ .]{3,}\.)\s+(?=[A-Z])/g, '$1\n').split('\n');

/** The sentence with the word that was looked for, cut when it is very long. */
function excerpt(text, starts, whole) {
  const s = (whole ? text : sentences(text).find(t => has(plain(t), starts)) || text).trim().replace(/\.$/, '');
  if (s.length <= 130) return s.charAt(0).toUpperCase() + s.slice(1);
  const words = s.split(' ');
  let from = Math.max(0, words.findIndex(w => has(plain(w), starts)) - 7), out = '';
  if (words.slice(0, from).join(' ').length < 30) from = 0;
  let i = from;
  while (i < words.length && (out + words[i]).length < 118) out += (out ? ' ' : '') + words[i++];
  return (from ? '… ' : '') + out + (i < words.length ? ' …' : '');
}

/**
 * `entries` is a list of { name, kind, where, says, go, minor, rule }: `kind` holds more words that lead to it, `where` its city and county, `says` texts from its card
 * (a text in a list of its own is shown whole), and go(why) makes the row for the list. A single word that is only part of the name of a
 * lake or town (`minor`) counts less than what a card of the refuge says. Entries that fit equally well are sorted by far(at) times `pull`, those without `at` first.
 */
export function makeSearch(entries, far = () => 0) {
  const index = entries.map(e => ({ ...e, n: plain(e.name), k: plain(e.kind || ''), w: plain((e.kind || '') + ' ' + (e.where || '')), s: (e.says || []).filter(Boolean).map(t => (Array.isArray(t) ? { text: t[0], p: plain(t[0]), whole: true } : { text: t, p: plain(t) })) }));
  let known = null;                                                                 // all longer words of the names, for a word with a wrong letter
  return function find(words, again) {
    const typed = plain(words).replace(/(\w) (mn|minn|minnesota) $/, '$1 '), one = typed.trim(), want = one.split(' ').filter(Boolean).map(beginnings), doing = DOING.has(one);
    if (!want.length) return [];
    const hits = [];
    for (const e of index) {
      const rest = want.filter(w => !has(e.n, w)), left = rest.filter(w => !has(doing ? e.k : e.w, w));
      let score = 0, why = null;
      if (doing) {
        const t = e.s.find(u => has(u.p, want[0]));
        if (t) {                                                                     // the refuge's own places come first, but not with a sentence that forbids it
          why = excerpt(t.text, want[0], t.whole);
          score = e.at ? 4.4 : /\b(no|not|never|closed)\b/i.test(why) ? 2 : 4.6;
        } else if (!rest.length) score = e.minor ? 1.8 : 4;
        else if (!left.length) score = e.minor ? 1 : 4.4;
      } else if (!rest.length) score = e.rule ? 7 : e.n === typed ? 6 : e.minor ? (want.length > 1 ? 3.5 : 1.8) : want[0].some(s => e.n.startsWith(' ' + s)) ? 5 : 4;
      else if (!left.length) score = e.minor ? 1 : 3;
      else if (left.every(w => e.s.some(t => has(t.p, w)))) {
        const t = e.s.find(u => left.every(w => has(u.p, w))) || e.s.find(u => has(u.p, left[0]));
        score = 2;
        why = excerpt(t.text, left[0], t.whole);
      }
      if (score) hits.push({ e, score, why: e.rule ? excerpt(e.s[0].text, want[0]) : why });
    }
    if (!hits.length && !again) {
      known = known || new Set(index.flatMap(e => e.n.trim().split(' ').filter(w => w.length > 3)));
      const better = one.split(' ').map(w => (w.length < 4 || known.has(w) ? w : closest(w, known) || w)).join(' ');
      if (better !== one) return Object.assign(find(better, true), { instead: better });
    }
    for (const h of hits) h.far = h.e.at ? far(h.e.at) * (h.e.pull || 1) : 0;
    return hits.sort((a, b) => b.score - a.score || a.far - b.far).map(h => () => h.e.go(h.why));      // equal ones stay in the order of the entries
  };
}
