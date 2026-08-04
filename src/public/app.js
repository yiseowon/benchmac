const mac = document.querySelector('#mac');
const memory = document.querySelector('#memory');
if (mac && memory) mac.addEventListener('change', () => {
  memory.replaceChildren(...mac.selectedOptions[0].dataset.memory.split(',').map(value => new Option(value, value)));
});

const model = document.querySelector('#model');
document.querySelectorAll('[data-model-pick]').forEach(link => link.addEventListener('click', () => {
  if (model) model.value = link.dataset.modelPick;
}));

const search = document.querySelector('.model-search');
if (search) search.addEventListener('input', () => {
  const query = search.value.trim().toLowerCase();
  document.querySelectorAll('.model-table tbody tr').forEach(row => { row.hidden = !row.textContent.toLowerCase().includes(query); });
});
