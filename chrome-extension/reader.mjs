// Self-contained: Chrome serializes this function into the isolated main frame.
// It receives no profile data, makes no requests, and never modifies the page.
export function readListing() {
  if (!/^https?:$/.test(location.protocol)) return { error: 'unsupported' };
  const excluded = 'script,style,noscript,template,nav,header,footer,aside,form,input,textarea,select,button,[contenteditable]:not([contenteditable="false"]),[hidden],[aria-hidden="true"],[role="navigation"],[role="dialog"]';
  const isVisible = element => {
    if (element.closest(excluded)) return false;
    for (let current = element; current; current = current.parentElement) {
      const css = getComputedStyle(current);
      if (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse' || css.opacity === '0' || css.contentVisibility === 'hidden') return false;
    }
    return element.getClientRects().length > 0;
  };
  const articles = [...document.querySelectorAll('article')].filter(isVisible);
  const main = [...document.querySelectorAll('main,[role="main"]')].find(isVisible);
  const article = articles.find(element => element.querySelector('h1'));
  const root = article || main || (articles.length === 1 ? articles[0] : document.body);
  if (!root) return { error: 'empty' };
  let output = '';
  let nodes = 0;
  let cut = false;
  function visit(node) {
    if (++nodes > 25000 || output.length > 24000) { cut = true; return; }
    if (node.nodeType === Node.TEXT_NODE) {
      output += node.textContent.replace(/\s+/g, ' ');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node;
    if (!isVisible(element)) return;
    const block = /^(H[1-6]|P|LI|DIV|SECTION|ARTICLE|MAIN|BR|DT|DD|TR)$/.test(element.tagName)
      || ['block', 'list-item', 'flex', 'grid'].includes(getComputedStyle(element).display);
    if (block) output += '\n';
    for (const child of element.childNodes) {
      visit(child);
      if (cut) break;
    }
    if (block) output += '\n';
  }
  visit(root);
  const text = output.replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 24000);
  if (text.length < 60) return { error: 'empty' };
  const title = [...root.querySelectorAll('h1')].find(isVisible)?.innerText?.trim().slice(0, 180) || 'Jobbannons';
  return { text, title, site: location.hostname, truncated: cut, broad: root === document.body || articles.length > 1 };
}
