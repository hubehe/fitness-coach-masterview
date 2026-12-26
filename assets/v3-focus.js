// Rozpoznaje ten sam element po ponownym narysowaniu widoku.
const tracked = 'a[href],button[data-action],summary,input,select,[role=slider],h2,h3';

function elementKey(el, region) {
  if (el.id) return '#' + el.id;
  if (el.matches('a[href]')) return JSON.stringify(['a', el.getAttribute('href'), region(el)]);
  if (el.matches('summary')) return JSON.stringify(['summary', el.parentElement.dataset.viewKey ?? [region(el), el.textContent]]);
  const { action, target, value, name } = el.dataset;
  return JSON.stringify(action ? ['button', action, target, value, name] : ['text', el.textContent]);
}

export function trackedElements(view, region) {
  const seen = new Map();
  return [...view.querySelectorAll(tracked)].map(el => {
    const key = elementKey(el, region);
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    return { el, key: `${key}#${count}` };
  });
}

// Punktem odniesienia jest element używany przez zawodnika, a dopiero potem pierwszy widoczny.
export function anchorOrder(items, height, preferred = []) {
  const visible = items.filter(({ top, bottom }) => bottom > top && bottom > 0 && top < height);
  return [...preferred.map(el => visible.find(item => item.el === el)).filter(Boolean), ...visible];
}

// O ile przewinąć stronę, aby odnaleziony element pozostał na swojej wysokości.
export function heldOffset(anchors, tops) {
  const found = anchors.find(({ key }) => tops.has(key));
  return found ? tops.get(found.key) - found.top : 0;
}
