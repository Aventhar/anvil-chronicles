import { describe, expect, it } from "vitest";
import { loadSettings, setPropertyPrefix } from "../src/settings";

describe("the property prefix", () => {
	it("is anv- to start, and moves names made with it", () => {
		const data = loadSettings(null);
		expect(data.propertyPrefix).toBe("anv-");
		data.properties.date = ["anv-date", "fc-date"];
		data.properties.end = ["finished"];
		expect(setPropertyPrefix(data, "anv.")).toBeNull();
		expect(data.properties.date).toEqual(["anv.date", "anv-date", "fc-date"]);
		expect(data.properties.end).toEqual(["finished"]);
		expect(data.properties.repeat).toEqual(["anv.repeat", "anv-repeat"]);
		expect(loadSettings(JSON.parse(JSON.stringify(data)) as unknown).propertyPrefix).toBe("anv.");
		expect(setPropertyPrefix(data, "a b")).toMatch(/can't/);
	});
});
