import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, ScrollViewProps, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';
import { Tap } from './ui';

const canHover = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/**
 * A sideways-scrolling row (use in place of `<ScrollView horizontal>`). Phones swipe as usual.
 * With a mouse it also scrolls with the wheel / trackpad and click-and-drag, and shows ‹ › arrows
 * at whichever ends have more to see.
 */
export function HScroll({ children, ...props }: Omit<ScrollViewProps, 'horizontal'>) {
  const ref = useRef<any>(null);
  const [ends, setEnds] = useState({ left: false, right: false });
  const mouse = Platform.OS === 'web' && canHover();

  useEffect(() => {
    if (!mouse) return;
    const node = (ref.current as any)?.getScrollableNode?.() as HTMLElement | undefined;
    if (!node) return;
    const update = () => {
      const max = node.scrollWidth - node.clientWidth;
      setEnds({ left: node.scrollLeft > 2, right: node.scrollLeft < max - 2 });
    };
    // Mouse wheel: up/down moves the row sideways when it has more to show.
    const onWheel = (e: WheelEvent) => {
      const max = node.scrollWidth - node.clientWidth;
      if (max <= 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const next = node.scrollLeft + e.deltaY;
      if ((e.deltaY < 0 && node.scrollLeft <= 0) || (e.deltaY > 0 && node.scrollLeft >= max)) return; // at the end: let the page scroll
      e.preventDefault();
      node.scrollLeft = Math.max(0, Math.min(max, next));
    };
    // Click-and-drag, without the drag counting as a tap on whatever it started on.
    let startX = 0;
    let startLeft = 0;
    let down = false;
    let dragged = false;
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      down = true;
      dragged = false;
      startX = e.clientX;
      startLeft = node.scrollLeft;
    };
    const onMove = (e: MouseEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!dragged && Math.abs(dx) > 5) {
        dragged = true;
        node.style.cursor = 'grabbing';
      }
      if (dragged) {
        node.scrollLeft = startLeft - dx;
        e.preventDefault();
      }
    };
    const onUp = () => {
      down = false;
      node.style.cursor = '';
    };
    const onClick = (e: MouseEvent) => {
      if (dragged) {
        e.stopPropagation();
        e.preventDefault();
        dragged = false;
      }
    };
    node.addEventListener('scroll', update, { passive: true });
    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    node.addEventListener('click', onClick, true);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined;
    ro?.observe(node);
    if (node.firstElementChild) ro?.observe(node.firstElementChild);
    update();
    return () => {
      node.removeEventListener('scroll', update);
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      node.removeEventListener('click', onClick, true);
      ro?.disconnect();
    };
  }, [mouse]);

  const nudge = (dir: 1 | -1) => {
    const node = (ref.current as any)?.getScrollableNode?.() as HTMLElement | undefined;
    node?.scrollBy({ left: dir * Math.max(160, node.clientWidth * 0.7), behavior: 'smooth' });
  };

  const scroller = (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} {...props}>
      {children}
    </ScrollView>
  );
  if (!mouse) return scroller;
  return (
    <View style={styles.wrap}>
      {scroller}
      {ends.left ? (
        <Tap onPress={() => nudge(-1)} style={[styles.arrow, { left: 2 }]} accessibilityLabel="Scroll left" haptic={false}>
          <Text style={styles.arrowText}>‹</Text>
        </Tap>
      ) : null}
      {ends.right ? (
        <Tap onPress={() => nudge(1)} style={[styles.arrow, { right: 2 }]} accessibilityLabel="Scroll right" haptic={false}>
          <Text style={styles.arrowText}>›</Text>
        </Tap>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Shrinks to the space it's given (also inside a row, like the yearly table) instead of growing to fit its contents.
  wrap: { position: 'relative', flexShrink: 1, minWidth: 0 },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    boxShadow: '0px 2px 10px rgba(20,20,60,0.22)',
  } as any,
  arrowText: { fontSize: 22, fontWeight: '700', color: colors.brand, marginTop: -3 },
});
