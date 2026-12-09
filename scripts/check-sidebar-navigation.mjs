import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";

// Presentation/permission contract only: no UI, server calls or session modification.
const require = createRequire(import.meta.url);
function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name) =>
      name in dependencies ? dependencies[name] : require(name),
  });
  return exports;
}
const routes = load("src/config/routes.ts");
const roles = load("src/config/roles.ts", { "./routes": routes });
const { getSidebarNavigation, getActiveSidebarPath } = load(
  "src/components/layout/sidebar-navigation.ts",
  { "../../config/roles": roles },
);
const links = (navigation) => [
  ...navigation.direct,
  ...navigation.groups.flatMap((group) =>
    group.entries
      .filter((entry) => entry.kind === "link")
      .map((entry) => entry.link),
  ),
];
for (const role of [
  "super_admin",
  "restaurant_admin",
  "restaurant_manager",
  "customer",
  "driver",
  "unknown",
]) {
  for (const activeRestaurant of [false, true]) {
    const expected = roles.getMenuForRole(role, activeRestaurant);
    const navigation = getSidebarNavigation(role, activeRestaurant);
    const actual = links(navigation);
    assert.deepEqual(
      actual.map((link) => link.path).sort(),
      Array.from(expected, (link) => link.path).sort(),
      `Destinations changed for ${role}, restaurant=${activeRestaurant}`,
    );
    assert.equal(new Set(actual.map((link) => link.path)).size, actual.length);
    for (const link of actual)
      assert.ok(expected.includes(link), "Role metadata must be preserved");
    const actions = navigation.groups.flatMap((group) =>
      group.entries.filter((entry) => entry.kind !== "link"),
    );
    const restaurantView = expected.some((link) =>
      link.path.startsWith("/dashboard/"),
    );
    assert.equal(actions.length, activeRestaurant && restaurantView ? 2 : 0);
    if (!restaurantView) assert.equal(navigation.groups.length, 0);
  }
}
const global = getSidebarNavigation("super_admin", false);
assert.equal(links(global).length, 4);
assert.ok(links(global).some((link) => link.path === "/admin/help-feedback"));
assert.ok(!links(global).some((link) => link.path.startsWith("/dashboard/")));
for (const role of ["restaurant_admin", "restaurant_manager", "super_admin"]) {
  const restaurant = getSidebarNavigation(role, true);
  assert.equal(restaurant.direct.length, 1);
  assert.equal(restaurant.direct[0].path, "/dashboard/home");
  assert.deepEqual(
    Array.from(restaurant.groups, (group) => [group.id, group.entries.length]),
    [
      ["operations", 2],
      ["menu", 3],
      ["promotions", 2],
      ["team", 2],
      ["restaurant", 3],
    ],
  );
  assert.equal(links(restaurant).length, 11);
  assert.equal(
    getActiveSidebarPath(restaurant, "/dashboard/orders/history"),
    "/dashboard/orders/history",
  );
  assert.equal(
    getActiveSidebarPath(restaurant, "/dashboard/products/edit/product-id"),
    "/dashboard/products",
  );
  assert.equal(
    getActiveSidebarPath(restaurant, "/dashboard/orders-other"),
    undefined,
  );
  assert.deepEqual(
    Array.from(
      restaurant.groups.find((group) => group.id === "restaurant").entries,
      (entry) => entry.kind,
    ),
    ["settings", "link", "cuisines"],
  );
}
console.log(
  "PASS: grouped sidebar preserves every role/context destination, keeps global admin separate, gates restaurant actions, retains all 11 restaurant links and resolves nested routes correctly (no UI tests)",
);
