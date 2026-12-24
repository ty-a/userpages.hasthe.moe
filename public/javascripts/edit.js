const LANGUAGE = /^[\w-]{1,20}$/;

const userpages = document.getElementById('userpages');
const row = document.getElementById('language-row');
const addForm = document.getElementById('addlanguage');
const newLanguage = document.getElementById('newlang');

function addLanguage(language) {
  const added = row.content.cloneNode(true);
  const label = added.querySelector('label');
  const input = added.querySelector('input');
  label.textContent = language;
  label.htmlFor = `lang-${language}`;
  input.id = `lang-${language}`;
  input.name = language;
  userpages.append(added);
  input.focus();
}

addForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const language = newLanguage.value.trim();
  const exists = document.getElementById(`lang-${language}`) !== null;

  // "user" is the name of the username field
  if (!LANGUAGE.test(language) || language === 'user') {
    newLanguage.setCustomValidity('Invalid language code');
  } else if (exists) {
    newLanguage.setCustomValidity('This language was already added');
  } else {
    addLanguage(language);
    newLanguage.value = '';
    return;
  }
  newLanguage.reportValidity();
});

newLanguage.addEventListener('input', () => newLanguage.setCustomValidity(''));

userpages.addEventListener('click', (event) => {
  if (event.target.matches('.delete-language')) {
    event.target.closest('.language').remove();
  }
});
