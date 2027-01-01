// Links to one file in S3 storage.
import { encode, presignedAddress } from "./sign-request.mjs";
const linkSeconds = 600;
const largestUpload = 5 * 1024 ** 3;
const mostParts = 1e4;
const region = "[a-z]{2,4}(?:-[a-z]{2,5})?-[a-z]+-\\d{1,3}";
const amazon = new RegExp(`^(?:(.+)\\.)?(?:s3|s3-fips|s3-accelerate|s3-accesspoint|s3-accesspoint-fips)(?:\\.dualstack)?(?:[.-]${region})?\\.amazonaws\\.com(?:\\.cn)?$`);
const cloudflare = /^(?:(.+)\.)?[0-9a-f]{32}(?:\.[a-z]+)?\.r2\.cloudflarestorage\.com$/;
const bucketName = /^[A-Za-z0-9][A-Za-z0-9._-]{2,254}$/;
const without = (path) => path.replace(/\/+$/, "");
function isBucket(target, saved) {
  const { hostname } = target, path = without(target.pathname), one = (text) => /^\/[^/]+$/.test(text) && bucketName.test(text.slice(1));
  if (/\.(amazonaws\.com(\.cn)?|api\.aws|r2\.cloudflarestorage\.com)$/.test(hostname)) {
    const found = amazon.exec(hostname) ?? cloudflare.exec(hostname);
    return !!found && (found[1] ? bucketName.test(found[1]) && !path : one(path));
  }
  const own = saved.map((url) => ({ host: url.hostname, path: without(url.pathname) })).sort((a, b) => b.host.length - a.host.length || b.path.length - a.path.length);
  const same = own.filter(({ host }) => host === hostname);
  if (same.length) return same.some((item) => path.startsWith(item.path) && one(path.slice(item.path.length)));
  return !path && own.some((item) => !item.path && hostname.endsWith("." + item.host) && /^[^.]{3,}$/.test(hostname.slice(0, -item.host.length - 1)));
}
function nameProblem(file) {
  if (!file.isWellFormed() || new RegExp("\\p{Cc}", "u").test(file)) return "The name of the file has characters that cannot be used.";
  if (Buffer.byteLength(file) > 1024) return "The name of the file is longer than 1,024 bytes.";
  if (/^\/|\/$/.test(file) || !file) return "file is the full name of one file in the bucket, without a slash at its start or end.";
  if (file.split("/").some((part) => part === "." || part === "..")) return "A name with . or .. as a part cannot be in a link.";
  return null;
}
function fileLink({ target, saved, asked: { url, file, action, bytes, type, part }, keys, scope, now }, refuse) {
  if (/[?#]/.test(url) || target.search || scope.service !== "s3" || !isBucket(target, saved)) refuse("url must be one bucket and nothing more, such as https://s3.eu-west-1.amazonaws.com/my-bucket or https://{{Account ID}}.r2.cloudflarestorage.com/my-bucket. The name of the file goes into file. If the S3 endpoint saved in this entry has the bucket in it, ask the user to save it without.");
  const wrong = nameProblem(file);
  if (wrong) refuse(wrong);
  if (keys.sessionToken) refuse("This entry has a Session token, which would stand in the link, so Passli makes none with it. The user can save a pair of keys that needs none.");
  const upload = action === "upload";
  if (!upload && [bytes, type, part].some((value) => value !== void 0)) refuse("A download takes no bytes, type or part.");
  if (upload && bytes === void 0) refuse("Give bytes, the exact size of what you upload. The link takes only that size.");
  if (upload && bytes > largestUpload) refuse("One upload takes up to 5 GB. For a larger file, start a multipart upload with passli_request (POST to the file's address with ?uploads), ask for a link for each part with part, and finish it with passli_request.");
  if (part && type !== void 0) refuse("The type of a multipart upload is set when it starts. Leave type out.");
  if (type !== void 0 && !/^[a-z0-9.+-]+\/[a-z0-9.+*-]+( ?; ?[a-z0-9-]+=[a-z0-9._-]+)*$/i.test(type)) refuse("type must be a content type, such as image/png.");
  const place = new URL(target);
  place.pathname = without(target.pathname) + "/" + file.split("/").map(encode).join("/");
  if (part) place.search = new URLSearchParams({ partNumber: part.number, uploadId: part.uploadId });
  const headers = !upload ? {} : { ...part ? {} : { "content-type": type ?? "application/octet-stream" }, "content-length": String(bytes) };
  const link = presignedAddress({ url: place, method: upload ? "PUT" : "GET", headers, seconds: linkSeconds }, keys, scope, now).href;
  return {
    action,
    method: upload ? "PUT" : "GET",
    link,
    ...upload ? { headers } : {},
    validUntil: new Date(Math.floor(now / 1e3) * 1e3 + linkSeconds * 1e3).toISOString(),
    next: upload ? `Send the file from your computer with exactly these headers, such as: curl --fail --upload-file FILE ${part ? "" : '-H "Content-Type: ' + headers["content-type"] + '" '}"LINK". curl gives the size itself.${part ? " Keep the ETag of the answer (curl -i): finishing the upload needs that of every part." : ""} Then forget the link.` : 'Get the file on your computer, such as: curl --fail --output FILE "LINK". Then forget the link.'
  };
}
export {
  fileLink,
  largestUpload,
  mostParts
};
