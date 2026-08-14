import { buildBlock } from '../../scripts/aem.js';

/**
 * Puts the search block on every search page, below any content the author added to the
 * first section. Authored blocks take precedence.
 * @param {Element} main The main element
 */
export default function decorate(main) {
  if (main.querySelector('.search, [data-block-name="search"]')) return;

  const [first] = main.children;
  const section = first || main.appendChild(document.createElement('div'));
  section.append(buildBlock('search', ''));
}
