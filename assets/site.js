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
  const query = new URLSearchParams(location.search);
  const product = query.get('product');
  const select = form.elements.Product;
  if (Array.from(select.options).some(option => option.value === product)) select.value = product;
  const polymerFields = document.querySelector('#polymer-fields');
  const pipeFields = document.querySelector('#pipe-fields');
  const grade = form.elements.namedItem('Grade reference');
  const notes = form.elements.namedItem('Specification');
  const notesLabel = document.querySelector('#rfq-notes-label');
  grade.value = (query.get('grade') || '').slice(0, 100);
  const updateProductFields = () => {
    const pipes = select.value === 'Steel Pipes';
    polymerFields.hidden = polymerFields.disabled = pipes;
    pipeFields.hidden = pipeFields.disabled = !pipes;
    notesLabel.textContent = pipes ? 'Inspection, finish or other requirements' : 'Specification and requirements';
    notes.required = !pipes && !grade.value.trim();
  };
  select.addEventListener('change', updateProductFields);
  grade.addEventListener('input', updateProductFields);
  updateProductFields();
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

const catalogue = document.querySelector('#grades');
if (catalogue) {
  const filters = catalogue.querySelector('.grade-filters');
  const search = document.querySelector('#grade-search');
  const cards = Array.from(catalogue.querySelectorAll('[data-grade]'));
  const status = document.querySelector('#grade-status');
  const fields = ['family', 'application', 'category'].map(key => [key, document.querySelector('#grade-' + key)]);
  function filterGrades() {
    const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let visible = 0;
    cards.forEach(card => {
      const text = card.textContent.toLowerCase();
      const matches = terms.every(term => text.includes(term)) && fields.every(([key, field]) => !field.value || card.dataset[key] === field.value);
      card.hidden = !matches;
      if (matches) visible += 1;
    });
    status.textContent = visible ? visible + (visible === 1 ? ' result' : ' results') : 'No matching grades. Try another search or filter.';
  }
  filters.hidden = false;
  filters.addEventListener('input', filterGrades);
  filters.addEventListener('change', filterGrades);
  filterGrades();
}
