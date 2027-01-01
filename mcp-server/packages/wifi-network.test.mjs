// Tests of wifi-network.mjs.
import { test } from "node:test";
import { default as assert } from "node:assert/strict";
import { readWifi, wifiJoinCode, wifiText } from "./wifi-network.mjs";
test("a network is saved as lines and read back exactly", () => {
  for (const network of [{ name: "Sample home", password: ' a:b\\;"c, ', security: "WPA/WPA2/WPA3", place: "Upstairs", more: "" }, { name: "Cafe: free", password: "", security: "None", place: "", more: "" }, { name: "x", password: "p", security: "", place: "", more: "Base station password: q\nPlace: other\n\nmy note" }]) assert.deepEqual(readWifi(wifiText(network)), network);
  assert.equal(readWifi(wifiText({ name: "a\nPassword: b" })).name, "a Password: b", "no value can add a line");
  for (const end of ["\nPlace:", "", "\nPlace: ", "\nPlace:\n", "\n"]) for (const text of ["Wi-Fi network: lake\nPassword:  fish \nSecurity: WPA2" + end]) for (const sent of [text, text.replaceAll("\n", "\r\n")]) assert.deepEqual(readWifi(sent), { name: "lake", password: " fish ", security: "WPA2", place: "", more: "" }, JSON.stringify(sent));
  for (const text of ["", "ssid lake", "Password: x", "Wi-Fi network: \nPassword: x\nSecurity: \nPlace: ", "note\nWi-Fi network: a\nPassword: b\nSecurity: c\nPlace: d"]) assert.equal(readWifi(text), null, text);
});
test("the QR code follows the format that cameras read", () => {
  assert.equal(wifiJoinCode({ name: "My;net", password: 'a:b\\c"d,e', security: "WPA2-Personal" }), 'WIFI:T:WPA;S:My\\;net;P:a\\:b\\\\c\\"d\\,e;;');
  assert.equal(wifiJoinCode({ name: "old", password: "12345", security: "WEP" }), "WIFI:T:WEP;S:old;P:12345;;");
  assert.equal(wifiJoinCode({ name: "cafe", password: "", security: "None" }), "WIFI:T:nopass;S:cafe;;");
  assert.equal(wifiJoinCode({ name: "cafe", password: "left over", security: "Open" }), "WIFI:T:nopass;S:cafe;;");
  assert.equal(wifiJoinCode({ name: "lake", password: "fish", security: "" }), "WIFI:T:WPA;S:lake;P:fish;;");
  for (const network of [{ name: "work", password: "p", security: "WPA2 Enterprise" }, { name: "", password: "p", security: "" }, { name: "home", password: "", security: "WPA/WPA2/WPA3" }]) assert.equal(wifiJoinCode(network), "");
});
