const overview = document.querySelector('#overview');
const chapters = [...document.querySelectorAll('.reader')];
const sidebar = document.querySelector('.sidebar');
const menu = document.querySelector('.menu');
const mobile = matchMedia('(max-width:800px)');
const dialog = document.querySelector('dialog');
const search = dialog.querySelector('input');
const results = dialog.querySelector('.results');

function setMenu(open) {
  const visible = Boolean(open && mobile.matches);
  document.body.classList.toggle('nav-open', visible);
  menu.setAttribute('aria-expanded', visible);
  document.querySelector('#sidebar').inert = mobile.matches && !visible;
}
mobile.addEventListener('change', () => setMenu(false));
menu.addEventListener('click', () => setMenu(!document.body.classList.contains('nav-open')));
document.querySelector('.backdrop').addEventListener('click', () => {
  setMenu(false);
  menu.focus();
});

let currentChapter;
function route() {
  const hash = location.hash.slice(1);
  if (hash === 'main') return;
  let id = hash;
  try { id = decodeURIComponent(hash); } catch { /* Ignore malformed fragments. */ }
  const target = document.getElementById(id);
  const chapter = target?.closest('.reader');
  const changed = chapter !== currentChapter;
  currentChapter = chapter;
  overview.hidden = Boolean(chapter);
  chapters.forEach(article => { article.hidden = article !== chapter; });
  document.querySelectorAll('.sidebar a').forEach(link => {
    if (link.hash === '#' + (chapter?.dataset.chapter || 'overview')) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
  setMenu(false);
  if (!chapter && changed) drawPlot();

  if (chapter && (changed || target?.tagName === 'H2')) {
    if (target?.tagName === 'H2') window.scrollTo({ top: 0, behavior: 'instant' });
    else target?.scrollIntoView({ behavior: 'instant' });
  } else if (target && id !== 'overview') {
    target.scrollIntoView({ behavior: changed ? 'instant' : 'auto' });
  } else {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}
sidebar.addEventListener('click', event => {
  if (!event.target.closest('a')) return;
  if (mobile.matches) menu.focus();
  setMenu(false);
});
window.addEventListener('hashchange', route);

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('main').focus();
  document.querySelector('main').scrollIntoView();
});

let index;
function searchableText(node) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('annotation, .snippet-top button').forEach(element => element.remove());
  return copy.textContent;
}
function makeSearchIndex() {
  return chapters.flatMap(chapter => {
    const heading = chapter.querySelector('h2');
    const answers = [...chapter.querySelectorAll('.answer')];
    const chapterIntro = [];
    for (const node of chapter.querySelector('.reader-inner').children) {
      if (!node.classList.contains('answer') && !node.classList.contains('question-index')) {
        chapterIntro.push(searchableText(node));
      }
    }
    const rows = [{ id: heading.id, title: chapter.dataset.title, content: chapterIntro.join(' ') }];
    answers.forEach(answer => rows.push({
      id: answer.querySelector('h3').id,
      title: answer.dataset.title,
      content: searchableText(answer)
    }));
    return rows.map(row => {
      const context = chapter.dataset.group + ' · ' + chapter.dataset.title;
      const content = row.content.replace(/\s+/g, ' ').trim();
      return { ...row, context, content, lowerContent: content.toLowerCase() };
    });
  });
}

function showResults() {
  results.replaceChildren();
  const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    const hint = document.createElement('p');
    hint.textContent = 'Search past papers, practice questions, and reference tables.';
    results.append(hint);
    return;
  }
  index ??= makeSearchIndex();
  const matches = index.map(row => {
    const title = row.title.toLowerCase();
    const context = row.context.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (title.includes(term)) score += 4;
      else if (context.includes(term)) score += 2;
      else if (row.lowerContent.includes(term)) score += 1;
      else return null;
    }
    return { row, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  const count = document.createElement('p');
  count.textContent = matches.length ? (matches.length > 15 ? 'Top 15 of ' : '') + matches.length + (matches.length === 1 ? ' result' : ' results') : 'No matching results.';
  results.append(count);
  matches.slice(0, 15).forEach(({ row }) => {
    const link = document.createElement('a');
    link.className = 'result';
    link.href = '#' + row.id;
    link.textContent = row.title;
    const context = document.createElement('small');
    context.textContent = row.context;
    link.append(context);
    const position = row.lowerContent.indexOf(terms[0]);
    if (position >= 0) {
      const excerpt = document.createElement('small');
      const start = Math.max(0, position - 36);
      const end = Math.min(row.content.length, position + terms[0].length + 75);
      excerpt.textContent = (start ? '…' : '') + row.content.slice(start, end) + (end < row.content.length ? '…' : '');
      link.append(excerpt);
    }
    results.append(link);
  });
}
function openSearch() {
  if (dialog.open) return;
  dialog.showModal();
  search.focus();
  search.select();
  showResults();
}
document.querySelector('.search-button').addEventListener('click', openSearch);
dialog.querySelector('.close-search').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  const link = event.target.closest('.result');
  if (event.target === dialog || link) dialog.close();
  if (link && link.hash === location.hash) route();
});
search.addEventListener('input', showResults);
search.addEventListener('keydown', event => {
  const first = results.querySelector('.result');
  if (event.key === 'ArrowDown' && first) {
    event.preventDefault();
    first.focus();
  }
  if (event.key === 'Enter') first?.click();
});
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.altKey && !event.ctrlKey && !event.metaKey &&
      !event.target.closest('input, textarea, [contenteditable]')) {
    event.preventDefault();
    openSearch();
  }
  if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
    setMenu(false);
    menu.focus();
  }
});

document.querySelector('main').addEventListener('click', async event => {
  const button = event.target.closest('.copy');
  if (!button) return;
  const code = button.closest('.snippet').querySelector('code');
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = 'Copied';
  } catch {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    button.textContent = document.execCommand('copy') ? 'Copied' : 'Code selected';
  }
  setTimeout(() => { button.textContent = 'Copy'; }, 1600);
});

function drawPlot() {
  const canvas = document.querySelector('.plot');
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const resolution = devicePixelRatio || 1;
  canvas.width = width * resolution;
  canvas.height = height * resolution;
  const ctx = canvas.getContext('2d');
  ctx.scale(resolution, resolution);
  const left = width * .08;
  const top = height * .18;
  const spanX = width * .85;
  const spanY = height * .66;
  const point = (x, y) => [left + spanX * x, top + spanY * (1 - y)];
  ctx.strokeStyle = '#84b39b34';
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(...point(i / 8, 0));
    ctx.lineTo(...point(i / 8, 1));
    ctx.stroke();
  }
  for (let i = 0; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(...point(0, i / 6));
    ctx.lineTo(...point(1, i / 6));
    ctx.stroke();
  }
  const fit = x => .16 + .67 * x + .15 * Math.sin(2.65 * Math.PI * x - .35);
  for (let i = 0; i < 37; i++) {
    const x = .025 + i * .026;
    const y = fit(x) + Math.sin(i * 15.79) * (.04 + .115 * Math.sin(i * .6) ** 2);
    ctx.beginPath();
    ctx.arc(...point(x, y), i % 3 === 0 ? 3.3 : 2.1, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? '#c5e6c1ba' : '#95c6ab82';
    ctx.fill();
  }
  ctx.beginPath();
  for (let i = 0; i <= 100; i++) ctx.lineTo(...point(i / 100, fit(i / 100)));
  ctx.strokeStyle = '#daf49d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fillStyle = '#b9dcc8';
  ctx.font = '11px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('Illustrative smooth fit', left + spanX, top + spanY + 24);
}
new ResizeObserver(drawPlot).observe(document.querySelector('.plot'));
route();
drawPlot();
