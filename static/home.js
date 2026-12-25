// Front page: the page-turning video, the three examples, the safe, the results example and the price switch.
{ const { $, el } = Shop, all = (s, r = document) => [...r.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clear = (...n) => new IntersectionObserver((l, o) => l.forEach(e => n[0](e, o)), { threshold: .35 });
  // Pages turn while the book is on screen, unless the parent paused it or asked their computer for less motion
  const turn = $('#turn'), hold = $('#hold'); let held = calm; const word = () => hold.textContent = turn.paused ? 'Play' : 'Pause'; turn.onplay = turn.onpause = word; word();
  hold.onclick = () => { held = !turn.paused; held ? turn.pause() : turn.play(); }; clear(e => e.isIntersecting && !held ? turn.play().catch(word) : turn.pause()).observe(turn);

  // Examples: the highlighter runs over the parent's words first, then over the same words in the story
  const tabs = all('[role=tab]'), panel = t => $('#' + t.getAttribute('aria-controls')), light = p => { p.classList.remove('lit'); requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('lit'))); };
  const choose = t => { tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; panel(x).hidden = !on; }); light(panel(t)); };
  tabs.forEach((t, i) => { t.onclick = () => choose(t); t.onkeydown = e => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n) { const x = tabs[(i + n + tabs.length) % tabs.length]; x.focus(); choose(x); } }; });
  clear((e, o) => { if (e.isIntersecting) { e.target.classList.add('lit'); o.disconnect(); } }).observe(panel(tabs[0]));

  // Sample pages
  const strip = $('.strip'), arrows = all('[data-slide]'), ends = () => { arrows[0].disabled = strip.scrollLeft < 8; arrows[1].disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 8; }; arrows.forEach(b => b.onclick = () => strip.scrollBy({ left: b.dataset.slide * strip.clientWidth * .7, behavior: calm ? 'auto' : 'smooth' })); strip.addEventListener('scroll', ends, { passive: true }); ends();
  const look = $('#look'); all('[data-page]').forEach(b => b.onclick = () => { const i = el('img'); i.src = b.dataset.page; i.alt = b.dataset.title; $('div', look).replaceChildren(i); look.showModal(); }); look.addEventListener('click', e => { if (e.target === look) look.close(); });

  // The safe: each right answer runs its video a bit further, and the third one opens the door
  const clues = JSON.parse($('#clueset').textContent), form = $('#clues'), safe = $('#safe'), told = $('#cracked'), STOP = [0, .16, .42, 1]; let goal = 0, kind = 'math', tick;
  const to = () => STOP[goal] * (safe.duration || 0), run = () => { clearInterval(tick); const end = to(); if (calm || safe.currentTime > end) { safe.pause(); safe.currentTime = Math.max(0, end - .01); return; } safe.play().catch(() => { }); tick = setInterval(() => { if (safe.currentTime >= to() - .02 || safe.ended) { safe.pause(); clearInterval(tick); } }, 30); };
  function mark() { const got = all('label', form).map((l, i) => { const v = $('input', l).value.trim().replace(/^0+(?=\d)/, ''), ok = v === clues[kind][i][1]; l.className = ok ? 'yes' : ''; return ok; }).filter(Boolean).length; if (got === goal) return; goal = got; told.textContent = got === 3 ? 'It’s open. In the book, this is where the next chapter starts.' : got ? `${3 - got} to go.` : ''; run(); }
  form.addEventListener('input', mark); form.addEventListener('submit', e => e.preventDefault()); all('[name=clue]').forEach(r => r.onchange = () => { kind = r.value; all('label', form).forEach((l, i) => { $('span', l).textContent = clues[kind][i][0]; $('input', l).value = ''; }); mark(); });

  // Max's results. The server works out the next box with the same rules a real order uses.
  const demo = $('#demo'), two = $('#two'); let last = 0; demo.addEventListener('change', async () => { const my = ++last, missed = all('input:checked', demo).map(x => x.value); try { const j = await Shop.ask('/api/demo', { missed }); if (my !== last) return; two.replaceChildren(...j.books.map((b, i) => { const d = el('div'); d.append(el('h4', `Book ${i + 2}`), Shop.skills(b.skills)); return d; })); } catch { } });

  all('[name=sub]').forEach(r => r.onchange = () => { all('.prices [data-one]').forEach(x => x.textContent = x.dataset[r.value]); all('.plans a').forEach(a => { const u = new URL(a.href); r.value === 'both' ? u.searchParams.set('subject', 'both') : u.searchParams.delete('subject'); a.href = u.pathname + u.search; }); }); }
