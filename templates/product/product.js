import { buildBlock } from '../../scripts/aem.js';

/**
 * Puts the product details block on every product page, so that a product page only
 * needs the template and a sku query parameter. Authored blocks take precedence.
 * @param {Element} main The main element
 */
export default function decorate(main) {
  if (main.querySelector('.product-details, [data-block-name="product-details"]')) return;

  const section = document.createElement('div');
  section.append(buildBlock('product-details', ''));
  main.prepend(section);
}
