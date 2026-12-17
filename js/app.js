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
const row = (title, sub, extra = '', busy = false) =>
  `<div class="row ${busy ? 'busy' : ''}"><div><b>${esc(title)}</b><small>${esc(sub)}</small></div>${extra}</div>`;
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
    for (const k in v) v[k] = v[k].trim();
    if (Object.values(v).some(x => !x)) return toast('กรุณากรอกข้อมูลให้ครบ');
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

const books = () => run(db.from('books').select('*').order('title'));
const loans = () => run(db.from('loans').select('*, books(title), profiles(full_name)').order('borrowed_at', { ascending: false }));
const state = b => b.status === 'available' ? 'ว่าง ยืมได้' : 'ถูกยืมแล้ว';

async function home() {
  const list = await books();
  const free = list.filter(b => b.status === 'available').length;
  view.innerHTML = `<h1>สวัสดี ${esc(me.full_name)}</h1>
    <div class="stats"><span>ทั้งหมด ${list.length} เล่ม</span><span>ว่าง ${free}</span><span>ถูกยืม ${list.length - free}</span></div>
    ${list.map(b => row(b.title, state(b), '', b.status !== 'available')).join('')}`;
}

function action(title, items, label, rpc, done) {
  page(title, items.map(i => row(i.title, i.sub, `<button data-id="${i.id}" ${i.off ? 'disabled' : ''}>${label}</button>`, i.off)));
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
  books: async () => page('หนังสือทั้งหมด', (await books()).map(b => row(b.title, `${b.author} (${state(b)})`, '', b.status !== 'available'))),
  borrow: async () => action('ยืมหนังสือ',
    (await books()).map(b => ({ id: b.id, title: b.title, sub: state(b), off: b.status !== 'available' })),
    'ยืม', 'borrow_book', 'ยืมหนังสือแล้ว'),
  return: async () => action('คืนหนังสือ',
    (await loans()).filter(l => !l.returned_at).map(l => ({ id: l.id, title: l.books.title, sub: 'ยืมเมื่อ ' + date(l.borrowed_at) })),
    'คืน', 'return_book', 'คืนหนังสือแล้ว'),
  history: async () => page('ประวัติการยืมคืน', (await loans()).map(l =>
    row(l.books.title, `ยืม ${date(l.borrowed_at)} | คืน ${date(l.returned_at)}`, '', !l.returned_at)))
};

const staff = {
  home,
  members: async () => page('ข้อมูลสมาชิก',
    (await run(db.from('profiles').select('*').eq('role', 'member').order('full_name'))).map(p => row(p.full_name, p.email))),
  add: () => form('เพิ่มหนังสือ',
    field('ชื่อหนังสือ', 'title', 'text', 'maxlength="200"') + field('ผู้แต่ง', 'author', 'text', 'maxlength="100"'),
    'บันทึกหนังสือ', async v => { await run(db.from('books').insert(v)); toast('บันทึกหนังสือแล้ว'); route(); }),
  borrowed: async () => page('หนังสือที่ถูกยืม', (await loans()).filter(l => !l.returned_at)
    .map(l => row(l.books.title, `${l.profiles.full_name} | ${date(l.borrowed_at)}`, '', true)))
};

const menus = {
  member: { home:'หน้าหลัก', books:'หนังสือ', borrow:'ยืม', return:'คืน', history:'ประวัติ' },
  admin: { home:'หน้าหลัก', members:'สมาชิก', add:'เพิ่มหนังสือ', borrowed:'ถูกยืม' }
};

async function route() {
  const key = location.hash.slice(1);
  const pages = !me ? guest : me.role === 'admin' ? staff : member;
  const current = Object.hasOwn(pages, key) ? key : Object.keys(pages)[0];
  nav.hidden = logout.hidden = !me;
  nav.innerHTML = me ? Object.entries(menus[me.role]).map(([k, t]) =>
    `<a href="#${k}" class="${k === current ? 'on' : ''}">${t}</a>`).join('') : '';
  await pages[current]();
}

logout.onclick = async () => { await db.auth.signOut(); me = null; location.hash = 'login'; route(); };

(async () => {
  const { data } = await db.auth.getSession();
  if (data.session) me = await run(db.from('profiles').select('*').eq('id', data.session.user.id).single());
  window.onhashchange = route;
  route();
})();
