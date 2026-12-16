// Keep short examples out of the tab order while allowing keyboard scrolling.
const overflow = new ResizeObserver(entries => {
  for (const { target } of entries) {
    if (target.scrollWidth > target.clientWidth) target.tabIndex = 0;
    else target.removeAttribute('tabindex');
  }
});
for (const block of document.querySelectorAll('pre')) {
  overflow.observe(block);
  const button = document.createElement('button');
  button.className = 'copy';
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  let reset;
  button.addEventListener('click', async () => {
    const code = block.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = 'Selected';
    }
    clearTimeout(reset);
    reset = setTimeout(() => { button.textContent = 'Copy'; }, 2500);
  });
  block.parentElement.prepend(button);
}

const search = document.getElementById('search');
if (search) {
  const results = document.getElementById('matches');
  const entries = Array.from(document.querySelectorAll('article h2, article h3, article h4'), heading => {
    let text = heading.textContent;
    for (let node = heading.nextElementSibling; node && !/^H[2-4]$/.test(node.tagName); node = node.nextElementSibling) {
      text += ' ' + node.textContent;
    }
    return { heading, text: text.toLowerCase() };
  });
  search.parentElement.hidden = false;
  search.addEventListener('input', () => {
    const query = search.value.trim().toLowerCase();
    results.replaceChildren();
    if (!query) return;
    for (const { text, heading } of entries) {
      if (!text.includes(query)) continue;
      const link = document.createElement('a');
      link.href = '#' + heading.id;
      link.textContent = heading.textContent;
      results.append(link);
    }
    if (!results.childElementCount) results.textContent = 'No matching sections';
  });
}
