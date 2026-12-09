const form = document.getElementById('contact-form');
const statusBox = document.getElementById('contact-status');

form?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!statusBox) return;

  const name = document.getElementById('contact-name')?.value.trim();
  const email = document.getElementById('contact-email')?.value.trim();
  const message = document.getElementById('contact-message')?.value.trim();

  if (!name || !email || !message) {
    statusBox.className = 'alert alert-danger';
    statusBox.textContent = 'Please complete your name, email address, and message before submitting.';
    statusBox.classList.remove('hidden');
    return;
  }

  // Static site demo handler: replace with Formspree / Web3Forms / backend API when deployed
  statusBox.className = 'alert alert-success';
  statusBox.innerHTML =
    '<div><strong>Message prepared!</strong> This static site uses client-side form validation. Connect your form endpoint (e.g. Formspree, Netlify Forms, or your backend API) or email <strong>support@easyconvert.example</strong> directly.</div>';
  statusBox.classList.remove('hidden');
  form.reset();
});
