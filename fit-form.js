/* Native modal shell. The original Google Form owns its answers,
   validation, and confirmation; never infer a successful submission. */
(() => {
  'use strict';
  const dialog = document.getElementById('fit-dialog');
  const frame = document.getElementById('fit-frame');
  if (!dialog || !frame || typeof dialog.showModal !== 'function') return;
  const closeButton = dialog.querySelector('[data-fit-close]');
  const shell = dialog.querySelector('.fit-frame-shell');
  const loading = dialog.querySelector('.fit-frame-loading');
  let opener = null;
  let loaded = false;
  let timer = null;

  function stopLoading() {
    window.clearTimeout(timer);
    loading.hidden = true;
    shell.setAttribute('aria-busy', 'false');
  }
  frame.addEventListener('load', () => {
    if (loaded) stopLoading();
  });

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-fit-open]');
    if (!trigger || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dialog.open) return;
    opener = trigger;
    dialog.showModal();
    document.documentElement.classList.add('fit-modal-open');
    if (!loaded) {
      loaded = true;
      frame.src = frame.dataset.src;
      timer = window.setTimeout(stopLoading, 12000);
    }
    closeButton.focus({ preventScroll: true });
  });
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('fit-modal-open');
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  });
  // Intentionally keep the frame alive when closing, preserving an unfinished
  // questionnaire for the current page session. No answers are stored by Clover JS.
  // A visible close control stays accessible even if keyboard focus is in the iframe.
})();
