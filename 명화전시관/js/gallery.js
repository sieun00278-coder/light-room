const $ = (s, root = document) => root.querySelector(s);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt) n.textContent = txt;
  return n;
};

const walk = $('.walk'), track = $('.track'), bar = $('.progress i');
const dialog = $('.detail');
const narrow = matchMedia('(max-width: 760px), (max-height: 520px)');
let mine = [], shown = [], current = 0, signature = null;

/* ---------- 전시 벽 ---------- */
function roomSign(no, title, text) {
  const s = el('div', 'sign');
  s.append(el('p', 'latin', `Room ${no}`), el('h2', '', title), el('p', '', text));
  return s;
}

function exhibit(work) {
  const index = shown.push(work) - 1;
  const fig = el('figure', 'exhibit');
  const btn = el('button', 'frame');
  btn.type = 'button';
  btn.setAttribute('aria-label', `${work.title} 자세히 보기`);
  if (work.image) {
    const img = el('img');
    img.alt = work.title;
    if (work.w) { img.width = work.w; img.height = work.h; }
    img.addEventListener('load', layout);
    img.addEventListener('error', () => img.replaceWith(el('span', 'paper', '이미지를 불러올 수 없습니다')));
    img.src = work.image;
    btn.append(img);
  } else {
    btn.append(el('span', 'paper', work.memo || work.link || work.title));
  }
  btn.addEventListener('click', () => show(index));
  const cap = el('figcaption', 'placard');
  cap.append(el('strong', '', work.title), el('span', '', [work.artist, work.year].filter(Boolean).join(', ')));
  fig.append(btn, cap);
  return fig;
}

function render() {
  shown = [];
  track.replaceChildren();
  ROOMS.forEach((room, i) => {
    track.append(roomSign(room.no, room.title, room.text));
    ARTWORKS.filter(a => a.room === i).forEach(a => track.append(exhibit(a)));
  });

  const sign = roomSign('IV', '나의 전시실', '당신이 모은 자료가 걸리는 방.');
  sign.id = 'mine-sign';
  track.append(sign);
  mine.forEach(item => track.append(exhibit({ ...item, mine: true, desc: item.memo })));
  if (!mine.length) {
    const empty = el('button', 'frame vacant', '+ 첫 작품 걸기');
    empty.type = 'button';
    empty.addEventListener('click', openCollect);
    track.append(empty);
  }
  layout();
}

/* ---------- 세로 스크롤 → 옆으로 걷기 ---------- */
let distance = 0;
function layout() {
  if (narrow.matches) {
    walk.style.height = '';
    track.style.transform = '';
    return;
  }
  distance = Math.max(0, track.scrollWidth - innerWidth);
  walk.style.height = `${distance + innerHeight}px`;
  move();
}
function move() {
  if (narrow.matches) return;
  const x = Math.min(distance, Math.max(0, -walk.getBoundingClientRect().top));
  track.style.transform = `translateX(${-x}px)`;
  bar.style.width = `${distance ? x / distance * 100 : 0}%`;
}
addEventListener('scroll', move, { passive: true });
addEventListener('resize', layout);

// "나의 전시실" 링크: 가로로 걷는 화면에서는 해당 위치까지 스크롤
function goMine() {
  const sign = $('#mine-sign');
  if (!sign) return;
  if (narrow.matches) sign.scrollIntoView({ behavior: 'smooth' });
  else scrollTo({ top: walk.offsetTop + Math.min(distance, sign.offsetLeft - 80), behavior: 'smooth' });
}
$('a[href="#mine"]').addEventListener('click', e => { e.preventDefault(); goMine(); });

// 키보드로 액자에 포커스가 가면 그 액자가 보이도록 이동
track.addEventListener('focusin', e => {
  if (narrow.matches || !e.target.matches(':focus-visible')) return;
  const box = e.target.closest('.exhibit, .vacant');
  $('.stage').scrollLeft = 0;
  scrollTo({ top: walk.offsetTop + box.offsetLeft - (innerWidth - box.offsetWidth) / 2 });
});

addEventListener('keydown', e => {
  const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!dir) return;
  e.preventDefault();
  if (dialog.open) show(current + dir);
  else scrollBy({ top: dir * innerWidth * .4, behavior: 'smooth' });
});

/* ---------- 작품 상세 ---------- */
function show(i) {
  current = (i + shown.length) % shown.length;
  const work = shown[current];
  const view = $('.view', dialog);
  if (work.image) {
    const img = el('img');
    img.src = work.image;
    img.alt = work.title;
    view.replaceChildren(img);
  } else {
    view.replaceChildren(el('span', 'paper', work.memo || work.link || work.title));
  }
  $('.room', dialog).textContent = work.mine ? '나의 전시실' : ROOMS[work.room].title;
  $('h2', dialog).textContent = work.title;
  $('.by', dialog).textContent = [work.artist, work.year].filter(Boolean).join(', ');
  $('.meta', dialog).textContent = work.meta || '';
  $('.desc', dialog).textContent = work.desc || '';
  const source = $('.source', dialog);
  source.hidden = !work.link;
  if (work.link) source.href = work.link;
  const keep = $('.keep', dialog);
  const kept = mine.some(m => m.id === `art-${work.id}`);
  keep.hidden = !!work.mine;
  keep.disabled = kept;
  keep.textContent = kept ? '수장고에 있음' : '수장고에 담기';
  if (!dialog.open) dialog.showModal();
}

$('.close', dialog).addEventListener('click', () => dialog.close());
$('.prev', dialog).addEventListener('click', () => show(current - 1));
$('.next', dialog).addEventListener('click', () => show(current + 1));
$('.keep', dialog).addEventListener('click', async () => {
  const work = shown[current];
  try {
    await Store.put({ id: `art-${work.id}`, title: work.title, artist: work.artist, image: work.image, memo: work.desc });
    await refresh();
    show(current);
  } catch {
    $('.keep', dialog).textContent = '저장하지 못했습니다';
  }
});

/* ---------- 수장고 ---------- */
function openCollect() {
  const win = window.open('collect.html', 'archive', 'width=520,height=860');
  if (!win) location.href = 'collect.html';
}
$('.open-collect').addEventListener('click', openCollect);
window.name = 'gallery';

async function refresh() {
  try { mine = await Store.all(); } catch { mine = []; }
  const next = JSON.stringify(mine.map(m => [m.id, m.title, m.artist, m.memo, m.image, m.link]));
  $('.top .count').textContent = mine.length || '';
  if (next === signature) return;
  signature = next;
  render();
}
Store.onChange(refresh);
render();
refresh().then(() => { if (location.hash === '#mine') goMine(); });
