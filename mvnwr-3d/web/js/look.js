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
  document.querySelector('meta[name="theme-color"]').content = dark ? '#23251D' : '#F2EAD8';
  if (before !== root.dataset.look) heard(dark);
}

phone.addEventListener('change', apply);
new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
