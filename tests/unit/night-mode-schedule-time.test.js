const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Returns the source of `signature = function (...) { ... };`, found by
// matching braces from the function's opening brace, so it does not depend
// on how the body is formatted. The functions read here have no braces
// inside strings, comments or regular expressions.
function extractFunction (source, signature) {
	const start = source.indexOf(signature);
	const open = start < 0 ? -1 : source.indexOf('{', start);

	if (open < 0) {
		throw new Error(signature + ' was not found');
	}

	let depth = 0;

	for (let i = open; i < source.length; i++) {
		if (source[i] === '{') {
			depth++;
		} else if (source[i] === '}') {
			depth--;

			if (depth === 0) {
				return source.slice(start, i + 1) + ';';
			}
		}
	}

	throw new Error(signature + ' has no closing brace');
}

function timeOptions (hour12) {
	const source = fs.readFileSync(path.join(__dirname, '../../menu/satus.js'), 'utf8');
	let options;
	const context = {
		satus: {
			components: {
				select: (component, skeleton) => {
					options = skeleton.options;
				}
			},
			isFunction: target => typeof target === 'function'
		}
	};

	vm.createContext(context);
	vm.runInContext(extractFunction(source, 'satus.components.time = function'), context);
	context.satus.components.time({classList: {add: () => {}}}, {hour12: () => hour12});

	return options;
}

function scheduleAt (hour, from, to) {
	const source = fs.readFileSync(
		path.join(__dirname, '../../js&css/extension/www.youtube.com/night-mode/night-mode.js'),
		'utf8'
	);
	const storage = {
		schedule: 'sunset_to_sunrise',
		schedule_time_from: from,
		schedule_time_to: to
	};
	const context = {
		// Intentionally minimal: schedule() only calls new Date().getHours().
		// Extend this stub if schedule() starts using other Date methods.
		Date: class {
			getHours () {
				return hour;
			}
		},
		Number,
		extension: {
			features: {},
			storage: {get: key => storage[key]}
		}
	};

	vm.createContext(context);
	vm.runInContext(extractFunction(source, 'extension.features.schedule = function'), context);

	return context.extension.features.schedule();
}

const HOURS_24 = Array.from({length: 24}, (_, i) => String(i).padStart(2, '0') + ':00');

describe('Night mode schedule time picker', () => {
	test('stores 24-hour values in 24-hour mode', () => {
		const options = timeOptions(false);

		expect(options.map(option => option.value)).toEqual(HOURS_24);
		expect(options.map(option => option.text)).toEqual(HOURS_24);
	});

	test('stores the same 24-hour values in 12-hour mode', () => {
		const options = timeOptions(true);

		expect(options.map(option => option.value)).toEqual(HOURS_24);
	});

	test('labels midnight, noon and afternoon hours correctly in 12-hour mode', () => {
		const labels = Object.fromEntries(timeOptions(true).map(option => [option.value, option.text]));

		expect(labels['00:00']).toBe('12:00 am');
		expect(labels['01:00']).toBe('01:00 am');
		expect(labels['11:00']).toBe('11:00 am');
		expect(labels['12:00']).toBe('12:00 pm');
		expect(labels['13:00']).toBe('01:00 pm');
		expect(labels['19:00']).toBe('07:00 pm');
		expect(labels['23:00']).toBe('11:00 pm');
	});

	test('a 7 pm to 11 pm schedule picked in 12-hour mode is active only in the evening', () => {
		const values = Object.fromEntries(timeOptions(true).map(option => [option.text, option.value]));
		const from = values['07:00 pm'];
		const to = values['11:00 pm'];

		expect(scheduleAt(3, from, to)).toBe(false);
		expect(scheduleAt(12, from, to)).toBe(false);
		expect(scheduleAt(20, from, to)).toBe(true);
	});

	test('a 7 pm to 11 pm schedule starts at 7 pm and ends at 11 pm', () => {
		const values = Object.fromEntries(timeOptions(true).map(option => [option.text, option.value]));
		const from = values['07:00 pm'];
		const to = values['11:00 pm'];

		// The start hour is included and the end hour is not.
		expect(scheduleAt(18, from, to)).toBe(false);
		expect(scheduleAt(19, from, to)).toBe(true);
		expect(scheduleAt(22, from, to)).toBe(true);
		expect(scheduleAt(23, from, to)).toBe(false);
	});
});
