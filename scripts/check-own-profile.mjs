import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Service contract only; no rendered components, browser or UI tests.
function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name) => {
      assert.ok(name in dependencies, `Unexpected import: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}
const calls = [];
const user = { id: "session-user", firstName: "Current", lastName: "Name" };
const signal = new AbortController().signal;
const { ownProfileService } = load("src/service/own-profile.service.ts", {
  "./api/axiosClient": {
    __esModule: true,
    default: {
      get: async (url, options) => {
        calls.push({ method: "GET", url, options });
        return { data: user };
      },
      patch: async (url, body) => {
        calls.push({ method: "PATCH", url, body });
        return { data: { user, passwordChanged: true } };
      },
    },
  },
});
assert.equal(await ownProfileService.get(signal), user);
assert.equal(calls[0].url, "/users/me");
assert.equal(calls[0].options.signal, signal);
const result = await ownProfileService.update({
  firstName: "Changed",
  lastName: "Person",
  currentPassword: "Old1!Secret",
  newPassword: "New1!Secret",
  id: "someone-else",
  userId: "someone-else",
  roleId: 1,
  email: "forged@example.test",
  phone: "123",
  username: "forged",
  status: "active",
  restaurantId: "different-restaurant",
  profileImageUrl: "https://example.test/forged.png",
});
assert.equal(result.user, user);
assert.equal(result.passwordChanged, true);
assert.equal(calls[1].url, "/users/me");
assert.deepEqual(JSON.parse(JSON.stringify(calls[1].body)), {
  firstName: "Changed",
  lastName: "Person",
  currentPassword: "Old1!Secret",
  newPassword: "New1!Secret",
});
await ownProfileService.update({ firstName: "Changed" });
assert.deepEqual(JSON.parse(JSON.stringify(calls[2].body)), {
  firstName: "Changed",
});
const { getUserDisplayName } = load("src/data/models/user/utils/user.utils.ts");
assert.equal(
  getUserDisplayName({ firstName: "First", lastName: null }),
  "First",
);
assert.equal(
  getUserDisplayName({ firstName: "", lastName: "", username: "username" }),
  "username",
);
console.log(
  "PASS: own-profile requests target the authenticated account, allowlist names/password only, omit empty credential updates and display cleared surnames correctly (no UI tests)",
);
