import '@testing-library/jest-dom/vitest';

// jsdom does not implement scrollIntoView; the font picker uses it when opening.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = function scrollIntoView(): void {
    return undefined;
  };
}
