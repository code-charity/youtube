// Test for playlist "Up next autoplay" off: pause near the end of a playlist video

const fs = require("fs");
const path = require("path");

describe("Playlist end pause (up next autoplay off)", () => {
	let shouldStop;

	beforeAll(() => {
		const initPath = path.join(__dirname, "../../js&css/extension/init.js");
		const source = fs.readFileSync(initPath, "utf8");
		const match = source.match(
			/extension\.shouldStopAtPlaylistEnd = function[\s\S]*?\n};/,
		);
		expect(match).not.toBeNull();

		const extension = {};
		new Function("extension", match[0])(extension);
		shouldStop = extension.shouldStopAtPlaylistEnd;
	});

	function fakeVideo(duration, currentTime) {
		return { duration, currentTime, pause: jest.fn() };
	}

	// Mirrors the timeupdate handler in init.js
	function runCheck(video, url, upNextOff) {
		if (shouldStop(video, url, upNextOff)) video.pause();
	}

	const playlistUrl = "https://www.youtube.com/watch?v=abc&list=PLtest123";

	test("autoplay on: does not pause near the end", () => {
		const video = fakeVideo(100, 98);
		runCheck(video, playlistUrl, false);
		expect(video.pause).not.toHaveBeenCalled();
	});

	test("autoplay off, near the end: pauses", () => {
		const video = fakeVideo(100, 98);
		runCheck(video, playlistUrl, true);
		expect(video.pause).toHaveBeenCalledTimes(1);
	});

	test("autoplay off, far from the end: does not pause", () => {
		const video = fakeVideo(100, 50);
		runCheck(video, playlistUrl, true);
		expect(video.pause).not.toHaveBeenCalled();
	});

	test("Watch Later (WL) pauses near the end", () => {
		expect(
			shouldStop(
				fakeVideo(100, 98),
				"https://www.youtube.com/watch?v=abc&list=WL",
				true,
			),
		).toBe(true);
	});

	test("Mixes and auto-generated lists are skipped", () => {
		const video = fakeVideo(100, 98);
		expect(
			shouldStop(video, "https://www.youtube.com/watch?v=abc&list=RD", true),
		).toBe(false);
		expect(
			shouldStop(
				video,
				"https://www.youtube.com/watch?v=abc&list=RDF33o_AOyCPk",
				true,
			),
		).toBe(false);
		expect(
			shouldStop(
				video,
				"https://www.youtube.com/watch?v=abc&list=RDAMVMabc",
				true,
			),
		).toBe(false);
		expect(
			shouldStop(
				video,
				"https://www.youtube.com/watch?v=abc&list=OLAK5uy_abc",
				true,
			),
		).toBe(false);
	});

	test("no list parameter: does not pause", () => {
		expect(
			shouldStop(fakeVideo(100, 98), "https://www.youtube.com/watch?v=abc", true),
		).toBe(false);
	});

	test("similar parameter names do not count as a playlist", () => {
		const video = fakeVideo(100, 98);
		expect(
			shouldStop(video, "https://www.youtube.com/watch?v=abc&relist=PLx", true),
		).toBe(false);
		expect(
			shouldStop(video, "https://www.youtube.com/results?q=list=foo", true),
		).toBe(false);
	});

	test("unknown duration (still loading): does not pause", () => {
		expect(shouldStop(fakeVideo(NaN, 0), playlistUrl, true)).toBe(false);
	});
});
