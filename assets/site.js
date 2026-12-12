const menu = document.querySelector('#menu');
const nav = document.querySelector('#nav');
menu.hidden = false;
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') === 'true';
  menu.setAttribute('aria-expanded', String(!open));
  nav.classList.toggle('open', !open);
});
const form = document.querySelector('#rfq');
if (form) {
  const product = new URLSearchParams(location.search).get('product');
  const select = form.elements.Product;
  if (Array.from(select.options).some(option => option.value === product)) select.value = product;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const entries = Array.from(new FormData(form)).filter(([, value]) => value.trim());
    const message = ['Hello KS Global Enterprises, I’d like to request a quote.', '', ...entries.map(([key, value]) => key + ': ' + value.trim())].join('\n');
    location.href = 'https://wa.me/919971720547?text=' + encodeURIComponent(message);
  });
}

const navigationGroups = nav.querySelectorAll('.nav-menu');
navigationGroups.forEach(group => {
  group.addEventListener('toggle', () => {
    if (group.open) navigationGroups.forEach(other => { if (other !== group) other.open = false; });
  });
  group.addEventListener('keydown', event => {
    if (event.key === 'Escape' && group.open) {
      event.stopPropagation();
      group.open = false;
      group.querySelector('summary').focus();
    }
  });
});
document.addEventListener('click', event => {
  navigationGroups.forEach(group => { if (!group.contains(event.target)) group.open = false; });
});
