// Tests of file-link.mjs.
import { default as test } from "node:test";
import { createHash, createHmac } from "node:crypto";
import { default as assert } from "node:assert/strict";
import { linkWithKey } from "./service-request.mjs";
import { largestUpload } from "./file-link.mjs";
import { default as http } from "node:http";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { presignedAddress } from "./sign-request.mjs";
const secret = "made-up/secret+0123456789";
const token = "made-up-token-0123456789";
const id = "0123456789abcdef0123456789abcdef";
const account = "fedcba9876543210fedcba9876543210";
const at = Date.UTC(2026, 11, 27, 9, 30);
const entry = (name, values) => ({ name, values: Object.entries(values).map(([name2, value]) => ({ name: name2, value })) });
const pair = { "Access Key ID": id, "Secret Access Key": secret };
const aws = entry("AWS: backup", { "Access Key ID": "AKIAMADEUP", "Secret Access Key": secret });
const cloudflare = entry("Cloudflare", { "Account ID": account, "API token": token, ...pair });
const r2 = `https://${account}.r2.cloudflarestorage.com`;
const s3 = "https://s3.eu-west-1.amazonaws.com/my-bucket";
const never = () => assert.fail("nothing is sent for a link");
const make = (one, asked, options = {}) => linkWithKey(one, { action: "download", ...asked }, { send: never, now: () => at, ...options });
const no = (one, asked, message) => assert.rejects(make(one, asked), (error) => {
  assert.equal(error.code, "item_refused");
  assert.match(error.message, message);
  for (const text of [secret, token, "X-Amz-Signature"]) assert.ok(!error.message.includes(text));
  return true;
});
test("a link is signed as in the example of AWS's S3 guide", () => {
  const link = presignedAddress({ url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"), method: "GET", seconds: 86400 }, { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" }, { region: "us-east-1", service: "s3" }, Date.UTC(2013, 4, 24));
  assert.equal(link.href, "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
});
async function storage(t, secrets) {
  const files = /* @__PURE__ */ new Map(), clock = { now: at }, hmac = (key, text) => createHmac("sha256", key).update(text).digest();
  const server = http.createServer(async (request, response) => {
    const parts = [];
    for await (const part of request) parts.push(part);
    const body = Buffer.concat(parts), [path, query = ""] = request.url.split("?"), pairs = query.split("&").map((text2) => text2.split("=")), given = Object.fromEntries(pairs.map(([name, value]) => [name, decodeURIComponent(value ?? "")])), end = (status, text2 = "") => {
      response.writeHead(status);
      response.end(text2);
    };
    const [key, day, region, service, last] = (given["X-Amz-Credential"] ?? "").split("/"), names = (given["X-Amz-SignedHeaders"] ?? "").split(";");
    if (Object.keys(request.headers).some((name) => name.startsWith("x-amz-") && !names.includes(name))) return end(403, "HeadersNotSigned");
    const began = Date.parse((given["X-Amz-Date"] ?? "").replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z"));
    if (!(clock.now <= began + Number(given["X-Amz-Expires"]) * 1e3)) return end(403, "Expired");
    const canonical = [request.method, path, pairs.filter(([name]) => name !== "X-Amz-Signature").map((pair2) => pair2.join("=")).sort().join("&"), ...names.map((name) => name + ":" + (request.headers[name] ?? "").trim()), "", names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
    const text = ["AWS4-HMAC-SHA256", given["X-Amz-Date"], [day, region, service, last].join("/"), createHash("sha256").update(canonical).digest("hex")].join("\n");
    const signature = createHmac("sha256", [day, region, service, last].reduce(hmac, "AWS4" + secrets[key])).update(text).digest("hex");
    if (signature !== given["X-Amz-Signature"]) return end(403, "SignatureDoesNotMatch");
    const place = request.headers.host + decodeURIComponent(path) + (given.partNumber ? "#" + given.partNumber : "");
    if (request.method === "PUT") {
      files.set(place, { body, type: request.headers["content-type"] });
      return end(200);
    }
    return files.has(place) ? end(200, files.get(place).body) : end(404);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const send = (method, link, headers = {}, body) => new Promise((resolve, reject) => {
    const url = new URL(link), request = http.request({ host: "127.0.0.1", port: server.address().port, method, path: url.pathname + url.search, headers: { host: url.host, ...headers } }, (response) => {
      const parts = [];
      response.on("data", (part) => parts.push(part));
      response.on("end", () => resolve({ status: response.statusCode, body: Buffer.concat(parts) }));
    });
    request.on("error", reject);
    request.end(body);
  });
  return { files, clock, send, port: server.address().port };
}
const strange = ["a.png", "photos/été 2026/b c+d&e=f#1?x=%20.png", "{{Account ID}}/100%.zip", "a//b", "日本 🙂.bin", "q'()*!~$,;:@[]\\^`|\".bin", "..a/b..", "%2e%2e/x"];
test("a stand-in for the storage takes each link, whatever the file is called, and gives the same bytes back", async (t) => {
  const f = await storage(t, { AKIAMADEUP: secret, [id]: secret }), body = Buffer.from([0, 255, 137, 80, 78, 71, 13, 10, 26, 10]);
  for (const [one, url] of [[aws, s3], [aws, "https://my.bucket.s3.eu-west-1.amazonaws.com/"], [cloudflare, "https://{{Account ID}}.r2.cloudflarestorage.com/my-bucket"], [cloudflare, `https://my-bucket.${account}.eu.r2.cloudflarestorage.com`]]) for (const file of strange) {
    const up = await make(one, { url, file, action: "upload", bytes: body.length, type: "image/png" }), down = await make(one, { url, file });
    assert.deepEqual([up.method, up.headers, up.validUntil, down.method, down.headers], ["PUT", { "content-type": "image/png", "content-length": "10" }, "2026-12-27T09:40:00.000Z", "GET", void 0]);
    for (const { link } of [up, down]) assert.ok(!link.includes(secret) && !link.includes(encodeURIComponent(secret)) && !link.includes(token));
    assert.equal((await f.send("PUT", up.link, up.headers, body)).status, 200, file);
    const place = new URL(url.replace("{{Account ID}}", account));
    assert.ok(f.files.has(place.host + place.pathname.replace(/\/$/, "") + "/" + file), file);
    const got = await f.send("GET", down.link);
    assert.equal(got.status, 200, file);
    assert.deepEqual(got.body, body);
  }
});
test("curl takes a link as the answer describes it", async (t) => {
  const run = promisify(execFile);
  try {
    await run("curl", ["--version"]);
  } catch {
    return t.skip("no curl here");
  }
  const f = await storage(t, { AKIAMADEUP: secret }), folder = await mkdtemp(join(tmpdir(), "passli-link-"));
  t.after(() => rm(folder, { recursive: true }));
  const from = join(folder, "from"), to = join(folder, "to"), body = Buffer.from([0, 1, 2, 255, 13, 10]), file = strange[1], curl = (link, ...more) => run("curl", ["--silent", "--fail", "--connect-to", `::127.0.0.1:${f.port}`, ...more, link.replace("https:", "http:")]);
  await writeFile(from, body);
  const up = await make(aws, { url: s3, file, action: "upload", bytes: body.length, type: "image/png" }), part = await make(aws, { url: s3, file, action: "upload", bytes: body.length, part: { uploadId: "u", number: 1 } });
  assert.match(up.next, /--upload-file FILE -H "Content-Type: image\/png" "LINK"/);
  await curl(up.link, "--upload-file", from, "-H", "Content-Type: image/png");
  assert.doesNotMatch(part.next, /-H/);
  await curl(part.link, "--upload-file", from);
  await curl((await make(aws, { url: s3, file })).link, "--output", to);
  assert.deepEqual(await readFile(to), body);
  await assert.rejects(curl(up.link, "--upload-file", from), "without the type");
});
test("a link is for nothing else: not another action, file, size or type, not a list, and not later", async (t) => {
  const f = await storage(t, { AKIAMADEUP: secret }), body = Buffer.from("12345"), up = await make(aws, { url: s3, file: "a/b.bin", action: "upload", bytes: 5 }), down = await make(aws, { url: s3, file: "a/b.bin" }), status = async (...asked) => (await f.send(...asked)).status;
  assert.equal(up.headers["content-type"], "application/octet-stream");
  assert.equal(await status("PUT", up.link, up.headers, body), 200);
  assert.equal(await status("GET", up.link), 403);
  assert.equal(await status("DELETE", up.link, up.headers, body), 403);
  for (const method of ["PUT", "DELETE", "HEAD", "POST"]) assert.equal(await status(method, down.link), 403, method);
  assert.equal(await status("PUT", up.link, { ...up.headers, "content-length": "6" }, "123456"), 403);
  assert.equal(await status("PUT", up.link, { ...up.headers, "content-type": "text/html" }, body), 403);
  assert.equal(await status("PUT", up.link, { ...up.headers, "x-amz-copy-source": "/my-bucket/other" }, body), 403);
  for (const changed of [down.link.replace("b.bin", "c.bin"), down.link.replace("/a/b.bin", ""), down.link + "&acl=", down.link.replace("Expires=600", "Expires=6000")]) assert.equal(await status("GET", changed), 403, changed);
  f.clock.now = at + 6e5;
  assert.equal(await status("GET", down.link), 200);
  f.clock.now += 1e3;
  assert.equal(await status("GET", down.link), 403);
  assert.equal(await status("PUT", up.link, up.headers, body), 403);
});
test("a part of a multipart upload has its own link", async (t) => {
  const f = await storage(t, { AKIAMADEUP: secret }), part = { uploadId: "made/up+id=.x y", number: 7 }, { link, headers, next } = await make(aws, { url: s3, file: "big.zip", action: "upload", bytes: 3, part });
  assert.deepEqual(headers, { "content-length": "3" });
  assert.match(next, /ETag/);
  assert.equal(new URL(link).searchParams.get("uploadId"), part.uploadId);
  assert.equal((await f.send("PUT", link, headers, "abc")).status, 200);
  assert.equal((await f.send("PUT", link.replace("partNumber=7", "partNumber=8"), headers, "abc")).status, 403);
  await no(aws, { url: s3, file: "big.zip", action: "upload", bytes: 3, type: "x/y", part }, /Leave type out/);
  await no(aws, { url: s3, file: "big.zip", part }, /download takes no/);
});
test("what is not one file in one bucket gets no link, before anything is signed", async () => {
  const file = "a.png", notBucket = /one bucket and nothing more/;
  for (const url of ["https://s3.eu-west-1.amazonaws.com/", "https://s3.eu-west-1.amazonaws.com//my-bucket", "https://s3.eu-west-1.amazonaws.com/my-bucket/folder", "https://b1.s3.eu-west-1.amazonaws.com/folder", s3 + "?uploads", s3 + "#x", s3 + "?", "https://123456789012.s3-control.us-east-1.amazonaws.com/", "https://123456789012.s3-control.us-east-1.amazonaws.com/v20180820", "https://s3-control.us-east-1.amazonaws.com/my-bucket", "https://my-bucket.s3-website-us-east-1.amazonaws.com", "https://b--usw2-az1--x-s3.s3express-usw2-az1.us-west-2.amazonaws.com", "https://sts.amazonaws.com/my-bucket", "https://iam.amazonaws.com/my-bucket", "https://s3tables.us-east-1.amazonaws.com/my-bucket"]) await no(aws, { url, file }, notBucket);
  await no(aws, { url: "https://dynamodb.us-east-1.amazonaws.com/my-bucket", file, sign: "us-east-1/s3" }, notBucket);
  await no(aws, { url: s3, file, sign: "us-east-1/iam" }, notBucket);
  for (const url of [r2, r2 + "/b1/x", "https://b1.x.r2.cloudflarestorage.com"]) await no(cloudflare, { url, file }, notBucket);
  for (const url of ["https://api.cloudflare.com/client/v4"]) await no(cloudflare, { url, file }, /only for files in S3 storage/);
  await no(entry("GitHub", { "API token": token }), { url: "https://api.github.com/user", file }, /only for files in S3 storage/);
  for (const url of ["https://evil.example/my-bucket", "http://s3.amazonaws.com/my-bucket"]) await no(aws, { url, file }, /goes only to/);
  await no(aws, { url: "https://x.mrap.accesspoint.s3-global.amazonaws.com/", file }, /Version 4A/);
  for (const wrong of ["/a", "a/", "/", "a/../b", "..", "./a", "a/."]) await no(aws, { url: s3, file: wrong }, /slash at its start or end|\. or \.\./);
  await no(aws, { url: s3, file: "a\nb" }, /characters/);
  await no(aws, { url: s3, file: "\uD800" }, /characters/);
  await no(aws, { url: s3, file: "é".repeat(513) }, /1,024/);
  await no(aws, { url: s3, file, action: "upload" }, /Give bytes/);
  await no(aws, { url: s3, file, bytes: 1 }, /download takes no/);
  await no(aws, { url: s3, file, action: "upload", bytes: largestUpload + 1 }, /multipart/);
  assert.ok(await make(aws, { url: s3, file, action: "upload", bytes: largestUpload }));
  await no(aws, { url: s3, file, action: "upload", bytes: 1, type: "a/b\r\nx: y" }, /content type/);
  await no(aws, { url: s3, file, action: "upload", bytes: 1, type: 'text/plain; charset="utf-8"' }, /content type/);
  assert.ok(await make(aws, { url: s3, file, action: "upload", bytes: 1, type: "text/plain; charset=utf-8" }));
});
test("region, other S3 storage and a storage address with a path", async () => {
  const scope = async (one, url, sign) => /X-Amz-Credential=[^&]+?%2F\d{8}%2F(.+?)%2Faws4_request/.exec((await make(one, { url, file: "x", sign })).link)[1].replace("%2F", "/");
  assert.equal(await scope(aws, s3), "eu-west-1/s3");
  assert.equal(await scope(cloudflare, r2 + "/my-bucket"), "auto/s3");
  assert.equal(await scope(aws, "https://my-bucket.s3-accelerate.amazonaws.com", "us-west-2/s3"), "us-west-2/s3");
  assert.equal(await scope(aws, "https://name-123456789012.s3-accesspoint.eu-west-1.amazonaws.com"), "eu-west-1/s3");
  assert.equal(await scope(entry("AWS", { ...pair, Region: "ap-south-1" }), "https://my-bucket.s3.amazonaws.com"), "ap-south-1/s3");
  const b2 = entry("Backblaze", { ...pair, "S3 endpoint": "s3.us-west-004.backblazeb2.com" });
  assert.equal(await scope(b2, "https://s3.us-west-004.backblazeb2.com/my-bucket"), "us-west-004/s3");
  assert.equal(await scope(b2, "https://my-bucket.s3.us-west-004.backblazeb2.com"), "us-west-004/s3");
  const path = entry("Mine", { ...pair, "S3 endpoint": "https://files.example/storage/v1/s3/" });
  assert.match((await make(path, { url: "{{S3 endpoint}}/my-bucket", file: "x y" })).link, /^https:\/\/files\.example\/storage\/v1\/s3\/my-bucket\/x%20y\?X-Amz-/);
  await no(path, { url: "https://files.example/storage", file: "v1/s3/my-bucket" }, /one bucket/);
  await no(path, { url: "{{S3 endpoint}}", file: "my-bucket" }, /one bucket/);
  const both = entry("Supabase", { ...pair, URL: "https://ref.files.example", "S3 endpoint": "https://ref.files.example/storage/v1/s3" });
  assert.ok(await make(both, { url: "{{S3 endpoint}}/my-bucket", file: "x" }));
  for (const [url, file] of [["https://ref.files.example/storage", "v1/s3/my-bucket"], ["https://abc.ref.files.example", "storage/v1/s3/my-bucket"]]) for (const more of [{}, { action: "upload", bytes: 0 }]) await no(both, { url, file, ...more }, /one bucket/);
  await no(entry("Supabase", { ...pair, URL: "https://ref.files.example", "S3 endpoint": "https://ref.files.example:x/storage/v1/s3" }), { url: "https://ref.files.example/storage", file: "v1/s3/my-bucket" }, /one bucket|only for files/);
  const broad = entry("Mine", { ...pair, "S3 endpoint": "files.example" });
  for (const url of ["https://s3.files.example", "https://s3.eu.files.example"]) await no(broad, { url, file: "my-bucket" }, /one bucket/);
  assert.ok(await make(broad, { url: "https://my-bucket.files.example", file: "x" }));
  assert.match(await scope(entry("Mine", { ...pair, URL: "https://files.example", Region: "home-1" }), "https://files.example/my-bucket"), /home-1/);
});
test("without saved S3 keys the link follows from the Cloudflare token, which only Cloudflare gets", async () => {
  const seen = [], send = async (request) => {
    seen.push(request.url.href);
    return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ result: { id } })) };
  }, asked = { url: r2 + "/my-bucket", file: "x" };
  const { link } = await make(entry("Cloudflare", { "API token": token }), asked, { send }), worked = createHash("sha256").update(token).digest("hex");
  assert.deepEqual(seen, ["https://api.cloudflare.com/client/v4/user/tokens/verify"]);
  assert.equal(link, (await make(entry("Cloudflare", { "Access Key ID": id, "Secret Access Key": worked }), asked)).link);
  assert.ok(!link.includes(worked));
});
