import { getMetadata, loadCSS, toClassName } from './aem.js';

const TEMPLATES = ['article', 'landing', 'product', 'search'];

let active;

/**
 * Reads the page template from metadata, ignoring values without an implementation.
 * @returns {string} template name, empty when the page has no known template
 */
export function getTemplateName() {
  const name = toClassName(getMetadata('template'));
  return TEMPLATES.includes(name) ? name : '';
}

/**
 * Loads the CSS and decoration module of the page template.
 * Has to resolve before the first decorateMain() call so that decorateTemplate()
 * can inject the template structure synchronously.
 */
export async function loadTemplate() {
  const name = getTemplateName();
  if (!name || active) return;
  const path = `${window.hlx.codeBasePath}/templates/${name}/${name}`;
  try {
    const [module] = await Promise.all([import(`${path}.js`), loadCSS(`${path}.css`)]);
    active = { name, decorate: module.default };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`failed to load template ${name}`, error);
  }
}

/**
 * Applies the page template structure to a main element.
 * Runs before sections and blocks are decorated, and again for every main element
 * the Universal Editor re-renders.
 * @param {Element} main The main element
 */
export function decorateTemplate(main) {
  // fragments, headers and footers are decorated with a detached main element and
  // must not receive the page template structure
  if (!main?.isConnected || !active?.decorate) return;
  try {
    active.decorate(main);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`template ${active.name} failed to decorate`, error);
  }
}
