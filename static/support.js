// Shows the quick answer for what they picked
{ const tips = document.querySelectorAll('[data-tip]'), show = v => tips.forEach(t => { t.hidden = t.dataset.tip !== v; }), all = document.querySelectorAll('[name=topic]'); all.forEach(r => r.addEventListener('change', () => show(r.value))); const now = [...all].find(r => r.checked); show(now ? now.value : ''); }
