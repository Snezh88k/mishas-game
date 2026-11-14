// Собирает данные внутриигрового справочника (лобби) из website/data.js.
// Запуск из папки website:  node tools/build-guide.js
// Результат: ../ReplicatedStorage/GuideData.luau (корень проекта = place лобби).
// Источник правды один - data.js: правите там (или выгружаете заново), затем
// запускаете этот скрипт, и сайт и справочник в лобби показывают одни и те же цифры.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dataFile = path.join(__dirname, '..', 'data.js');
const outFile = path.join(__dirname, '..', '..', 'ReplicatedStorage', 'GuideData.luau');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(dataFile, 'utf8'), sandbox);
const data = sandbox.window.GAME_DATA;
if (!data) throw new Error('В data.js нет window.GAME_DATA');

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const LUAU_KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'continue']);

function str(value) {
	return JSON.stringify(value);
}

function serialize(value, indent) {
	const pad = '\t'.repeat(indent + 1);
	const end = '\t'.repeat(indent);

	if (value === null || value === undefined) return 'nil';
	if (typeof value === 'string') return str(value);
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);

	if (Array.isArray(value)) {
		if (value.length === 0) return '{}';
		const simple = value.every((v) => typeof v !== 'object' || v === null);
		if (simple && value.length <= 8) {
			return '{ ' + value.map((v) => serialize(v, indent)).join(', ') + ' }';
		}
		return '{\n' + value.map((v) => pad + serialize(v, indent + 1) + ',').join('\n') + '\n' + end + '}';
	}

	const entries = Object.entries(value).filter(([, v]) => v !== undefined && v !== null);
	if (entries.length === 0) return '{}';
	const lines = entries.map(([key, v]) => {
		const name = IDENT.test(key) && !LUAU_KEYWORDS.has(key) ? key : '[' + str(key) + ']';
		return pad + name + ' = ' + serialize(v, indent + 1) + ',';
	});
	return '{\n' + lines.join('\n') + '\n' + end + '}';
}

const header = [
	'-- СГЕНЕРИРОВАНО: website/tools/build-guide.js из website/data.js. Руками не править -',
	'-- правка потеряется при следующей сборке. Данные внутриигрового справочника',
	'-- (StarterPlayerScripts/GuideTablet.local.luau): режимы, сложности, башни, мобы.',
	'',
].join('\n');

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, header + 'return ' + serialize(data, 0) + '\n', 'utf8');
console.log('Записано: ' + path.relative(process.cwd(), outFile));
