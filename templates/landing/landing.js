import { buildBlock, getMetadata } from '../../scripts/aem.js';

const HERO_BLOCKS = ['hero', 'hero-banner', 'hero-video-carousel'];

function markHeroSection(main) {
  const [first] = main.children;
  if (!first || !HERO_BLOCKS.some((name) => first.querySelector(`.${name}`))) return;
  first.classList.add('landing-hero');
}

/**
 * Appends the call to action shared by all landing pages, authored once as a fragment
 * and referenced through the cta-fragment page metadata.
 * @param {Element} main The main element
 */
function appendSharedCta(main) {
  const path = getMetadata('cta-fragment');
  if (!/^\/[^/]/.test(path) || main.querySelector('.landing-cta')) return;

  const link = document.createElement('a');
  link.setAttribute('href', path);
  link.textContent = path;

  const section = document.createElement('div');
  section.className = 'landing-cta';
  section.append(buildBlock('fragment', link));
  main.append(section);
}

/**
 * Applies the landing page structure.
 * @param {Element} main The main element
 */
export default function decorate(main) {
  markHeroSection(main);
  appendSharedCta(main);
}
