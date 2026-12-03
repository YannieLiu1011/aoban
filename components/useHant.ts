'use client';

import { useEffect } from 'react';
import { toHant } from '@/lib/hant';

/**
 * 繁体模式：把页面上所有文字（包括接口返回的内容）实时转成繁体。
 * 只改显示，不改数据；切回简体时恢复原文。输入框里用户自己打的字不转。
 */
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);

export function useHant(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const texts = new Map<Text, { orig: string; conv: string }>();
    const attrs = new Map<Element, Record<string, { orig: string; conv: string }>>();

    const skip = (n: Node | null): boolean => {
      for (let p = n instanceof Element ? n : n?.parentElement ?? null; p; p = p.parentElement) {
        if (SKIP.has(p.tagName) || p.hasAttribute('data-no-convert')) return true;
      }
      return false;
    };
    const doText = (t: Text) => {
      const v = t.nodeValue ?? '';
      const rec = texts.get(t);
      if (rec && v === rec.conv) return;
      const conv = toHant(v);
      if (conv === v) {
        texts.delete(t);
        return;
      }
      texts.set(t, { orig: v, conv });
      t.nodeValue = conv;
    };
    const doAttrs = (el: Element) => {
      for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (!v) continue;
        const rec = attrs.get(el)?.[a];
        if (rec && v === rec.conv) continue;
        const conv = toHant(v);
        if (conv === v) continue;
        attrs.set(el, { ...(attrs.get(el) ?? {}), [a]: { orig: v, conv } });
        el.setAttribute(a, conv);
      }
    };
    const walk = (root: Node) => {
      if (skip(root)) return;
      if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
      if (root instanceof Element && root.tagName === 'TEXTAREA') return doAttrs(root);
      if (root instanceof Element) doAttrs(root);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
        acceptNode: (n) => {
          if (!(n instanceof Element)) return NodeFilter.FILTER_ACCEPT;
          if (n.hasAttribute('data-no-convert')) return NodeFilter.FILTER_REJECT;
          if (SKIP.has(n.tagName)) {
            doAttrs(n); // 输入框的提示文字照样转
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
        else doAttrs(n as Element);
      }
    };

    walk(document.body);
    const title = document.title;
    document.title = toHant(title);
    document.documentElement.lang = 'zh-Hant';

    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') {
          if (!skip(m.target)) doText(m.target as Text);
        } else if (m.type === 'attributes') {
          if (!skip((m.target as Element).parentElement)) doAttrs(m.target as Element);
        } else m.addedNodes.forEach(walk);
      }
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

    return () => {
      mo.disconnect();
      texts.forEach((r, t) => {
        if (t.nodeValue === r.conv) t.nodeValue = r.orig;
      });
      attrs.forEach((rec, el) => {
        for (const [a, r] of Object.entries(rec)) if (el.getAttribute(a) === r.conv) el.setAttribute(a, r.orig);
      });
      document.title = title;
      document.documentElement.lang = 'zh-CN';
    };
  }, [on]);
}
