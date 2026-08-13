import { moveInstrumentation } from '../../../scripts/scripts.js';
import {
  readSetting, readSettingCell, readSplitLink,
} from '../../../scripts/whydham/wh-common.js';

/** Fixed stepper bounds, per the approved content model (not authorable). */
const STEPPERS = [
  {
    id: 'rooms', fallbackLabel: 'Rooms', min: 1, max: 9, initial: 1,
  },
  {
    id: 'adults', fallbackLabel: 'Adults per Room', min: 1, max: null, initial: 1,
  },
  {
    id: 'children', fallbackLabel: 'Children per Room', min: 0, max: null, initial: 0,
  },
];

const FOCUSABLE_SELECTOR = 'button:not([disabled]), [href], input:not([disabled]), '
  + 'select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isVisible(element) {
  return element.getClientRects().length > 0;
}

/**
 * Splits a composite multi-field's rendered children into per-item chunks. Universal
 * Editor flattens containers whose items hold multiple unrelated elements into an
 * `<hr>`-separated list, so unrelated text pairs (label + code) land here.
 * @param {Element} container element holding the flattened multi-field markup
 * @returns {Element[][]} element groups, one per authored item
 */
function splitByHr(container) {
  const chunks = [];
  let buffer = [];

  [...container.childNodes].forEach((node) => {
    if (node.nodeName === 'HR') {
      if (buffer.length) chunks.push(buffer);
      buffer = [];
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) buffer.push(node);
  });

  if (buffer.length) chunks.push(buffer);
  return chunks;
}

/**
 * Reads the authored Special Rates options. Handles the expected `<hr>`-flattened
 * composite multi-field shape, and falls back to simpler hand-authored shapes
 * (a bullet list, or bare paragraph pairs) so drafts stay easy to write.
 * @param {Element} cell the `specialRatesOptions` field's value cell
 * @returns {{label: string, code: string}[]} authored rate options
 */
function readRateOptions(cell) {
  if (!cell) return [];

  if (cell.querySelector('hr')) {
    return splitByHr(cell)
      .map((chunk) => {
        const label = chunk[0]?.textContent.trim() || '';
        const code = chunk[1]?.textContent.trim() || label;
        return label ? { label, code } : null;
      })
      .filter(Boolean);
  }

  const listItems = [...cell.querySelectorAll(':scope > ul > li')];
  if (listItems.length) {
    return listItems
      .map((li) => {
        const [label, code] = li.textContent.split('|').map((part) => part.trim());
        return label ? { label, code: code || label } : null;
      })
      .filter(Boolean);
  }

  const paragraphs = [...cell.querySelectorAll(':scope > p')];
  const options = [];
  for (let i = 0; i < paragraphs.length; i += 2) {
    const label = paragraphs[i]?.textContent.trim();
    if (label) options.push({ label, code: paragraphs[i + 1]?.textContent.trim() || label });
  }
  return options;
}

/**
 * Reads the sidebar quick links from the authored richtext field. Authors edit
 * this as a bullet/link list; bare links are also supported as a fallback shape.
 * @param {Element} cell the `sidebarLinks` field's value cell
 * @returns {{label: string, href: string}[]} sidebar links
 */
function readSidebarLinks(cell) {
  if (!cell) return [];
  const anchors = [...cell.querySelectorAll('a[href]')];
  return anchors
    .map((a) => ({ label: a.textContent.trim(), href: a.getAttribute('href').trim() }))
    .filter((link) => link.label);
}

/** Today/tomorrow, computed at runtime — check-in/checkout are not authorable. */
function computeStayDates() {
  const checkIn = new Date();
  checkIn.setHours(0, 0, 0, 0);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkOut.getDate() + 1);
  return { checkIn, checkOut };
}

function formatDisplayDate(date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });
}

function formatIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Reads every authored field this block understands, holding onto each field's
 * value cell so its Universal Editor instrumentation can be moved onto whatever
 * new element ends up representing it on the page.
 * @param {Element} block book-or-redeem block element
 * @returns {object} authored configuration and instrumentation source cells
 */
function readFields(block) {
  const cell = (name) => readSettingCell(block, name);
  const moreRoomsLink = readSplitLink(cell('moreRoomsLinkText'), cell('moreRoomsLinkUrl'));

  return {
    heading: readSetting(block, 'heading', 'Book or Redeem'),
    destinationDefault: readSetting(block, 'destinationDefault', ''),
    checkInLabel: readSetting(block, 'checkInLabel', 'Check In'),
    checkOutLabel: readSetting(block, 'checkOutLabel', 'Checkout'),
    rewardsLabel: readSetting(block, 'rewardsLabel', 'Use Wyndham Rewards Points'),
    searchLabel: readSetting(block, 'searchLabel', 'Search'),
    searchUrl: readSetting(block, 'searchUrl', ''),
    specialRatesLabel: readSetting(block, 'specialRatesLabel', 'Special Rates'),
    roomGuestLabel: readSetting(block, 'roomGuestLabel', '1 Room, 1 Guest'),
    roomsLabel: readSetting(block, 'roomsLabel', 'Rooms'),
    adultsLabel: readSetting(block, 'adultsLabel', 'Adults per Room'),
    childrenLabel: readSetting(block, 'childrenLabel', 'Children per Room'),
    sidebarLinks: readSidebarLinks(cell('sidebarLinks')),
    rateOptions: readRateOptions(cell('specialRatesOptions')),
    moreRoomsLink,
    cells: {
      heading: cell('heading'),
      sidebarLinks: cell('sidebarLinks'),
      destinationDefault: cell('destinationDefault'),
      checkInLabel: cell('checkInLabel'),
      checkOutLabel: cell('checkOutLabel'),
      rewardsLabel: cell('rewardsLabel'),
      searchLabel: cell('searchLabel'),
      specialRatesLabel: cell('specialRatesLabel'),
      specialRatesOptions: cell('specialRatesOptions'),
      roomGuestLabel: cell('roomGuestLabel'),
      roomsLabel: cell('roomsLabel'),
      adultsLabel: cell('adultsLabel'),
      childrenLabel: cell('childrenLabel'),
      moreRoomsLinkText: cell('moreRoomsLinkText'),
    },
  };
}

function buildSidebar(fields) {
  if (!fields.sidebarLinks.length) return null;

  const aside = document.createElement('aside');
  aside.className = 'wh-book-or-redeem-sidebar';

  const nav = document.createElement('nav');
  nav.className = 'wh-book-or-redeem-sidebar-nav';
  nav.setAttribute('aria-label', 'Quick links');

  const list = document.createElement('ul');
  fields.sidebarLinks.forEach((link) => {
    const item = document.createElement('li');
    const anchor = document.createElement('a');
    anchor.href = link.href;
    anchor.textContent = link.label;
    item.append(anchor);
    list.append(item);
  });

  nav.append(list);
  aside.append(nav);
  if (fields.cells.sidebarLinks) moveInstrumentation(fields.cells.sidebarLinks, list);
  return aside;
}

function buildDestinationField(fields) {
  const field = document.createElement('div');
  field.className = 'wh-book-or-redeem-field wh-book-or-redeem-destination';

  const label = document.createElement('label');
  label.className = 'wh-book-or-redeem-visually-hidden';
  label.setAttribute('for', 'wh-bor-destination');
  label.textContent = 'Destination';

  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'wh-bor-destination';
  input.name = 'destination';
  input.className = 'wh-book-or-redeem-destination-input';
  input.value = fields.destinationDefault;
  input.autocomplete = 'off';

  field.append(label, input);
  if (fields.cells.destinationDefault) moveInstrumentation(fields.cells.destinationDefault, input);
  return { element: field, input };
}

function buildDateField(labelText, date, labelCell) {
  const field = document.createElement('div');
  field.className = 'wh-book-or-redeem-date';

  const label = document.createElement('span');
  label.className = 'wh-book-or-redeem-date-label';
  label.textContent = labelText;

  const value = document.createElement('span');
  value.className = 'wh-book-or-redeem-date-value';
  value.textContent = formatDisplayDate(date);

  field.append(label, value);
  if (labelCell) moveInstrumentation(labelCell, label);
  return field;
}

/**
 * Builds a -/+ stepper control. Bounds are fixed per the approved content
 * model; only the visible label is authorable.
 * @param {object} config stepper bounds and authored label
 * @param {Element} labelCell field cell to move instrumentation from
 * @returns {{element: Element, getValue: function(): number}} stepper control
 */
function buildStepper({
  id, label, min, max, initial,
}, labelCell) {
  const wrap = document.createElement('div');
  wrap.className = 'wh-book-or-redeem-stepper';
  wrap.dataset.stepper = id;

  const labelEl = document.createElement('span');
  labelEl.className = 'wh-book-or-redeem-stepper-label';
  labelEl.textContent = label;

  const controls = document.createElement('div');
  controls.className = 'wh-book-or-redeem-stepper-control';

  const decrement = document.createElement('button');
  decrement.type = 'button';
  decrement.className = 'wh-book-or-redeem-stepper-btn wh-book-or-redeem-stepper-decrement';
  decrement.setAttribute('aria-label', `Decrease ${label}`);
  decrement.textContent = '−';

  // A hidden label prefix makes each live-region announcement self-describing
  // (e.g. "Rooms: 2"), since assistive tech reads only the changed content on update.
  const value = document.createElement('span');
  value.className = 'wh-book-or-redeem-stepper-value';
  value.setAttribute('role', 'status');
  value.setAttribute('aria-live', 'polite');
  const valueContext = document.createElement('span');
  valueContext.className = 'wh-book-or-redeem-visually-hidden';
  valueContext.textContent = `${label}: `;
  const valueNumber = document.createElement('span');
  value.append(valueContext, valueNumber);

  const increment = document.createElement('button');
  increment.type = 'button';
  increment.className = 'wh-book-or-redeem-stepper-btn wh-book-or-redeem-stepper-increment';
  increment.setAttribute('aria-label', `Increase ${label}`);
  increment.textContent = '+';

  let current = initial;
  const listeners = [];
  const notify = () => listeners.forEach((listener) => listener(current));

  const sync = () => {
    valueNumber.textContent = String(current);
    decrement.disabled = current <= min;
    increment.disabled = max != null && current >= max;
  };

  decrement.addEventListener('click', () => {
    if (current <= min) return;
    current -= 1;
    sync();
    notify();
  });

  increment.addEventListener('click', () => {
    if (max != null && current >= max) return;
    current += 1;
    sync();
    notify();
  });

  sync();
  controls.append(decrement, value, increment);
  wrap.append(labelEl, controls);
  if (labelCell) moveInstrumentation(labelCell, labelEl);

  return {
    element: wrap,
    getValue: () => current,
    onChange: (listener) => listeners.push(listener),
  };
}

function buildMoreRoomsLink(fields) {
  if (!fields.moreRoomsLink.href || !fields.moreRoomsLink.label) return null;
  const wrapper = document.createElement('p');
  wrapper.className = 'wh-book-or-redeem-more-rooms';
  const anchor = document.createElement('a');
  anchor.href = fields.moreRoomsLink.href;
  anchor.textContent = fields.moreRoomsLink.label;
  wrapper.append(anchor);
  if (fields.cells.moreRoomsLinkText) moveInstrumentation(fields.cells.moreRoomsLinkText, anchor);
  return wrapper;
}

/**
 * Builds the "1 Room, 1 Guest" trigger and its Room & Guest stepper popover.
 * @param {object} fields authored field values
 * @returns {{trigger: Element, popover: Element, getSelection: function(): object}} widget
 */
function buildRoomGuestWidget(fields) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = 'wh-bor-roomguest-trigger';
  trigger.className = 'wh-book-or-redeem-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'wh-bor-roomguest-popover');
  const triggerLabel = document.createElement('span');
  triggerLabel.className = 'wh-book-or-redeem-trigger-label';
  triggerLabel.textContent = fields.roomGuestLabel;
  trigger.append(triggerLabel);
  if (fields.cells.roomGuestLabel) moveInstrumentation(fields.cells.roomGuestLabel, triggerLabel);

  const popover = document.createElement('div');
  popover.id = 'wh-bor-roomguest-popover';
  popover.className = 'wh-book-or-redeem-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-labelledby', 'wh-bor-roomguest-heading');
  popover.hidden = true;

  const heading = document.createElement('h3');
  heading.id = 'wh-bor-roomguest-heading';
  heading.className = 'wh-book-or-redeem-visually-hidden';
  heading.textContent = fields.roomGuestLabel || '1 Room, 1 Guest';
  popover.append(heading);

  const steppers = {};
  const labelCells = {
    rooms: fields.cells.roomsLabel,
    adults: fields.cells.adultsLabel,
    children: fields.cells.childrenLabel,
  };
  const authoredLabels = {
    rooms: fields.roomsLabel,
    adults: fields.adultsLabel,
    children: fields.childrenLabel,
  };

  STEPPERS.forEach(({
    id, fallbackLabel, min, max, initial,
  }) => {
    const stepper = buildStepper({
      id, label: authoredLabels[id] || fallbackLabel, min, max, initial,
    }, labelCells[id]);
    steppers[id] = stepper;
    popover.append(stepper.element);

    if (id === 'rooms') {
      const moreRooms = buildMoreRoomsLink(fields);
      if (moreRooms) popover.append(moreRooms);
    }
  });

  const updateTriggerLabel = () => {
    const rooms = steppers.rooms.getValue();
    const guests = rooms * (steppers.adults.getValue() + steppers.children.getValue());
    triggerLabel.textContent = `${rooms} Room${rooms === 1 ? '' : 's'}, `
      + `${guests} Guest${guests === 1 ? '' : 's'}`;
  };

  Object.values(steppers).forEach((stepper) => stepper.onChange(updateTriggerLabel));

  return {
    trigger,
    popover,
    getSelection: () => ({
      rooms: steppers.rooms.getValue(),
      adults: steppers.adults.getValue(),
      children: steppers.children.getValue(),
    }),
  };
}

/**
 * Builds the "Special Rates" trigger and its radio-option popover. The "None"
 * option and the Cancel/Done actions are fixed UI chrome, not authorable.
 * @param {object} fields authored field values
 * @returns {{trigger: Element, popover: Element, getSelection: function(): string}} widget
 */
function buildSpecialRatesWidget(fields) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = 'wh-bor-rates-trigger';
  trigger.className = 'wh-book-or-redeem-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'wh-bor-rates-popover');
  const triggerLabel = document.createElement('span');
  triggerLabel.className = 'wh-book-or-redeem-trigger-label';
  triggerLabel.textContent = fields.specialRatesLabel;
  trigger.append(triggerLabel);
  if (fields.cells.specialRatesLabel) {
    moveInstrumentation(fields.cells.specialRatesLabel, triggerLabel);
  }

  const popover = document.createElement('div');
  popover.id = 'wh-bor-rates-popover';
  popover.className = 'wh-book-or-redeem-popover wh-book-or-redeem-rates-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-labelledby', 'wh-bor-rates-heading');
  popover.hidden = true;

  const heading = document.createElement('h3');
  heading.id = 'wh-bor-rates-heading';
  heading.className = 'wh-book-or-redeem-popover-heading';
  heading.textContent = fields.specialRatesLabel || 'Special Rates';

  const fieldset = document.createElement('fieldset');
  fieldset.className = 'wh-book-or-redeem-rates-list';
  const legend = document.createElement('legend');
  legend.className = 'wh-book-or-redeem-visually-hidden';
  legend.textContent = fields.specialRatesLabel || 'Special Rates';
  fieldset.append(legend);

  const buildOption = (id, label, value, checked) => {
    const option = document.createElement('label');
    option.className = 'wh-book-or-redeem-rate-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'wh-bor-rate';
    input.id = id;
    input.value = value;
    input.checked = checked;
    const text = document.createElement('span');
    text.textContent = label;
    option.append(input, text);
    fieldset.append(option);
    return input;
  };

  buildOption('wh-bor-rate-none', 'None', '', true);
  fields.rateOptions.forEach((option, index) => {
    buildOption(`wh-bor-rate-${index}`, option.label, option.code, false);
  });

  if (fields.cells.specialRatesOptions) {
    moveInstrumentation(fields.cells.specialRatesOptions, fieldset);
  }

  const actions = document.createElement('div');
  actions.className = 'wh-book-or-redeem-popover-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'wh-book-or-redeem-popover-cancel';
  cancel.textContent = 'Cancel';
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'wh-book-or-redeem-popover-done';
  done.textContent = 'Done';
  actions.append(cancel, done);

  popover.append(heading, fieldset, actions);

  let confirmedValue = '';
  let confirmedLabel = '';

  const syncRadiosToConfirmed = () => {
    fieldset.querySelectorAll('input[type="radio"]').forEach((input) => {
      // eslint-disable-next-line no-param-reassign
      input.checked = input.value === confirmedValue;
    });
  };

  cancel.addEventListener('click', () => {
    syncRadiosToConfirmed();
    popover.dispatchEvent(new CustomEvent('wh-bor-close', { detail: { restoreFocus: true } }));
  });

  done.addEventListener('click', () => {
    const checked = fieldset.querySelector('input[type="radio"]:checked');
    confirmedValue = checked?.value || '';
    confirmedLabel = checked?.nextElementSibling?.textContent || '';
    triggerLabel.textContent = confirmedValue ? confirmedLabel : (fields.specialRatesLabel || 'Special Rates');
    popover.dispatchEvent(new CustomEvent('wh-bor-close', { detail: { restoreFocus: true } }));
  });

  return {
    trigger,
    popover,
    getFocusTarget: () => fieldset.querySelector('input[type="radio"]:checked'),
    onCancel: () => syncRadiosToConfirmed(),
    getSelection: () => confirmedValue,
  };
}

/** Traps Tab navigation within an open popover. */
function trapFocus(event, container) {
  const focusables = [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter(isVisible);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Wires up trigger/popover pairs so only one is open at a time, and each is
 * dismissible via Escape or an outside click, matching standard popover behavior.
 * @param {object[]} widgets trigger/popover widgets, each with a `trigger` and
 * `popover` element, and optional `getFocusTarget`/`onCancel` callbacks
 */
function wirePopovers(widgets) {
  let active = null;

  const controllers = widgets.map((widget) => {
    const controller = {
      widget,
      open() {
        if (active && active !== controller) active.close({ restoreFocus: false });
        widget.popover.hidden = false;
        widget.trigger.setAttribute('aria-expanded', 'true');
        active = controller;
        const focusTarget = widget.getFocusTarget?.()
          || widget.popover.querySelector(FOCUSABLE_SELECTOR);
        focusTarget?.focus();
      },
      close({ restoreFocus = true } = {}) {
        if (active !== controller) return;
        widget.popover.hidden = true;
        widget.trigger.setAttribute('aria-expanded', 'false');
        active = null;
        if (restoreFocus) widget.trigger.focus();
      },
    };
    return controller;
  });

  controllers.forEach((controller) => {
    const { widget } = controller;

    widget.trigger.addEventListener('click', () => {
      if (active === controller) controller.close();
      else controller.open();
    });

    widget.popover.addEventListener('keydown', (event) => {
      if (event.key === 'Tab') trapFocus(event, widget.popover);
    });

    widget.popover.addEventListener('wh-bor-close', (event) => {
      widget.onCancel?.();
      controller.close({ restoreFocus: event.detail?.restoreFocus !== false });
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) active.close();
  });

  document.addEventListener('click', (event) => {
    if (!active) return;
    const { trigger, popover } = active.widget;
    if (popover.contains(event.target) || trigger.contains(event.target)) return;
    active.close({ restoreFocus: false });
  });
}

function buildRewardsField(fields) {
  const wrapper = document.createElement('div');
  wrapper.className = 'wh-book-or-redeem-rewards';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = 'wh-bor-rewards';
  input.name = 'useWRPoints';

  const label = document.createElement('label');
  label.setAttribute('for', 'wh-bor-rewards');
  label.textContent = fields.rewardsLabel;

  wrapper.append(input, label);
  if (fields.cells.rewardsLabel) moveInstrumentation(fields.cells.rewardsLabel, label);
  return { element: wrapper, input };
}

function buildSearchUrl(base, params) {
  let target;
  try {
    target = new URL(base, window.location.href);
  } catch (error) {
    return null;
  }
  Object.entries(params).forEach(([key, value]) => target.searchParams.set(key, value));
  return target.href;
}

/**
 * loads and decorates the Wyndham Book or Redeem widget
 * @param {Element} block book-or-redeem block element
 */
export default function decorate(block) {
  if (block.querySelector('.wh-book-or-redeem-panel')) return;

  const fields = readFields(block);
  const { checkIn, checkOut } = computeStayDates();

  const root = document.createElement('div');
  root.className = 'wh-book-or-redeem-inner';

  const sidebar = buildSidebar(fields);
  if (sidebar) root.append(sidebar);

  const panel = document.createElement('div');
  panel.className = 'wh-book-or-redeem-panel';

  const heading = document.createElement('h2');
  heading.className = 'wh-book-or-redeem-heading';
  heading.textContent = fields.heading;
  if (fields.cells.heading) moveInstrumentation(fields.cells.heading, heading);
  panel.append(heading);

  const form = document.createElement('form');
  form.className = 'wh-book-or-redeem-form';
  form.setAttribute('aria-label', fields.heading || 'Book or Redeem');

  const destination = buildDestinationField(fields);
  form.append(destination.element);

  const dates = document.createElement('div');
  dates.className = 'wh-book-or-redeem-dates';
  dates.append(
    buildDateField(fields.checkInLabel, checkIn, fields.cells.checkInLabel),
    buildDateField(fields.checkOutLabel, checkOut, fields.cells.checkOutLabel),
  );
  form.append(dates);

  const triggers = document.createElement('div');
  triggers.className = 'wh-book-or-redeem-triggers';

  const roomGuest = buildRoomGuestWidget(fields);
  const specialRates = buildSpecialRatesWidget(fields);
  triggers.append(
    roomGuest.trigger,
    roomGuest.popover,
    specialRates.trigger,
    specialRates.popover,
  );
  form.append(triggers);
  wirePopovers([roomGuest, specialRates]);

  const rewards = buildRewardsField(fields);
  form.append(rewards.element);

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'wh-book-or-redeem-submit';
  submit.textContent = fields.searchLabel;
  if (fields.cells.searchLabel) moveInstrumentation(fields.cells.searchLabel, submit);
  form.append(submit);

  const status = document.createElement('p');
  status.className = 'wh-book-or-redeem-status';
  status.setAttribute('role', 'status');
  form.append(status);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    status.textContent = '';

    if (!fields.searchUrl) {
      status.textContent = 'This widget is not configured with a search URL yet.';
      return;
    }

    const { rooms, adults, children } = roomGuest.getSelection();
    const url = buildSearchUrl(fields.searchUrl, {
      destination: destination.input.value,
      checkInDate: formatIsoDate(checkIn),
      checkOutDate: formatIsoDate(checkOut),
      rooms,
      adults,
      children,
      rateCode: specialRates.getSelection(),
      useWRPoints: String(rewards.input.checked),
    });

    if (!url) {
      status.textContent = 'The search URL for this widget is invalid.';
      return;
    }

    window.open(url, '_blank', 'noopener');
  });

  panel.append(form);
  root.append(panel);

  moveInstrumentation(block, root);
  block.replaceChildren(root);
}
