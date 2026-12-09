export function revealInViewport(target: Element | null | undefined) {
  if (!target) return;
  const { top, bottom } = target.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight) {
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
}
