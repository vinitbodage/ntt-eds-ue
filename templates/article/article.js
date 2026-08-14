import { getMetadata } from '../../scripts/aem.js';

function isPicture(element) {
  if (!element) return false;
  if (element.tagName === 'PICTURE') return true;
  return element.tagName === 'P'
    && element.childElementCount === 1
    && element.firstElementChild.tagName === 'PICTURE';
}

function isParagraph(element) {
  return !!element && element.tagName === 'P' && !isPicture(element);
}

/**
 * Detects headings that belong to a block, both in delivered and decorated markup.
 * @param {Element} heading The heading element
 * @param {Element} main The main element
 * @returns {boolean} true when the heading is part of a block
 */
function isBlockContent(heading, main) {
  const section = [...main.children].find((child) => child.contains(heading));
  const container = section && [...section.children].find((child) => child.contains(heading));
  if (!container || container === heading) return false;
  return !!container.className && !container.classList.contains('default-content-wrapper');
}

function readDate(name) {
  const value = getMetadata(name);
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    dateTime: date.toISOString().slice(0, 10),
    label: date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
  };
}

function buildByline() {
  const author = getMetadata('author');
  const published = readDate('publication-date');
  const readTime = getMetadata('read-time');
  if (!author && !published && !readTime) return null;

  const byline = document.createElement('p');
  byline.className = 'article-byline';

  if (author) {
    const element = document.createElement('span');
    element.className = 'article-byline-author';
    element.textContent = author;
    byline.append(element);
  }

  if (published) {
    const element = document.createElement('time');
    element.className = 'article-byline-date';
    element.dateTime = published.dateTime;
    element.textContent = published.label;
    byline.append(element);
  }

  if (readTime) {
    const element = document.createElement('span');
    element.className = 'article-byline-read-time';
    element.textContent = readTime;
    byline.append(element);
  }

  return byline;
}

/**
 * Groups the leading content of an article into a page header and adds the byline
 * from page metadata.
 * @param {Element} main The main element
 */
export default function decorate(main) {
  if (main.querySelector('.article-header')) return;

  const heading = main.querySelector('h1');
  if (!heading || isBlockContent(heading, main)) return;

  const before = heading.previousElementSibling;
  const after = heading.nextElementSibling;
  const kicker = isParagraph(before) ? before : null;
  const standfirst = isParagraph(after) ? after : null;
  const afterText = (standfirst || heading).nextElementSibling;
  const lead = isPicture(afterText) ? afterText : null;

  // a classed div in a section would be decorated as a block, hence the semantic elements
  const header = document.createElement('header');
  header.className = 'article-header';
  (kicker || heading).insertAdjacentElement('beforebegin', header);

  if (kicker) {
    kicker.classList.add('article-kicker');
    header.append(kicker);
  }
  header.append(heading);
  if (standfirst) {
    standfirst.classList.add('article-standfirst');
    header.append(standfirst);
  }

  const byline = buildByline();
  if (byline) header.append(byline);

  if (lead) {
    const figure = document.createElement('figure');
    figure.className = 'article-lead-image';
    figure.append(lead);
    header.append(figure);
  }
}
