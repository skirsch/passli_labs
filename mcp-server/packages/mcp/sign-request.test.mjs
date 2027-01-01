// Tests of sign-request.mjs.
import { default as test } from "node:test";
import { prepareRequest, requestWithKey } from "./service-request.mjs";
import { default as assert } from "node:assert/strict";
import { createHash } from "node:crypto";
import { signRequest, signedAddress, signingScope, tokenIdAddresses } from "./sign-request.mjs";
const suite = { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" };
const guide = { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" };
const signature = (headers) => /Signature=([0-9a-f]{64})$/.exec(headers.authorization)[1];
test("requests are signed as in AWS's published test suite", () => {
  const run = (path, { method = "GET", headers = {}, body } = {}) => signRequest({ url: signedAddress("https://example.amazonaws.com" + path, "service"), method, headers, body }, suite, { region: "us-east-1", service: "service" }, Date.UTC(2015, 7, 30, 12, 36));
  assert.equal(run("/").authorization, "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");
  assert.equal(signature(run("/?Param2=value2&Param1=value1")), "b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500");
});
test("S3 requests are signed as in the examples of AWS's S3 guide", () => {
  const run = (path, { method = "GET", headers = {}, body } = {}) => signature(signRequest({ url: signedAddress("https://examplebucket.s3.amazonaws.com" + path, "s3"), method, headers, body }, guide, signingScope("examplebucket.s3.amazonaws.com"), Date.UTC(2013, 4, 24)));
  assert.equal(run("/test.txt", { headers: { range: "bytes=0-9" } }), "f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  assert.equal(run("/test$file.text", { method: "PUT", headers: { date: "Fri, 24 May 2013 00:00:00 GMT", "x-amz-storage-class": "REDUCED_REDUNDANCY" }, body: Buffer.from("Welcome to Amazon S3.") }), "98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd");
  assert.equal(run("/?lifecycle"), "fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543");
  assert.equal(run("/?max-keys=2&prefix=J"), "34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7");
});
test("what is sent is what was signed, however the address was written", () => {
  const at = (url, service = "s3") => signedAddress(url, service).href.replace("https://h.example", "");
  assert.equal(at("https://h.example/a b/c+d(1)'%2Fé.txt?prefix=a/b c&acl&x=1+2"), "/a%20b/c%2Bd%281%29%27/%C3%A9.txt?acl=&prefix=a%2Fb%20c&x=1%202");
  assert.equal(at("https://h.example/a//b/"), "/a//b/");
  for (const path of ["a%2F..%2F..%2Fother/x", "a%2f.%2fb"]) assert.throws(() => at("https://h.example/bucket/" + path));
  assert.equal(at("https://h.example/..a/b.."), "/..a/b..");
  assert.equal(at("https://h.example/f/arn%3Aaws%2Fx", "lambda"), "/f/arn%3Aaws%2Fx");
  assert.equal(at(signedAddress("https://h.example/a b?z=ü&a=%2B", "s3").href), at("https://h.example/a b?z=ü&a=%2B"), "twice is the same");
  assert.throws(() => at("https://h.example/100%"));
});
test("region and service come from the address", () => {
  for (const [host, region, service] of [["s3.amazonaws.com", "us-east-1", "s3"], ["s3.eu-west-1.amazonaws.com", "eu-west-1", "s3"], ["my.bucket.s3.us-gov-west-1.amazonaws.com", "us-gov-west-1", "s3"], ["b.s3-us-west-2.amazonaws.com", "us-west-2", "s3"], ["b.s3.dualstack.ap-southeast-2.amazonaws.com", "ap-southeast-2", "s3"], ["us-east-2.s3.amazonaws.com", "us-east-1", "s3"], ["s3-fips.us-east-2.amazonaws.com", "us-east-2", "s3"], ["1.s3-control.us-east-2.amazonaws.com", "us-east-2", "s3"], ["iam.amazonaws.com", "us-east-1", "iam"], ["sts.eu-central-1.amazonaws.com", "eu-central-1", "sts"], ["ec2.cn-north-1.amazonaws.com.cn", "cn-north-1", "ec2"], ["email.us-east-1.amazonaws.com", "us-east-1", "ses"], ["bedrock-runtime.us-west-2.amazonaws.com", "us-west-2", "bedrock"], ["x1.execute-api.us-east-1.amazonaws.com", "us-east-1", "execute-api"], ["search-a.us-east-1.es.amazonaws.com", "us-east-1", "es"], ["lambda.us-east-1.api.aws", "us-east-1", "lambda"], ["constructor.us-east-1.amazonaws.com", "us-east-1", "constructor"], ["b.acc.eu.r2.cloudflarestorage.com", "auto", "s3"], ["s3.us-west-004.backblazeb2.com", "us-west-004", "s3"], ["files.example", "us-east-1", "s3"], ["iam.us-gov.amazonaws.com", "us-gov-west-1", "iam"], ["route53.amazonaws.com.cn", "cn-northwest-1", "route53"], ["route53.global.api.aws", "us-east-1", "route53"], ["iam-fips.amazonaws.com", "us-east-1", "iam"], ["metering.marketplace.us-east-1.amazonaws.com", "us-east-1", "aws-marketplace"], ["b--usw2-az1--x-s3.s3express-usw2-az1.us-west-2.amazonaws.com", "us-west-2", "s3express"], ["s3tables.us-east-1.amazonaws.com", "us-east-1", "s3tables"], ["x.us-east-1.aoss.amazonaws.com", "us-east-1", "aoss"]]) assert.deepEqual(signingScope(host), { region, service }, host);
});
const secret = "made-up/secret+0123456789";
const token = "made-up-token-0123456789";
const id = "0123456789abcdef0123456789abcdef";
const account = "fedcba9876543210fedcba9876543210";
const entry = (name, values) => ({ name, values: Object.entries(values).map(([name2, value]) => ({ name: name2, value })) });
const r2 = `https://${account}.r2.cloudflarestorage.com`;
const pair = { "Access Key ID": id, "Secret Access Key": secret };
const aws = entry("AWS: backup", { "Access Key ID": "AKIAMADEUP", "Secret Access Key": secret });
const no = (entry2, asked, message) => assert.throws(() => prepareRequest(entry2, asked), (error) => {
  assert.equal(error.code, "item_refused");
  for (const text of [secret, token]) assert.ok(!error.message.includes(text));
  assert.match(error.message, message);
  return true;
});
const unseen = (request) => {
  const said = request.url.href + JSON.stringify(request.headers) + String(request.body ?? "");
  for (const text of [secret, token, createHash("sha256").update(token).digest("hex")]) assert.ok(!said.includes(text));
};
test("saved S3 keys of a Cloudflare entry sign for its storage, and its token still goes to Cloudflare's API", () => {
  const both = entry("Cloudflare", { "Account ID": account, "API token": token, ...pair, "S3 endpoint": r2 + "/my-bucket/" });
  for (const url of [r2 + "/my-bucket/a.txt", `https://{{Account ID}}.r2.cloudflarestorage.com/my-bucket/a.txt`, "{{S3 endpoint}}/my-bucket/a.txt"]) {
    const { request } = prepareRequest(both, { url });
    assert.equal(request.url.href, r2 + "/my-bucket/a.txt");
    assert.match(request.headers.authorization, new RegExp(`Credential=${id}/\\d{8}/auto/s3/aws4_request`));
    unseen(request);
  }
  assert.equal(prepareRequest(both, { url: "https://api.cloudflare.com/client/v4/accounts" }).request.headers.authorization, "Bearer " + token);
  no(both, { url: "https://api.cloudflare.com/", headers: { Authorization: "Bearer {{Secret Access Key}}" } }, /never sent/);
  no(both, { url: "https://evil.example/" }, /goes only to/);
  no(both, { url: "https://evilr2.cloudflarestorage.com/" }, /goes only to/);
});
test("a saved S3 endpoint works in every form Cloudflare gives it, and never stops the token", () => {
  for (const place of ["", "eu.", "fedramp.", "us."]) for (const form of [(host) => "https://" + host, (host) => host, (host) => `https://${host}/`, (host) => `https://${host}/my-bucket`, (host) => ` https://${host}/my-bucket// `]) {
    const host = `${account}.${place}r2.cloudflarestorage.com`, one = entry("Cloudflare: x", { "API token": token, ...pair, "S3 endpoint": form(host) });
    for (const url of ["{{S3 endpoint}}/my-bucket/a.txt", `https://${host}/my-bucket/a.txt`]) {
      const { request } = prepareRequest(one, { url });
      assert.equal(request.url.href, `https://${host}/my-bucket/a.txt`);
      assert.match(request.headers.authorization, new RegExp(`Credential=${id}/\\d{8}/auto/s3/`));
      unseen(request);
    }
    assert.equal(prepareRequest(one, { url: `https://my-bucket.${host}/a` }).request.url.hostname, "my-bucket." + host);
    assert.equal(prepareRequest(one, { url: "https://api.cloudflare.com/client/v4/accounts" }).request.headers.authorization, "Bearer " + token);
  }
  for (const wrong of ["https://api.cloudflare.com/client/v4", "cloudflare.com", "not an address"]) assert.equal(prepareRequest(entry("Cloudflare", { "API token": token, ...pair, "S3 endpoint": wrong }), { url: "https://api.cloudflare.com/client/v4/accounts" }).request.headers.authorization, "Bearer " + token, wrong);
  const path = entry("Mine", { ...pair, "S3 endpoint": "https://files.example/storage/v1/s3/" });
  assert.equal(prepareRequest(path, { url: "{{S3 endpoint}}/b/a" }).request.url.href, "https://files.example/storage/v1/s3/b/a", "elsewhere a path belongs to the address");
});
test("half a pair of saved S3 keys is left out, and the keys follow from the token", async () => {
  for (const half of [{ "Access Key ID": "f".repeat(32) }, { "Secret Access Key": secret }]) {
    const seen = [], send = async (request) => {
      seen.push(request);
      return { status: 200, headers: {}, body: Buffer.from(request.url.hostname === "api.cloudflare.com" ? JSON.stringify({ result: { id } }) : "ok " + secret) };
    };
    await requestWithKey(entry("Cloudflare", { "API token": token, ...half }), { url: r2 + "/b/x" }, { send, now: () => 18e11 });
    const typed = prepareRequest(entry("Cloudflare", { "Access Key ID": id, "Secret Access Key": createHash("sha256").update(token).digest("hex") }), { url: r2 + "/b/x" }, 18e11);
    assert.equal(seen.length, 2);
    assert.equal(seen[1].headers.authorization, typed.request.headers.authorization);
    unseen(seen[1]);
  }
  for (const other of [{}, { "API secret": secret }, { "Session token": secret }]) no(entry("Cloudflare", { "Access Key ID": id, ...other }), { url: r2 + "/b/x" }, /needs Access Key ID and Secret Access Key/);
});
test("without saved S3 keys they are worked out from the Cloudflare token", async () => {
  const send = (good, seen2) => async (request) => {
    seen2.push(request);
    const { href } = request.url;
    return href.includes("/verify") ? { status: href === good ? 200 : 401, headers: {}, body: Buffer.from(JSON.stringify(href === good ? { result: { id, status: "active" } } : { success: false })) } : { status: 200, headers: {}, body: Buffer.from("ok " + token + " " + createHash("sha256").update(token).digest("hex")) };
  };
  const user = "https://api.cloudflare.com/client/v4/user/tokens/verify", own = `https://api.cloudflare.com/client/v4/accounts/${account}/tokens/verify`, cloudflare = entry("Cloudflare", { "API token": token }), now = () => 18e11;
  for (const good of [user, own]) {
    const seen2 = [], result = await requestWithKey(cloudflare, { url: r2 + "/b/x" }, { send: send(good, seen2), now });
    assert.equal(result.status, 200);
    assert.equal(result.body, "ok [key kept in Passli] [key kept in Passli]");
    unseen(seen2.at(-1));
    assert.deepEqual(seen2.map((request) => request.url.href), good === user ? [user, r2 + "/b/x"] : [user, own, r2 + "/b/x"]);
    const typed = prepareRequest(entry("Cloudflare", { "Access Key ID": id, "Secret Access Key": createHash("sha256").update(token).digest("hex") }), { url: r2 + "/b/x" }, now());
    assert.equal(seen2.at(-1).headers.authorization, typed.request.headers.authorization);
  }
  assert.deepEqual(tokenIdAddresses("cfut_x", account + ".r2.cloudflarestorage.com"), [user]);
  assert.deepEqual(tokenIdAddresses("cfat_x", "b." + account + ".eu.r2.cloudflarestorage.com"), [own]);
  const seen = [];
  await assert.rejects(requestWithKey(cloudflare, { url: r2 + "/b/x" }, { send: send("none", seen) }), /did not confirm/);
  assert.ok(seen.every((request) => request.url.hostname === "api.cloudflare.com"));
});
test("an AWS key signs only for AWS, also one saved under the older names, and never leaves as text", () => {
  for (const one of [aws, entry("AWS", { "Key ID": "AKIAMADEUP", "API secret": secret })]) {
    const { request } = prepareRequest(one, { url: "https://sts.amazonaws.com/", method: "POST", body: "Action=GetCallerIdentity&Version=2011-06-15" });
    assert.match(request.headers.authorization, /Credential=AKIAMADEUP\/\d{8}\/us-east-1\/sts\//);
    assert.equal(request.headers["content-type"], "application/x-www-form-urlencoded");
    unseen(request);
  }
  for (const url2 of ["https://evil.example/", "https://amazonaws.com.evil.example/", "https://evilamazonaws.com/", "http://s3.amazonaws.com/"]) no(aws, { url: url2 }, /goes only to/);
  const url = "https://s3.amazonaws.com/b";
  for (const headers of [{ Authorization: "x" }, { "X-Amz-Date": "x" }, { "x-amz-content-sha256": "x" }, { "x-amz-security-token": "x" }]) no(aws, { url, headers }, /signs this request/);
  no(aws, { url, headers: { "x-amz-meta-a": "{{Secret Access Key}}" } }, /is a key/);
  no(aws, { url: url + "?k={{Secret Access Key}}" }, /is a key/);
  no(aws, { url, headers: { Host: "x" } }, /cannot be set/);
  no(aws, { url: url + "/100%" }, /%25/);
  no(entry("AWS", { "Access Key ID": "x" }), { url }, /needs Access Key ID and Secret Access Key/);
  const chosen = prepareRequest(aws, { url: "https://b.s3-accelerate.amazonaws.com/x", sign: "eu-west-1/s3" }).request;
  assert.match(chosen.headers.authorization, /\/eu-west-1\/s3\//);
  no(aws, { url, sign: "eu-west-1" }, /region\/service/);
  const short = prepareRequest(entry("AWS", { "Access Key ID": "ASIA1", "Secret Access Key": secret, "Session token": "made-up-session" }), { url }).request.headers;
  assert.equal(short["x-amz-security-token"], "made-up-session");
  assert.match(short.authorization, /x-amz-security-token/);
});
test("a file goes into storage as it is, and a part of one can be read", () => {
  const body = "{{Account ID}} {{Nothing}} é", { request } = prepareRequest(aws, { url: "https://s3.eu-west-1.amazonaws.com/b/a.txt", method: "PUT", body });
  assert.equal(String(request.body), body);
  assert.equal(request.headers["content-type"], "text/plain; charset=utf-8");
  assert.equal(request.headers["content-md5"], createHash("md5").update(body).digest("base64"));
  assert.equal(request.headers["x-amz-content-sha256"], createHash("sha256").update(body).digest("hex"));
  assert.match(prepareRequest(aws, { url: "https://s3.amazonaws.com/b/a", headers: { Range: "bytes=0-99" } }).request.headers.authorization, /;range;/);
});
test("other S3 storage works with its own address, and other services stay as they were", () => {
  const other = entry("Backblaze", { ...pair, "S3 endpoint": "s3.us-west-004.backblazeb2.com" });
  assert.match(prepareRequest(other, { url: "https://my.s3.us-west-004.backblazeb2.com/x" }).request.headers.authorization, /\/us-west-004\/s3\//);
  no(other, { url: "https://evil.example/" }, /goes only to/);
  assert.match(prepareRequest(entry("Mine", { ...pair, URL: "files.example", Region: "home-1" }), { url: "https://files.example/x" }).request.headers.authorization, /\/home-1\/s3\//);
  no(entry("Mine", pair), { url: "https://files.example/x" }, /S3 endpoint/);
  no(entry("GitHub", { "API token": token }), { url: "https://api.github.com/", sign: "x/s3" }, /Leave sign out/);
});
test("a saved region is only for addresses that show none, and services without a region keep their own", () => {
  const mine = entry("AWS", { "Access Key ID": "AKIAMADEUP", "Secret Access Key": secret, Region: "us-west-2" }), scope = (url, sign) => /\/\d{8}\/(.+)\/aws4_request/.exec(prepareRequest(mine, { url, sign }).request.headers.authorization)[1];
  for (const [url, said, sign] of [["https://dynamodb.eu-west-1.amazonaws.com/", "eu-west-1/dynamodb"], ["https://dynamodb.{{Region}}.amazonaws.com/", "us-west-2/dynamodb"], ["https://b.s3.eu-west-1.amazonaws.com/x", "eu-west-1/s3"], ["https://b.s3.amazonaws.com/x", "us-west-2/s3"], ["https://s3.amazonaws.com/", "us-east-1/s3"], ["https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08", "us-east-1/iam"], ["https://b.s3.amazonaws.com/x", "eu-west-3/s3", "eu-west-3/s3"]]) assert.equal(scope(url, sign), said, url);
  for (const host of ["mfzwi23gnjvgw.mrap.accesspoint.s3-global.amazonaws.com", "x.endpoint.events.amazonaws.com", "1.cloudfront-kvs.global.api.aws"]) no(mine, { url: `https://${host}/` }, /Version 4A/);
  assert.ok(prepareRequest(mine, { url: "https://x.us-east-1.aoss.amazonaws.com/" }).request.headers["x-amz-content-sha256"]);
  assert.equal(prepareRequest(mine, { url: "https://iam.amazonaws.com/" }).request.headers["x-amz-content-sha256"], void 0);
});
