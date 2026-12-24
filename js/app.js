const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const view = document.getElementById('view');
const nav = document.getElementById('nav');
const logout = document.getElementById('logout');
let me = null;

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const date = d => d ? new Date(d).toLocaleString('th-TH', {dateStyle:'medium', timeStyle:'short'}) : 'ยังไม่คืน';

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.hidden = true, 3500);
}
async function run(query) {
  const { data, error } = await query;
  if (error) { toast(error.message); throw error; }
  return data;
}
const pic = (url, name, cls) => url
  ? `<img class="${cls}" src="${esc(url)}" alt="">`
  : `<span class="${cls}" aria-hidden="true">${esc([...name][0] || '?')}</span>`;
const row = (title, sub, extra = '', busy, img, cat) =>
  `<div class="row ${busy === undefined ? '' : busy ? 'busy' : 'free'} ${/^เกินกำหนด/.test(sub) ? 'late' : ''}" ${cat ? `data-cat="${esc(cat)}"` : ''}>${img === undefined ? '' : pic(img, title, 'thumb')}<div class="grow"><b>${esc(title)}</b><small>${esc(sub)}</small></div>${extra}</div>`;
const shelf = list => `<div class="shelf">${list.map(b => `<article data-book="${b.id}" tabindex="0" role="button" data-cat="${esc(b.category)}">${pic(b.cover_url, b.title, 'cover')}
  <b>${esc(b.title)}</b><small>${esc(b.author)}</small>
  <small class="tag ${b.status === 'available' ? '' : 'busy'}">${state(b)}</small></article>`).join('')}</div>`;
const fileField = label => `<label>${label} (JPG, PNG, WEBP ไม่เกิน 2 MB)<input name="image" type="file" accept="image/jpeg,image/png,image/webp"></label>`;

const linkField = '<label>หรือวางลิงก์รูป<input name="link" type="url" maxlength="1000" placeholder="https://..."></label>';

function checkLink(text) {
  const url = (text || '').trim();
  if (!url) return Promise.resolve(null);
  if (!url.startsWith('https://') || url.length > 1000) {
    toast('ลิงก์ต้องขึ้นต้นด้วย https:// และยาวไม่เกิน 1000 ตัวอักษร');
    return Promise.reject(new Error('invalid link'));
  }
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(url);
    img.onerror = () => { toast('ลิงก์นี้เปิดเป็นรูปไม่ได้ ให้คัดลอกที่อยู่รูปภาพ'); fail(new Error('not an image')); };
    img.src = url;
  });
}

async function upload(folder, file) {
  if (!file || !file.size) return null;
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2097152) {
    toast('ใช้ไฟล์ JPG, PNG หรือ WEBP ขนาดไม่เกิน 2 MB');
    throw new Error('invalid image');
  }
  const path = `${folder}/${Date.now()}.${file.type.split('/')[1]}`;
  await run(db.storage.from('images').upload(path, file));
  return db.storage.from('images').getPublicUrl(path).data.publicUrl;
}
const page = (title, rows) =>
  view.innerHTML = `<h1>${title}</h1>${rows.join('') || '<p>ยังไม่มีรายการ</p>'}`;
const field = (label, name, type = 'text', more = '') =>
  `<label>${label}<input name="${name}" type="${type}" required ${more}></label>`;

function form(title, fields, button, onSubmit, after = '') {
  view.innerHTML = `<h1>${title}</h1><form novalidate>${fields}<button>${button}</button></form><p class="links">${after}</p>`;
  const f = view.querySelector('form');
  f.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    for (const k in v) if (typeof v[k] === 'string') v[k] = v[k].trim();
    if ([...f.querySelectorAll('[required]')].some(i => !i.value.trim())) return toast('กรุณากรอกข้อมูลให้ครบ');
    const btn = f.querySelector('button');
    btn.disabled = true;
    try { await onSubmit(v); } finally { btn.disabled = false; }
  };
}

async function login(v, adminOnly) {
  const { data, error } = await db.auth.signInWithPassword({ email: v.email, password: v.password });
  if (error) return toast('เข้าสู่ระบบไม่สำเร็จ ตรวจสอบอีเมลและรหัสผ่าน');
  const p = await run(db.from('profiles').select('*').eq('id', data.user.id).single());
  if (adminOnly !== (p.role === 'admin')) {
    await db.auth.signOut();
    return toast(adminOnly ? 'บัญชีนี้ไม่ใช่ผู้ดูแลระบบ' : 'ผู้ดูแลกรุณาเข้าที่หน้าผู้ดูแลระบบ');
  }
  me = p;
  if (location.hash === '#home') route(); else location.hash = 'home';
}
const loginFields = field('อีเมล', 'email', 'email') + field('รหัสผ่าน', 'password', 'password');

const guest = {
  login: () => form('เข้าสู่ระบบสมาชิก', loginFields, 'เข้าสู่ระบบ', v => login(v, false),
    '<a href="#register">สมัครสมาชิก</a> | <a href="#admin">สำหรับผู้ดูแลระบบ</a>'),
  admin: () => form('เข้าสู่ระบบผู้ดูแล', loginFields, 'เข้าสู่ระบบ', v => login(v, true),
    '<a href="#login">กลับหน้าสมาชิก</a>'),
  register: () => form('สมัครสมาชิก',
    field('ชื่อ-นามสกุล', 'full_name', 'text', 'maxlength="100"') + loginFields, 'สมัครสมาชิก',
    async v => {
      if (v.password.length < 6) return toast('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      await run(db.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.full_name } } }));
      await db.auth.signOut();
      location.hash = 'login';
      toast('สมัครสมาชิกแล้ว กรุณาเข้าสู่ระบบ');
    }, '<a href="#login">มีบัญชีแล้ว</a>')
};

const books = () => run(db.from('books').select('*').is('deleted_at', null).order('title'));
const loans = () => run(db.from('loans').select('*, books(title, cover_url), profiles(full_name)').order('borrowed_at', { ascending: false }));
const day = d => d ? new Date(d).toLocaleDateString('th-TH', { dateStyle: 'medium' }) : '-';
const overdue = l => !l.returned_at && new Date(l.due_at) < new Date();
const dueText = l => overdue(l)
  ? `เกินกำหนด ${Math.ceil((Date.now() - new Date(l.due_at)) / 864e5)} วัน (กำหนดคืน ${day(l.due_at)})`
  : `กำหนดคืน ${day(l.due_at)}`;
const state = b => b.status === 'available' ? 'ว่าง ยืมได้' : 'ถูกยืมแล้ว';

async function home() {
  const [list, ls] = await Promise.all([books(), loans()]);
  const late = ls.filter(overdue).length;
  const admin = me.role === 'admin';
  const banner = late ? `<a class="alert" href="#${admin ? 'borrowed' : 'return'}">${admin ? `มีหนังสือเกินกำหนดคืน ${late} รายการ` : `คุณมีหนังสือเกินกำหนดคืน ${late} เล่ม กรุณาคืนโดยเร็ว`}</a>` : '';
  const free = list.filter(b => b.status === 'available').length;
  view.innerHTML = `<section class="hello">${pic(me.avatar_url, me.full_name, 'avatar')}<h1>สวัสดี ${esc(me.full_name)}</h1></section>
    ${banner}<div class="stats"><span><b>${list.length}</b>ทั้งหมด</span><span><b>${free}</b>ว่าง</span><span><b>${list.length - free}</b>ถูกยืม</span></div>
    ${shelf(list)}`;
}

function profile() {
  form('โปรไฟล์ของฉัน',
    pic(me.avatar_url, me.full_name, 'avatar big') +
    field('ชื่อ-นามสกุล', 'full_name', 'text', `maxlength="100" value="${esc(me.full_name)}"`) +
    fileField('เปลี่ยนรูปโปรไฟล์') + linkField, 'บันทึกโปรไฟล์', async v => {
      const url = await checkLink(v.link) || await upload('avatars/' + me.id, v.image);
      await run(db.rpc('update_profile', { p_name: v.full_name, p_avatar: url }));
      me = await run(db.from('profiles').select('*').eq('id', me.id).single());
      toast('บันทึกโปรไฟล์แล้ว');
      route();
    });
}

function action(title, items, label, rpc, done) {
  page(title, items.map(i => row(i.title, i.sub, `<button data-id="${i.id}" ${i.off ? 'disabled class="no"' : 'class="go"'}>${i.off ? 'ถูกยืมแล้ว' : label}</button>`, i.busy ?? i.off, i.img, i.cat)));
  view.querySelectorAll('button[data-id]').forEach(btn => btn.onclick = async () => {
    btn.disabled = true;
    try {
      await run(db.rpc(rpc, { [rpc === 'borrow_book' ? 'p_book' : 'p_loan']: Number(btn.dataset.id) }));
      toast(done);
    } finally { route(); }
  });
}

const member = {
  home,
  books: async () => page('หนังสือทั้งหมด', [shelf(await books())]),
  profile,
  borrow: async () => action('ยืมหนังสือ',
    (await books()).map(b => ({ id: b.id, title: b.title, img: b.cover_url, cat: b.category, sub: `${b.category} | ${state(b)}`, off: b.status !== 'available' })),
    'ยืม', 'borrow_book', 'ยืมหนังสือแล้ว'),
  return: async () => action('คืนหนังสือ',
    (await loans()).filter(l => !l.returned_at).map(l => ({ id: l.id, title: l.books.title, busy: true, img: l.books.cover_url, sub: dueText(l) })),
    'คืน', 'return_book', 'คืนหนังสือแล้ว'),
  history: async () => {
    const list = await loans();
    const card = l => {
      const open = !l.returned_at;
      const days = Math.max(1, Math.ceil((new Date(l.returned_at || Date.now()) - new Date(l.borrowed_at)) / 86400000));
      return `<article class="loan ${open ? 'busy' : 'free'}">${pic(l.books.cover_url, l.books.title, 'thumb')}
        <div class="grow"><b>${esc(l.books.title)}</b>
        <dl><dt>วันที่ยืม</dt><dd>${date(l.borrowed_at)}</dd><dt>กำหนดคืน</dt><dd>${day(l.due_at)}</dd><dt>วันที่คืน</dt><dd>${date(l.returned_at)}</dd><dt>ระยะเวลา</dt><dd>${days} วัน</dd></dl></div>
        <span class="badge">${open ? (overdue(l) ? 'เกินกำหนด' : 'กำลังยืม') : 'คืนแล้ว'}</span></article>`;
    };
    const group = (title, items, empty) => `<h2>${title} (${items.length})</h2>${items.map(card).join('') || `<p>${empty}</p>`}`;
    view.innerHTML = '<h1>ประวัติการยืมคืน</h1>' +
      group('ยังไม่ได้คืน', list.filter(l => !l.returned_at), 'ไม่มีหนังสือค้างคืน') +
      group('คืนแล้ว', list.filter(l => l.returned_at), 'ยังไม่มีรายการที่คืน');
  }
};

const staff = {
  home,
  members: async () => page('ข้อมูลสมาชิก',
    (await run(db.from('profiles').select('*').eq('role', 'member').order('full_name'))).map(p => row(p.full_name, p.email, '', undefined, p.avatar_url))),
  profile,
  add: async () => {
    const list = await books();
    form('เพิ่มหนังสือ',
      field('ชื่อหนังสือ', 'title', 'text', 'maxlength="200"') + field('ผู้แต่ง', 'author', 'text', 'maxlength="100"') + '<label>ประเภท<select name="category">' + ['นิยาย','การ์ตูน','ความรู้','เทคโนโลยี','อื่นๆ'].map(c => `<option>${c}</option>`).join('') + '</select></label>' + fileField('รูปปก') + linkField,
      'บันทึกหนังสือ', async v => {
        const cover_url = await checkLink(v.link) || await upload('covers', v.image);
        await run(db.from('books').insert({ title: v.title, author: v.author, category: v.category, cover_url }));
        toast('บันทึกหนังสือแล้ว'); route();
      });
    view.insertAdjacentHTML('beforeend', '<h2>เปลี่ยนรูปปก</h2>' + list.map(b => row(b.title, b.author,
      `<label class="pick">เลือกรูป<input type="file" data-id="${b.id}" accept="image/jpeg,image/png,image/webp"></label><button data-link="${b.id}">ใส่ลิงก์</button>`, b.status !== 'available', b.cover_url)).join(''));
    view.querySelectorAll('button[data-link]').forEach(btn => btn.onclick = async () => {
      const url = await checkLink(prompt('วางลิงก์รูปปก'));
      if (!url) return;
      await run(db.rpc('set_cover', { p_book: Number(btn.dataset.link), p_url: url }));
      toast('เปลี่ยนรูปปกแล้ว'); route();
    });
    view.querySelectorAll('input[data-id]').forEach(i => i.onchange = async () => {
      const url = await upload('covers', i.files[0]);
      if (!url) return;
      await run(db.rpc('set_cover', { p_book: Number(i.dataset.id), p_url: url }));
      toast('เปลี่ยนรูปปกแล้ว'); route();
    });
  },
  manage: async () => {
    const list = await books();
    page('จัดการหนังสือ', list.map(b => {
      const lock = b.status !== 'available' ? 'disabled title="ถูกยืมอยู่ แก้ไขหรือลบไม่ได้"' : '';
      return row(b.title, `${b.author} | ${b.category} | ${state(b)}`,
        `<span class="acts"><button data-edit="${b.id}" ${lock}>แก้ไข</button><button class="no" data-del="${b.id}" ${lock}>ลบ</button></span>`,
        b.status !== 'available', b.cover_url, b.category);
    }));
    view.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => editBook(list.find(b => b.id == x.dataset.edit)));
    view.querySelectorAll('[data-del]').forEach(x => x.onclick = () => removeBook(list.find(b => b.id == x.dataset.del)));
  },
  borrowed: async () => page('หนังสือที่ถูกยืม', (await loans()).filter(l => !l.returned_at)
    .sort((x, y) => new Date(x.due_at) - new Date(y.due_at))
    .map(l => row(l.books.title, `${l.profiles.full_name} | ${dueText(l)}`, '', true, l.books.cover_url)))
};

const menus = {
  member: { home:'หน้าหลัก', books:'หนังสือ', borrow:'ยืม', return:'คืน', history:'ประวัติ' },
  admin: { home:'หน้าหลัก', members:'สมาชิก', add:'เพิ่มหนังสือ', manage:'จัดการหนังสือ', borrowed:'ถูกยืม' }
};

async function route() {
  const key = location.hash.slice(1);
  const pages = !me ? guest : me.role === 'admin' ? staff : member;
  const current = Object.hasOwn(pages, key) ? key : Object.keys(pages)[0];
  nav.hidden = logout.hidden = !me;
  nav.innerHTML = me ? Object.entries(menus[me.role]).map(([k, t]) =>
    `<a href="#${k}" class="${k === current ? 'on' : ''}">${t}</a>`).join('') : '';
  chip.hidden = !me;
  if (me) chip.innerHTML = pic(me.avatar_url, me.full_name, 'mini') + `<span>${esc(me.full_name)}</span>`;
  if (box.open) box.close();
  await pages[current]();
  addFilter();
}

const chip = document.createElement('a');
chip.href = '#profile'; chip.className = 'chip'; chip.title = 'แก้ไขโปรไฟล์';
logout.before(chip);
const box = document.createElement('dialog');
document.body.append(box);

async function detail(id) {
  const b = await run(db.from('books').select('*').eq('id', id).single());
  const canBorrow = me.role === 'member' && b.status === 'available';
  box.innerHTML = `${pic(b.cover_url, b.title, 'cover')}<h2>${esc(b.title)}</h2>
    <p>ผู้แต่ง: ${esc(b.author)}<br>รหัสหนังสือ: ${b.id}<br>ประเภท: ${esc(b.category)}<br><span class="badge ${b.status === 'available' ? 'free' : 'busy'}">${state(b)}</span></p>
    <div class="actions">${canBorrow ? '<button id="take">ยืมเล่มนี้</button>' : ''}<button id="shut">ปิด</button></div>`;
  box.querySelector('#shut').onclick = () => box.close();
  const take = box.querySelector('#take');
  if (take) take.onclick = async () => {
    take.disabled = true;
    try { await run(db.rpc('borrow_book', { p_book: b.id })); toast('ยืมหนังสือแล้ว'); }
    finally { box.close(); route(); }
  };
  if (!box.open) box.showModal();
}
view.onclick = e => { const a = e.target.closest('[data-book]'); if (a) detail(Number(a.dataset.book)); };
view.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { const a = e.target.closest('[data-book]'); if (a) { e.preventDefault(); detail(Number(a.dataset.book)); } } };

const CATS = ['นิยาย', 'การ์ตูน', 'ความรู้', 'เทคโนโลยี', 'อื่นๆ'];

async function changeBook(rpc, args, done) {
  try { await run(db.rpc(rpc, args)); toast(done); } catch (e) { /* แสดงข้อความแล้วใน run() */ }
  route();
}

function editBook(b) {
  box.innerHTML = `<h2>แก้ไขหนังสือ</h2><form>
    ${field('ชื่อหนังสือ', 'title', 'text', `maxlength="200" value="${esc(b.title)}"`)}
    ${field('ผู้แต่ง', 'author', 'text', `maxlength="100" value="${esc(b.author)}"`)}
    <label>ประเภท<select name="category">${CATS.map(c => `<option ${c === b.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <div class="actions"><button>บันทึก</button><button type="button" id="shut">ยกเลิก</button></div></form>`;
  box.querySelector('#shut').onclick = () => box.close();
  box.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if (!v.title.trim() || !v.author.trim()) return toast('กรุณากรอกข้อมูลให้ครบ');
    changeBook('update_book', { p_book: b.id, p_title: v.title, p_author: v.author, p_category: v.category }, 'แก้ไขหนังสือแล้ว');
  };
  box.showModal();
}

function removeBook(b) {
  box.innerHTML = `<h2>ลบหนังสือ</h2><p>ต้องการลบ <b>${esc(b.title)}</b> หรือไม่<br><small>ประวัติการยืมเดิมจะยังอยู่</small></p>
    <div class="actions"><button class="no" id="yes">ลบ</button><button id="shut">ยกเลิก</button></div>`;
  box.querySelector('#shut').onclick = () => box.close();
  box.querySelector('#yes').onclick = () => changeBook('delete_book', { p_book: b.id }, 'ลบหนังสือแล้ว');
  box.showModal();
}

function addFilter() {
  const items = [...view.querySelectorAll('[data-cat]')];
  if (!items.length) return;
  let cat = 'ทั้งหมด';
  const bar = document.createElement('div');
  bar.className = 'filter';
  const find = document.createElement('input');
  find.type = 'search';
  find.placeholder = 'ค้นหาชื่อหนังสือ ผู้แต่ง หรือประเภท';
  find.setAttribute('aria-label', 'ค้นหาหนังสือ');
  const none = document.createElement('p');
  none.className = 'none';
  none.textContent = 'ไม่พบหนังสือที่ค้นหา ลองใช้คำอื่น';
  none.hidden = true;
  const apply = () => {
    const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach(i => {
      const text = i.textContent.toLowerCase() + i.dataset.cat;
      const ok = (cat === 'ทั้งหมด' || i.dataset.cat === cat) && words.every(w => text.includes(w));
      i.hidden = !ok;
      if (ok) shown++;
    });
    none.hidden = shown > 0;
  };
  find.oninput = apply;
  bar.append(find);
  ['ทั้งหมด', ...new Set(items.map(i => i.dataset.cat))].forEach(name => {
    const btn = document.createElement('button');
    btn.textContent = name;
    btn.className = name === cat ? 'on' : '';
    btn.onclick = () => {
      cat = name;
      bar.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === btn));
      apply();
    };
    bar.append(btn);
  });
  (items[0].closest('.shelf') || items[0]).before(bar, none);
}

logout.onclick = async () => { await db.auth.signOut(); me = null; location.hash = 'login'; route(); };

(async () => {
  const { data } = await db.auth.getSession();
  if (data.session) me = await run(db.from('profiles').select('*').eq('id', data.session.user.id).single());
  window.onhashchange = route;
  route();
})();
