// Light or dark: what the person has chosen here, or else what the page around this one or the phone is set to.
const root = document.documentElement, phone = matchMedia('(prefers-color-scheme: dark)');
let choice = 'auto', heard = () => {};

export const isDark = () => choice === 'dark' || (choice === 'auto' && (root.dataset.theme ? root.dataset.theme === 'dark' : phone.matches));

/** `to` is 'auto', 'light' or 'dark'. */
export function setLook(to) {
  choice = to;
  apply();
}

/** `f` hears true or false whenever the colours change. */
export const whenLookChanges = f => { heard = f; };

function apply() {
  const dark = isDark(), before = root.dataset.look;
  root.dataset.look = dark ? 'dark' : 'light';
  tint();
  if (before !== root.dataset.look) heard(dark);
}

let sky = false;
/** The colour that tells the phone whether its clock and battery signs must be dark or light. A photo is bright in both looks, the sky above it is not. */
export function tint(seesSky = sky) {
  sky = seesSky;
  document.querySelector('meta[name="theme-color"]').content = isDark() && (sky || !document.body.classList.contains('photo')) ? '#23251D' : '#F2EAD8';
}

phone.addEventListener('change', apply);
new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
