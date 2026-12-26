// Рисует страницу из window.GAME_DATA (data.js). Библиотек нет - открывается прямо из файла.

(function () {
	const data = window.GAME_DATA;
	const $ = (id) => document.getElementById(id);

	const TOWER_TYPES = {
		Attack: 'Атакующая',
		Money: 'Приносит деньги',
		Summon: 'Призыватель',
	};

	// Коэффициент 0.5 -> "×0.5", 1 -> "×1".
	const times = (n) => '×' + String(Math.round(n * 100) / 100);
	const number = (n) => (n == null ? '—' : n.toLocaleString('ru-RU'));
	const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

	function el(tag, className, html) {
		const node = document.createElement(tag);
		if (className) node.className = className;
		if (html != null) node.innerHTML = html;
		return node;
	}

	function table(target, headers, rows) {
		const head = '<thead><tr>' + headers.map((h) => `<th${h.num ? ' class="num"' : ''}>${esc(h.text)}</th>`).join('') + '</tr></thead>';
		const body = '<tbody>' + rows.map((row) => {
			const cells = row.cells.map((cell, i) => `<td${headers[i].num ? ' class="num"' : ''}>${cell}</td>`).join('');
			return `<tr${row.soon ? ' class="soon"' : ''}>${cells}</tr>`;
		}).join('') + '</tbody>';
		target.innerHTML = head + body;
	}

	// --- Основы ---
	function renderFacts() {
		const facts = [
			[number(data.startCash), 'стартовые деньги в матче'],
			[number(data.baseHealth), 'здоровье базы'],
			[data.waitBetweenWaves + ' с', 'пауза между волнами'],
		];
		$('facts').replaceChildren(...facts.map(([value, label]) => el('div', 'fact', `<b>${esc(value)}</b><span>${esc(label)}</span>`)));
		$('basics-list').replaceChildren(...(data.basics || []).map((text) => el('li', null, esc(text))));
	}

	// --- Режимы ---
	function renderModes() {
		const normal = data.modes.find((m) => m.name === 'Normal');

		table($('modes-table'), [
			{ text: 'Режим' },
			{ text: 'Волн', num: true },
			{ text: 'Мобов', num: true },
			{ text: 'Боссы' },
			{ text: 'Здоровье мобов', num: true },
			{ text: 'HP всех мобов', num: true },
			{ text: 'Награда за победу', num: true },
			{ text: 'Попытки' },
		], data.modes.map((m) => {
			if (m.comingSoon) {
				return { soon: true, cells: [`<b>${esc(m.name)}</b>`, '—', '—', 'скоро', '—', '—', '—', '—'] };
			}
			return {
				cells: [
					`<b>${esc(m.name)}</b>`,
					number(m.waves),
					number(m.mobs),
					[...new Set(m.bossNames)].map(esc).join(', '),
					times(m.healthMultiplier),
					number(Math.round(modeHealth(m))),
					number(m.finalReward),
					m.attemptsPerDay ? `${m.attemptsPerDay} игр в сутки` : 'без лимита',
				],
			};
		}));

		const cards = data.modes.map((m) => {
			if (m.comingSoon) {
				return el('div', 'card soon', `<h3>${esc(m.name)}<span class="badge">скоро</span></h3><p>Режим в разработке — волн ещё нет.</p>`);
			}
			const notes = [];
			if (m.name === 'Normal') {
				notes.push(`Основной режим: ${m.waves} волн и финальный босс.`);
			} else if (normal) {
				const diffWaves = m.waves - normal.waves;
				notes.push(diffWaves === 0 ? `${m.waves} волн, как в Normal.` : `${m.waves} волн — на ${Math.abs(diffWaves)} ${diffWaves < 0 ? 'короче' : 'длиннее'}, чем в Normal.`);
			}
			notes.push(m.healthMultiplier === 1
				? 'Здоровье мобов обычное.'
				: `Мобы ${m.healthMultiplier < 1 ? 'слабее' : 'живучее'}: ${times(m.healthMultiplier)} от обычного здоровья.`);
			notes.push(m.attemptsPerDay ? `Можно сыграть ${m.attemptsPerDay} раз за 24 часа.` : 'Играть можно без ограничения по попыткам.');
			notes.push(`Типы мобов: ${m.mobTypes.map(esc).join(', ')}.`);
			return el('div', 'card', `<h3>${esc(m.name)}</h3>${notes.map((n) => `<p>${n}</p>`).join('')}`);
		});
		$('modes-cards').replaceChildren(...cards);
	}

	// --- Карты ---
	function renderMaps() {
		const cards = data.complexities.map((c) => {
			const hasMaps = c.maps.length > 0;
			const body = hasMaps
				? c.maps.map((m) => `<p>🗺 ${esc(m)}</p>`).join('')
				: '<p>Карты скоро появятся.</p>';
			return el('div', 'card' + (hasMaps ? '' : ' soon'),
				`<h3>${esc(c.name)}<span class="badge gold">награда ×${Math.round(c.multiplier * 100) / 100}</span></h3>${body}`);
		});
		$('maps-cards').replaceChildren(...cards);
	}

	// --- Суммарное HP ---
	// Здоровье моба в режиме: своё (modeHealth) или базовое x множитель режима. У Rook King после
	// превращения здоровье ставится на min(phase2Cap, максимум / 2) - это вторая фаза, её тоже считаем.
	// Приспешники боссов и мобы, выходящие из hromb после смерти, в сумму не входят.
	function mobHealth(name, mode) {
		const monster = data.monsters.find((m) => m.name === name);
		if (!monster) return 0;
		const modeData = data.modes.find((m) => m.name === mode.name);
		const own = monster.modeHealth && monster.modeHealth[mode.name];
		const hp = own != null ? own : monster.health * (modeData ? modeData.healthMultiplier : 1);
		return monster.phase2Cap ? hp + Math.min(monster.phase2Cap, hp / 2) : hp;
	}

	function waveHealth(groups, mode) {
		return groups.reduce((sum, [name, amount]) => sum + mobHealth(name, mode) * amount, 0);
	}

	function modeHealth(mode) {
		return (data.waves[mode.name] || []).reduce((sum, groups) => sum + waveHealth(groups, mode), 0);
	}

	// --- Волны ---
	// Мобы одного типа в волне складываются: [["sphere",1],["cube",1],["sphere",1]] -> sphere ×2, cube ×1.
	function waveRow(index, groups, mode) {
		const sums = new Map();
		for (const [name, amount, boss] of groups) {
			const entry = sums.get(name) || { amount: 0, boss: false };
			entry.amount += amount;
			entry.boss = entry.boss || !!boss;
			sums.set(name, entry);
		}
		const text = [...sums].map(([name, e]) =>
			`${esc(name)} ×${number(e.amount)}${e.boss ? ' <span class="badge danger">босс</span>' : ''}`).join(', ');
		const total = [...sums.values()].reduce((s, e) => s + e.amount, 0);
		return { cells: [String(index + 1), text, number(total), number(Math.round(waveHealth(groups, mode)))] };
	}

	function renderWaves() {
		const modes = data.modes.filter((m) => data.waves && data.waves[m.name]);
		const tabs = $('wave-tabs');
		const buttons = modes.map((mode, index) => {
			const b = el('button', 'tab', esc(mode.name));
			b.type = 'button';
			b.setAttribute('role', 'tab');
			b.addEventListener('click', () => select(index));
			return b;
		});
		tabs.replaceChildren(...buttons);

		function select(index) {
			buttons.forEach((b, i) => b.setAttribute('aria-selected', String(i === index)));
			table($('waves-table'), [
				{ text: 'Волна', num: true },
				{ text: 'Мобы' },
				{ text: 'Всего', num: true },
				{ text: 'Суммарное HP', num: true },
			], [
				...data.waves[modes[index].name].map((groups, i) => waveRow(i, groups, modes[index])),
				{ cells: ['<b>Итого</b>', `<b>${esc(modes[index].name)}</b>`, `<b>${number(modes[index].mobs)}</b>`, `<b>${number(Math.round(modeHealth(modes[index])))}</b>`] },
			]);
		}
		if (modes.length) select(0);
	}

	// --- Башни ---
	function shopText(tower) {
		if (tower.adminOnly) return 'пока только для админов';
		if (tower.soon) return 'пока недоступна, скоро в магазине';
		if (typeof tower.shopPrice === 'string') {
			return /normal/i.test(tower.shopPrice) ? 'открывается за победу в Normal' : esc(tower.shopPrice);
		}
		const level = tower.requiresLevel ? `, нужен ${tower.requiresLevel} уровень` : '';
		return tower.shopPrice ? `${number(tower.shopPrice)} в магазине лобби${level}` : '—';
	}

	function renderTower(tower) {
		const view = $('tower-view');
		const hasDamage = tower.levels.some((l) => l.damage != null);
		const headers = [{ text: 'Уровень' }, { text: 'Цена', num: true }];
		if (tower.type === 'Money') headers.push({ text: 'Доход раз в 2 с', num: true });
		if (tower.type === 'Summon') headers.push({ text: 'Саммон' }, { text: 'Здоровье саммона', num: true }, { text: 'Урон саммона', num: true }, { text: 'Саммон раз в, с', num: true });
		if (tower.type === 'Attack') headers.push({ text: 'Урон', num: true }, { text: 'Радиус', num: true }, { text: 'Перезарядка, с', num: true });
		if (tower.type !== 'Summon') {
			// у денежной башни радиус - зона установки
			if (tower.type === 'Money') headers.push({ text: 'Радиус', num: true });
		} else {
			headers.push({ text: 'Радиус', num: true });
		}

		const rows = tower.levels.map((l) => {
			const cells = [String(l.level), number(l.price)];
			if (tower.type === 'Money') cells.push(number(l.money));
			if (tower.type === 'Summon') cells.push(esc(l.summon || '—'), number(l.summonHealth), number(l.damage), number(l.cool));
			if (tower.type === 'Attack') cells.push(number(l.damage), number(l.range), number(l.cool));
			if (tower.type === 'Money' || tower.type === 'Summon') cells.push(number(l.range));
			return { cells };
		});

		const chips = [
			`Тип: ${TOWER_TYPES[tower.type] || esc(tower.type)}`,
			`Лимит в матче: ${number(tower.limit)}`,
			`Получить: ${shopText(tower)}`,
		];

		const head = el('div', 'tower-head', `${tower.img ? `<img class="thumb big" src="${esc(tower.img)}" alt="">` : ''}<h3>${esc(tower.name)}${tower.soon ? '<span class="badge danger">скоро в магазине</span>' : ''}${tower.unbalanced ? '<span class="badge danger">не сбалансирована</span>' : ''}</h3>`);
		const chipRow = el('div', 'chips', chips.map((c) => `<span class="chip">${c}</span>`).join(''));
		const wrap = el('div', 'table-scroll');
		const t = el('table');
		wrap.appendChild(t);
		table(t, headers, rows);

		const notes = [];
		const last = tower.levels[tower.levels.length - 1];
		if (last && last.abilityDamage) {
			notes.push(`Способность на ${last.level} уровне: ${number(last.abilityDamage)} урона, перезарядка ${number(last.abilityReload)} с. Кнопка есть на карточке башни в окне башен, перезарядка у каждой башни своя.`);
		}
		if (tower.type === 'Summon') {
			notes.push('Собственной атаки нет и кнопки призыва тоже: башня сама раз в несколько секунд выпускает саммона своего уровня у базы, в конце пути. Саммон идёт навстречу мобам, к началу карты, проходит сквозь мобов и один раз бьёт каждого, до кого дотянулся. Таймер каждой башни свой, прокачка его не сбрасывает.');
			const boosts = tower.levels.filter((l) => l.boostSpeed);
			if (boosts.length) {
				notes.push('С 1 уровня командир постоянно слабо ускоряет атаку башен рядом с собой: ' + boosts.map((l) => `${l.level} ур. — на ${Math.round(l.boostSpeed * 100)}% быстрее в радиусе ${l.boostRadius}`).join('; ') + '. Бусты нескольких командиров не складываются, действует сильнейший.');
				notes.push('Кнопка «Ability» на карточке башни: на время сильно ускоряет атаку всех башен в том же радиусе. ' + boosts.filter((l) => l.abilityBoost).map((l) => `${l.level} ур. — +${Math.round(l.abilityBoost * 100)}% на ${l.abilityDuration} с, перезарядка ${l.abilityReload} с`).join('; ') + '. Над ускоренными башнями висит значок ⚡, во время абилки он яркий.');
			}
		}
		for (const note of tower.notes || []) notes.push(note);
		if (hasDamage && tower.type === 'Attack') {
			notes.push('Невидимых мобов видят башни от 2 уровня.');
		}

		view.replaceChildren(head, chipRow, wrap, ...notes.map((n) => el('p', 'muted', esc(n))));
	}

	function renderTowers() {
		const tabs = $('tower-tabs');
		const towers = data.towers;
		const buttons = towers.map((tower, index) => {
			const b = el('button', 'tab', esc(tower.name));
			b.type = 'button';
			b.setAttribute('role', 'tab');
			b.addEventListener('click', () => select(index));
			return b;
		});
		tabs.replaceChildren(...buttons);

		function select(index) {
			buttons.forEach((b, i) => b.setAttribute('aria-selected', String(i === index)));
			renderTower(towers[index]);
		}
		select(0);
	}

	// --- Мобы ---
	function renderMonsters() {
		// { Easy: [16, 19] } -> "Easy (волны 16, 19)"; в каждом режиме роль своя.
		const byMode = (map) => Object.entries(map || {})
			.map(([mode, waves]) => `${esc(mode)} (${waves.length > 1 ? 'волны' : 'волна'} ${waves.join(', ')})`)
			.join('; ');

		const rows = data.monsters.map((m) => {
			const tags = [];
			if (m.bossIn) tags.push('<span class="badge danger">босс</span>');
			if (m.invisible) tags.push('<span class="badge">невидимый</span>');
			if (m.newYear) tags.push('<span class="badge gold">новогодний</span><span class="badge danger">не сбалансирован</span>');
			if (m.isNew) tags.push('<span class="badge gold">новый</span>');
			if (m.unused) tags.push('<span class="badge">нет в волнах</span>');
			const minions = [
				m.minions ? m.minions.map((x) => `${x.amount} × ${esc(x.name)} каждые ${x.interval} с`).join(', ') : '',
				m.ability ? esc(m.ability) : '',
				m.minionChance ? `Новогодний моб: выходит вместо крипа босса с шансом ${m.minionChance}%.` : '',
				m.unbalancedNote ? esc(m.unbalancedNote) : '',
				m.points ? `За убийство каждый игрок получает ${m.points} новогодних конфет.` : '',
			].filter(Boolean).join('<br>');
			return {
				cells: [
					`<div class="who">${m.img ? `<img class="thumb" src="${esc(m.img)}" alt="" loading="lazy">` : ''}<div><b>${esc(m.name)}</b> ${tags.join('')}</div></div>`,
					number(m.health) + Object.entries(m.modeHealth || {}).map(([mode, hp]) => `<br><small>в ${esc(mode)}: ${number(hp)}</small>`).join(''),
					number(m.speed),
					m.bossIn ? byMode(m.bossIn) : '—',
					m.normalIn ? byMode(m.normalIn) : '—',
					minions || '—',
				],
			};
		});
		table($('monsters-table'), [
			{ text: 'Моб' },
			{ text: 'Здоровье', num: true },
			{ text: 'Скорость', num: true },
			{ text: 'Босс в режимах' },
			{ text: 'Обычный моб в режимах' },
			{ text: 'Приспешники и способности' },
		], rows);
	}

	// --- Плашка "следующее обновление" (data.nextUpdate = "ГГГГ-ММ-ДД"); после даты скрывается ---
	function renderAnnounce() {
		const box = $('announce');
		if (!data.nextUpdate) return;
		const [year, month, day] = data.nextUpdate.split('-').map(Number);
		const date = new Date(year, month - 1, day);
		const today = new Date();
		const daysLeft = Math.round((date - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
		if (daysLeft < 0) return;

		const dateText = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
		const left = daysLeft === 0 ? 'сегодня' : `через ${daysLeft} ${plural(daysLeft, 'день', 'дня', 'дней')}`;
		box.innerHTML = `Следующее обновление — ${esc(dateText)}<small>(${left})</small>`;
		box.hidden = false;
	}

	// 1 день, 2 дня, 5 дней
	function plural(n, one, few, many) {
		const mod10 = n % 10, mod100 = n % 100;
		if (mod10 === 1 && mod100 !== 11) return one;
		if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
		return many;
	}

	// --- В работе ---
	function renderWip() {
		const cards = (data.wip || []).map((item) => el('div', 'card',
			`<h3>${esc(item.title)}<span class="badge${item.kind ? ' ' + item.kind : ''}">${esc(item.status)}</span></h3><p>${esc(item.text)}</p>`));
		$('wip-cards').replaceChildren(...cards);
	}

	// --- Дата последнего обновления сайта (data.lastUpdate = "ГГГГ-ММ-ДД"; правится при каждом обновлении) ---
	function renderLastUpdate() {
		if (!data.lastUpdate) return;
		const [year, month, day] = data.lastUpdate.split('-').map(Number);
		const text = new Date(year, month - 1, day).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
		const box = $('last-update');
		box.textContent = `Сайт обновлён: ${text}`;
		box.hidden = false;
	}

	renderLastUpdate();
	renderAnnounce();
	renderFacts();
	renderModes();
	renderMaps();
	renderWaves();
	renderTowers();
	renderMonsters();
	renderWip();
})();
