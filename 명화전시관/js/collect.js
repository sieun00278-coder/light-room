const $ = s => document.querySelector(s);
const form = $('.add'), drop = $('.drop'), fileInput = form.elements.file;
const list = $('.list'), status = $('.status'), search = $('.search');
let files = [], items = [];

const say = msg => { status.textContent = msg; };

function pick(incoming) {
  files = [...incoming].filter(f => f.type.startsWith('image/'));
  $('.picked').textContent = files.map(f => f.name).join(', ');
}
fileInput.addEventListener('change', () => pick(fileInput.files));
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => {
  e.preventDefault();
  drop.classList.remove('over');
  pick(e.dataTransfer.files);
});
addEventListener('paste', e => { if (e.clipboardData.files.length) pick(e.clipboardData.files); });

// 저장 용량을 아끼기 위해 긴 변 1600px 로 줄여서 저장
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .88);
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(form));
  if (!files.length && !v.image && !v.link && !v.memo.trim() && !v.title.trim()) {
    say('담을 자료를 하나 이상 넣어 주세요.');
    return;
  }
  const base = { title: v.title.trim(), artist: v.artist.trim(), memo: v.memo.trim(), link: v.link, image: v.image };
  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  try {
    if (files.length) {
      for (const [i, f] of files.entries()) {
        const name = f.name.replace(/\.[^.]+$/, '');
        const title = base.title ? (files.length > 1 ? `${base.title} ${i + 1}` : base.title) : name;
        await Store.put({ ...base, title, image: await shrink(f) });
      }
    } else {
      await Store.put(base);
    }
    say('수장고에 담았습니다.');
    form.reset();
    pick([]);
    await refresh();
  } catch {
    say('저장하지 못했습니다. 이미지 형식이나 저장 공간을 확인해 주세요.');
  } finally {
    button.disabled = false;
  }
});

function card(item) {
  const li = document.createElement('li');
  const thumb = document.createElement(item.image ? 'img' : 'span');
  thumb.className = 'thumb';
  if (item.image) { thumb.src = item.image; thumb.alt = ''; }
  else thumb.textContent = item.link ? '↗' : '✎';
  const body = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = item.title;
  const sub = document.createElement('small');
  sub.textContent = item.artist || item.memo || item.link;
  body.append(title, sub);
  const del = document.createElement('button');
  del.type = 'button';
  del.textContent = '삭제';
  del.addEventListener('click', async () => {
    if (!confirm(`‘${item.title}’을(를) 삭제할까요?`)) return;
    await Store.remove(item.id);
    refresh();
  });
  li.append(thumb, body, del);
  return li;
}

function draw() {
  const q = search.value.trim().toLowerCase();
  const found = items.filter(i => `${i.title} ${i.artist} ${i.memo} ${i.link}`.toLowerCase().includes(q));
  list.replaceChildren(...found.reverse().map(card));
  $('.count').textContent = items.length;
}
async function refresh() {
  try { items = await Store.all(); draw(); }
  catch { say('이 브라우저에서는 저장소를 사용할 수 없습니다.'); }
}
search.addEventListener('input', draw);

$('.export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(items)], { type: 'application/json' }));
  a.download = '수장고-백업.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('.import input').addEventListener('change', async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data)) throw new Error('format');
    for (const x of data) if (x && typeof x === 'object') await Store.put(x);
    say(`${data.length}건을 불러왔습니다.`);
  } catch {
    say('백업 파일을 읽지 못했습니다.');
  }
  e.target.value = '';
  refresh();
});

Store.onChange(refresh);
refresh();
