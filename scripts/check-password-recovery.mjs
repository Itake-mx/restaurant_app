import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Service contract only: no rendered components, browser, UI tests or actual email.
const source = readFileSync(
  "src/service/password-recovery.service.ts",
  "utf8",
).replaceAll(
  "import.meta.env.VITE_API_URL",
  JSON.stringify("https://api.example.test/"),
);
const code = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const exports = {};
const requests = [];
let status = 200;
let payload = { data: { status: "OK" } };
let failure;
vm.runInNewContext(code, {
  exports,
  fetch: async (url, options) => {
    requests.push({ url, options });
    if (failure) throw failure;
    return { ok: status === 200, status, json: async () => payload };
  },
});
const { passwordRecoveryService: service, PasswordRecoveryError } = exports;
const signal = new AbortController().signal;
await service.requestCode(" PERSON@Example.Test ", signal);
payload = { data: { valid: true, status: "OK" } };
await service.validateCode(" PERSON@Example.Test ", "0123", signal);
payload = { data: { status: "OK" } };
await service.resetPassword(
  " PERSON@Example.Test ",
  "0123",
  " NewPass1! ",
  signal,
);
assert.deepEqual(
  requests.map(({ url }) => url),
  [
    "https://api.example.test/auth/forgot-password",
    "https://api.example.test/auth/validate-code",
    "https://api.example.test/auth/reset-password",
  ],
);
assert.deepEqual(
  requests.map(({ options }) => JSON.parse(options.body)),
  [
    { email: "person@example.test" },
    { email: "person@example.test", code: "0123" },
    { email: "person@example.test", code: "0123", newPassword: " NewPass1! " },
  ],
);
for (const { url, options } of requests) {
  assert.equal(options.method, "POST");
  assert.equal(options.credentials, "omit");
  assert.equal(options.cache, "no-store");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.equal(options.signal, signal);
  assert.deepEqual(Object.keys(options.headers).sort(), [
    "Accept",
    "Content-Type",
  ]);
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.doesNotMatch(url, /person|0123|NewPass/);
}
for (const code of [400, 401, 429, 500]) {
  status = code;
  await assert.rejects(
    service.validateCode("person@example.test", "0123"),
    (error) => error instanceof PasswordRecoveryError && error.status === code,
  );
}
status = 200;
for (const malformed of [
  null,
  {},
  { data: null },
  { data: { status: "FAILED" } },
]) {
  payload = malformed;
  await assert.rejects(
    service.requestCode("person@example.test"),
    (error) => error.status === 502,
  );
  await assert.rejects(
    service.resetPassword("person@example.test", "0123", "NewPass1!"),
    (error) => error.status === 502,
  );
}
for (const invalid of [
  { valid: false, status: "OK" },
  { valid: "true", status: "OK" },
  { valid: true, status: "FAILED" },
]) {
  payload = { data: invalid };
  await assert.rejects(
    service.validateCode("person@example.test", "0123"),
    (error) => error.status === 502,
  );
}
failure = new DOMException("Aborted", "AbortError");
await assert.rejects(
  service.requestCode("person@example.test"),
  (error) => error === failure,
);
console.log(
  "PASS: password recovery uses existing endpoints, normalizes email, preserves password/code bytes, excludes session credentials and rejects failed or malformed responses (no UI tests)",
);

// Shared email recovery binds every step to the same explicit account selector.
failure = undefined;
payload = { data: { status: 'OK' } };
await service.requestCode(' SHARED@Example.Test ', signal, ' manager-one ');
payload = { data: { valid: true, status: 'OK' } };
await service.validateCode('shared@example.test', '0123', signal, ' manager-one ');
payload = { data: { status: 'OK' } };
await service.resetPassword('shared@example.test', '0123', 'NewPassword1!', signal, ' manager-one ');
for (const { url, options } of requests.slice(-3)) {
  assert.equal(JSON.parse(options.body).identifier, 'manager-one');
  assert.doesNotMatch(url, /manager-one/);
}
console.log('PASS: shared email selector stays in POST bodies throughout request, verification and reset');
