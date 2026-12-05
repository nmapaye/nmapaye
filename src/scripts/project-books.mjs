export function enhanceProjectBooks(bookcase) {
  const dialog = bookcase?.querySelector('dialog');
  if (typeof dialog?.showModal !== 'function') return;

  let opener;
  let pages;
  let originalBook;

  dialog.addEventListener('close', () => {
    if (pages && originalBook) originalBook.append(pages);
    dialog.removeAttribute('aria-labelledby');
    opener?.focus({ preventScroll: true });
    opener = pages = originalBook = undefined;
  });

  bookcase.querySelectorAll('details').forEach((book) => {
    const cover = book.querySelector('summary');
    const panel = book.querySelector('article');
    const title = panel?.querySelector('h4');
    if (!cover || !panel || !title) return;

    const button = bookcase.ownerDocument.createElement('button');
    button.type = 'button';
    for (const { name, value } of cover.attributes) button.setAttribute(name, value);
    button.setAttribute('aria-haspopup', 'dialog');
    button.append(...cover.cloneNode(true).childNodes);

    button.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') button.setAttribute('data-touch-pressed', '');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, () => button.removeAttribute('data-touch-pressed'));
    }

    button.addEventListener('click', () => {
      opener = button;
      originalBook = book;
      pages = panel;
      dialog.style.setProperty('--cover-color', getComputedStyle(book).getPropertyValue('--cover-color'));
      dialog.setAttribute('aria-labelledby', title.id);
      dialog.append(panel);
      dialog.showModal();
      dialog.scrollTop = 0;
    });

    book.before(button);
    book.hidden = true;
  });
}
