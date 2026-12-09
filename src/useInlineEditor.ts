import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { PlanKind } from './workbench';

export type EditorMode = PlanKind | 'evidence';

export function useInlineEditor(detailRef: RefObject<HTMLElement | null>) {
  const [editor, setEditor] = useState<EditorMode | null>(null);
  const scrollReserveRef = useRef<HTMLDivElement>(null);
  const pendingTransition = useRef<{ top: number; mode: EditorMode }>(null);

  useEffect(() => {
    function clearReserveWhenItFits() {
      const reserve = scrollReserveRef.current;
      if (reserve?.style.blockSize && reserve.getBoundingClientRect().top >= window.innerHeight) {
        reserve.style.blockSize = '';
      }
    }
    window.addEventListener('scroll', clearReserveWhenItFits, { passive: true });
    window.addEventListener('resize', clearReserveWhenItFits);
    return () => {
      window.removeEventListener('scroll', clearReserveWhenItFits);
      window.removeEventListener('resize', clearReserveWhenItFits);
    };
  }, []);

  useLayoutEffect(() => {
    const change = pendingTransition.current;
    if (!change) return;
    pendingTransition.current = null;

    const reserve = scrollReserveRef.current;
    if (reserve) {
      // Keep the current offset reachable if the replacement panel is shorter.
      const naturalBottom = reserve.getBoundingClientRect().top + window.scrollY;
      const missingSpace = Math.ceil(change.top + window.innerHeight - naturalBottom);
      reserve.style.blockSize = missingSpace > 0 ? missingSpace + 'px' : '';
    }

    const selector = editor ? '#editor-title' : '[data-editor-trigger="' + change.mode + '"]';
    const target = detailRef.current?.querySelector<HTMLElement>(selector) ?? detailRef.current;
    target?.focus({ preventScroll: true });
    if (Math.abs(window.scrollY - change.top) > 0.5) {
      window.scrollTo({ top: change.top, behavior: 'instant' });
    }

    // A shorter panel can put the new focus entirely above the preserved viewport.
    const bounds = target?.getBoundingClientRect();
    if (bounds && (bounds.bottom <= 0 || bounds.top >= window.innerHeight)) {
      target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [editor, detailRef]);

  function transitionEditor(next: EditorMode | null) {
    const mode = next ?? editor;
    if (!mode) return;
    pendingTransition.current = { top: window.scrollY, mode };
    setEditor(next);
  }

  function resetEditor() {
    setEditor(null);
  }

  return { editor, scrollReserveRef, transitionEditor, resetEditor };
}
