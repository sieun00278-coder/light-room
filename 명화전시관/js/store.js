// 수장고 저장소: 브라우저 IndexedDB. 두 창(전시장/수장고)이 함께 사용합니다.
const Store = (() => {
  let dbp;
  const open = () => dbp ||= new Promise((ok, fail) => {
    const req = indexedDB.open('light-room', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('items', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });

  async function run(mode, fn) {
    const db = await open();
    return new Promise((ok, fail) => {
      const tx = db.transaction('items', mode);
      const req = fn(tx.objectStore('items'));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  }

  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('light-room') : null;
  const changed = () => channel?.postMessage('changed');

  // http(s) 주소와 data:image 만 허용 (백업 파일은 믿을 수 없는 입력)
  const safeImage = v => typeof v === 'string' && /^(https?:\/\/|data:image\/|images\/)/i.test(v) ? v : '';
  const safeLink = v => typeof v === 'string' && /^https?:\/\//i.test(v) ? v : '';
  const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

  const clean = x => ({
    id: text(x.id, 80) || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: text(x.title, 120) || '무제',
    artist: text(x.artist, 120),
    memo: text(x.memo, 2000),
    image: safeImage(x.image),
    link: safeLink(x.link),
    created: Number(x.created) || Date.now(),
  });

  return {
    async all() {
      return (await run('readonly', s => s.getAll())).sort((a, b) => a.created - b.created);
    },
    async put(item) {
      const saved = clean(item);
      await run('readwrite', s => s.put(saved));
      changed();
      return saved;
    },
    async remove(id) {
      await run('readwrite', s => s.delete(id));
      changed();
    },
    onChange(fn) {
      channel?.addEventListener('message', fn);
      window.addEventListener('focus', fn);
    },
  };
})();
