/**
 * A still copy of a page, for keeping the old page on screen while a new one
 * animates in. The outer layer is the size of the screen and anchors anything
 * `fixed` in the copy; the inner one holds the copy at its scroll position.
 */
export function snapshotPage(page: HTMLElement, floating: HTMLElement[] = []) {
  const layer = document.createElement("div");
  layer.className = "page-snapshot";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;

  const copy = page.cloneNode(true) as HTMLElement;
  // Cloned canvases come out blank (the market heatmap is one).
  const canvases = copy.querySelectorAll("canvas");
  page.querySelectorAll("canvas").forEach((canvas, index) => {
    if (canvas.width && canvas.height) canvases[index]?.getContext("2d")?.drawImage(canvas, 0, 0);
  });

  const scroller = document.createElement("div");
  scroller.className = "page-snapshot__scroller";
  scroller.append(copy);
  layer.append(scroller, ...floating.map((element) => element.cloneNode(true)));

  // Measured, not read from scrollY: the page is pinned at -scrollY while search is open.
  const scrolledBy = -page.getBoundingClientRect().top;
  return {
    layer,
    /** Scroll positions only stick once the copy is in the document. */
    mount(parent: HTMLElement) {
      parent.replaceChildren(layer);
      scroller.scrollTop = scrolledBy;
    },
  };
}

export type PageSnapshot = ReturnType<typeof snapshotPage>;
