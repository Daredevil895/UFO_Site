// Renders inline LaTeX from <span class="math" data-tex="..."></span> with local KaTeX.
(function () {
  if (!window.katex) return;
  document.querySelectorAll('.math[data-tex]').forEach(function (el) {
    try {
      window.katex.render(el.dataset.tex, el, { displayMode: el.dataset.display !== 'inline', throwOnError: false });
    } catch (e) { /* keep the fallback text if KaTeX cannot parse a formula */ }
  });
})();
