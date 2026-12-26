global.extension = { skeleton: { rendered: {} } };

require('../../menu/functions.js');

// how the browser measures a storage.sync item
const itemBytes = (key, value) => Buffer.byteLength(key + JSON.stringify(value));

describe('Browser account sync', () => {
	let stored, modals;

	const confirm = () => modals.shift().buttons.ok.on.click.call({ modalProvider: { close: jest.fn() } });

	beforeEach(() => {
		stored = {};
		modals = [];
		jest.spyOn(console, 'error').mockImplementation(() => {});
		global.satus = {
			render: modal => modals.push(modal),
			storage: { data: {}, set: jest.fn() }
		};
		global.chrome = {
			runtime: {},
			storage: {
				sync: {
					get: (keys, callback) => callback({ ...stored }),
					remove: keys => keys.forEach(key => delete stored[key]),
					set: (items, callback) => {
						const total = Object.entries({ ...stored, ...items }).map(([key, value]) => itemBytes(key, value));
						if (total.some(bytes => bytes > 8192) || total.reduce((a, b) => a + b, 0) > 102400) {
							chrome.runtime.lastError = { message: 'quota exceeded' };
						} else {
							Object.assign(stored, items);
						}
						callback();
						delete chrome.runtime.lastError;
					}
				}
			}
		};
	});

	afterEach(() => jest.restoreAllMocks());

	const push = data => {
		satus.storage.data = data;
		extension.pushSettings();
		confirm();
		return modals.shift().content;
	};

	const pull = () => {
		extension.pullSettings();
		confirm();
		return modals.shift().content;
	};

	test('small settings keep the original format', () => {
		expect(push({ theme: 'dark' })).toBe('syncPushDone');
		expect(stored).toEqual({ settings: '{"theme":"dark"}' });
	});

	test('settings over the item limit can be pushed and pulled', () => {
		const list = '"é日😀\\'.repeat(3000);

		expect(push({ theme: 'dark', list })).toBe('syncPushDone');
		expect(stored.settings_count).toBeGreaterThan(1);
		expect(pull()).toBe('syncPullDone');
		expect(satus.storage.set).toHaveBeenCalledWith('theme', 'dark');
		expect(satus.storage.set).toHaveBeenCalledWith('list', list);
	});

	test('a smaller push removes the leftover items', () => {
		push({ list: 'a'.repeat(30000) });
		push({ theme: 'dark' });
		expect(stored).toEqual({ settings: '{"theme":"dark"}' });
	});

	test('a rejected push is reported and keeps the previous one', () => {
		push({ theme: 'dark' });
		expect(push({ list: 'a'.repeat(150000) })).toBe('syncPushFailed');
		expect(stored).toEqual({ settings: '{"theme":"dark"}' });
	});

	test('pulling without pushed settings is reported', () => {
		expect(pull()).toBe('syncPullFailed');
		expect(satus.storage.set).not.toHaveBeenCalled();
	});

	test('incomplete settings are not applied', () => {
		push({ list: 'a'.repeat(30000) });
		delete stored.settings_2;
		expect(pull()).toBe('syncPullFailed');
		expect(satus.storage.set).not.toHaveBeenCalled();
	});
});
