// 화면 글자를 고른 언어로 바꾼다(D-091). 한국어일 때는 이 파일도 낱말표도 받지 않는다.
// React가 그린 글자 노드를 떼지 않고 값만 바꾸므로 앱이 값을 고치면 그 글자만 다시 번역한다.
import { translate, type Dict, type Lang } from '@/lib/i18n';

const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'] as const;
const SKIP = '[data-no-translate], script, style, textarea';

export const loadDict = async (lang: Exclude<Lang, 'ko'>): Promise<Dict> =>
  (lang === 'en' ? await import('@/content/lang/en.json') : await import('@/content/lang/vi.json')).default;

/** 번역을 시작하고, 멈추면서 한국어로 되돌리는 함수를 돌려준다 */
export function translatePage(lang: Lang, dict: Dict): () => void {
  const texts = new Map<Text, { from: string; to: string }>();
  const attrs = new Map<Element, Map<string, { from: string; to: string }>>();

  const text = (n: Text) => {
    const now = n.data;
    if (texts.get(n)?.to === now) return;
    texts.delete(n);
    if (n.parentElement?.closest(SKIP)) return;
    const to = translate(now, dict);
    if (to === now) return;
    texts.set(n, { from: now, to });
    n.data = to;
  };
  const attr = (el: Element, name: string) => {
    const now = el.getAttribute(name);
    const mine = attrs.get(el);
    if (now === null || mine?.get(name)?.to === now) return;
    mine?.delete(name);
    if (el.closest('[data-no-translate]')) return;
    const to = translate(now, dict);
    if (to === now) return;
    if (mine) mine.set(name, { from: now, to });
    else attrs.set(el, new Map([[name, { from: now, to }]]));
    el.setAttribute(name, to);
  };
  const walk = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE) return text(root as Text);
    if (!(root instanceof Element)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) text(w.currentNode as Text);
    for (const a of ATTRS) {
      attr(root, a);
      root.querySelectorAll(`[${a}]`).forEach((el) => attr(el, a));
    }
  };
  // 화면에서 사라진 글자는 잊는다(오래 켜 두어도 쌓이지 않게)
  let sweepAt = 4000;
  const sweep = () => {
    if (texts.size < sweepAt) return;
    for (const n of texts.keys()) if (!n.isConnected) texts.delete(n);
    for (const el of attrs.keys()) if (!el.isConnected) attrs.delete(el);
    sweepAt = Math.max(4000, texts.size * 2);
  };

  const seen = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') text(r.target as Text);
      else if (r.type === 'attributes') attr(r.target as Element, r.attributeName!);
      else r.addedNodes.forEach(walk);
    }
    sweep();
  });
  document.documentElement.lang = lang;
  walk(document.body);
  seen.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });

  return () => {
    seen.disconnect();
    document.documentElement.lang = 'ko';
    for (const [n, v] of texts) if (n.data === v.to) n.data = v.from;
    for (const [el, m] of attrs) for (const [name, v] of m) if (el.getAttribute(name) === v.to) el.setAttribute(name, v.from);
  };
}
