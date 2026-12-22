import { PointerEvent as RPE, useEffect, useMemo, useRef, useState } from 'react';
import { PAGES, Address, formatAddress, floorName, fromIndex, parseAddress, shortSect, toIndex } from './address';
import { PAGE_LEN, indexOf, makePage, pageAt, symbolsToChars } from './engine';
import { copy, input, player, set, useStore, warpTo } from './store';

function Hud() {
  const { loc, toast, warp } = useStore();
  const needle = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => { if (needle.current) needle.current.style.transform = `rotate(${player.yaw}rad)`; id = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <button className="hud" onClick={() => copy(formatAddress(loc), '住所')} aria-label="住所をコピー">
        <span className="compass"><span ref={needle}>▲<small>N</small></span></span>
        <span>
          <b>FL-{floorName(loc.floor)} · RM-{String(loc.room).padStart(2, '0')}</b>
          <small>SECT-{shortSect(loc.sect)}（タップで全体をコピー）</small>
        </span>
      </button>
      {toast && <div className="toast" role="status">{toast}</div>}
      {warp > 0 && <Warp key={warp} />}
    </>
  );
}

function Warp() {
  const dots = useMemo(() => Array.from({ length: 70 }, (_, i) => ({ a: (i * 137.5) % 360, d: Math.random() * 0.35 })), []);
  return <div className="warp" aria-hidden>{dots.map((p, i) => <i key={i} style={{ ['--a' as string]: `${p.a}deg`, animationDelay: `${p.d}s` }} />)}</div>;
}

function Pad() {
  const knob = useRef<HTMLDivElement>(null);
  const move = (e: RPE<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    input.x = x; input.y = y;
    knob.current!.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const stop = () => { input.x = input.y = 0; knob.current!.style.transform = ''; };
  return (
    <div className="pad" aria-label="移動パッド"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
      <div ref={knob} />
    </div>
  );
}

interface Hit { address: Address; mark: [number, number] }
function Search() {
  const [text, setText] = useState(sessionText.value);
  const [hit, setHit] = useState<Hit | null>(null);
  const [error, setError] = useState('');
  const find = (mode: 'random' | 'blank') => {
    try {
      const p = makePage(text, mode);
      setHit({ address: fromIndex(indexOf(p.symbols)), mark: [p.offset, p.offset + p.length] });
      setError('');
    } catch (e) { setError((e as Error).message); setHit(null); }
  };
  const go = (how: 'book' | 'stair') => {
    const { sect, floor, room, ...book } = hit!.address;
    warpTo({ sect, floor, room }, { ...book, mark: hit!.mark }, how);
  };
  return (
    <>
      <label htmlFor="q">探したい文章（{Array.from(text).length}/{PAGE_LEN}）</label>
      <textarea id="q" rows={4} value={text} placeholder="吾輩は猫である 🐈" onChange={(e) => { setText(e.target.value); sessionText.value = e.target.value; setHit(null); }} />
      <div className="row">
        <button onClick={() => find('random')}>前後ランダムで探す</button>
        <button onClick={() => find('blank')}>前後空白で探す</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {hit && (
        <div className="result">
          <p className="addr">{formatAddress(hit.address, true)}</p>
          <div className="row">
            <button className="primary" onClick={() => go('book')}>本の前へワープ</button>
            <button onClick={() => go('stair')}>数段下の階段へ</button>
            <button onClick={() => readNow(hit)}>すぐ読む</button>
            <button onClick={() => copy(formatAddress(hit.address), '住所')}>住所をコピー</button>
          </div>
        </div>
      )}
    </>
  );
}
const sessionText = { value: '' };
const readNow = (h: Hit) => set({ reader: { address: h.address, mark: h.mark }, menu: null });

function WarpTab() {
  const { loc } = useStore();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const go = () => {
    try { const r = parseAddress(text, loc); warpTo(r.loc, r.book); }
    catch (e) { setError((e as Error).message); }
  };
  return (
    <>
      <label htmlFor="a">住所（省いた階層は現在地のまま）</label>
      <textarea id="a" rows={5} value={text} placeholder={'FL-BOOK / RM-07\nFL-BOOK / RM-07 / W-2 / S-3 / V-15 / P-200'} onChange={(e) => { setText(e.target.value); setError(''); }} />
      <div className="row">
        <button className="primary" onClick={go}>ワープ</button>
        <button onClick={() => setText(formatAddress(loc))}>現在地を入れる</button>
      </div>
      <p className="note">階と室だけなら踊り場へ、W以降まで指定すると本の前へ移動します。</p>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

function Menu() {
  const { menu } = useStore();
  if (!menu) return null;
  return (
    <div className="sheet" role="dialog" aria-label="メニュー">
      <div className="tabs">
        {(['search', 'warp', 'help'] as const).map((t) => (
          <button key={t} aria-pressed={menu === t} onClick={() => set({ menu: t })}>{{ search: '逆算検索', warp: '座標ワープ', help: '遊び方' }[t]}</button>
        ))}
        <button onClick={() => set({ menu: null })} aria-label="閉じる">✕</button>
      </div>
      <div hidden={menu !== 'search'}><Search /></div>
      <div hidden={menu !== 'warp'}><WarpTab /></div>
      {menu === 'help' && (
        <div>
          <h1>バベル図書館</h1>
          <p>全{PAGE_LEN}文字のあらゆるページが、決まった場所にあります。</p>
          <ul>
            <li>左下のパッドで歩く（PCは WASD）</li>
            <li>画面をドラッグして見回す</li>
            <li>本をタップして開く</li>
            <li>中央の螺旋階段は南側から入り、右へ進むと上り、左へ進むと下り</li>
            <li>東西のアーチで隣の室へ</li>
          </ul>
          <button className="primary" onClick={() => set({ menu: null })}>図書館に入る</button>
        </div>
      )}
    </div>
  );
}

function Reader() {
  const { reader } = useStore();
  const page = useMemo(() => (reader ? symbolsToChars(pageAt(toIndex(reader.address))) : null), [reader]);
  // 合成絵文字や結合文字は1マスにまとめて表示する
  const cells = useMemo(() => {
    if (!page) return [];
    let at = 0; // コードポイント位置
    return Array.from(new Intl.Segmenter('ja').segment(page.join('')), ({ segment }) => {
      const start = at; at += Array.from(segment).length;
      return { segment, start, end: at };
    });
  }, [page]);
  if (!reader || !page) return null;
  const a = reader.address;
  const turn = (d: number) => {
    const p = a.page + d;
    if (p >= 0 && p < PAGES) set({ reader: { address: { ...a, page: p } } });
  };
  return (
    <div className="reader" role="dialog" aria-label="書籍">
      <header>
        <b>W-{a.wall + 1} S-{a.shelf + 1} V-{String(a.vol + 1).padStart(2, '0')} / P-{String(a.page + 1).padStart(3, '0')}</b>
        <button onClick={() => set({ reader: null })} aria-label="本を閉じる">✕</button>
      </header>
      <div className="page" dir="ltr">
        {cells.map(({ segment, start, end }) => (
          <span key={start} className={reader.mark && end > reader.mark[0] && start < reader.mark[1] ? 'mark' : undefined}>
            {segment.replace(/\r?\n/g, '↵')}
          </span>
        ))}
      </div>
      <footer>
        <button onClick={() => turn(-1)} disabled={a.page === 0}>◀ 前</button>
        <button onClick={() => copy(page.join(''), '本文')}>本文コピー</button>
        {reader.mark && <button onClick={() => copy(page.slice(...reader.mark!).join(''), '検索文')}>検索文コピー</button>}
        <button onClick={() => copy(formatAddress(a), '住所')}>住所コピー</button>
        <button onClick={() => turn(1)} disabled={a.page === PAGES - 1}>次 ▶</button>
      </footer>
    </div>
  );
}

export default function UI() {
  const { menu, reader } = useStore();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && set({ menu: null, reader: null });
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  return (
    <>
      <Hud />
      {!menu && !reader && (<><Pad /><button className="menu-button" onClick={() => set({ menu: 'search' })}>☰ メニュー</button></>)}
      <Menu />
      <Reader />
    </>
  );
}
